import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { SECTORS, SPONSORS, type SectorDef } from '../data/catalog'
import { ESE, HALF_L, HALF_W, pitchToWorld, yawFromPitch } from './frame'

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
}

const CELESTE = 0x00a8e8
const CELESTE_SOFT = 0x7ec8e3
const WHITE = 0xf4fbff
const YELLOW = 0xf5c518
const RAIL = 0x123a5c

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  draw(ctx, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function grassTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f8a3a' : '#267833'
      ctx.fillRect((i * w) / 16, 0, w / 16 + 1, h)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.04)'
    for (let i = 0; i < 800; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2)
  }, 1024, 1024)
}

function sponsorTexture(label: string, bg: string, fg: string): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = fg
    ctx.font = 'bold 64px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w / 2, h / 2 + 4)
  }, 512, 128)
}

function facadeTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#1496c4'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e8f7ff'
    ctx.fillRect(0, 0, w, 16)
    ctx.fillRect(0, h - 16, w, 16)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 62px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SPORTING CRISTAL', w / 2, h / 2 - 8)
    ctx.font = 'bold 32px Arial, sans-serif'
    ctx.fillText('ESTADIO ALBERTO GALLARDO', w / 2, h / 2 + 40)
  }, 1024, 256)
}

function taludTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#8fd4ea'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5eb6d4' : '#8fd4ea'
      ctx.fillRect((i * w) / 18, 0, w / 18 + 1, h)
    }
  }, 1024, 512)
}

function estadioSignTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#f7fbff'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#d0d7de'
    ctx.lineWidth = 8
    ctx.strokeRect(8, 8, w - 16, h - 16)
    ctx.fillStyle = '#0b6f98'
    ctx.beginPath()
    ctx.moveTo(78, 28)
    ctx.lineTo(128, 46)
    ctx.lineTo(128, 92)
    ctx.quadraticCurveTo(128, 128, 78, 146)
    ctx.quadraticCurveTo(28, 128, 28, 92)
    ctx.lineTo(28, 46)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 42px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SC', 78, 98)
    ctx.fillStyle = '#123044'
    ctx.font = 'bold 34px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText('ESTADIO', 150, 70)
    ctx.fillText('ALBERTO GALLARDO', 150, 112)
  }, 640, 180)
}

function cristalBannerTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#0b3f78'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#7dd3fc'
    ctx.lineWidth = 10
    for (let i = 0; i < 5; i++) {
      ctx.beginPath()
      ctx.arc(40 + i * 28, h / 2, 70, -0.8, 0.8)
      ctx.stroke()
    }
    ctx.fillStyle = '#f3e6b8'
    ctx.font = 'bold 92px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CRISTAL', w / 2 + 20, h / 2 + 4)
  }, 1024, 220)
}

function xtremoTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#111111'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 54px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('XTREMO CELESTE', w / 2, h / 2)
  }, 640, 140)
}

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

function lineMesh(points: THREE.Vector3[], material: THREE.Material): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints(points)
  return new THREE.Line(geo, material)
}

function pitchPoint(u: number, v: number, y = 0.03): THREE.Vector3 {
  return pitchToWorld(u, v, y)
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

function standMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04 })
}

function PITCH_L(): number {
  return 107.69
}
function PITCH_W(): number {
  return 72.77
}

