import { CloudRain, MapPin, Mic, ShieldCheck, Users, AudioLines } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Frame } from '../components/AppShell'
import { useApp } from '../hooks/useApp'

const SLIDES = [
  { title: 'onb1_title', body: 'onb1_body', art: <Art main={Mic} side={AudioLines} from="from-vaani-100" /> },
  { title: 'onb2_title', body: 'onb2_body', art: <Art main={MapPin} side={CloudRain} from="from-sky-100" /> },
  { title: 'onb3_title', body: 'onb3_body', art: <Art main={ShieldCheck} side={Users} from="from-safety-50" /> },
] as const

function Art({ main: Main, side: Side, from }: { main: typeof Mic; side: typeof Mic; from: string }) {
  return (
    <div className={`relative mx-auto flex aspect-square w-full max-w-[280px] items-center justify-center rounded-[40%] bg-gradient-to-br ${from} to-white`}>
      <div className="flex h-32 w-32 items-center justify-center rounded-full bg-white shadow-card">
        <Main size={64} className="text-vaani" strokeWidth={1.8} />
      </div>
      <div className="absolute right-6 top-8 flex h-16 w-16 items-center justify-center rounded-2xl bg-navy text-white shadow-card">
        <Side size={30} />
      </div>
      <div className="absolute bottom-10 left-6 h-5 w-5 rounded-full bg-safety" />
      <div className="absolute bottom-16 left-14 h-3 w-3 rounded-full bg-vaani" />
    </div>
  )
}

export default function Onboarding() {
  const [i, setI] = useState(0)
  const { t, setOnboarded } = useApp()
  const navigate = useNavigate()
  const finish = () => {
    setOnboarded(true)
    navigate('/home', { replace: true })
  }
  const slide = SLIDES[i]
  return (
    <Frame>
      <div className="flex flex-1 flex-col px-6 pb-8 pt-[max(20px,env(safe-area-inset-top))]">
        <button className="btn-ghost ml-auto min-h-[40px] text-sm text-muted" onClick={finish}>
          {t('skip')}
        </button>
        <div key={i} className="flex flex-1 animate-fadeUp flex-col justify-center">
          {slide.art}
          <h1 className="mt-10 text-center text-2xl font-bold leading-tight">{t(slide.title)}</h1>
          <p className="mx-auto mt-3 max-w-xs text-center text-[15px] leading-relaxed text-muted">{t(slide.body)}</p>
        </div>
        <div className="my-6 flex justify-center gap-2" aria-hidden>
          {SLIDES.map((_, j) => (
            <span key={j} className={`h-2 rounded-full transition-all ${j === i ? 'w-6 bg-vaani' : 'w-2 bg-slate-300'}`} />
          ))}
        </div>
        <button className="btn-primary w-full text-lg" onClick={() => (i < SLIDES.length - 1 ? setI(i + 1) : finish())} data-testid="onboarding-next">
          {i < SLIDES.length - 1 ? t('next') : t('get_started')}
        </button>
      </div>
    </Frame>
  )
}
