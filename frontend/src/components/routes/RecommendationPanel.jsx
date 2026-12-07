import { AlertTriangle, CheckCircle2, ChevronRight, Clock4, ShieldAlert, ShieldCheck, Sparkles } from 'lucide-react'
import { departureAt, fmtDayTime, fmtDuration, fmtNum } from '../../lib/format'
import { ROUTE_COLORS, avgRiskLabel } from '../../lib/risk'
import { useAnalysis } from '../../state/AnalysisContext'
import { Skeleton, cx } from '../ui'

const VERDICT = {
  clear: { Icon: ShieldCheck, tone: 'text-emerald-700 bg-emerald-50 ring-emerald-600/15', label: 'Clear to dispatch' },
  moderate: { Icon: CheckCircle2, tone: 'text-yellow-800 bg-yellow-50 ring-yellow-600/20', label: 'Proceed with care' },
  caution: { Icon: ShieldAlert, tone: 'text-red-700 bg-red-50 ring-red-600/15', label: 'Weather caution' },
}

const CRITERIA = [
  { key: 'severe_miles', label: 'Fewest severe-risk miles' },
  { key: 'high_miles', label: 'Fewest high-risk miles' },
  { key: 'avg_risk', label: 'Lowest average risk' },
  { key: 'duration_hours', label: 'Shortest travel time' },
]

export function RecommendationPanel() {
  const { analysis, recommendation: rec, hour, setHour, openDrawer, status } = useAnalysis()

  if (status === 'loading' && !analysis) {
    return (
      <div className="card space-y-3 p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    )
  }
  if (!rec) return null

  const v = VERDICT[rec.verdict] || VERDICT.moderate
  const deciding = new Set(rec.comparisons.map((c) => c.decided_by).filter(Boolean))
  const bd = analysis.best_departure

  return (
    <section className="card overflow-hidden" aria-labelledby="rec-title">
      <div className="border-b border-stone-100 bg-gradient-to-b from-brand-50/60 to-transparent px-5 pb-4 pt-5">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-brand-800">
            <Sparkles className="h-3.5 w-3.5" /> Spotter recommendation
          </span>
          <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', v.tone)}>
            <v.Icon className="h-3 w-3" /> {v.label}
          </span>
        </div>
        <h2 id="rec-title" className="mt-2 text-[16px] font-semibold leading-snug tracking-tight text-stone-900">
          {rec.headline}
        </h2>
        <p className="mt-1 text-[12.5px] text-stone-500">
          Departing {fmtDayTime(departureAt(analysis, hour))}
          {hour > 0 && <span className="text-brand-700"> (+{hour}h scenario)</span>}
        </p>
      </div>

      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2">
          {[
            ['Severe-risk miles', fmtNum(rec.metrics.severe_miles, 1)],
            ['High-risk miles', fmtNum(rec.metrics.high_miles, 1)],
            ['Average risk', `${rec.metrics.avg_risk.toFixed(2)} · ${avgRiskLabel(rec.metrics.avg_risk)}`],
            ['Drive time', fmtDuration(rec.metrics.duration_hours)],
          ].map(([l, val]) => (
            <div key={l} className="rounded-lg border border-stone-100 bg-stone-50/60 px-3 py-2">
              <div className="text-[11px] text-stone-500">{l}</div>
              <div className="mt-0.5 text-sm font-semibold text-stone-900 tabular">{val}</div>
            </div>
          ))}
        </div>

        <div>
          <div className="eyebrow mb-2">Why this route</div>
          <ul className="space-y-2">
            {rec.comparisons.map((c) => (
              <li key={c.route_id} className="flex gap-2.5 text-[13px] leading-snug text-stone-700">
                <span
                  className="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded text-[9.5px] font-bold text-white"
                  style={{ background: ROUTE_COLORS[c.route_id] }}
                  aria-hidden
                >
                  {c.route_id}
                </span>
                {c.sentence}
              </li>
            ))}
            <li className="flex gap-2.5 text-[13px] leading-snug text-stone-700">
              <Clock4 className="mt-[2px] h-4 w-4 shrink-0 text-stone-400" />
              {rec.time_note}
            </li>
          </ul>
        </div>

        <div>
          <div className="eyebrow mb-2">Scoring priority</div>
          <ol className="space-y-1">
            {CRITERIA.map((c, i) => (
              <li
                key={c.key}
                className={cx(
                  'flex items-center gap-2 rounded-md px-2 py-1 text-[12.5px]',
                  deciding.has(c.key) ? 'bg-brand-50 font-medium text-brand-900' : 'text-stone-500',
                )}
              >
                <span className={cx('flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-semibold', deciding.has(c.key) ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-500')}>
                  {i + 1}
                </span>
                {c.label}
                {deciding.has(c.key) && <span className="ml-auto text-[10.5px] font-semibold uppercase tracking-wide text-brand-700">Decisive</span>}
              </li>
            ))}
          </ol>
        </div>

        {bd && hour !== bd.offset_hours && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="text-[12.5px] leading-snug text-amber-900">
                <span className="font-semibold">Lower-risk window found.</span> Departing <b>+{bd.offset_hours}h</b> on Route {bd.route_id} gives{' '}
                {fmtNum(bd.metrics.severe_miles, 1)} severe and {fmtNum(bd.metrics.high_miles, 1)} high-risk miles.
                <button onClick={() => setHour(bd.offset_hours)} className="mt-1.5 flex items-center gap-0.5 font-semibold text-amber-800 hover:text-amber-950">
                  Preview this departure <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <button
          onClick={() => openDrawer(rec.route_id)}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-stone-200 py-2 text-[13px] font-medium text-stone-700 transition hover:border-stone-300 hover:bg-stone-50"
        >
          Open Route {rec.route_id} checkpoint timeline <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  )
}
