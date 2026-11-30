import { ChevronRight, Mic } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader, TabPage } from '../components/AppShell'
import { HazardIcon } from '../components/HazardIcon'
import { RiskBadge } from '../components/RiskBadge'
import { EmptyState, ErrorState, Loading } from '../components/States'
import { VerificationBadge } from '../components/VerificationBadge'
import { useApp } from '../hooks/useApp'
import { api } from '../services/api'
import type { Report } from '../types/api'
import { timeAgo } from '../utils/format'

export default function MyReports() {
  const { t, lang, position } = useApp()
  const [reports, setReports] = useState<Report[] | null>(null)
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(() => {
    setError(null)
    api.myReports(position).then(setReports).catch(setError)
  }, [position])
  useEffect(load, [load])

  return (
    <TabPage>
      <PageHeader title={t('my_reports')} back={false} />
      <main className="flex-1 space-y-3 px-4 pb-4">
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !reports ? (
          <Loading />
        ) : reports.length === 0 ? (
          <EmptyState
            title={t('no_reports_title')}
            body={t('no_reports_body')}
            action={
              <Link to="/report" className="btn-primary">
                <Mic size={18} /> {t('report_first')}
              </Link>
            }
          />
        ) : (
          reports.map((r) => (
            <Link key={r.id} to={`/reports/${r.id}`} className="card block space-y-2 p-4" data-testid="my-report">
              <div className="flex items-start gap-3">
                <HazardIcon type={r.hazard_type} level={r.risk_level} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold leading-snug">{r.localized[lang].hazard_name}</h3>
                    <RiskBadge level={r.risk_level} />
                  </div>
                  <p className="truncate text-sm text-muted">
                    {r.localized[lang].location} · {timeAgo(r.created_at, t)}
                    {r.status === 'resolved' && <span className="ml-1 font-medium text-safety">· {t('resolved')}</span>}
                  </p>
                </div>
                <ChevronRight size={18} className="mt-1 shrink-0 text-muted" />
              </div>
              <p className="line-clamp-2 text-sm text-navy/80" lang={r.language}>
                “{r.transcript}”
              </p>
              <VerificationBadge status={r.verification_status} count={r.corroboration_count} compact />
            </Link>
          ))
        )}
      </main>
    </TabPage>
  )
}
