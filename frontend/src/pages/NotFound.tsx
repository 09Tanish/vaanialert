import { Link } from 'react-router-dom'
import { Frame } from '../components/AppShell'
import { LogoIcon } from '../components/Logo'
import { useApp } from '../hooks/useApp'

export default function NotFound() {
  const { t } = useApp()
  return (
    <Frame>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <LogoIcon className="h-16 w-16" />
        <h1 className="text-lg font-semibold">{t('not_found')}</h1>
        <Link to="/home" className="btn-primary">
          {t('go_home')}
        </Link>
      </div>
    </Frame>
  )
}
