import { useEffect, useMemo, useRef, useState } from 'react'
import { playCinematic, VIDEO_PRESETS, type VideoPresetId } from '../lib/cinematic'
import {
  canNativeShare,
  canRecordCanvas,
  captureCleanPhoto,
  copyText,
  createCaptureMirror,
  disposeCaptureMirror,
  downloadBlob,
  nativeShare,
  shareBlobFile,
  startCanvasRecording,
  videoExtension,
  waitFrames,
  type CaptureMirror,
} from '../lib/exportMedia'
import type { GallardoEngine, ViewSnapshot } from '../three/engine'
import type { SeatRecord } from '../three/world'
import { trackEvent } from '../utils/analytics'

type ShareTab = 'enlace' | 'foto' | 'video'

interface ShareModalProps {
  engine: GallardoEngine | null
  canvas: HTMLCanvasElement | null
  seat: SeatRecord | null
  fallbackSeat: SeatRecord | null
  includeSeatDefault: boolean
  pinsOn: boolean
  buildShareUrl: (includeSeat: boolean) => string
  previewShareUrl: (includeSeat: boolean) => string
  onClose: () => void
  onCleanView: () => void
  onRestoreView: () => void
  onToast: (text: string) => void
}

function formatSeconds(value: number): string {
  return `${Math.max(0, Math.round(value))}s`
}

