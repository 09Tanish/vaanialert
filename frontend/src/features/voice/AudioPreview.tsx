import { Pause, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../hooks/useApp'
import { mmss } from '../../utils/format'

export function AudioPreview({ blob, seconds }: { blob: Blob; seconds: number }) {
  const { t } = useApp()
  const url = useMemo(() => URL.createObjectURL(blob), [blob])
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  const toggle = () => {
    const a = ref.current
    if (!a) return
    if (a.paused) void a.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    else a.pause()
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-card" data-testid="audio-preview">
      <audio
        ref={ref}
        src={url}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setPos(0)
        }}
        onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
      />
      <button onClick={toggle} className="flex h-12 w-12 items-center justify-center rounded-full bg-vaani text-white" aria-label={playing ? t('pause') : t('play')}>
        {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
      </button>
      <div className="flex-1">
        <p className="text-sm font-semibold">{t('your_recording')}</p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-vaani transition-all" style={{ width: `${seconds ? Math.min(100, (pos / seconds) * 100) : 0}%` }} />
        </div>
      </div>
      <span className="tabular-nums text-sm text-muted">{mmss(seconds)}</span>
    </div>
  )
}
