import { Bell, ChevronLeft, FileText, Home, Map, UserRound } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useApp } from '../hooks/useApp'
import { canGoBackInApp } from '../utils/history'

/** Centered phone-width column on desktop, full-bleed on mobile. */
export function Frame({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <div className="min-h-dvh bg-[radial-gradient(1200px_500px_at_-10%_-10%,#FFE6CF_0%,transparent_60%),radial-gradient(900px_400px_at_110%_110%,#EAF6EE_0%,transparent_60%)]">
      <div className={`relative mx-auto flex min-h-dvh w-full max-w-md flex-col ${dark ? 'bg-navy text-white' : 'bg-canvas'} sm:shadow-2xl`}>
        {children}
      </div>
    </div>
  )
}

export function PageHeader({ title, back = true, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate()
  const { t } = useApp()
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 bg-canvas/90 px-3 pb-2 pt-[max(12px,env(safe-area-inset-top))] backdrop-blur">
      {back && (
        <button onClick={() => (canGoBackInApp() ? navigate(-1) : navigate('/home', { replace: true }))} className="btn-ghost min-h-[44px] px-2" aria-label={t('back')}>
          <ChevronLeft size={24} />
        </button>
      )}
      <h1 className={`flex-1 text-lg font-semibold ${back ? '' : 'pl-2'}`}>{title}</h1>
      {right}
    </header>
  )
}

const NAV = [
  { to: '/home', icon: Home, key: 'nav_home' },
  { to: '/map', icon: Map, key: 'nav_map' },
  { to: '/reports', icon: FileText, key: 'nav_reports' },
  { to: '/alerts', icon: Bell, key: 'nav_alerts' },
  { to: '/profile', icon: UserRound, key: 'nav_profile' },
] as const

export function BottomNav() {
  const { t } = useApp()
  return (
    <nav className="sticky bottom-0 z-30 mt-auto grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]" aria-label="Main">
      {NAV.map(({ to, icon: Icon, key }) => (
        <NavLink
          key={to}
          to={to}
          onClick={(e) => {
            // Re-tapping the current tab scrolls back to the top, like native apps.
            if (e.currentTarget.getAttribute('aria-current') === 'page') {
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }
          }}
          className={({ isActive }) =>
            `flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${isActive ? 'text-vaani' : 'text-muted hover:text-navy'}`
          }
        >
          {({ isActive }) => (
            <>
              <Icon size={22} strokeWidth={isActive ? 2.4 : 2} />
              <span className="max-w-full truncate px-1">{t(key)}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function TabPage({ children }: { children: ReactNode }) {
  return (
    <Frame>
      <div className="flex flex-1 flex-col">{children}</div>
      <BottomNav />
    </Frame>
  )
}
