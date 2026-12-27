import type { ReceptionCamera } from '../three/engine'

const CAMERAS: Array<{ id: ReceptionCamera; label: string }> = [
  { id: 'norte', label: 'Popular Norte' },
  { id: 'occidente', label: 'Desde Occidente' },
  { id: 'aerial', label: 'Aérea' },
  { id: 'seat', label: 'Mi butaca' },
]

interface RecibimientoDockProps {
  camera: ReceptionCamera
  flaresSmoke: boolean
  confetti: boolean
  audio: boolean
  onCamera: (angle: ReceptionCamera) => void
  onToggleFlaresSmoke: () => void
  onToggleConfetti: () => void
  onToggleAudio: () => void
  onShare: () => void
  onClose: () => void
}

export function RecibimientoDock({
  camera,
  flaresSmoke,
  confetti,
  audio,
  onCamera,
  onToggleFlaresSmoke,
  onToggleConfetti,
  onToggleAudio,
  onShare,
  onClose,
}: RecibimientoDockProps) {
  return (
    <section className="recibimiento-dock glass" aria-label="Recibimiento nocturno">
      <header className="recibimiento-dock-head">
        <div>
          <div className="kicker">Recibimiento</div>
          <strong>Noche de fiesta en el Gallardo</strong>
          <p>Popular Norte, humo celeste y la hinchada de local.</p>
        </div>
      </header>

      <div className="recibimiento-chips" role="tablist" aria-label="Ángulos de cámara">
        {CAMERAS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={camera === item.id}
            className={camera === item.id ? 'active' : ''}
            onClick={() => onCamera(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="recibimiento-chips" aria-label="Efectos del recibimiento">
        <button type="button" className={flaresSmoke ? 'on' : ''} aria-pressed={flaresSmoke} onClick={onToggleFlaresSmoke}>
          Humo y bengalas
        </button>
        <button type="button" className={confetti ? 'on' : ''} aria-pressed={confetti} onClick={onToggleConfetti}>
          Papel picado
        </button>
        <button type="button" className={audio ? 'on' : ''} aria-pressed={audio} onClick={onToggleAudio}>
          Audio barra
        </button>
      </div>

      <div className="recibimiento-controls">
        <button type="button" className="primary" onClick={onShare}>Grabar / Foto</button>
        <button type="button" onClick={onClose}>✕ Salir</button>
      </div>
    </section>
  )
}
