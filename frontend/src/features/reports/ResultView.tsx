import { CheckCircle2, ChevronDown, Gauge, MapPin, MessageSquareQuote } from 'lucide-react'
import type { ReactNode } from 'react'
import { HazardIcon } from '../../components/HazardIcon'
import { RiskBadge } from '../../components/RiskBadge'
import { RISK_STYLE } from '../../components/riskStyle'
import { SimulatedNotice } from '../../components/Notices'
import { VerificationBadge } from '../../components/VerificationBadge'
import { useApp } from '../../hooks/useApp'
import type { Lang, LocalizedText, Provenance, RiskFactor, RiskLevel, VerificationStatus } from '../../types/api'
import { timeAgo } from '../../utils/format'
import { VoicePlayer } from '../voice/VoicePlayer'
import { ProvenanceCard } from './ProvenanceCard'

export interface ResultModel {
  hazard_type: string
  risk_level: RiskLevel
  risk_score: number
  localized: Record<Lang, LocalizedText>
  distance_km: number | null
  location_basis?: string
  verification_status: VerificationStatus
  corroboration_count: number
  confidence: number
  risk_factors: RiskFactor[]
  simulated: boolean
  data_notice?: string | null
  transcript?: string
  transcript_source?: string
  created_at?: string
  status?: string
  provenance?: Provenance
}

export function ResultView({ m, autoPlay, footer }: { m: ResultModel; autoPlay?: boolean; footer?: ReactNode }) {
  const { t, lang } = useApp()
  const loc = m.localized[lang]
  const style = RISK_STYLE[m.risk_level]
  const spoken = Object.fromEntries(Object.entries(m.localized).map(([k, v]) => [k, v.spoken])) as Record<Lang, string>
  const pct = Math.round(m.confidence * 100)

  return (
    <div className="space-y-4">
      <section className={`card overflow-hidden ring-2 ${style.ring}`} data-testid="result-card">
        <div className="flex items-start gap-3 p-4">
          <HazardIcon type={m.hazard_type} level={m.risk_level} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight">
              <span className={style.text}>{t('hazard_risk', { hazard: loc.hazard_name })}</span>
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <RiskBadge level={m.risk_level} solid large />
              <span className="text-xs text-muted">{m.risk_score}/100</span>
              {m.status === 'resolved' && <span className="chip bg-safety-50 text-safety">{t('resolved')}</span>}
            </div>
          </div>
        </div>
        <div className="space-y-2.5 border-t border-slate-100 px-4 py-3">
          <p className="flex items-start gap-2 text-[15px]">
            <MapPin size={18} className="mt-0.5 shrink-0 text-vaani" />
            <span>
              <span className="font-semibold">{loc.location}</span>
              <span className="block text-sm text-muted">
                {m.distance_km != null && m.distance_km >= 0.1 ? t('km_away', { km: m.distance_km }) : t('at_your_location')}
                {m.created_at ? ` · ${timeAgo(m.created_at, t)}` : ''}
              </span>
            </span>
          </p>
          <VerificationBadge status={m.verification_status} count={m.corroboration_count} />
          {m.verification_status === 'verified_hotspot' && <p className="pl-6 text-xs text-muted">{t('v_hotspot_note')}</p>}
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-medium">
                <Gauge size={16} className="text-navy-600" />
                <span data-testid="confidence-label">{m.provenance && m.provenance.analysis !== 'ai' ? t('confidence_rules') : t('confidence')}</span>
              </span>
              <span className="font-semibold tabular-nums">{pct}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-navy-600" style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">{t('confidence_note')}</p>
          </div>
        </div>
      </section>

      <VoicePlayer spoken={spoken} autoPlay={autoPlay} />

      <section className="card p-4">
        <h3 className="mb-2 font-semibold">{t('recommended')}</h3>
        <ul className="space-y-2.5">
          {loc.actions.map((a) => (
            <li key={a} className="flex items-start gap-2.5 text-[15px] leading-snug">
              <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-safety" />
              {a}
            </li>
          ))}
        </ul>
      </section>

      {m.risk_factors.length > 0 && (
        <details className="card group p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold">
            {t('why_level')}
            <ChevronDown size={18} className="transition group-open:rotate-180" />
          </summary>
          <ul className="mt-3 space-y-1.5 text-sm" lang="en">
            {m.risk_factors.map((f) => (
              <li key={f.label} className="flex justify-between gap-3">
                <span className="text-muted">
                  {f.label}
                  {f.simulated && <span className="ml-1 text-xs text-vaani">({t('simulated_notice')})</span>}
                </span>
                <span className="font-semibold tabular-nums">{f.points > 0 ? `+${f.points}` : f.points}</span>
              </li>
            ))}
            <li className="flex justify-between border-t border-slate-100 pt-1.5 font-semibold">
              <span>= {t(`level_${m.risk_level}`)}</span>
              <span className="tabular-nums">{m.risk_score}</span>
            </li>
          </ul>
        </details>
      )}

      {m.transcript && (
        <section className="card p-4">
          <h3 className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-muted">
            <MessageSquareQuote size={16} /> {t('you_said')}
          </h3>
          <p className="text-[15px]">“{m.transcript}”</p>
          {m.transcript_source === 'demo_sample' && <p className="mt-2 chip bg-vaani-50 text-vaani">{t('src_demo')}</p>}
        </section>
      )}

      {m.provenance && <ProvenanceCard p={m.provenance} />}
      {m.simulated && <SimulatedNotice detail={m.data_notice} />}
      {footer}
    </div>
  )
}