export function ShareModal({
  engine,
  canvas,
  seat,
  fallbackSeat,
  includeSeatDefault,
  pinsOn,
  buildShareUrl,
  previewShareUrl,
  onClose,
  onCleanView,
  onRestoreView,
  onToast,
}: ShareModalProps) {
  const [tab, setTab] = useState<ShareTab>('enlace')
  const [includeSeat, setIncludeSeat] = useState(includeSeatDefault)
  const [shareUrl, setShareUrl] = useState(() => previewShareUrl(includeSeatDefault))
  const [watermark, setWatermark] = useState(true)
  const [photoUrl, setPhotoUrl] = useState('')
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [videoPreset, setVideoPreset] = useState<VideoPresetId>('dia-noche')
  const videoPresetRef = useRef<VideoPresetId>('dia-noche')
  const [recording, setRecording] = useState(false)
  const [recordElapsed, setRecordElapsed] = useState(0)
  const [recordDuration, setRecordDuration] = useState(12)
  const [videoUrl, setVideoUrl] = useState('')
  const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
  const [videoMime, setVideoMime] = useState('video/webm')
  const photoUrlRef = useRef('')
  const videoUrlRef = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const recorderRef = useRef<ReturnType<typeof startCanvasRecording> | null>(null)
  const mirrorRef = useRef<CaptureMirror | null>(null)
  const snapshotRef = useRef<ViewSnapshot | null>(null)
  const recordSupported = canRecordCanvas(canvas)
  const nativeShareOk = canNativeShare()
  const activeSeat = seat ?? fallbackSeat
  videoPresetRef.current = videoPreset

  const seatHint = useMemo(() => {
    if (seat) return `${seat.sector} · Fila ${seat.fila} · Asiento ${seat.asiento}`
    if (fallbackSeat) return `${fallbackSeat.sector} · Fila ${fallbackSeat.fila} · Asiento ${fallbackSeat.asiento}`
    return 'Elige una butaca para incluirla en el enlace o el video.'
  }, [fallbackSeat, seat])

  useEffect(() => {
    setShareUrl(previewShareUrl(includeSeat))
  }, [previewShareUrl, includeSeat])

  useEffect(() => () => {
    abortRef.current?.abort()
    recorderRef.current?.cancel()
    engine?.setAfterRender(null)
    disposeCaptureMirror(mirrorRef.current)
    mirrorRef.current = null
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current)
  }, [engine])

  const replacePhoto = (blob: Blob) => {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current)
    const url = URL.createObjectURL(blob)
    photoUrlRef.current = url
    setPhotoBlob(blob)
    setPhotoUrl(url)
  }

  const replaceVideo = (blob: Blob) => {
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current)
    const url = URL.createObjectURL(blob)
    videoUrlRef.current = url
    setVideoBlob(blob)
    setVideoUrl(url)
  }

  const restoreAfterCapture = () => {
    const snapshot = snapshotRef.current
    if (engine && snapshot) engine.restoreView(snapshot)
    engine?.setAfterRender(null)
    disposeCaptureMirror(mirrorRef.current)
    mirrorRef.current = null
    engine?.setCinematicLock(false)
    engine?.setPinsVisible(pinsOn)
    snapshotRef.current = null
    onRestoreView()
  }

  const capturePhoto = async (withWatermark = watermark) => {
    if (!engine || !canvas || photoBusy || recording) return
    setPhotoBusy(true)
    snapshotRef.current = engine.snapshotView()
    onCleanView()
    engine.setPinsVisible(false)
    try {
      await waitFrames(3)
      const blob = await captureCleanPhoto(canvas, () => engine.renderFrame(), withWatermark)
      replacePhoto(blob)
    } catch {
      onToast('No se pudo capturar la foto')
    } finally {
      restoreAfterCapture()
      setPhotoBusy(false)
    }
  }

  const openTab = (next: ShareTab) => {
    setTab(next)
    if (next === 'foto' && !photoBlob && !photoBusy) void capturePhoto(watermark)
  }

  const copyLink = async () => {
    const url = buildShareUrl(includeSeat)
    setShareUrl(url)
    const ok = await copyText(url)
    trackEvent('share_click', { method: ok ? 'copied' : 'failed' })
    onToast(ok ? 'Enlace copiado con tu vista actual' : 'No se pudo copiar el enlace')
  }

  const shareLink = async () => {
    const url = buildShareUrl(includeSeat)
    setShareUrl(url)
    const result = await nativeShare({ title: 'Estadio Alberto Gallardo 3D', url })
    if (result === 'shared') {
      trackEvent('share_click', { method: 'shared' })
      return
    }
    if (result === 'cancelled') return
    await copyLink()
  }

  const downloadPhoto = () => {
    if (!photoBlob) return
    downloadBlob(photoBlob, 'gallardo-3d-foto.png')
    trackEvent('export_photo', { watermark, method: 'download' })
  }

  const sharePhoto = async () => {
    if (!photoBlob) return
    const result = await shareBlobFile(photoBlob, 'gallardo-3d-foto.png', 'Estadio Alberto Gallardo 3D')
    if (result === 'shared') {
      trackEvent('export_photo', { watermark, method: 'share' })
      return
    }
    if (result === 'cancelled') return
    downloadPhoto()
  }

  const cancelRecording = () => {
    abortRef.current?.abort()
    recorderRef.current?.cancel()
  }

  const recordVideo = async () => {
    if (!engine || !canvas || !recordSupported || recording) return
    if (!activeSeat) {
      onToast('Elige una butaca para grabar este recorrido')
      return
    }
    const preset = VIDEO_PRESETS.find((item) => item.id === videoPresetRef.current) ?? VIDEO_PRESETS[0]
    setRecording(true)
    setRecordElapsed(0)
    setRecordDuration(preset.duration)
    setVideoBlob(null)
    snapshotRef.current = engine.snapshotView()
    onCleanView()
    engine.setPinsVisible(false)
    engine.highlightSeat(preset.id === 'dia-noche' ? null : activeSeat)
    trackEvent('export_video_start', { preset: preset.id })
    const abort = new AbortController()
    abortRef.current = abort
    let recorder: ReturnType<typeof startCanvasRecording> | null = null
    try {
      await waitFrames(3)
      const mirror = createCaptureMirror(canvas)
      mirrorRef.current = mirror
      const syncMirror = () => {
        engine.renderFrame()
        mirror.draw(canvas)
      }
      recorder = startCanvasRecording(mirror.canvas, 30)
      recorderRef.current = recorder
      engine.setAfterRender(() => {
        mirror.draw(canvas)
        recorder?.requestFrame()
      })
      syncMirror()
      recorder.requestFrame()
      await playCinematic(engine, preset.id, activeSeat, preset.duration, {
        signal: abort.signal,
        onProgress: (elapsed) => setRecordElapsed(elapsed),
      })
      engine.setAfterRender(null)
      const blob = await recorder.stop()
      if (blob.size > 2048) {
        replaceVideo(blob)
        setVideoMime(recorder.mimeType)
        trackEvent('export_video_complete', { preset: preset.id, mime_type: recorder.mimeType })
      } else {
        onToast('No se pudo grabar el video')
      }
    } catch (error) {
      recorder?.cancel()
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        onToast('No se pudo grabar el video')
      }
    } finally {
      recorderRef.current = null
      abortRef.current = null
      restoreAfterCapture()
      engine.highlightSeat(seat)
      setRecording(false)
    }
  }

  const downloadVideo = () => {
    if (!videoBlob) return
    downloadBlob(videoBlob, `gallardo-3d-video.${videoExtension(videoMime)}`)
  }

  const shareVideo = async () => {
    if (!videoBlob) return
    const filename = `gallardo-3d-video.${videoExtension(videoMime)}`
    const result = await shareBlobFile(videoBlob, filename, 'Estadio Alberto Gallardo 3D')
    if (result === 'cancelled' || result === 'shared') return
    downloadVideo()
  }

  if (recording) {
    return (
      <div className="record-pill glass" role="status" aria-live="polite">
        <span>Grabando... {formatSeconds(recordElapsed)} / {formatSeconds(recordDuration)}</span>
        <button type="button" onClick={cancelRecording}>Cancelar</button>
      </div>
    )
  }

  if (photoBusy) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal glass share-modal" onClick={(event) => event.stopPropagation()}>
        <header>
          <div>
            <h2>Compartir</h2>
            <p className="note">Enlace, foto o video del Gallardo, sin la interfaz.</p>
          </div>
          <button className="close" onClick={onClose} aria-label="Cerrar">×</button>
        </header>

        <div className="tabs" role="tablist" aria-label="Opciones para compartir">
          {([
            ['enlace', 'Enlace'],
            ['foto', 'Foto'],
            ['video', 'Video'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              onClick={() => openTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'enlace' && (
          <section className="share-section">
            <label className="share-url">
              Enlace de tu vista
              <input readOnly value={shareUrl} onFocus={(event) => event.currentTarget.select()} />
            </label>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={includeSeat}
                onChange={(event) => setIncludeSeat(event.target.checked)}
              />
              <span>
                Incluir mi butaca en el enlace
                <small>{seatHint}</small>
              </span>
            </label>
            <div className="share-actions">
              <button className="primary" onClick={() => void copyLink()}>Copiar enlace</button>
              {nativeShareOk && <button onClick={() => void shareLink()}>Compartir</button>}
            </div>
          </section>
        )}

        {tab === 'foto' && (
          <section className="share-section">
            <div className="share-preview">
              {photoUrl ? (
                <img src={photoUrl} alt="Vista limpia del Estadio Alberto Gallardo" />
              ) : (
                <p className="note">{photoBusy ? 'Capturando el estadio…' : 'Preparando la foto HD…'}</p>
              )}
            </div>
            <label className="toggle-row">
              <input
                type="checkbox"
                checked={watermark}
                onChange={(event) => {
                  const next = event.target.checked
                  setWatermark(next)
                  void capturePhoto(next)
                }}
              />
              <span>
                Marca de agua
                <small>gallardo-3d.vercel.app · Sporting Cristal</small>
              </span>
            </label>
            <div className="share-actions">
              <button onClick={() => void capturePhoto(watermark)} disabled={photoBusy}>Volver a capturar</button>
              <button className="primary" onClick={downloadPhoto} disabled={!photoBlob}>Descargar PNG</button>
              <button onClick={() => void sharePhoto()} disabled={!photoBlob}>Compartir</button>
            </div>
          </section>
        )}

        {tab === 'video' && (
          <section className="share-section">
            {!recordSupported ? (
              <p className="share-fallback">
                Este navegador no permite grabar video del estadio. Puedes seguir compartiendo el enlace o una foto.
              </p>
            ) : (
              <>
                <div className="preset-grid">
                  {VIDEO_PRESETS.map((item) => (
                    <button
                      key={item.id}
                      className={`preset-card ${videoPreset === item.id ? 'active' : ''}`}
                      onClick={() => setVideoPreset(item.id)}
                    >
                      <strong>{item.title}</strong>
                      <span>{item.blurb}</span>
                      <small>~{item.duration}s</small>
                    </button>
                  ))}
                </div>
                {videoUrl && (
                  <div className="share-preview">
                    <video src={videoUrl} controls playsInline muted loop />
                  </div>
                )}
                <div className="share-actions">
                  <button className="primary" onClick={() => void recordVideo()}>
                    {videoBlob ? 'Grabar de nuevo' : 'Grabar video'}
                  </button>
                  <button onClick={downloadVideo} disabled={!videoBlob}>Descargar video</button>
                  <button onClick={() => void shareVideo()} disabled={!videoBlob}>Compartir</button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
