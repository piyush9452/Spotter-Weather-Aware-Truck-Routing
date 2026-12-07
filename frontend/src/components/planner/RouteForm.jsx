import { ArrowDownUp, CalendarDays, CircleDot, Clock, Gauge, MapPin, Sparkles, Weight } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSettings } from '../../lib/settings'
import { useAnalysis } from '../../state/AnalysisContext'
import { Button, Segmented, cx } from '../ui'
import { AnalysisProgress } from './AnalysisProgress'
import { LocationInput } from './LocationInput'

const pad = (n) => String(n).padStart(2, '0')
const toDateInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const toTimeInput = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

function nextHour() {
  const d = new Date()
  d.setMinutes(0, 0, 0)
  d.setHours(d.getHours() + 1)
  return d
}

export const PRESETS = [
  { label: 'Chicago → Denver', origin: { name: 'Chicago, Illinois, United States', lat: 41.8781, lon: -87.6298 }, destination: { name: 'Denver, Colorado, United States', lat: 39.7392, lon: -104.9903 } },
  { label: 'Seattle → Salt Lake City', origin: { name: 'Seattle, Washington, United States', lat: 47.6062, lon: -122.3321 }, destination: { name: 'Salt Lake City, Utah, United States', lat: 40.7608, lon: -111.891 } },
  { label: 'Dallas → Atlanta', origin: { name: 'Dallas, Texas, United States', lat: 32.7767, lon: -96.797 }, destination: { name: 'Atlanta, Georgia, United States', lat: 33.749, lon: -84.388 } },
  { label: 'Minneapolis → Kansas City', origin: { name: 'Minneapolis, Minnesota, United States', lat: 44.9778, lon: -93.265 }, destination: { name: 'Kansas City, Missouri, United States', lat: 39.0997, lon: -94.5786 } },
]

const INTERVALS = [
  { value: 10, label: '10 mi' },
  { value: 25, label: '25 mi' },
  { value: 50, label: '50 mi' },
]

function Field({ label, htmlFor, icon: Icon, error, hint, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" aria-hidden />}
        {children}
      </div>
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint ? <p className="mt-1 text-xs text-stone-500">{hint}</p> : null}
    </div>
  )
}

