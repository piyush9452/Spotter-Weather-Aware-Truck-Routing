const R = 3958.7613
const rad = (d) => (d * Math.PI) / 180

export function haversine(a, b) {
  const dLat = rad(b[0] - a[0])
  const dLon = rad(b[1] - a[1])
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

const cache = new WeakMap()

/**
 * Split a route's polyline into pieces, one per checkpoint, where each piece covers
 * the stretch that checkpoint represents (half-way to each neighbour). This matches
 * how the backend attributes miles to checkpoints when summing risk miles.
 */
export function segmentsByCheckpoint(route) {
  if (cache.has(route)) return cache.get(route)
  const geom = route.geometry
  const cum = [0]
  for (let i = 1; i < geom.length; i++) cum.push(cum[i - 1] + haversine(geom[i - 1], geom[i]))
  const scale = cum[cum.length - 1] ? route.distance_miles / cum[cum.length - 1] : 1
  const miles = cum.map((c) => c * scale)

  const cps = route.checkpoints
  const bounds = cps.map((cp, i) => (i < cps.length - 1 ? (cp.mile + cps[i + 1].mile) / 2 : Infinity))

  const pointAt = (i, target) => {
    const t = miles[i] === miles[i - 1] ? 0 : (target - miles[i - 1]) / (miles[i] - miles[i - 1])
    return [geom[i - 1][0] + (geom[i][0] - geom[i - 1][0]) * t, geom[i - 1][1] + (geom[i][1] - geom[i - 1][1]) * t]
  }

  const pieces = []
  let k = 0
  let current = [geom[0]]
  for (let i = 1; i < geom.length; i++) {
    while (k < cps.length - 1 && miles[i] >= bounds[k]) {
      const cut = pointAt(i, bounds[k])
      current.push(cut)
      pieces.push({ cpIndex: k, latlngs: current })
      current = [cut]
      k++
    }
    current.push(geom[i])
  }
  pieces.push({ cpIndex: k, latlngs: current })
  cache.set(route, pieces)
  return pieces
}

export function boundsOf(routes) {
  let minLat = 90, minLon = 180, maxLat = -90, maxLon = -180
  for (const r of routes) {
    for (const [lat, lon] of r.geometry) {
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
      if (lon < minLon) minLon = lon
      if (lon > maxLon) maxLon = lon
    }
  }
  return [[minLat, minLon], [maxLat, maxLon]]
}
