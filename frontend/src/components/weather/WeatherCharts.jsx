import { useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { arrivalAt, departureAt, fmtDayTime, fmtNum } from '../../lib/format'
import { RISK, ROUTE_COLORS, components, riskMeta } from '../../lib/risk'
import { useAnalysis } from '../../state/AnalysisContext'
import { RiskBadge, Segmented, cx } from '../ui'

const AXIS = { stroke: '#a8a29e', fontSize: 11, tickLine: false, axisLine: false }
const GRID = { stroke: '#e7e5e4', strokeDasharray: '0', vertical: false }

function ChartTip({ active, payload, label, unit, analysis, route, hour, labelFmt }) {
  if (!active || !payload?.length) return null
  const cp = route?.checkpoints.find((c) => c.mile === label)
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-pop">
      <div className="mb-1 font-semibold text-stone-900">{labelFmt ? labelFmt(label) : `Mile ${fmtNum(label)}`}</div>
      {cp && analysis && <div className="mb-1.5 text-[11px] text-stone-500">ETA {fmtDayTime(arrivalAt(analysis, cp, hour))}</div>}
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 tabular">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-stone-600">{p.name}</span>
          <span className="ml-auto pl-3 font-medium text-stone-900">
            {p.value == null ? '—' : unit === 'in/hr' ? p.value.toFixed(2) : fmtNum(p.value, unit === 'mi' ? 1 : 0)} {unit}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Wind and precipitation along the selected route (two synced charts — different units, never a dual axis). */
export function RouteProfileCharts() {
  const { analysis, selectedRoute: route, hour } = useAnalysis()
  const data = useMemo(
    () =>
      route?.checkpoints.map((cp) => ({
        mile: cp.mile,
        wind: cp.forecast.wind[hour],
        gust: cp.forecast.gust[hour],
        rain: cp.forecast.rain[hour],
        snow: cp.forecast.snow[hour],
      })) ?? [],
    [route, hour],
  )
  if (!route) return null
  const tipProps = { analysis, route, hour }
  const maxWind = Math.max(40, ...data.map((d) => d.gust ?? d.wind ?? 0))
  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <h4 className="text-[13px] font-medium text-stone-800">Wind speed along Route {route.id}</h4>
          <span className="text-[11px] text-stone-500">mph · dashed lines = risk thresholds</span>
        </div>
        <div className="h-[170px]">
          <ResponsiveContainer>
            <LineChart data={data} syncId="profile" margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="mile" type="number" domain={[0, 'dataMax']} {...AXIS} tickFormatter={(v) => `${fmtNum(v)}`} />
              <YAxis {...AXIS} domain={[0, Math.ceil(maxWind / 10) * 10]} />
              {[25, 35, 45, 55].map((t, i) =>
                t <= maxWind ? <ReferenceLine key={t} y={t} stroke={RISK[i + 1].color} strokeDasharray="4 4" strokeOpacity={0.7} /> : null,
              )}
              <Tooltip content={<ChartTip unit="mph" {...tipProps} />} cursor={{ stroke: '#a8a29e', strokeWidth: 1 }} />
              <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: '#57534e' }} />
              <Line type="monotone" dataKey="wind" name="Sustained" stroke="#0B2530" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} isAnimationActive={false} />
              <Line type="monotone" dataKey="gust" name="Gusts" stroke="#7C3AED" strokeWidth={2} strokeDasharray="1 3" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <h4 className="text-[13px] font-medium text-stone-800">Precipitation along Route {route.id}</h4>
          <span className="text-[11px] text-stone-500">in/hr</span>
        </div>
        <div className="h-[150px]">
          <ResponsiveContainer>
            <LineChart data={data} syncId="profile" margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="mile" type="number" domain={[0, 'dataMax']} {...AXIS} tickFormatter={(v) => `${fmtNum(v)}`} />
              <YAxis {...AXIS} domain={[0, (max) => Math.max(0.1, Math.ceil(max * 20) / 20)]} tickFormatter={(v) => v.toFixed(2)} />
              <Tooltip content={<ChartTip unit="in/hr" {...tipProps} />} cursor={{ stroke: '#a8a29e', strokeWidth: 1 }} />
              <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: '#57534e' }} />
              <Line type="monotone" dataKey="rain" name="Rain" stroke="#0284C7" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              <Line type="monotone" dataKey="snow" name="Snow" stroke="#DB2777" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

