import { CloudRain, Snowflake, Thermometer, Wind } from 'lucide-react'
import { arrivalAt, fmtFull, fmtNum } from '../../lib/format'
import { riskMeta } from '../../lib/risk'
import { weatherCode } from '../../lib/weatherCodes'
import { RiskBadge } from '../ui'

function Row({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="h-3.5 w-3.5 text-stone-400" />
      <span className="text-stone-500">{label}</span>
      <span className="ml-auto font-medium text-stone-900 tabular">{value}</span>
    </div>
  )
}

export function CheckpointTooltip({ analysis, route, cp, hour }) {
  const f = cp.forecast
  const level = f.risk[hour]
  const wx = weatherCode(f.code[hour])
  const loadAdjusted = level != null && f.weather_risk[hour] !== level
  return (
    <div className="w-[236px] p-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[13px] font-semibold text-stone-900">
            {route.name} · Mile {fmtNum(cp.mile)}
          </div>
          {cp.road && <div className="text-[11px] text-stone-500">{cp.road}</div>}
        </div>
        <RiskBadge level={level} size="sm" />
      </div>
      <div className="mt-2 rounded-md bg-stone-50 px-2 py-1.5 text-[11.5px] text-stone-600">
        ETA <span className="font-medium text-stone-900">{fmtFull(arrivalAt(analysis, cp, hour))}</span>
      </div>
      {level == null ? (
        <p className="mt-2 text-stone-500">Forecast not available for this arrival time.</p>
      ) : (
        <div className="mt-2 space-y-1.5">
          <Row icon={Wind} label="Wind" value={`${fmtNum(f.wind[hour])} mph${f.gust[hour] != null ? ` · gust ${fmtNum(f.gust[hour])}` : ''}`} />
          <Row icon={CloudRain} label="Rain" value={`${f.rain[hour].toFixed(2)} in/hr`} />
          <Row icon={Snowflake} label="Snow" value={`${f.snow[hour].toFixed(2)} in/hr`} />
          <Row icon={Thermometer} label={wx.label} value={f.temp[hour] != null ? `${f.temp[hour]}°F` : '—'} />
        </div>
      )}
      {loadAdjusted && (
        <div className="mt-2 border-t border-stone-100 pt-2 text-[11.5px] text-stone-600">
          Weather alone: <span style={{ color: riskMeta(f.weather_risk[hour]).color }} className="font-medium">{riskMeta(f.weather_risk[hour]).label}</span>
          {' '}· raised by load
        </div>
      )}
      <div className="mt-2 text-[10.5px] text-stone-400">Click for checkpoint timeline</div>
    </div>
  )
}
