import { useCallback, useEffect, useRef, useState } from 'react'

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'stopped' | 'denied' | 'unsupported' | 'error'

const BARS = 36

/** Real microphone recording with MediaRecorder plus live audio levels for the waveform. */
export function useRecorder(maxSeconds = 60) {
  const [status, setStatus] = useState<RecorderStatus>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [levels, setLevels] = useState<number[]>(() => Array(BARS).fill(0.05))
  const [audio, setAudio] = useState<Blob | null>(null)

  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const ctx = useRef<AudioContext | null>(null)
  const raf = useRef<number>(0)
  const timer = useRef<number>(0)
  const discard = useRef(false)

  const cleanup = useCallback(() => {
    cancelAnimationFrame(raf.current)
    clearInterval(timer.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    ctx.current?.close().catch(() => {})
    ctx.current = null
  }, [])

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
    else cleanup()
  }, [cleanup])

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setStatus('unsupported')
      return
    }
    setStatus('requesting')
    setAudio(null)
    setElapsed(0)
    chunks.current = []
    discard.current = false
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    } catch (e) {
      const name = (e as DOMException)?.name
      setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
      return
    }

    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m))
    const rec = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined)
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
    rec.onstop = () => {
      cleanup()
      if (discard.current) return
      setAudio(new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' }))
      setStatus('stopped')
    }
    recorder.current = rec
    rec.start(250)

    // Waveform from the live microphone signal.
    try {
      const ac = new AudioContext()
      const analyser = ac.createAnalyser()
      analyser.fftSize = 1024
      ac.createMediaStreamSource(stream.current).connect(analyser)
      ctx.current = ac
      const buf = new Uint8Array(analyser.fftSize)
      let last = 0
      const tick = (now: number) => {
        raf.current = requestAnimationFrame(tick)
        if (now - last < 70) return
        last = now
        analyser.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += ((v - 128) / 128) ** 2
        const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4)
        setLevels((prev) => [...prev.slice(1), Math.max(0.05, rms)])
      }
      raf.current = requestAnimationFrame(tick)
    } catch {
      /* waveform is decorative; recording still works */
    }

    const started = Date.now()
    timer.current = window.setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000)
      setElapsed(s)
      if (s >= maxSeconds) stop()
    }, 250)
    setStatus('recording')
  }, [cleanup, maxSeconds, stop])

  const cancel = useCallback(() => {
    discard.current = true
    stop()
    setAudio(null)
    setStatus('idle')
  }, [stop])

  const reset = useCallback(() => {
    setAudio(null)
    setElapsed(0)
    setLevels(Array(BARS).fill(0.05))
    setStatus('idle')
  }, [])

  useEffect(
    () => () => {
      discard.current = true
      if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
      cleanup()
    },
    [cleanup],
  )

  return { status, elapsed, levels, audio, start, stop, cancel, reset }
}
