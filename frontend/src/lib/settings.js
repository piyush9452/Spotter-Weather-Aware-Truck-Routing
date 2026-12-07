import { useCallback, useEffect, useState } from 'react'

const KEY = 'spotter.settings.v1'

export const DEFAULT_SETTINGS = {
  defaultInterval: 25,
  defaultLoad: 36000,
  baseMap: 'light',
  heatMetric: 'risk',
  showEtaMarkers: true,
  showHeatmap: true,
}

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
const ESRI_ATTR = 'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors'

export const BASE_MAPS = {
  light: {
    label: 'Light',
    url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
    attribution: ESRI_ATTR,
    maxZoom: 16,
  },
  streets: {
    label: 'Streets',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },
  dark: {
    label: 'Dark',
    url: `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
    labels: `${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
    attribution: ESRI_ATTR,
    maxZoom: 16,
  },
}

function read() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

const listeners = new Set()

export function useSettings() {
  const [settings, setState] = useState(read)
  useEffect(() => {
    const fn = (s) => setState(s)
    listeners.add(fn)
    return () => listeners.delete(fn)
  }, [])
  const update = useCallback((patch) => {
    const next = { ...read(), ...patch }
    localStorage.setItem(KEY, JSON.stringify(next))
    listeners.forEach((l) => l(next))
  }, [])
  const reset = useCallback(() => {
    localStorage.removeItem(KEY)
    listeners.forEach((l) => l({ ...DEFAULT_SETTINGS }))
  }, [])
  return [settings, update, reset]
}

export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw == null ? initial : JSON.parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue]
}
