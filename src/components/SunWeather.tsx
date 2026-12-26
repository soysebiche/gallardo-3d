import { LIMA_SKIES, type LimaSky } from '../lib/weather'

interface SunWeatherPanelProps {
  sky: LimaSky
  liveOn: boolean
  liveBusy: boolean
  liveBadge: string
  message: string
  onSelect: (sky: LimaSky) => void
  onLive: () => void
}

export function SunWeatherPanel({
  sky,
  liveOn,
  liveBusy,
  liveBadge,
  message,
  onSelect,
  onLive,
}: SunWeatherPanelProps) {
  return (
    <section className="sun-weather">
      <div className="sun-weather-head">
        <div>
          <div className="kicker">Cielo de Lima</div>
          <p className="note">El cálculo del techo no cambia; el cielo sí cambia el confort.</p>
        </div>
        <button
          type="button"
          className={liveOn ? 'chip on' : 'chip'}
          aria-pressed={liveOn}
          disabled={liveBusy}
          onClick={onLive}
        >
          {liveBusy ? 'Leyendo clima…' : 'Usar clima real de Lima'}
        </button>
      </div>
      <div className="sun-weather-modes" role="radiogroup" aria-label="Cielo de Lima">
        {LIMA_SKIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={sky === item.id}
            className={sky === item.id ? 'active' : ''}
            onClick={() => onSelect(item.id)}
          >
            <strong>{item.label}</strong>
            <span>{item.hint}</span>
          </button>
        ))}
      </div>
      {liveBadge && <p className="sun-weather-badge">{liveBadge}</p>}
      {message && <p className="sun-weather-msg">{message}</p>}
    </section>
  )
}
