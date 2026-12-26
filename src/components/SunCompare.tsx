import { compareMarkerRatio, compareWeatherLabel, COMPARE_DAY_END, COMPARE_DAY_START, COMPARE_DAY_STEP, weatherSkyNote } from '../lib/sun'
import type { SunStatus } from '../lib/sun'
import type { LimaSky } from '../lib/weather'

export interface CompareRowSample {
  fila: number
  status: SunStatus
  timeline: Array<{ minutes: number; status: SunStatus }>
}

interface SunComparePanelProps {
  enabled: boolean
  rows: CompareRowSample[]
  selectedFila: number
  minutes: number
  weather: LimaSky
  minutesLabel: (minutes: number) => string
  onToggle: () => void
  onSelectRow: (fila: number) => void
  onClock: (minutes: number) => void
}

export function SunComparePanel({
  enabled,
  rows,
  selectedFila,
  minutes,
  weather,
  minutesLabel,
  onToggle,
  onSelectRow,
  onClock,
}: SunComparePanelProps) {
  const clockValue = Math.min(COMPARE_DAY_END, Math.max(COMPARE_DAY_START, minutes))
  const marker = `${(compareMarkerRatio(minutes) * 100).toFixed(2)}%`

  return (
    <section className="sun-compare">
      <div className="sun-compare-head">
        <div>
          <div className="kicker">Comparar filas</div>
          <p className="note">Misma tribuna y sector, de adelante hacia atrás.</p>
        </div>
        <button
          type="button"
          className={enabled ? 'chip on' : 'chip'}
          aria-pressed={enabled}
          onClick={onToggle}
        >
          {enabled ? 'Ocultar comparación' : 'Comparar filas'}
        </button>
      </div>

      {enabled && (
        <div className="sun-compare-body">
          <label className="sun-compare-clock">
            Mover reloj · {minutesLabel(minutes)}
            <input
              type="range"
              min={COMPARE_DAY_START}
              max={COMPARE_DAY_END}
              step={COMPARE_DAY_STEP}
              value={clockValue}
              onChange={(event) => onClock(Number(event.target.value))}
            />
            <span className="sun-compare-clock-labels">
              <span>07:00</span>
              <span>12:45</span>
              <span>18:30</span>
            </span>
          </label>

          <div className="sun-compare-legend" aria-hidden="true">
            <span><i className="sombra" />Sombra</span>
            <span><i className="parcial" />Parcial</span>
            <span><i className="directo" />Directo</span>
            <span><i className="noche" />Noche</span>
          </div>

          <div className="sun-compare-rows">
            {rows.map((row) => {
              const selected = row.fila === selectedFila
              return (
                <button
                  key={row.fila}
                  type="button"
                  className={`sun-compare-row ${selected ? 'selected' : ''}`}
                  onClick={() => onSelectRow(row.fila)}
                  aria-pressed={selected}
                >
                  <div className="sun-compare-row-top">
                    <strong>Fila {row.fila}{selected ? ' · tu fila' : ''}</strong>
                    <span className={`badge ${row.status} ${weather}`}>{compareWeatherLabel(row.status, weather)}</span>
                  </div>
                  <div className="sun-compare-track">
                    <div className={`timeline compact ${weather}`}>
                      {row.timeline.map((slot) => (
                        <i
                          key={slot.minutes}
                          className={slot.status}
                          title={`${minutesLabel(slot.minutes)} · ${compareWeatherLabel(slot.status, weather)}`}
                        />
                      ))}
                    </div>
                    <span className="sun-compare-marker" style={{ left: marker }} />
                  </div>
                </button>
              )
            })}
          </div>

          <p className="note">Estimación a la altura de los ojos. {weatherSkyNote(weather)}</p>
        </div>
      )}
    </section>
  )
}
