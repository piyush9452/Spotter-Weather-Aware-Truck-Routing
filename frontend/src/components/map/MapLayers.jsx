import L from 'leaflet'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import { segmentsByCheckpoint } from '../../lib/geometry'
import { ROUTE_COLORS, riskMeta } from '../../lib/risk'
import { checkpointTooltipHtml, routeSummaryHtml } from './CheckpointTooltip'

/*
 * Imperative Leaflet layers. Geometry is created once per analysis/selection; moving the
 * forecast slider only calls setStyle() on existing canvas paths. This keeps a slider step
 * well under one frame even with ~900 checkpoints on screen.
 */

/** Ref that always holds the latest value — read inside Leaflet callbacks. */
function useLatest(v) {
  const r = useRef(v)
  useLayoutEffect(() => {
    r.current = v
  })
  return r
}

function checkpointStyle(cp, hour, selected, focused) {
  const level = cp.forecast.risk[hour]
  return {
    radius: focused ? 9 : selected ? (level >= 2 ? 6 : 4.5) : level >= 2 ? 4 : 2.5,
    color: focused ? '#0B2530' : '#fff',
    weight: focused ? 3 : selected ? 1.75 : 1,
    fillColor: riskMeta(level).color,
    fillOpacity: selected ? 1 : 0.9,
    opacity: 1,
  }
}

export function CheckpointLayer({ analysis, routes, selectedId, showOthers, hour, focusIndex, onOpen }) {
  const map = useMap()
  const itemsRef = useRef([])
  const hourRef = useLatest(hour)
  const onOpenRef = useLatest(onOpen)

  useEffect(() => {
    const renderer = L.canvas({ padding: 0.3, tolerance: 4 })
    const group = L.layerGroup().addTo(map)
    const items = []
    // Others first so the selected route's markers draw on top.
    const ordered = [...routes.filter((r) => r.id !== selectedId && showOthers), ...routes.filter((r) => r.id === selectedId)]
    for (const route of ordered) {
      const selected = route.id === selectedId
      const last = route.checkpoints.length - 1
      for (const cp of route.checkpoints) {
        if (selected && (cp.index === 0 || cp.index === last)) continue // endpoints have their own markers
        const marker = L.circleMarker([cp.lat, cp.lon], { renderer, ...checkpointStyle(cp, hourRef.current, selected, false) })
        marker.bindTooltip(() => checkpointTooltipHtml(analysis, route, cp, hourRef.current), {
          direction: 'auto',
          offset: [8, 0],
          className: 'spotter-tip',
          opacity: 1,
        })
        marker.on('click', () => onOpenRef.current(route.id, cp.index))
        marker.addTo(group)
        items.push({ marker, cp, selected })
      }
    }
    itemsRef.current = items
    return () => {
      group.remove()
      itemsRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, analysis, routes, selectedId, showOthers])

  useEffect(() => {
    for (const { marker, cp, selected } of itemsRef.current) {
      const st = checkpointStyle(cp, hour, selected, selected && cp.index === focusIndex)
      marker.setRadius(st.radius)
      marker.setStyle(st)
    }
  }, [hour, focusIndex, analysis, routes, selectedId, showOthers])

  return null
}

/** Selected route drawn as one segment per checkpoint, coloured by that checkpoint's risk. */
export function SelectedRouteLayer({ route, hour, recommended }) {
  const map = useMap()
  const piecesRef = useRef([])
  const hourRef = useLatest(hour)
  const recRef = useLatest(recommended)

  useEffect(() => {
    const group = L.layerGroup().addTo(map)
    L.polyline(route.geometry, { color: '#0B2530', weight: 10, opacity: 0.18, interactive: false }).addTo(group)
    L.polyline(route.geometry, { color: '#fff', weight: 8, opacity: 1, interactive: false }).addTo(group)
    piecesRef.current = segmentsByCheckpoint(route).map((p) => {
      const cp = route.checkpoints[p.cpIndex]
      const line = L.polyline(p.latlngs, {
        color: riskMeta(cp.forecast.risk[hourRef.current]).color,
        weight: 5,
        opacity: 1,
        lineCap: 'round',
        interactive: false,
      }).addTo(group)
      return { line, cp }
    })
    // Invisible wide line for hovering the route summary.
    L.polyline(route.geometry, { color: '#000', weight: 16, opacity: 0 })
      .bindTooltip(() => routeSummaryHtml(route, hourRef.current, recRef.current), { sticky: true, direction: 'top', offset: [0, -10], className: 'spotter-tip', opacity: 1 })
      .addTo(group)
    return () => {
      group.remove()
      piecesRef.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, route])

  useEffect(() => {
    for (const { line, cp } of piecesRef.current) line.setStyle({ color: riskMeta(cp.forecast.risk[hour]).color })
  }, [hour, route])

  return null
}

/** Non-selected routes: route-coloured line + hover summary; click selects. */
export function GhostRoutesLayer({ routes, hour, hoveredId, recommendedId, onSelect, onHover }) {
  const map = useMap()
  const linesRef = useRef({})
  const hourRef = useLatest(hour)
  const recRef = useLatest(recommendedId)
  const cbRef = useLatest({ onSelect, onHover })

  useEffect(() => {
    const group = L.layerGroup().addTo(map)
    const lines = {}
    for (const route of routes) {
      const color = ROUTE_COLORS[route.id]
      const casing = L.polyline(route.geometry, { color: '#fff', weight: 7, opacity: 0.6, interactive: false }).addTo(group)
      const line = L.polyline(route.geometry, { color, weight: 4, opacity: 0.7, lineCap: 'round', interactive: false }).addTo(group)
      L.polyline(route.geometry, { color, weight: 18, opacity: 0 })
        .bindTooltip(() => routeSummaryHtml(route, hourRef.current, recRef.current === route.id) + '<div class="px-3 pb-2.5 -mt-1 text-[10.5px] text-stone-400">Click to select</div>', {
          sticky: true,
          direction: 'top',
          offset: [0, -10],
          className: 'spotter-tip',
          opacity: 1,
        })
        .on('click', () => cbRef.current.onSelect(route.id))
        .on('mouseover', () => cbRef.current.onHover(route.id))
        .on('mouseout', () => cbRef.current.onHover(null))
        .addTo(group)
      lines[route.id] = { casing, line }
    }
    linesRef.current = lines
    return () => group.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, routes])

  useEffect(() => {
    for (const [id, { casing, line }] of Object.entries(linesRef.current)) {
      const h = id === hoveredId
      casing.setStyle({ weight: h ? 9 : 7, opacity: h ? 0.9 : 0.6 })
      line.setStyle({ weight: h ? 5.5 : 4, opacity: h ? 0.95 : 0.7 })
    }
  }, [hoveredId, routes])

  return null
}
