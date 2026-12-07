import { AlertOctagon, CloudRain, Snowflake, TriangleAlert, Wind } from 'lucide-react'
import { fmtNum } from '../../lib/format'
import { useAnalysis } from '../../state/AnalysisContext'
import { Metric } from '../ui'

export function WeatherMetrics() {
  const { selectedRoute: route, hour } = useAnalysis()
  if (!route) return null
  const s = route.summaries[hour]
  const at = (idx) => (idx != null ? `near mile ${fmtNum(route.checkpoints[idx].mile)}` : 'no data')
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <Metric label="Max wind speed" value={`${fmtNum(s.max_wind)} mph`} sub={`Gusts ${fmtNum(s.max_gust)} mph · ${at(s.max_wind_cp)}`} icon={Wind} tone={s.max_wind >= 35 ? 'text-orange-500' : 'text-stone-400'} />
      <Metric label="Max rainfall" value={`${(s.max_rain ?? 0).toFixed(2)} in/hr`} sub={s.max_rain ? at(s.max_rain_cp) : 'Dry along the route'} icon={CloudRain} tone={s.max_rain >= 0.1 ? 'text-sky-600' : 'text-stone-400'} />
      <Metric label="Max snowfall" value={`${(s.max_snow ?? 0).toFixed(2)} in/hr`} sub={s.max_snow ? at(s.max_snow_cp) : 'No snow forecast'} icon={Snowflake} tone={s.max_snow >= 0.5 ? 'text-sky-600' : 'text-stone-400'} />
      <Metric label="Severe checkpoints" value={s.severe_checkpoints} sub={`of ${route.checkpoints.length} · ${fmtNum(s.severe_miles, 1)} severe mi`} icon={AlertOctagon} tone={s.severe_checkpoints ? 'text-red-600' : 'text-stone-400'} />
      <Metric label="High-risk miles" value={`${fmtNum(s.high_miles, 1)} mi`} sub={`${s.high_checkpoints} high-risk checkpoints`} icon={TriangleAlert} tone={s.high_miles ? 'text-orange-500' : 'text-stone-400'} />
    </div>
  )
}
