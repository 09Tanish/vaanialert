import { ChevronDown } from 'lucide-react'
import { Frame, PageHeader } from '../components/AppShell'
import { HazardIcon } from '../components/HazardIcon'
import { Disclaimer } from '../components/Notices'
import { SpeakButton } from '../features/voice/SpeakButton'
import { useApp } from '../hooks/useApp'
import { SAFETY_TIPS } from '../localization/safetyTips'

export default function SafetyTips() {
  const { t, lang } = useApp()
  return (
    <Frame>
      <PageHeader title={t('safety_tips')} />
      <main className="flex-1 space-y-3 px-4 pb-8">
        <div className="card p-4">
          <Disclaimer />
        </div>
        {SAFETY_TIPS.map((c, i) => (
          <details key={c.id} className="card group overflow-hidden" open={i === 0} data-testid="tip-category">
            <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3 px-4 py-3">
              <HazardIcon type={c.hazard} size="sm" />
              <span className="flex-1 text-[17px] font-semibold">{c.title[lang]}</span>
              <ChevronDown size={20} className="text-muted transition group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-slate-100 px-4 pb-4 pt-3">
              <ol className="space-y-2.5">
                {c.tips[lang].map((tip, j) => (
                  <li key={j} className="flex gap-3 text-[15px] leading-snug">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-vaani-50 text-xs font-bold text-vaani">{j + 1}</span>
                    {tip}
                  </li>
                ))}
              </ol>
              <div className="flex justify-end">
                <SpeakButton text={`${c.title[lang]}. ${c.tips[lang].join(' ')}`} />
              </div>
            </div>
          </details>
        ))}
      </main>
    </Frame>
  )
}
