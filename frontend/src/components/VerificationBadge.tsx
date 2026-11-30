import { BadgeCheck, ShieldQuestion, Users } from 'lucide-react'
import { useApp } from '../hooks/useApp'
import type { VerificationStatus } from '../types/api'

export function verificationText(status: VerificationStatus, n: number, t: ReturnType<typeof useApp>['t']) {
  if (status === 'verified_hotspot') return t('v_hotspot', { n })
  if (status === 'community_corroborated') return t('v_corroborated', { n })
  return t('v_single')
}

export function VerificationBadge({ status, count, compact = false }: { status: VerificationStatus; count: number; compact?: boolean }) {
  const { t } = useApp()
  const Icon = status === 'verified_hotspot' ? BadgeCheck : status === 'community_corroborated' ? Users : ShieldQuestion
  const color = status === 'single_report' ? 'text-muted' : 'text-safety'
  return (
    <span className={`inline-flex items-center gap-1.5 ${compact ? 'text-xs' : 'text-sm'} font-medium ${color}`}>
      <Icon size={compact ? 14 : 16} className="shrink-0" />
      <span>{verificationText(status, count, t)}</span>
    </span>
  )
}
