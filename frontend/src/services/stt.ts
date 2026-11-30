/**
 * Speech-to-text providers. The UI talks to this interface, so providers can be swapped
 * without touching screens.
 *
 * - BrowserLiveTranscriber: Web Speech API (live, on-device or browser cloud service).
 * - serverTranscriber: uploads the recorded audio to the backend (/api/reports/transcribe),
 *   which forwards it to a Whisper-compatible provider when one is configured.
 * If neither is available, the UI asks the user to type, or offers a clearly labelled demo sample.
 */
import { api } from './api'
import { localeFor } from '../localization/strings'
import type { Lang } from '../types/api'

export interface LiveTranscriber {
  readonly supported: boolean
  start(lang: Lang, onText: (text: string) => void): void
  stop(): string
  abort(): void
}

// Minimal typings for the (still prefixed in Chrome) Web Speech API.
interface SRAlternative { transcript: string }
interface SRResult { isFinal: boolean; 0: SRAlternative; length: number }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((e: SREvent) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SRCtor = new () => SpeechRecognitionLike

function getCtor(): SRCtor | null {
  const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const browserSttSupported = () => getCtor() !== null

export class BrowserLiveTranscriber implements LiveTranscriber {
  private rec: SpeechRecognitionLike | null = null
  private finalText = ''
  private interim = ''
  private active = false
  private fatal = false
  /** Last unrecoverable recognition error (e.g. 'network', 'language-not-supported'), if any. */
  error: string | null = null
  readonly supported = getCtor() !== null

  start(lang: Lang, onText: (text: string) => void) {
    const Ctor = getCtor()
    if (!Ctor) return
    this.finalText = ''
    this.interim = ''
    this.active = true
    this.fatal = false
    this.error = null
    const rec = new Ctor()
    rec.lang = localeFor(lang)
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) this.finalText += r[0].transcript.trim() + ' '
        else interim += r[0].transcript
      }
      this.interim = interim
      onText(this.current())
    }
    rec.onerror = (e) => {
      // 'no-speech' and 'aborted' are recoverable; anything else (network, not-allowed, language) stops live mode.
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        this.fatal = true
        this.error = e.error
      }
    }
    rec.onend = () => {
      // Chrome ends recognition after silence; keep listening while the user is still recording.
      if (this.active && !this.fatal) {
        try {
          rec.start()
        } catch {
          /* already started */
        }
      }
    }
    this.rec = rec
    try {
      rec.start()
    } catch {
      this.fatal = true
      this.error = 'start-failed'
    }
  }

  private current() {
    return (this.finalText + this.interim).replace(/\s+/g, ' ').trim()
  }

  stop(): string {
    this.active = false
    try {
      this.rec?.stop()
    } catch {
      /* ignore */
    }
    return this.current()
  }

  abort() {
    this.active = false
    try {
      this.rec?.abort()
    } catch {
      /* ignore */
    }
  }
}

export async function serverTranscribe(audio: Blob, lang: Lang): Promise<string> {
  const res = await api.transcribe(audio, lang)
  return res.text
}