export function RouteForm({ compact }) {
  const { analyze, cancel, status, draft, setDraft, analysis } = useAnalysis()
  const [settings] = useSettings()
  const initial = nextHour()
  const [origin, setOrigin] = useState(null)
  const [destination, setDestination] = useState(null)
  const [date, setDate] = useState(toDateInput(initial))
  const [time, setTime] = useState(toTimeInput(initial))
  const [load, setLoad] = useState(String(settings.defaultLoad))
  const [interval, setIntervalMiles] = useState(settings.defaultInterval)
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState(false)
  const loading = status === 'loading'

  // Prefill from the current analysis (on first mount) or an explicit draft (re-run / saved route).
  useEffect(() => {
    const src = draft || (analysis && !origin && !destination && { ...analysis.request, departure: null })
    if (!src) return
    setOrigin(src.origin)
    setDestination(src.destination)
    if (src.load_lbs != null) setLoad(String(src.load_lbs))
    if (src.interval_miles) setIntervalMiles(src.interval_miles)
    if (src.departure) {
      const d = new Date(src.departure)
      if (d > new Date()) {
        setDate(toDateInput(d))
        setTime(toTimeInput(d))
      }
    }
    if (draft) setDraft(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, analysis?.id])

  const limits = useMemo(() => {
    const now = new Date()
    const max = new Date(now.getTime() + 7 * 86400_000)
    return { min: toDateInput(now), max: toDateInput(max) }
  }, [])

  const validate = () => {
    const e = {}
    if (!origin) e.origin = 'Choose an origin from the suggestions.'
    if (!destination) e.destination = 'Choose a destination from the suggestions.'
    if (origin && destination && Math.abs(origin.lat - destination.lat) < 0.01 && Math.abs(origin.lon - destination.lon) < 0.01)
      e.destination = 'Destination must differ from origin.'
    const dep = new Date(`${date}T${time}`)
    if (!date || !time || Number.isNaN(dep.getTime())) e.departure = 'Enter a valid departure date and time.'
    else if (dep < new Date(Date.now() - 3600_000)) e.departure = 'Departure must be in the future.'
    else if (dep > new Date(Date.now() + 7 * 86400_000)) e.departure = 'Departure must be within the next 7 days.'
    const l = Number(load)
    if (load === '' || Number.isNaN(l)) e.load = 'Enter the load weight in pounds.'
    else if (l < 0 || l > 200000) e.load = 'Load must be between 0 and 200,000 lb.'
    return e
  }

  useEffect(() => {
    if (touched) setErrors(validate())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, destination, date, time, load, touched])

  const submit = async (ev) => {
    ev.preventDefault()
    setTouched(true)
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    try {
      await analyze({
        origin,
        destination,
        departure: new Date(`${date}T${time}`).toISOString(),
        load_lbs: Number(load),
        interval_miles: interval,
      })
    } catch (err) {
      if (err.fields) {
        const map = {}
        for (const [k, v] of Object.entries(err.fields)) {
          const key = k.startsWith('origin') ? 'origin' : k.startsWith('destination') ? 'destination' : k.startsWith('departure') ? 'departure' : k.startsWith('load') ? 'load' : null
          if (key) map[key] = v
        }
        setErrors((x) => ({ ...x, ...map }))
      }
    }
  }

  const swap = () => {
    setOrigin(destination)
    setDestination(origin)
  }

  const loadNum = Number(load)
  const loadHint =
    loadNum > 40000
      ? 'Over 40,000 lb: 35–44 mph wind escalates to Severe; 45+ mph is No Travel.'
      : loadNum > 30000
        ? 'Over 30,000 lb: 45–54 mph wind escalates to No Travel.'
        : 'At or below 30,000 lb, only the standard wind limits apply.'

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="relative space-y-3">
        <LocationInput
          label="Origin"
          value={origin}
          onChange={setOrigin}
          error={errors.origin}
          icon={CircleDot}
          iconClass="text-brand-600"
          placeholder="City, address or lat, lon"
        />
        <button
          type="button"
          onClick={swap}
          className="absolute right-3 top-[58px] z-10 flex h-7 w-7 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-500 shadow-card transition hover:rotate-180 hover:border-stone-300 hover:text-stone-900"
          aria-label="Swap origin and destination"
          title="Swap origin and destination"
        >
          <ArrowDownUp className="h-3.5 w-3.5" />
        </button>
        <LocationInput
          label="Destination"
          value={destination}
          onChange={setDestination}
          error={errors.destination}
          icon={MapPin}
          iconClass="text-red-500"
          placeholder="City, address or lat, lon"
        />
      </div>

      {!origin && !destination && !compact && (
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-xs text-stone-500">
            <Sparkles className="h-3 w-3" /> Quick start
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setOrigin(p.origin)
                  setDestination(p.destination)
                }}
                className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Departure date" htmlFor="dep-date" icon={CalendarDays}>
            <input
              id="dep-date"
              type="date"
              value={date}
              min={limits.min}
              max={limits.max}
              onChange={(e) => setDate(e.target.value)}
              className={cx('field relative pl-9 tabular', errors.departure && 'field-error')}
              aria-invalid={!!errors.departure}
            />
          </Field>
          <Field label="Time" htmlFor="dep-time" icon={Clock}>
            <input
              id="dep-time"
              type="time"
              step={900}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={cx('field relative pl-9 tabular', errors.departure && 'field-error')}
              aria-invalid={!!errors.departure}
            />
          </Field>
        </div>
        <p className={cx('mt-1 text-xs', errors.departure ? 'text-red-600' : 'text-stone-500')}>
          {errors.departure || `Local time (${Intl.DateTimeFormat().resolvedOptions().timeZone}). Up to 7 days ahead.`}
        </p>
      </div>

      <Field label="Truck load weight" htmlFor="load" icon={Weight} error={errors.load} hint={loadHint}>
        <input
          id="load"
          type="number"
          inputMode="numeric"
          min={0}
          max={200000}
          step={500}
          value={load}
          onChange={(e) => setLoad(e.target.value)}
          className={cx('field pl-9 pr-10 tabular', errors.load && 'field-error')}
          aria-invalid={!!errors.load}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-stone-400">lb</span>
      </Field>

      <div>
        <span className="label flex items-center gap-1.5">
          <Gauge className="h-3.5 w-3.5 text-stone-400" /> Checkpoint interval
        </span>
        <Segmented options={INTERVALS} value={interval} onChange={setIntervalMiles} ariaLabel="Checkpoint interval" className="flex w-full" />
        <p className="mt-1 text-xs text-stone-500">Weather is sampled along each route at this spacing.</p>
      </div>

      {loading ? (
        <AnalysisProgress onCancel={cancel} />
      ) : (
        <Button type="submit" variant="primary" size="lg" className="w-full">
          Analyze routes
        </Button>
      )}
    </form>
  )
}
