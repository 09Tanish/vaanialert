import type { RiskLevel } from '../types/api'

export const RISK_STYLE: Record<RiskLevel, { bg: string; text: string; solid: string; ring: string; hex: string }> = {
  CRITICAL: { bg: 'bg-hazard-50', text: 'text-hazard-700', solid: 'bg-hazard-700 text-white', ring: 'ring-hazard-700/30', hex: '#B8352B' },
  HIGH: { bg: 'bg-hazard-50', text: 'text-hazard', solid: 'bg-hazard text-white', ring: 'ring-hazard/30', hex: '#E65A4F' },
  MODERATE: { bg: 'bg-moderate-50', text: 'text-moderate', solid: 'bg-moderate text-white', ring: 'ring-moderate/30', hex: '#D98A00' },
  LOW: { bg: 'bg-safety-50', text: 'text-safety', solid: 'bg-safety text-white', ring: 'ring-safety/30', hex: '#239447' },
}
