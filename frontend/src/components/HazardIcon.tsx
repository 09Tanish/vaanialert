import { CloudRain, Construction, Droplets, Mountain, TreeDeciduous, TriangleAlert, Waves, Zap, Landmark, type LucideIcon } from 'lucide-react'
import type { RiskLevel } from '../types/api'
import { RISK_STYLE } from './riskStyle'

const ICONS: Record<string, LucideIcon> = {
  flooding: Waves,
  stream_overflow: Waves,
  waterlogging: Droplets,
  heavy_rain: CloudRain,
  road_block: Construction,
  landslide: Mountain,
  power_line: Zap,
  fallen_tree: TreeDeciduous,
  unsafe_structure: Landmark,
  other: TriangleAlert,
}

export function hazardIcon(type: string): LucideIcon {
  return ICONS[type] ?? TriangleAlert
}

export function HazardIcon({ type, level, size = 'md' }: { type: string; level?: RiskLevel; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = hazardIcon(type)
  const s = level ? RISK_STYLE[level] : { bg: 'bg-vaani-50', text: 'text-vaani' }
  const box = size === 'lg' ? 'h-14 w-14 rounded-2xl' : size === 'sm' ? 'h-9 w-9 rounded-xl' : 'h-11 w-11 rounded-xl'
  const ic = size === 'lg' ? 28 : size === 'sm' ? 18 : 22
  return (
    <span className={`${box} ${s.bg} ${s.text} inline-flex shrink-0 items-center justify-center`} aria-hidden>
      <Icon size={ic} strokeWidth={2.2} />
    </span>
  )
}
