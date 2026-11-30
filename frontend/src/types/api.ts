export type Lang = 'en' | 'te' | 'hi' | 'mr'
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'
export type VerificationStatus = 'single_report' | 'community_corroborated' | 'verified_hotspot'
export type TranscriptSource = 'browser' | 'server' | 'manual' | 'demo_sample'
export type LocationMode = 'demo' | 'device'

export interface LocalizedText {
  hazard_name: string
  level_name: string
  location: string
  actions: string[]
  summary: string
  spoken: string
}

export interface RiskFactor {
  label: string
  points: number
  simulated: boolean
}

export interface Provenance {
  transcript_source: TranscriptSource | string
  analysis: 'ai' | 'rules' | 'rules_fallback' | 'seed'
  analysis_model: string | null
  analysis_note: string | null
  live_reports: number
  demo_reports: number
  rainfall: 'simulated' | 'live' | 'none'
}

export interface NearbyRisk {
  id: number
  hazard_type: string
  hazard_detail: string
  risk_level: RiskLevel
  risk_score: number
  location_key: string | null
  location_text: string
  latitude: number
  longitude: number
  distance_km: number
  created_at: string
  verification_status: VerificationStatus
  corroboration_count: number
  description: string
  is_demo: boolean
  localized: Record<Lang, LocalizedText>
}

export interface Analysis {
  intent: 'report' | 'question'
  hazard_type: string
  hazard_detail: string
  description: string
  severity: string
  location_key: string | null
  location_text: string
  latitude: number | null
  longitude: number | null
  location_basis: 'landmark_in_speech' | 'device_location' | 'demo_location'
  distance_km: number | null
  confidence: number
  verification_status: VerificationStatus
  corroboration_count: number
  verification_explanation: string
  risk_level: RiskLevel
  risk_score: number
  risk_factors: RiskFactor[]
  risk_explanation: string
  recommended_actions: string[]
  localized: Record<Lang, LocalizedText>
  uses_simulated_data: boolean
  data_notice: string | null
  analysis_provider: string
  provenance: Provenance
  nearby_risks: NearbyRisk[]
}

export interface Report {
  id: number
  created_at: string
  transcript: string
  language: Lang
  transcript_source: TranscriptSource | string
  hazard_type: string
  hazard_detail: string
  description: string
  severity: string
  location_key: string | null
  location_text: string
  latitude: number | null
  longitude: number | null
  distance_km: number | null
  confidence: number
  risk_level: RiskLevel
  risk_score: number
  risk_factors: RiskFactor[]
  verification_status: VerificationStatus
  corroboration_count: number
  recommended_actions: string[]
  localized: Record<Lang, LocalizedText>
  analysis_provider: string
  provenance: Provenance
  is_demo: boolean
  is_mine: boolean
  status: string
}

export interface ReportSubmission {
  saved: boolean
  report: Report | null
  analysis: Analysis
}

export interface Alert {
  id: string
  hazard_type: string
  risk_level: RiskLevel
  title: Record<Lang, string>
  location: Record<Lang, string>
  description: Record<Lang, string>
  actions: Record<Lang, string[]>
  latitude: number
  longitude: number
  distance_km: number
  scope: 'near' | 'region'
  created_at: string
  verification_status: VerificationStatus
  corroboration_count: number
  source: string
  simulated: boolean
}

export interface AppConfig {
  demo_mode: boolean
  ai_provider: string
  stt_server_available: boolean
  tts_server_available: boolean
  tts_provider: 'openai' | 'espeak' | 'none'
  stt_provider: 'whisper' | 'none'
  demo_reset_enabled: boolean
  demo_location: { lat: number; lon: number; name: string }
  languages: Lang[]
}
