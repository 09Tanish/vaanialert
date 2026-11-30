import { CheckCheck, Map as MapIcon, Share2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Frame, PageHeader } from '../components/AppShell'
import { DemoChip } from '../components/DemoChip'
import { Disclaimer } from '../components/Notices'
import { ErrorState, Loading } from '../components/States'
import { ResultView, type ResultModel } from '../features/reports/ResultView'
import { useApp } from '../hooks/useApp'
import { api, clientId } from '../services/api'
import type { Analysis, Report } from '../types/api'

export default function ReportDetail() {
  const { id } = useParams()
  const { state } = useLocation() as { state: { fresh?: boolean; analysis?: Analysis } | null }
  const { t, lang, position } = useApp()
  const navigate = useNavigate()
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [shared, setShared] = useState(false)
  const fresh = !!state?.fresh

  const load = useCallback(() => {
    setError(null)
    api.report(Number(id), position).then(setReport).catch(setError)
  }, [id, position])
  useEffect(load, [load])

  if (error) return <Frame><PageHeader title={t('my_reports')} /><div className="p-5"><ErrorState error={error} onRetry={load} /></div></Frame>
  if (!report) return <Frame><PageHeader title={t('my_reports')} /><Loading /></Frame>

  const a = state?.analysis
  const model: ResultModel = {
    hazard_type: report.hazard_type,
    risk_level: report.risk_level,
    risk_score: report.risk_score,
    localized: report.localized,
    distance_km: report.distance_km,
    verification_status: report.verification_status,
    corroboration_count: report.corroboration_count,
    confidence: report.confidence,
    risk_factors: report.risk_factors,
    simulated: report.is_demo || !!a?.uses_simulated_data || report.risk_factors.some((f) => f.simulated),
    data_notice: a?.data_notice,
    transcript: report.transcript,
    transcript_source: report.transcript_source,
    created_at: report.created_at,
    status: report.status,
    provenance: a?.provenance ?? report.provenance,
  }

  const share = async () => {
    const text = `VaaniAlert: ${report.localized[lang].spoken}`
    try {
      if (navigator.share) await navigator.share({ title: 'VaaniAlert', text })
      else {
        await navigator.clipboard.writeText(text)
        setShared(true)
        setTimeout(() => setShared(false), 2000)
      }
    } catch {
      /* user cancelled share */
    }
  }

  const resolve = async () => {
    try {
      setReport(await api.resolve(report.id))
    } catch (e) {
      setError(e)
    }
  }
  const mine = !report.is_demo && clientId() !== 'anonymous'

  return (
    <Frame>
      {fresh ? (
        <header className="bg-navy px-5 pb-12 pt-[max(20px,env(safe-area-inset-top))] text-white">
          <h1 className="text-xl font-semibold">{t('result_title')}</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-white/75" data-testid="saved-note">
            <CheckCheck size={16} className="text-safety" /> {t('report_saved')}
          </p>
        </header>
      ) : (
        <PageHeader title={report.localized[lang].hazard_name} right={report.is_demo ? <DemoChip className="mr-2" /> : null} />
      )}
      <main className={`flex-1 space-y-4 px-4 pb-8 ${fresh ? '-mt-8' : ''}`}>
        <ResultView
          m={model}
          autoPlay={fresh}
          footer={
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <button className="btn-secondary" onClick={() => navigate(`/map?focus=${report.id}`)}>
                  <MapIcon size={18} /> {t('view_on_map')}
                </button>
                <button className="btn-secondary" onClick={share}>
                  <Share2 size={18} /> {shared ? t('copied') : t('share')}
                </button>
              </div>
              {mine && report.status === 'active' && (
                <button className="btn-ghost w-full text-sm text-muted" onClick={resolve}>
                  {t('mark_resolved')}
                </button>
              )}
              {fresh && (
                <button className="btn-primary w-full" onClick={() => navigate('/home', { replace: true })} data-testid="done">
                  {t('done')}
                </button>
              )}
              <Disclaimer />
            </div>
          }
        />
      </main>
    </Frame>
  )
}
