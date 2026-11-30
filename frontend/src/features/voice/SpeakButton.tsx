import { Square, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useApp } from '../../hooks/useApp'
import { nativeName } from '../../localization/strings'
import { speak, stopSpeaking, voiceRoute } from '../../services/tts'

/** Compact listen button for short texts (tips, alerts). Shows a note when no voice exists. */
export function SpeakButton({ text }: { text: string }) {
  const { t, lang, speechRate, config } = useApp()
  const [state, setState] = useState<'idle' | 'playing' | 'none'>('idle')
  useEffect(() => () => stopSpeaking(), [])

  const onClick = async () => {
    if (state === 'playing') {
      stopSpeaking()
      setState('idle')
      return
    }
    const route = await voiceRoute(lang, !!config?.tts_server_available)
    if (route === 'none') {
      setState('none')
      return
    }
    setState('playing')
    try {
      await speak(text, lang, { route, rate: speechRate, onEnd: () => setState('idle') })
    } catch {
      setState('none')
    }
  }
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button onClick={onClick} className="chip min-h-[36px] border border-slate-200 bg-white px-3 text-sm text-navy" aria-label={t('listen')}>
        {state === 'playing' ? <Square size={14} fill="currentColor" /> : <Volume2 size={16} className="text-vaani" />}
        {state === 'playing' ? t('stop_audio') : t('listen')}
      </button>
      {state === 'none' && <span className="max-w-[220px] text-right text-[11px] text-muted">{t('no_voice', { lang: nativeName(lang) })}</span>}
    </span>
  )
}
