import { AlertOctagon, AlertTriangle, Bookmark, CheckCircle2, CircleDot, CloudRain, Flag, Info, Snowflake, Thermometer, Wind, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { arrivalAt, departureAt, fmtDayTime, fmtDuration, fmtNum, fmtTime, shortPlace } from '../../lib/format'
import { ROUTE_COLORS, avgRiskLabel, components, riskMeta } from '../../lib/risk'
import { safetyRecommendations } from '../../lib/safety'
import { weatherCode } from '../../lib/weatherCodes'
import { useAnalysis } from '../../state/AnalysisContext'
import { Button, RiskBadge, RiskBar, Segmented, cx } from '../ui'
import { useSaveRoute } from './useSaveRoute'

const TONE = {
  danger: { Icon: AlertOctagon, cls: 'border-red-200 bg-red-50/70 text-red-900', icon: 'text-red-600' },
  warning: { Icon: AlertTriangle, cls: 'border-orange-200 bg-orange-50/60 text-orange-950', icon: 'text-orange-500' },
  info: { Icon: Info, cls: 'border-stone-200 bg-stone-50 text-stone-800', icon: 'text-brand-600' },
  ok: { Icon: CheckCircle2, cls: 'border-emerald-200 bg-emerald-50/60 text-emerald-950', icon: 'text-emerald-600' },
}

const FACTOR_LABEL = { wind: 'Wind', rain: 'Rain', snow: 'Snow', load: 'Load + wind' }

function TimelineItem({ analysis, route, cp, hour, focused, isLast, itemRef }) {
  const f = cp.forecast
  const level = f.risk[hour]
  const m = riskMeta(level)
  const c = components(cp, hour)
  const wx = weatherCode(f.code[hour])
  const isStart = cp.index === 0
  return (
    <li ref={itemRef} className={cx('relative flex gap-3 rounded-xl px-2 py-2.5 transition-colors', focused && 'bg-brand-50/70 ring-1 ring-brand-200')}>
      <div className="relative flex w-5 shrink-0 justify-center">
        {!isLast && <span className="absolute left-1/2 top-5 h-[calc(100%+4px)] w-0.5 -translate-x-1/2" style={{ background: `linear-gradient(${m.color}, ${riskMeta(route.checkpoints[cp.index + 1]?.forecast.risk[hour]).color})`, opacity: 0.45 }} />}
        <span className="relative z-[1] mt-1 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white" style={{ background: m.color }}>
          {isStart ? <CircleDot className="h-2.5 w-2.5 text-white" /> : isLast ? <Flag className="h-2.5 w-2.5 text-white" /> : null}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-stone-900">
              {isStart ? 'Departure' : isLast ? 'Arrival' : `Mile ${fmtNum(cp.mile)}`}
              {cp.road && <span className="font-normal text-stone-500"> · {cp.road}</span>}
            </div>
            <div className="text-[11.5px] text-stone-500 tabular">
              {fmtDayTime(arrivalAt(analysis, cp, hour))}
              {!isStart && <> · +{fmtNum(cp.segment_miles)} mi · {fmtDuration(cp.eta_hours)} in</>}
            </div>
          </div>
          <RiskBadge level={level} size="sm" />
        </div>
        {level != null && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-stone-600 tabular">
            <span className="flex items-center gap-1"><wx.Icon className="h-3 w-3 text-stone-400" />{wx.label}</span>
            <span className={cx('flex items-center gap-1', c?.wind > 0 && 'font-medium text-stone-900')}><Wind className="h-3 w-3 text-stone-400" />{fmtNum(f.wind[hour])} mph</span>
            <span className={cx('flex items-center gap-1', c?.rain > 0 && 'font-medium text-stone-900')}><CloudRain className="h-3 w-3 text-stone-400" />{f.rain[hour].toFixed(2)}″/h</span>
            <span className={cx('flex items-center gap-1', c?.snow > 0 && 'font-medium text-stone-900')}><Snowflake className="h-3 w-3 text-stone-400" />{f.snow[hour].toFixed(2)}″/h</span>
            {f.temp[hour] != null && <span className="flex items-center gap-1"><Thermometer className="h-3 w-3 text-stone-400" />{f.temp[hour]}°F</span>}
          </div>
        )}
        {c && level > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {Object.entries(c).map(([k, v]) =>
              v > 0 ? (
                <span key={k} className="rounded border border-stone-200 bg-white px-1.5 py-px text-[10.5px] text-stone-600">
                  {FACTOR_LABEL[k]}: <span className="font-medium" style={{ color: riskMeta(v).color === '#EAB308' ? '#a16207' : riskMeta(v).color }}>{riskMeta(v).label}</span>
                </span>
              ) : null,
            )}
            {f.weather_risk[hour] !== level && (
              <span className="rounded bg-stone-900 px-1.5 py-px text-[10.5px] font-medium text-white">Load-adjusted ↑</span>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

export function RouteDrawer() {
  const { analysis, drawer, closeDrawer, routes, hour, recommendation, openDrawer } = useAnalysis()
  const { save, saving } = useSaveRoute()
  const [filter, setFilter] = useState('all')
  const closeRef = useRef(null)
  const focusRef = useRef(null)
  const route = routes.find((r) => r.id === drawer.routeId)

  useEffect(() => {
    if (!drawer.open) return
    const onKey = (e) => e.key === 'Escape' && closeDrawer()
    document.addEventListener('keydown', onKey)
    closeRef.current?.focus({ preventScroll: true })
    return () => document.removeEventListener('keydown', onKey)
  }, [drawer.open, closeDrawer])

  useEffect(() => {
    if (drawer.open && drawer.cpIndex != null) {
      setFilter('all')
      setTimeout(() => focusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 280)
    }
  }, [drawer.open, drawer.cpIndex, drawer.routeId])

  const safety = useMemo(() => (route && analysis ? safetyRecommendations(analysis, route, hour) : []), [analysis, route, hour])

  if (!drawer.open || !route || !analysis) return null
  const s = route.summaries[hour]
  const isRec = recommendation?.route_id === route.id
  const last = route.checkpoints.length - 1
  const cps = filter === 'risk' ? route.checkpoints.filter((cp) => (cp.forecast.risk[hour] ?? 0) >= 1 || cp.index === 0 || cp.index === last) : route.checkpoints

  return (
    <div className="fixed inset-0 z-[1100]" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div className="absolute inset-0 animate-fade-in bg-navy-950/25" onClick={closeDrawer} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[500px] animate-slide-in-right flex-col bg-white shadow-2xl">
        <header className="border-b border-stone-200 px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ background: ROUTE_COLORS[route.id] }} />
                <h2 id="drawer-title" className="text-lg font-semibold tracking-tight">{route.name}</h2>
                {isRec && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800 ring-1 ring-inset ring-brand-600/25">Safest route</span>}
              </div>
              <p className="mt-0.5 truncate text-[12.5px] text-stone-500">
                {shortPlace(analysis.request.origin.name)} → {shortPlace(analysis.request.destination.name)}
                {route.via.length > 0 && ` · via ${route.via.join(', ')}`}
              </p>
            </div>
            <button ref={closeRef} onClick={closeDrawer} className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-800" aria-label="Close route details">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 flex gap-1">
            {routes.map((r) => (
              <button
                key={r.id}
                onClick={() => openDrawer(r.id)}
                className={cx('rounded-md px-2.5 py-1 text-xs font-medium transition', r.id === route.id ? 'bg-navy-900 text-white' : 'text-stone-500 hover:bg-stone-100 hover:text-stone-900')}
              >
                Route {r.id}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          <section className="px-5 pt-4">
            <div className="grid grid-cols-4 gap-2">
              {[
                ['Distance', `${fmtNum(route.distance_miles)} mi`],
                ['Drive time', fmtDuration(route.duration_hours)],
                ['Departs', fmtTime(departureAt(analysis, hour))],
                ['Arrives', fmtTime(arrivalAt(analysis, route.checkpoints[last], hour))],
              ].map(([l, v]) => (
                <div key={l} className="rounded-lg bg-stone-50 px-2.5 py-2">
                  <div className="text-[10.5px] text-stone-500">{l}</div>
                  <div className="mt-0.5 text-[13px] font-semibold tabular">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl border border-stone-200 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-medium text-stone-700">Risk exposure{hour > 0 && ` · depart +${hour}h`}</span>
                <span className="text-stone-500">Avg {s.avg_risk.toFixed(2)} · {avgRiskLabel(s.avg_risk)}</span>
              </div>
              <RiskBar summary={s} height="h-2.5" />
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11.5px] tabular">
                <div><span className="text-stone-500">Severe</span> <b className="font-semibold">{fmtNum(s.severe_miles, 1)} mi</b></div>
                <div><span className="text-stone-500">High</span> <b className="font-semibold">{fmtNum(s.high_miles, 1)} mi</b></div>
                <div><span className="text-stone-500">Load</span> <b className="font-semibold">{fmtNum(analysis.request.load_lbs)} lb</b></div>
              </div>
            </div>
          </section>

          <section className="px-5 pt-5">
            <h3 className="eyebrow mb-2">Safety recommendations</h3>
            <ul className="space-y-2">
              {safety.map((item) => {
                const t = TONE[item.tone]
                return (
                  <li key={item.title} className={cx('flex gap-2.5 rounded-xl border p-3', t.cls)}>
                    <t.Icon className={cx('mt-0.5 h-4 w-4 shrink-0', t.icon)} />
                    <div>
                      <div className="text-[13px] font-semibold">{item.title}</div>
                      <p className="mt-0.5 text-[12.5px] leading-snug opacity-90">{item.body}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="px-5 pb-6 pt-5">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="eyebrow">Checkpoint timeline · {route.checkpoints.length}</h3>
              <Segmented
                size="sm"
                ariaLabel="Filter checkpoints"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'risk', label: 'Moderate+' },
                ]}
              />
            </div>
            <ol className="-mx-2">
              {cps.map((cp, i) => (
                <TimelineItem
                  key={cp.index}
                  analysis={analysis}
                  route={route}
                  cp={cp}
                  hour={hour}
                  focused={drawer.cpIndex === cp.index}
                  isLast={i === cps.length - 1}
                  itemRef={drawer.cpIndex === cp.index ? focusRef : undefined}
                />
              ))}
            </ol>
            {filter === 'risk' && cps.length <= 2 && (
              <p className="px-2 py-3 text-[13px] text-stone-500">No checkpoints at Moderate risk or above for this departure.</p>
            )}
          </section>
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-stone-200 bg-stone-50/60 px-5 py-3">
          <span className="text-[11.5px] text-stone-500">ETAs assume continuous driving</span>
          <Button icon={Bookmark} onClick={() => save(route.id)} loading={saving === route.id} size="sm">
            Save route
          </Button>
        </footer>
      </aside>
    </div>
  )
}
