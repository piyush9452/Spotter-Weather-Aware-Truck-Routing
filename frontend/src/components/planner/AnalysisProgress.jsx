import { Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cx } from '../ui'

// The analysis is one API call; these stages mirror the backend pipeline order.
// Progress advances on a timer and holds on the final stage until the response arrives.
const STAGES = [
  { label: 'Requesting three road routes', ms: 1400 },
  { label: 'Placing weather checkpoints', ms: 900 },
  { label: 'Fetching hourly forecasts at each ETA', ms: 2600 },
  { label: 'Scoring risk for 49 departure hours', ms: 1200 },
  { label: 'Ranking routes', ms: Infinity },
]

export function AnalysisProgress({ onCancel }) {
  const [stage, setStage] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (STAGES[stage].ms === Infinity) return
    const t = setTimeout(() => setStage((s) => s + 1), STAGES[stage].ms)
    return () => clearTimeout(t)
  }, [stage])
  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(t)
  }, [])

  const pct = Math.min(94, ((stage + 0.5) / STAGES.length) * 100)
  return (
    <div className="animate-fade-in rounded-xl border border-brand-100 bg-brand-50/50 p-4" role="status" aria-live="polite">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-semibold text-brand-900">Analyzing routes…</span>
        <span className="text-xs text-brand-800/70 tabular">{elapsed}s</span>
      </div>
      <div className="mb-3.5 h-1 overflow-hidden rounded-full bg-brand-100">
        <div className="h-full rounded-full bg-brand-600 transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
      </div>
      <ol className="space-y-2">
        {STAGES.map((s, i) => (
          <li key={s.label} className={cx('flex items-center gap-2.5 text-[12.5px]', i > stage ? 'text-stone-400' : 'text-stone-700')}>
            <span
              className={cx(
                'flex h-4 w-4 items-center justify-center rounded-full',
                i < stage ? 'bg-brand-600 text-white' : i === stage ? 'text-brand-600' : 'border border-stone-300',
              )}
            >
              {i < stage ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : i === stage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            </span>
            {s.label}
          </li>
        ))}
      </ol>
      {onCancel && (
        <button onClick={onCancel} className="mt-3 text-xs font-medium text-stone-500 underline-offset-2 hover:text-stone-800 hover:underline">
          Cancel
        </button>
      )}
    </div>
  )
}
