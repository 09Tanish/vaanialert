import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { STRINGS, type StringKey } from '../localization/strings'
import { api, type Position } from '../services/api'
import type { AppConfig, Lang, LocationMode } from '../types/api'

interface DeviceFix {
  status: 'idle' | 'locating' | 'ok' | 'error'
  lat?: number
  lon?: number
}

interface AppState {
  lang: Lang | null
  setLang: (l: Lang) => void
  onboarded: boolean
  setOnboarded: (v: boolean) => void
  locationMode: LocationMode
  setLocationMode: (m: LocationMode) => void
  device: DeviceFix
  position: Position
  speechRate: number
  setSpeechRate: (r: number) => void
  config: AppConfig | null
  t: (key: StringKey, vars?: Record<string, string | number>) => string
}

const Ctx = createContext<AppState | null>(null)

function read<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v == null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: settings last for this session only */
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang | null>(() => read<Lang | null>('va.lang', null))
  const [onboarded, setOnboardedState] = useState(() => read('va.onboarded', false))
  const [locationMode, setLocationModeState] = useState<LocationMode>(() => read<LocationMode>('va.locationMode', 'demo'))
  const [speechRate, setSpeechRateState] = useState(() => read('va.speechRate', 0.9))
  const [device, setDevice] = useState<DeviceFix>({ status: 'idle' })
  const [config, setConfig] = useState<AppConfig | null>(null)

  useEffect(() => {
    api.config().then(setConfig).catch(() => setConfig(null))
  }, [])

  useEffect(() => {
    if (lang) document.documentElement.lang = lang
  }, [lang])

  useEffect(() => {
    if (locationMode !== 'device') return
    if (!('geolocation' in navigator)) {
      setDevice({ status: 'error' })
      return
    }
    setDevice({ status: 'locating' })
    const id = navigator.geolocation.watchPosition(
      (p) => setDevice({ status: 'ok', lat: p.coords.latitude, lon: p.coords.longitude }),
      () => setDevice({ status: 'error' }),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [locationMode])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    write('va.lang', l)
  }, [])
  const setOnboarded = useCallback((v: boolean) => {
    setOnboardedState(v)
    write('va.onboarded', v)
  }, [])
  const setLocationMode = useCallback((m: LocationMode) => {
    setLocationModeState(m)
    write('va.locationMode', m)
  }, [])
  const setSpeechRate = useCallback((r: number) => {
    setSpeechRateState(r)
    write('va.speechRate', r)
  }, [])

  const position: Position = useMemo(
    () =>
      locationMode === 'device' && device.status === 'ok'
        ? { mode: 'device', lat: device.lat, lon: device.lon }
        : { mode: 'demo' },
    [locationMode, device],
  )

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      let s = STRINGS[lang ?? 'en'][key] ?? STRINGS.en[key] ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v))
      return s
    },
    [lang],
  )

  const value = useMemo(
    () => ({ lang, setLang, onboarded, setOnboarded, locationMode, setLocationMode, device, position, speechRate, setSpeechRate, config, t }),
    [lang, setLang, onboarded, setOnboarded, locationMode, setLocationMode, device, position, speechRate, setSpeechRate, config, t],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppState & { lang: Lang } {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return { ...ctx, lang: ctx.lang ?? 'en' }
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRawLang() {
  const ctx = useContext(Ctx)
  return ctx?.lang ?? null
}