function buildPitch(root: THREE.Group): void {
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH_W(), PITCH_L()),
    new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 0.92, metalness: 0 }),
  )
  grass.rotation.x = -Math.PI / 2
  grass.rotation.z = -yawFromPitch()
  grass.position.y = 0.01
  grass.receiveShadow = true
  root.add(grass)

  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(PITCH_W() + 12, PITCH_L() + 12),
    new THREE.MeshStandardMaterial({ color: 0x3d8a46, roughness: 1 }),
  )
  apron.rotation.x = -Math.PI / 2
  apron.rotation.z = -yawFromPitch()
  apron.position.y = 0
  apron.receiveShadow = true
  root.add(apron)

  const white = new THREE.LineBasicMaterial({ color: 0xffffff })
  const rect = (u0: number, v0: number, u1: number, v1: number) => {
    root.add(lineMesh([
      pitchPoint(u0, v0), pitchPoint(u1, v0), pitchPoint(u1, v1), pitchPoint(u0, v1), pitchPoint(u0, v0),
    ], white))
  }
  rect(-HALF_L, -HALF_W, HALF_L, HALF_W)
  root.add(lineMesh([pitchPoint(0, -HALF_W), pitchPoint(0, HALF_W)], white))

  const circle: THREE.Vector3[] = []
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2
    circle.push(pitchPoint(Math.cos(a) * 9.15, Math.sin(a) * 9.15))
  }
  root.add(lineMesh(circle, white))
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }))
  spot.rotation.x = -Math.PI / 2
  spot.position.y = 0.035
  root.add(spot)

  const box = (goalU: number, depth: number, halfWidth: number) => {
    const inner = goalU > 0 ? goalU - depth : goalU + depth
    rect(Math.min(goalU, inner), -halfWidth, Math.max(goalU, inner), halfWidth)
  }
  box(HALF_L, 16.5, 20.16)
  box(-HALF_L, 16.5, 20.16)
  box(HALF_L, 5.5, 9.16)
  box(-HALF_L, 5.5, 9.16)

  for (const goalU of [HALF_L, -HALF_L]) {
    const penU = goalU > 0 ? HALF_L - 11 : -HALF_L + 11
    const pen = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }))
    pen.rotation.x = -Math.PI / 2
    pen.position.copy(pitchToWorld(penU, 0, 0.035))
    root.add(pen)
    addGoal(root, goalU)
  }

  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      const flag = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: 0xf2f2f2 }),
      )
      flag.position.copy(pitchToWorld(su * HALF_L, sv * HALF_W, 0.75))
      root.add(flag)
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.45, 0.28),
        new THREE.MeshStandardMaterial({ color: CELESTE, side: THREE.DoubleSide }),
      )
      cloth.position.copy(pitchToWorld(su * HALF_L, sv * HALF_W, 1.35))
      cloth.rotation.y = yawFromPitch()
      root.add(cloth)
    }
  }

  addDugout(root, -11, -HALF_W - 2.4, CELESTE)
  addDugout(root, 11, -HALF_W - 2.4, 0xe07a2f)
  addRailings(root)
}

function addGoal(root: THREE.Group, goalU: number): void {
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.4 })
  const dir = goalU > 0 ? 1 : -1
  const zPost = 3.66
  for (const v of [-zPost, zPost]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 8), postMat)
    post.position.copy(pitchToWorld(goalU, v, 1.22))
    post.castShadow = true
    root.add(post)
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.32, 8), postMat)
  bar.position.copy(pitchToWorld(goalU, 0, 2.44))
  bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ESE.x, 0, ESE.y))
  root.add(bar)

  const netMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  const back = new THREE.Mesh(new THREE.PlaneGeometry(7.32, 2.44), netMat)
  back.position.copy(pitchToWorld(goalU + dir * 1.6, 0, 1.22))
  back.rotation.y = yawFromPitch() + Math.PI / 2
  root.add(back)
}

function addDugout(root: THREE.Group, u: number, v: number, color: number): void {
  const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.08, transparent: true, opacity: 0.82 })
  addBox(root, 7.4, 0.18, 1.5, new THREE.MeshStandardMaterial({ color: 0x1d4f78 }), u, v, 0.12, false)
  addBox(root, 6.8, 0.42, 0.55, new THREE.MeshStandardMaterial({ color: 0x1e3a5f }), u, v + 0.15, 0.42, false)
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 7.2, 18, 1, true, 0, Math.PI), shell)
  arch.position.copy(pitchToWorld(u, v - 0.15, 0.2))
  arch.rotation.z = Math.PI / 2
  arch.rotation.y = yawFromPitch()
  arch.castShadow = true
  root.add(arch)
}

function addRailings(root: THREE.Group): void {
  const mat = new THREE.MeshStandardMaterial({ color: RAIL, roughness: 0.45, metalness: 0.25 })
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
  opts: { u0: number; u1: number; vInner: number; vOuter: number; rows: number; baseH: number; rise: number; color: number; wallColor: number },
): void {
  const depth = Math.abs(opts.vOuter - opts.vInner)
  const sign = opts.vOuter > opts.vInner ? 1 : -1
  const length = Math.abs(opts.u1 - opts.u0)
  const midU = (opts.u0 + opts.u1) / 2
  for (let r = 0; r < opts.rows; r++) {
    const v = opts.vInner + sign * ((r + 0.5) * (depth / opts.rows))
    const y = opts.baseH + r * opts.rise
    const tier = addBox(
      root,
      length,
      opts.rise + 0.08,
      depth / opts.rows + 0.02,
      standMaterial(opts.color),
      midU,
      v,
      y,
    )
    occluders.push(tier)
  }
  const backH = opts.baseH + opts.rows * opts.rise + 1.6
  const wall = addBox(root, length + 0.4, backH, 0.45, standMaterial(opts.wallColor), midU, opts.vOuter + sign * 0.2, backH / 2)
  occluders.push(wall)
}

