import { TRIBUTE_HEADER, TRIBUTE_MILESTONES, TRIBUTE_STATS } from '../data/tribute'

interface TributeCardProps {
  year: number
  lightsOn: boolean
  onSelectYear: (year: number) => void
  onToggleLights: () => void
  onClose: () => void
}

export function TributeCard({
  year,
  lightsOn,
  onSelectYear,
  onToggleLights,
  onClose,
}: TributeCardProps) {
  const milestone = TRIBUTE_MILESTONES.find((item) => item.year === year) ?? TRIBUTE_MILESTONES[0]

  return (
    <section className="tribute-card glass" aria-label="Homenaje · El Jet #11">
      <header className="tribute-card-head">
        <div>
          <div className="kicker">Homenaje · El Jet #11</div>
          <strong>{TRIBUTE_HEADER.title}</strong>
          <p>{TRIBUTE_HEADER.years}</p>
        </div>
        <button type="button" className="tribute-close" onClick={onClose} aria-label="Cerrar homenaje">×</button>
      </header>

      <div className="tribute-stats">
        {TRIBUTE_STATS.map((stat) => (
          <span key={stat}>{stat}</span>
        ))}
      </div>

      <div className="tribute-years" role="tablist" aria-label="Hitos de Alberto Gallardo">
        {TRIBUTE_MILESTONES.map((item) => (
          <button
            key={item.year}
            type="button"
            role="tab"
            aria-selected={item.year === milestone.year}
            className={item.year === milestone.year ? 'active' : ''}
            onClick={() => onSelectYear(item.year)}
          >
            {item.year}
          </button>
        ))}
      </div>

      <div className="tribute-milestone">
        <b>{milestone.year} — {milestone.title}</b>
        <p>{milestone.detail}</p>
      </div>

      <p className="tribute-note">{TRIBUTE_HEADER.note}</p>

      <div className="tribute-actions">
        <button type="button" className={lightsOn ? 'on' : 'primary'} onClick={onToggleLights}>
          {lightsOn ? 'Apagar luz de homenaje' : 'Encender luz de homenaje'}
        </button>
        <button type="button" onClick={onClose}>✕ Salir</button>
      </div>
    </section>
  )
}
