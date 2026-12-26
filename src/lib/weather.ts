export type LimaSky = 'despejado' | 'nublado' | 'garua'

export const LIMA_SKIES: Array<{ id: LimaSky; label: string; hint: string }> = [
  { id: 'despejado', label: 'Despejado', hint: 'Sol directo y sombras nítidas' },
  { id: 'nublado', label: 'Nublado', hint: 'Panza de burro · luz filtrada' },
  { id: 'garua', label: 'Garúa', hint: 'Llovizna costera · sin sol directo' },
]

export const OPEN_METEO_FORECAST_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-12.0369&longitude=-77.0467&hourly=cloud_cover,precipitation,temperature_2m&timezone=America%2FLima&forecast_days=7'

export const LIMA_WEATHER_PROXY_URL = '/api/lima-weather'

export const WEATHER_OUT_OF_RANGE = 'Pronóstico disponible hasta 7 días; elige el cielo manualmente'
export const WEATHER_FETCH_ERROR = 'No se pudo leer el clima de Lima; elige el cielo manualmente'

const FETCH_TIMEOUT_MS = 20000
const CACHE_KEY = 'gallardo-lima-forecast-v1'
const CACHE_TTL_MS = 30 * 60 * 1000

export interface LimaHourWeather {
  time: string
  dateIso: string
  hour: number
  cloudCover: number
  precipitation: number
  temperature: number
}

export interface LimaForecast {
  hours: LimaHourWeather[]
  startKey: string
  endKey: string
}

export type LiveWeatherStatus = 'ok' | 'out_of_range' | 'error'

export interface LiveWeatherResult {
  status: LiveWeatherStatus
  sky?: LimaSky
  sample?: LimaHourWeather
  message?: string
}

interface OpenMeteoHourly {
  time?: unknown
  cloud_cover?: unknown
  precipitation?: unknown
  temperature_2m?: unknown
}

interface OpenMeteoResponse {
  hourly?: OpenMeteoHourly
}

export function mapLimaSky(cloudCover: number, precipitation: number): LimaSky {
  if (precipitation >= 0.2) return 'garua'
  if (cloudCover >= 35) return 'nublado'
  return 'despejado'
}

export function hourKey(dateIso: string, minutes: number): string {
  const hour = Math.min(23, Math.max(0, Math.floor(minutes / 60)))
  return `${dateIso}T${String(hour).padStart(2, '0')}:00`
}

export function liveWeatherBadge(sample: LimaHourWeather): string {
  const temp = Math.round(sample.temperature)
  const clouds = Math.round(sample.cloudCover)
  return `Lima · ${temp}°C · ${clouds}% nubes · Open-Meteo`
}

function asNumberArray(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null
  const numbers = value.map((item) => Number(item))
  if (numbers.some((item) => !Number.isFinite(item))) return null
  return numbers
}

function asStringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  const strings = value.map((item) => String(item))
  if (strings.some((item) => !item)) return null
  return strings
}

export function parseLimaForecast(payload: unknown): LimaForecast | null {
  if (!payload || typeof payload !== 'object') return null
  const hourly = (payload as OpenMeteoResponse).hourly
  if (!hourly) return null
  const time = asStringArray(hourly.time)
  const cloud = asNumberArray(hourly.cloud_cover)
  const rain = asNumberArray(hourly.precipitation)
  const temp = asNumberArray(hourly.temperature_2m)
  if (!time || !cloud || !rain || !temp) return null
  if (time.length === 0 || time.length !== cloud.length || time.length !== rain.length || time.length !== temp.length) {
    return null
  }

  const hours: LimaHourWeather[] = []
  for (let i = 0; i < time.length; i++) {
    const stamp = time[i]
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):/.exec(stamp)
    if (!match) continue
    hours.push({
      time: stamp,
      dateIso: match[1],
      hour: Number(match[2]),
      cloudCover: cloud[i],
      precipitation: rain[i],
      temperature: temp[i],
    })
  }
  if (hours.length === 0) return null
  return {
    hours,
    startKey: hours[0].time.slice(0, 13) + ':00',
    endKey: hours[hours.length - 1].time.slice(0, 13) + ':00',
  }
}

export function lookupForecastHour(forecast: LimaForecast, dateIso: string, minutes: number): LimaHourWeather | null {
  const key = hourKey(dateIso, minutes)
  return forecast.hours.find((item) => item.time.startsWith(key.slice(0, 13))) ?? null
}

export function forecastCovers(forecast: LimaForecast, dateIso: string, minutes: number): boolean {
  const key = hourKey(dateIso, minutes)
  return key >= forecast.startKey && key <= forecast.endKey
}

function readCachedForecast(): LimaForecast | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { savedAt?: number; payload?: unknown }
    if (!parsed.savedAt || Date.now() - parsed.savedAt > CACHE_TTL_MS) return null
    return parseLimaForecast(parsed.payload)
  } catch {
    return null
  }
}

function writeCachedForecast(payload: unknown): void {
  try {
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), payload }))
  } catch {
    /* private mode can block storage */
  }
}

function isErrorPayload(payload: unknown): boolean {
  return Boolean(payload && typeof payload === 'object' && (payload as { error?: unknown }).error)
}

async function readForecastResponse(response: Response): Promise<unknown> {
  const payload: unknown = await response.json()
  if (!response.ok || isErrorPayload(payload)) throw new Error('forecast_http')
  return payload
}

async function fetchForecastPayload(): Promise<unknown> {
  try {
    const proxied = await fetch(LIMA_WEATHER_PROXY_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
    const type = proxied.headers.get('content-type') ?? ''
    if (proxied.ok && type.includes('application/json')) {
      return readForecastResponse(proxied)
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'forecast_http') throw error
    /* Static hosts without the proxy fall through to Open-Meteo. */
  }

  const response = await fetch(OPEN_METEO_FORECAST_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
  return readForecastResponse(response)
}

export async function fetchLimaForecast(): Promise<LimaForecast> {
  const cached = readCachedForecast()
  if (cached) return cached

  let timer = 0
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new Error('forecast_timeout')), FETCH_TIMEOUT_MS)
  })
  try {
    const payload = await Promise.race([fetchForecastPayload(), timeout])
    const forecast = parseLimaForecast(payload)
    if (!forecast) throw new Error('forecast_parse')
    writeCachedForecast(payload)
    return forecast
  } finally {
    window.clearTimeout(timer)
  }
}

export function resolveLiveWeather(
  forecast: LimaForecast | null,
  dateIso: string,
  minutes: number,
): LiveWeatherResult {
  if (!forecast) return { status: 'error', message: WEATHER_FETCH_ERROR }
  if (!forecastCovers(forecast, dateIso, minutes)) {
    return { status: 'out_of_range', message: WEATHER_OUT_OF_RANGE }
  }
  const sample = lookupForecastHour(forecast, dateIso, minutes)
  if (!sample) return { status: 'out_of_range', message: WEATHER_OUT_OF_RANGE }
  return {
    status: 'ok',
    sky: mapLimaSky(sample.cloudCover, sample.precipitation),
    sample,
  }
}
