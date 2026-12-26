import type { OccupancyLevel } from '../three/crowd'
import type { SightlineReport } from '../three/sightline'

const LEVELS: Array<{ id: OccupancyLevel; label: string }> = [
  { id: 'vacio', label: 'Vacío' },
  { id: 'medio', label: 'Medio' },
  { id: 'lleno', label: 'Lleno' },
]

interface OccupancyControlsProps {
  occupancy: OccupancyLevel
  standing: boolean
  source: 'seated' | 'hud'
  onOccupancy: (level: OccupancyLevel, source: 'seated' | 'hud') => void
  onStanding: (standing: boolean) => void
}

export function OccupancyControls({
  occupancy,
  standing,
  source,
  onOccupancy,
  onStanding,
}: OccupancyControlsProps) {
  const crowdOn = occupancy !== 'vacio'
  return (
    <div className={`occupancy-bar glass ${source === 'hud' ? 'occupancy-hud' : 'occupancy-seated'}`} role="group" aria-label="Aforo y postura de la hinchada">
      <span className="occupancy-kicker">Aforo</span>
      {LEVELS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={occupancy === item.id ? 'on' : ''}
          aria-pressed={occupancy === item.id}
          onClick={() => onOccupancy(item.id, source)}
        >
          {item.label}
        </button>
      ))}
      {crowdOn && (
        <>
          <span className="occupancy-kicker">Filas de adelante</span>
          <button
            type="button"
            className={!standing ? 'on' : ''}
            aria-pressed={!standing}
            onClick={() => onStanding(false)}
          >
            Sentados
          </button>
          <button
            type="button"
            className={standing ? 'on' : ''}
            aria-pressed={standing}
            onClick={() => onStanding(true)}
          >
            De pie
          </button>
        </>
      )}
    </div>
  )
}

export function SightlineBadge({ report }: { report: SightlineReport }) {
  return (
    <div className={`sightline-badge glass ${report.tone}`} role="status">
      <strong>{report.label}</strong>
      <span>{report.detail}</span>
    </div>
  )
}
