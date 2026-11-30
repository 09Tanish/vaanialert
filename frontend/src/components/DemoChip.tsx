import { FlaskConical } from 'lucide-react'
import { useApp } from '../hooks/useApp'

/** Marks seeded / simulated records so they are never mistaken for real community reports. */
export function DemoChip({ className = '' }: { className?: string }) {
  const { t } = useApp()
  return (
    <span className={`chip shrink-0 bg-vaani-50 text-vaani ${className}`} title={t('simulated_notice')} data-testid="demo-chip">
      <FlaskConical size={12} aria-hidden /> {t('demo_data')}
    </span>
  )
}
