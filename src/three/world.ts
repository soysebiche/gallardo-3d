import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { SECTORS, SPONSORS, type SectorDef } from '../data/catalog'
import { ESE, HALF_L, HALF_W, pitchToWorld, yawFromPitch } from './frame'
import {
  applyPbr,
  apronMaps,
  asphaltMaps,
  canvasTexture,
  concreteMaps,
  crestTexture,
  grassMaps,
  ledSponsorTexture,
  netTexture,
  pitchMarkingTexture,
  sponsorTexture,
  tacticalBoardTexture,
  technicalAreaTexture,
  tunnelStripeTexture,
  waterBump,
} from './textures'
import { buildMemorial, type MemorialHandles } from './memorial'
import { buildUrbanContext } from './urban'

export interface SeatRecord {
  id: string
  sectorId: string
  tribuna: string
  sector: string
  fila: number
  asiento: number
  position: THREE.Vector3
  eye: THREE.Vector3
}

export interface WorldHandles {
  root: THREE.Group
  occluders: THREE.Object3D[]
  seats: SeatRecord[]
  seatMesh: THREE.InstancedMesh
  water: THREE.Mesh
  waterUniforms: { uTime: { value: number } }
  floodPositions: THREE.Vector3[]
  floodLamps: THREE.MeshStandardMaterial[]
  satelliteAnisotropy: (value: number) => void
  highlight: THREE.Mesh
  crowd: THREE.Group
  flags: THREE.Mesh[]
  ledBoards: Array<{ material: THREE.MeshStandardMaterial; index: number }>
  scoreboard: THREE.MeshStandardMaterial | null
  interiorBlockers: THREE.Object3D[]
  interiors: THREE.Group
  memorial: MemorialHandles
  pitch: THREE.MeshStandardMaterial
  attachModel: (model: THREE.Object3D) => void
}

const CELESTE = 0x00a8e8
const WHITE = 0xf4fbff

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  u: number,
  v: number,
  y: number,
  cast = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), material)
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.rotation.y = yawFromPitch()
  mesh.castShadow = cast
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function placeFacing(
  mesh: THREE.Object3D,
  u: number,
  v: number,
  y: number,
  face: 'nne' | 'ssw' | 'ese' | 'wnw',
): void {
  mesh.position.copy(pitchToWorld(u, v, y))
  const yaw = yawFromPitch()
  if (face === 'nne') mesh.rotation.y = yaw
  if (face === 'ssw') mesh.rotation.y = yaw + Math.PI
  if (face === 'ese') mesh.rotation.y = yaw - Math.PI / 2
  if (face === 'wnw') mesh.rotation.y = yaw + Math.PI / 2
}

function PITCH_L(): number {
  return 107.69
}
function PITCH_W(): number {
  return 72.77
}

function pitchQuad(length: number, width: number, y: number): THREE.BufferGeometry {
  const hl = length / 2
  const hw = width / 2
  const corners = [
    pitchToWorld(-hl, -hw, y),
    pitchToWorld(-hl, hw, y),
    pitchToWorld(hl, hw, y),
    pitchToWorld(hl, -hw, y),
  ]
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([
    corners[0].x, corners[0].y, corners[0].z,
    corners[1].x, corners[1].y, corners[1].z,
    corners[2].x, corners[2].y, corners[2].z,
    corners[3].x, corners[3].y, corners[3].z,
  ], 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2))
  geo.setIndex([0, 1, 2, 0, 2, 3])
  geo.computeVertexNormals()
  return geo
}

