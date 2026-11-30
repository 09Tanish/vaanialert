import { Loader2, RotateCcw, Square, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../../hooks/useApp'
import { LANGUAGES, nativeName } from '../../localization/strings'
import { speak, stopSpeaking, voiceRoute, type VoiceRoute } from '../../services/tts'
import type { Lang } from '../../types/api'

type Status = 'idle' | 'loading' | 'playing' | 'no-voice' | 'error'

/** Spoken safety response with Listen / Replay / Stop and a voice-language switch. */
export function VoicePlayer({ spoken, autoPlay = false }: { spoken: Record<Lang, string>; autoPlay?: boolean }) {
  const { t, lang, speechRate, config } = useApp()
  const [voiceLang, setVoiceLang] = useState<Lang>(lang)
  const [status, setStatus] = useState<Status>('idle')
  const [route, setRoute] = useState<VoiceRoute | null>(null)
  const [played, setPlayed] = useState(false)
  const [fallbackEn, setFallbackEn] = useState(false)
  const auto = useRef(autoPlay)

  const play = useCallback(
    async (l: Lang, englishFallback = false) => {
      setStatus('loading')
      setFallbackEn(englishFallback)
      const r = await voiceRoute(l, !!config?.tts_server_available)
      setRoute(r)
      if (r === 'none') {
        setStatus('no-voice')
        return
      }
      try {
        setStatus('playing')
        setPlayed(true)
        await speak(spoken[l], l, { rate: speechRate, route: r, onEnd: () => setStatus('idle') })
      } catch {
        // Server audio failed or autoplay blocked: fall back to text.
        setStatus(r === 'server' ? 'no-voice' : 'error')
      }
    },
    [config?.tts_server_available, speechRate, spoken],
  )

  useEffect(() => {
    if (auto.current) {
      auto.current = false
      void play(voiceLang)
    }
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const stop = () => {
    stopSpeaking()
    setStatus('idle')
  }

  const changeLang = (l: Lang) => {
    stopSpeaking()
    setVoiceLang(l)
    setStatus('idle')
    setFallbackEn(false)
  }

  const shownLang: Lang = fallbackEn ? 'en' : voiceLang
  return (
    <section className="card space-y-3 p-4" aria-label={t('listen')} data-testid="voice-player">
      <blockquote lang={shownLang} className="rounded-xl bg-navy px-4 py-3 text-[15px] leading-relaxed text-white">
        {spoken[shownLang]}
      </blockquote>

      <div className="flex flex-wrap gap-2">
        {status === 'playing' ? (
          <button className="btn-primary flex-1" onClick={stop} data-testid="tts-stop">
            <Square size={18} fill="currentColor" /> {t('stop_audio')}
          </button>
        ) : (
          <button className="btn-primary flex-1" onClick={() => play(voiceLang)} disabled={status === 'loading'} data-testid="tts-listen">
            {status === 'loading' ? <Loader2 className="animate-spin" size={18} /> : played ? <RotateCcw size={18} /> : <Volume2 size={18} />}
            {played ? t('replay') : t('listen')}
          </button>
        )}
      </div>

      {status === 'playing' && route === 'server' && (
        <p className="text-xs text-muted" data-testid="server-voice-note">{config?.tts_provider === 'espeak' ? t('offline_voice') : t('server_voice')}</p>
      )}
      {status === 'playing' && fallbackEn && <p className="text-xs text-muted">{t('english_fallback')}</p>}
      {(status === 'no-voice' || status === 'error') && (
        <div className="rounded-xl bg-moderate-50 px-3 py-2 text-sm text-navy" role="status" data-testid="no-voice">
          <p>{t('no_voice', { lang: nativeName(voiceLang) })}</p>
          {voiceLang !== 'en' && (
            <button className="mt-1 font-semibold text-vaani underline-offset-2 hover:underline" onClick={() => play('en', true)}>
              {t('listen_english')}
            </button>
          )}
        </div>
      )}

      <div>
        <p className="mb-1.5 text-xs font-medium text-muted">{t('voice_language')}</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              role="radio"
              aria-checked={voiceLang === l.code}
              onClick={() => changeLang(l.code)}
              className={`chip min-h-[36px] border px-3 text-sm ${voiceLang === l.code ? 'border-vaani bg-vaani-50 text-vaani' : 'border-slate-200 bg-white text-navy'}`}
            >
              {l.native}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
