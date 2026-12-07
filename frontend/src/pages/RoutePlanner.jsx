import { AlertCircle, Navigation, RefreshCw } from 'lucide-react'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { RouteMap } from '../components/map/RouteMap'
import { RouteForm } from '../components/planner/RouteForm'
import { RecommendationPanel } from '../components/routes/RecommendationPanel'
import { RouteCards } from '../components/routes/RouteCards'
import { Button, CardHeader } from '../components/ui'
import { ForecastSlider } from '../components/weather/ForecastSlider'
import { fmtDayTime, fmtLbs, shortPlace } from '../lib/format'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useAnalysis } from '../state/AnalysisContext'

export default function RoutePlanner() {
  const { analysis, status, error, loadAnalysis, selectRoute } = useAnalysis()
  const [params, setParams] = useSearchParams()
  // Rendered once: beside the form on wide screens, below the route cards otherwise.
  const wide = useMediaQuery('(min-width: 1280px)')

  useEffect(() => {
    const id = params.get('analysis')
    if (!id) return
    const route = params.get('route') || undefined
    loadAnalysis(id, { routeId: route }).then(() => {
      if (route) selectRoute(route)
      setParams({}, { replace: true })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  return (
    <div className="grid gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
      <div className="space-y-5">
        <section className="card">
          <CardHeader icon={Navigation} title="Route configuration" description="Three routes, scored on forecast weather at each ETA." />
          <div className="p-5">
            <RouteForm />
          </div>
        </section>
        {wide && <RecommendationPanel />}
      </div>

      <div className="min-w-0 space-y-5">
        {status === 'error' && (
          <div className="flex animate-slide-up items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="flex-1">
              <p className="text-sm font-semibold text-red-900">We couldn't analyze these routes</p>
              <p className="mt-0.5 text-[13px] text-red-800">{error?.message}</p>
            </div>
            {analysis && (
              <Button size="sm" icon={RefreshCw} onClick={() => loadAnalysis(analysis.id)}>
                Show previous
              </Button>
            )}
          </div>
        )}

        <section className="card overflow-hidden">
          {analysis && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-stone-100 px-4 py-2.5 text-[12.5px] text-stone-600">
              <span className="font-semibold text-stone-900">
                {shortPlace(analysis.request.origin.name)} → {shortPlace(analysis.request.destination.name)}
              </span>
              <span>Departs {fmtDayTime(new Date(analysis.request.departure_unix * 1000))}</span>
              <span>{fmtLbs(analysis.request.load_lbs)}</span>
              <span>Every {analysis.request.interval_miles} mi</span>
              <span className="ml-auto text-[11px] text-stone-400">{analysis.sources.routing} · {analysis.sources.weather}</span>
            </div>
          )}
          <RouteMap className="h-[460px] sm:h-[540px] 2xl:h-[620px]" />
          {analysis && (
            <div className="border-t border-stone-100 px-4 pb-3 pt-3.5">
              <ForecastSlider />
            </div>
          )}
        </section>

        <RouteCards />

        {!wide && <RecommendationPanel />}
      </div>
    </div>
  )
}
