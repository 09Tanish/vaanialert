import { MapPin } from 'lucide-react'
import { DemoChip } from '../../components/DemoChip'
import { HazardIcon } from '../../components/HazardIcon'
import { RiskBadge } from '../../components/RiskBadge'
import { VerificationBadge } from '../../components/VerificationBadge'
import { useApp } from '../../hooks/useApp'
import type { Alert } from '../../types/api'
import { timeAgo } from '../../utils/format'

export function AlertCard({ alert }: { alert: Alert }) {
  const { t, lang } = useApp()
  const isCommunity = alert.id.startsWith('r')
  return (
    <article className="card animate-fadeUp space-y-3 p-4" data-testid="alert-card">
      <div className="flex items-start gap-3">
        <HazardIcon type={alert.hazard_type} level={alert.risk_level} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-semibold leading-snug">{alert.title[lang]}</h3>
            <RiskBadge level={alert.risk_level} />
          </div>
          <p className="mt-0.5 flex items-start gap-1 text-sm font-medium text-navy/80">
            <MapPin size={14} className="mt-0.5 shrink-0 text-vaani" />
            <span>{alert.location[lang]}</span>
          </p>
          <p className="text-xs text-muted">
            {alert.distance_km} km · {timeAgo(alert.created_at, t)}
          </p>
        </div>
      </div>
      <p className="text-[15px] leading-relaxed">{alert.description[lang]}</p>
      {alert.actions[lang][0] && (
        <p className="rounded-xl bg-canvas px-3 py-2 text-sm font-medium">→ {alert.actions[lang][0]}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        {isCommunity ? <VerificationBadge status={alert.verification_status} count={alert.corroboration_count} compact /> : <span>{alert.source}</span>}
        {alert.simulated && <DemoChip />}
      </div>
    </article>
  )
}
