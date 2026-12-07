import L from 'leaflet'
import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'

// Colour ramps for the corridor heat glow (stop position → colour).
export const HEAT_GRADIENTS = {
  risk: { 0.0: '#16A34A', 0.25: '#EAB308', 0.5: '#F97316', 0.75: '#DC2626', 1.0: '#7F1D1D' },
  wind: { 0.0: '#bae6fd', 0.45: '#38bdf8', 0.65: '#6366f1', 0.82: '#7c3aed', 1.0: '#4c1d95' },
  rain: { 0.0: '#bfdbfe', 0.45: '#3b82f6', 0.7: '#1d4ed8', 1.0: '#1e1b4b' },
  snow: { 0.0: '#cffafe', 0.45: '#22d3ee', 0.7: '#0891b2', 1.0: '#4338ca' },
}

const renderers = new WeakMap()
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const RAMPS = Object.fromEntries(
  Object.entries(HEAT_GRADIENTS).map(([k, g]) => [k, Object.entries(g).map(([p, c]) => [Number(p), hex(c)])]),
)

/** Interpolate a colour on a metric's ramp, t in [0, 1]. */
export function heatColor(metric, t) {
  const stops = RAMPS[metric]
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const [p0, c0] = stops[i - 1]
      const [p1, c1] = stops[i]
      const k = (t - p0) / (p1 - p0 || 1)
      return `rgb(${c0.map((v, j) => Math.round(v + (c1[j] - v) * k)).join(',')})`
    }
  }
  return `rgb(${stops[stops.length - 1][1].join(',')})`
}

/**
 * Corridor heat glow. Each checkpoint is a soft disc in its *own* colour (no additive
 * blending, so a run of low-risk points never reads as a hot spot), drawn on a blurred
 * canvas pane beneath the routes.
 *
 * `positions` [{lat, lon, radius}] create the discs (only when they change);
 * `styles` [{color, opacity} | null] restyle them in place (every slider step).
 */
export function HeatLayer({ positions, styles }) {
  const map = useMap()
  const circlesRef = useRef([])

  useEffect(() => {
    if (!map.getPane('heat')) {
      const pane = map.createPane('heat')
      pane.style.zIndex = 350
      pane.style.pointerEvents = 'none'
      pane.style.filter = 'blur(9px)'
    }
    // One renderer (= one canvas) per map, reused across re-mounts.
    if (!renderers.has(map)) renderers.set(map, L.canvas({ pane: 'heat', padding: 0.5 }))
    const renderer = renderers.get(map)
    const group = L.layerGroup().addTo(map)
    circlesRef.current = positions.map((p) =>
      L.circle([p.lat, p.lon], { renderer, pane: 'heat', radius: p.radius, stroke: false, fillOpacity: 0, interactive: false }).addTo(group),
    )
    return () => {
      group.remove()
      circlesRef.current = []
    }
  }, [map, positions])

  useEffect(() => {
    const circles = circlesRef.current
    for (let i = 0; i < circles.length; i++) {
      const st = styles[i]
      circles[i].setStyle(st ? { fillColor: st.color, fillOpacity: st.opacity } : { fillOpacity: 0 })
    }
  }, [styles, positions])

  return null
}
