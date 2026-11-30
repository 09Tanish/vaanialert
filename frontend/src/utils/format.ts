import type { StringKey } from '../localization/strings'

type T = (key: StringKey, vars?: Record<string, string | number>) => string

export function timeAgo(iso: string, t: T): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (mins < 1) return t('just_now')
  if (mins < 60) return t('minutes_ago', { n: mins })
  const h = Math.round(mins / 60)
  if (h < 48) return t('hours_ago', { n: h })
  return t('days_ago', { n: Math.round(h / 24) })
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
