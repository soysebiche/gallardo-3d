import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { SECTORS, SPONSORS, type SectorDef } from '../data/catalog'
import { ESE, HALF_L, HALF_W, pitchToWorld, yawFromPitch } from './frame'
import {
  applyPbr,
  apronMaps,
  asphaltMaps,
  buildingMaps,
  canvasTexture,
  canopyTexture,
  concreteMaps,
  crestTexture,
  cristalBannerTexture,
  estadioSignTexture,
  facadeTexture,
  foliageTexture,
  gateSignTexture,
  grassMaps,
  ledSponsorTexture,
  netTexture,
  roofMaps,
  safetyNetTexture,
  scoreboardTexture,
  sponsorTexture,
  staticSponsorTexture,
  stoneMaps,
  tacticalBoardTexture,
  taludMaps,
  technicalAreaTexture,
  tunnelStripeTexture,
  waterBump,
  xtremoTexture,
} from './textures'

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
  highlight: THREE.Mesh
  crowd: THREE.Group
  flags: THREE.Mesh[]
  ledBoards: Array<{ material: THREE.MeshStandardMaterial; index: number }>
}

const CELESTE = 0x00a8e8
const WHITE = 0xf4fbff
const YELLOW = 0xf5c518
const RAIL = 0x123a5c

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

function buildPitch(root: THREE.Group): void {
  const grass = new THREE.Mesh(pitchQuad(PITCH_L(), PITCH_W(), 0.02), applyPbr(grassMaps(), { roughness: 0.9, metalness: 0, bumpScale: 0.045 }))
  grass.receiveShadow = true
  root.add(grass)

  const apron = new THREE.Mesh(
    pitchQuad(PITCH_L() + 12, PITCH_W() + 12, 0),
    applyPbr(apronMaps(), { roughness: 0.95, metalness: 0, bumpScale: 0.03 }),
  )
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

  addDugout(root, -12.2, -HALF_W - 2.55, true)
  addDugout(root, 12.2, -HALF_W - 2.55, false)
  addTechnicalArea(root)
  addRailings(root)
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

function addDugout(root: THREE.Group, u: number, v: number, home: boolean): void {
  const accent = home ? CELESTE : 0xe07a2f
  const frame = new THREE.MeshStandardMaterial({ color: 0xdbe7ee, metalness: 0.42, roughness: 0.32 })
  const canopy = new THREE.MeshStandardMaterial({
    map: canopyTexture(home ? 'rgba(0,168,232,0.55)' : 'rgba(224,122,47,0.55)'),
    color: home ? 0xbfe9fb : 0xffd7b0,
    transparent: true,
    opacity: 0.62,
    roughness: 0.18,
    metalness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  addBox(root, 8.1, 0.16, 1.85, new THREE.MeshStandardMaterial({ color: 0x1b3f5c, roughness: 0.55 }), u, v, 0.1, false)
  addBox(root, 7.6, 0.08, 1.7, new THREE.MeshStandardMaterial({ color: accent, roughness: 0.42 }), u, v, 0.2, false)
  for (let i = 0; i < 9; i++) {
    const seatU = u - 3.2 + i * 0.8
    addBox(root, 0.62, 0.38, 0.48, new THREE.MeshStandardMaterial({ color: home ? 0x0b6f98 : 0x9a4b16, roughness: 0.48 }), seatU, v + 0.18, 0.46, false)
    addBox(root, 0.62, 0.42, 0.08, new THREE.MeshStandardMaterial({ color: home ? CELESTE : 0xf0a15a, roughness: 0.45 }), seatU, v + 0.42, 0.78, false)
  }
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.28, 1.28, 8.0, 22, 1, true, 0, Math.PI), canopy)
  arch.position.copy(pitchToWorld(u, v - 0.08, 0.22))
  arch.rotation.z = Math.PI / 2
  arch.rotation.y = yawFromPitch()
  arch.castShadow = true
  root.add(arch)
  for (const du of [-3.9, 3.9]) {
    addBox(root, 0.08, 1.35, 1.7, frame, u + du, v - 0.05, 0.78, false)
  }
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.035, 6, 18, Math.PI), frame)
    rib.position.copy(pitchToWorld(u - 3.2 + i * 1.6, v - 0.08, 0.22))
    rib.rotation.y = yawFromPitch()
    rib.rotation.z = Math.PI / 2
    root.add(rib)
  }
  const stripe = addBox(root, 8.05, 0.12, 0.08, new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 }), u, v - 1.28, 1.42, false)
  stripe.castShadow = false
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 0.42),
    new THREE.MeshStandardMaterial({
      map: sponsorTexture(home ? 'SPORTING CRISTAL' : 'VISITA', home ? '#0b6f98' : '#c45d16', '#ffffff'),
      roughness: 0.42,
    }),
  )
  placeFacing(tag, u, v - 1.34, 1.18, 'ese')
  root.add(tag)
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
    box.position.copy(pitchToWorld(u, -HALF_W - 1.55, 0.035))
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

function addRailings(root: THREE.Group): void {
  const mat = new THREE.MeshStandardMaterial({ color: RAIL, roughness: 0.42, metalness: 0.28 })
  const rails: Array<{ u0: number; v0: number; u1: number; v1: number }> = [
    { u0: -HALF_L - 1.6, v0: -HALF_W - 1.7, u1: HALF_L + 1.6, v1: -HALF_W - 1.7 },
    { u0: -HALF_L - 1.6, v0: HALF_W + 1.7, u1: HALF_L + 1.6, v1: HALF_W + 1.7 },
    { u0: HALF_L + 1.7, v0: -HALF_W - 1.6, u1: HALF_L + 1.7, v1: HALF_W + 1.6 },
    { u0: -HALF_L - 1.7, v0: -HALF_W - 1.6, u1: -HALF_L - 1.7, v1: HALF_W + 1.6 },
  ]
  for (const rail of rails) {
    const a = pitchToWorld(rail.u0, rail.v0, 0.85)
    const b = pitchToWorld(rail.u1, rail.v1, 0.85)
    const len = a.distanceTo(b)
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), mat)
    mesh.position.copy(a.clone().add(b).multiplyScalar(0.5))
    mesh.lookAt(b)
    mesh.rotateY(Math.PI / 2)
    root.add(mesh)
    const posts = Math.max(2, Math.round(len / 4))
    for (let i = 0; i <= posts; i++) {
      const t = i / posts
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.05, 0.07), mat)
      post.position.lerpVectors(a, b, t)
      post.position.y = 0.52
      root.add(post)
    }
  }
}