function buildEndStand(
  root: THREE.Group,
  occluders: THREE.Object3D[],
  opts: { v0: number; v1: number; uInner: number; uOuter: number; rows: number; color: number; wallColor: number },
): void {
  const depth = Math.abs(opts.uOuter - opts.uInner)
  const sign = opts.uOuter > opts.uInner ? 1 : -1
  const width = Math.abs(opts.v1 - opts.v0)
  const midV = (opts.v0 + opts.v1) / 2
  for (let r = 0; r < opts.rows; r++) {
    const u = opts.uInner + sign * ((r + 0.5) * (depth / opts.rows))
    const y = 0.7 + r * 0.38
    const tier = addBox(root, depth / opts.rows + 0.02, 0.46, width, standMaterial(opts.color), u, midV, y)
    occluders.push(tier)
  }
  const backH = 0.7 + opts.rows * 0.38 + 1.8
  const wall = addBox(root, 0.5, backH, width + 0.6, standMaterial(opts.wallColor), opts.uOuter + sign * 0.3, midV, backH / 2)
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
    new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.38, metalness: 0.12, side: THREE.DoubleSide }),
  )
  roof.castShadow = true
  roof.receiveShadow = true
  root.add(roof)
  occluders.push(roof)

  const under = roof.clone()
  under.material = new THREE.MeshStandardMaterial({ color: 0x2a333c, roughness: 0.7, side: THREE.BackSide })
  under.position.y -= 0.08
  root.add(under)

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x2c3a46, metalness: 0.45, roughness: 0.4 })
  for (const u of [-48, -36, -24, -12, 0, 12, 24, 36, 48]) {
    const pts: THREE.Vector3[] = []
    for (let j = 0; j <= 16; j++) {
      const t = j / 16
      const v = vBack + (vFront - vBack) * t
      pts.push(pitchToWorld(u, v, roofHeight(t) - 0.28))
    }
    const curve = new THREE.CatmullRomCurve3(pts)
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.09, 6, false), trussMat)
    rib.castShadow = true
    root.add(rib)
  }
  for (const t of [0.18, 0.48, 0.78]) {
    const v = vBack + (vFront - vBack) * t
    const y = roofHeight(t) - 0.32
    addBox(root, 108, 0.08, 0.08, trussMat, 0, v, y, false)
  }

  const lip = addBox(root, 108, 0.35, 0.55, new THREE.MeshStandardMaterial({ color: 0xe8eef2 }), 0, vFront, roofHeight(1) - 0.1)
  occluders.push(lip)

  for (const u of [-48, -24, 0, 24, 48]) {
    addBox(root, 0.28, 9.2, 0.28, standMaterial(0x4b5b66), u, -58.6, 4.7)
  }

  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 7.2),
    new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.55 }),
  )
  placeFacing(fascia, 0, -60.4, 6.4, 'wnw')
  root.add(fascia)

  const facadeWall = addBox(root, 108, 8.4, 0.5, standMaterial(0x1496c4), 0, -60.1, 4.2)
  occluders.push(facadeWall)
}

function buildPressAndPalco(root: THREE.Group, occluders: THREE.Object3D[]): void {
  for (let i = -2; i <= 2; i++) {
    const cabin = addBox(
      root,
      4.4,
      2.3,
      3.1,
      new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.45 }),
      i * 8.4,
      -56.4,
      12.4,
    )
    occluders.push(cabin)
    const glass = addBox(
      root,
      3.6,
      1.2,
      0.08,
      new THREE.MeshStandardMaterial({ color: 0x9ad8f5, transparent: true, opacity: 0.55, metalness: 0.3 }),
      i * 8.4,
      -54.7,
      12.5,
      false,
    )
    glass.castShadow = false
  }
}

