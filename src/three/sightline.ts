import * as THREE from 'three'
import { HALF_L, HALF_W, pitchToWorld, worldToPitch } from './frame'
import { STANDING_SPECTATOR_HEIGHT, SEATED_SPECTATOR_HEIGHT, treadHeight } from './crowd'
import type { SeatRecord } from './world'

export type SightlineTone = 'clear' | 'warn' | 'low'

export interface SightlineReport {
  tone: SightlineTone
  label: string
  detail: string
  seatedClearance: number
  standingClearance: number
}

const DETAIL = 'Estimación geométrica según la pendiente de la grada y una altura media de pie de ~1,72 m.'

function nearPitchTarget(seat: SeatRecord): THREE.Vector3 {
  const local = worldToPitch(seat.eye.x, seat.eye.z)
  if (seat.tribuna === 'Popular') return pitchToWorld(HALF_L, local.v, 0.12)
  if (seat.tribuna === 'Oriente') return pitchToWorld(local.u, HALF_W, 0.12)
  return pitchToWorld(local.u, -HALF_W, 0.12)
}

function frontRowSeats(seats: SeatRecord[], seat: SeatRecord): SeatRecord[] {
  return seats.filter((item) => item.sectorId === seat.sectorId && item.fila === seat.fila - 1)
}

function closestFrontSeat(front: SeatRecord[], seat: SeatRecord): SeatRecord | null {
  let best: SeatRecord | null = null
  let bestDist = Infinity
  for (const item of front) {
    const dist = Math.abs(item.asiento - seat.asiento)
    if (dist < bestDist) {
      best = item
      bestDist = dist
    }
  }
  return best
}

function rayHeightAt(eye: THREE.Vector3, target: THREE.Vector3, point: THREE.Vector3): number {
  const dx = target.x - eye.x
  const dz = target.z - eye.z
  const denom = dx * dx + dz * dz
  if (denom < 1e-6) return eye.y
  const t = THREE.MathUtils.clamp(((point.x - eye.x) * dx + (point.z - eye.z) * dz) / denom, 0, 1)
  return eye.y + (target.y - eye.y) * t
}

function headClearance(
  eye: THREE.Vector3,
  target: THREE.Vector3,
  spectator: SeatRecord,
  headHeight: number,
): number {
  const head = new THREE.Vector3(spectator.position.x, treadHeight(spectator) + headHeight, spectator.position.z)
  return rayHeightAt(eye, target, head) - head.y
}

export function estimateSightline(
  seats: SeatRecord[],
  seat: SeatRecord,
  crowdStanding: boolean,
  viewerStanding: boolean,
): SightlineReport {
  const eye = viewerStanding
    ? seat.eye.clone().add(new THREE.Vector3(0, 0.45, 0))
    : seat.eye.clone()
  const target = nearPitchTarget(seat)
  const front = closestFrontSeat(frontRowSeats(seats, seat), seat)

  if (!front) {
    return {
      tone: 'clear',
      label: 'Visibilidad despejada · sin obstrucción',
      detail: DETAIL,
      seatedClearance: 1,
      standingClearance: 1,
    }
  }

  const seatedClearance = headClearance(eye, target, front, SEATED_SPECTATOR_HEIGHT)
  const standingClearance = headClearance(eye, target, front, STANDING_SPECTATOR_HEIGHT)
  const activeClearance = crowdStanding ? standingClearance : seatedClearance
  const lowRow = seat.fila <= 4

  if (activeClearance >= 0.08 && standingClearance >= 0.08) {
    return {
      tone: 'clear',
      label: 'Visibilidad despejada · sin obstrucción',
      detail: DETAIL,
      seatedClearance,
      standingClearance,
    }
  }

  if (!crowdStanding && seatedClearance >= 0.08 && standingClearance < 0.08) {
    return {
      tone: 'warn',
      label: 'Banda cercana parcialmente tapada si se paran adelante',
      detail: DETAIL,
      seatedClearance,
      standingClearance,
    }
  }

  if (lowRow || activeClearance < 0.02) {
    return {
      tone: 'low',
      label: 'Filas bajas · vista reducida con público de pie',
      detail: DETAIL,
      seatedClearance,
      standingClearance,
    }
  }

  return {
    tone: 'warn',
    label: crowdStanding
      ? 'Banda cercana parcialmente tapada con público de pie'
      : 'Banda cercana parcialmente tapada si se paran adelante',
    detail: DETAIL,
    seatedClearance,
    standingClearance,
  }
}