function buildStandBlock(
  root: THREE.Group,
  occluders: THREE.Object3D[],
  opts: { u0: number; u1: number; vInner: number; vOuter: number; rows: number; baseH: number; rise: number; tint: [number, number, number]; wallTint: [number, number, number] },
): void {
  const depth = Math.abs(opts.vOuter - opts.vInner)
  const sign = opts.vOuter > opts.vInner ? 1 : -1
  const length = Math.abs(opts.u1 - opts.u0)
  const midU = (opts.u0 + opts.u1) / 2
  const riser = applyPbr(concreteMaps(opts.tint, true), { roughness: 0.82, bumpScale: 0.06 })
  const wallMat = applyPbr(concreteMaps(opts.wallTint, true), { roughness: 0.74, bumpScale: 0.05 })
  for (let r = 0; r < opts.rows; r++) {
    const v = opts.vInner + sign * ((r + 0.5) * (depth / opts.rows))
    const y = opts.baseH + r * opts.rise
    const tier = addBox(root, length, opts.rise + 0.08, depth / opts.rows + 0.02, riser, midU, v, y)
    occluders.push(tier)
  }
  const backH = opts.baseH + opts.rows * opts.rise + 1.6
  const wall = addBox(root, length + 0.4, backH, 0.45, wallMat, midU, opts.vOuter + sign * 0.2, backH / 2)
  occluders.push(wall)
}

function buildEndStand(
  root: THREE.Group,
  occluders: THREE.Object3D[],
  opts: { v0: number; v1: number; uInner: number; uOuter: number; rows: number; tint: [number, number, number]; wallTint: [number, number, number] },
): void {
  const depth = Math.abs(opts.uOuter - opts.uInner)
  const sign = opts.uOuter > opts.uInner ? 1 : -1
  const width = Math.abs(opts.v1 - opts.v0)
  const midV = (opts.v0 + opts.v1) / 2
  const riser = applyPbr(concreteMaps(opts.tint, true), { roughness: 0.82, bumpScale: 0.06 })
  for (let r = 0; r < opts.rows; r++) {
    const u = opts.uInner + sign * ((r + 0.5) * (depth / opts.rows))
    const y = 0.7 + r * 0.38
    const tier = addBox(root, depth / opts.rows + 0.02, 0.46, width, riser, u, midV, y)
    occluders.push(tier)
  }
  const backH = 0.7 + opts.rows * 0.38 + 1.8
  const wall = addBox(
    root,
    0.5,
    backH,
    width + 0.6,
    applyPbr(concreteMaps(opts.wallTint, true), { roughness: 0.74 }),
    opts.uOuter + sign * 0.3,
    midV,
    backH / 2,
  )
  occluders.push(wall)
}

function roofHeight(t: number): number {
  return 9.4 + 6.6 * Math.sin(Math.PI * (0.12 + 0.78 * t))
}

function buildRoof(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const u0 = -54
  const u1 = 54
  const vBack = -59.2
  const vFront = -37.4
  const nu = 42
  const nv = 16
  const positions: number[] = []
  const indices: number[] = []
  const uvs: number[] = []
  for (let i = 0; i <= nu; i++) {
    const u = u0 + ((u1 - u0) * i) / nu
    for (let j = 0; j <= nv; j++) {
      const t = j / nv
      const v = vBack + (vFront - vBack) * t
      const y = roofHeight(t)
      const p = pitchToWorld(u, v, y)
      positions.push(p.x, p.y, p.z)
      uvs.push(i / nu, t)
    }
  }
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j
      const b = a + nv + 1
      indices.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const roof = new THREE.Mesh(
    geo,
    applyPbr(roofMaps(), { roughness: 0.36, metalness: 0.16, bumpScale: 0.12, side: THREE.DoubleSide }),
  )
  roof.castShadow = true
  roof.receiveShadow = true
  root.add(roof)
  occluders.push(roof)

  const under = roof.clone()
  under.material = new THREE.MeshStandardMaterial({ color: 0x24303a, roughness: 0.68, metalness: 0.18, side: THREE.BackSide })
  under.position.y -= 0.08
  root.add(under)

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x2c3a46, metalness: 0.52, roughness: 0.36 })
  for (const u of [-48, -36, -24, -12, 0, 12, 24, 36, 48]) {
    const pts: THREE.Vector3[] = []
    for (let j = 0; j <= 16; j++) {
      const t = j / 16
      const v = vBack + (vFront - vBack) * t
      pts.push(pitchToWorld(u, v, roofHeight(t) - 0.28))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.1, 7, false), trussMat)
    rib.castShadow = true
    root.add(rib)
    for (let j = 2; j < 15; j += 3) {
      const t = j / 16
      const v = vBack + (vFront - vBack) * t
      addBox(root, 0.06, 0.55, 0.06, trussMat, u, v, roofHeight(t) - 0.55, false)
    }
  }
  for (const t of [0.18, 0.36, 0.54, 0.72, 0.88]) {
    const v = vBack + (vFront - vBack) * t
    const y = roofHeight(t) - 0.32
    addBox(root, 108, 0.08, 0.08, trussMat, 0, v, y, false)
  }

  const lip = addBox(root, 108, 0.35, 0.55, applyPbr(concreteMaps([232, 238, 242], true), { roughness: 0.4 }), 0, vFront, roofHeight(1) - 0.1)
  occluders.push(lip)

  for (const u of [-48, -24, 0, 24, 48]) {
    addBox(root, 0.28, 9.2, 0.28, new THREE.MeshStandardMaterial({ color: 0x4b5b66, metalness: 0.4, roughness: 0.4 }), u, -58.6, 4.7)
  }

  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 7.2),
    new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.55 }),
  )
  placeFacing(fascia, 0, -60.4, 6.4, 'wnw')
  root.add(fascia)

  const facadeWall = addBox(root, 108, 8.4, 0.5, applyPbr(concreteMaps([20, 150, 196], true), { roughness: 0.7 }), 0, -60.1, 4.2)
  occluders.push(facadeWall)
}

