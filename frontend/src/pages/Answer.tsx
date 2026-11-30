import { ChevronRight, MessageSquareQuote } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Frame } from '../components/AppShell'
import { HazardIcon } from '../components/HazardIcon'
import { Disclaimer, SimulatedNotice } from '../components/Notices'
import { RiskBadge } from '../components/RiskBadge'
import { ProvenanceCard } from '../features/reports/ProvenanceCard'
import { VoicePlayer } from '../features/voice/VoicePlayer'
import { useApp } from '../hooks/useApp'
import type { Analysis, Lang } from '../types/api'

export default function Answer() {
  const { state } = useLocation() as { state: { analysis: Analysis; transcript: string } | null }
  const { t, lang } = useApp()
  const navigate = useNavigate()
  if (!state) return <Navigate to="/home" replace />
  const { analysis: a, transcript } = state
  const spoken = Object.fromEntries(Object.entries(a.localized).map(([k, v]) => [k, v.spoken])) as Record<Lang, string>
  return (
    <Frame>
      <header className="bg-navy px-5 pb-12 pt-[max(20px,env(safe-area-inset-top))] text-white">
        <h1 className="text-xl font-semibold">{t('question_title')}</h1>
        <p className="mt-2 flex items-start gap-2 text-sm text-white/80">
          <MessageSquareQuote size={16} className="mt-0.5 shrink-0" /> “{transcript}”
        </p>
      </header>
      <main className="-mt-8 flex-1 space-y-4 px-4 pb-8" data-testid="answer">
        <VoicePlayer spoken={spoken} autoPlay />
        {a.nearby_risks.length > 0 && (
          <section className="space-y-2">
            <h2 className="px-1 font-semibold">{t('nearest_risks')}</h2>
            {a.nearby_risks.map((r) => (
              <Link key={r.id} to={`/reports/${r.id}`} className="card flex items-center gap-3 p-3">
                <HazardIcon type={r.hazard_type} level={r.risk_level} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.localized[lang].hazard_name}</span>
                  <span className="block truncate text-sm text-muted">
                    {r.localized[lang].location} · {r.distance_km} km
                  </span>
                </span>
                <RiskBadge level={r.risk_level} />
                <ChevronRight size={16} className="text-muted" />
              </Link>
            ))}
          </section>
        )}
        <ProvenanceCard p={a.provenance} />
        {a.uses_simulated_data && <SimulatedNotice />}
        <button className="btn-primary w-full" onClick={() => navigate('/home', { replace: true })}>
          {t('done')}
        </button>
        <Disclaimer />
      </main>
    </Frame>
  )
}
