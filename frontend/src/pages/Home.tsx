import { Bell, ChevronRight, FileText, Keyboard, MapPin, Mic, ShieldCheck, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { TabPage } from '../components/AppShell'
import { HazardIcon } from '../components/HazardIcon'
import { DemoChip } from '../components/DemoChip'
import { Logo } from '../components/Logo'
import { Disclaimer } from '../components/Notices'
import { RiskBadge } from '../components/RiskBadge'
import { RISK_STYLE } from '../components/riskStyle'
import { useApp } from '../hooks/useApp'
import { api } from '../services/api'
import type { Alert, NearbyRisk } from '../types/api'

const ORDER = { CRITICAL: 3, HIGH: 2, MODERATE: 1, LOW: 0 }

export default function Home() {
  const { t, lang, position, locationMode, device, config } = useApp()
  const navigate = useNavigate()
  const [risks, setRisks] = useState<NearbyRisk[] | null>(null)
  const [alerts, setAlerts] = useState<Alert[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    Promise.all([api.nearby(position), api.alerts(position)])
      .then(([r, a]) => {
        if (!live) return
        setRisks(r)
        setAlerts(a)
        setFailed(false)
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [position])

  const local = (risks ?? []).filter((r) => r.distance_km <= 5)
  const top = [...local].sort((a, b) => ORDER[b.risk_level] - ORDER[a.risk_level] || a.distance_km - b.distance_km)[0]
  const nearAlerts = (alerts ?? []).filter((a) => a.scope === 'near').length

  const locLabel =
    locationMode === 'device'
      ? device.status === 'ok'
        ? `${t('device_location')} (${device.lat!.toFixed(3)}, ${device.lon!.toFixed(3)})`
        : device.status === 'locating'
          ? t('locating')
          : t('location_unavailable')
      : config?.demo_location.name ?? 'Lakshmipuram, Nalgonda'

  return (
    <TabPage>
      <header className="flex items-center justify-between px-5 pb-1 pt-[max(16px,env(safe-area-inset-top))]">
        <Logo className="h-8" />
        <Link to="/alerts" className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-card" aria-label={t('live_alerts')}>
          <Bell size={20} />
          {nearAlerts > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-hazard ring-2 ring-white" />}
        </Link>
      </header>

      <main className="flex-1 space-y-4 px-5 pb-6 pt-3">
        <div>
          <h1 className="text-2xl font-bold">{t('greeting')} 👋</h1>
          <p className="mt-0.5 text-[15px] text-navy/80">{t('greeting_sub')}</p>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-muted">
            <MapPin size={15} className="shrink-0 text-vaani" />
            <span className="truncate">{locLabel}</span>
            {locationMode === 'demo' && <span className="chip shrink-0 bg-slate-200/70 py-0.5 text-[10px] text-navy">{t('demo_location')}</span>}
          </p>
        </div>

        <button
          onClick={() => navigate('/report')}
          className="group relative w-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#FF8A1F] to-[#F06400] px-6 pb-6 pt-7 text-white shadow-glow transition active:scale-[0.99]"
          data-testid="speak-now"
        >
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
          <div className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-white/10" />
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
            <span className="absolute inset-0 animate-pulseRing rounded-full bg-white/40" />
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white text-vaani shadow-lg">
              <Mic size={44} strokeWidth={2.2} />
            </span>
          </div>
          <span className="relative mt-4 block text-3xl font-bold tracking-tight">{t('speak_now')}</span>
          <span className="relative mt-1 block text-[15px] text-white/90">{t('speak_now_sub')}</span>
        </button>
        <div className="-mt-1 flex justify-center">
          <Link to="/report?mode=type" className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-muted hover:text-navy">
            <Keyboard size={16} /> {t('type_instead')}
          </Link>
        </div>

        <Link to="/map" className="card flex items-center gap-3 p-4" data-testid="risk-summary">
          {failed ? (
            <>
              <TriangleAlert className="text-muted" />
              <span className="flex-1 text-sm text-muted">{t('error_network')}</span>
            </>
          ) : risks === null ? (
            <div className="h-11 flex-1 animate-pulse rounded-xl bg-slate-100" />
          ) : top ? (
            <>
              <HazardIcon type={top.hazard_type} level={top.risk_level} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted">{t('current_risk')}</p>
                <p className="truncate font-semibold" style={{ color: RISK_STYLE[top.risk_level].hex }}>
                  {top.localized[lang].hazard_name} · {top.localized[lang].location}
                </p>
                <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
                  {top.distance_km} km · {t('risks_nearby', { n: local.length })}
                  {top.is_demo && <DemoChip className="py-0 text-[10px]" />}
                </p>
              </div>
              <RiskBadge level={top.risk_level} solid />
            </>
          ) : (
            <>
              <ShieldCheck className="text-safety" />
              <span className="flex-1 font-medium">{t('no_local_risk')}</span>
            </>
          )}
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <QuickCard to="/alerts" icon={<Bell className="text-vaani" />} label={t('live_alerts')} badge={nearAlerts || undefined} />
          <QuickCard to="/map" icon={<MapPin className="text-hazard" />} label={t('nearby_risks')} />
          <QuickCard to="/reports" icon={<FileText className="text-navy-600" />} label={t('my_reports')} />
          <QuickCard to="/tips" icon={<ShieldCheck className="text-safety" />} label={t('safety_tips')} />
        </div>

        {config?.demo_mode && <p className="text-center text-xs text-muted">{t('demo_mode_banner')}</p>}
        <Disclaimer />
      </main>
    </TabPage>
  )
}

function QuickCard({ to, icon, label, badge }: { to: string; icon: React.ReactNode; label: string; badge?: number }) {
  return (
    <Link to={to} className="card relative flex min-h-[96px] flex-col justify-between p-4 transition hover:-translate-y-0.5">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-canvas">{icon}</span>
      <span className="flex items-center justify-between text-[15px] font-semibold leading-tight">
        {label}
        <ChevronRight size={16} className="shrink-0 text-muted" />
      </span>
      {badge ? <span className="absolute right-3 top-3 flex h-6 min-w-6 items-center justify-center rounded-full bg-hazard px-1.5 text-xs font-bold text-white">{badge}</span> : null}
    </Link>
  )
}