function buildPitch(root: THREE.Group): THREE.MeshStandardMaterial {
  const material = applyPbr(grassMaps(), {
    roughness: 0.9,
    metalness: 0,
    bumpScale: 0.045,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const grass = new THREE.Mesh(
    pitchQuad(PITCH_L(), PITCH_W(), 0.06),
    material,
  )
  grass.name = 'Pitch'
  grass.receiveShadow = true
  root.add(grass)

  const markings = new THREE.Mesh(
    pitchQuad(PITCH_L(), PITCH_W(), 0.09),
    new THREE.MeshStandardMaterial({
      map: pitchMarkingTexture(),
      transparent: true,
      alphaTest: 0.18,
      roughness: 0.82,
      metalness: 0,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
  markings.name = 'Pitch_Markings'
  markings.receiveShadow = true
  root.add(markings)

  const apron = new THREE.Mesh(
    pitchQuad(PITCH_L() + 12, PITCH_W() + 12, 0.02),
    applyPbr(apronMaps(), {
      roughness: 0.95,
      metalness: 0,
      bumpScale: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  )
  apron.name = 'Pitch_Apron'
  apron.receiveShadow = true
  root.add(apron)

  for (const goalU of [HALF_L, -HALF_L]) addGoal(root, goalU)

  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      const flag = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 1.55, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }),
      )
      flag.position.copy(pitchToWorld(su * HALF_L, sv * HALF_W, 0.78))
      root.add(flag)
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.52, 0.32),
        new THREE.MeshStandardMaterial({
          map: canvasTexture((ctx, w, h) => {
            ctx.fillStyle = '#00A8E8'
            ctx.fillRect(0, 0, w, h)
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, h * 0.38, w, h * 0.24)
          }, 128, 80),
          side: THREE.DoubleSide,
          roughness: 0.5,
        }),
      )
      cloth.position.copy(pitchToWorld(su * HALF_L + su * 0.22, sv * HALF_W, 1.38))
      cloth.rotation.y = yawFromPitch()
      root.add(cloth)
    }
  }

  addTechnicalArea(root)
  return material
}

function addGoal(root: THREE.Group, goalU: number): void {
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.32, metalness: 0.08 })
  const dir = goalU > 0 ? 1 : -1
  const zPost = 3.66
  for (const v of [-zPost, zPost]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 10), postMat)
    post.position.copy(pitchToWorld(goalU, v, 1.22))
    post.castShadow = true
    root.add(post)
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.32, 10), postMat)
  bar.position.copy(pitchToWorld(goalU, 0, 2.44))
  bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ESE.x, 0, ESE.y))
  root.add(bar)

  const netMat = new THREE.MeshStandardMaterial({
    map: netTexture(),
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.7,
    alphaTest: 0.18,
  })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44), netMat)
  back.position.copy(pitchToWorld(goalU + dir * 1.7, 0, 1.18))
  back.rotation.y = yawFromPitch() + Math.PI / 2
  root.add(back)
  const top = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 1.7), netMat)
  top.position.copy(pitchToWorld(goalU + dir * 0.85, 0, 2.42))
  top.rotation.x = -Math.PI / 2
  top.rotation.z = -yawFromPitch()
  root.add(top)
  for (const v of [-zPost, zPost]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.44), netMat)
    side.position.copy(pitchToWorld(goalU + dir * 0.85, v, 1.18))
    side.rotation.y = yawFromPitch()
    root.add(side)
  }
}

function addTechnicalArea(root: THREE.Group): void {
  const chalk = new THREE.MeshStandardMaterial({
    map: technicalAreaTexture(),
    transparent: true,
    opacity: 0.95,
    roughness: 0.9,
    depthWrite: false,
  })
  for (const u of [-12.2, 12.2]) {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 3.6), chalk)
    box.rotation.x = -Math.PI / 2
    box.rotation.z = -yawFromPitch()
    box.position.copy(pitchToWorld(u, -HALF_W - 1.55, 0.05))
    root.add(box)
  }
  addBox(root, 1.7, 0.08, 0.7, new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.45 }), 0, -HALF_W - 2.15, 0.78, false)
  addBox(root, 0.08, 0.74, 0.08, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }), -0.7, -HALF_W - 2.15, 0.38, false)
  addBox(root, 0.08, 0.74, 0.08, new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 }), 0.7, -HALF_W - 2.15, 0.38, false)
  const tableSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 0.22),
    new THREE.MeshStandardMaterial({ map: sponsorTexture('4º ÁRBITRO', '#0f172a', '#f8fafc'), roughness: 0.4 }),
  )
  placeFacing(tableSign, 0, -HALF_W - 2.52, 0.86, 'ese')
  root.add(tableSign)
}

