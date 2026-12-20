import { MATCH_GOALS, MATCH_HEADER, type MatchGoal } from '../data/matchGoals'

interface GolesDockProps {
  goal: MatchGoal
  playing: boolean
  speed: 0.5 | 1
  homeScore: number
  awayScore: number
  flash: boolean
  onSelect: (index: number) => void
  onTogglePlay: () => void
  onReplay: () => void
  onToggleSpeed: () => void
  onSeatCamera: () => void
  onBroadcastCamera: () => void
  onClose: () => void
}

export function GolesDock({
  goal,
  playing,
  speed,
  homeScore,
  awayScore,
  flash,
  onSelect,
  onTogglePlay,
  onReplay,
  onToggleSpeed,
  onSeatCamera,
  onBroadcastCamera,
  onClose,
}: GolesDockProps) {
  return (
    <section className={`goles-dock glass ${flash ? 'flash' : ''}`} aria-label="Goles 3D">
      <header className="goles-dock-head">
        <div>
          <div className="kicker">Goles 3D</div>
          <strong>{MATCH_HEADER.dateLine}</strong>
          <p>{MATCH_HEADER.scoreLine}</p>
        </div>
        <div className="goles-live-score" aria-live="polite">
          <span>SC</span>
          <b>{homeScore}–{awayScore}</b>
          <span>CIE</span>
        </div>
      </header>

      <div className="goles-chips" role="tablist" aria-label="Goles del partido">
        {MATCH_GOALS.map((item) => (
          <button
            key={item.index}
            type="button"
            role="tab"
            aria-selected={item.index === goal.index}
            className={item.index === goal.index ? 'active' : ''}
            onClick={() => onSelect(item.index)}
          >
            {item.chip}
          </button>
        ))}
      </div>

      <p className="goles-desc">
        <b>{goal.minute}' {goal.scorer}</b>
        {' · '}
        {goal.score} · {goal.team}
        {goal.penalty ? ' · Penal' : ''}
        <span>{goal.description}</span>
      </p>
      <p className="goles-note">{MATCH_HEADER.note}</p>

      <div className="goles-controls">
        <button type="button" className="primary" onClick={onTogglePlay}>
          {playing ? 'Pausa' : 'Play'}
        </button>
        <button type="button" onClick={onReplay}>Repetir</button>
        <button type="button" className={speed === 0.5 ? 'on' : ''} onClick={onToggleSpeed}>
          {speed === 0.5 ? '0.5×' : '1×'}
        </button>
        <button type="button" onClick={onSeatCamera}>Ver desde mi butaca</button>
        <button type="button" onClick={onBroadcastCamera}>Ángulo del gol</button>
        <button type="button" onClick={onClose}>Cerrar</button>
      </div>
    </section>
  )
}
