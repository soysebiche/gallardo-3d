import { POIS, SECTORS } from '../data/catalog'

export type LightId = 'dia' | 'tarde' | 'atardecer' | 'noche'
export type TribunaId = 'occidente' | 'oriente' | 'popular'

export interface ShareState {
  preset: LightId
  date: string
  minutes: number
  matchday: boolean
  poi?: string
  tribuna?: TribunaId
  sector?: string
  fila?: number
  asiento?: number
  firstPerson?: boolean
}

const LIGHTS: LightId[] = ['dia', 'tarde', 'atardecer', 'noche']
const TRIBUNAS: TribunaId[] = ['occidente', 'oriente', 'popular']

function isLight(value: string | null): value is LightId {
  return Boolean(value && LIGHTS.includes(value as LightId))
}

function isTribuna(value: string | null): value is TribunaId {
  return Boolean(value && TRIBUNAS.includes(value as TribunaId))
}

function parseDate(value: string | null): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return undefined
  return value
}

function parseHora(value: string | null): number | undefined {
  if (!value) return undefined
  const clock = /^(\d{1,2}):(\d{2})$/.exec(value)
  if (clock) {
    const hh = Number(clock[1])
    const mm = Number(clock[2])
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) return hh * 60 + mm
    return undefined
  }
  const minutes = Number(value)
  if (Number.isFinite(minutes) && minutes >= 0 && minutes < 24 * 60) return Math.round(minutes)
  return undefined
}

function minutesToHora(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0')
  const mm = String(minutes % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

function tribunaFromSector(sectorId: string): TribunaId | undefined {
  const sector = SECTORS.find((item) => item.id === sectorId)
  if (!sector) return undefined
  if (sector.tribuna === 'Occidente') return 'occidente'
  if (sector.tribuna === 'Oriente') return 'oriente'
  return 'popular'
}

function collectParams(): URLSearchParams {
  const query = new URLSearchParams(window.location.search)
  if ([...query.keys()].length > 0) return query
  const hash = window.location.hash.replace(/^#/, '')
  return new URLSearchParams(hash)
}

export function readShareState(): Partial<ShareState> {
  const params = collectParams()
  if ([...params.keys()].length === 0) return {}

  const presetRaw = params.get('luz')
  const tribunaRaw = (params.get('tribuna') ?? '').toLowerCase()
  const sectorRaw = params.get('sector') ?? undefined
  const sector = sectorRaw ? SECTORS.find((item) => item.id === sectorRaw && !item.closed) : undefined
  const filaRaw = Number(params.get('fila'))
  const asientoRaw = Number(params.get('asiento'))
  const poiRaw = params.get('poi') ?? undefined
  const poi = poiRaw && POIS.some((item) => item.id === poiRaw) ? poiRaw : undefined
  const partido = params.get('partido')

  const fila = sector && Number.isInteger(filaRaw) && filaRaw >= 1 && filaRaw <= sector.rows ? filaRaw : undefined
  const asiento = sector && Number.isInteger(asientoRaw) && asientoRaw >= 1 && asientoRaw <= sector.seats ? asientoRaw : undefined

  return {
    preset: isLight(presetRaw) ? presetRaw : undefined,
    date: parseDate(params.get('fecha')),
    minutes: parseHora(params.get('hora')),
    matchday: partido === '1' ? true : partido === '0' ? false : undefined,
    poi,
    tribuna: isTribuna(tribunaRaw) ? tribunaRaw : sector ? tribunaFromSector(sector.id) : undefined,
    sector: sector?.id,
    fila,
    asiento,
    firstPerson: params.get('fp') === '1',
  }
}

export function composeShareUrl(state: ShareState): string {
  const params = new URLSearchParams()
  params.set('luz', state.preset)
  params.set('partido', state.matchday ? '1' : '0')
  params.set('fecha', state.date)
  params.set('hora', minutesToHora(state.minutes))
  if (state.sector) {
    params.set('tribuna', state.tribuna ?? tribunaFromSector(state.sector) ?? 'occidente')
    params.set('sector', state.sector)
    if (state.fila) params.set('fila', String(state.fila))
    if (state.asiento) params.set('asiento', String(state.asiento))
  } else if (state.poi) {
    params.set('poi', state.poi)
  }
  if (state.firstPerson) params.set('fp', '1')
  const query = params.toString()
  return `${window.location.origin}${window.location.pathname}?${query}`
}

export function writeShareState(state: ShareState): string {
  const url = composeShareUrl(state)
  const query = url.slice(url.indexOf('?') + 1)
  window.history.replaceState(null, '', `?${query}`)
  return url
}

export async function copyShareUrl(url: string): Promise<'copied' | 'shared' | 'failed'> {
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    /* clipboard can fail on insecure contexts or denied permission */
  }
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: 'Estadio Alberto Gallardo 3D', url })
      return 'shared'
    } catch {
      /* user cancelled or share unsupported for this payload */
    }
  }
  try {
    const area = document.createElement('textarea')
    area.value = url
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok ? 'copied' : 'failed'
  } catch {
    return 'failed'
  }
}
