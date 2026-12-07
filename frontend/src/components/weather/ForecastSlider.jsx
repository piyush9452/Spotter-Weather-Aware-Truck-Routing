import { Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { departureAt, fmtDate, fmtDayTime } from '../../lib/format'
import { riskMeta } from '../../lib/risk'
import { useAnalysis } from '../../state/AnalysisContext'
import { cx } from '../ui'

/**
 * 0–48h departure-offset slider. Each position shows the scoring engine's result
 * if the truck left that many hours after the planned departure.
 */
export function ForecastSlider({ className, dense }) {
  const { analysis, hour, setHour, selectedRoute, recommendation } = useAnalysis()
  const [playing, setPlaying] = useState(false)
  const id = useId()
  const max = analysis?.forecast_window_hours ?? 48

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      setHour((h) => {
        if (h >= max) {
          setPlaying(false)
          return h
        }
        return h + 1
      })
    }, 550)
    return () => clearInterval(t)
  }, [playing, max, setHour])

  if (!analysis || !selectedRoute) return null
  const summaries = selectedRoute.summaries
  const peak = Math.max(0.5, ...summaries.map((s) => s.avg_risk))

  return (
    <div className={cx('w-full', className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (hour >= max) setHour(0)
              setPlaying((p) => !p)
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-white shadow-card transition hover:bg-navy-800"
            aria-label={playing ? 'Pause forecast playback' : 'Play forecast playback'}
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5" />}
          </button>
          <div>
            <label htmlFor={id} className="block text-[13px] font-semibold text-stone-900">
              Forecast timeline · <span className="tabular">{hour === 0 ? 'Planned departure' : `Depart +${hour}h`}</span>
            </label>
            <div className="text-[11.5px] text-stone-500">
              Leaves {fmtDayTime(departureAt(analysis, hour))} · Route {recommendation.route_id} safest
            </div>
          </div>
        </div>
        {hour !== 0 && (
          <button onClick={() => setHour(0)} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-stone-500 hover:bg-stone-100 hover:text-stone-900">
            <RotateCcw className="h-3 w-3" /> Reset
          </button>
        )}
      </div>

      {/* Risk-by-departure strip for the selected route */}
      {!dense && (
        <div className="flex h-7 items-end gap-[2px] px-[9px]" aria-hidden>
          {summaries.map((s, h) => (
            <button
              key={h}
              tabIndex={-1}
              onClick={() => setHour(h)}
              title={`+${h}h · max ${riskMeta(s.max_risk).label}, avg ${s.avg_risk.toFixed(2)}`}
              className={cx('flex-1 rounded-sm transition-opacity', h === hour ? 'opacity-100' : 'opacity-55 hover:opacity-90')}
              style={{ height: `${18 + (s.avg_risk / peak) * 82}%`, background: riskMeta(s.max_risk).color }}
            />
          ))}
        </div>
      )}

      <div className="relative mt-1.5">
        <div className="absolute inset-x-[9px] top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-stone-200">
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${(hour / max) * 100}%` }} />
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={max}
          step={1}
          value={hour}
          onChange={(e) => {
            setPlaying(false)
            setHour(Number(e.target.value))
          }}
          className="range relative"
          aria-valuetext={`Departure plus ${hour} hours, ${fmtDayTime(departureAt(analysis, hour))}`}
        />
      </div>
      <div className="mt-1 flex justify-between px-[2px] text-[10.5px] text-stone-400 tabular">
        {[0, 12, 24, 36, 48].map((h) => (
          <button key={h} onClick={() => setHour(h)} className="hover:text-stone-700">
            {h === 0 ? 'Planned' : `+${h}h`}
            <span className="hidden sm:inline"> · {h === 0 ? fmtDate(departureAt(analysis, 0)) : fmtDayTime(departureAt(analysis, h)).split(' ')[0]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
