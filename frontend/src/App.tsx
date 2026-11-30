import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Frame } from './components/AppShell'
import { Loading } from './components/States'
import { AppProvider, useRawLang } from './hooks/useApp'
import Alerts from './pages/Alerts'
import Answer from './pages/Answer'
import Home from './pages/Home'
import LanguageSelect from './pages/LanguageSelect'
import MyReports from './pages/MyReports'
import NotFound from './pages/NotFound'
import Onboarding from './pages/Onboarding'
import Profile from './pages/Profile'
import Report from './pages/Report'
import ReportDetail from './pages/ReportDetail'
import SafetyTips from './pages/SafetyTips'
import Splash from './pages/Splash'

// Leaflet is only needed on the map screen.
const Nearby = lazy(() => import('./pages/Nearby'))

function NeedsLanguage({ children }: { children: ReactNode }) {
  return useRawLang() ? children : <Navigate to="/language" replace />
}

export default function App() {
  const guard = (el: ReactNode) => <NeedsLanguage>{el}</NeedsLanguage>
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Splash />} />
          <Route path="/language" element={<LanguageSelect />} />
          <Route path="/welcome" element={guard(<Onboarding />)} />
          <Route path="/home" element={guard(<Home />)} />
          <Route path="/report" element={guard(<Report />)} />
          <Route path="/reports" element={guard(<MyReports />)} />
          <Route path="/reports/:id" element={guard(<ReportDetail />)} />
          <Route path="/answer" element={guard(<Answer />)} />
          <Route
            path="/map"
            element={guard(
              <Suspense fallback={<Frame><Loading /></Frame>}>
                <Nearby />
              </Suspense>,
            )}
          />
          <Route path="/alerts" element={guard(<Alerts />)} />
          <Route path="/tips" element={guard(<SafetyTips />)} />
          <Route path="/profile" element={guard(<Profile />)} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  )
}