function buildPressAndPalco(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const cabinMat = applyPbr(concreteMaps([247, 251, 255], true), { roughness: 0.38 })
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd7e3ea, metalness: 0.38, roughness: 0.28 })
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9ad8f5,
    transparent: true,
    opacity: 0.38,
    metalness: 0.62,
    roughness: 0.06,
  })
  const goldGlass = new THREE.MeshStandardMaterial({
    color: 0xf3e2b0,
    transparent: true,
    opacity: 0.34,
    metalness: 0.48,
    roughness: 0.08,
  })
  for (let i = -2; i <= 2; i++) {
    const cabin = addBox(root, 4.6, 2.45, 3.25, cabinMat, i * 8.5, -56.55, 12.55)
    occluders.push(cabin)
    addBox(root, 4.7, 0.12, 3.35, frameMat, i * 8.5, -56.55, 13.82, false)
    const glass = addBox(root, 3.7, 1.45, 0.06, glassMat, i * 8.5, -54.82, 12.62, false)
    glass.castShadow = false
    addBox(root, 0.08, 1.5, 0.08, frameMat, i * 8.5 - 1.85, -54.8, 12.62, false)
    addBox(root, 0.08, 1.5, 0.08, frameMat, i * 8.5 + 1.85, -54.8, 12.62, false)
    addBox(root, 3.85, 0.07, 0.08, frameMat, i * 8.5, -54.8, 13.38, false)
    addBox(root, 3.85, 0.07, 0.08, frameMat, i * 8.5, -54.8, 11.88, false)
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 0.28),
      new THREE.MeshStandardMaterial({ map: sponsorTexture(i === 0 ? 'TV / VAR' : 'PRENSA', '#0b3a52', '#f8fafc'), roughness: 0.4 }),
    )
    placeFacing(label, i * 8.5, -54.76, 13.55, 'ese')
    root.add(label)
  }
  for (let i = -3; i <= 3; i++) {
    const palco = addBox(root, 5.35, 2.55, 3.5, cabinMat, i * 7.25, -53.15, 10.62)
    occluders.push(palco)
    const glass = addBox(root, 4.55, 1.62, 0.06, glassMat, i * 7.25, -51.32, 10.68, false)
    glass.castShadow = false
    addBox(root, 4.7, 0.08, 0.08, frameMat, i * 7.25, -51.3, 11.52, false)
    addBox(root, 0.07, 1.66, 0.07, frameMat, i * 7.25, -51.3, 10.68, false)
  }
  for (let i = -2; i <= 2; i++) {
    const exp = addBox(root, 5.1, 2.2, 2.8, applyPbr(concreteMaps([255, 248, 230], true), { roughness: 0.36 }), i * 6.4, -55.35, 9.15)
    occluders.push(exp)
    const glass = addBox(root, 4.3, 1.35, 0.06, goldGlass, i * 6.4, -53.88, 9.2, false)
    glass.castShadow = false
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.28),
      new THREE.MeshStandardMaterial({ map: sponsorTexture('EXPERIENSCIA', '#8a6a22', '#fff7d6'), roughness: 0.4 }),
    )
    placeFacing(plate, i * 6.4, -53.84, 10.05, 'ese')
    root.add(plate)
  }
}

function buildOrienteDetails(root: THREE.Group): void {
  const stairMat = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.48, metalness: 0.08 })
  for (const u of [-40, -24, -8, 8, 24, 40]) {
    for (let s = 0; s < 10; s++) {
      addBox(root, 1.15, 0.16, 0.42, stairMat, u, 42.2 + s * 0.72, 0.7 + s * 0.38, false)
    }
    addBox(root, 0.08, 4.4, 0.08, stairMat, u - 0.58, 45.6, 2.6, false)
    addBox(root, 0.08, 4.4, 0.08, stairMat, u + 0.58, 45.6, 2.6, false)
  }
  addBox(root, 104, 2.4, 0.35, applyPbr(concreteMaps([126, 200, 227], true), { roughness: 0.7 }), 0, 57.4, 8.4)
  const panels = ['1xBet', 'Alkofarma', 'GWM', 'Puma', 'Caja Piura']
  panels.forEach((label, i) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(16.4, 1.55),
      new THREE.MeshStandardMaterial({ map: staticSponsorTexture(label), roughness: 0.42 }),
    )
    placeFacing(panel, -40 + i * 20, 57.12, 8.5, 'wnw')
    root.add(panel)
  })
}

function buildScoreboard(root: THREE.Group): void {
  addBox(root, 0.7, 3.2, 0.7, new THREE.MeshStandardMaterial({ color: 0x1f2933, roughness: 0.5, metalness: 0.3 }), -5.2, 58.2, 10.6)
  addBox(root, 0.7, 3.2, 0.7, new THREE.MeshStandardMaterial({ color: 0x1f2933, roughness: 0.5, metalness: 0.3 }), 5.2, 58.2, 10.6)
  addBox(root, 13.2, 6.6, 0.45, new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.25 }), 0, 58.1, 13.4)
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 5.7),
    new THREE.MeshStandardMaterial({
      map: scoreboardTexture(),
      emissive: 0x1a4d73,
      emissiveIntensity: 0.55,
      roughness: 0.28,
    }),
  )
  placeFacing(board, 0, 57.8, 13.4, 'wnw')
  root.add(board)
}

