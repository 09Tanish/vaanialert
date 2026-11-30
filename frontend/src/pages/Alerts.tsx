import { useCallback, useEffect, useState } from 'react'
import { PageHeader, TabPage } from '../components/AppShell'
import { SimulatedNotice } from '../components/Notices'
import { EmptyState, ErrorState, Loading } from '../components/States'
import { AlertCard } from '../features/alerts/AlertCard'
import { useApp } from '../hooks/useApp'
import { api } from '../services/api'
import type { Alert } from '../types/api'

export default function Alerts() {
  const { t, position } = useApp()
  const [scope, setScope] = useState<'near' | 'region'>('near')
  const [alerts, setAlerts] = useState<Alert[] | null>(null)
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(() => {
    setError(null)
    api.alerts(position).then(setAlerts).catch(setError)
  }, [position])
  useEffect(load, [load])

  const shown = (alerts ?? []).filter((a) => a.scope === scope)
  return (
    <TabPage>
      <PageHeader title={t('live_alerts')} back={false} />
      <div className="px-4">
        <div className="grid grid-cols-2 rounded-2xl bg-slate-200/70 p-1" role="tablist">
          {(['near', 'region'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={scope === s}
              onClick={() => setScope(s)}
              className={`min-h-[44px] rounded-xl text-sm font-semibold transition ${scope === s ? 'bg-vaani text-white shadow' : 'text-navy'}`}
            >
              {s === 'near' ? t('near_you') : t('region')}
              {alerts && <span className="ml-1 opacity-75">({alerts.filter((a) => a.scope === s).length})</span>}
            </button>
          ))}
        </div>
      </div>
      <main className="flex-1 space-y-3 px-4 py-4">
        {error ? (
          <ErrorState error={error} onRetry={load} />
        ) : !alerts ? (
          <Loading />
        ) : shown.length === 0 ? (
          <EmptyState title={t('no_alerts')} />
        ) : (
          <>
            {shown.some((a) => a.simulated) && <SimulatedNotice />}
            {shown.map((a) => (
              <AlertCard key={a.id} alert={a} />
            ))}
          </>
        )}
      </main>
    </TabPage>
  )
}