function buildOrienteDetails(root: THREE.Group): void {
  const stairMat = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.55 })
  for (const u of [-40, -24, -8, 8, 24, 40]) {
    addBox(root, 1.15, 6.4, 0.55, stairMat, u, 49.2, 3.5, false)
  }
  addBox(root, 104, 2.4, 0.35, standMaterial(CELESTE_SOFT), 0, 57.4, 8.4)
}

function buildScoreboard(root: THREE.Group): void {
  addBox(root, 0.7, 3.2, 0.7, standMaterial(0x1f2933), -5.2, 58.2, 10.6)
  addBox(root, 0.7, 3.2, 0.7, standMaterial(0x1f2933), 5.2, 58.2, 10.6)
  addBox(root, 13.2, 6.6, 0.45, standMaterial(0x111827), 0, 58.1, 13.4)
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 5.7),
    new THREE.MeshStandardMaterial({
      map: canvasTexture((ctx, w, h) => {
        ctx.fillStyle = '#05080c'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#38BDF8'
        ctx.font = 'bold 54px Arial'
        ctx.textAlign = 'center'
        ctx.fillText('CRISTAL  1 - 0', w / 2, h / 2 - 8)
        ctx.fillStyle = '#ffffff'
        ctx.font = '28px Arial'
        ctx.fillText('GALLARDO', w / 2, h / 2 + 40)
      }, 512, 256),
      emissive: 0x123044,
      emissiveIntensity: 0.45,
    }),
  )
  placeFacing(board, 0, 57.8, 13.4, 'wnw')
  root.add(board)
}

function buildPopularCurve(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const rows = 11
  const steps = 16
  for (let r = 0; r < rows; r++) {
    const radius = 6.4 + r * 0.68
    const y = 0.72 + r * 0.36
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2)
      const u = HALF_L + 2.2 + Math.cos(a) * radius
      const v = 31.2 + Math.sin(a) * radius
      const tier = addBox(root, 2.1, 0.4, 1.35, standMaterial(CELESTE_SOFT), u, v, y)
      occluders.push(tier)
    }
  }
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.1),
    new THREE.MeshStandardMaterial({ map: xtremoTexture(), roughness: 0.6, side: THREE.DoubleSide }),
  )
  placeFacing(banner, HALF_L + 18.4, -18, 6.4, 'ssw')
  root.add(banner)
  addBox(root, 1.2, 7.5, 18, standMaterial(0x9aa3a8), HALF_L + 20.2, -8, 3.8)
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
  const talud = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ map: taludTexture(), roughness: 0.82, side: THREE.DoubleSide }),
  )
  talud.receiveShadow = true
  talud.castShadow = true
  root.add(talud)
  occluders.push(talud)

  const topWall = addBox(root, 0.45, 2.2, 70, standMaterial(0x8fd4ea), -(HALF_L + 12.8), 0, 5.6)
  occluders.push(topWall)

  const signBoard = addBox(root, 0.32, 4.2, 14.4, standMaterial(0xf7fbff), -(HALF_L + 11.7), -16.5, 7.6)
  occluders.push(signBoard)
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 3.9),
    new THREE.MeshStandardMaterial({ map: estadioSignTexture(), roughness: 0.5, side: THREE.DoubleSide }),
  )
  placeFacing(sign, -(HALF_L + 11.45), -16.5, 7.6, 'nne')
  root.add(sign)

  const bannerBoard = addBox(root, 0.32, 4.6, 20.4, standMaterial(0x0b3f78), -(HALF_L + 11.7), 9.4, 7.7)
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

  const netMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  })
  for (const v of [-34.2, 34.2]) {
    const net = new THREE.Mesh(new THREE.PlaneGeometry(11, 6.2), netMat)
    placeFacing(net, -(HALF_L + 7.6), v, 3.2, v < 0 ? 'ese' : 'wnw')
    root.add(net)
    addBox(root, 0.12, 6.2, 0.12, standMaterial(0x1f2933), -(HALF_L + 3.4), v, 3.1, false)
    addBox(root, 0.12, 6.2, 0.12, standMaterial(0x1f2933), -(HALF_L + 11.6), v, 3.1, false)
  }
}

