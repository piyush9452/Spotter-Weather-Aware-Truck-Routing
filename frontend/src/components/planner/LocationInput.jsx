import { Building2, Loader2, MapPin, Navigation, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { api } from '../../lib/api'
import { cx } from '../ui'

export function LocationInput({ label, value, onChange, error, icon: Icon = MapPin, iconClass, placeholder, inputRef: externalRef }) {
  const [text, setText] = useState(value?.name ?? '')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const [fetchError, setFetchError] = useState(null)
  const id = useId()
  const wrapRef = useRef(null)
  const innerRef = useRef(null)
  const inputRef = externalRef || innerRef

  // Keep text in sync with external changes (swap, prefill, reset) — but not when
  // the value was cleared because the user started typing.
  const typedClear = useRef(false)
  useEffect(() => {
    if (!value && typedClear.current) {
      typedClear.current = false
      return
    }
    setText(value?.name ?? '')
  }, [value])

  useEffect(() => {
    const term = text.trim()
    if (!open || term.length < 2 || (value && value.name === text)) {
      setResults([])
      setLoading(false)
      return
    }
    const ctrl = new AbortController()
    setLoading(true)
    const t = setTimeout(async () => {
      try {
        const data = await api.geocode(term, ctrl.signal)
        setResults(data.results)
        setActive(0)
        setFetchError(null)
      } catch (err) {
        if (err.name !== 'AbortError') setFetchError(err.message)
      } finally {
        if (!ctrl.signal.aborted) setLoading(false)
      }
    }, 220)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [text, open, value])

  useEffect(() => {
    const onDown = (e) => !wrapRef.current?.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const choose = (r) => {
    const name = r.context && r.kind !== 'coordinate' ? `${r.name}, ${r.context}` : r.name
    onChange({ name, lat: r.lat, lon: r.lon })
    setText(name)
    setOpen(false)
  }

  const onKeyDown = (e) => {
    if (!open || !results.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(results[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showList = open && text.trim().length >= 2 && !(value && value.name === text)

  return (
    <div ref={wrapRef} className="relative">
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <Icon className={cx('pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2', iconClass || 'text-stone-400')} aria-hidden />
        <input
          id={id}
          ref={inputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
            if (value) {
              typedClear.current = true
              onChange(null)
            }
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          aria-activedescendant={showList && results[active] ? `${id}-opt-${active}` : undefined}
          className={cx('field pl-9 pr-9', error && 'field-error')}
        />
        {loading ? (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-stone-400" />
        ) : (
          text && (
            <button
              type="button"
              onClick={() => {
                setText('')
                onChange(null)
                inputRef.current?.focus()
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-600"
              aria-label={`Clear ${label}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )
        )}
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute left-0 right-0 top-full z-[1060] mt-1.5 max-h-72 animate-slide-up overflow-y-auto rounded-xl border border-stone-200 bg-white p-1 shadow-pop scrollbar-thin"
        >
          {fetchError && <li className="px-3 py-2.5 text-[13px] text-red-600">{fetchError}</li>}
          {!fetchError && !loading && results.length === 0 && (
            <li className="px-3 py-2.5 text-[13px] text-stone-500">No matching places. Try a city name or “lat, lon”.</li>
          )}
          {results.map((r, i) => (
            <li
              key={`${r.lat},${r.lon},${i}`}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(r)}
              onMouseEnter={() => setActive(i)}
              className={cx('flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2', i === active && 'bg-stone-100')}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-stone-100 text-stone-500">
                {r.kind === 'coordinate' ? <Navigation className="h-3.5 w-3.5" /> : r.kind === 'city' || r.kind === 'town' ? <Building2 className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-medium text-stone-900">{r.name}</span>
                {r.context && <span className="block truncate text-xs text-stone-500">{r.context}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
