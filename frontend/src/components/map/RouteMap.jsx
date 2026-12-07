import L from 'leaflet'
import { Crosshair, Layers, Map as MapIcon, Minus, Plus, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { arrivalAt, fmtDayTime, fmtDuration, fmtNum, shortPlace } from '../../lib/format'
import { boundsOf } from '../../lib/geometry'
import { HEAT_METRICS, ROUTE_COLORS, riskMeta } from '../../lib/risk'
import { BASE_MAPS, useSettings } from '../../lib/settings'
import { useAnalysis } from '../../state/AnalysisContext'
import { Segmented, cx } from '../ui'
import { HeatLayer, heatColor } from './HeatLayer'
import { MapLegend } from './MapLegend'
import { CheckpointLayer, GhostRoutesLayer, SelectedRouteLayer } from './MapLayers'

const US_VIEW = { center: [39.5, -96.5], zoom: 4 }

const endpointIcon = (kind) =>
  L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    html:
      kind === 'origin'
        ? '<div class="sp-endpoint sp-origin"><span></span></div>'
        : '<div class="sp-endpoint sp-dest"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22V4a1 1 0 0 1 1-1h12l-2 5 2 5H5"/></svg></div>',
  })
const ORIGIN_ICON = endpointIcon('origin')
const DEST_ICON = endpointIcon('dest')

