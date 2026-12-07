import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { usePersistentState } from '../lib/settings'

const ToastCtx = createContext(null)

const TONES = {
  success: { Icon: CheckCircle2, cls: 'text-emerald-600' },
  error: { Icon: XCircle, cls: 'text-red-600' },
  warning: { Icon: AlertTriangle, cls: 'text-orange-500' },
  info: { Icon: Info, cls: 'text-brand-600' },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [notifications, setNotifications] = usePersistentState('spotter.notifications.v1', [])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const toast = useCallback(
    ({ title, description, tone = 'info', duration = 4500, notify = false, href }) => {
      const id = ++idRef.current
      setToasts((t) => [...t.slice(-3), { id, title, description, tone }])
      if (duration) setTimeout(() => dismiss(id), duration)
      if (notify) {
        setNotifications((n) =>
          [{ id: `${Date.now()}-${id}`, title, description, tone, href, at: new Date().toISOString(), read: false }, ...n].slice(0, 30),
        )
      }
      return id
    },
    [dismiss, setNotifications],
  )

  const value = useMemo(
    () => ({
      toast,
      notifications,
      markAllRead: () => setNotifications((n) => n.map((x) => ({ ...x, read: true }))),
      clearNotifications: () => setNotifications([]),
    }),
    [toast, notifications, setNotifications],
  )

  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[1200] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
      >
        {toasts.map((t) => {
          const { Icon, cls } = TONES[t.tone] || TONES.info
          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto flex animate-slide-up items-start gap-3 rounded-xl border border-stone-200 bg-white p-3.5 shadow-pop"
            >
              <Icon className={`mt-0.5 h-[18px] w-[18px] shrink-0 ${cls}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-stone-900">{t.title}</p>
                {t.description && <p className="mt-0.5 text-[13px] leading-snug text-stone-600">{t.description}</p>}
              </div>
              <button
                onClick={() => dismiss(t.id)}
                className="rounded-md p-0.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)