function buildPopularCurve(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const rows = 11
  const steps = 16
  const riser = applyPbr(concreteMaps([126, 200, 227], true), { roughness: 0.8 })
  for (let r = 0; r < rows; r++) {
    const radius = 6.4 + r * 0.68
    const y = 0.72 + r * 0.36
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2)
      const u = HALF_L + 2.2 + Math.cos(a) * radius
      const v = 31.2 + Math.sin(a) * radius
      const tier = addBox(root, 2.1, 0.4, 1.35, riser, u, v, y)
      occluders.push(tier)
    }
  }
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.1),
    new THREE.MeshStandardMaterial({ map: xtremoTexture(), roughness: 0.6, side: THREE.DoubleSide }),
  )
  placeFacing(banner, HALF_L + 18.4, -18, 6.4, 'ssw')
  root.add(banner)
  addBox(root, 1.2, 7.5, 18, applyPbr(concreteMaps([154, 163, 168], false), { roughness: 0.9, bumpScale: 0.1 }), HALF_L + 20.2, -8, 3.8)
}

function buildSurTalud(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const positions: number[] = []
  const indices: number[] = []
  const uvs: number[] = []
  const v0 = -34
  const v1 = 34
  const steps = 20
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const v = v0 + (v1 - v0) * t
    const inner = pitchToWorld(-(HALF_L + 3.2), v, 0.15)
    const outer = pitchToWorld(-(HALF_L + 12.4), v, 4.6)
    positions.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z)
    uvs.push(t, 0, t, 1)
    if (i < steps) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const talud = new THREE.Mesh(geo, applyPbr(taludMaps(), { roughness: 0.8, bumpScale: 0.07, side: THREE.DoubleSide }))
  talud.receiveShadow = true
  talud.castShadow = true
  root.add(talud)
  occluders.push(talud)

  const topWall = addBox(root, 0.45, 2.2, 70, applyPbr(concreteMaps([143, 212, 234], true), { roughness: 0.76 }), -(HALF_L + 12.8), 0, 5.6)
  occluders.push(topWall)

  const signBoard = addBox(root, 0.32, 4.2, 14.4, applyPbr(concreteMaps([247, 251, 255], true)), -(HALF_L + 11.7), -16.5, 7.6)
  occluders.push(signBoard)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.9),
    new THREE.MeshStandardMaterial({ map: estadioSignTexture(), roughness: 0.5, side: THREE.DoubleSide }),
  )
  placeFacing(sign, -(HALF_L + 11.45), -16.5, 7.6, 'nne')
  root.add(sign)

  const bannerBoard = addBox(root, 0.32, 4.6, 20.4, new THREE.MeshStandardMaterial({ color: 0x0b3f78, roughness: 0.5 }), -(HALF_L + 11.7), 9.4, 7.7)
  occluders.push(bannerBoard)
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 4.3),
    new THREE.MeshStandardMaterial({ map: cristalBannerTexture(), roughness: 0.5, side: THREE.DoubleSide }),
  )
  placeFacing(banner, -(HALF_L + 11.45), 9.4, 7.7, 'nne')
  root.add(banner)

  const nameCorners = [
    pitchToWorld(-(HALF_L + 9.4), -20, 5.25),
    pitchToWorld(-(HALF_L + 9.4), 20, 5.25),
    pitchToWorld(-(HALF_L + 12.2), 20, 5.25),
    pitchToWorld(-(HALF_L + 12.2), -20, 5.25),
  ]
  const nameGeo = new THREE.BufferGeometry()
  nameGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    nameCorners[0].x, nameCorners[0].y, nameCorners[0].z,
    nameCorners[1].x, nameCorners[1].y, nameCorners[1].z,
    nameCorners[2].x, nameCorners[2].y, nameCorners[2].z,
    nameCorners[3].x, nameCorners[3].y, nameCorners[3].z,
  ], 3))
  nameGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2))
  nameGeo.setIndex([0, 1, 2, 0, 2, 3])
  nameGeo.computeVertexNormals()
  const aerialName = new THREE.Mesh(
    nameGeo,
    new THREE.MeshStandardMaterial({
      map: canvasTexture((ctx, w, h) => {
        ctx.fillStyle = '#e8f7ff'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#0b4f6c'
        ctx.font = 'bold 52px Arial, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('ESTADIO ALBERTO GALLARDO', w / 2, h / 2)
      }, 1024, 128),
      roughness: 0.6,
      side: THREE.DoubleSide,
    }),
  )
  root.add(aerialName)

  const boardMat = new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.55 })
  addBox(root, 0.18, 1.05, 68, boardMat, -(HALF_L + 2.15), 0, 0.58, false)

  const netMat = new THREE.MeshStandardMaterial({
    map: safetyNetTexture(),
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.12,
    roughness: 0.7,
  })
  for (const v of [-34.4, 34.4]) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 7.1), netMat)
    placeFacing(net, -(HALF_L + 7.8), v, 3.55, v < 0 ? 'ese' : 'wnw')
    root.add(net)
    addBox(root, 0.12, 7.1, 0.12, new THREE.MeshStandardMaterial({ color: 0x1f2933 }), -(HALF_L + 3.2), v, 3.55, false)
    addBox(root, 0.12, 7.1, 0.12, new THREE.MeshStandardMaterial({ color: 0x1f2933 }), -(HALF_L + 12.2), v, 3.55, false)
  }
}

