import { SECTORS, type SectorDef } from '../data/catalog'
import { abonoForSector, formatSoles } from '../data/joinnusPricing2027'
import type { SunStatus } from './sun'
import type { LimaSky } from './weather'

export type CompareSide = 'a' | 'b'
export type RowLevel = 'baja' | 'media' | 'alta'

export const COMPARE_DEFAULT_A = 'occidente-c'
export const COMPARE_DEFAULT_B = 'oriente-1955'
export const COMPARE_UNAVAILABLE = 'No disponible en abono'

export const ROW_LEVELS: Array<{ id: RowLevel; label: string }> = [
  { id: 'baja', label: 'Baja' },
  { id: 'media', label: 'Media' },
  { id: 'alta', label: 'Alta' },
]

export const COMPARE_TIME_PRESETS: Array<{ id: string; label: string; minutes: number | 'noche' }> = [
  { id: '13:00', label: '13:00', minutes: 13 * 60 },
  { id: '15:30', label: '15:30', minutes: 15 * 60 + 30 },
  { id: '17:30', label: '17:30', minutes: 17 * 60 + 30 },
  { id: 'noche', label: 'Noche', minutes: 'noche' },
]

const COVERED_SECTORS = new Set([
  'experienscia-platino',
  'palco-platino',
  'occidente-vip',
  'occidente-a',
  'occidente-b',
  'occidente-c',
  'occidente-d',
])

export function openSectors(): SectorDef[] {
  return SECTORS.filter((item) => !item.closed)
}

export function sectorById(sectorId: string): SectorDef {
  return SECTORS.find((item) => item.id === sectorId) ?? SECTORS[2]
}

export function filaForLevel(rows: number, level: RowLevel): number {
  const total = Math.max(1, Math.floor(rows))
  if (level === 'baja') return 1
  if (level === 'alta') return total
  return Math.max(1, Math.round((total + 1) / 2))
}

export function rowLevelFromFila(fila: number, rows: number): RowLevel {
  const total = Math.max(1, Math.floor(rows))
  const current = Math.min(total, Math.max(1, Math.floor(fila)))
  const baja = filaForLevel(total, 'baja')
  const media = filaForLevel(total, 'media')
  const alta = filaForLevel(total, 'alta')
  const distances: Array<{ id: RowLevel; dist: number }> = [
    { id: 'baja', dist: Math.abs(current - baja) },
    { id: 'media', dist: Math.abs(current - media) },
    { id: 'alta', dist: Math.abs(current - alta) },
  ]
  distances.sort((a, b) => a.dist - b.dist)
  return distances[0].id
}

export function middleAsiento(sector: SectorDef): number {
  return Math.max(1, Math.round(sector.seats / 2))
}

export function defaultCompareSectors(currentSectorId?: string | null): { sectorA: string; sectorB: string } {
  const current = currentSectorId && SECTORS.some((item) => item.id === currentSectorId && !item.closed)
    ? currentSectorId
    : COMPARE_DEFAULT_A
  const sectorB = current === COMPARE_DEFAULT_B ? COMPARE_DEFAULT_A : COMPARE_DEFAULT_B
  return { sectorA: current, sectorB }
}

export function adultPrice(sectorId: string): number | null {
  const pricing = abonoForSector(sectorId)
  if (!pricing.available || !pricing.prices) return null
  return pricing.prices.adulto
}

export function adultPriceText(sectorId: string): string {
  const price = adultPrice(sectorId)
  return price == null ? COMPARE_UNAVAILABLE : formatSoles(price)
}

export function priceDiffChip(selfId: string, otherId: string, otherSide: CompareSide): string | null {
  const self = adultPrice(selfId)
  const other = adultPrice(otherId)
  if (self == null || other == null) return null
  const delta = Math.round((self - other) * 10) / 10
  if (Math.abs(delta) < 0.05) return 'Mismo precio'
  const otherLabel = otherSide === 'a' ? 'Lado A' : 'Lado B'
  if (delta < 0) return `Ahorras ${formatSoles(-delta)}`
  return `+${formatSoles(delta)} vs ${otherLabel}`
}

export function compareVerdictLabel(
  status: SunStatus,
  sky: LimaSky,
  sectorId: string,
): string {
  if (status === 'noche') return 'De noche'
  const covered = COVERED_SECTORS.has(sectorId)
  if (status === 'sombra') return covered ? 'Bajo techo' : 'A la sombra'
  if (sky === 'garua') return covered && status === 'parcial' ? 'Bajo techo parcial' : 'Sin sol directo'
  if (sky === 'nublado' && status === 'directo') return 'Sol filtrado'
  if (sky === 'nublado' && status === 'parcial') return 'Luz difusa'
  if (status === 'parcial') return covered ? 'Sol parcial' : 'Sol parcial'
  return 'Sol directo'
}

export function nocheMinutes(): number {
  return 20 * 60 + 10
}
