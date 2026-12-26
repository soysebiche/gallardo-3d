import * as THREE from 'three'
import { HALF_L, pitchToWorld, worldToPitch } from './frame'
import type { SeatRecord } from './world'

export type OccupancyLevel = 'vacio' | 'medio' | 'lleno'

export const SEATED_SPECTATOR_HEIGHT = 1.2
export const STANDING_SPECTATOR_HEIGHT = 1.72
export const CROWD_CLEARANCE_RADIUS = 0.9

const CELESTE = 0x00a8e8
const WHITE = 0xf4fbff
const CAPSULE_RADIUS = 0.22
const CAPSULE_LENGTH = 0.68
const CAPSULE_HEIGHT = CAPSULE_LENGTH + CAPSULE_RADIUS * 2

export interface CrowdHandles {
  group: THREE.Group
  flags: THREE.Mesh[]
  setOccupancy: (level: OccupancyLevel) => void
  setStanding: (standing: boolean) => void
  setClearance: (camera: THREE.Vector3 | null, seatId: string | null) => void
  getOccupancy: () => OccupancyLevel
  isStanding: () => boolean
  occupiedCount: () => number
}

interface CrowdSlot {
  seat: SeatRecord
  rank: number
  heightJitter: number
  color: THREE.Color
}

function hash01(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967296
}

function isPalco(sectorId: string): boolean {
  return sectorId === 'palco-platino' || sectorId === 'experienscia-platino'
}

export function treadHeight(seat: SeatRecord): number {
  return isPalco(seat.sectorId) ? seat.position.y : seat.position.y - 0.18
}

function occupancyThreshold(level: OccupancyLevel, seat: SeatRecord): number {
  if (level === 'vacio') return 0
  if (level === 'lleno') return 0.95
  if (seat.sectorId === 'popular-norte') return 0.62
  if (
    seat.sectorId === 'occidente-a'
    || seat.sectorId === 'occidente-b'
    || seat.sectorId === 'occidente-c'
    || seat.sectorId === 'occidente-d'
    || seat.sectorId === 'oriente-1955'
    || seat.sectorId === 'oriente-central'
  ) {
    return 0.56
  }
  if (seat.sectorId === 'occidente-lateral' || seat.sectorId === 'oriente-lateral') return 0.42
  return 0.5
}

function spectatorHeight(slot: CrowdSlot, standing: boolean): number {
  const base = standing ? STANDING_SPECTATOR_HEIGHT : SEATED_SPECTATOR_HEIGHT
  return base + slot.heightJitter
}

function facePitch(dummy: THREE.Object3D, seat: SeatRecord): void {
  const local = worldToPitch(seat.position.x, seat.position.z)
  const look = seat.tribuna === 'Popular'
    ? pitchToWorld(local.u - 6, local.v, seat.position.y)
    : seat.tribuna === 'Oriente'
      ? pitchToWorld(local.u, local.v - 6, seat.position.y)
      : pitchToWorld(local.u, local.v + 6, seat.position.y)
  dummy.rotation.set(0, Math.atan2(look.x - seat.position.x, look.z - seat.position.z), 0)
}

function addFlags(crowd: THREE.Group): THREE.Mesh[] {
  const flags: THREE.Mesh[] = []
  const flagMat = new THREE.MeshStandardMaterial({ color: CELESTE, side: THREE.DoubleSide, roughness: 0.5 })
  for (let i = 0; i < 6; i++) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 }),
    )
    const u = HALF_L + 4.6 + 2.4 + (i % 3) * 1.4
    const v = -10 + i * 4.2
    pole.position.copy(pitchToWorld(u, v, 7.3))
    crowd.add(pole)
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.7, 6, 3), flagMat)
    cloth.position.copy(pitchToWorld(u + 0.55, v, 8.15))
    cloth.name = 'hincha-flag'
    crowd.add(cloth)
    flags.push(cloth)
  }
  return flags
}

export function buildCrowd(root: THREE.Group, seats: SeatRecord[]): CrowdHandles {
  const group = new THREE.Group()
  group.name = 'crowd'
  group.visible = false

  const slots: CrowdSlot[] = seats.map((seat, index) => ({
    seat,
    rank: hash01(`${seat.id}:occ`),
    heightJitter: (hash01(`${seat.id}:h`) - 0.5) * 0.12,
    color: new THREE.Color(index % 3 === 0 ? WHITE : index % 3 === 1 ? CELESTE : 0x7dd3fc),
  }))

  const geo = new THREE.CapsuleGeometry(CAPSULE_RADIUS, CAPSULE_LENGTH, 3, 6)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 })
  const mesh = new THREE.InstancedMesh(geo, mat, slots.length)
  mesh.castShadow = true
  mesh.frustumCulled = false
  const dummy = new THREE.Object3D()
  slots.forEach((slot, i) => mesh.setColorAt(i, slot.color))
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  group.add(mesh)
  const flags = addFlags(group)
  root.add(group)

  let occupancy: OccupancyLevel = 'vacio'
  let standing = false
  let clearanceCam: THREE.Vector3 | null = null
  let clearanceSeatId: string | null = null
  let occupied = 0

  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)

  const rebuild = () => {
    occupied = 0
    const thresholdScale = occupancy
    slots.forEach((slot, i) => {
      const dx = clearanceCam ? slot.seat.position.x - clearanceCam.x : 0
      const dz = clearanceCam ? slot.seat.position.z - clearanceCam.z : 0
      const headY = slot.seat.position.y + 0.18 + (standing ? STANDING_SPECTATOR_HEIGHT : SEATED_SPECTATOR_HEIGHT)
      const headDistSq = clearanceCam
        ? dx * dx + dz * dz + (headY - clearanceCam.y) * (headY - clearanceCam.y)
        : Infinity
      const blocked = Boolean(
        (clearanceSeatId && slot.seat.id === clearanceSeatId)
        || (clearanceCam && dx * dx + dz * dz < CROWD_CLEARANCE_RADIUS * CROWD_CLEARANCE_RADIUS)
        || headDistSq < 0.62 * 0.62,
      )
      const present = !blocked && slot.rank < occupancyThreshold(thresholdScale, slot.seat)
      if (!present) {
        mesh.setMatrixAt(i, hidden)
        return
      }
      occupied += 1
      const height = spectatorHeight(slot, standing)
      // Sit the figure on the seat cushion so the GLB seat backs do not swallow the body.
      const feet = slot.seat.position.y + 0.18
      dummy.position.set(slot.seat.position.x, feet + height * 0.5, slot.seat.position.z)
      dummy.scale.set(1, height / CAPSULE_HEIGHT, 1)
      facePitch(dummy, slot.seat)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    group.visible = occupancy !== 'vacio'
    flags.forEach((flag) => {
      flag.visible = occupancy !== 'vacio'
    })
  }

  rebuild()

  return {
    group,
    flags,
    setOccupancy: (level) => {
      if (occupancy === level) return
      occupancy = level
      rebuild()
    },
    setStanding: (next) => {
      if (standing === next) return
      standing = next
      rebuild()
    },
    setClearance: (camera, seatId) => {
      const sameSeat = clearanceSeatId === seatId
      const sameCam = (!clearanceCam && !camera)
        || (clearanceCam && camera && clearanceCam.distanceToSquared(camera) < 0.04)
      if (sameSeat && sameCam) return
      clearanceCam = camera ? camera.clone() : null
      clearanceSeatId = seatId
      rebuild()
    },
    getOccupancy: () => occupancy,
    isStanding: () => standing,
    occupiedCount: () => occupied,
  }
}
