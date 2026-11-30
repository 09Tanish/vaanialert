export function Waveform({ levels, active, color = 'bg-vaani' }: { levels: number[]; active: boolean; color?: string }) {
  return (
    <div className="flex h-16 items-center justify-center gap-[3px]" aria-hidden>
      {levels.map((v, i) => (
        <span
          key={i}
          className={`w-[4px] rounded-full ${color} transition-[height] duration-75`}
          style={{ height: `${Math.round((active ? v : 0.06) * 100)}%`, opacity: 0.35 + 0.65 * (i / levels.length) }}
        />
      ))}
    </div>
  )
}
