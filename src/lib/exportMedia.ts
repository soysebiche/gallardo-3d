export const WATERMARK_TEXT = 'gallardo-3d.vercel.app · Sporting Cristal'

export type ShareFileResult = 'shared' | 'cancelled' | 'unsupported'

const VIDEO_MIME_CANDIDATES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm',
] as const

export function canRecordCanvas(canvas: HTMLCanvasElement | null): boolean {
  return Boolean(
    canvas
    && typeof HTMLCanvasElement !== 'undefined'
    && typeof HTMLCanvasElement.prototype.captureStream === 'function'
    && typeof MediaRecorder !== 'undefined',
  )
}

export interface CaptureMirror {
  canvas: HTMLCanvasElement
  draw: (source: HTMLCanvasElement) => void
}

export function createCaptureMirror(source: HTMLCanvasElement): CaptureMirror {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;z-index:-1'
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d', { alpha: false })
  return {
    canvas,
    draw: (from) => {
      if (canvas.width !== from.width || canvas.height !== from.height) {
        canvas.width = from.width
        canvas.height = from.height
      }
      ctx?.drawImage(from, 0, 0)
    },
  }
}

export function disposeCaptureMirror(mirror: CaptureMirror | null): void {
  mirror?.canvas.remove()
}

export function pickVideoMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm'
  for (const type of VIDEO_MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(type)) return type
  }
  return 'video/webm'
}

export function videoExtension(mimeType: string): string {
  return mimeType.includes('mp4') ? 'mp4' : 'webm'
}

export function waitFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) {
        resolve()
        return
      }
      requestAnimationFrame(() => step(left - 1))
    }
    step(count)
    window.setTimeout(() => resolve(), Math.max(80, count * 40))
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob && blob.size > 0) {
        resolve(blob)
        return
      }
      try {
        const dataUrl = canvas.toDataURL(type)
        const comma = dataUrl.indexOf(',')
        const binary = atob(dataUrl.slice(comma + 1))
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        resolve(new Blob([bytes], { type }))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('No se pudo capturar la foto'))
      }
    }, type)
  })
}

function drawWatermark(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const pad = Math.max(18, Math.round(width * 0.018))
  const fontSize = Math.max(13, Math.round(width * 0.0155))
  ctx.save()
  ctx.font = `600 ${fontSize}px "Segoe UI", "Avenir Next", system-ui, sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'bottom'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
  ctx.shadowBlur = Math.max(6, fontSize * 0.45)
  ctx.fillStyle = 'rgba(244, 251, 255, 0.78)'
  ctx.fillText(WATERMARK_TEXT, width - pad, height - pad)
  ctx.restore()
}

export async function captureCleanPhoto(
  canvas: HTMLCanvasElement,
  renderFrame: () => void,
  watermark: boolean,
): Promise<Blob> {
  renderFrame()
  const offscreen = document.createElement('canvas')
  offscreen.width = canvas.width
  offscreen.height = canvas.height
  const ctx = offscreen.getContext('2d')
  if (!ctx) throw new Error('No se pudo preparar el lienzo de la foto')
  ctx.drawImage(canvas, 0, 0)
  if (watermark) drawWatermark(ctx, offscreen.width, offscreen.height)
  return canvasToBlob(offscreen, 'image/png')
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    /* clipboard can fail on insecure contexts or denied permission */
  }
  try {
    const area = document.createElement('textarea')
    area.value = value
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

export function canNativeShare(data?: ShareData): boolean {
  if (typeof navigator.share !== 'function') return false
  if (!data || typeof navigator.canShare !== 'function') return true
  try {
    return navigator.canShare(data)
  } catch {
    return false
  }
}

export async function nativeShare(data: ShareData): Promise<ShareFileResult> {
  if (!canNativeShare(data)) return 'unsupported'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
    return 'unsupported'
  }
}

export async function shareBlobFile(
  blob: Blob,
  filename: string,
  title: string,
): Promise<ShareFileResult> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' })
  const payload: ShareData = { files: [file], title, text: title }
  if (!canNativeShare(payload)) return 'unsupported'
  return nativeShare(payload)
}

export interface CanvasRecorder {
  mimeType: string
  requestFrame: () => void
  stop: () => Promise<Blob>
  cancel: () => void
}

export function startCanvasRecording(canvas: HTMLCanvasElement, fps = 30): CanvasRecorder {
  if (!canRecordCanvas(canvas)) {
    throw new Error('Este navegador no puede grabar el estadio')
  }
  const mimeType = pickVideoMimeType()
  const stream = canvas.captureStream(fps)
  const track = stream.getVideoTracks()[0] as MediaStreamTrack & { requestFrame?: () => void }
  const chunks: Blob[] = []
  const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined)
  let settled = false
  let cancelled = false

  const finished = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data)
    }
    recorder.onerror = () => {
      stream.getTracks().forEach((track) => track.stop())
      if (!settled) {
        settled = true
        reject(new Error('No se pudo grabar el video'))
      }
    }
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop())
      if (settled) return
      settled = true
      if (cancelled) {
        resolve(new Blob([], { type: mimeType }))
        return
      }
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType }))
    }
  })

  recorder.start(250)

  return {
    mimeType: recorder.mimeType || mimeType,
    requestFrame: () => {
      track.requestFrame?.()
    },
    stop: async () => {
      if (recorder.state !== 'inactive') recorder.stop()
      return finished
    },
    cancel: () => {
      cancelled = true
      if (recorder.state !== 'inactive') recorder.stop()
      else stream.getTracks().forEach((track) => track.stop())
    },
  }
}
