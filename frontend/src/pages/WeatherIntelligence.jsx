import { Activity, BarChart3, CloudSun, Grid3x3, Route as RouteIcon, ShieldQuestion } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RouteMap } from '../components/map/RouteMap'
import { Button, CardHeader, EmptyState, RiskBadge, Segmented, Skeleton } from '../components/ui'
import { ForecastSlider } from '../components/weather/ForecastSlider'
import { CorridorHeatmap, DepartureRiskChart, RouteProfileCharts } from '../components/weather/WeatherCharts'
import { WeatherMetrics } from '../components/weather/WeatherMetrics'
import { api } from '../lib/api'
import { shortPlace } from '../lib/format'
import { useAnalysis } from '../state/AnalysisContext'

function Thresholds() {
  const [t, setT] = useState(null)
  useEffect(() => {
    api.thresholds().then(setT).catch(() => {})
  }, [])
  if (!t) return <Skeleton className="h-48" />
  const rows = [
    ['Wind (mph)', t.wind_mph],
    ['Rain (in/hr)', t.rain_in_hr],
    ['Snow (in/hr)', t.snow_in_hr],
  ]
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-[12px]">
          <thead>
            <tr className="text-stone-500">
              <th className="py-1.5 pr-2 font-medium">Factor</th>
              {t.levels.map((l) => (
                <th key={l.value} className="px-1 py-1.5 font-medium">
                  <RiskBadge level={l.value} size="sm" />
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.map(([label, ranges]) => (
              <tr key={label} className="border-t border-stone-100">
                <td className="py-2 pr-2 font-medium text-stone-700">{label}</td>
                {ranges.map((r) => (
                  <td key={r.level} className="whitespace-nowrap px-1 py-2 text-stone-600">
                    {r.range}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <div className="eyebrow mb-1.5">Load-weight rules</div>
        <ul className="space-y-1 text-[12.5px] text-stone-600">
          {t.load_rules.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-stone-400" />
              {r}
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[11.5px] leading-snug text-stone-500">
        A checkpoint's risk is the worst of its wind, rain, snow and load levels. Route risk miles count the distance each checkpoint represents (halfway to its neighbours).
      </p>
    </div>
  )
}

export default function WeatherIntelligence() {
  const { analysis, routes, selectedRoute, selectRoute, status } = useAnalysis()

  if (!analysis) {
    return (
      <div className="card">
        {status === 'loading' ? (
          <div className="space-y-4 p-6">
            <Skeleton className="h-6 w-60" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-72 w-full" />
          </div>
        ) : (
          <EmptyState
            icon={CloudSun}
            title="No route analysis yet"
            description="Weather Intelligence visualises the forecast along your routes. Analyze a trip in the Route Planner first."
            action={
              <Link to="/planner">
                <Button variant="primary" icon={RouteIcon}>
                  Open Route Planner
                </Button>
              </Link>
            }
            className="py-20"
          />
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="eyebrow">Trip corridor</div>
            <div className="text-[15px] font-semibold">
              {shortPlace(analysis.request.origin.name)} → {shortPlace(analysis.request.destination.name)}
            </div>
          </div>
          <Segmented
            ariaLabel="Route"
            value={selectedRoute.id}
            onChange={selectRoute}
            options={routes.map((r) => ({ value: r.id, label: `Route ${r.id}` }))}
          />
        </div>
        <ForecastSlider />
      </section>

      <WeatherMetrics />

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="card overflow-hidden">
          <RouteMap className="h-[420px] lg:h-[480px]" showRouteChips={false} />
        </section>
        <section className="card">
          <CardHeader icon={ShieldQuestion} title="Risk thresholds" description="Applied to every checkpoint by the scoring engine." />
          <div className="p-5">
            <Thresholds />
          </div>
        </section>
      </div>

      <section className="card">
        <CardHeader icon={Grid3x3} title="Weather risk heatmap" description={`Risk at each checkpoint along Route ${selectedRoute.id}, by factor or by departure time.`} />
        <div className="p-5">
          <CorridorHeatmap />
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card">
          <CardHeader icon={Activity} title="Corridor weather profile" description="Forecast conditions at each checkpoint's ETA." />
          <div className="p-5">
            <RouteProfileCharts />
          </div>
        </section>
        <section className="card">
          <CardHeader icon={BarChart3} title="Risk miles by departure time" description="Severe + high-risk miles per route. Click to preview a departure." />
          <div className="p-5">
            <DepartureRiskChart />
          </div>
        </section>
      </div>
    </div>
  )
}
