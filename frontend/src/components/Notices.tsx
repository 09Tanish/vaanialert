import { FlaskConical, Info, PhoneCall } from 'lucide-react'
import { useApp } from '../hooks/useApp'

export function SimulatedNotice({ detail }: { detail?: string | null }) {
  const { t } = useApp()
  return (
    <div className="flex items-start gap-2 rounded-xl border border-dashed border-vaani/40 bg-vaani-50 px-3 py-2 text-xs text-navy" role="note">
      <FlaskConical size={14} className="mt-0.5 shrink-0 text-vaani" />
      <span>
        <strong className="font-semibold">{t('simulated_notice')}.</strong>
        {detail ? <span className="text-muted"> {detail}</span> : null}
      </span>
    </div>
  )
}

export function Disclaimer() {
  const { t } = useApp()
  return (
    <div className="space-y-2">
      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
        <Info size={14} className="mt-0.5 shrink-0" />
        {t('disclaimer')}
      </p>
      <a href="tel:112" className="-ml-2 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-hazard-700 hover:bg-hazard-50">
        <PhoneCall size={16} />
        {t('emergency')}
      </a>
    </div>
  )
}
