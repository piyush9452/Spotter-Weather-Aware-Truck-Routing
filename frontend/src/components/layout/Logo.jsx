export function LogoMark({ className = 'h-8 w-8' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#087E83" />
      <path d="M9 21c2.5-6 5-9 7.5-9S20 17 23 11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="9" cy="21" r="2.4" fill="#fff" />
      <circle cx="23" cy="11" r="2.4" fill="#fff" />
    </svg>
  )
}
