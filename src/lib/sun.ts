import SunCalc from 'suncalc'
import * as THREE from 'three'

export const LIMA = {
  lat: -12.0379509,
  lon: -77.0451839,
  timeZone: 'America/Lima',
} as const

export type SunStatus = 'sombra' | 'parcial' | 'directo' | 'noche'

export interface SunSample {
  date: Date
  altitude: number
  azimuthCompass: number
  direction: THREE.Vector3
  aboveHorizon: boolean
}

/** Interpreta fecha y minutos como hora civil de Lima (UTC−5, sin DST). */
export function limaDate(isoDate: string, minutes: number): Date {
  const [y, m, d] = isoDate.split('-').map(Number)
  const hh = Math.floor(minutes / 60)
  const mm = minutes % 60
  return new Date(Date.UTC(y, m - 1, d, hh + 5, mm, 0))
}

export function formatLimaTime(date: Date): string {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: LIMA.timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function limaMinutesNow(date = new Date()): { isoDate: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMA.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  const hour = Number(get('hour')) % 24
  return {
    isoDate: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: hour * 60 + Number(get('minute')),
  }
}

/** Próximo sábado, o el sábado de este fin de semana si hoy es sábado. */
export function defaultMatchDate(now = new Date()): string {
  const { isoDate } = limaMinutesNow(now)
  const [y, m, d] = isoDate.split('-').map(Number)
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 17, 0, 0))
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: LIMA.timeZone, weekday: 'short' }).format(utcNoon)
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  const day = map[weekday] ?? 0
  const add = day === 6 ? 0 : (6 - day + 7) % 7
  const target = new Date(Date.UTC(y, m - 1, d + add, 17, 0, 0))
  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: LIMA.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target)
  return iso
}

export function sampleSun(date: Date): SunSample {
  const pos = SunCalc.getPosition(date, LIMA.lat, LIMA.lon)
  // SunCalc: azimuth 0 = sur, positivo hacia el oeste. Rumbo = azimut + π.
  const bearing = pos.azimuth + Math.PI
  const alt = pos.altitude
  const direction = new THREE.Vector3(
    Math.sin(bearing) * Math.cos(alt),
    Math.sin(alt),
    -Math.cos(bearing) * Math.cos(alt),
  ).normalize()
  return {
    date,
    altitude: alt,
    azimuthCompass: ((bearing * 180) / Math.PI + 360) % 360,
    direction,
    aboveHorizon: alt > 0.01,
  }
}

export function sunsetLabel(isoDate: string): string {
  const noon = limaDate(isoDate, 12 * 60)
  const times = SunCalc.getTimes(noon, LIMA.lat, LIMA.lon)
  return formatLimaTime(times.sunset)
}

export function statusLabel(status: SunStatus): string {
  if (status === 'sombra') return 'A la sombra'
  if (status === 'parcial') return 'Sol parcial'
  if (status === 'directo') return 'Sol directo'
  return 'De noche'
}

export const COMPARE_DAY_START = 7 * 60
export const COMPARE_DAY_END = 18 * 60 + 30
export const COMPARE_DAY_STEP = 15

export function compareStatusLabel(status: SunStatus): string {
  if (status === 'sombra') return 'A la sombra'
  if (status === 'parcial') return 'Sol parcial'
  if (status === 'directo') return 'Sol directo'
  return 'Noche'
}

export function compareMarkerRatio(minutes: number): number {
  const clamped = Math.min(COMPARE_DAY_END, Math.max(COMPARE_DAY_START, minutes))
  return (clamped - COMPARE_DAY_START) / (COMPARE_DAY_END - COMPARE_DAY_START)
}

/** Hasta 5 filas de frente a fondo, incluyendo siempre la fila elegida. */
export function representativeRows(rowCount: number, selected: number): number[] {
  const total = Math.max(1, Math.floor(rowCount))
  const current = Math.min(total, Math.max(1, Math.floor(selected)))
  if (total <= 5) return Array.from({ length: total }, (_, index) => index + 1)

  const keep = new Set<number>([1, total, current])
  const targets = [0.25, 0.5, 0.75].map((part) => 1 + (total - 1) * part)
  const ranked = Array.from({ length: total }, (_, index) => index + 1)
    .filter((row) => !keep.has(row))
    .sort((a, b) => {
      const da = Math.min(...targets.map((target) => Math.abs(a - target)))
      const db = Math.min(...targets.map((target) => Math.abs(b - target)))
      return da - db || a - b
    })
  for (const row of ranked) {
    if (keep.size >= 5) break
    keep.add(row)
  }
  return [...keep].sort((a, b) => a - b)
}
