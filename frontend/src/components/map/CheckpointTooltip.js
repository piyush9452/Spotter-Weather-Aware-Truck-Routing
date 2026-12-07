import { arrivalAt, fmtDuration, fmtFull, fmtNum } from '../../lib/format'
import { avgRiskLabel, riskMeta } from '../../lib/risk'
import { weatherCode } from '../../lib/weatherCodes'

// Tooltips are built as HTML strings *when opened* (Leaflet calls the function lazily),
// so moving the forecast slider never re-renders hundreds of hidden tooltip trees.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

export function riskBadgeHtml(level) {
  const m = riskMeta(level)
  const dot = level === 4 ? '#fff' : m.color
  return `<span class="inline-flex items-center gap-1.5 rounded-full px-1.5 py-px text-[11px] font-medium ring-1 ring-inset ${m.badge}"><span class="h-1.5 w-1.5 rounded-full" style="background:${dot}"></span>${m.label}</span>`
}

const row = (label, value) =>
  `<div class="flex items-center gap-2"><span class="text-stone-500">${label}</span><span class="ml-auto font-medium text-stone-900 tabular">${value}</span></div>`

export function checkpointTooltipHtml(analysis, route, cp, hour) {
  const f = cp.forecast
  const level = f.risk[hour]
  const wx = weatherCode(f.code[hour])
  const loadAdjusted = level != null && f.weather_risk[hour] !== level
  const weatherRows =
    level == null
      ? '<p class="mt-2 text-stone-500">Forecast not available for this arrival time.</p>'
      : `<div class="mt-2 space-y-1">
          ${row('Distance from origin', `${fmtNum(cp.mile)} mi`)}
          ${row('Wind', `${fmtNum(f.wind[hour])} mph${f.gust[hour] != null ? ` · gust ${fmtNum(f.gust[hour])}` : ''}`)}
          ${row('Rain', `${f.rain[hour].toFixed(2)} in/hr`)}
          ${row('Snow', `${f.snow[hour].toFixed(2)} in/hr`)}
          ${row(esc(wx.label), f.temp[hour] != null ? `${f.temp[hour]}°F` : '—')}
        </div>`
  const load = loadAdjusted
    ? `<div class="mt-2 border-t border-stone-100 pt-2 text-[11.5px] text-stone-600">Weather alone: <b style="color:${riskMeta(f.weather_risk[hour]).color}">${riskMeta(f.weather_risk[hour]).label}</b> · raised by ${fmtNum(analysis.request.load_lbs)} lb load</div>`
    : ''
  return `<div class="w-[240px] p-3 text-xs">
    <div class="flex items-start justify-between gap-2">
      <div>
        <div class="text-[13px] font-semibold text-stone-900">${esc(route.name)} · Mile ${fmtNum(cp.mile)}</div>
        ${cp.road ? `<div class="text-[11px] text-stone-500">${esc(cp.road)}</div>` : ''}
      </div>
      ${riskBadgeHtml(level)}
    </div>
    <div class="mt-2 rounded-md bg-stone-50 px-2 py-1.5 text-[11.5px] text-stone-600">ETA <span class="font-medium text-stone-900">${fmtFull(arrivalAt(analysis, cp, hour))}</span> · ${fmtDuration(cp.eta_hours)} in</div>
    ${weatherRows}
    ${load}
    <div class="mt-2 text-[10.5px] text-stone-400">Click for checkpoint timeline</div>
  </div>`
}

export function routeSummaryHtml(route, hour, recommended) {
  const s = route.summaries[hour]
  return `<div class="w-[210px] p-3 text-xs">
    <div class="flex items-center justify-between gap-2">
      <span class="text-[13px] font-semibold text-stone-900">${esc(route.name)}</span>
      ${recommended ? '<span class="rounded-full bg-brand-50 px-1.5 py-px text-[10.5px] font-medium text-brand-800 ring-1 ring-inset ring-brand-600/25">Safest</span>' : ''}
    </div>
    ${route.via.length ? `<div class="truncate text-[11px] text-stone-500">via ${esc(route.via.join(' · '))}</div>` : ''}
    <div class="mt-2 space-y-1">
      ${row('Distance', `${fmtNum(route.distance_miles)} mi`)}
      ${row('Travel time', fmtDuration(route.duration_hours))}
      ${row('Severe-risk miles', fmtNum(s.severe_miles, 1))}
      ${row('High-risk miles', fmtNum(s.high_miles, 1))}
      ${row('Average risk', `${s.avg_risk.toFixed(2)} · ${avgRiskLabel(s.avg_risk)}`)}
      ${row('Checkpoints', route.checkpoints.length)}
    </div>
  </div>`
}
