import { Vector3 } from 'three'
import { POIS } from '../data/catalog'
import { limaDate, sampleSun } from './sun'
import { pitchToWorld } from '../three/frame'
import type { GallardoEngine } from '../three/engine'
import type { SeatRecord } from '../three/world'

export type VideoPresetId = 'dia-noche' | 'visita' | 'butaca'

export interface VideoPreset {
  id: VideoPresetId
  title: string
  duration: number
  blurb: string
}

export const VIDEO_PRESETS: VideoPreset[] = [
  {
    id: 'dia-noche',
    title: 'Del día a la noche',
    duration: 12,
    blurb: 'Órbita suave alrededor del Gallardo, de Día a Noche, con las torres encendiéndose.',
  },
  {
    id: 'visita',
    title: 'Mi visita en 30 segundos',
    duration: 20,
    blurb: 'Vuelo desde el Rímac y la vista aérea hasta la fachada, el césped y tu butaca de noche.',
  },
  {
    id: 'butaca',
    title: 'Camino a mi butaca',
    duration: 10,
    blurb: 'Acercamiento desde lo alto del estadio hasta la vista exacta de tu asiento.',
  },
]

interface Keyframe {
  t: number
  position: Vector3
  target: Vector3
  minutes?: number
}

function poiPose(id: string): { position: Vector3; target: Vector3 } {
  const poi = POIS.find((item) => item.id === id) ?? POIS[0]
  return {
    position: pitchToWorld(poi.u, poi.v, poi.y),
    target: pitchToWorld(poi.lookU, poi.lookV, poi.lookY),
  }
}

function seatPose(seat: SeatRecord): { position: Vector3; target: Vector3 } {
  return {
    position: seat.eye.clone(),
    target: new Vector3(0, 1.2, 0),
  }
}

function orbitPose(angle: number, radius: number, height: number): { position: Vector3; target: Vector3 } {
  return {
    position: new Vector3(Math.sin(angle) * radius, height, Math.cos(angle) * radius),
    target: new Vector3(0, 7, 0),
  }
}

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

function lerpKeyframes(frames: Keyframe[], t: number): Keyframe {
  if (t <= frames[0].t) return frames[0]
  const last = frames[frames.length - 1]
  if (t >= last.t) return last
  let index = 0
  while (index < frames.length - 2 && frames[index + 1].t < t) index += 1
  const from = frames[index]
  const to = frames[index + 1]
  const span = Math.max(0.0001, to.t - from.t)
  const k = smoothstep((t - from.t) / span)
  const minutes = from.minutes != null && to.minutes != null
    ? from.minutes + (to.minutes - from.minutes) * k
    : to.minutes ?? from.minutes
  return {
    t,
    position: from.position.clone().lerp(to.position, k),
    target: from.target.clone().lerp(to.target, k),
    minutes,
  }
}

function sunsetMinutes(dateIso: string): number {
  for (let minutes = 17 * 60; minutes <= 19 * 60 + 30; minutes += 2) {
    if (!sampleSun(limaDate(dateIso, minutes)).aboveHorizon) return Math.max(17 * 60, minutes - 18)
  }
  return 18 * 60 + 20
}

export function buildPresetFrames(
  preset: VideoPresetId,
  engine: GallardoEngine,
  seat: SeatRecord,
): Keyframe[] {
  const seatView = seatPose(seat)
  if (preset === 'dia-noche') {
    const sunset = sunsetMinutes(engine.getDateTime().dateIso)
    return [0, 0.28, 0.55, 0.78, 1].map((t, index) => {
      const pose = orbitPose(-0.7 + t * Math.PI * 1.35, 168 - t * 18, 78 - t * 16)
      const minutes = [12 * 60 + 20, 16 * 60, sunset, 19 * 60 + 10, 20 * 60 + 10][index]
      return { t, ...pose, minutes }
    })
  }
  if (preset === 'visita') {
    const rimac = poiPose('rimac')
    const aerea = poiPose('aerea')
    const fachada = poiPose('fachada')
    const tunel = poiPose('tunel')
    const cesped = poiPose('centro')
    return [
      { t: 0, ...rimac, minutes: 16 * 60 },
      { t: 0.22, ...aerea, minutes: 16 * 60 + 40 },
      { t: 0.46, ...fachada, minutes: 17 * 60 + 40 },
      { t: 0.68, ...cesped, minutes: 18 * 60 + 40 },
      { t: 0.82, ...tunel, minutes: 19 * 60 + 20 },
      { t: 1, ...seatView, minutes: 20 * 60 + 10 },
    ]
  }
  const aerial = orbitPose(0.55, 150, 118)
  const mid = {
    position: seat.eye.clone().lerp(aerial.position, 0.38).setY(Math.max(seat.eye.y + 18, 28)),
    target: seatView.target.clone().lerp(seat.position, 0.35),
  }
  return [
    { t: 0, ...aerial },
    { t: 0.55, ...mid },
    { t: 1, ...seatView },
  ]
}

export async function playCinematic(
  engine: GallardoEngine,
  preset: VideoPresetId,
  seat: SeatRecord,
  duration: number,
  options: {
    signal?: AbortSignal
    onProgress?: (elapsed: number, duration: number) => void
  } = {},
): Promise<void> {
  const frames = buildPresetFrames(preset, engine, seat)
  const started = performance.now()
  engine.setCinematicLock(true)

  await new Promise<void>((resolve, reject) => {
    let done = false
    const finish = (error?: DOMException) => {
      if (done) return
      done = true
      window.clearInterval(timer)
      if (error) reject(error)
      else resolve()
    }
    const tick = (now: number) => {
      if (done) return
      if (options.signal?.aborted) {
        finish(new DOMException('Grabación cancelada', 'AbortError'))
        return
      }
      const elapsed = Math.min(duration, (now - started) / 1000)
      const sample = lerpKeyframes(frames, elapsed / duration)
      engine.setCinematicPose(sample.position, sample.target)
      if (sample.minutes != null) engine.setLiveMinutes(sample.minutes)
      options.onProgress?.(elapsed, duration)
      if (elapsed >= duration) {
        finish()
        return
      }
      requestAnimationFrame(tick)
    }
    const timer = window.setInterval(() => tick(performance.now()), 33)
    requestAnimationFrame(tick)
  })
}
