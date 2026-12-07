import { Loader2 } from 'lucide-react'
import { forwardRef } from 'react'
import { riskMeta } from '../lib/risk'

export const cx = (...c) => c.filter(Boolean).join(' ')

const BUTTON = {
  primary:
    'bg-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_2px_rgba(8,126,131,0.3)] hover:bg-brand-700 active:bg-brand-800 disabled:bg-brand-600/50',
  secondary: 'border border-stone-200 bg-white text-stone-800 shadow-card hover:bg-stone-50 hover:border-stone-300 disabled:opacity-50',
  ghost: 'text-stone-600 hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50',
  danger: 'border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50',
}
const SIZES = { sm: 'h-8 px-2.5 text-[13px] gap-1.5', md: 'h-9 px-3.5 text-sm gap-2', lg: 'h-11 px-5 text-[15px] gap-2' }

export const Button = forwardRef(function Button(
  { variant = 'secondary', size = 'md', loading, icon: Icon, className, children, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={cx(
        'inline-flex select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all duration-150 disabled:cursor-not-allowed',
        BUTTON[variant],
        SIZES[size],
        className,
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  )
})

export function IconButton({ label, icon: Icon, className, active, ...props }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 transition hover:bg-stone-100 hover:text-stone-900',
        active && 'bg-stone-100 text-stone-900',
        className,
      )}
      {...props}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden />
    </button>
  )
}

export function Badge({ children, className, icon: Icon }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset',
        className || 'bg-stone-100 text-stone-700 ring-stone-500/15',
      )}
    >
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {children}
    </span>
  )
}

export function RiskBadge({ level, className, size = 'md' }) {
  const m = riskMeta(level)
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ring-inset',
        size === 'sm' ? 'px-1.5 py-px text-[11px]' : 'px-2 py-0.5 text-[11.5px]',
        m.badge,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: level === 4 ? '#fff' : m.color }} />
      {m.label}
    </span>
  )
}

export function RiskDot({ level, className }) {
  const m = riskMeta(level)
  return <span className={cx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', className)} style={{ background: m.color }} />
}

export function Skeleton({ className }) {
  return (
    <div className={cx('relative overflow-hidden rounded-md bg-stone-200/60', className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent" />
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {Icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-stone-200 bg-white shadow-card">
          <Icon className="h-5 w-5 text-stone-500" aria-hidden />
        </div>
      )}
      <h3 className="text-[15px] font-semibold text-stone-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-stone-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Segmented({ options, value, onChange, size = 'md', ariaLabel, className }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cx('inline-flex rounded-lg bg-stone-100 p-0.5', className)}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex-1 whitespace-nowrap rounded-md font-medium transition-all duration-150',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
              active ? 'bg-white text-stone-900 shadow-card ring-1 ring-stone-200/80' : 'text-stone-500 hover:text-stone-800',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function CardHeader({ title, description, icon: Icon, action, className }) {
  return (
    <div className={cx('flex items-start justify-between gap-4 px-5 pt-5', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10">
            <Icon className="h-4 w-4" aria-hidden />
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-stone-900">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-stone-500">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  )
}

export function Metric({ label, value, sub, icon: Icon, tone, className }) {
  return (
    <div className={cx('card p-4', className)}>
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-stone-500">{label}</span>
        {Icon && <Icon className={cx('h-4 w-4', tone || 'text-stone-400')} aria-hidden />}
      </div>
      <div className="mt-2 text-[22px] font-semibold leading-none tracking-tight text-stone-900 tabular">{value}</div>
      {sub && <div className="mt-1.5 text-xs text-stone-500">{sub}</div>}
    </div>
  )
}

/** Horizontal stacked bar of miles by risk level. */
export function RiskBar({ summary, className, height = 'h-2' }) {
  const parts = [
    [0, summary.low_miles],
    [1, summary.moderate_miles],
    [2, summary.high_miles],
    [3, summary.severe_miles - summary.no_travel_miles],
    [4, summary.no_travel_miles],
    [null, summary.unknown_miles],
  ]
  const total = parts.reduce((s, [, v]) => s + v, 0) || 1
  return (
    <div className={cx('flex w-full overflow-hidden rounded-full bg-stone-100', height, className)} role="img"
      aria-label={parts.filter(([, v]) => v > 0).map(([l, v]) => `${riskMeta(l).label} ${v.toFixed(0)} miles`).join(', ')}>
      {parts.map(([level, v]) =>
        v > 0 ? (
          <div
            key={String(level)}
            className="h-full transition-[width] duration-300 first:rounded-l-full last:rounded-r-full [&:not(:last-child)]:border-r [&:not(:last-child)]:border-white/70"
            style={{ width: `${(v / total) * 100}%`, background: riskMeta(level).color }}
          />
        ) : null,
      )}
    </div>
  )
}

export function Spinner({ className }) {
  return <Loader2 className={cx('h-4 w-4 animate-spin text-stone-400', className)} />
}
