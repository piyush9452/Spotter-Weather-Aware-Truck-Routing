import { Bookmark, History, Map as MapIcon, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, EmptyState, IconButton, Skeleton, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { fmtDayTime, fmtDuration, fmtLbs, fmtNum, relativeTime, shortPlace } from '../lib/format'
import { ROUTE_COLORS } from '../lib/risk'
import { useAnalysis } from '../state/AnalysisContext'
import { useToast } from '../state/ToastContext'
import { VERDICT_BADGE } from './Overview'

export default function TripHistory() {
  const [q, setQ] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const { toast } = useToast()
  const { setDraft, analysis, clear } = useAnalysis()
  const navigate = useNavigate()

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    const t = setTimeout(() => {
      api
        .analyses({ q, limit: 100 }, ctrl.signal)
        .then((d) => {
          setData(d)
          setError(null)
        })
        .catch((e) => e.name !== 'AbortError' && setError(e))
        .finally(() => !ctrl.signal.aborted && setLoading(false))
    }, 200)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q])

  const remove = async (a) => {
    setData((d) => ({ ...d, count: d.count - 1, results: d.results.filter((x) => x.id !== a.id) }))
    try {
      await api.deleteAnalysis(a.id)
      if (analysis?.id === a.id) clear()
      toast({ tone: 'success', title: 'Trip deleted', description: `${shortPlace(a.origin_name)} → ${shortPlace(a.destination_name)}` })
    } catch (err) {
      toast({ tone: 'error', title: 'Could not delete trip', description: err.message })
    }
  }

  const rerun = async (a) => {
    try {
      const full = await api.analysis(a.id)
      setDraft({ origin: full.request.origin, destination: full.request.destination, load_lbs: full.request.load_lbs, interval_miles: full.request.interval_miles })
      navigate('/planner')
    } catch (err) {
      toast({ tone: 'error', title: 'Could not load trip', description: err.message })
    }
  }

  const rows = data?.results ?? []

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-stone-100 p-4">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by origin or destination" className="field pl-9" aria-label="Filter trips" />
        </div>
        {loading && data && <Spinner />}
        <span className="ml-auto text-[13px] text-stone-500">{data ? `${data.count} trip${data.count === 1 ? '' : 's'}` : ''}</span>
      </div>

      {error ? (
        <div className="p-6 text-sm text-red-700">{error.message}</div>
      ) : !data ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={History}
          title={q ? 'No matching trips' : 'No trip history yet'}
          description={q ? 'Try a different city name.' : 'Every route analysis is recorded here so you can reopen or re-run it.'}
          action={!q && <Link to="/planner"><Button variant="primary">Plan a route</Button></Link>}
          className="py-16"
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead className="bg-stone-50/70 text-[11.5px] uppercase tracking-wide text-stone-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Trip</th>
                <th className="px-3 py-2.5 font-medium">Departure</th>
                <th className="px-3 py-2.5 font-medium">Load</th>
                <th className="px-3 py-2.5 font-medium">Recommended</th>
                <th className="px-3 py-2.5 text-right font-medium">Severe / High mi</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Analyzed</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.map((a) => {
                const r = a.summary.routes.find((x) => x.id === a.recommended_route)
                const [label, cls] = VERDICT_BADGE[a.verdict] || VERDICT_BADGE.moderate
                return (
                  <tr key={a.id} className="group transition hover:bg-stone-50/70">
                    <td className="px-4 py-3">
                      <button onClick={() => navigate(`/planner?analysis=${a.id}`)} className="text-left">
                        <div className="font-medium text-stone-900 hover:text-brand-700">
                          {shortPlace(a.origin_name)} → {shortPlace(a.destination_name)}
                        </div>
                        <div className="text-xs text-stone-500">
                          {a.interval_miles} mi checkpoints{a.saved && <span className="ml-1.5 inline-flex items-center gap-0.5 text-brand-700"><Bookmark className="h-3 w-3" /> saved</span>}
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-3 text-stone-700 tabular">{fmtDayTime(new Date(a.departure_at))}</td>
                    <td className="px-3 py-3 text-stone-700 tabular">{fmtLbs(a.load_lbs)}</td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md text-[11px] font-bold text-white" style={{ background: ROUTE_COLORS[a.recommended_route] }}>
                          {a.recommended_route}
                        </span>
                        {r && <span className="text-stone-600 tabular">{fmtNum(r.distance_miles)} mi · {fmtDuration(r.duration_hours)}</span>}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right text-stone-700 tabular">
                      {r ? `${fmtNum(r.severe_miles, 1)} / ${fmtNum(r.high_miles, 1)}` : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <Badge className={cls}>{label}</Badge>
                    </td>
                    <td className="px-3 py-3 text-stone-500">{relativeTime(a.created_at)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-0.5 opacity-70 transition group-hover:opacity-100">
                        <IconButton label="Open snapshot" icon={MapIcon} className="h-8 w-8" onClick={() => navigate(`/planner?analysis=${a.id}`)} />
                        <IconButton label="Re-analyze with current weather" icon={RefreshCw} className="h-8 w-8" onClick={() => rerun(a)} />
                        <IconButton label="Delete trip" icon={Trash2} className="h-8 w-8 hover:!bg-red-50 hover:!text-red-600" onClick={() => remove(a)} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
