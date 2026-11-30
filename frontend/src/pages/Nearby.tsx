import { Clock, MapPin } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader, TabPage } from '../components/AppShell'
import { DemoChip } from '../components/DemoChip'
import { HazardIcon } from '../components/HazardIcon'
import { SimulatedNotice } from '../components/Notices'
import { RiskBadge } from '../components/RiskBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'
import { VerificationBadge } from '../components/VerificationBadge'
import { RiskMap } from '../features/risks/RiskMap'
import { useApp } from '../hooks/useApp'
import { api } from '../services/api'
import type { NearbyRisk } from '../types/api'
import { timeAgo } from '../utils/format'

export default function Nearby() {
  const { t, lang, position, config } = useApp()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [risks, setRisks] = useState<NearbyRisk[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [selected, setSelected] = useState<number | null>(Number(params.get('focus')) || null)
  const refs = useRef<Record<number, HTMLElement | null>>({})

  const load = useCallback(() => {
    setError(null)
    api.nearby(position).then(setRisks).catch(setError)
  }, [position])
  useEffect(load, [load])

  useEffect(() => {
    if (selected && risks) refs.current[selected]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [selected, risks])

  const center: [number, number] = useMemo(
    () =>
      position.mode === 'device' && position.lat != null
        ? [position.lat, position.lon!]
        : [config?.demo_location.lat ?? 17.0575, config?.demo_location.lon ?? 79.2671],
    [position, config],
  )
  const anyDemo = risks?.some((r) => r.is_demo)

  return (
    <TabPage>
      <PageHeader title={t('nearby_risks')} back={false} right={anyDemo ? <span className="chip mr-2 bg-vaani-50 text-vaani">{t('demo_data')}</span> : null} />
      <div className="relative z-0 h-[42vh] min-h-[260px] w-full bg-slate-200" data-testid="map">
        {risks && <RiskMap center={center} risks={risks} lang={lang} selectedId={selected} onSelect={setSelected} />}
      </div>
      <main className="flex-1 space-y-3 px-4 py-4">
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !risks ? (
          <Loading />
        ) : risks.length === 0 ? (
          <EmptyState title={t('list_empty')} />
        ) : (
          <>
            {anyDemo && <SimulatedNotice />}
            {risks.map((r) => (
              <article
                key={r.id}
                ref={(el) => {
                  refs.current[r.id] = el
                }}
                onClick={() => (selected === r.id ? navigate(`/reports/${r.id}`) : setSelected(r.id))}
                className={`card flex cursor-pointer gap-3 p-3 transition ${selected === r.id ? 'ring-2 ring-vaani' : ''}`}
                data-testid="risk-item"
              >
                <HazardIcon type={r.hazard_type} level={r.risk_level} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-snug">{r.localized[lang].hazard_name}</h3>
                    <RiskBadge level={r.risk_level} />
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-sm text-muted">
                    <MapPin size={13} className="shrink-0" />
                    <span className="truncate">{r.localized[lang].location}</span>
                    <span>· {r.distance_km} km</span>
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex items-center gap-1 text-xs text-muted">
                      <Clock size={12} /> {timeAgo(r.created_at, t)}
                    </span>
                    <VerificationBadge status={r.verification_status} count={r.corroboration_count} compact />
                    {r.is_demo && <DemoChip className="py-0.5 text-[10px]" />}
                  </div>
                </div>
              </article>
            ))}
            <p className="text-center text-[11px] text-muted">{t('map_note')}</p>
          </>
        )}
      </main>
    </TabPage>
  )
}
