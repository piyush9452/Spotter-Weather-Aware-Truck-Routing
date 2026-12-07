import { ChevronRight, Menu, Search } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { usePersistentState } from '../../lib/settings'
import { RouteDrawer } from '../routes/RouteDrawer'
import { IconButton, Skeleton, cx } from '../ui'
import { CommandPalette } from './CommandPalette'
import { pageFor } from './nav'
import { Sidebar } from './Sidebar'
import { Notifications } from './Notifications'
import { WeatherStatus } from './WeatherStatus'

export function AppShell() {
  const [collapsed, setCollapsed] = usePersistentState('spotter.sidebarCollapsed', false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const { pathname } = useLocation()
  const page = pageFor(pathname)

  useEffect(() => {
    document.title = `${page.label} · Spotter`
  }, [page])

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      } else if (e.key === '/' && !typing) {
        e.preventDefault()
        setPaletteOpen(true)
      } else if (e.key === '[' && !typing) {
        setCollapsed((c) => !c)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setCollapsed])

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[2000] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className={cx('transition-[padding] duration-200 ease-out', collapsed ? 'lg:pl-[72px]' : 'lg:pl-[248px]')}>
        <header className="sticky top-0 z-[1000] border-b border-stone-200/70 bg-canvas/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <IconButton label="Open navigation" icon={Menu} className="-ml-1 lg:hidden" onClick={() => setMobileOpen(true)} />
            <div className="min-w-0 flex-1">
              <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-[12px] text-stone-500 sm:flex">
                <span>Spotter</span>
                <ChevronRight className="h-3 w-3 text-stone-400" />
                <span>{page.section}</span>
              </nav>
              <h1 className="truncate text-[17px] font-semibold leading-tight tracking-tight text-stone-900">{page.label}</h1>
            </div>

            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden h-9 w-[260px] items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 text-[13px] text-stone-400 shadow-card transition hover:border-stone-300 hover:text-stone-600 md:flex xl:w-[320px]"
            >
              <Search className="h-4 w-4" />
              <span className="flex-1 text-left">Search routes, trips…</span>
              <span className="kbd">⌘K</span>
            </button>
            <IconButton label="Search" icon={Search} className="md:hidden" onClick={() => setPaletteOpen(true)} />

            <WeatherStatus />
            <Notifications />
            <button
              className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-semibold text-white ring-2 ring-white shadow-card"
              aria-label="Account: Fleet Dispatcher"
              title="Fleet Dispatcher"
            >
              FD
            </button>
          </div>
        </header>

        <main id="main" className="px-4 py-5 sm:px-6 sm:py-6">
          <Suspense
            fallback={
              <div className="space-y-4">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-72 w-full rounded-2xl" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
      </div>

      <RouteDrawer />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}