function buildSponsors(root: THREE.Group): Array<{ material: THREE.MeshStandardMaterial; index: number }> {
  const boards: Array<{ u: number; v: number; face: 'nne' | 'ssw' | 'ese' | 'wnw' }> = []
  for (let i = 0; i < 12; i++) {
    const u = -HALF_L + 6 + i * ((PITCH_L() - 12) / 11)
    boards.push({ u, v: -HALF_W - 1.22, face: 'ese' })
    boards.push({ u, v: HALF_W + 1.22, face: 'wnw' })
  }
  for (let i = 0; i < 6; i++) {
    const v = -HALF_W + 8 + i * ((PITCH_W() - 16) / 5)
    boards.push({ u: -HALF_L - 1.28, v, face: 'nne' })
    boards.push({ u: HALF_L + 1.28, v, face: 'ssw' })
  }
  const ledBoards: Array<{ material: THREE.MeshStandardMaterial; index: number }> = []
  boards.forEach((b, i) => {
    const sponsor = SPONSORS[i % SPONSORS.length]
    const material = new THREE.MeshStandardMaterial({
      map: ledSponsorTexture(sponsor),
      emissive: 0x123044,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 0.95), material)
    placeFacing(mesh, b.u, b.v, 0.58, b.face)
    root.add(mesh)
    const alongTouchline = b.face === 'ese' || b.face === 'wnw'
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(alongTouchline ? 0.1 : 6.62, 1.02, alongTouchline ? 6.62 : 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.45, metalness: 0.2 }),
    )
    const back = b.face === 'ese' ? -0.08 : b.face === 'wnw' ? 0.08 : 0
    const backU = b.face === 'nne' ? -0.08 : b.face === 'ssw' ? 0.08 : 0
    housing.position.copy(pitchToWorld(b.u + backU, b.v + back, 0.56))
    housing.rotation.y = yawFromPitch()
    root.add(housing)
    material.emissiveIntensity = 0.42
    ledBoards.push({ material, index: i })
  })
  return ledBoards
}

export const OCC_IN = -40.8
export const OCC_TREAD = 0.86
export const OCC_RISE = 0.41
export const OCC_BASE = 0.62
export const OCC_STAIRS = [-46, -36, -26, -15, -5, 5, 15, 26, 36, 46]
export const ORI_IN = 40.6
export const ORI_TREAD = 0.86
export const ORI_RISE = 0.39
export const ORI_BASE = 0.55
export const ORI_STAIRS = [-44, -33, -22, -11, 0, 11, 22, 33, 44]
export const PN_IN = HALF_L + 4.6
export const PN_TREAD = 0.8
export const PN_RISE = 0.38
export const PN_BASE = 0.6
export const PN_STAIRS = [-25, -15, -5, 5, 15, 25]

function avoidAisles(u: number, aisles: number[], gap = 0.85): number {
  for (const aisle of aisles) {
    if (Math.abs(u - aisle) < gap) return u + (u >= aisle ? gap : -gap)
  }
  return u
}

function bowlSeat(inner: number, sign: number, row: number, tread: number, rise: number, base: number): { depth: number; y: number } {
  return {
    depth: inner + sign * (row + 0.55) * tread,
    y: base + row * rise + 0.18,
  }
}

function sectorBand(sector: SectorDef): { u0: number; u1: number; row0: number; rows: number } | null {
  switch (sector.id) {
    case 'occidente-lateral':
      return { u0: -50, u1: 50, row0: 0, rows: sector.rows }
    case 'occidente-a':
      return { u0: 16, u1: 33, row0: 0, rows: sector.rows }
    case 'occidente-b':
      return { u0: 0, u1: 16, row0: 0, rows: sector.rows }
    case 'occidente-c':
      return { u0: -16, u1: 0, row0: 0, rows: sector.rows }
    case 'occidente-d':
      return { u0: -33, u1: -16, row0: 0, rows: sector.rows }
    case 'occidente-vip':
      return { u0: -22, u1: 22, row0: 10, rows: sector.rows }
    case 'occidente-conadis':
      return { u0: -8, u1: 8, row0: 0, rows: 1 }
    case 'oriente-1955':
      return { u0: -30, u1: 30, row0: 5, rows: sector.rows }
    case 'oriente-central':
      return { u0: -30, u1: 30, row0: 0, rows: sector.rows }
    case 'oriente-lateral':
      return { u0: -50, u1: 50, row0: 0, rows: sector.rows }
    default:
      return null
  }
}