function MapBridge({ onReady }) {
  const map = useMap()
  useEffect(() => {
    onReady(map)
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [map, onReady])
  return null
}

function FitBounds({ routes, signal }) {
  const map = useMap()
  useEffect(() => {
    if (!routes.length) return
    map.flyToBounds(boundsOf(routes), { padding: [56, 56], duration: 0.9, maxZoom: 10 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, signal])
  return null
}

function EtaMarkers({ analysis, route, hour }) {
  const marks = useMemo(() => {
    const total = route.duration_hours
    const step = [1, 2, 3, 4, 6, 8, 12].find((s) => total / s <= 4) ?? 24
    const out = []
    for (let h = step; h < total - step * 0.4; h += step) {
      const cp = route.checkpoints.find((c) => c.eta_hours >= h)
      if (cp && !out.some((o) => o.cp.index === cp.index)) out.push({ h, cp })
    }
    return out
  }, [route])
  return marks.map(({ h, cp }) => (
    <CircleMarker key={`eta-${route.id}-${h}`} center={[cp.lat, cp.lon]} radius={2} pathOptions={{ color: '#0B2530', weight: 0, fillOpacity: 0 }} interactive={false}>
      <Tooltip permanent direction="right" offset={[8, 0]} className="eta-tip">
        {fmtDayTime(arrivalAt(analysis, cp, hour))}
      </Tooltip>
    </CircleMarker>
  ))
}

function LayerToggle({ k, label, layers, setLayers }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-[13px] text-stone-700">
      {label}
      <button
        type="button"
        role="switch"
        aria-checked={layers[k]}
        onClick={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}
        className={cx('relative h-5 w-9 rounded-full transition-colors', layers[k] ? 'bg-brand-600' : 'bg-stone-300')}
      >
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', layers[k] ? 'left-[18px]' : 'left-0.5')} />
      </button>
    </label>
  )
}

function LayersPanel({ layers, setLayers, settings, updateSettings, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const onDown = (e) => !ref.current?.contains(e.target) && !e.target.closest?.('[data-layers-toggle]') && onClose()
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])
  return (
    <div ref={ref} className="absolute right-14 top-3 z-[500] w-[248px] animate-slide-up rounded-xl border border-stone-200 bg-white p-3.5 shadow-pop">
      <div className="eyebrow mb-2">Base map</div>
      <Segmented
        size="sm"
        className="flex w-full"
        ariaLabel="Base map"
        value={settings.baseMap}
        onChange={(v) => updateSettings({ baseMap: v })}
        options={Object.entries(BASE_MAPS).map(([k, v]) => ({ value: k, label: v.label }))}
      />
      <div className="eyebrow mb-1 mt-4">Overlays</div>
      <LayerToggle k="heat" label="Weather heatmap" layers={layers} setLayers={setLayers} />
      {layers.heat && (
        <select
          value={layers.metric}
          onChange={(e) => setLayers((l) => ({ ...l, metric: e.target.value }))}
          className="field mb-1 h-8 text-[13px]"
          aria-label="Heatmap metric"
        >
          {HEAT_METRICS.map((m) => (
            <option key={m.key} value={m.key}>
              Heatmap: {m.label}
            </option>
          ))}
        </select>
      )}
      {layers.heat && (
        <div className="mb-1 mt-1.5">
          <Segmented
            size="sm"
            className="flex w-full"
            ariaLabel="Heatmap time basis"
            value={layers.heatMode}
            onChange={(v) => setLayers((l) => ({ ...l, heatMode: v }))}
            options={[
              { value: 'eta', label: 'At truck ETA' },
              { value: 'clock', label: 'Forecast hour' },
            ]}
          />
          <p className="mt-1 text-[11px] leading-snug text-stone-500">
            {layers.heatMode === 'eta'
              ? 'Weather each checkpoint will have when the truck reaches it.'
              : 'Weather along the whole corridor at the slider\'s clock time.'}
          </p>
        </div>
      )}
      <LayerToggle k="checkpoints" label="Weather checkpoints" layers={layers} setLayers={setLayers} />
      <LayerToggle k="eta" label="ETA markers" layers={layers} setLayers={setLayers} />
      <LayerToggle k="allRoutes" label="Show all routes" layers={layers} setLayers={setLayers} />
    </div>
  )
}

export function RouteMap({ className, showLegend = true, showRouteChips = true }) {
  const { analysis, routes, selectedRoute, selectRoute, hoveredRouteId, setHoveredRouteId, hour, openDrawer, drawer, status, recommendation } = useAnalysis()
  const [settings, updateSettings] = useSettings()
  const [map, setMap] = useState(null)
  const [layersOpen, setLayersOpen] = useState(false)
  const [fitSignal, setFitSignal] = useState(0)
  const [layers, setLayers] = useState({
    heat: settings.showHeatmap,
    metric: settings.heatMetric,
    checkpoints: true,
    eta: settings.showEtaMarkers,
    allRoutes: true,
    heatMode: 'eta',
  })
  const base = BASE_MAPS[settings.baseMap] || BASE_MAPS.light

  const heatRoutes = useMemo(
    () => routes.filter((r) => layers.allRoutes || r.id === selectedRoute?.id),
    [routes, layers.allRoutes, selectedRoute?.id],
  )
  const heatPositions = useMemo(() => {
    if (!analysis) return []
    const radius = Math.max(9, analysis.request.interval_miles * 0.75) * 1609.344
    return heatRoutes.flatMap((r) => r.checkpoints.map((cp) => ({ lat: cp.lat, lon: cp.lon, radius, cp })))
  }, [analysis, heatRoutes])
  const heatStyles = useMemo(() => {
    const metric = HEAT_METRICS.find((m) => m.key === layers.metric) || HEAT_METRICS[0]
    const src = layers.heatMode === 'clock' ? 'snapshot' : 'forecast'
    return heatPositions.map(({ cp }) => {
      const v = cp[src]?.[metric.key]?.[hour]
      if (v == null) return null
      if (metric.key === 'risk') return { color: riskMeta(v).color, opacity: [0.3, 0.45, 0.55, 0.62, 0.72][v] }
      const t = Math.min(1, v / metric.max)
      return t < 0.04 ? null : { color: heatColor(metric.key, t), opacity: 0.25 + 0.5 * t }
    })
  }, [heatPositions, layers.metric, layers.heatMode, hour])
  const focusIndex = drawer.open && drawer.routeId === selectedRoute?.id ? drawer.cpIndex : null
  const onHoverRoute = useCallback((id) => setHoveredRouteId(id), [setHoveredRouteId])

  const others = useMemo(() => routes.filter((r) => r.id !== selectedRoute?.id), [routes, selectedRoute?.id])
  const origin = analysis?.request.origin
  const dest = analysis?.request.destination

  return (
    <div className={cx('relative isolate overflow-hidden bg-stone-100', className)}>
      <MapContainer
        center={US_VIEW.center}
        zoom={US_VIEW.zoom}
        zoomControl={false}
        preferCanvas
        className="h-full w-full"
        worldCopyJump
        zoomSnap={0.25}
        zoomDelta={0.5}
        minZoom={3}
        attributionControl
        keyboard
      >
        <MapBridge onReady={setMap} />
        <TileLayer key={settings.baseMap} url={base.url} attribution={base.attribution} maxNativeZoom={base.maxZoom} />
        {base.labels && <TileLayer key={`${settings.baseMap}-labels`} url={base.labels} maxNativeZoom={base.maxZoom} pane="shadowPane" />}
        {analysis && <FitBounds routes={routes} signal={`${analysis.id}-${fitSignal}`} />}
        {layers.heat && <HeatLayer positions={heatPositions} styles={heatStyles} />}

        {layers.allRoutes && (
          <GhostRoutesLayer
            routes={others}
            hour={hour}
            hoveredId={hoveredRouteId}
            recommendedId={recommendation?.route_id}
            onSelect={selectRoute}
            onHover={onHoverRoute}
          />
        )}
        {selectedRoute && <SelectedRouteLayer route={selectedRoute} hour={hour} recommended={recommendation?.route_id === selectedRoute.id} />}
        {layers.checkpoints && selectedRoute && (
          <CheckpointLayer
            analysis={analysis}
            routes={routes}
            selectedId={selectedRoute.id}
            showOthers={layers.allRoutes}
            hour={hour}
            focusIndex={focusIndex}
            onOpen={openDrawer}
          />
        )}
        {layers.eta && selectedRoute && <EtaMarkers analysis={analysis} route={selectedRoute} hour={hour} />}

        {origin && (
          <Marker position={[origin.lat, origin.lon]} icon={ORIGIN_ICON} keyboard={false}>
            <Tooltip direction="top" offset={[0, -12]} className="endpoint-tip">
              Origin · {shortPlace(origin.name)}
            </Tooltip>
          </Marker>
        )}
        {dest && (
          <Marker position={[dest.lat, dest.lon]} icon={DEST_ICON} keyboard={false}>
            <Tooltip direction="top" offset={[0, -12]} className="endpoint-tip">
              Destination · {shortPlace(dest.name)}
            </Tooltip>
          </Marker>
        )}
      </MapContainer>

      {/* Route selector chips */}
      {showRouteChips && routes.length > 0 && (
        <div className="absolute left-3 top-3 z-[500] flex flex-wrap gap-1.5" role="radiogroup" aria-label="Select route">
          {routes.map((r) => {
            const active = r.id === selectedRoute?.id
            const rec = recommendation?.route_id === r.id
            return (
              <button
                key={r.id}
                role="radio"
                aria-checked={active}
                onClick={() => selectRoute(r.id)}
                onMouseEnter={() => setHoveredRouteId(r.id)}
                onMouseLeave={() => setHoveredRouteId(null)}
                className={cx(
                  'flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[12.5px] font-medium shadow-card backdrop-blur transition',
                  active ? 'border-navy-900 bg-navy-900 text-white' : 'border-stone-200 bg-white/95 text-stone-700 hover:border-stone-300',
                )}
              >
                <span className="h-2.5 w-2.5 rounded-full ring-2 ring-white/70" style={{ background: ROUTE_COLORS[r.id] }} />
                Route {r.id}
                <span className={cx('hidden font-normal tabular sm:inline', active ? 'text-slate-300' : 'text-stone-500')}>
                  {fmtDuration(r.duration_hours)} · {fmtNum(r.summaries[hour].severe_miles)} sev mi
                </span>
                {rec && <Star className={cx('h-3 w-3', active ? 'fill-brand-300 text-brand-300' : 'fill-brand-600 text-brand-600')} aria-label="Recommended" />}
              </button>
            )
          })}
        </div>
      )}

      {/* Map controls */}
      <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
        <div className="flex flex-col overflow-hidden rounded-lg border border-stone-200 bg-white shadow-card">
          <button onClick={() => map?.zoomIn()} className="flex h-9 w-9 items-center justify-center text-stone-600 hover:bg-stone-50 hover:text-stone-900" aria-label="Zoom in">
            <Plus className="h-4 w-4" />
          </button>
          <div className="h-px bg-stone-200" />
          <button onClick={() => map?.zoomOut()} className="flex h-9 w-9 items-center justify-center text-stone-600 hover:bg-stone-50 hover:text-stone-900" aria-label="Zoom out">
            <Minus className="h-4 w-4" />
          </button>
        </div>
        <button
          onClick={() => (analysis ? setFitSignal((s) => s + 1) : map?.flyTo(US_VIEW.center, US_VIEW.zoom, { duration: 0.6 }))}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-600 shadow-card hover:bg-stone-50 hover:text-stone-900"
          aria-label="Fit routes to view"
          title="Fit routes to view"
        >
          <Crosshair className="h-4 w-4" />
        </button>
        <button
          data-layers-toggle
          onClick={() => setLayersOpen((o) => !o)}
          className={cx(
            'flex h-9 w-9 items-center justify-center rounded-lg border shadow-card',
            layersOpen ? 'border-navy-900 bg-navy-900 text-white' : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50 hover:text-stone-900',
          )}
          aria-label="Map layers"
          aria-expanded={layersOpen}
          title="Map layers"
        >
          <Layers className="h-4 w-4" />
        </button>
      </div>
      {layersOpen && (
        <LayersPanel layers={layers} setLayers={setLayers} settings={settings} updateSettings={updateSettings} onClose={() => setLayersOpen(false)} />
      )}

      {showLegend && analysis && <MapLegend metric={layers.heat ? layers.metric : null} mode={layers.heatMode} />}

      {/* Empty + loading overlays */}
      {!analysis && status !== 'loading' && (
        <div className="pointer-events-none absolute inset-0 z-[450] flex items-center justify-center bg-gradient-to-b from-white/10 to-white/50 p-6">
          <div className="pointer-events-auto max-w-sm animate-slide-up rounded-2xl border border-stone-200 bg-white/95 p-6 text-center shadow-pop backdrop-blur">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10">
              <MapIcon className="h-5 w-5" />
            </div>
            <h3 className="text-[15px] font-semibold">Plan a route to see the weather corridor</h3>
            <p className="mt-1 text-[13px] text-stone-500">
              Spotter compares three road routes and checks the forecast at every checkpoint, for the hour the truck will actually be there.
            </p>
          </div>
        </div>
      )}
      {status === 'loading' && (
        <div className="absolute inset-0 z-[450] flex animate-fade-in items-center justify-center bg-white/40 backdrop-blur-[1.5px]">
          <svg viewBox="0 0 200 80" className="h-20 w-52" aria-hidden>
            <path d="M10 60 C 50 10, 90 70, 130 30 S 180 20, 190 20" fill="none" stroke="#CFEDEE" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M10 60 C 50 10, 90 70, 130 30 S 180 20, 190 20"
              fill="none"
              stroke="#087E83"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray="10 14"
              className="animate-dash"
            />
            <circle cx="10" cy="60" r="7" fill="#087E83" stroke="#fff" strokeWidth="3" />
            <circle cx="190" cy="20" r="7" fill="#DC2626" stroke="#fff" strokeWidth="3" />
          </svg>
        </div>
      )}
    </div>
  )
}
