import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HALF_L, pitchToWorld, worldToPitch } from './frame'
import type { SeatRecord } from './world'

export type OccupancyLevel = 'vacio' | 'medio' | 'lleno'

export const SEATED_SPECTATOR_HEIGHT = 1.2
export const STANDING_SPECTATOR_HEIGHT = 1.72
export const CROWD_CLEARANCE_RADIUS = 0.9

const CELESTE = 0x00a8e8
const DEG = Math.PI / 180

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0xb07a4a, 0xa86b3c, 0x8d5524, 0x6b3f24, 0xd4a574]
const HAIR_TONES = [0x1a120c, 0x2a1c12, 0x0d0d0d, 0x3b2416, 0x24180f]
const GRAY_HAIR = 0x9ca3af
const CAP_TONES = [0x00a8e8, 0x29b6f6, 0x0b3b75]
const CELESTE_KITS = [0x00a8e8, 0x29b6f6, 0x38bdf8]
const WHITE_KITS = [0xf4fbff, 0xe2e8f0]
const NAVY_KITS = [0x0b3b75, 0x1e293b]
const CASUAL_KITS = [0x334155, 0x1f2937, 0x111827]
const PANTS_TONES = [0x1e293b, 0x0f172a, 0x1e3a5f, 0x3f3f46, 0x44403c, 0x57534e]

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
  shoulder: number
  yawJitter: number
  skin: THREE.Color
  hair: THREE.Color
  kit: THREE.Color
  pants: THREE.Color
  sleevesMatchKit: boolean
  cheer: number
  seatedArm: number
}

function hash01(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) / 4294967296
}

function pick<T>(items: readonly T[], t: number): T {
  return items[Math.min(items.length - 1, Math.floor(t * items.length))]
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

function kitColor(seatId: string): { color: THREE.Color; sleevesMatchKit: boolean } {
  const roll = hash01(`${seatId}:kit`)
  if (roll < 0.55) return { color: new THREE.Color(pick(CELESTE_KITS, hash01(`${seatId}:kitv`))), sleevesMatchKit: false }
  if (roll < 0.75) return { color: new THREE.Color(pick(WHITE_KITS, hash01(`${seatId}:kitv`))), sleevesMatchKit: false }
  if (roll < 0.9) return { color: new THREE.Color(pick(NAVY_KITS, hash01(`${seatId}:kitv`))), sleevesMatchKit: true }
  return { color: new THREE.Color(pick(CASUAL_KITS, hash01(`${seatId}:kitv`))), sleevesMatchKit: hash01(`${seatId}:sleeve`) > 0.45 }
}

function hairOrCap(seatId: string): THREE.Color {
  if (hash01(`${seatId}:cap`) < 0.18) return new THREE.Color(pick(CAP_TONES, hash01(`${seatId}:capv`)))
  if (hash01(`${seatId}:gray`) > 0.93) return new THREE.Color(GRAY_HAIR)
  return new THREE.Color(pick(HAIR_TONES, hash01(`${seatId}:hair`)))
}

function facePitchYaw(seat: SeatRecord): number {
  const local = worldToPitch(seat.position.x, seat.position.z)
  const look = seat.tribuna === 'Popular'
    ? pitchToWorld(local.u - 6, local.v, seat.position.y)
    : seat.tribuna === 'Oriente'
      ? pitchToWorld(local.u, local.v - 6, seat.position.y)
      : pitchToWorld(local.u, local.v + 6, seat.position.y)
  return Math.atan2(look.x - seat.position.x, look.z - seat.position.z)
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  parts.forEach((part) => part.dispose())
  if (!merged) throw new Error('No se pudo unir la geometría del público')
  return merged
}

function torsoGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.118, -0.23),
    new THREE.Vector2(0.132, -0.12),
    new THREE.Vector2(0.148, 0.02),
    new THREE.Vector2(0.168, 0.14),
    new THREE.Vector2(0.142, 0.23),
  ]
  const geo = new THREE.LatheGeometry(profile, 8)
  geo.scale(1.08, 1, 0.74)
  return geo
}

function hairGeometry(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(0.112, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58)
}

function armGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CapsuleGeometry(0.04, 0.26, 2, 5)
  geo.translate(0, -(0.13 + 0.04), 0)
  return geo
}

function standingLegsGeometry(): THREE.BufferGeometry {
  const left = new THREE.CapsuleGeometry(0.052, 0.74, 2, 5)
  left.translate(-0.085, 0.422, 0)
  const right = new THREE.CapsuleGeometry(0.052, 0.74, 2, 5)
  right.translate(0.085, 0.422, 0)
  return mergeParts([left, right])
}

function seatedLegsGeometry(): THREE.BufferGeometry {
  const thighL = new THREE.CapsuleGeometry(0.055, 0.26, 2, 5)
  thighL.rotateX(Math.PI / 2)
  thighL.translate(-0.085, 0.5, 0.16)
  const shinL = new THREE.CapsuleGeometry(0.048, 0.3, 2, 5)
  shinL.translate(-0.085, 0.22, 0.32)
  const thighR = new THREE.CapsuleGeometry(0.055, 0.26, 2, 5)
  thighR.rotateX(Math.PI / 2)
  thighR.translate(0.085, 0.5, 0.16)
  const shinR = new THREE.CapsuleGeometry(0.048, 0.3, 2, 5)
  shinR.translate(0.085, 0.22, 0.32)
  return mergeParts([thighL, shinL, thighR, shinR])
}

