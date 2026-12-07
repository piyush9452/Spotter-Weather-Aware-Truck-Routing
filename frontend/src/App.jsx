import { Compass } from 'lucide-react'
import { lazy } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/layout/AppShell'
import { Button, EmptyState } from './components/ui'
import { AnalysisProvider } from './state/AnalysisContext'
import { ToastProvider } from './state/ToastContext'

const Overview = lazy(() => import('./pages/Overview'))
const RoutePlanner = lazy(() => import('./pages/RoutePlanner'))
const WeatherIntelligence = lazy(() => import('./pages/WeatherIntelligence'))
const SavedRoutes = lazy(() => import('./pages/SavedRoutes'))
const TripHistory = lazy(() => import('./pages/TripHistory'))
const Settings = lazy(() => import('./pages/Settings'))

function NotFound() {
  return (
    <div className="card">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="This page doesn't exist."
        action={<Link to="/"><Button variant="primary">Back to overview</Button></Link>}
        className="py-20"
      />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AnalysisProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<Overview />} />
                <Route path="planner" element={<RoutePlanner />} />
                <Route path="weather" element={<WeatherIntelligence />} />
                <Route path="saved" element={<SavedRoutes />} />
                <Route path="history" element={<TripHistory />} />
                <Route path="settings" element={<Settings />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
        </AnalysisProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