function buildSafetyNets(root: THREE.Group): void {
  const netMat = new THREE.MeshStandardMaterial({
    map: safetyNetTexture(),
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.12,
    roughness: 0.72,
  })
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2933, metalness: 0.35, roughness: 0.4 })
  const ends: Array<{ u: number; face: 'nne' | 'ssw' }> = [
    { u: HALF_L + 3.15, face: 'ssw' },
    { u: -(HALF_L + 3.15), face: 'nne' },
  ]
  for (const end of ends) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(28, 7.4), netMat)
    placeFacing(net, end.u, 0, 3.75, end.face)
    root.add(net)
    for (const v of [-14, 0, 14]) {
      addBox(root, 0.1, 7.4, 0.1, poleMat, end.u, v, 3.7, false)
    }
  }
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      const net = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 6.6), netMat)
      placeFacing(net, su * (HALF_L + 2.4), sv * (HALF_W + 3.4), 3.35, sv < 0 ? 'ese' : 'wnw')
      root.add(net)
    }
  }
}

function buildFacadeAndGates(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const celeste = applyPbr(concreteMaps([20, 150, 196], true), { roughness: 0.7 })
  const white = applyPbr(concreteMaps([236, 244, 248], true), { roughness: 0.62 })
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.38, metalness: 0.12 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x123044, roughness: 0.45, metalness: 0.18 })

  for (let i = 0; i < 16; i++) {
    const u = -48 + i * 6.4
    const bay = addBox(root, 6.1, 7.6, 0.42, i % 2 === 0 ? celeste : white, u, -76.4, 3.8)
    occluders.push(bay)
  }
  addBox(root, 104, 0.28, 0.55, white, 0, -76.4, 7.7, false)

  const gates: Array<{ u: number; v: number; face: 'wnw' | 'ese' | 'ssw'; title: string; subtitle: string }> = [
    { u: -22, v: -76.15, face: 'wnw', title: 'ACCESO OCCIDENTE', subtitle: 'TRIBUNA ALFREDO QUESADA' },
    { u: 0, v: -76.15, face: 'wnw', title: 'ACCESO PREFERENCIAL', subtitle: 'PALCOS Y PRENSA' },
    { u: 22, v: -76.15, face: 'wnw', title: 'ACCESO OCCIDENTE', subtitle: 'BOLETERÍA Y TORNIQUETES' },
    { u: 0, v: 60.6, face: 'ese', title: 'ACCESO ORIENTE', subtitle: 'TRIBUNA JULIO CÉSAR URIBE' },
    { u: HALF_L + 21.4, v: 0, face: 'ssw', title: 'ACCESO POPULAR NORTE', subtitle: 'TRIBUNA ROBERTO PALACIOS' },
  ]
  gates.forEach((gate) => {
    const alongU = gate.face === 'ssw'
    addBox(root, alongU ? 0.5 : 8.4, 3.4, alongU ? 8.4 : 0.5, dark, gate.u, gate.v, 1.7)
    addBox(root, alongU ? 1.8 : 9.2, 0.18, alongU ? 9.2 : 1.8, canopyMat, gate.u + (gate.face === 'wnw' ? 0 : gate.face === 'ese' ? 0 : -1.1), gate.v + (gate.face === 'wnw' ? -1.15 : gate.face === 'ese' ? 1.15 : 0), 3.55, false)
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 1.7),
      new THREE.MeshStandardMaterial({ map: gateSignTexture(gate.title, gate.subtitle), roughness: 0.42 }),
    )
    const signV = gate.face === 'wnw' ? gate.v - 0.55 : gate.face === 'ese' ? gate.v + 0.55 : gate.v
    const signU = gate.face === 'ssw' ? gate.u + 0.55 : gate.u
    placeFacing(sign, signU, signV, 5.35, gate.face)
    root.add(sign)
    for (let t = -2; t <= 2; t++) {
      if (alongU) addBox(root, 0.18, 1.15, 0.18, dark, gate.u - 0.4, gate.v + t * 1.15, 0.62, false)
      else addBox(root, 0.18, 1.15, 0.18, dark, gate.u + t * 1.15, gate.v + (gate.face === 'wnw' ? -0.55 : 0.55), 0.62, false)
    }
  })

  const crestWest = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshStandardMaterial({ map: crestTexture(), roughness: 0.4 }),
  )
  placeFacing(crestWest, -40, -76.7, 5.4, 'wnw')
  root.add(crestWest)
  const crestWest2 = crestWest.clone()
  placeFacing(crestWest2, 40, -76.7, 5.4, 'wnw')
  root.add(crestWest2)

  const streetSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 3.2),
    new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.48 }),
  )
  placeFacing(streetSign, 0, -76.72, 6.55, 'wnw')
  root.add(streetSign)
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

function sectorBand(sector: SectorDef): { u0: number; u1: number; vInner: number; rows: number } | null {
  switch (sector.id) {
    case 'occidente-lateral':
      return { u0: -50, u1: 50, vInner: -41.4, rows: sector.rows }
    case 'occidente-a':
      return { u0: 16, u1: 34, vInner: -41.6, rows: sector.rows }
    case 'occidente-b':
      return { u0: 0, u1: 16, vInner: -41.6, rows: sector.rows }
    case 'occidente-c':
      return { u0: -16, u1: 0, vInner: -41.6, rows: sector.rows }
    case 'occidente-d':
      return { u0: -34, u1: -16, vInner: -41.6, rows: sector.rows }
    case 'occidente-vip':
      return { u0: -22, u1: 22, vInner: -48.2, rows: sector.rows }
    case 'palco-platino':
      return { u0: -28, u1: 28, vInner: -52.4, rows: sector.rows }
    case 'experienscia-platino':
      return { u0: -18, u1: 18, vInner: -54.6, rows: sector.rows }
    case 'occidente-conadis':
      return { u0: -8, u1: 8, vInner: -40.6, rows: 1 }
    case 'oriente-1955':
      return { u0: -30, u1: 30, vInner: 44.8, rows: sector.rows }
    case 'oriente-central':
      return { u0: -30, u1: 30, vInner: 41.4, rows: sector.rows }
    case 'oriente-lateral':
      return { u0: -50, u1: 50, vInner: 41.6, rows: sector.rows }
    default:
      return null
  }
}

