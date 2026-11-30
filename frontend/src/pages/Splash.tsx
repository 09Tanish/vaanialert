import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Frame } from '../components/AppShell'
import { Logo } from '../components/Logo'
import { useApp, useRawLang } from '../hooks/useApp'

export default function Splash() {
  const navigate = useNavigate()
  const { t, onboarded } = useApp()
  const rawLang = useRawLang()
  useEffect(() => {
    const id = setTimeout(() => navigate(!rawLang ? '/language' : !onboarded ? '/welcome' : '/home', { replace: true }), 1600)
    return () => clearTimeout(id)
  }, [navigate, rawLang, onboarded])

  return (
    <Frame>
      <div className="relative flex flex-1 flex-col items-center justify-center overflow-hidden px-8 text-center">
        <div className="absolute -left-24 top-24 h-64 w-64 rounded-full bg-vaani/10 blur-3xl" />
        <div className="absolute -right-24 bottom-24 h-64 w-64 rounded-full bg-safety/10 blur-3xl" />
        <Logo className="relative h-auto w-[78%] max-w-[320px] animate-fadeUp" />
        <p className="relative mt-4 text-base font-medium text-navy/80">{t('app_tagline')}</p>
        <div className="relative mt-10 h-1.5 w-40 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={t('loading')}>
          <div className="h-full w-1/3 animate-load rounded-full bg-vaani" />
        </div>
        <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 400 90" preserveAspectRatio="none" aria-hidden>
          <path d="M0 60 C100 20 200 90 400 40 L400 90 L0 90Z" fill="#FF7900" opacity=".9" />
          <path d="M0 75 C120 45 260 95 400 60 L400 90 L0 90Z" fill="#239447" />
        </svg>
      </div>
    </Frame>
  )
}
