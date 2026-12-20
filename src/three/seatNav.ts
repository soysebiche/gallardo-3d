import * as THREE from 'three'
import { pitchToWorld, worldToPitch } from './frame'
import { OCC_STAIRS, ORI_STAIRS, PN_STAIRS, type SeatRecord } from './world'

export const STAND_EYE_LIFT = 0.45
export const PITCH_LOOK = new THREE.Vector3(0, 1.2, 0)

export type SeatNavMode = 'walking' | 'seated' | 'standing'

export interface WalkWaypoint {
  position: THREE.Vector3
  lookAt: THREE.Vector3
  sit: number
}

export interface StandPose {
  fila: number
  asiento: number
  position: THREE.Vector3
  nearest: SeatRecord
}

function isPalco(seat: SeatRecord): boolean {
  return seat.sectorId === 'palco-platino' || seat.sectorId === 'experienscia-platino'
}

function isLateral(sectorId: string): boolean {
  return sectorId === 'occidente-lateral' || sectorId === 'oriente-lateral'
}

export function compactSeatPlace(seat: SeatRecord): string {
  if (isPalco(seat)) return `Palcos ${seat.sector}`
  if (seat.tribuna === 'Popular') return 'Popular Norte'
  if (seat.sector.startsWith('Occidente Butaca ')) {
    return `Occidente ${seat.sector.slice('Occidente Butaca '.length)}`
  }
  return seat.sector
}

export function walkPillLabel(seat: SeatRecord): string {
  return `Caminando a tu butaca · ${compactSeatPlace(seat)} · Fila ${seat.fila}`
}

export function seatBadgeLabel(seat: SeatRecord): string {
  return `${compactSeatPlace(seat)} · Fila ${seat.fila} · Asiento ${seat.asiento}`
}

function pitchOf(seat: SeatRecord): { u: number; v: number; y: number } {
  const local = worldToPitch(seat.position.x, seat.position.z)
  return { u: local.u, v: local.v, y: seat.position.y }
}

function alongOf(seat: SeatRecord): number {
  const local = pitchOf(seat)
  return seat.tribuna === 'Popular' ? local.v : local.u
}

function nearestAisle(seat: SeatRecord): number {
  const along = alongOf(seat)
  const aisles = seat.tribuna === 'Popular' ? PN_STAIRS : seat.tribuna === 'Oriente' ? ORI_STAIRS : OCC_STAIRS
  const wing = isLateral(seat.sectorId) ? Math.sign(pitchOf(seat).u) || 1 : 0
  let best = aisles[0]
  let bestDist = Infinity
  for (const aisle of aisles) {
    if (wing !== 0 && Math.sign(aisle) !== 0 && Math.sign(aisle) !== wing) continue
    const dist = Math.abs(aisle - along)
    if (dist < bestDist) {
      best = aisle
      bestDist = dist
    }
  }
  return best
}

function standingEye(seat: SeatRecord): THREE.Vector3 {
  return seat.eye.clone().add(new THREE.Vector3(0, STAND_EYE_LIFT, 0))
}

function accessPoint(seat: SeatRecord, aisle: number, backSeat: SeatRecord): THREE.Vector3 {
  const local = pitchOf(backSeat)
  const y = backSeat.eye.y + STAND_EYE_LIFT
  if (seat.tribuna === 'Popular') return pitchToWorld(local.u + 1.35, aisle, y)
  if (seat.tribuna === 'Oriente') return pitchToWorld(aisle, local.v + 1.35, y)
  if (isPalco(seat)) return pitchToWorld(aisle, local.v - 1.15, y)
  return pitchToWorld(aisle, local.v - 1.25, y)
}

function aislePoint(seat: SeatRecord, aisle: number, rowSeat: SeatRecord): THREE.Vector3 {
  const local = pitchOf(rowSeat)
  const y = rowSeat.eye.y + STAND_EYE_LIFT
  if (seat.tribuna === 'Popular') return pitchToWorld(local.u, aisle, y)
  return pitchToWorld(aisle, local.v, y)
}

function closestOnRow(seats: SeatRecord[], fila: number, along: number, tribuna: string): SeatRecord | null {
  let best: SeatRecord | null = null
  let bestDist = Infinity
  for (const seat of seats) {
    if (seat.fila !== fila) continue
    const dist = Math.abs(alongOf(seat) - along)
    if (dist < bestDist) {
      best = seat
      bestDist = dist
    }
  }
  void tribuna
  return best
}

function pushWaypoint(path: WalkWaypoint[], position: THREE.Vector3, lookAt: THREE.Vector3, sit = 0): void {
  const last = path[path.length - 1]
  if (last && last.position.distanceTo(position) < 0.08 && last.sit === sit) return
  path.push({ position: position.clone(), lookAt: lookAt.clone(), sit })
}

