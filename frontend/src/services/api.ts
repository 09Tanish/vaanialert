import type { Alert, AppConfig, Analysis, Lang, LocationMode, NearbyRisk, Report, ReportSubmission, TranscriptSource } from '../types/api'

const BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

// Used when storage is blocked (private mode): unique per tab session, never shared between users.
let sessionId: string | null = null

/** Anonymous per-device id so "My Reports" shows only this device's reports. No personal data. */
export function clientId(): string {
  try {
    let id = localStorage.getItem('va.clientId')
    if (!id) {
      id = randomId()
      localStorage.setItem('va.clientId', id)
    }
    return id
  } catch {
    sessionId ??= randomId()
    return sessionId
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { 'X-Client-Id': clientId(), ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...init.headers },
    })
  } catch {
    throw new ApiError(0, 'network')
  }
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<T>
}

export interface Position {
  mode: LocationMode
  lat?: number
  lon?: number
}

function posQuery(p: Position): string {
  const q = new URLSearchParams({ location_mode: p.mode })
  if (p.mode === 'device' && p.lat != null && p.lon != null) {
    q.set('lat', String(p.lat))
    q.set('lon', String(p.lon))
  }
  return q.toString()
}

export interface SubmitPayload {
  transcript: string
  language: Lang
  transcript_source: TranscriptSource
  position: Position
}

function body(p: SubmitPayload) {
  return JSON.stringify({
    transcript: p.transcript,
    language: p.language,
    transcript_source: p.transcript_source,
    location_mode: p.position.mode,
    latitude: p.position.mode === 'device' ? p.position.lat ?? null : null,
    longitude: p.position.mode === 'device' ? p.position.lon ?? null : null,
  })
}

export const api = {
  config: () => request<AppConfig>('/api/config'),
  submitReport: (p: SubmitPayload) => request<ReportSubmission>('/api/reports', { method: 'POST', body: body(p) }),
  analyze: (p: SubmitPayload) => request<Analysis>('/api/reports/analyze', { method: 'POST', body: body(p) }),
  transcribe: (audio: Blob, language: Lang) => {
    const fd = new FormData()
    const ext = audio.type.includes('ogg') ? 'ogg' : audio.type.includes('mp4') ? 'm4a' : 'webm'
    fd.append('audio', audio, `report.${ext}`)
    fd.append('language', language)
    return request<{ text: string; provider: string }>('/api/reports/transcribe', { method: 'POST', body: fd })
  },
  myReports: (p: Position) => request<Report[]>(`/api/reports?${posQuery(p)}`),
  report: (id: number, p: Position) => request<Report>(`/api/reports/${id}?${posQuery(p)}`),
  resolve: (id: number) => request<Report>(`/api/reports/${id}/resolve`, { method: 'POST' }),
  nearby: (p: Position) => request<NearbyRisk[]>(`/api/nearby-risks?${posQuery(p)}`),
  alerts: (p: Position) => request<Alert[]>(`/api/alerts?${posQuery(p)}`),
  resetDemo: () => request<{ status: string }>('/api/demo/reset', { method: 'POST' }),
  tts: async (text: string, language: Lang): Promise<Blob> => {
    const res = await fetch(BASE + '/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language }) })
    if (!res.ok) throw new ApiError(res.status, 'tts')
    return res.blob()
  },
}