function buildSponsors(root: THREE.Group): void {
  const boards: Array<{ u: number; v: number; face: 'nne' | 'ssw' | 'ese' | 'wnw' }> = []
  for (let i = 0; i < 12; i++) {
    const u = -HALF_L + 6 + i * ((PITCH_L() - 12) / 11)
    boards.push({ u, v: -HALF_W - 1.2, face: 'ese' })
    boards.push({ u, v: HALF_W + 1.2, face: 'wnw' })
  }
  for (let i = 0; i < 6; i++) {
    const v = -HALF_W + 8 + i * ((PITCH_W() - 16) / 5)
    boards.push({ u: -HALF_L - 1.25, v, face: 'nne' })
    boards.push({ u: HALF_L + 1.25, v, face: 'ssw' })
  }
  boards.forEach((b, i) => {
    const sponsor = SPONSORS[i % SPONSORS.length]
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 0.9),
      new THREE.MeshStandardMaterial({ map: sponsorTexture(sponsor, '#0b0f14', '#f8fafc'), roughness: 0.5 }),
    )
    placeFacing(mesh, b.u, b.v, 0.55, b.face)
    root.add(mesh)
  })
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
    case 'occidente-conadis':
      return { u0: -8, u1: 8, vInner: -40.6, rows: 1 }
    case 'oriente-1955':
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
      const y = 1.05 + fila * 0.4 + (sector.id === 'palco-platino' || sector.id === 'occidente-vip' ? 3.2 : 0)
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
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.05 })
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

function buildInteriors(root: THREE.Group): void {
  const wall = new THREE.MeshStandardMaterial({ color: 0xe7f6fc, roughness: 0.7 })
  const floor = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.6 })
  const stripe = new THREE.MeshStandardMaterial({ color: CELESTE, roughness: 0.55 })

  addBox(root, 4.2, 0.12, 22, floor, 0, -51.5, 0.08, false)
  addBox(root, 0.18, 3.1, 22, wall, -2.2, -51.5, 1.55, false)
  addBox(root, 0.18, 3.1, 22, wall, 2.2, -51.5, 1.55, false)
  addBox(root, 4.4, 0.16, 22, stripe, 0, -51.5, 3.15, false)
  const tunnelSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.7),
    new THREE.MeshStandardMaterial({
      map: sponsorTexture('SALIDA AL CAMPO', '#00A8E8', '#ffffff'),
    }),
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
    addBox(root, 1.2, 2.1, 0.55, new THREE.MeshStandardMaterial({ color: i % 2 ? WHITE : CELESTE }), u, -72.6, 1.15, false)
  }
  addBox(root, 6.5, 0.45, 1.1, new THREE.MeshStandardMaterial({ color: 0x155e75 }), 0, -68.2, 0.4, false)

  const crest = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.4),
    new THREE.MeshStandardMaterial({
      map: canvasTexture((ctx, w, h) => {
        ctx.fillStyle = '#00A8E8'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#ffffff'
        ctx.font = 'bold 180px Arial'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('SC', w / 2, h / 2 + 8)
      }, 256, 256),
    }),
  )
  placeFacing(crest, 0, -73.4, 2.1, 'ese')
  root.add(crest)
}

function ribbon(points: number[][], width: number, y: number, color: number, root: THREE.Group): void {
  if (points.length < 2) return
  const positions: number[] = []
  const indices: number[] = []
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)]
    const next = points[Math.min(points.length - 1, i + 1)]
    const dx = next[0] - prev[0]
    const dz = next[1] - prev[1]
    const len = Math.hypot(dx, dz) || 1
    const nx = (-dz / len) * (width / 2)
    const nz = (dx / len) * (width / 2)
    positions.push(points[i][0] + nx, y, points[i][1] + nz, points[i][0] - nx, y, points[i][1] - nz)
    if (i < points.length - 1) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }))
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
    new THREE.TubeGeometry(curve, 36, 0.62, 8, false),
    new THREE.MeshStandardMaterial({ color: YELLOW, metalness: 0.35, roughness: 0.4 }),
  )
  arch.castShadow = true
  root.add(arch)
}

