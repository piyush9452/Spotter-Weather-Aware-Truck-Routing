import { Bell, Keyboard, Map as MapIcon, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { Button, CardHeader, Segmented, cx } from '../components/ui'
import { HEAT_METRICS } from '../lib/risk'
import { BASE_MAPS, useSettings } from '../lib/settings'
import { useToast } from '../state/ToastContext'

function Row({ label, description, children }) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="max-w-md">
        <div className="text-[13.5px] font-medium text-stone-900">{label}</div>
        {description && <div className="mt-0.5 text-[12.5px] text-stone-500">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function Switch({ checked, onChange, label }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-stone-300')}
    >
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  )
}

export default function Settings() {
  const [s, update, reset] = useSettings()
  const { toast, clearNotifications, notifications } = useToast()
  const saved = (patch) => {
    update(patch)
    toast({ tone: 'success', title: 'Preference saved', duration: 1800 })
  }
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="card">
        <CardHeader icon={SlidersHorizontal} title="Planning defaults" description="Pre-filled in the Route Planner. Stored in this browser." />
        <div className="divide-y divide-stone-100 px-5 pb-2">
          <Row label="Default checkpoint interval" description="Shorter intervals give finer weather sampling but take longer to analyze.">
            <Segmented
              ariaLabel="Default checkpoint interval"
              value={s.defaultInterval}
              onChange={(v) => saved({ defaultInterval: v })}
              options={[10, 25, 50].map((v) => ({ value: v, label: `${v} mi` }))}
            />
          </Row>
          <Row label="Default load weight" description="Gross cargo weight used for load-adjusted wind risk.">
            <div className="relative w-40">
              <input
                type="number"
                min={0}
                max={200000}
                step={500}
                defaultValue={s.defaultLoad}
                onBlur={(e) => {
                  const v = Number(e.target.value)
                  if (!Number.isNaN(v) && v >= 0 && v <= 200000 && v !== s.defaultLoad) saved({ defaultLoad: v })
                }}
                className="field pr-9 tabular"
                aria-label="Default load weight in pounds"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">lb</span>
            </div>
          </Row>
        </div>
      </section>

      <section className="card">
        <CardHeader icon={MapIcon} title="Map display" />
        <div className="divide-y divide-stone-100 px-5 pb-2">
          <Row label="Base map">
            <Segmented ariaLabel="Base map" value={s.baseMap} onChange={(v) => saved({ baseMap: v })} options={Object.entries(BASE_MAPS).map(([k, v]) => ({ value: k, label: v.label }))} />
          </Row>
          <Row label="Show weather heatmap by default">
            <Switch label="Show weather heatmap" checked={s.showHeatmap} onChange={(v) => saved({ showHeatmap: v })} />
          </Row>
          <Row label="Default heatmap metric">
            <select value={s.heatMetric} onChange={(e) => saved({ heatMetric: e.target.value })} className="field w-44" aria-label="Default heatmap metric">
              {HEAT_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Show ETA markers" description="Arrival-time labels along the selected route.">
            <Switch label="Show ETA markers" checked={s.showEtaMarkers} onChange={(v) => saved({ showEtaMarkers: v })} />
          </Row>
        </div>
      </section>

      <section className="card">
        <CardHeader icon={Bell} title="Notifications" />
        <div className="px-5 pb-2">
          <Row label="Notification history" description={`${notifications.length} stored in this browser.`}>
            <Button size="sm" onClick={clearNotifications} disabled={!notifications.length}>
              Clear history
            </Button>
          </Row>
        </div>
      </section>

      <section className="card">
        <CardHeader icon={Keyboard} title="Keyboard shortcuts" />
        <ul className="grid gap-2 p-5 text-[13px] sm:grid-cols-2">
          {[
            ['⌘ K', 'Open search'],
            ['/', 'Open search'],
            ['[', 'Collapse sidebar'],
            ['Esc', 'Close drawer or dialog'],
            ['← →', 'Move the forecast slider (when focused)'],
            ['↑ ↓ Enter', 'Pick a location suggestion'],
          ].map(([k, d]) => (
            <li key={d + k} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-2">
              <span className="text-stone-600">{d}</span>
              <span className="kbd">{k}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex justify-end">
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            reset()
            toast({ tone: 'info', title: 'Preferences reset to defaults' })
          }}
        >
          Reset preferences
        </Button>
      </div>
    </div>
  )
}
