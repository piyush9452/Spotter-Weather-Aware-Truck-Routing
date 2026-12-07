import { Bookmark, CloudSun, History, LayoutDashboard, Route, Settings } from 'lucide-react'

export const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, section: 'Workspace' },
  { to: '/planner', label: 'Route Planner', icon: Route, section: 'Workspace' },
  { to: '/weather', label: 'Weather Intelligence', icon: CloudSun, section: 'Workspace' },
  { to: '/saved', label: 'Saved Routes', icon: Bookmark, section: 'Library' },
  { to: '/history', label: 'Trip History', icon: History, section: 'Library' },
  { to: '/settings', label: 'Settings', icon: Settings, section: 'System' },
]

export function pageFor(pathname) {
  if (pathname === '/') return NAV[0]
  return NAV.find((n) => n.to !== '/' && pathname.startsWith(n.to)) ?? NAV[0]
}
