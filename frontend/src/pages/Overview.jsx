import { ArrowRight, Bookmark, CloudSun, FileSearch, History, Milestone, Route as RouteIcon, ShieldCheck, Weight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useWeatherStatus } from '../components/layout/WeatherStatus'
import { Badge, Button, CardHeader, EmptyState, Metric, Skeleton, cx } from '../components/ui'
import { api } from '../lib/api'
import { fmtDayTime, fmtDuration, fmtNum, relativeTime, shortPlace } from '../lib/format'
import { ROUTE_COLORS } from '../lib/risk'
import { useAnalysis } from '../state/AnalysisContext'

export const VERDICT_BADGE = {
  clear: ['Clear', 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'],
  moderate: ['Proceed with care', 'bg-yellow-50 text-yellow-800 ring-yellow-600/25'],
  caution: ['Weather caution', 'bg-red-50 text-red-700 ring-red-600/20'],
}

export default function Overview() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const { analysis } = useAnalysis()
  const wx = useWeatherStatus()
  const navigate = useNavigate()

  useEffect(() => {
    api.overview().then(setData).catch(setError)
  }, [])

  const rec = analysis?.recommendations[0]
  const recRoute = analysis?.routes.find((r) => r.id === rec?.route_id)

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-navy-900 px-6 py-7 text-white shadow-card sm:px-8">
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #fff 1px, transparent 0)', backgroundSize: '22px 22px' }} />
        <svg className="absolute -right-10 bottom-0 h-full w-[55%] opacity-40" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden>
          <path d="M0 130 C 80 40, 140 150, 220 80 S 340 30, 400 60" fill="none" stroke="#33A2A7" strokeWidth="3" strokeDasharray="2 8" strokeLinecap="round" />
          <path d="M0 140 C 90 100, 160 120, 240 110 S 350 70, 400 90" fill="none" stroke="#68C2C6" strokeWidth="2" opacity="0.6" />
        </svg>
        <div className="relative max-w-xl">
          <Badge className="bg-white/10 text-brand-200 ring-white/15">Weather-aware dispatch</Badge>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight sm:text-[26px]">Route around the weather, not into it.</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-slate-300">
            Compare three truck routes against hourly forecasts at every checkpoint's ETA, adjusted for your load weight.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link to="/planner">
              <Button variant="primary" icon={RouteIcon} className="!bg-brand-500 hover:!bg-brand-400">
                Plan a route
              </Button>
            </Link>
            {analysis && (
              <Link to="/weather">
                <Button className="!border-white/15 !bg-white/5 !text-white hover:!bg-white/10" icon={CloudSun}>
                  Weather intelligence
                </Button>
              </Link>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {data ? (
          <>
            <Metric label="Analyses run" value={fmtNum(data.total_analyses)} sub="All trips in history" icon={FileSearch} />
            <Metric label="Route miles analyzed" value={fmtNum(data.route_miles_analyzed)} sub="Across all alternatives" icon={Milestone} />
            <Metric label="Severe miles avoided" value={fmtNum(data.severe_miles_avoided, 1)} sub="Recommended vs worst route" icon={ShieldCheck} tone="text-brand-600" />
            <Metric label="Average load" value={data.avg_load_lbs ? `${fmtNum(data.avg_load_lbs)} lb` : '—'} sub={`${data.saved_routes} saved routes`} icon={Weight} />
          </>
        ) : error ? (
          <div className="col-span-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error.message}</div>
        ) : (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[98px] rounded-2xl" />)
        )}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className="card">
          <CardHeader
            icon={History}
            title="Recent analyses"
            description="Reopen any trip with its original forecast snapshot."
            action={
              <Link to="/history" className="flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="p-2 pt-3">
            {!data ? (
              <div className="space-y-2 p-3">
                {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}
              </div>
            ) : data.recent.length === 0 ? (
              <EmptyState icon={RouteIcon} title="No trips analyzed yet" description="Your route analyses will appear here." action={<Link to="/planner"><Button variant="primary">Analyze your first route</Button></Link>} />
            ) : (
              <ul>
                {data.recent.map((a) => {
                  const [label, cls] = VERDICT_BADGE[a.verdict] || VERDICT_BADGE.moderate
                  const r = a.summary.routes.find((x) => x.id === a.recommended_route)
                  return (
                    <li key={a.id}>
                      <button
                        onClick={() => navigate(`/planner?analysis=${a.id}`)}
                        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-stone-50"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold text-white" style={{ background: ROUTE_COLORS[a.recommended_route] }}>
                          {a.recommended_route}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-medium text-stone-900">
                            {shortPlace(a.origin_name)} → {shortPlace(a.destination_name)}
                          </span>
                          <span className="block truncate text-xs text-stone-500">
                            {r && `${fmtNum(r.distance_miles)} mi · ${fmtDuration(r.duration_hours)} · `}Departs {fmtDayTime(new Date(a.departure_at))}
                          </span>
                        </span>
                        <Badge className={cls}>{label}</Badge>
                        <span className="hidden w-16 text-right text-[11.5px] text-stone-400 sm:block">{relativeTime(a.created_at)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </section>

        <div className="space-y-5">
          <section className="card p-5">
            <div className="eyebrow mb-3">Current analysis</div>
            {rec ? (
              <>
                <p className="text-[15px] font-semibold leading-snug">{rec.headline}</p>
                <p className="mt-1 text-[13px] text-stone-500">
                  {shortPlace(analysis.request.origin.name)} → {shortPlace(analysis.request.destination.name)} · {fmtNum(recRoute.distance_miles)} mi · {fmtDuration(recRoute.duration_hours)}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    ['Severe mi', fmtNum(rec.metrics.severe_miles, 1)],
                    ['High mi', fmtNum(rec.metrics.high_miles, 1)],
                    ['Avg risk', rec.metrics.avg_risk.toFixed(2)],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-lg bg-stone-50 py-2">
                      <div className="text-[15px] font-semibold tabular">{v}</div>
                      <div className="text-[11px] text-stone-500">{l}</div>
                    </div>
                  ))}
                </div>
                <Link to="/planner" className="mt-4 flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                  Open in Route Planner <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <p className="text-[13px] text-stone-500">No analysis open. Plan a route to see its recommendation here.</p>
            )}
          </section>

          <section className="card p-5">
            <div className="eyebrow mb-3">Data services</div>
            <ul className="space-y-2.5 text-[13px]">
              {[
                ['Spotter API', wx.state === 'api_down' ? 'Unreachable' : wx.state === 'checking' ? 'Checking…' : 'Operational', wx.state === 'api_down' ? 'bg-red-500' : wx.state === 'checking' ? 'bg-stone-400' : 'bg-emerald-500'],
                ['Open-Meteo forecasts', wx.state === 'operational' ? `Operational · ${wx.latency_ms} ms` : wx.state === 'checking' ? 'Checking…' : 'Unavailable', wx.state === 'operational' ? 'bg-emerald-500' : wx.state === 'checking' ? 'bg-stone-400' : 'bg-red-500'],
                ['OSRM routing', 'Queried per analysis', 'bg-stone-300'],
              ].map(([name, s, dot]) => (
                <li key={name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-stone-700">
                    <span className={cx('h-2 w-2 rounded-full', dot)} />
                    {name}
                  </span>
                  <span className="text-stone-500">{s}</span>
                </li>
              ))}
            </ul>
          </section>

          <Link to="/saved" className="card flex items-center gap-3 p-4 transition hover:shadow-pop">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Bookmark className="h-4 w-4" />
            </span>
            <span className="flex-1">
              <span className="block text-[13.5px] font-medium">Saved routes</span>
              <span className="block text-xs text-stone-500">{data ? `${data.saved_routes} saved` : '—'} · reuse lanes you run often</span>
            </span>
            <ArrowRight className="h-4 w-4 text-stone-400" />
          </Link>
        </div>
      </div>
    </div>
  )
}
