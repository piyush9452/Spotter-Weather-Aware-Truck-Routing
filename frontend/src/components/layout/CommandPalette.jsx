import { ArrowRight, Bookmark, CornerDownLeft, History, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../lib/api'
import { relativeTime, shortPlace } from '../../lib/format'
import { Spinner, cx } from '../ui'
import { NAV } from './nav'

export function CommandPalette({ open, onClose }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [remote, setRemote] = useState({ analyses: [], saved: [], loading: false })
  const inputRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (!open) return
    setQ('')
    setActive(0)
    setTimeout(() => inputRef.current?.focus(), 10)
    api.savedRoutes().then((d) => setRemote((r) => ({ ...r, saved: d.results }))).catch(() => {})
  }, [open])

  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    setRemote((r) => ({ ...r, loading: true }))
    const t = setTimeout(() => {
      api
        .analyses({ q, limit: 6 }, ctrl.signal)
        .then((d) => setRemote((r) => ({ ...r, analyses: d.results, loading: false })))
        .catch(() => setRemote((r) => ({ ...r, loading: false })))
    }, 160)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q, open])

  const items = useMemo(() => {
    const term = q.trim().toLowerCase()
    const pages = NAV.filter((n) => !term || n.label.toLowerCase().includes(term)).map((n) => ({
      group: 'Pages',
      id: `p${n.to}`,
      icon: n.icon,
      title: n.label,
      to: n.to,
    }))
    const saved = remote.saved
      .filter((s) => !term || `${s.name} ${s.analysis_summary.origin_name} ${s.analysis_summary.destination_name}`.toLowerCase().includes(term))
      .slice(0, 5)
      .map((s) => ({
        group: 'Saved routes',
        id: `s${s.id}`,
        icon: Bookmark,
        title: s.name,
        sub: `${shortPlace(s.analysis_summary.origin_name)} → ${shortPlace(s.analysis_summary.destination_name)} · Route ${s.route_id}`,
        to: `/planner?analysis=${s.analysis}&route=${s.route_id}`,
      }))
    const trips = remote.analyses.map((a) => ({
      group: 'Trip history',
      id: `a${a.id}`,
      icon: History,
      title: `${shortPlace(a.origin_name)} → ${shortPlace(a.destination_name)}`,
      sub: `Route ${a.recommended_route} recommended · ${relativeTime(a.created_at)}`,
      to: `/planner?analysis=${a.id}`,
    }))
    return [...pages, ...saved, ...trips]
  }, [q, remote])

  useEffect(() => setActive(0), [q])

  if (!open) return null

  const go = (item) => {
    navigate(item.to)
    onClose()
  }

  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => Math.min(items.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(0, a - 1))
    } else if (e.key === 'Enter' && items[active]) {
      go(items[active])
    } else if (e.key === 'Escape') {
      onClose()
    }
  }

  let lastGroup = null
  return (
    <div className="fixed inset-0 z-[1150] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Search">
      <div className="absolute inset-0 animate-fade-in bg-navy-950/30 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-[560px] animate-slide-up overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-pop">
        <div className="flex items-center gap-3 border-b border-stone-100 px-4">
          <Search className="h-[18px] w-[18px] text-stone-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search pages, saved routes, trips…"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-stone-400 focus-visible:ring-0 focus-visible:ring-offset-0"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={items[active] ? `cmdk-${items[active].id}` : undefined}
          />
          {remote.loading && <Spinner />}
          <span className="kbd">Esc</span>
        </div>
        <ul id="cmdk-list" role="listbox" className="max-h-[400px] overflow-y-auto p-2 scrollbar-thin">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-stone-500">No results for “{q}”</li>}
          {items.map((item, i) => {
            const header = item.group !== lastGroup ? item.group : null
            lastGroup = item.group
            const Icon = item.icon
            return (
              <li key={item.id} role="presentation">
                {header && <div className="px-2.5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-stone-400 first:pt-1">{header}</div>}
                <div
                  id={`cmdk-${item.id}`}
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(item)}
                  className={cx(
                    'flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2',
                    i === active ? 'bg-stone-100' : 'hover:bg-stone-50',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0 text-stone-500" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-stone-900">{item.title}</div>
                    {item.sub && <div className="truncate text-xs text-stone-500">{item.sub}</div>}
                  </div>
                  {i === active ? <CornerDownLeft className="h-3.5 w-3.5 text-stone-400" /> : <ArrowRight className="h-3.5 w-3.5 text-transparent" />}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
