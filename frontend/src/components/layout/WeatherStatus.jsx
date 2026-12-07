import { useEffect, useState } from 'react'
import { api } from '../../lib/api'
import { cx } from '../ui'

const STATES = {
  operational: { dot: 'bg-emerald-500', ring: 'bg-emerald-400', label: 'Live weather' },
  degraded: { dot: 'bg-amber-500', ring: 'bg-amber-400', label: 'Weather degraded' },
  offline: { dot: 'bg-red-500', ring: 'bg-red-400', label: 'Weather offline' },
  api_down: { dot: 'bg-red-500', ring: 'bg-red-400', label: 'API unreachable' },
  checking: { dot: 'bg-stone-400', ring: 'bg-stone-300', label: 'Checking…' },
}

export function useWeatherStatus() {
  const [status, setStatus] = useState({ state: 'checking' })
  useEffect(() => {
    let alive = true
    const check = async () => {
      try {
        const s = await api.status()
        if (alive) setStatus({ state: s.weather.status, ...s.weather })
      } catch {
        if (alive) setStatus({ state: 'api_down' })
      }
    }
    check()
    const id = setInterval(check, 120_000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])
  return status
}

export function WeatherStatus({ compact }) {
  const status = useWeatherStatus()
  const s = STATES[status.state] || STATES.checking
  const detail =
    status.state === 'operational'
      ? `${status.provider} · ${status.latency_ms} ms · checked ${new Date(status.checked_at * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
      : status.state === 'api_down'
        ? 'Start the Django backend on :8000'
        : status.provider || ''
  return (
    <div
      className={cx(
        'group relative hidden items-center gap-2 rounded-full border border-stone-200 bg-white py-1 pl-2.5 pr-3 text-[12.5px] font-medium text-stone-700 shadow-card sm:flex',
        compact && 'pr-2.5',
      )}
      role="status"
      aria-label={`${s.label}. ${detail}`}
    >
      <span className="relative flex h-2 w-2">
        {status.state === 'operational' && <span className={cx('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', s.ring)} />}
        <span className={cx('relative inline-flex h-2 w-2 rounded-full', s.dot)} />
      </span>
      {!compact && s.label}
      <div className="pointer-events-none absolute right-0 top-full z-50 mt-2 w-max max-w-[260px] rounded-lg bg-navy-900 px-2.5 py-1.5 text-xs font-normal text-slate-200 opacity-0 shadow-pop transition-opacity group-hover:opacity-100">
        {detail || s.label}
      </div>
    </div>
  )
}
