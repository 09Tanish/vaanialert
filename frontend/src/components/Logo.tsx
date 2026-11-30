export function Logo({ className = 'h-8' }: { className?: string }) {
  return <img src="/assets/vaanialert-logo.png" alt="VaaniAlert" className={`${className} w-auto select-none`} draggable={false} />
}

export function LogoIcon({ className = 'h-10 w-10', onDark = false }: { className?: string; onDark?: boolean }) {
  const img = <img src="/assets/vaanialert-icon.png" alt="" className="h-full w-full object-contain" draggable={false} />
  return onDark ? <span className={`${className} inline-block rounded-full bg-white p-1.5`}>{img}</span> : <span className={`${className} inline-block`}>{img}</span>
}
