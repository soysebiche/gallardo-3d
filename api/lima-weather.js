const OPEN_METEO_FORECAST_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-12.0369&longitude=-77.0467&hourly=cloud_cover,precipitation,temperature_2m&timezone=America%2FLima&forecast_days=7'

export default async function handler(_req, res) {
  try {
    const upstream = await fetch(OPEN_METEO_FORECAST_URL, {
      headers: { Accept: 'application/json' },
    })
    const payload = await upstream.json()
    res.status(200).json(upstream.ok ? payload : { error: true, status: upstream.status })
  } catch {
    res.status(200).json({ error: true })
  }
}
