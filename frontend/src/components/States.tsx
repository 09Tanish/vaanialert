import { CloudOff, Inbox, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../hooks/useApp'
import { ApiError } from '../services/api'

export function Loading({ label }: { label?: string }) {
  const { t } = useApp()
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted" role="status">
      <Loader2 className="animate-spin text-vaani" size={28} />
      <span className="text-sm">{label ?? t('loading')}</span>
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useApp()
  const network = error instanceof ApiError && error.status === 0
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
      <CloudOff className="text-hazard" size={32} />
      <p className="font-medium">{network ? t('error_network') : t('error_generic')}</p>
      {onRetry && (
        <button className="btn-secondary" onClick={onRetry}>
          {t('retry')}
        </button>
      )}
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-10 text-center">
      <Inbox className="text-muted" size={32} />
      <p className="font-semibold">{title}</p>
      {body && <p className="text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
