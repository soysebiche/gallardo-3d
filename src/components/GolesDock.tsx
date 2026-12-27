import { GOLES_CAPTION, HISTORICAL_MATCHES, type HistoricalMatch, type MatchGoal } from '../data/matchGoals'

interface GolesDockProps {
  match: HistoricalMatch
  goal: MatchGoal
  playing: boolean
  speed: 0.5 | 1
  homeScore: number
  awayScore: number
  flash: boolean
  onSelectMatch: (matchId: string) => void
  onSelect: (index: number) => void
  onTogglePlay: () => void
  onReplay: () => void
  onToggleSpeed: () => void
  onSeatCamera: () => void
  onBroadcastCamera: () => void
  onClose: () => void
}

export function GolesDock({
  match,
  goal,
  playing,
  speed,
  homeScore,
  awayScore,
  flash,
  onSelectMatch,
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
      <div className="goles-matches" role="tablist" aria-label="Partidos históricos">
        {HISTORICAL_MATCHES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === match.id}
            className={item.id === match.id ? 'active' : ''}
            onClick={() => onSelectMatch(item.id)}
          >
            {item.selectorLabel}
          </button>
        ))}
      </div>

      <header className="goles-dock-head">
        <div>
          <div className="kicker">Goles 3D · {match.badge}</div>
          <strong>{match.dateLine}</strong>
          <p>{match.title}</p>
        </div>
        <div className="goles-live-score" aria-live="polite">
          <span>SC</span>
          <b>{homeScore}–{awayScore}</b>
          <span>{match.opponentShort}</span>
        </div>
      </header>

      <div className="goles-chips" role="tablist" aria-label="Goles del partido">
        {match.goals.map((item) => (
          <button
            key={`${match.id}-${item.index}`}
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
        <b>{goal.minuteLabel} {goal.scorer}</b>
        {' · '}
        {goal.score} · {goal.team}
        {goal.penalty ? ' · Penal' : ''}
        {goal.assist ? ` · asist. ${goal.assist}` : ''}
        <span>{goal.description}</span>
      </p>
      <p className="goles-note">{GOLES_CAPTION}</p>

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
        <button type="button" onClick={onClose}>✕ Salir</button>
      </div>
    </section>
  )
}