function buildSeats(root: THREE.Group): { seats: SeatRecord[]; mesh: THREE.InstancedMesh; highlight: THREE.Mesh } {
  const seats: SeatRecord[] = []
  const pushSeat = (sector: SectorDef, fila: number, asiento: number, u: number, v: number, y: number) => {
    const position = pitchToWorld(u, v, y)
    const eye = position.clone().add(new THREE.Vector3(0, 1.15, 0))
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
        const u = HALF_L + 5.2 + fila * 0.72
        const y = 0.85 + fila * 0.38
        for (let asiento = 1; asiento <= sector.seats; asiento++) {
          const v = -((sector.seats - 1) * 0.52) / 2 + (asiento - 1) * 0.52
          pushSeat(sector, fila, asiento, u, v, y)
        }
      }
      continue
    }
    const band = sectorBand(sector)
    if (!band) continue
    const outward = band.vInner < 0 ? -1 : 1
    const lateralOnly = sector.id === 'occidente-lateral' || sector.id === 'oriente-lateral'
    for (let fila = 1; fila <= band.rows; fila++) {
      const v = band.vInner + outward * (fila - 0.35) * 0.78
      const y = 1.05 + fila * 0.4 + (sector.id === 'palco-platino' || sector.id === 'occidente-vip' || sector.id === 'experienscia-platino' ? 3.2 : 0)
      const count = sector.seats
      for (let asiento = 1; asiento <= count; asiento++) {
        let u = band.u0 + ((asiento - 0.5) / count) * (band.u1 - band.u0)
        if (lateralOnly) {
          const half = count / 2
          if (asiento <= half) u = -50 + ((asiento - 0.5) / half) * 16
          else u = 34 + ((asiento - half - 0.5) / half) * 16
        }
        pushSeat(sector, fila, asiento, u, v, y)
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
    const u = HALF_L + 8 + (i % 3) * 1.6
    const v = -10 + i * 4.2
    pole.position.copy(pitchToWorld(u, v, 5.4))
    crowd.add(pole)
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.7, 6, 3), flagMat)
    cloth.position.copy(pitchToWorld(u + 0.55, v, 6.2))
    cloth.rotation.y = yawFromPitch()
    cloth.name = 'hincha-flag'
    crowd.add(cloth)
    flags.push(cloth)
  }
  return { crowd, flags }
}

function buildInteriors(root: THREE.Group): void {
  const wall = applyPbr(concreteMaps([231, 246, 252], true), { roughness: 0.68 })
  const floor = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.55 })
  const stripe = new THREE.MeshStandardMaterial({ map: tunnelStripeTexture(), roughness: 0.55 })
  const light = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xdbeafe, emissiveIntensity: 0.85, roughness: 0.3 })

  addBox(root, 4.2, 0.12, 22, floor, 0, -51.5, 0.08, false)
  addBox(root, 0.18, 3.1, 22, stripe, -2.2, -51.5, 1.55, false)
  addBox(root, 0.18, 3.1, 22, stripe, 2.2, -51.5, 1.55, false)
  addBox(root, 4.4, 0.16, 22, wall, 0, -51.5, 3.15, false)
  for (let i = 0; i < 6; i++) {
    addBox(root, 0.18, 0.08, 2.4, light, 0, -44.5 - i * 3.1, 2.95, false)
  }
  const tunnelCrest = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshStandardMaterial({ map: crestTexture(), roughness: 0.45 }),
  )
  placeFacing(tunnelCrest, 0, -48.6, 2.15, 'ese')
  root.add(tunnelCrest)
  const tunnelSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.7),
    new THREE.MeshStandardMaterial({ map: sponsorTexture('SALIDA AL CAMPO', '#00A8E8', '#ffffff') }),
  )
  placeFacing(tunnelSign, 0, -42.2, 2.5, 'ese')
  root.add(tunnelSign)

  addBox(root, 14, 0.12, 10, floor, 0, -68.5, 0.08, false)
  addBox(root, 14.2, 3.4, 0.2, wall, 0, -73.6, 1.7, false)
  addBox(root, 0.2, 3.4, 10, wall, -7.1, -68.5, 1.7, false)
  addBox(root, 0.2, 3.4, 10, wall, 7.1, -68.5, 1.7, false)
  addBox(root, 14.2, 0.16, 10, stripe, 0, -68.5, 3.4, false)
  for (let i = 0; i < 8; i++) {
    const u = -5.6 + i * 1.6
    addBox(root, 1.2, 2.1, 0.55, new THREE.MeshStandardMaterial({ color: i % 2 ? WHITE : CELESTE, roughness: 0.42 }), u, -72.6, 1.15, false)
    addBox(root, 0.9, 0.08, 0.08, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.3 }), u, -72.28, 1.35, false)
  }
  addBox(root, 6.5, 0.45, 1.1, new THREE.MeshStandardMaterial({ color: 0x155e75, roughness: 0.5 }), 0, -68.2, 0.4, false)
  addBox(root, 6.5, 0.12, 0.42, new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.48 }), 0, -67.55, 0.68, false)
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.7),
    new THREE.MeshStandardMaterial({ map: tacticalBoardTexture(), roughness: 0.4 }),
  )
  placeFacing(board, 5.4, -73.35, 2.05, 'ese')
  root.add(board)
  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshStandardMaterial({ map: crestTexture(), roughness: 0.45 }),
  )
  placeFacing(crest, 0, -73.4, 2.1, 'ese')
  root.add(crest)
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

function pointInRing(x: number, z: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const zi = ring[i][1]
    const xj = ring[j][0]
    const zj = ring[j][1]
    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi
    if (intersects) inside = !inside
  }
  return inside
}