function buildSeats(root: THREE.Group): { seats: SeatRecord[]; mesh: THREE.InstancedMesh; highlight: THREE.Mesh } {
  const seats: SeatRecord[] = []
  const pushSeat = (sector: SectorDef, fila: number, asiento: number, u: number, v: number, y: number) => {
    const position = pitchToWorld(u, v, y)
    const eye = position.clone().add(new THREE.Vector3(0, 1.22, 0))
    if (sector.tribuna === 'Occidente') {
      eye.copy(pitchToWorld(u, v + 1.35, y + 1.42))
    } else if (sector.tribuna === 'Popular') {
      eye.copy(pitchToWorld(u - 0.35, v, y + 1.12))
    } else {
      eye.copy(pitchToWorld(u, v - 0.35, y + 1.12))
    }
    seats.push({
      id: `${sector.id}-${fila}-${asiento}`,
      sectorId: sector.id,
      tribuna: sector.tribuna,
      sector: sector.name,
      fila,
      asiento,
      position,
      eye,
    })
  }

  for (const sector of SECTORS) {
    if (sector.closed) continue
    if (sector.id === 'popular-norte') {
      for (let fila = 1; fila <= sector.rows; fila++) {
        const row = Math.min(12, fila - 1)
        const seat = bowlSeat(PN_IN, 1, row, PN_TREAD, PN_RISE, PN_BASE)
        for (let asiento = 1; asiento <= sector.seats; asiento++) {
          const v = avoidAisles(-((sector.seats - 1) * 0.52) / 2 + (asiento - 1) * 0.52, PN_STAIRS)
          pushSeat(sector, fila, asiento, seat.depth, v, seat.y)
        }
      }
      continue
    }
    if (sector.id === 'palco-platino' || sector.id === 'experienscia-platino') {
      const y = sector.id === 'palco-platino' ? 8.72 : 8.58
      const v = sector.id === 'palco-platino' ? -53.55 : -53.85
      for (let fila = 1; fila <= sector.rows; fila++) {
        for (let asiento = 1; asiento <= sector.seats; asiento++) {
          const span = sector.id === 'palco-platino' ? 46 : 34
          const u = -span / 2 + ((asiento - 0.5) / sector.seats) * span
          pushSeat(sector, fila, asiento, u, v - (fila - 1) * 0.55, y)
        }
      }
      continue
    }
    const band = sectorBand(sector)
    if (!band) continue
    const occidente = sector.tribuna === 'Occidente'
    const lateralOnly = sector.id === 'occidente-lateral' || sector.id === 'oriente-lateral'
    for (let fila = 1; fila <= band.rows; fila++) {
      const row = Math.min(occidente ? 15 : 12, band.row0 + fila - 1)
      const seat = occidente
        ? bowlSeat(OCC_IN, -1, row, OCC_TREAD, OCC_RISE, OCC_BASE)
        : bowlSeat(ORI_IN, 1, row, ORI_TREAD, ORI_RISE, ORI_BASE)
      const count = sector.seats
      for (let asiento = 1; asiento <= count; asiento++) {
        let u = band.u0 + ((asiento - 0.5) / count) * (band.u1 - band.u0)
        if (lateralOnly) {
          const half = count / 2
          if (asiento <= half) u = -50 + ((asiento - 0.5) / half) * 16
          else u = 34 + ((asiento - half - 0.5) / half) * 16
        }
        u = avoidAisles(u, occidente ? OCC_STAIRS : ORI_STAIRS)
        pushSeat(sector, fila, asiento, u, seat.depth, seat.y)
      }
    }
  }

  const geo = new THREE.BoxGeometry(0.46, 0.42, 0.48)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.48, metalness: 0.06 })
  const mesh = new THREE.InstancedMesh(geo, mat, seats.length)
  mesh.castShadow = true
  mesh.receiveShadow = true
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  seats.forEach((seat, i) => {
    dummy.position.copy(seat.position)
    dummy.rotation.y = yawFromPitch()
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    if (seat.tribuna === 'Occidente') {
      color.set(seat.fila <= 4 ? CELESTE : WHITE)
    } else if (seat.tribuna === 'Oriente') {
      color.set(CELESTE)
    } else {
      color.set(seat.fila > 8 ? 0x7dd3fc : CELESTE)
    }
    mesh.setColorAt(i, color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  mesh.visible = false
  root.add(mesh)

  const highlight = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.5, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xfff3bf, emissive: 0xf59e0b, emissiveIntensity: 0.7 }),
  )
  highlight.visible = false
  root.add(highlight)
  return { seats, mesh, highlight }
}

