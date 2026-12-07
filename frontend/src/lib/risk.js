// Display metadata for risk levels. Classification itself happens on the backend
// (routing/services/risk.py) — the UI only renders the levels it receives.

export const RISK = [
  { level: 0, key: 'low', label: 'Low', color: '#16A34A', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-risk-low' },
  { level: 1, key: 'moderate', label: 'Moderate', color: '#EAB308', badge: 'bg-yellow-50 text-yellow-800 ring-yellow-600/25', dot: 'bg-risk-moderate' },
  { level: 2, key: 'high', label: 'High', color: '#F97316', badge: 'bg-orange-50 text-orange-700 ring-orange-600/20', dot: 'bg-risk-high' },
  { level: 3, key: 'severe', label: 'Severe', color: '#DC2626', badge: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-risk-severe' },
  { level: 4, key: 'notravel', label: 'No Travel', color: '#7F1D1D', badge: 'bg-red-900 text-white ring-red-950/30', dot: 'bg-risk-notravel' },
]

export const UNKNOWN = { level: null, key: 'unknown', label: 'No data', color: '#A8A29E', badge: 'bg-stone-100 text-stone-600 ring-stone-500/20', dot: 'bg-risk-unknown' }

export const riskMeta = (level) => (level == null ? UNKNOWN : RISK[level] ?? UNKNOWN)

export const ROUTE_COLORS = { A: '#0284C7', B: '#7C3AED', C: '#DB2777' } // validated: CVD ΔE ≥ 9 all pairs

/** Decode the per-hour component string ("wrsl" digits) into individual factor levels. */
export function components(cp, hour) {
  const s = cp.forecast.components?.slice(hour * 4, hour * 4 + 4)
  if (!s || s.includes('-')) return null
  const [wind, rain, snow, load] = s.split('').map(Number)
  return { wind, rain, snow, load }
}

/** Which factors set the overall level at this hour (for "driven by" labels). */
export function drivers(cp, hour) {
  const c = components(cp, hour)
  const overall = cp.forecast.risk[hour]
  if (!c || !overall) return []
  return Object.entries(c)
    .filter(([, v]) => v === overall)
    .map(([k]) => k)
}

/** Verbal description of the 0–4 distance-weighted average risk. */
export function avgRiskLabel(avg) {
  if (avg == null) return '—'
  if (avg < 0.15) return 'Minimal'
  if (avg < 0.6) return 'Low'
  if (avg < 1.4) return 'Moderate'
  if (avg < 2.4) return 'Elevated'
  return 'Extreme'
}

export const HEAT_METRICS = [
  { key: 'risk', label: 'Overall risk', unit: '', max: 4 },
  { key: 'wind', label: 'Wind', unit: 'mph', max: 55 },
  { key: 'rain', label: 'Rain', unit: 'in/hr', max: 0.5 },
  { key: 'snow', label: 'Snow', unit: 'in/hr', max: 2 },
]