/** Severe + high risk miles per route for every departure hour (one axis: miles). */
export function DepartureRiskChart() {
  const { analysis, routes, hour, setHour } = useAnalysis()
  const data = useMemo(
    () =>
      Array.from({ length: (analysis?.forecast_window_hours ?? 48) + 1 }, (_, h) => {
        const row = { h }
        for (const r of routes) row[r.id] = r.summaries[h].severe_miles + r.summaries[h].high_miles
        return row
      }),
    [analysis, routes],
  )
  if (!analysis) return null
  return (
    <div className="h-[220px]">
      <ResponsiveContainer>
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
          onClick={(e) => e?.activeLabel != null && setHour(Number(e.activeLabel))}
          className="cursor-pointer"
        >
          <CartesianGrid {...GRID} />
          <XAxis dataKey="h" {...AXIS} ticks={[0, 6, 12, 18, 24, 30, 36, 42, 48]} tickFormatter={(v) => (v === 0 ? 'Plan' : `+${v}h`)} />
          <YAxis {...AXIS} allowDecimals={false} />
          <ReferenceLine x={hour} stroke="#087E83" strokeWidth={1.5} />
          <Tooltip
            content={<ChartTip unit="mi" labelFmt={(h) => `Depart +${h}h · ${fmtDayTime(departureAt(analysis, h))}`} />}
            cursor={{ stroke: '#a8a29e', strokeWidth: 1 }}
          />
          <Legend iconType="plainline" iconSize={14} wrapperStyle={{ fontSize: 11, color: '#57534e' }} />
          {routes.map((r) => (
            <Line key={r.id} type="monotone" dataKey={r.id} name={`Route ${r.id}`} stroke={ROUTE_COLORS[r.id]} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

const FACTORS = [
  { key: 'overall', label: 'Overall' },
  { key: 'wind', label: 'Wind' },
  { key: 'rain', label: 'Rain' },
  { key: 'snow', label: 'Snow' },
  { key: 'load', label: 'Load' },
]

/**
 * Corridor heatmap. "Factors" mode: rows = risk factors, columns = checkpoints (current hour).
 * "Departure" mode: rows = departure offsets, columns = checkpoints (overall risk).
 */
export function CorridorHeatmap() {
  const { analysis, selectedRoute: route, hour, setHour, openDrawer } = useAnalysis()
  const [mode, setMode] = useState('factors')
  const [hover, setHover] = useState(null)
  if (!route) return null
  const cps = route.checkpoints

  const rows =
    mode === 'factors'
      ? FACTORS.map((f) => ({
          key: f.key,
          label: f.label,
          active: false,
          cells: cps.map((cp) => {
            if (f.key === 'overall') return cp.forecast.risk[hour]
            const c = components(cp, hour)
            return c ? c[f.key] : null
          }),
          hour,
        }))
      : Array.from({ length: 17 }, (_, i) => i * 3).map((h) => ({
          key: h,
          label: h === 0 ? 'Plan' : `+${h}h`,
          active: h === Math.round(hour / 3) * 3,
          cells: cps.map((cp) => cp.forecast.risk[h]),
          hour: h,
        }))

  const hc = hover && cps[hover.col]
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented
          size="sm"
          ariaLabel="Heatmap mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'factors', label: 'By factor' },
            { value: 'departure', label: 'By departure time' },
          ]}
        />
        <div className="min-h-[20px] text-[11.5px] text-stone-600 tabular" aria-live="polite">
          {hc ? (
            <span className="flex items-center gap-2">
              Mile {fmtNum(hc.mile)}{hc.road && ` · ${hc.road}`} · {hover.label} · ETA {fmtDayTime(arrivalAt(analysis, hc, hover.hour))}
              <RiskBadge level={hover.level} size="sm" />
            </span>
          ) : (
            <span className="text-stone-400">Hover a cell for details · click to open</span>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <div className="flex shrink-0 flex-col gap-[2px] pt-0 text-right text-[10.5px] text-stone-500">
          {rows.map((r) => (
            <div key={r.key} className={cx('flex h-[18px] items-center justify-end', r.active && 'font-semibold text-brand-700')}>
              {r.label}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1" onMouseLeave={() => setHover(null)}>
          <div className="flex flex-col gap-[2px]">
            {rows.map((r) => (
              <div key={r.key} className="flex gap-[2px]">
                {r.cells.map((level, col) => (
                  <button
                    key={col}
                    tabIndex={-1}
                    onMouseEnter={() => setHover({ col, level, label: r.label, hour: r.hour })}
                    onClick={() => {
                      if (mode === 'departure') setHour(r.hour)
                      openDrawer(route.id, cps[col].index)
                    }}
                    className={cx(
                      'h-[18px] min-w-[2px] flex-1 transition-opacity first:rounded-l-[4px] last:rounded-r-[4px]',
                      hover && hover.col !== col && 'opacity-80',
                      hover?.col === col && 'outline outline-1 outline-navy-900',
                    )}
                    style={{ background: level === 0 ? '#DCFCE7' : riskMeta(level).color }}
                    aria-label={`${r.label}, mile ${fmtNum(cps[col].mile)}: ${riskMeta(level).label}`}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] text-stone-400 tabular">
            <span>Mile 0</span>
            <span>{fmtNum(route.distance_miles / 2)}</span>
            <span>{fmtNum(route.distance_miles)} mi</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
        {RISK.map((r) => (
          <span key={r.level} className="flex items-center gap-1.5 text-[11px] text-stone-600">
            <span className="h-2.5 w-4 rounded-sm" style={{ background: r.level === 0 ? '#DCFCE7' : r.color }} />
            {r.label}
          </span>
        ))}
        <span className="flex items-center gap-1.5 text-[11px] text-stone-600">
          <span className="h-2.5 w-4 rounded-sm bg-risk-unknown" /> No data
        </span>
      </div>
    </div>
  )
}
