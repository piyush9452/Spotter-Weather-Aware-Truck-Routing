import { useCallback, useState } from 'react'
import { api } from '../../lib/api'
import { shortPlace } from '../../lib/format'
import { useAnalysis } from '../../state/AnalysisContext'
import { useToast } from '../../state/ToastContext'

export function useSaveRoute() {
  const { analysis } = useAnalysis()
  const { toast } = useToast()
  const [saving, setSaving] = useState(null)

  const save = useCallback(
    async (routeId) => {
      if (!analysis) return
      setSaving(routeId)
      const name = `${shortPlace(analysis.request.origin.name)} → ${shortPlace(analysis.request.destination.name)} · Route ${routeId}`
      try {
        await api.saveRoute({ analysis: analysis.id, route_id: routeId, name })
        toast({ tone: 'success', title: 'Route saved', description: name, notify: true, href: '/saved' })
      } catch (err) {
        toast({ tone: 'error', title: 'Could not save route', description: err.message })
      } finally {
        setSaving(null)
      }
    },
    [analysis, toast],
  )
  return { save, saving }
}
