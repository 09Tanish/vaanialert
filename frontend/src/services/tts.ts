/**
 * Text-to-speech. Prefers a matching browser voice (SpeechSynthesis). If the device has no voice
 * for the language, the caller can use the server provider (if configured) or show text only.
 * We never read Telugu/Hindi/Marathi text with a mismatched voice.
 */
import { api } from './api'
import { localeFor } from '../localization/strings'
import type { Lang } from '../types/api'

export type VoiceRoute = 'browser' | 'server' | 'none'

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null
let currentAudio: HTMLAudioElement | null = null

export function loadVoices(timeoutMs = 1200): Promise<SpeechSynthesisVoice[]> {
  if (!synth) return Promise.resolve([])
  const now = synth.getVoices()
  if (now.length) return Promise.resolve(now)
  return new Promise((resolve) => {
    const done = () => resolve(synth.getVoices())
    synth.addEventListener('voiceschanged', done, { once: true })
    setTimeout(done, timeoutMs)
  })
}

export async function findVoice(lang: Lang): Promise<SpeechSynthesisVoice | undefined> {
  const voices = await loadVoices()
  const locale = localeFor(lang).toLowerCase()
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-')
  return voices.find((v) => norm(v) === locale) ?? voices.find((v) => norm(v).startsWith(lang + '-') || norm(v) === lang)
}

export async function voiceRoute(lang: Lang, serverAvailable: boolean): Promise<VoiceRoute> {
  if (await findVoice(lang)) return 'browser'
  return serverAvailable ? 'server' : 'none'
}

export function stopSpeaking() {
  synth?.cancel()
  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }
}

export async function speak(
  text: string,
  lang: Lang,
  opts: { rate?: number; route: VoiceRoute; onEnd?: () => void },
): Promise<void> {
  stopSpeaking()
  if (opts.route === 'browser' && synth) {
    const voice = await findVoice(lang)
    // Chrome stops long utterances after ~15 s, so queue one utterance per sentence.
    const parts = text.split(/(?<=[.!?।])\s+/).filter(Boolean)
    parts.forEach((part, i) => {
      const u = new SpeechSynthesisUtterance(part)
      u.lang = localeFor(lang)
      if (voice) u.voice = voice
      u.rate = opts.rate ?? 0.9
      if (i === parts.length - 1) {
        u.onend = () => opts.onEnd?.()
        u.onerror = () => opts.onEnd?.()
      }
      synth.speak(u)
    })
    return
  }
  if (opts.route === 'server') {
    const blob = await api.tts(text, lang)
    const audio = new Audio(URL.createObjectURL(blob))
    audio.playbackRate = Math.min(Math.max(opts.rate ?? 1, 0.7), 1.3)
    audio.onended = () => opts.onEnd?.()
    currentAudio = audio
    await audio.play()
    return
  }
  throw new Error('no-voice')
}
