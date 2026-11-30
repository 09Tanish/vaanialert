import { ArrowRight, Check } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Frame } from '../components/AppShell'
import { Logo } from '../components/Logo'
import { useApp, useRawLang } from '../hooks/useApp'
import { LANGUAGES, STRINGS } from '../localization/strings'
import type { Lang } from '../types/api'
import { canGoBackInApp } from '../utils/history'

export default function LanguageSelect() {
  const { setLang, onboarded } = useApp()
  const current = useRawLang()
  const [sel, setSel] = useState<Lang>(current ?? 'te')
  const navigate = useNavigate()
  const s = STRINGS[sel]

  const go = () => {
    setLang(sel)
    if (!onboarded) navigate('/welcome', { replace: true })
    else if (canGoBackInApp()) navigate(-1)
    else navigate('/home', { replace: true })
  }

  return (
    <Frame>
      <div className="flex flex-1 flex-col px-6 pb-8 pt-[max(32px,env(safe-area-inset-top))]">
        <Logo className="mx-auto h-12" />
        <h1 className="mt-8 text-center text-2xl font-bold">{s.choose_language}</h1>
        <p className="mt-1 text-center text-sm text-muted">{s.choose_language_sub}</p>
        <div className="mt-6 space-y-3" role="radiogroup" aria-label={s.choose_language}>
          {LANGUAGES.map((l) => {
            const active = sel === l.code
            return (
              <button
                key={l.code}
                role="radio"
                aria-checked={active}
                onClick={() => setSel(l.code)}
                lang={l.code}
                className={`flex min-h-[64px] w-full items-center gap-4 rounded-2xl border-2 bg-white px-4 text-left transition ${active ? 'border-vaani shadow-glow/30 bg-vaani-50' : 'border-transparent shadow-card'}`}
              >
                <span className="text-xl font-semibold">{l.native}</span>
                <span className="text-sm text-muted">{l.english}</span>
                <span className={`ml-auto flex h-7 w-7 items-center justify-center rounded-full ${active ? 'bg-vaani text-white' : 'border-2 border-slate-200'}`}>
                  {active && <Check size={16} strokeWidth={3} />}
                </span>
              </button>
            )
          })}
        </div>
        <button className="btn-primary mt-auto w-full text-lg" onClick={go} data-testid="language-continue">
          {s.continue} <ArrowRight size={20} />
        </button>
      </div>
    </Frame>
  )
}
