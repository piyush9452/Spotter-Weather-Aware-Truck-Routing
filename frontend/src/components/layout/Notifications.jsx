import { AlertTriangle, Bell, CheckCircle2, Info, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { relativeTime } from '../../lib/format'
import { useToast } from '../../state/ToastContext'
import { EmptyState, IconButton, cx } from '../ui'

const ICONS = {
  success: [CheckCircle2, 'text-emerald-600 bg-emerald-50'],
  warning: [AlertTriangle, 'text-orange-600 bg-orange-50'],
  error: [XCircle, 'text-red-600 bg-red-50'],
  info: [Info, 'text-brand-700 bg-brand-50'],
}

export function Notifications() {
  const { notifications, markAllRead, clearNotifications } = useToast()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()
  const unread = notifications.filter((n) => !n.read).length

  useEffect(() => {
    if (!open) return
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <IconButton
        label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        icon={Bell}
        active={open}
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o)
          if (!open && unread) setTimeout(markAllRead, 1200)
        }}
      />
      {unread > 0 && (
        <span className="pointer-events-none absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white ring-2 ring-canvas">
          {unread}
        </span>
      )}
      {open && (
        <div className="absolute right-0 top-full z-[1050] mt-2 w-[360px] max-w-[calc(100vw-1.5rem)] animate-slide-up overflow-hidden rounded-xl border border-stone-200 bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <span className="text-sm font-semibold">Notifications</span>
            {notifications.length > 0 && (
              <button onClick={clearNotifications} className="text-xs font-medium text-stone-500 hover:text-stone-900">
                Clear all
              </button>
            )}
          </div>
          <div className="max-h-[380px] overflow-y-auto scrollbar-thin">
            {notifications.length === 0 ? (
              <EmptyState icon={Bell} title="You're all caught up" description="Analysis results and weather alerts will appear here." className="py-10" />
            ) : (
              notifications.map((n) => {
                const [Icon, cls] = ICONS[n.tone] || ICONS.info
                return (
                  <button
                    key={n.id}
                    onClick={() => {
                      if (n.href) navigate(n.href)
                      setOpen(false)
                    }}
                    className="flex w-full items-start gap-3 border-b border-stone-100 px-4 py-3 text-left transition last:border-0 hover:bg-stone-50"
                  >
                    <span className={cx('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', cls)}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-stone-900">{n.title}</span>
                        {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" />}
                      </span>
                      {n.description && <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-stone-500">{n.description}</span>}
                      <span className="mt-1 block text-[11px] text-stone-400">{relativeTime(n.at)}</span>
                    </span>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
