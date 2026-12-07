import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Sun } from 'lucide-react'

// WMO weather interpretation codes (as returned by Open-Meteo).
export function weatherCode(code) {
  if (code == null) return { label: 'Unknown', Icon: Cloud }
  if (code === 0) return { label: 'Clear', Icon: Sun }
  if (code <= 2) return { label: 'Partly cloudy', Icon: CloudSun }
  if (code === 3) return { label: 'Overcast', Icon: Cloud }
  if (code <= 48) return { label: 'Fog', Icon: CloudFog }
  if (code <= 57) return { label: 'Drizzle', Icon: CloudDrizzle }
  if (code <= 67) return { label: code >= 66 ? 'Freezing rain' : 'Rain', Icon: CloudRain }
  if (code <= 77) return { label: 'Snow', Icon: CloudSnow }
  if (code <= 82) return { label: 'Rain showers', Icon: CloudRain }
  if (code <= 86) return { label: 'Snow showers', Icon: CloudSnow }
  return { label: 'Thunderstorm', Icon: CloudLightning }
}