function addYellowArch(root: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, rise: number): void {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 28; i++) {
    const t = i / 28
    const p = a.clone().lerp(b, t)
    p.y = 5.6 + Math.sin(Math.PI * t) * rise
    pts.push(p)
  }
  const curve = new THREE.CatmullRomCurve3(pts)
  const arch = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 40, 0.68, 8, false),
    new THREE.MeshStandardMaterial({ color: YELLOW, metalness: 0.42, roughness: 0.34 }),
  )
  arch.castShadow = true
  root.add(arch)
  for (let i = 2; i < 26; i += 2) {
    const t = i / 28
    const top = a.clone().lerp(b, t)
    top.y = 5.6 + Math.sin(Math.PI * t) * rise
    const hanger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, Math.max(0.4, top.y - 5.5), 5),
      new THREE.MeshStandardMaterial({ color: 0xe8c547, metalness: 0.35, roughness: 0.4 }),
    )
    hanger.position.set(top.x, (top.y + 5.5) / 2, top.z)
    root.add(hanger)
  }
}

function addTree(root: THREE.Group, x: number, z: number, scale: number, foliage: THREE.Material, trunk: THREE.Material): void {
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.26 * scale, 2.2 * scale, 6), trunk)
  stem.position.set(x, 1.1 * scale - 0.2, z)
  stem.castShadow = true
  root.add(stem)
  const crown = new THREE.Mesh(new THREE.SphereGeometry(1.35 * scale, 8, 6), foliage)
  crown.position.set(x, 2.6 * scale, z)
  crown.castShadow = true
  root.add(crown)
  const crown2 = new THREE.Mesh(new THREE.SphereGeometry(0.95 * scale, 7, 5), foliage)
  crown2.position.set(x + 0.45 * scale, 2.3 * scale, z - 0.2 * scale)
  root.add(crown2)
}

