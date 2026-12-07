const BASE = import.meta.env.VITE_API_BASE || '/api'

export class ApiError extends Error {
  constructor(message, { status, fields, code } = {}) {
    super(message)
    this.status = status
    this.fields = fields || {}
    this.code = code
  }
}

function flattenErrors(data) {
  // DRF validation errors: { field: [msg] } or { origin: { lat: [msg] } }
  const fields = {}
  const walk = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const key = prefix ? `${prefix}.${k}` : k
      if (Array.isArray(v)) fields[key] = v.map(String).join(' ')
      else if (v && typeof v === 'object') walk(v, key)
      else fields[key] = String(v)
    }
  }
  if (data && typeof data === 'object' && !data.detail) walk(data, '')
  return fields
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let res
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError('Cannot reach the Spotter API. Is the backend running?', { status: 0 })
  }
  if (res.status === 204) return null
  let data = null
  try {
    data = await res.json()
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) {
    const fields = flattenErrors(data)
    const first = Object.values(fields)[0]
    const message =
      data?.detail || (fields.non_field_errors ?? first) || `Request failed (HTTP ${res.status})`
    throw new ApiError(message, { status: res.status, fields, code: data?.code })
  }
  return data
}

export const api = {
  status: () => request('/status'),
  thresholds: () => request('/meta/thresholds'),
  geocode: (q, signal) => request(`/geocode?q=${encodeURIComponent(q)}`, { signal }),
  overview: () => request('/overview'),
  analyze: (payload, signal) => request('/analyses', { method: 'POST', body: payload, signal }),
  analyses: ({ q = '', limit = 50 } = {}, signal) =>
    request(`/analyses?limit=${limit}&q=${encodeURIComponent(q)}`, { signal }),
  analysis: (id) => request(`/analyses/${id}`),
  deleteAnalysis: (id) => request(`/analyses/${id}`, { method: 'DELETE' }),
  savedRoutes: () => request('/saved-routes'),
  saveRoute: (payload) => request('/saved-routes', { method: 'POST', body: payload }),
  updateSavedRoute: (id, payload) => request(`/saved-routes/${id}`, { method: 'PATCH', body: payload }),
  deleteSavedRoute: (id) => request(`/saved-routes/${id}`, { method: 'DELETE' }),
}
