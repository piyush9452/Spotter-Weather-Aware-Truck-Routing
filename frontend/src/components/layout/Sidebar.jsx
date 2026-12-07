import { ChevronsUpDown, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { cx } from '../ui'
import { LogoMark } from './Logo'
import { NAV } from './nav'

function NavItem({ item, collapsed, onNavigate }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cx(
          'group relative flex h-9 items-center gap-3 rounded-lg text-[13.5px] font-medium transition-colors duration-150',
          collapsed ? 'justify-center px-0' : 'px-2.5',
          isActive ? 'bg-white/[0.09] text-white' : 'text-slate-300/80 hover:bg-white/[0.05] hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute -left-3 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-400" />}
          <Icon className={cx('h-[18px] w-[18px] shrink-0', isActive ? 'text-brand-300' : 'text-slate-400 group-hover:text-slate-200')} aria-hidden />
          {!collapsed && <span className="truncate">{item.label}</span>}
        </>
      )}
    </NavLink>
  )
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }) {
  const sections = [...new Set(NAV.map((n) => n.section))]
  const content = (isMobile) => {
    const c = collapsed && !isMobile
    return (
      <div className="flex h-full flex-col bg-navy-900 text-white">
        <div className={cx('flex h-16 items-center border-b border-white/[0.06]', c ? 'justify-center px-2' : 'justify-between px-4')}>
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-8 w-8 shrink-0 drop-shadow" />
            {!c && (
              <div className="leading-tight">
                <div className="text-[15px] font-semibold tracking-tight">Spotter</div>
                <div className="text-[11px] text-slate-400">Weather-Aware Routing</div>
              </div>
            )}
          </div>
          {isMobile && (
            <button onClick={onCloseMobile} className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close navigation">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5 scrollbar-thin" aria-label="Main">
          {sections.map((s) => (
            <div key={s}>
              {!c && <div className="mb-2 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-slate-500">{s}</div>}
              <div className="space-y-0.5">
                {NAV.filter((n) => n.section === s).map((item) => (
                  <NavItem key={item.to} item={item} collapsed={c} onNavigate={isMobile ? onCloseMobile : undefined} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        {!isMobile && (
          <div className={cx('px-3 pb-2', c && 'flex justify-center')}>
            <button
              onClick={onToggle}
              className={cx(
                'flex h-8 items-center gap-2 rounded-lg text-[12.5px] text-slate-400 transition hover:bg-white/[0.05] hover:text-white',
                c ? 'w-9 justify-center' : 'w-full px-2.5',
              )}
              aria-label={c ? 'Expand sidebar' : 'Collapse sidebar'}
              title={c ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {c ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
              {!c && <span>Collapse</span>}
              {!c && <span className="ml-auto text-[10.5px] text-slate-500">[</span>}
            </button>
          </div>
        )}

        <div className="border-t border-white/[0.06] p-3">
          <button
            className={cx(
              'flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition hover:bg-white/[0.05]',
              c && 'justify-center',
            )}
            aria-label="Account"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-semibold text-white ring-2 ring-white/10">
              FD
            </span>
            {!c && (
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-white">Fleet Dispatcher</span>
                  <span className="block truncate text-[11.5px] text-slate-400">Operations · Admin</span>
                </span>
                <ChevronsUpDown className="h-4 w-4 text-slate-500" />
              </>
            )}
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-navy-950 transition-[width] duration-200 ease-out lg:block',
          collapsed ? 'w-[72px]' : 'w-[248px]',
        )}
      >
        {content(false)}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-[1100] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 animate-fade-in bg-navy-950/50 backdrop-blur-[2px]" onClick={onCloseMobile} />
          <div className="absolute inset-y-0 left-0 w-[272px] animate-slide-up shadow-2xl">{content(true)}</div>
        </div>
      )}
    </>
  )
}