function makeCrowdMesh(geo: THREE.BufferGeometry, count: number, roughness: number): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness, metalness: 0.02 })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  mesh.castShadow = true
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return mesh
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

  const slots: CrowdSlot[] = seats.map((seat) => {
    const kit = kitColor(seat.id)
    return {
      seat,
      rank: hash01(`${seat.id}:occ`),
      heightJitter: (hash01(`${seat.id}:h`) - 0.5) * 0.16,
      shoulder: 0.92 + hash01(`${seat.id}:w`) * 0.18,
      yawJitter: (hash01(`${seat.id}:yaw`) - 0.5) * 24 * DEG,
      skin: new THREE.Color(pick(SKIN_TONES, hash01(`${seat.id}:skin`))),
      hair: hairOrCap(seat.id),
      kit: kit.color,
      pants: new THREE.Color(pick(PANTS_TONES, hash01(`${seat.id}:pants`))),
      sleevesMatchKit: kit.sleevesMatchKit,
      cheer: hash01(`${seat.id}:cheer`),
      seatedArm: hash01(`${seat.id}:arm`),
    }
  })

  const heads = makeCrowdMesh(new THREE.SphereGeometry(0.105, 8, 6), slots.length, 0.58)
  const hair = makeCrowdMesh(hairGeometry(), slots.length, 0.7)
  const torsos = makeCrowdMesh(torsoGeometry(), slots.length, 0.62)
  const arms = makeCrowdMesh(armGeometry(), slots.length * 2, 0.6)
  const standingLegs = standingLegsGeometry()
  const seatedLegs = seatedLegsGeometry()
  const legs = makeCrowdMesh(seatedLegs, slots.length, 0.68)
  heads.name = 'crowd-heads'
  hair.name = 'crowd-hair'
  torsos.name = 'crowd-torsos'
  arms.name = 'crowd-arms'
  legs.name = 'crowd-legs'

  slots.forEach((slot, i) => {
    heads.setColorAt(i, slot.skin)
    hair.setColorAt(i, slot.hair)
    torsos.setColorAt(i, slot.kit)
    legs.setColorAt(i, slot.pants)
    const armColor = slot.sleevesMatchKit ? slot.kit : slot.skin
    arms.setColorAt(i * 2, armColor)
    arms.setColorAt(i * 2 + 1, armColor)
  })
  ;[heads, hair, torsos, arms, legs].forEach((mesh) => {
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    group.add(mesh)
  })

  const flags = addFlags(group)
  root.add(group)

  let occupancy: OccupancyLevel = 'vacio'
  let standing = false
  let clearanceCam: THREE.Vector3 | null = null
  let clearanceSeatId: string | null = null
  let occupied = 0

  const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
  const rootDummy = new THREE.Object3D()
  const partDummy = new THREE.Object3D()
  const composed = new THREE.Matrix4()

  const setPart = (
    mesh: THREE.InstancedMesh,
    index: number,
    localPos: THREE.Vector3,
    localRot: THREE.Euler,
    localScale: THREE.Vector3,
  ) => {
    partDummy.position.copy(localPos)
    partDummy.rotation.copy(localRot)
    partDummy.scale.copy(localScale)
    partDummy.updateMatrix()
    composed.multiplyMatrices(rootDummy.matrix, partDummy.matrix)
    mesh.setMatrixAt(index, composed)
  }

  const hideFan = (index: number) => {
    heads.setMatrixAt(index, hidden)
    hair.setMatrixAt(index, hidden)
    torsos.setMatrixAt(index, hidden)
    legs.setMatrixAt(index, hidden)
    arms.setMatrixAt(index * 2, hidden)
    arms.setMatrixAt(index * 2 + 1, hidden)
  }

  const localPos = new THREE.Vector3()
  const localRot = new THREE.Euler()
  const localScale = new THREE.Vector3()
  const identityScale = new THREE.Vector3(1, 1, 1)

  const poseArm = (index: number, side: -1 | 1, slot: CrowdSlot, isStanding: boolean) => {
    const shoulderX = side * 0.175 * slot.shoulder
    const shoulderY = isStanding ? 1.4 : 0.9
    localPos.set(shoulderX, shoulderY, 0.02)
    if (isStanding) {
      if (slot.cheer < 0.35) {
        const both = slot.cheer < 0.18
        const raise = both || (slot.cheer < 0.26 ? side < 0 : side > 0)
        if (raise) {
          localRot.set(-2.55 - slot.seatedArm * 0.35, 0, side * (0.18 + slot.cheer * 0.2))
        } else {
          localRot.set(0.18, 0, side * 0.12)
        }
      } else if (slot.cheer < 0.62) {
        localRot.set(0.95 + slot.seatedArm * 0.2, side * 0.15, side * -0.35)
      } else {
        localRot.set(0.12 + slot.seatedArm * 0.18, 0, side * 0.16)
      }
    } else if (slot.seatedArm < 0.45) {
      localRot.set(0.42 + slot.cheer * 0.18, 0, side * 0.08)
    } else {
      localRot.set(0.18, 0, side * (0.1 + slot.seatedArm * 0.08))
    }
    setPart(arms, index, localPos, localRot, identityScale)
  }

  const rebuild = () => {
    occupied = 0
    legs.geometry = standing ? standingLegs : seatedLegs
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
        hideFan(i)
        return
      }
      occupied += 1
      const height = spectatorHeight(slot, standing)
      const base = standing ? STANDING_SPECTATOR_HEIGHT : SEATED_SPECTATOR_HEIGHT
      const feet = slot.seat.position.y + 0.18
      rootDummy.position.set(slot.seat.position.x, feet, slot.seat.position.z)
      rootDummy.rotation.set(0, facePitchYaw(slot.seat) + slot.yawJitter, 0)
      rootDummy.scale.set(slot.shoulder, height / base, 1)
      rootDummy.updateMatrix()

      const headYLocal = standing ? 1.615 : 1.095
      localRot.set(0, 0, 0)
      localPos.set(0, headYLocal, 0.01)
      setPart(heads, i, localPos, localRot, identityScale)

      const cap = hash01(`${slot.seat.id}:cap`) < 0.18
      localPos.set(0, headYLocal + (cap ? 0.02 : 0.012), cap ? -0.01 : -0.012)
      localScale.set(cap ? 1.08 : 1.02, cap ? 0.92 : 0.78, cap ? 1.08 : 1.04)
      setPart(hair, i, localPos, localRot, localScale)

      localPos.set(0, standing ? 1.18 : 0.78, 0.01)
      localScale.set(1, standing ? 1.04 : 0.92, 1)
      setPart(torsos, i, localPos, localRot, localScale)

      localScale.copy(identityScale)
      localPos.set(0, 0, 0)
      setPart(legs, i, localPos, localRot, localScale)

      poseArm(i * 2, -1, slot, standing)
      poseArm(i * 2 + 1, 1, slot, standing)
    })
    ;[heads, hair, torsos, arms, legs].forEach((mesh) => {
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    })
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