function buildSurroundings(root: THREE.Group): { water: THREE.Mesh; uniforms: { uTime: { value: number } } } {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(520, 48),
    new THREE.MeshStandardMaterial({ color: 0x8b9a78, roughness: 1 }),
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
    new THREE.MeshStandardMaterial({ color: 0xb7c2b0, roughness: 0.95 }),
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
  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.08 + uTime * 1.4) * 0.08 + cos(p.y * 0.07 + uTime) * 0.05;
        vec4 world = modelMatrix * vec4(p, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      void main() {
        float wave = sin(vWorld.x * 0.15 + uTime * 1.6) * 0.5 + 0.5;
        vec3 deep = vec3(0.05, 0.28, 0.38);
        vec3 shallow = vec3(0.18, 0.55, 0.62);
        vec3 col = mix(deep, shallow, wave * 0.45 + 0.2);
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  })
  const water = new THREE.Mesh(new THREE.ShapeGeometry(riverShape), waterMat)
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.18
  root.add(water)

  const bank = geometry.rioWater.filter((p) => p[1] > 60 && p[1] < 120 && p[0] > -90 && p[0] < 140)
  ribbon(bank, 3.2, -0.15, 0x7eb7c9, root)
  ribbon(bank, 1.1, 0.7, 0x9ad0de, root)

  geometry.viaEvitamiento.forEach((way) => ribbon(way.pts, 14, 0.05, 0x3f4650, root))
  geometry.lineaAmarilla.forEach((way) => ribbon(way.pts, way.bridge ? 12 : 13, way.bridge ? 4.2 : 0.06, 0x4b5563, root))
  geometry.moralesDuarez.forEach((way) => ribbon(way.pts, 8, 0.04, 0x5b6470, root))

  const deck = geometry.puenteEjercito.find((w) => w.pts.length >= 4)
  if (deck) {
    const shape = new THREE.Shape()
    deck.pts.forEach((p, i) => {
      if (i === 0) shape.moveTo(p[0], -p[1])
      else shape.lineTo(p[0], -p[1])
    })
    const bridge = new THREE.Mesh(
      new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.7 }),
    )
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
    const railMat = new THREE.MeshStandardMaterial({ color: YELLOW, metalness: 0.3, roughness: 0.45 })
    for (const pair of [[leftA, leftB], [rightA, rightB]] as const) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, pair[0].distanceTo(pair[1])), railMat)
      rail.position.copy(pair[0].clone().add(pair[1]).multiplyScalar(0.5))
      rail.position.y = 6.3
      rail.lookAt(pair[1])
      root.add(rail)
    }
  }
  geometry.puenteEjercito.filter((w) => w.pts.length === 2).forEach((way) => ribbon(way.pts, 3.2, 5.4, 0x4b5563, root))

  const cityMat = new THREE.MeshStandardMaterial({ color: 0xc5ced4, roughness: 0.85 })
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2
    const r = 250 + (i % 4) * 18
    const h = 10 + (i % 5) * 4
    let x = Math.cos(ang) * r
    let z = Math.sin(ang) * r
    if (pointInRing(x, z, geometry.rioWater)) {
      x = Math.cos(ang) * (r + 46)
      z = Math.sin(ang) * (r + 46)
    }
    if (pointInRing(x, z, geometry.rioWater)) continue
    const b = new THREE.Mesh(new THREE.BoxGeometry(16, h, 12), cityMat)
    b.position.set(x, h / 2 - 0.2, z)
    b.castShadow = true
    root.add(b)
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
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ea, metalness: 0.4, roughness: 0.35 })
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
  const wallMat = standMaterial(0x1496c4)
  for (let i = 0; i < geometry.standsOuter.length - 1; i++) {
    const a = geometry.standsOuter[i]
    const b = geometry.standsOuter[i + 1]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    // El anillo OSM salta de un lado al otro: esos cordones cruzaban el césped.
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
    u0: -52, u1: 52, vInner: -40.8, vOuter: -56.5, rows: 16, baseH: 0.7, rise: 0.42, color: 0x8ecae0, wallColor: 0x1496c4,
  })
  buildStandBlock(root, occluders, {
    u0: -52, u1: 52, vInner: 40.6, vOuter: 56.8, rows: 12, baseH: 0.55, rise: 0.38, color: 0x6ebad4, wallColor: CELESTE_SOFT,
  })
  buildEndStand(root, occluders, {
    v0: -32, v1: 30, uInner: HALF_L + 4.4, uOuter: HALF_L + 17.2, rows: 13, color: 0x7ec8e3, wallColor: CELESTE_SOFT,
  })
  buildPopularCurve(root, occluders)
  buildSurTalud(root, occluders)
  buildRoof(root, occluders)
  buildPressAndPalco(root, occluders)
  buildOrienteDetails(root)
  buildScoreboard(root)
  buildSponsors(root)
  buildInteriors(root)
  buildOuterWalls(root)

  const { seats, mesh, highlight } = buildSeats(root)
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
  }
}
