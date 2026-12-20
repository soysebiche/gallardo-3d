export interface ShareState {
  preset: string
  date: string
  minutes: number
  poi?: string
  sector?: string
  fila?: number
  asiento?: number
  cam?: string
  mode?: string
  matchday?: boolean
}

export function readShareState(): Partial<ShareState> {
  const raw = window.location.hash.replace(/^#/, '')
  if (!raw) return {}
  const params = new URLSearchParams(raw)
  const minutes = Number(params.get('hora'))
  const fila = Number(params.get('fila'))
  const asiento = Number(params.get('asiento'))
  return {
    preset: params.get('luz') ?? undefined,
    date: params.get('fecha') ?? undefined,
    minutes: Number.isFinite(minutes) ? minutes : undefined,
    poi: params.get('poi') ?? undefined,
    sector: params.get('sector') ?? undefined,
    fila: Number.isFinite(fila) ? fila : undefined,
    asiento: Number.isFinite(asiento) ? asiento : undefined,
    cam: params.get('cam') ?? undefined,
    mode: params.get('modo') ?? undefined,
    matchday: params.get('partido') === '1',
  }
}

export function writeShareState(state: ShareState): string {
  const params = new URLSearchParams()
  params.set('luz', state.preset)
  params.set('fecha', state.date)
  params.set('hora', String(state.minutes))
  if (state.poi) params.set('poi', state.poi)
  if (state.sector) params.set('sector', state.sector)
  if (state.fila) params.set('fila', String(state.fila))
  if (state.asiento) params.set('asiento', String(state.asiento))
  if (state.cam) params.set('cam', state.cam)
  if (state.mode) params.set('modo', state.mode)
  if (state.matchday) params.set('partido', '1')
  const hash = params.toString()
  const url = `${window.location.origin}${window.location.pathname}#${hash}`
  window.history.replaceState(null, '', `#${hash}`)
  return url
}