function buildCrowd(root: THREE.Group, seats: SeatRecord[]): { crowd: THREE.Group; flags: THREE.Mesh[] } {
  const crowd = new THREE.Group()
  crowd.name = 'crowd'
  crowd.visible = false
  const figures = seats.filter((_, i) => i % 2 === 0)
  const geo = new THREE.CapsuleGeometry(0.22, 0.68, 3, 6)
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.02 })
  const mesh = new THREE.InstancedMesh(geo, mat, figures.length)
  mesh.castShadow = true
  const dummy = new THREE.Object3D()
  const color = new THREE.Color()
  figures.forEach((seat, i) => {
    dummy.position.copy(seat.position).add(new THREE.Vector3(0, 0.74, 0))
    dummy.rotation.y = yawFromPitch()
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
    color.set(i % 3 === 0 ? WHITE : i % 3 === 1 ? CELESTE : 0x7dd3fc)
    mesh.setColorAt(i, color)
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  crowd.add(mesh)
  root.add(crowd)

  const flags: THREE.Mesh[] = []
  const flagMat = new THREE.MeshStandardMaterial({ color: CELESTE, side: THREE.DoubleSide, roughness: 0.5 })
  for (let i = 0; i < 6; i++) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 2.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4 }),
    )
    const u = PN_IN + 2.4 + (i % 3) * 1.4
    const v = -10 + i * 4.2
    pole.position.copy(pitchToWorld(u, v, 7.3))
    crowd.add(pole)
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.7, 6, 3), flagMat)
    cloth.position.copy(pitchToWorld(u + 0.55, v, 8.15))
    cloth.rotation.y = yawFromPitch()
    cloth.name = 'hincha-flag'
    crowd.add(cloth)
    flags.push(cloth)
  }
  return { crowd, flags }
}

