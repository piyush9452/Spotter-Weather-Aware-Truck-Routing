export function fmtDuration(hours) {
  if (hours == null || Number.isNaN(hours)) return '—'
  const total = Math.round(Math.abs(hours) * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m}m`
  return `${h}h ${String(m).padStart(2, '0')}m`
}

export function fmtMiles(mi, digits = 0) {
  if (mi == null) return '—'
  return `${Number(mi).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits })} mi`
}

export function fmtNum(n, digits = 0) {
  if (n == null) return '—'
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits })
}

export function fmtLbs(n) {
  return n == null ? '—' : `${Number(n).toLocaleString()} lb`
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const dayTimeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const fullFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export const fmtTime = (d) => timeFmt.format(d)
export const fmtDayTime = (d) => dayTimeFmt.format(d)
export const fmtDate = (d) => dateFmt.format(d)
export const fmtFull = (d) => fullFmt.format(d)

/** Arrival Date at a checkpoint for a departure offset (hours). */
export function arrivalAt(analysis, cp, hour) {
  return new Date((analysis.request.departure_unix + hour * 3600 + cp.eta_hours * 3600) * 1000)
}

export function departureAt(analysis, hour) {
  return new Date((analysis.request.departure_unix + hour * 3600) * 1000)
}

export function relativeTime(iso) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'just now'
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}d ago`
  return dateFmt.format(new Date(iso))
}

export const shortPlace = (name = '') => name.split(',')[0]
