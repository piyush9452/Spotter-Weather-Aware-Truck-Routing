import { components } from './risk'
import { fmtNum } from './format'

/** Group consecutive checkpoints meeting `pred` into mile ranges. */
function ranges(cps, hour, pred) {
  const out = []
  let cur = null
  for (const cp of cps) {
    if (pred(cp)) {
      if (!cur) cur = { from: cp.mile, to: cp.mile, cps: [] }
      cur.to = cp.mile
      cur.cps.push(cp)
    } else if (cur) {
      out.push(cur)
      cur = null
    }
  }
  if (cur) out.push(cur)
  return out
}

const rangeText = (r) => (r.from === r.to ? `mile ${fmtNum(r.from)}` : `miles ${fmtNum(r.from)}–${fmtNum(r.to)}`)

function peak(cps, hour, key) {
  let best = null
  for (const cp of cps) {
    const v = cp.forecast[key][hour]
    if (v != null && (!best || v > best.v)) best = { v, cp }
  }
  return best
}

/**
 * Operational guidance derived strictly from the scored forecast at `hour`.
 * Each item: { tone: 'danger'|'warning'|'info'|'ok', title, body }
 */
export function safetyRecommendations(analysis, route, hour) {
  const cps = route.checkpoints
  const load = analysis.request.load_lbs
  const items = []

  const noTravel = ranges(cps, hour, (cp) => cp.forecast.risk[hour] === 4)
  if (noTravel.length) {
    items.push({
      tone: 'danger',
      title: 'No Travel conditions on this route',
      body: `Do not drive ${noTravel.map(rangeText).join(', ')} at this departure time. Hold, reroute, or delay departure.`,
    })
  }
  const severe = ranges(cps, hour, (cp) => cp.forecast.risk[hour] === 3)
  if (severe.length) {
    items.push({
      tone: 'danger',
      title: 'Severe weather segments',
      body: `Severe risk at ${severe.map(rangeText).join(', ')}. Only proceed with dispatcher approval and reduced speed.`,
    })
  }

  // Load-driven escalations (load factor is the sole driver of the overall level).
  let toNoTravel = 0
  let toSevere = 0
  for (const cp of cps) {
    const c = components(cp, hour)
    if (!c) continue
    const weather = Math.max(c.wind, c.rain, c.snow)
    if (c.load > weather) {
      if (c.load === 4) toNoTravel += 1
      else if (c.load === 3) toSevere += 1
    }
  }
  if (toNoTravel || toSevere) {
    const parts = []
    if (toNoTravel) parts.push(`${toNoTravel} checkpoint${toNoTravel > 1 ? 's' : ''} rise to No Travel because load exceeds 30,000 lb in 45–54 mph wind`)
    if (toSevere) parts.push(`${toSevere} checkpoint${toSevere > 1 ? 's' : ''} rise to Severe because load exceeds 40,000 lb in 35–44 mph wind`)
    items.push({
      tone: 'warning',
      title: `Load of ${fmtNum(load)} lb increases wind risk`,
      body: `${parts.join('; ')}. Reducing the load below these limits would lower the risk at those points.`,
    })
  }

  const wind = peak(cps, hour, 'wind')
  if (wind && wind.v >= 25) {
    items.push({
      tone: wind.v >= 35 ? 'warning' : 'info',
      title: `Crosswinds up to ${fmtNum(wind.v)} mph`,
      body: `Strongest near mile ${fmtNum(wind.cp.mile)}${wind.cp.road ? ` (${wind.cp.road})` : ''}. Lightly loaded and empty high-profile trailers are most exposed — reduce speed and keep both hands on the wheel.`,
    })
  }
  const snow = peak(cps, hour, 'snow')
  if (snow && snow.v >= 0.1) {
    items.push({
      tone: snow.v >= 0.5 ? 'warning' : 'info',
      title: `Snowfall up to ${snow.v.toFixed(2)} in/hr`,
      body: `Heaviest near mile ${fmtNum(snow.cp.mile)}. Carry chains, check chain-control rules, and increase following distance.`,
    })
  }
  const rain = peak(cps, hour, 'rain')
  if (rain && rain.v >= 0.05) {
    items.push({
      tone: rain.v >= 0.1 ? 'warning' : 'info',
      title: `Rain up to ${rain.v.toFixed(2)} in/hr`,
      body: `Heaviest near mile ${fmtNum(rain.cp.mile)}. Reduce speed on wet pavement and watch for standing water.`,
    })
  }

  const bd = analysis.best_departure
  if (bd && hour !== bd.offset_hours) {
    items.push({
      tone: 'info',
      title: `Lower-risk departure: +${bd.offset_hours}h`,
      body: `Leaving ${bd.offset_hours} hours later on Route ${bd.route_id} gives ${fmtNum(bd.metrics.severe_miles, 1)} severe-risk and ${fmtNum(bd.metrics.high_miles, 1)} high-risk miles, versus ${fmtNum(bd.now_metrics.severe_miles, 1)} and ${fmtNum(bd.now_metrics.high_miles, 1)} on the recommended route if you leave at the planned time.`,
    })
  }

  if (route.duration_hours > 11) {
    items.push({
      tone: 'info',
      title: 'Plan rest stops',
      body: `Driving time of ${Math.floor(route.duration_hours)}h+ exceeds the FMCSA 11-hour driving limit. ETAs here assume continuous driving, so arrival at later checkpoints will be later after rest breaks.`,
    })
  }

  if (!items.some((i) => i.tone === 'danger' || i.tone === 'warning')) {
    items.unshift({
      tone: 'ok',
      title: 'No weather restrictions forecast',
      body: 'Every checkpoint stays below High risk at this departure time. Standard pre-trip inspection applies.',
    })
  }
  return items
}
