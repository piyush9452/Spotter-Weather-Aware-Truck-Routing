import { Bookmark, Check, Clock, Map as MapIcon, Milestone, Pencil, RefreshCw, Trash2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, EmptyState, IconButton, Skeleton } from '../components/ui'
import { api } from '../lib/api'
import { fmtDuration, fmtLbs, fmtNum, relativeTime, shortPlace } from '../lib/format'
import { ROUTE_COLORS } from '../lib/risk'
import { useAnalysis } from '../state/AnalysisContext'
import { useToast } from '../state/ToastContext'

function SavedCard({ item, onDelete, onRename, onRerun }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(item.name)
  const navigate = useNavigate()
  const s = item.analysis_summary
  const r = s.route

  return (
    <article className="card flex flex-col p-4 transition hover:shadow-pop">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: ROUTE_COLORS[item.route_id] }}>
          {item.route_id}
        </span>
        <div className="min-w-0 flex-1">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                onRename(item, name.trim() || item.name)
                setEditing(false)
              }}
              className="flex items-center gap-1"
            >
              <input value={name} onChange={(e) => setName(e.target.value)} className="field h-8 text-[13px]" autoFocus aria-label="Route name" maxLength={120} />
              <IconButton type="submit" label="Save name" icon={Check} className="h-8 w-8" />
              <IconButton type="button" label="Cancel" icon={X} className="h-8 w-8" onClick={() => setEditing(false)} />
            </form>
          ) : (
            <h3 className="truncate text-[14px] font-semibold text-stone-900">{item.name}</h3>
          )}
          <p className="mt-0.5 truncate text-xs text-stone-500">
            {shortPlace(s.origin_name)} → {shortPlace(s.destination_name)} · saved {relativeTime(item.created_at)}
          </p>
        </div>
        {!editing && (
          <div className="-mr-1 flex">
            <IconButton label="Rename" icon={Pencil} className="h-8 w-8" onClick={() => setEditing(true)} />
            <IconButton label="Delete saved route" icon={Trash2} className="h-8 w-8 hover:!bg-red-50 hover:!text-red-600" onClick={() => onDelete(item)} />
          </div>
        )}
      </div>
      {r && (
        <div className="mt-4 grid grid-cols-4 gap-2 text-[12px]">
          {[
            [Milestone, `${fmtNum(r.distance_miles)} mi`],
            [Clock, fmtDuration(r.duration_hours)],
            [null, `${fmtNum(r.severe_miles, 1)} severe`],
            [null, `${fmtNum(r.high_miles, 1)} high`],
          ].map(([Icon, v], i) => (
            <div key={i} className="flex items-center gap-1 rounded-md bg-stone-50 px-2 py-1.5 text-stone-700 tabular">
              {Icon && <Icon className="h-3 w-3 text-stone-400" />}
              {v}
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 text-[11.5px] text-stone-500">
        {fmtLbs(s.load_lbs)} · {s.interval_miles} mi checkpoints{r?.via?.length ? ` · via ${r.via.join(', ')}` : ''}
        {s.recommended_route === item.route_id && <span className="ml-1 font-medium text-brand-700">· was recommended</span>}
      </div>
      <div className="mt-4 flex gap-2 border-t border-stone-100 pt-3">
        <Button size="sm" icon={MapIcon} onClick={() => navigate(`/planner?analysis=${item.analysis}&route=${item.route_id}`)}>
          Open snapshot
        </Button>
        <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => onRerun(item)}>
          Re-analyze now
        </Button>
      </div>
    </article>
  )
}

export default function SavedRoutes() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState(null)
  const { toast } = useToast()
  const { setDraft } = useAnalysis()
  const navigate = useNavigate()

  const load = () => api.savedRoutes().then((d) => setItems(d.results)).catch(setError)
  useEffect(() => {
    load()
  }, [])

  const onDelete = async (item) => {
    setItems((xs) => xs.filter((x) => x.id !== item.id))
    try {
      await api.deleteSavedRoute(item.id)
      toast({ tone: 'success', title: 'Saved route removed', description: item.name })
    } catch (err) {
      toast({ tone: 'error', title: 'Could not delete', description: err.message })
      load()
    }
  }
  const onRename = async (item, name) => {
    setItems((xs) => xs.map((x) => (x.id === item.id ? { ...x, name } : x)))
    try {
      await api.updateSavedRoute(item.id, { name })
    } catch (err) {
      toast({ tone: 'error', title: 'Rename failed', description: err.message })
      load()
    }
  }
  const onRerun = async (item) => {
    try {
      const a = await api.analysis(item.analysis)
      setDraft({ origin: a.request.origin, destination: a.request.destination, load_lbs: a.request.load_lbs, interval_miles: a.request.interval_miles })
      navigate('/planner')
    } catch (err) {
      toast({ tone: 'error', title: 'Could not load route', description: err.message })
    }
  }

  if (error) return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error.message}</div>
  if (!items)
    return (
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}
      </div>
    )
  if (!items.length)
    return (
      <div className="card">
        <EmptyState
          icon={Bookmark}
          title="No saved routes yet"
          description="Save a route from the planner to keep lanes you run often one click away."
          action={<Link to="/planner"><Button variant="primary">Go to Route Planner</Button></Link>}
          className="py-20"
        />
      </div>
    )

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-stone-500">{items.length} saved route{items.length > 1 ? 's' : ''}. Snapshots keep the forecast from when they were analyzed; re-analyze for current weather.</p>
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {items.map((item) => (
          <SavedCard key={item.id} item={item} onDelete={onDelete} onRename={onRename} onRerun={onRerun} />
        ))}
      </div>
    </div>
  )
}