function buildInteriors(root: THREE.Group): THREE.Group {
  const interiors = new THREE.Group()
  interiors.name = 'approx-interiors'
  interiors.visible = false
  root.add(interiors)
  root = interiors
  const wall = applyPbr(concreteMaps([231, 246, 252], true), { roughness: 0.68 })
  const floor = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.55 })
  const stripe = new THREE.MeshStandardMaterial({ map: tunnelStripeTexture(), roughness: 0.55 })
  const light = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xdbeafe, emissiveIntensity: 0.85, roughness: 0.3 })

  // Approximate interiors: the v2 GLB does not model vestuario/túnel, so these volumes stay labeled as such.
  addBox(root, 4.2, 0.12, 19.2, floor, 0, -48.6, 0.08, false)
  addBox(root, 0.18, 3.1, 19.2, stripe, -2.2, -48.6, 1.55, false)
  addBox(root, 0.18, 3.1, 19.2, stripe, 2.2, -48.6, 1.55, false)
  addBox(root, 4.4, 0.16, 19.2, wall, 0, -48.6, 3.15, false)
  for (let i = 0; i < 6; i++) {
    addBox(root, 0.18, 0.08, 2.4, light, 0, -41.4 - i * 2.6, 2.95, false)
  }
  const tunnelCrest = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshStandardMaterial({ map: crestTexture(), roughness: 0.45 }),
  )
  placeFacing(tunnelCrest, 0, -46.2, 2.15, 'ese')
  root.add(tunnelCrest)
  const tunnelSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.7),
    new THREE.MeshStandardMaterial({ map: sponsorTexture('SALIDA AL CAMPO', '#00A8E8', '#ffffff') }),
  )
  placeFacing(tunnelSign, 0, -40.4, 2.5, 'ese')
  root.add(tunnelSign)

  addBox(root, 14, 0.12, 8.4, floor, 0, -64.2, 0.08, false)
  addBox(root, 14.2, 3.4, 0.2, wall, 0, -68.3, 1.7, false)
  addBox(root, 0.2, 3.4, 8.4, wall, -7.1, -64.2, 1.7, false)
  addBox(root, 0.2, 3.4, 8.4, wall, 7.1, -64.2, 1.7, false)
  addBox(root, 14.2, 0.16, 8.4, stripe, 0, -64.2, 3.4, false)
  for (let i = 0; i < 8; i++) {
    const u = -5.6 + i * 1.6
    addBox(root, 1.2, 2.1, 0.55, new THREE.MeshStandardMaterial({ color: i % 2 ? WHITE : CELESTE, roughness: 0.42 }), u, -67.4, 1.15, false)
    addBox(root, 0.9, 0.08, 0.08, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.3 }), u, -67.08, 1.35, false)
  }
  addBox(root, 6.5, 0.45, 1.1, new THREE.MeshStandardMaterial({ color: 0x155e75, roughness: 0.5 }), 0, -64.0, 0.4, false)
  addBox(root, 6.5, 0.12, 0.42, new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.48 }), 0, -63.35, 0.68, false)
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.7),
    new THREE.MeshStandardMaterial({ map: tacticalBoardTexture(), roughness: 0.4 }),
  )
  placeFacing(board, 5.4, -68.05, 2.05, 'ese')
  root.add(board)
  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshStandardMaterial({ map: crestTexture(), roughness: 0.45 }),
  )
  placeFacing(crest, 0, -68.1, 2.1, 'ese')
  root.add(crest)
  return interiors
}

function ribbon(
  points: number[][],
  width: number,
  y: number,
  material: THREE.Material,
  root: THREE.Group,
): void {
  if (points.length < 2) return
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  let dist = 0
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(points.length - 1, i + 1)]
    const dx = next[0] - prev[0]
    const dz = next[1] - prev[1]
    const len = Math.hypot(dx, dz) || 1
    const nx = (-dz / len) * (width / 2)
    const nz = (dx / len) * (width / 2)
    if (i > 0) dist += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    positions.push(points[i][0] + nx, y, points[i][1] + nz, points[i][0] - nx, y, points[i][1] - nz)
    uvs.push(0, dist / 18, 1, dist / 18)
    if (i < points.length - 1) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  mesh.receiveShadow = true
  root.add(mesh)
}

