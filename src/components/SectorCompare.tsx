import { LIMA_SKIES, type LimaSky } from '../lib/weather'
import {
  COMPARE_TIME_PRESETS,
  ROW_LEVELS,
  adultPriceText,
  compareVerdictLabel,
  filaForLevel,
  nocheMinutes,
  openSectors,
  priceDiffChip,
  sectorById,
  type CompareSide,
  type RowLevel,
} from '../lib/sectorCompare'
import type { SunStatus } from '../lib/sun'

export interface CompareSideView {
  sectorId: string
  fila: number
  rowLevel: RowLevel
  status: SunStatus
}

interface SectorCompareOverlayProps {
  sideA: CompareSideView
  sideB: CompareSideView
  minutes: number
  sky: LimaSky
  minutesLabel: (minutes: number) => string
  onSector: (side: CompareSide, sectorId: string) => void
  onRowLevel: (side: CompareSide, level: RowLevel) => void
  onPick: (side: CompareSide) => void
  onClock: (minutes: number) => void
  onSky: (sky: LimaSky) => void
  onClose: () => void
}

function SidePanel({
  side,
  view,
  otherId,
  sky,
  onSector,
  onRowLevel,
  onPick,
}: {
  side: CompareSide
  view: CompareSideView
  otherId: string
  sky: LimaSky
  onSector: (side: CompareSide, sectorId: string) => void
  onRowLevel: (side: CompareSide, level: RowLevel) => void
  onPick: (side: CompareSide) => void
}) {
  const sector = sectorById(view.sectorId)
  const otherSide: CompareSide = side === 'a' ? 'b' : 'a'
  const diff = priceDiffChip(view.sectorId, otherId, otherSide)
  const price = adultPriceText(view.sectorId)
  const unavailable = price === 'No disponible en abono'

  return (
    <section className={`compare-panel glass compare-panel-${side}`} aria-label={`Lado ${side.toUpperCase()}`}>
      <header className="compare-panel-head">
        <div>
          <div className="kicker">Lado {side.toUpperCase()}</div>
          <strong>{sector.name}</strong>
        </div>
        <span className={`badge ${view.status} ${sky}`}>{compareVerdictLabel(view.status, sky, view.sectorId)}</span>
      </header>

      <label className="compare-field">
        Sector
        <select
          value={view.sectorId}
          onChange={(event) => onSector(side, event.target.value)}
        >
          {openSectors().map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </label>

      <div className="compare-rows" role="group" aria-label={`Altura de fila Lado ${side.toUpperCase()}`}>
        {ROW_LEVELS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={view.rowLevel === item.id ? 'active' : ''}
            aria-pressed={view.rowLevel === item.id}
            onClick={() => onRowLevel(side, item.id)}
          >
            {item.label}
          </button>
        ))}
        <span className="compare-fila">Fila {view.fila} · est.</span>
      </div>

      <div className="compare-price-row">
        <div>
          <small>Abono 2027 · Adulto</small>
          <b className={unavailable ? 'compare-unavailable' : ''}>{price}</b>
        </div>
        {diff && <span className={`compare-diff ${diff.startsWith('Ahorras') ? 'save' : ''}`}>{diff}</span>}
      </div>

      <button type="button" className="primary compare-pick" onClick={() => onPick(side)}>
        Ver solo esta
      </button>
    </section>
  )
}

export function SectorCompareOverlay({
  sideA,
  sideB,
  minutes,
  sky,
  minutesLabel,
  onSector,
  onRowLevel,
  onPick,
  onClock,
  onSky,
  onClose,
}: SectorCompareOverlayProps) {
  const clockValue = Math.min(21 * 60, Math.max(7 * 60, minutes))

  return (
    <div className="compare-layer">
      <div className="compare-divider" aria-hidden="true" />

      <div className="compare-topbar glass">
        <div>
          <div className="kicker">Comparar sectores</div>
          <strong>Misma luz, dos tribunas</strong>
        </div>
        <button type="button" onClick={onClose}>Salir</button>
      </div>

      <SidePanel
        side="a"
        view={sideA}
        otherId={sideB.sectorId}
        sky={sky}
        onSector={onSector}
        onRowLevel={onRowLevel}
        onPick={onPick}
      />
      <SidePanel
        side="b"
        view={sideB}
        otherId={sideA.sectorId}
        sky={sky}
        onSector={onSector}
        onRowLevel={onRowLevel}
        onPick={onPick}
      />

      <div className="compare-clock glass">
        <div className="compare-clock-head">
          <span>Hora / Sol · {minutesLabel(minutes)}</span>
          <div className="compare-time-presets">
            {COMPARE_TIME_PRESETS.map((item) => {
              const value = item.minutes === 'noche' ? nocheMinutes() : item.minutes
              const active = item.minutes === 'noche' ? minutes >= 19 * 60 + 30 : Math.abs(minutes - value) <= 5
              return (
                <button
                  key={item.id}
                  type="button"
                  className={active ? 'active' : ''}
                  onClick={() => onClock(value)}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>
        <input
          type="range"
          min={7 * 60}
          max={21 * 60}
          step={5}
          value={clockValue}
          aria-label="Hora local para comparar sol y sombra"
          onChange={(event) => onClock(Number(event.target.value))}
        />
        <div className="compare-sky" role="radiogroup" aria-label="Cielo de Lima">
          {LIMA_SKIES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={sky === item.id}
              className={sky === item.id ? 'active' : ''}
              onClick={() => onSky(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="note">Filas estimadas. Arrastra en cada mitad para mirar un poco alrededor.</p>
      </div>
    </div>
  )
}

export function compareFila(sectorId: string, level: RowLevel): number {
  return filaForLevel(sectorById(sectorId).rows, level)
}