function buildSurroundings(root: THREE.Group): { water: THREE.Mesh; uniforms: { uTime: { value: number } } } {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(520, 48),
    applyPbr(concreteMaps([118, 124, 116], false), { roughness: 0.98, bumpScale: 0.04 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.55
  ground.receiveShadow = true
  root.add(ground)

  const leisureShape = new THREE.Shape()
  geometry.leisure.forEach((p, i) => {
    if (i === 0) leisureShape.moveTo(p[0], -p[1])
    else leisureShape.lineTo(p[0], -p[1])
  })
  const leisure = new THREE.Mesh(
    new THREE.ShapeGeometry(leisureShape),
    applyPbr(concreteMaps([154, 158, 150], false), { roughness: 0.92 }),
  )
  leisure.rotation.x = -Math.PI / 2
  leisure.position.y = -0.01
  leisure.receiveShadow = true
  root.add(leisure)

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
    transparent: true,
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
        float n = texture2D(uBump, vUv * 4.0 + vec2(uTime * 0.02, uTime * 0.015)).r;
        float wave = sin(vWorld.x * 0.15 + uTime * 1.6) * 0.5 + 0.5;
        vec3 deep = vec3(0.05, 0.26, 0.34);
        vec3 shallow = vec3(0.22, 0.52, 0.58);
        vec3 col = mix(deep, shallow, wave * 0.4 + n * 0.25);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(viewDir, vec3(0.0, 1.0, 0.0)), 0.0), 2.4);
        col = mix(col, vec3(0.62, 0.78, 0.86), fres * 0.45);
        float spec = pow(max(dot(reflect(-viewDir, vec3(0.0, 1.0, 0.0)), normalize(vec3(0.3, 0.8, 0.2))), 0.0), 24.0);
        col += spec * 0.18;
        gl_FragColor = vec4(col, 0.9);
      }
    `,
  })
  const water = new THREE.Mesh(new THREE.ShapeGeometry(riverShape), waterMat)
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.18
  root.add(water)

  const bank = geometry.rioWater.filter((p) => p[1] > 60 && p[1] < 120 && p[0] > -90 && p[0] < 140)
  const stone = applyPbr(stoneMaps(), { roughness: 0.88, bumpScale: 0.12 })
  ribbon(bank, 3.4, -0.12, stone, root)
  ribbon(bank, 1.2, 0.85, applyPbr(concreteMaps([154, 196, 206], true), { roughness: 0.8 }), root)

  const asphalt = applyPbr(asphaltMaps(), { roughness: 0.9, bumpScale: 0.05 })
  geometry.viaEvitamiento.forEach((way) => ribbon(way.pts, 14, 0.05, asphalt, root))
  geometry.lineaAmarilla.forEach((way) => ribbon(way.pts, way.bridge ? 12 : 13, way.bridge ? 4.2 : 0.06, asphalt, root))
  geometry.moralesDuarez.forEach((way) => ribbon(way.pts, 8, 0.04, asphalt, root))

  const deck = geometry.puenteEjercito.find((w) => w.pts.length >= 4)
  if (deck) {
    const shape = new THREE.Shape()
    deck.pts.forEach((p, i) => {
      if (i === 0) shape.moveTo(p[0], -p[1])
      else shape.lineTo(p[0], -p[1])
    })
    const bridge = new THREE.Mesh(new THREE.ShapeGeometry(shape), asphalt)
    bridge.rotation.x = -Math.PI / 2
    bridge.position.y = 5.2
    bridge.castShadow = true
    root.add(bridge)

    const leftA = new THREE.Vector3(168.6, 5.6, 54.2)
    const leftB = new THREE.Vector3(179.2, 5.6, 154.8)
    const rightA = new THREE.Vector3(201.0, 5.6, 49.3)
    const rightB = new THREE.Vector3(212.1, 5.6, 150.1)
    addYellowArch(root, leftA, leftB, 11.5)
    addYellowArch(root, rightA, rightB, 11.5)
    const railMat = new THREE.MeshStandardMaterial({ color: YELLOW, metalness: 0.35, roughness: 0.4 })
    for (const pair of [[leftA, leftB], [rightA, rightB]] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, pair[0].distanceTo(pair[1])), railMat)
      rail.position.copy(pair[0].clone().add(pair[1]).multiplyScalar(0.5))
      rail.position.y = 6.3
      rail.lookAt(pair[1])
      root.add(rail)
    }
  }
  geometry.puenteEjercito.filter((w) => w.pts.length === 2).forEach((way) => ribbon(way.pts, 3.2, 5.4, asphalt, root))

  const foliage = new THREE.MeshStandardMaterial({ map: foliageTexture(), roughness: 0.86, color: 0x3f8a45 })
  const trunk = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 })
  const treeSpots: Array<[number, number, number]> = []
  for (let i = 0; i < 46; i++) {
    const t = i / 45
    const x = -70 + t * 210
    const z = 78 + Math.sin(t * 8) * 8
    if (!pointInRing(x, z, geometry.rioWater)) treeSpots.push([x, z, 0.85 + (i % 4) * 0.12])
  }
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2
    const r = 92 + (i % 3) * 8
    const x = Math.cos(ang) * r
    const z = Math.sin(ang) * r
    if (!pointInRing(x, z, geometry.rioWater) && !pointInRing(x, z, geometry.leisure)) {
      treeSpots.push([x, z, 0.9 + (i % 3) * 0.15])
    }
  }
  treeSpots.forEach(([x, z, s]) => addTree(root, x, z, s, foliage, trunk))

  const palettes: Array<[number, number, number]> = [
    [196, 122, 86],
    [214, 196, 164],
    [168, 174, 180],
    [186, 154, 128],
    [154, 168, 176],
    [206, 186, 150],
  ]
  const buildingMats = palettes.map((tint) => applyPbr(buildingMaps(tint), { roughness: 0.78, bumpScale: 0.04 }))
  let placed = 0
  for (let i = 0; i < 90 && placed < 54; i++) {
    const ang = (i / 90) * Math.PI * 2 + 0.17
    const r = 168 + (i % 7) * 16
    let x = Math.cos(ang) * r
    let z = Math.sin(ang) * r
    if (pointInRing(x, z, geometry.rioWater) || pointInRing(x, z, geometry.leisure)) {
      x = Math.cos(ang) * (r + 52)
      z = Math.sin(ang) * (r + 52)
    }
    if (pointInRing(x, z, geometry.rioWater) || pointInRing(x, z, geometry.leisure)) continue
    const h = 9 + (i % 6) * 3.4
    const w = 11 + (i % 4) * 2.2
    const d = 9 + (i % 3) * 2
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMats[i % buildingMats.length])
    b.position.set(x, h / 2 - 0.2, z)
    b.rotation.y = ang * 0.35
    b.castShadow = true
    b.receiveShadow = true
    root.add(b)
    placed++
  }

  return { water, uniforms }
}

function buildFloodTowers(root: THREE.Group): THREE.Vector3[] {
  const positions: THREE.Vector3[] = []
  const corners: Array<[number, number]> = [
    [-62, -62],
    [62, -62],
    [-62, 62],
    [62, 62],
  ]
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ea, metalness: 0.45, roughness: 0.32 })
  corners.forEach(([u, v]) => {
    const base = pitchToWorld(u, v, 0)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 28, 8), poleMat)
    pole.position.set(base.x, 14, base.z)
    pole.castShadow = true
    root.add(pole)
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.6, 1.2),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfff4cc, emissiveIntensity: 0 }),
    )
    head.position.copy(pitchToWorld(u * 0.92, v * 0.92, 28.2))
    head.lookAt(0, 0, 0)
    head.name = 'flood-head'
    root.add(head)
    positions.push(head.position.clone())
  })
  return positions
}

function buildOuterWalls(root: THREE.Group): void {
  const wallMat = applyPbr(concreteMaps([20, 150, 196], true), { roughness: 0.72 })
  for (let i = 0; i < geometry.standsOuter.length - 1; i++) {
    const a = geometry.standsOuter[i]
    const b = geometry.standsOuter[i + 1]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    if (len < 0.4 || len > 28) continue
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 3.2, 0.4), wallMat)
    mesh.position.set((a[0] + b[0]) / 2, 1.6, (a[1] + b[1]) / 2)
    mesh.rotation.y = Math.atan2(-dz, dx)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
  }
}

export function buildWorld(): WorldHandles {
  const root = new THREE.Group()
  const occluders: THREE.Object3D[] = []

  buildPitch(root)
  buildStandBlock(root, occluders, {
    u0: -52, u1: 52, vInner: -40.8, vOuter: -56.5, rows: 16, baseH: 0.7, rise: 0.42, tint: [142, 202, 224], wallTint: [20, 150, 196],
  })
  buildStandBlock(root, occluders, {
    u0: -52, u1: 52, vInner: 40.6, vOuter: 56.8, rows: 12, baseH: 0.55, rise: 0.38, tint: [110, 186, 212], wallTint: [126, 200, 227],
  })
  buildEndStand(root, occluders, {
    v0: -32, v1: 30, uInner: HALF_L + 4.4, uOuter: HALF_L + 17.2, rows: 13, tint: [126, 200, 227], wallTint: [126, 200, 227],
  })
  buildPopularCurve(root, occluders)
  buildSurTalud(root, occluders)
  buildSafetyNets(root)
  buildRoof(root, occluders)
  buildPressAndPalco(root, occluders)
  buildOrienteDetails(root)
  buildScoreboard(root)
  const ledBoards = buildSponsors(root)
  buildInteriors(root)
  buildOuterWalls(root)
  buildFacadeAndGates(root, occluders)

  const { seats, mesh, highlight } = buildSeats(root)
  const { crowd, flags } = buildCrowd(root, seats)
  const surroundings = buildSurroundings(root)
  const floodPositions = buildFloodTowers(root)

  const north = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 3.2, 8),
    new THREE.MeshStandardMaterial({ color: 0xef4444 }),
  )
  north.position.set(0, 1.6, -96)
  root.add(north)

  return {
    root,
    occluders,
    seats,
    seatMesh: mesh,
    water: surroundings.water,
    waterUniforms: surroundings.uniforms,
    floodPositions,
    highlight,
    crowd,
    flags,
    ledBoards,
  }
}