function buildSurroundings(root: THREE.Group): {
  water: THREE.Mesh
  uniforms: { uTime: { value: number } }
  satelliteAnisotropy: (value: number) => void
} {
  const satellite = buildUrbanContext(root)

  const riverShape = new THREE.Shape()
  geometry.rioWater.forEach((p, i) => {
    if (i === 0) riverShape.moveTo(p[0], -p[1])
    else riverShape.lineTo(p[0], -p[1])
  })
  const uniforms = { uTime: { value: 0 } }
  const bump = waterBump()
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uBump: { value: bump },
    },
    transparent: false,
    fog: false,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.08 + uTime * 1.4) * 0.1 + cos(p.y * 0.07 + uTime) * 0.06;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        vNormalW = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform sampler2D uBump;
      void main() {
        float n = texture2D(uBump, vUv * 6.0 + vec2(uTime * 0.025, uTime * 0.018)).r;
        float n2 = texture2D(uBump, vUv * 11.0 - vec2(uTime * 0.03, uTime * 0.012)).g;
        float wave = sin(vWorld.x * 0.18 + uTime * 1.5) * 0.5 + 0.5;
        vec3 deep = vec3(0.10, 0.20, 0.19);
        vec3 shallow = vec3(0.16, 0.28, 0.26);
        vec3 silt = vec3(0.12, 0.14, 0.12);
        vec3 col = mix(deep, shallow, wave * 0.22 + n * 0.18);
        col = mix(col, silt, n2 * 0.16);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 nrm = normalize(vec3((n - 0.5) * 0.42, 1.0, (n2 - 0.5) * 0.42));
        float fres = pow(1.0 - max(dot(viewDir, nrm), 0.0), 3.2);
        vec3 sky = vec3(0.18, 0.24, 0.26);
        col = mix(col, sky, fres * 0.12);
        float spec = pow(max(dot(reflect(-viewDir, nrm), normalize(vec3(0.3, 0.8, 0.2))), 0.0), 64.0);
        col += spec * 0.08;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const water = new THREE.Mesh(new THREE.ShapeGeometry(riverShape), waterMat)
  water.rotation.x = -Math.PI / 2
  water.position.y = -18.46
  water.renderOrder = 1
  root.add(water)

  const canyonFill = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 280),
    new THREE.MeshStandardMaterial({
      color: 0x2a4540,
      roughness: 0.24,
      metalness: 0.08,
      envMapIntensity: 0.7,
    }),
  )
  canyonFill.rotation.x = -Math.PI / 2
  canyonFill.position.set(-20, -18.74, 120)
  canyonFill.name = 'Canyon_River_Fill'
  canyonFill.receiveShadow = true
  root.add(canyonFill)

  const asphalt = applyPbr(asphaltMaps(), { roughness: 0.9, bumpScale: 0.05 })
  geometry.lineaAmarilla.forEach((way) => {
    if (way.bridge) ribbon(way.pts, 12, 4.2, asphalt, root)
  })

  return { water, uniforms, satelliteAnisotropy: satellite.setAnisotropy }
}

function floodlightHeads(): THREE.Vector3[] {
  return [
    new THREE.Vector3(-83.971, 37.6, 23.926),
    new THREE.Vector3(18.617, 37.6, 83.196),
    new THREE.Vector3(-16.363, 37.6, -91.12),
    new THREE.Vector3(86.89, 37.6, -34.914),
  ]
}

export function buildWorld(): WorldHandles {
  const root = new THREE.Group()
  const occluders: THREE.Object3D[] = []
  const interiorBlockers: THREE.Object3D[] = []

  const pitch = buildPitch(root)
  const ledBoards = buildSponsors(root)
  const interiors = buildInteriors(root)

  const { seats, mesh, highlight } = buildSeats(root)
  const { crowd, flags } = buildCrowd(root, seats)
  const surroundings = buildSurroundings(root)
  const memorial = buildMemorial()
  root.add(memorial.root)
  const floodPositions = floodlightHeads()

  const handles: WorldHandles = {
    root,
    occluders,
    seats,
    seatMesh: mesh,
    water: surroundings.water,
    waterUniforms: surroundings.uniforms,
    floodPositions,
    floodLamps: [],
    satelliteAnisotropy: surroundings.satelliteAnisotropy,
    highlight,
    crowd,
    flags,
    ledBoards,
    scoreboard: null,
    interiorBlockers,
    interiors,
    memorial,
    pitch,
    attachModel: (model) => {
      root.add(model)
      model.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        if (obj.name === 'Rio_Rimac_Bed' || mats.some((material) => material.name === 'Rio_Bed_Stone')) {
          obj.material = new THREE.MeshStandardMaterial({
            color: 0x24362e,
            roughness: 0.28,
            metalness: 0.06,
          })
          obj.visible = true
          return
        }
        if (!mats.some((material) => material.name === 'Rio_Water')) return
        obj.material = surroundings.water.material
        obj.visible = true
        obj.renderOrder = 2
      })
    },
  }

  return handles
}
