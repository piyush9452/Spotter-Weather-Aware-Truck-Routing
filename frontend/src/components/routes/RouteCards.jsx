import { ArrowRight, Bookmark, ShieldCheck, Zap } from 'lucide-react'
import { fmtDuration, fmtNum } from '../../lib/format'
import { ROUTE_COLORS, avgRiskLabel, riskMeta } from '../../lib/risk'
import { useAnalysis } from '../../state/AnalysisContext'
import { Badge, RiskBar, Skeleton, cx } from '../ui'
import { useSaveRoute } from './useSaveRoute'

function Stat({ label, value }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-[11.5px] text-stone-500">
        {label}
      </div>
      <div className="mt-0.5 truncate text-[15px] font-semibold tracking-tight text-stone-900 tabular">{value}</div>
    </div>
  )
}

function RiskFigure({ label, value, level, emphasize }) {
  const m = riskMeta(level)
  return (
    <div className="rounded-lg bg-stone-50 px-2.5 py-2">
      <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
        {label}
      </div>
      <div className={cx('mt-0.5 text-sm font-semibold tabular', emphasize ? 'text-stone-900' : 'text-stone-400')}>{value}</div>
    </div>
  )
}

export function RouteCard({ route }) {
  const { hour, recommendation, selectedRouteId, selectRoute, openDrawer, hoveredRouteId, setHoveredRouteId, routes } = useAnalysis()
  const { save, saving } = useSaveRoute()
  const s = route.summaries[hour]
  const recommended = recommendation?.route_id === route.id
  const rank = recommendation?.ranking.indexOf(route.id) ?? 0
  const fastest = Math.min(...routes.map((r) => r.duration_hours)) === route.duration_hours
  const selected = selectedRouteId === route.id
  const hovered = hoveredRouteId === route.id

  return (
    <article
      onMouseEnter={() => setHoveredRouteId(route.id)}
      onMouseLeave={() => setHoveredRouteId(null)}
      className={cx(
        'group relative flex flex-col rounded-2xl border bg-white shadow-card transition-all duration-200',
        recommended ? 'border-brand-500/70 ring-1 ring-brand-500/30' : 'border-stone-200/80',
        selected && !recommended && 'border-navy-800/40 ring-1 ring-navy-800/20',
        (hovered || selected) && '-translate-y-0.5 shadow-pop',
      )}
    >
      {recommended && <div className="absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-brand-600" />}
      <button
        type="button"
        onClick={() => selectRoute(route.id)}
        aria-pressed={selected}
        className="flex-1 rounded-2xl p-4 text-left focus-visible:ring-offset-0"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ROUTE_COLORS[route.id] }} />
              <h3 className="text-[15px] font-semibold tracking-tight">{route.name}</h3>
              <span className="text-[11px] font-medium text-stone-400">#{rank + 1}</span>
            </div>
            <p className="mt-0.5 truncate text-xs text-stone-500" title={route.via.join(' · ')}>
              {route.via.length ? `via ${route.via.join(' · ')}` : 'Local roads'}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            {recommended && (
              <Badge icon={ShieldCheck} className="bg-brand-50 text-brand-800 ring-brand-600/25">
                Safest route
              </Badge>
            )}
            {fastest && !recommended && (
              <Badge icon={Zap} className="bg-stone-100 text-stone-700 ring-stone-500/15">
                Fastest
              </Badge>
            )}
          </div>
        </div>

        <div className="mt-4 flex justify-between gap-3">
          <Stat label="Distance" value={`${fmtNum(route.distance_miles)} mi`} />
          <Stat label="Drive time" value={fmtDuration(route.duration_hours)} />
          <Stat label="Checkpoints" value={route.checkpoints.length} />
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
            <span className="text-stone-500">Risk distribution</span>
            <span className="font-medium text-stone-700">
              Avg {s.avg_risk.toFixed(2)} · {avgRiskLabel(s.avg_risk)}
            </span>
          </div>
          <RiskBar summary={s} />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <RiskFigure label="Severe-risk miles" value={fmtNum(s.severe_miles, 1)} level={3} emphasize={s.severe_miles > 0} />
          <RiskFigure label="High-risk miles" value={fmtNum(s.high_miles, 1)} level={2} emphasize={s.high_miles > 0} />
        </div>

        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Weather conditions">
          {s.conditions.map((c) => (
            <li key={c} className="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 text-[11px] text-stone-600">
              {c}
            </li>
          ))}
        </ul>
      </button>

      <div className="flex items-center justify-between border-t border-stone-100 px-4 py-2.5">
        <button
          onClick={() => save(route.id)}
          disabled={saving === route.id}
          className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50"
        >
          <Bookmark className="h-3.5 w-3.5" /> Save
        </button>
        <button
          onClick={() => openDrawer(route.id)}
          className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-brand-700 transition hover:bg-brand-50"
        >
          View route details <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </article>
  )
}

export function RouteCardSkeleton() {
  return (
    <div className="card p-4">
      <div className="flex justify-between">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-2 h-3 w-40" />
      <div className="mt-5 grid grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <Skeleton className="h-3 w-14" />
            <Skeleton className="mt-1.5 h-5 w-16" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-5 h-2 w-full rounded-full" />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    </div>
  )
}

export function RouteCards() {
  const { routes, status, analysis } = useAnalysis()
  if (status === 'loading' && !analysis) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        <RouteCardSkeleton />
        <RouteCardSkeleton />
        <RouteCardSkeleton />
      </div>
    )
  }
  if (!routes.length) return null
  return (
    <div className={cx('grid gap-4 md:grid-cols-3 transition-opacity', status === 'loading' && 'pointer-events-none opacity-50')}>
      {routes.map((r) => (
        <RouteCard key={r.id} route={r} />
      ))}
    </div>
  )
}
