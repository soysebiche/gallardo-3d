interface PitchDockProps {
  goals: number
  charge: number
  joy: { x: number; y: number }
  onJoy: (x: number, y: number) => void
  onKickStart: () => void
  onKickEnd: () => void
  onResetBall: () => void
  onPenalty: () => void
  onExit: () => void
}

export function PitchDock({
  goals,
  charge,
  joy,
  onJoy,
  onKickStart,
  onKickEnd,
  onResetBall,
  onPenalty,
  onExit,
}: PitchDockProps) {
  return (
    <>
      <div className="pitch-top glass" role="status">
        <span>Césped · Gallardo</span>
        <b>Goles {goals}</b>
        <button type="button" onClick={onExit}>✕ Salir</button>
      </div>

      <div
        className="joystick pitch-joy glass"
        aria-label="Moverse en el césped"
        onPointerDown={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const move = (ev: PointerEvent) => {
            const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
            const y = -(((ev.clientY - rect.top) / rect.height) * 2 - 1)
            onJoy(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)))
          }
          const up = () => {
            onJoy(0, 0)
            window.removeEventListener('pointermove', move)
            window.removeEventListener('pointerup', up)
          }
          move(event.nativeEvent)
          window.addEventListener('pointermove', move)
          window.addEventListener('pointerup', up)
        }}
      >
        <span style={{ transform: `translate(${joy.x * 26}px, ${-joy.y * 26}px)` }} />
      </div>

      <div className="pitch-dock glass">
        <button
          type="button"
          className="primary pitch-kick"
          onPointerDown={(event) => {
            event.preventDefault()
            onKickStart()
          }}
          onPointerUp={onKickEnd}
          onPointerLeave={onKickEnd}
        >
          Patear
          <i style={{ transform: `scaleX(${Math.max(0.08, charge)})` }} />
        </button>
        <button type="button" onClick={onResetBall}>Reiniciar balón</button>
        <button type="button" onClick={onPenalty}>Ir al punto penal</button>
      </div>
    </>
  )
}
