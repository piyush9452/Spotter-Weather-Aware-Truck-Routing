import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { fmtNum, shortPlace } from '../lib/format'
import { useToast } from './ToastContext'

const Ctx = createContext(null)
const LAST_KEY = 'spotter.lastAnalysis'

export function AnalysisProvider({ children }) {
  const { toast } = useToast()
  const [analysis, setAnalysis] = useState(null)
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const [error, setError] = useState(null)
  const [hour, setHour] = useState(0)
  const [selectedRouteId, setSelectedRouteId] = useState(null)
  const [hoveredRouteId, setHoveredRouteId] = useState(null)
  const [drawer, setDrawer] = useState({ open: false, routeId: null, cpIndex: null })
  const [draft, setDraft] = useState(null) // prefill for the route form
  const abortRef = useRef(null)

  const adopt = useCallback((data) => {
    setAnalysis(data)
    setHour(0)
    setSelectedRouteId(data.recommendations[0].route_id)
    setStatus('ready')
    setError(null)
    localStorage.setItem(LAST_KEY, data.id)
  }, [])

  const analyze = useCallback(
    async (payload) => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setStatus('loading')
      setError(null)
      setDrawer((d) => ({ ...d, open: false }))
      try {
        const data = await api.analyze(payload, ctrl.signal)
        adopt(data)
        const rec = data.recommendations[0]
        const trip = `${shortPlace(payload.origin.name)} → ${shortPlace(payload.destination.name)}`
        toast({
          tone: rec.verdict === 'clear' ? 'success' : 'warning',
          title: `Analysis complete · ${trip}`,
          description: rec.headline + '.',
          notify: true,
          href: `/planner?analysis=${data.id}`,
        })
        const worst = Math.max(...data.routes.map((r) => r.summaries[0].severe_miles))
        if (worst > 0) {
          toast({
            tone: 'warning',
            title: 'Severe weather on the corridor',
            description: `Up to ${fmtNum(worst, 1)} severe-risk miles on at least one route (${trip}).`,
            notify: true,
            duration: 6000,
            href: `/planner?analysis=${data.id}`,
          })
        }
        return data
      } catch (err) {
        if (err.name === 'AbortError') {
          setStatus(analysis ? 'ready' : 'idle')
          return null
        }
        setError(err)
        setStatus('error')
        toast({ tone: 'error', title: 'Route analysis failed', description: err.message })
        throw err
      } finally {
        if (abortRef.current === ctrl) abortRef.current = null
      }
    },
    [adopt, toast, analysis],
  )

  const cancel = useCallback(() => abortRef.current?.abort(), [])

  const loadAnalysis = useCallback(
    async (id, { routeId, quiet } = {}) => {
      if (analysis?.id === id) {
        if (routeId) setSelectedRouteId(routeId)
        return analysis
      }
      setStatus('loading')
      try {
        const data = await api.analysis(id)
        adopt(data)
        if (routeId) setSelectedRouteId(routeId)
        return data
      } catch (err) {
        setStatus(analysis ? 'ready' : 'idle')
        if (!quiet) toast({ tone: 'error', title: 'Could not open analysis', description: err.message })
        if (err.status === 404) localStorage.removeItem(LAST_KEY)
        return null
      }
    },
    [adopt, analysis, toast],
  )

  // Restore the most recent analysis after a reload.
  useEffect(() => {
    const id = localStorage.getItem(LAST_KEY)
    if (id) loadAnalysis(id, { quiet: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const clear = useCallback(() => {
    setAnalysis(null)
    setStatus('idle')
    localStorage.removeItem(LAST_KEY)
  }, [])

  const value = useMemo(() => {
    const routes = analysis?.routes ?? []
    const recommendation = analysis?.recommendations[hour] ?? null
    const selectedRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null
    return {
      analysis,
      status,
      error,
      hour,
      setHour,
      routes,
      recommendation,
      selectedRoute,
      selectedRouteId: selectedRoute?.id ?? null,
      selectRoute: setSelectedRouteId,
      hoveredRouteId,
      setHoveredRouteId,
      drawer,
      openDrawer: (routeId, cpIndex = null) => {
        setSelectedRouteId(routeId)
        setDrawer({ open: true, routeId, cpIndex })
      },
      closeDrawer: () => setDrawer((d) => ({ ...d, open: false })),
      analyze,
      cancel,
      loadAnalysis,
      clear,
      draft,
      setDraft,
    }
  }, [analysis, status, error, hour, selectedRouteId, hoveredRouteId, drawer, analyze, cancel, loadAnalysis, clear, draft])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAnalysis = () => useContext(Ctx)
