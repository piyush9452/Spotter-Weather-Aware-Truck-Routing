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

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

/** Interpolate a colour on a metric's ramp, t in [0, 1]. */
export function heatColor(metric, t) {
  const stops = Object.entries(HEAT_GRADIENTS[metric]).map(([p, c]) => [Number(p), hex(c)])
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
 * Corridor heat glow. Each checkpoint is painted as a soft disc in its *own* colour
 * (no additive blending), so a run of low-risk points never reads as a hot spot.
 * `points`: [{ lat, lon, color, opacity, radius (m) }]
 */
export function HeatLayer({ points }) {
  const map = useMap()
  const groupRef = useRef(null)

  useEffect(() => {
    if (!map.getPane('heat')) {
      const pane = map.createPane('heat')
      pane.style.zIndex = 350
      pane.style.pointerEvents = 'none'
      pane.style.filter = 'blur(9px)'
    }
    const renderer = L.canvas({ pane: 'heat', padding: 0.5 })
    const group = L.layerGroup().addTo(map)
    group._renderer = renderer
    groupRef.current = group
    return () => {
      group.remove()
      groupRef.current = null
    }
  }, [map])

  useEffect(() => {
    const group = groupRef.current
    if (!group) return
    group.clearLayers()
    for (const p of points) {
      L.circle([p.lat, p.lon], {
        renderer: group._renderer,
        pane: 'heat',
        radius: p.radius,
        stroke: false,
        fillColor: p.color,
        fillOpacity: p.opacity,
        interactive: false,
      }).addTo(group)
    }
  }, [points])

  return null
}