export function buildWalkPath(allSeats: SeatRecord[], target: SeatRecord): WalkWaypoint[] {
  const sectorSeats = allSeats.filter((seat) => seat.sectorId === target.sectorId)
  const aisle = nearestAisle(target)
  const path: WalkWaypoint[] = []
  const maxFila = sectorSeats.reduce((max, seat) => Math.max(max, seat.fila), 1)
  const backSeat = closestOnRow(sectorSeats, maxFila, aisle, target.tribuna) ?? target
  const access = accessPoint(target, aisle, backSeat)
  const lookAhead = standingEye(backSeat)

  pushWaypoint(path, access, lookAhead)

  const startFila = isPalco(target) ? maxFila : maxFila
  const step = startFila >= target.fila ? -1 : 1
  for (let fila = startFila; step < 0 ? fila >= target.fila : fila <= target.fila; fila += step) {
    const rowSeat = closestOnRow(sectorSeats, fila, aisle, target.tribuna)
    if (!rowSeat) continue
    const point = aislePoint(target, aisle, rowSeat)
    const nextLook = fila === target.fila ? standingEye(target) : point.clone().add(new THREE.Vector3(0, -0.15, 0))
    pushWaypoint(path, point, nextLook)
  }

  const rowSeats = sectorSeats
    .filter((seat) => seat.fila === target.fila)
    .sort((a, b) => a.asiento - b.asiento)
  const aisleSeat = closestOnRow(sectorSeats, target.fila, aisle, target.tribuna) ?? target
  const from = Math.min(aisleSeat.asiento, target.asiento)
  const to = Math.max(aisleSeat.asiento, target.asiento)
  const ordered = aisleSeat.asiento <= target.asiento
    ? rowSeats.filter((seat) => seat.asiento >= from && seat.asiento <= to)
    : rowSeats.filter((seat) => seat.asiento >= from && seat.asiento <= to).reverse()
  for (const seat of ordered) {
    pushWaypoint(path, standingEye(seat), PITCH_LOOK)
  }

  pushWaypoint(path, standingEye(target), PITCH_LOOK, 0)
  pushWaypoint(path, target.eye.clone(), PITCH_LOOK, 1)
  return path
}

export function pathLength(path: WalkWaypoint[]): number {
  let length = 0
  for (let i = 1; i < path.length; i++) length += path[i - 1].position.distanceTo(path[i].position)
  return length
}

export function samplePath(path: WalkWaypoint[], distance: number): WalkWaypoint {
  if (path.length === 0) {
    return { position: new THREE.Vector3(), lookAt: PITCH_LOOK.clone(), sit: 1 }
  }
  if (distance <= 0) return path[0]
  let remaining = distance
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1]
    const to = path[i]
    const span = from.position.distanceTo(to.position)
    if (remaining <= span || i === path.length - 1) {
      const k = span < 0.0001 ? 1 : THREE.MathUtils.clamp(remaining / span, 0, 1)
      return {
        position: from.position.clone().lerp(to.position, k),
        lookAt: from.lookAt.clone().lerp(to.lookAt, k),
        sit: from.sit + (to.sit - from.sit) * k,
      }
    }
    remaining -= span
  }
  return path[path.length - 1]
}

function seatAt(seats: SeatRecord[], fila: number, asiento: number): SeatRecord | undefined {
  return seats.find((seat) => seat.fila === fila && seat.asiento === asiento)
}

function clampAsiento(sectorId: string, seatsCount: number, asiento: number, wingHint: number): number {
  if (!isLateral(sectorId)) return THREE.MathUtils.clamp(asiento, 1, seatsCount)
  const half = seatsCount / 2
  if (wingHint < 0 || asiento <= half) return THREE.MathUtils.clamp(asiento, 1, half)
  return THREE.MathUtils.clamp(asiento, half + 1, seatsCount)
}

export function clampStand(
  sectorSeats: SeatRecord[],
  sectorId: string,
  fila: number,
  asiento: number,
  wingHint: number,
): { fila: number; asiento: number } {
  const rows = sectorSeats.reduce((max, seat) => Math.max(max, seat.fila), 1)
  const count = sectorSeats.reduce((max, seat) => Math.max(max, seat.asiento), 1)
  return {
    fila: THREE.MathUtils.clamp(fila, 1, rows),
    asiento: clampAsiento(sectorId, count, asiento, wingHint),
  }
}

export function sampleStandPose(
  sectorSeats: SeatRecord[],
  sectorId: string,
  fila: number,
  asiento: number,
  wingHint: number,
): StandPose | null {
  if (sectorSeats.length === 0) return null
  const clamped = clampStand(sectorSeats, sectorId, fila, asiento, wingHint)
  const f0 = Math.floor(clamped.fila)
  const f1 = Math.min(f0 + 1, sectorSeats.reduce((max, seat) => Math.max(max, seat.fila), 1))
  const a0 = Math.floor(clamped.asiento)
  const a1 = clampAsiento(
    sectorId,
    sectorSeats.reduce((max, seat) => Math.max(max, seat.asiento), 1),
    a0 + 1,
    wingHint,
  )
  const s00 = seatAt(sectorSeats, f0, a0) ?? sectorSeats[0]
  const s10 = seatAt(sectorSeats, f1, a0) ?? s00
  const s01 = seatAt(sectorSeats, f0, a1) ?? s00
  const s11 = seatAt(sectorSeats, f1, a1) ?? s10
  const tf = clamped.fila - f0
  const ta = clamped.asiento - a0
  const p0 = standingEye(s00).lerp(standingEye(s01), ta)
  const p1 = standingEye(s10).lerp(standingEye(s11), ta)
  const position = p0.lerp(p1, tf)
  const nearest = nearestSeat(sectorSeats, position) ?? s00
  return { fila: clamped.fila, asiento: clamped.asiento, position, nearest }
}

export function nearestSeat(sectorSeats: SeatRecord[], position: THREE.Vector3): SeatRecord | null {
  let best: SeatRecord | null = null
  let bestDist = Infinity
  for (const seat of sectorSeats) {
    const dx = seat.eye.x - position.x
    const dz = seat.eye.z - position.z
    const dist = dx * dx + dz * dz
    if (dist < bestDist) {
      best = seat
      bestDist = dist
    }
  }
  return best
}

export function wingHintFor(seat: SeatRecord): number {
  if (!isLateral(seat.sectorId)) return 0
  return pitchOf(seat).u < 0 ? -1 : 1
}
