import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const OPEN_METEO_FORECAST_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-12.0369&longitude=-77.0467&hourly=cloud_cover,precipitation,temperature_2m&timezone=America%2FLima&forecast_days=7'

interface WeatherProxyResponse {
  statusCode: number
  setHeader: (key: string, value: string) => void
  end: (body: string) => void
}

interface WeatherUpstream {
  ok: boolean
  status: number
  json: () => Promise<unknown>
}

function limaWeatherProxy(): Plugin {
  const attach = (server: { middlewares: { use: (route: string, handler: (req: unknown, res: WeatherProxyResponse) => void) => void } }) => {
    server.middlewares.use('/api/lima-weather', (_req, res) => {
      const request = (globalThis as unknown as {
        fetch: (url: string, init?: { headers?: Record<string, string> }) => Promise<WeatherUpstream>
      }).fetch
      void request(OPEN_METEO_FORECAST_URL, { headers: { Accept: 'application/json' } })
        .then(async (upstream) => {
          const payload: unknown = await upstream.json()
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(upstream.ok ? payload : { error: true, status: upstream.status }))
        })
        .catch(() => {
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: true }))
        })
    })
  }

  return {
    name: 'lima-weather-proxy',
    configureServer: attach,
    configurePreviewServer: attach,
  }
}

export default defineConfig({
  plugins: [react(), limaWeatherProxy()],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
})
