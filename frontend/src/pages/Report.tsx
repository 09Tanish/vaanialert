import { CheckCircle2, Circle, FlaskConical, Keyboard, Loader2, Mic, MicOff, RotateCcw, Send, Square, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Frame, PageHeader } from '../components/AppShell'
import { LogoIcon } from '../components/Logo'
import { AudioPreview } from '../features/voice/AudioPreview'
import { Waveform } from '../features/voice/Waveform'
import { useApp } from '../hooks/useApp'
import { useRecorder } from '../hooks/useRecorder'
import { DEMO_TRANSCRIPTS, nativeName } from '../localization/strings'
import { ApiError, api } from '../services/api'
import { BrowserLiveTranscriber, browserSttSupported, serverTranscribe } from '../services/stt'
import type { TranscriptSource } from '../types/api'
import { mmss } from '../utils/format'

type Phase = 'record' | 'review' | 'processing'

export default function Report() {
  const [params] = useSearchParams()
  const typeOnly = params.get('mode') === 'type'
  const { t, lang, position, config } = useApp()
  const navigate = useNavigate()
  const rec = useRecorder(90)
  const live = useRef(new BrowserLiveTranscriber())

  const [phase, setPhase] = useState<Phase>(typeOnly ? 'review' : 'record')
  const [liveText, setLiveText] = useState('')
  const [transcript, setTranscript] = useState('')
  const [source, setSource] = useState<TranscriptSource>('manual')
  const [sttState, setSttState] = useState<'idle' | 'working' | 'failed' | 'unavailable' | 'empty' | 'browser_failed'>(typeOnly ? 'idle' : 'idle')
  const [step, setStep] = useState(0)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [validation, setValidation] = useState<string | null>(null)

  const begin = useCallback(() => {
    setLiveText('')
    void rec.start()
  }, [rec])

  // Start recording as soon as the screen opens (the user already pressed "Speak Now").
  useEffect(() => {
    if (!typeOnly) begin()
    const transcriber = live.current
    return () => transcriber.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Live browser transcription runs alongside the recording when supported.
  useEffect(() => {
    if (rec.status === 'recording' && live.current.supported) live.current.start(lang, setLiveText)
  }, [rec.status, lang])

  // When recording stops, pick the best available transcription path.
  useEffect(() => {
    if (rec.status !== 'stopped' || phase !== 'record') return
    const browserText = live.current.stop().trim() || liveText.trim()
    setPhase('review')
    if (browserText) {
      setTranscript(browserText)
      setSource('browser')
      return
    }
    if (config?.stt_server_available && rec.audio) {
      setSttState('working')
      serverTranscribe(rec.audio, lang)
        .then((text) => {
          setTranscript(text)
          setSource('server')
          setSttState('idle')
        })
        .catch(() => setSttState('failed'))
      return
    }
    setSttState(!live.current.supported ? 'unavailable' : live.current.error ? 'browser_failed' : 'empty')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.status])

  const stopRecording = () => rec.stop()
  const cancel = () => {
    live.current.abort()
    rec.cancel()
    navigate('/home', { replace: true })
  }
  const recordAgain = () => {
    live.current.abort()
    setTranscript('')
    setSource('manual')
    setSttState('idle')
    setSubmitError(null)
    setPhase('record')
    rec.reset()
    begin()
  }
  const useDemo = () => {
    setTranscript(DEMO_TRANSCRIPTS[lang])
    setSource('demo_sample')
    setValidation(null)
  }

  const submit = async () => {
    const text = transcript.trim()
    if (text.length < 3) {
      setValidation(t('too_short'))
      return
    }
    setValidation(null)
    setSubmitError(null)
    setPhase('processing')
    setStep(1)
    const started = Date.now()
    try {
      const res = await api.submitReport({ transcript: text, language: lang, transcript_source: source, position })
      // Pace the remaining (already completed) pipeline stages so each is readable.
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
      await wait(Math.max(0, 700 - (Date.now() - started)))
      for (const s of [2, 3, 4]) {
        setStep(s)
        await wait(380)
      }
      if (res.saved && res.report) {
        navigate(`/reports/${res.report.id}`, { replace: true, state: { fresh: true, analysis: res.analysis } })
      } else {
        navigate('/answer', { replace: true, state: { analysis: res.analysis, transcript: text } })
      }
    } catch (e) {
      setSubmitError(e instanceof ApiError && e.status === 0 ? t('error_network') : e instanceof ApiError && e.status === 422 ? t('too_short') : e instanceof ApiError && e.status === 429 ? t('error_rate_limit') : t('error_generic'))
      setPhase('review')
    }
  }

  // ------------------------------------------------------------------ record phase
  if (phase === 'record') {
    const blocked = rec.status === 'denied' || rec.status === 'unsupported' || rec.status === 'error'
    return (
      <Frame dark>
        <header className="flex items-center gap-2 px-3 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
          <button onClick={cancel} className="btn min-h-[44px] px-2 text-white hover:bg-white/10" aria-label={t('cancel')}>
            <X size={24} />
          </button>
          <h1 className="flex-1 text-lg font-semibold">{t('report_hazard')}</h1>
          <span className="chip bg-white/10 text-white" lang={lang}>{nativeName(lang)}</span>
        </header>

        {blocked ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center" role="alert" data-testid="mic-blocked">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-white/10">
              <MicOff size={36} />
            </span>
            <h2 className="text-xl font-semibold">{rec.status === 'denied' ? t('mic_denied_title') : t('mic_error')}</h2>
            <p className="text-white/75">{rec.status === 'unsupported' ? t('mic_unsupported') : t('mic_denied_body')}</p>
            <div className="mt-2 flex w-full flex-col gap-3">
              {rec.status !== 'unsupported' && (
                <button className="btn-primary w-full" onClick={begin}>
                  <RotateCcw size={18} /> {t('try_again')}
                </button>
              )}
              <button className="btn w-full border border-white/20 text-white hover:bg-white/10" onClick={() => setPhase('review')}>
                <Keyboard size={18} /> {t('type_instead')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center px-6 pb-8">
            <div className="relative mt-8 flex h-56 w-56 items-center justify-center">
              {rec.status === 'recording' && (
                <>
                  <span className="absolute inset-0 animate-pulseRing rounded-full bg-vaani/30" />
                  <span className="absolute inset-6 animate-pulseRing rounded-full bg-vaani/30 [animation-delay:0.6s]" />
                </>
              )}
              <span className="absolute inset-4 rounded-full bg-white/5" />
              <span className="relative flex h-32 w-32 items-center justify-center rounded-full bg-vaani shadow-glow">
                {rec.status === 'requesting' ? <Loader2 size={48} className="animate-spin" /> : <Mic size={56} strokeWidth={2} />}
              </span>
            </div>
            <p className="mt-4 text-2xl font-semibold" aria-live="polite">
              {rec.status === 'recording' ? t('listening') : t('mic_requesting')}
            </p>
            <p className="mt-1 text-white/70">{t('speak_in', { lang: nativeName(lang) })}</p>
            <p className="mt-3 font-mono text-lg tabular-nums text-white/90" data-testid="rec-timer">
              {mmss(rec.elapsed)}
            </p>
            <div className="mt-2 w-full">
              <Waveform levels={rec.levels} active={rec.status === 'recording'} color="bg-white" />
            </div>
            <div className="mt-4 min-h-[84px] w-full rounded-2xl bg-white/10 px-4 py-3 text-center" aria-live="polite">
              {liveText ? (
                <p className="text-[15px] leading-relaxed" lang={lang}>
                  “{liveText}”
                </p>
              ) : (
                <p className="text-sm text-white/55">
                  {browserSttSupported() ? t('live_transcript') + '…' : t('speak_now_sub')}
                </p>
              )}
            </div>
            <div className="mt-auto flex w-full gap-3 pt-6">
              <button className="btn flex-1 border border-white/20 text-white hover:bg-white/10" onClick={cancel} data-testid="rec-cancel">
                <X size={18} /> {t('cancel')}
              </button>
              <button className="btn-primary flex-[2] text-lg" onClick={stopRecording} disabled={rec.status !== 'recording'} data-testid="rec-stop">
                <Square size={18} fill="currentColor" /> {t('stop')}
              </button>
            </div>
          </div>
        )}
      </Frame>
    )
  }

  // ------------------------------------------------------------------ processing phase
  if (phase === 'processing') {
    const steps = [
      { label: t('step_transcribe'), sub: `(${nativeName(lang)})` },
      { label: t('step_extract'), sub: t('step_extract_sub') },
      { label: t('step_verify') },
      { label: t('step_respond') },
    ]
    return (
      <Frame>
        <div className="flex flex-1 flex-col px-6 pt-[max(40px,env(safe-area-inset-top))]" data-testid="processing">
          <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-sky-100">
            <LogoIcon className="h-12 w-12" />
          </span>
          <h1 className="mt-6 text-center text-2xl font-bold">{t('processing_title')}</h1>
          <ol className="mx-auto mt-8 w-full max-w-sm space-y-5">
            {steps.map((s, i) => {
              const done = i < step || (i === 0 && step >= 1)
              const active = i === step
              return (
                <li key={i} className="flex items-start gap-3">
                  {done && !active ? (
                    <CheckCircle2 className="shrink-0 text-safety" size={26} />
                  ) : active ? (
                    <Loader2 className="shrink-0 animate-spin text-vaani" size={26} />
                  ) : (
                    <Circle className="shrink-0 text-slate-300" size={26} />
                  )}
                  <span className={done || active ? 'text-navy' : 'text-muted'}>
                    <span className="block font-medium">{s.label}…</span>
                    {s.sub && <span className="text-sm text-muted">{s.sub}</span>}
                  </span>
                </li>
              )
            })}
          </ol>
          <svg className="mt-auto w-full" viewBox="0 0 400 120" aria-hidden>
            <path d="M0 80 C80 50 160 100 240 70 C300 50 350 70 400 60 L400 120 L0 120Z" fill="#BAE6FD" opacity=".6" />
            <path d="M0 95 C90 75 200 115 400 85 L400 120 L0 120Z" fill="#239447" opacity=".5" />
          </svg>
        </div>
      </Frame>
    )
  }

  // ------------------------------------------------------------------ review phase
  const sourceLabel = { browser: t('src_browser'), server: t('src_server'), manual: t('src_manual'), demo_sample: t('src_demo') }[source]
  return (
    <Frame>
      <PageHeader title={t('review_title')} />
      <main className="flex-1 space-y-4 px-5 pb-6">
        {rec.audio && <AudioPreview blob={rec.audio} seconds={rec.elapsed} />}

        <section className="card space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="transcript" className="font-semibold">
              {t('transcript')}
            </label>
            {transcript && (
              <span className={`chip ${source === 'demo_sample' ? 'bg-vaani-50 text-vaani' : 'bg-slate-100 text-muted'}`} data-testid="transcript-source">
                {source === 'demo_sample' && <FlaskConical size={12} />}
                {sourceLabel}
              </span>
            )}
          </div>

          {sttState === 'working' ? (
            <div className="flex items-center gap-2 py-6 text-muted">
              <Loader2 className="animate-spin text-vaani" size={18} /> {t('transcribing')}
            </div>
          ) : (
            <textarea
              id="transcript"
              lang={lang}
              value={transcript}
              onChange={(e) => {
                setTranscript(e.target.value)
                if (!transcript && source !== 'demo_sample') setSource('manual')
                if (!e.target.value) setSource('manual')
              }}
              rows={4}
              maxLength={1000}
              placeholder={t('transcript_placeholder')}
              className="w-full resize-none rounded-xl border border-slate-200 bg-canvas p-3 text-[16px] leading-relaxed focus:border-vaani focus:outline-none focus:ring-4 focus:ring-vaani/20"
              data-testid="transcript-input"
            />
          )}

          {source === 'demo_sample' && (
            <p className="rounded-lg bg-vaani-50 px-3 py-2 text-xs font-medium text-navy" data-testid="demo-label">
              {t('src_demo')} — {t('demo_note')}
            </p>
          )}
          {!transcript && sttState === 'unavailable' && <p className="text-sm text-muted">{t('no_auto_stt')}</p>}
          {!transcript && sttState === 'empty' && <p className="text-sm text-muted">{t('no_speech_heard')}</p>}
          {!transcript && sttState === 'browser_failed' && (
            <p className="text-sm text-muted" data-testid="browser-stt-failed">{t('browser_stt_failed', { lang: nativeName(lang) })}</p>
          )}
          {!transcript && sttState === 'failed' && <p className="text-sm text-hazard-700">{t('transcribe_failed')}</p>}
          {validation && <p className="text-sm text-hazard-700" role="alert">{validation}</p>}

          {source !== 'demo_sample' && (
            <button className="btn-secondary min-h-[44px] w-full text-sm" onClick={useDemo} data-testid="use-demo">
              <FlaskConical size={16} className="text-vaani" /> {t('use_demo_sample')}
            </button>
          )}
        </section>

        {submitError && (
          <p className="rounded-xl bg-hazard-50 px-4 py-3 text-sm font-medium text-hazard-700" role="alert">
            {submitError}
          </p>
        )}

        <div className="flex gap-3">
          <button className="btn-secondary flex-1" onClick={recordAgain}>
            <Mic size={18} /> {t('record_again')}
          </button>
          <button className="btn-primary flex-[1.4]" onClick={submit} disabled={sttState === 'working'} data-testid="submit-report">
            <Send size={18} /> {t('analyze_report')}
          </button>
        </div>
      </main>
    </Frame>
  )
}
