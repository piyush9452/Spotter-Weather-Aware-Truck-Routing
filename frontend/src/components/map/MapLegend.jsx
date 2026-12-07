import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { HEAT_METRICS, RISK } from '../../lib/risk'
import { HEAT_GRADIENTS } from './HeatLayer'

function gradientCss(metric) {
  const stops = Object.entries(HEAT_GRADIENTS[metric]).map(([p, c]) => `${c} ${Number(p) * 100}%`)
  return `linear-gradient(90deg, ${stops.join(', ')})`
}

export function MapLegend({ metric, mode }) {
  const [open, setOpen] = useState(true)
  const m = HEAT_METRICS.find((x) => x.key === metric)
  return (
    <div className="absolute bottom-3 left-3 z-[500] max-w-[calc(100%-1.5rem)] rounded-xl border border-stone-200 bg-white/95 shadow-card backdrop-blur">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-6 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500"
        aria-expanded={open}
      >
        Risk legend
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />
      </button>
      {open && (
        <div className="space-y-2.5 px-3 pb-3">
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            {RISK.map((r) => (
              <span key={r.level} className="flex items-center gap-1.5 text-[11.5px] text-stone-700">
                <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/5" style={{ background: r.color }} />
                {r.label}
              </span>
            ))}
          </div>
          {m && (
            <div>
              <div className="mb-1 flex justify-between text-[10.5px] text-stone-500">
                <span>Heatmap · {m.label} · {mode === 'clock' ? 'forecast hour' : 'at truck ETA'}</span>
                <span>{m.key === 'risk' ? 'Low → No Travel' : `0 → ${m.max}+ ${m.unit}`}</span>
              </div>
              <div className="h-1.5 w-full min-w-[180px] rounded-full" style={{ background: gradientCss(m.key) }} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
