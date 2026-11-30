import { useApp } from '../hooks/useApp'
import type { RiskLevel } from '../types/api'
import { RISK_STYLE } from './riskStyle'


export function RiskBadge({ level, solid = false, large = false }: { level: RiskLevel; solid?: boolean; large?: boolean }) {
  const { t } = useApp()
  const s = RISK_STYLE[level]
  return (
    <span
      className={`chip uppercase tracking-wide ${large ? 'px-3 py-1.5 text-sm' : ''} ${solid ? s.solid : `${s.bg} ${s.text}`}`}
      data-testid="risk-badge"
    >
      {t(`level_${level}`)}
    </span>
  )
}
