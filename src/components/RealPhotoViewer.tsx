import { useEffect } from 'react'
import {
  getPhotoById,
  photoBadgeLabel,
  standLabel,
  type StandPhotoStand,
  type StandReferencePhoto,
} from '../data/standReferencePhotos'

export type RealPhotoLayout = 'side' | 'expand'

interface RealPhotoViewerProps {
  photos: StandReferencePhoto[]
  photoId: string
  stand: StandPhotoStand
  layout: RealPhotoLayout
  mobile: boolean
  onSelect: (photoId: string) => void
  onLayout: (layout: RealPhotoLayout) => void
  onClose: () => void
}

const HONEST_NOTE = 'Foto real de referencia de la tribuna (no corresponde a una butaca numerada específica)'

export function RealPhotoViewer({
  photos,
  photoId,
  stand,
  layout,
  mobile,
  onSelect,
  onLayout,
  onClose,
}: RealPhotoViewerProps) {
  const photo = getPhotoById(photoId) ?? photos[0]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const index = photos.findIndex((item) => item.id === photo.id)
      if (index < 0) return
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      const next = photos[(index + delta + photos.length) % photos.length]
      onSelect(next.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onSelect, photo.id, photos])

  if (!photo) return null

  return (
    <div className={`real-photo-layer ${mobile ? 'is-mobile' : 'is-desktop'} ${layout === 'expand' ? 'is-expand' : 'is-side'}`}>
      {mobile && <button type="button" className="real-photo-backdrop" aria-label="Cerrar foto real" onClick={onClose} />}
      <section
        className={`real-photo-card glass ${mobile ? 'real-photo-sheet' : ''}`}
        role="dialog"
        aria-modal={mobile}
        aria-labelledby="real-photo-title"
      >
        <header className="real-photo-head">
          <div>
            <div className="kicker">Foto real vs. 3D · {standLabel(stand)}</div>
            <h2 id="real-photo-title">{photo.title}</h2>
          </div>
          <button type="button" className="close" onClick={onClose} aria-label="Cerrar">×</button>
        </header>

        {!mobile && (
          <div className="real-photo-layout-toggle" role="group" aria-label="Tamaño de la foto">
            <button type="button" className={layout === 'side' ? 'active' : ''} onClick={() => onLayout('side')}>
              Lado a lado
            </button>
            <button type="button" className={layout === 'expand' ? 'active' : ''} onClick={() => onLayout('expand')}>
              Ampliar
            </button>
          </div>
        )}

        <div className="real-photo-frame">
          <img
            src={photo.src}
            alt={photo.caption}
            decoding="async"
          />
        </div>

        <div className="real-photo-meta">
          <span className={`real-photo-badge ${photo.isExactSeatPov ? 'pov' : 'pano'}`}>
            {photoBadgeLabel(photo)}
          </span>
          <p className="real-photo-caption">{photo.caption}</p>
          <p className="real-photo-note">{HONEST_NOTE}</p>
          <a
            className="real-photo-source"
            href={photo.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Fuente: {photo.sourceLabel}
          </a>
        </div>

        <div className="real-photo-thumbs" role="listbox" aria-label="Fotos reales del estadio">
          {photos.map((item) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={item.id === photo.id}
              className={item.id === photo.id ? 'active' : ''}
              onClick={() => onSelect(item.id)}
              title={item.title}
            >
              <img src={item.src} alt="" loading="lazy" decoding="async" />
              <span>{item.stand === 'Popular Norte' ? 'Norte' : item.stand === 'General' ? 'Aérea' : item.stand}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
