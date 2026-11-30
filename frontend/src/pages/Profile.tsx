import { ChevronRight, FileText, Info, Languages, Loader2, MapPin, RotateCcw, ShieldCheck, UserRound, Volume2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader, TabPage } from '../components/AppShell'
import { LogoIcon } from '../components/Logo'
import { Disclaimer } from '../components/Notices'
import { useApp } from '../hooks/useApp'
import { nativeName } from '../localization/strings'
import { api } from '../services/api'
import { speak, voiceRoute, type VoiceRoute } from '../services/tts'

export default function Profile() {
  const { t, lang, locationMode, setLocationMode, device, speechRate, setSpeechRate, config } = useApp()
  const [route, setRoute] = useState<VoiceRoute | null>(null)
  const [resetState, setResetState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [aboutOpen, setAboutOpen] = useState(false)

  useEffect(() => {
    voiceRoute(lang, !!config?.tts_server_available).then(setRoute)
  }, [lang, config])

  const reset = async () => {
    setResetState('busy')
    try {
      await api.resetDemo()
      setResetState('done')
    } catch {
      setResetState('error')
    }
    setTimeout(() => setResetState('idle'), 2500)
  }

  return (
    <TabPage>
      <PageHeader title={t('profile_title')} back={false} />
      <main className="flex-1 space-y-4 px-4 pb-6">
        <section className="card flex items-center gap-4 p-4">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-vaani-50 text-vaani">
            <UserRound size={32} />
          </span>
          <div>
            <p className="text-lg font-semibold">{t('community_member')}</p>
            <p className="text-sm text-muted">{t('anonymous_note')}</p>
          </div>
        </section>

        <section className="card divide-y divide-slate-100">
          <Row to="/reports" icon={<FileText size={20} />} label={t('my_reports')} />
          <Row to="/language" icon={<Languages size={20} />} label={t('language')} value={nativeName(lang)} />
          <Row to="/tips" icon={<ShieldCheck size={20} />} label={t('safety_tips')} />
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <MapPin size={20} className="text-vaani" /> {t('location_source')}
          </h2>
          <Segmented
            value={locationMode}
            onChange={setLocationMode}
            options={[
              { value: 'demo', label: t('use_demo_location') },
              { value: 'device', label: t('use_device_location') },
            ]}
          />
          {locationMode === 'device' && (
            <p className="text-sm text-muted" role="status">
              {device.status === 'locating' && t('locating')}
              {device.status === 'ok' && `${t('device_location')}: ${device.lat!.toFixed(4)}, ${device.lon!.toFixed(4)}`}
              {device.status === 'error' && t('location_unavailable')}
            </p>
          )}
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Volume2 size={20} className="text-vaani" /> {t('voice_settings')}
          </h2>
          <p className="text-sm text-muted">{t('speech_rate')}</p>
          <Segmented
            value={String(speechRate)}
            onChange={(v) => setSpeechRate(Number(v))}
            options={[
              { value: '0.75', label: t('slow') },
              { value: '0.9', label: t('normal') },
              { value: '1.1', label: t('fast') },
            ]}
          />
          <div className="flex items-center justify-between gap-3">
            <span className={`text-sm ${route === 'none' ? 'text-moderate' : 'text-safety'}`}>
              {route === null ? '…' : route === 'none' ? t('voice_missing') : route === 'server' && config?.tts_provider === 'espeak' ? t('offline_voice_available') : t('voice_available')} ({nativeName(lang)})
            </span>
            <button
              className="btn-secondary min-h-[40px] shrink-0 px-3 text-sm"
              disabled={route === 'none' || route === null}
              onClick={() => route && route !== 'none' && speak(t('test_voice_text'), lang, { route, rate: speechRate }).catch(() => setRoute('none'))}
            >
              {t('test_voice')}
            </button>
          </div>
        </section>

        <section className="card divide-y divide-slate-100">
          <button className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left" onClick={() => setAboutOpen((o) => !o)} aria-expanded={aboutOpen}>
            <Info size={20} className="text-navy-600" />
            <span className="flex-1 font-medium">{t('about')}</span>
            <ChevronRight size={18} className={`text-muted transition ${aboutOpen ? 'rotate-90' : ''}`} />
          </button>
          {aboutOpen && (
            <div className="space-y-3 px-4 py-4">
              <div className="flex items-center gap-3">
                <LogoIcon className="h-12 w-12" />
                <p className="text-sm">{t('about_body')}</p>
              </div>
              <p className="text-xs text-muted">
                AI: {config?.ai_provider ?? '—'} · STT: {config?.stt_server_available ? 'server' : 'browser / manual'} · TTS:{' '}
                {config?.tts_server_available ? 'server + browser' : 'browser'}
              </p>
              <Disclaimer />
            </div>
          )}
          {config?.demo_reset_enabled && (
          <button className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left" onClick={reset} disabled={resetState === 'busy'} data-testid="reset-demo">
            {resetState === 'busy' ? <Loader2 size={20} className="animate-spin text-vaani" /> : <RotateCcw size={20} className="text-vaani" />}
            <span className="flex-1 font-medium">{t('reset_demo')}</span>
            {resetState === 'done' && <span className="text-sm text-safety">{t('reset_done')}</span>}
            {resetState === 'error' && <span className="text-sm text-hazard-700">{t('error_generic')}</span>}
          </button>
          )}
        </section>
      </main>
    </TabPage>
  )
}

function Row({ to, icon, label, value }: { to: string; icon: ReactNode; label: string; value?: string }) {
  return (
    <Link to={to} className="flex min-h-[56px] items-center gap-3 px-4">
      <span className="text-navy-600">{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      {value && <span className="text-sm text-muted">{value}</span>}
      <ChevronRight size={18} className="text-muted" />
    </Link>
  )
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="grid gap-1 rounded-xl bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`min-h-[44px] rounded-lg px-2 text-sm font-medium leading-tight transition ${value === o.value ? 'bg-white text-vaani shadow' : 'text-navy'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
