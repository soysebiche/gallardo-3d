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
const WHITE = 0xf4fbff
const CONCRETE = 0xc5d0d6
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
    ctx.font = 'bold 72px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w / 2, h / 2 + 4)
  }, 512, 128)
}

function facadeTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#0b6f98'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#e8f7ff'
    ctx.fillRect(0, 0, w, 18)
    ctx.fillRect(0, h - 18, w, 18)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 64px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SPORTING CRISTAL', w / 2, h / 2 - 10)
    ctx.font = 'bold 36px Arial, sans-serif'
    ctx.fillText('ESTADIO ALBERTO GALLARDO', w / 2, h / 2 + 42)
  }, 1024, 256)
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
  // w corre a lo largo del eje NNE (local Z) y d a lo ancho (local X).
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(d, h, w), material)
  const pos = pitchToWorld(u, v, y)
  mesh.position.copy(pos)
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
    new THREE.PlaneGeometry(PITCH_W() + 10, PITCH_L() + 10),
    new THREE.MeshStandardMaterial({ color: 0x3d7a45, roughness: 1 }),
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

  addBench(root, -10, -HALF_W - 2.3, CELESTE)
  addBench(root, 10, -HALF_W - 2.3, 0xd9dee3)
  addBox(root, 8, 0.08, 1.4, new THREE.MeshStandardMaterial({ color: 0x1d4f78 }), -10, -HALF_W - 1.5, 0.05, false)
  addBox(root, 8, 0.08, 1.4, new THREE.MeshStandardMaterial({ color: 0x6b7280 }), 10, -HALF_W - 1.5, 0.05, false)
}

function PITCH_L(): number {
  return 107.69
}
function PITCH_W(): number {
  return 72.77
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

function addBench(root: THREE.Group, u: number, v: number, color: number): void {
  addBox(root, 7.2, 0.45, 0.7, new THREE.MeshStandardMaterial({ color }), u, v, 0.4)
  addBox(root, 7.4, 1.5, 0.08, new THREE.MeshStandardMaterial({ color: 0xd7eef8, transparent: true, opacity: 0.45 }), u, v - 0.45, 1.15, false)
}

function standMaterial(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.04 })
}

function buildStandBlock(
  root: THREE.Group,
  occluders: THREE.Object3D[],
  opts: { u0: number; u1: number; vInner: number; vOuter: number; rows: number; baseH: number; rise: number; color: number },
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
      standMaterial(r % 2 === 0 ? opts.color : 0xb7c4cb),
      midU,
      v,
      y,
    )
    occluders.push(tier)
  }
  const backH = opts.baseH + opts.rows * opts.rise + 1.4
  const wall = addBox(root, length + 0.4, backH, 0.45, standMaterial(0x8ea0aa), midU, opts.vOuter + sign * 0.2, backH / 2)
  occluders.push(wall)
}

function buildEndStand(
  root: THREE.Group,
  occluders: THREE.Object3D[],
  opts: { v0: number; v1: number; uInner: number; uOuter: number; rows: number; color: number },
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
}

function buildRoof(root: THREE.Group, occluders: THREE.Object3D[]): void {
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd9e7ee, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide })
  const roof = addBox(root, 108, 0.45, 22, roofMat, 0, -48.5, 15.2)
  roof.rotation.x = 0
  // slight cantilever tilt toward the pitch
  roof.rotateX(-0.06)
  occluders.push(roof)
  const lip = addBox(root, 108, 0.7, 1.1, new THREE.MeshStandardMaterial({ color: CELESTE }), 0, -38.2, 14.3)
  occluders.push(lip)
  for (const u of [-48, -24, 0, 24, 48]) {
    addBox(root, 0.35, 14.5, 0.35, standMaterial(0x6d7c86), u, -58.5, 7.4)
  }
  const fascia = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 8),
    new THREE.MeshStandardMaterial({ map: facadeTexture(), roughness: 0.6 }),
  )
  fascia.position.copy(pitchToWorld(0, -60.2, 8.2))
  fascia.rotation.y = yawFromPitch() + Math.PI / 2
  root.add(fascia)
}

function buildPressAndPalco(root: THREE.Group, occluders: THREE.Object3D[]): void {
  for (let i = -3; i <= 3; i++) {
    const cabin = addBox(
      root,
      4.2,
      2.4,
      3.2,
      new THREE.MeshStandardMaterial({ color: 0x123044, roughness: 0.4 }),
      i * 5.2,
      -57.2,
      13.6,
    )
    occluders.push(cabin)
    const glass = addBox(
      root,
      3.6,
      1.3,
      0.08,
      new THREE.MeshStandardMaterial({ color: 0x9ad8f5, transparent: true, opacity: 0.55, metalness: 0.3 }),
      i * 5.2,
      -55.5,
      13.7,
      false,
    )
    glass.castShadow = false
  }
}

function buildScoreboard(root: THREE.Group): void {
  addBox(root, 1.2, 8, 1.2, standMaterial(0x334049), 16, 57.5, 4)
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 6),
    new THREE.MeshStandardMaterial({
      map: canvasTexture((ctx, w, h) => {
        ctx.fillStyle = '#041018'
        ctx.fillRect(0, 0, w, h)
        ctx.fillStyle = '#38BDF8'
        ctx.font = 'bold 54px Arial'
        ctx.textAlign = 'center'
        ctx.fillText('CRISTAL  1 - 0', w / 2, h / 2 - 10)
        ctx.fillStyle = '#ffffff'
        ctx.font = '32px Arial'
        ctx.fillText('GALLARDO', w / 2, h / 2 + 42)
      }, 512, 256),
      emissive: 0x123044,
      emissiveIntensity: 0.4,
    }),
  )
  board.position.copy(pitchToWorld(16, 56.6, 10.2))
  board.rotation.y = yawFromPitch() + Math.PI
  root.add(board)
}

function buildSponsors(root: THREE.Group): void {
  const palette: Array<[string, string]> = [
    ['#111827', '#ffffff'],
    ['#00A8E8', '#ffffff'],
    ['#ffffff', '#0b3a52'],
    ['#0f172a', '#f8fafc'],
    ['#0369a1', '#ffffff'],
    ['#e0f2fe', '#075985'],
  ]
  const boards: Array<{ u: number; v: number; rot: number }> = []
  for (let i = 0; i < 12; i++) {
    const u = -HALF_L + 6 + i * ((PITCH_L() - 12) / 11)
    boards.push({ u, v: -HALF_W - 1.15, rot: 0 })
    boards.push({ u, v: HALF_W + 1.15, rot: Math.PI })
  }
  for (let i = 0; i < 6; i++) {
    const v = -HALF_W + 8 + i * ((PITCH_W() - 16) / 5)
    boards.push({ u: -HALF_L - 1.15, v, rot: Math.PI / 2 })
    boards.push({ u: HALF_L + 1.15, v, rot: -Math.PI / 2 })
  }
  boards.forEach((b, i) => {
    const sponsor = SPONSORS[i % SPONSORS.length]
    const [bg, fg] = palette[i % palette.length]
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 0.9),
      new THREE.MeshStandardMaterial({ map: sponsorTexture(sponsor, bg, fg), roughness: 0.5 }),
    )
    mesh.position.copy(pitchToWorld(b.u, b.v, 0.55))
    mesh.rotation.y = yawFromPitch() + b.rot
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
        if (sector.id === 'occidente-a' || sector.id === 'occidente-b' || sector.id === 'occidente-c' || sector.id === 'occidente-d') {
          // keep central zones clear of the laterals visually; already banded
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
    const whiteSeat = seat.asiento % 2 === 0 || seat.fila % 5 === 0
    color.set(whiteSeat ? WHITE : CELESTE)
    if (seat.sectorId === 'popular-norte' && seat.fila > 8) color.set(0x7dd3fc)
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

  // Túnel desde el centro de Occidente hacia el campo.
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
  tunnelSign.position.copy(pitchToWorld(0, -42.2, 2.5))
  tunnelSign.rotation.y = yawFromPitch()
  root.add(tunnelSign)

  // Vestuario local.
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
  crest.position.copy(pitchToWorld(0, -73.4, 2.1))
  crest.rotation.y = yawFromPitch()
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

  // Terraplén del lado del estadio.
  const bank = geometry.rioWater.filter((p) => p[1] > 60 && p[1] < 120 && p[0] > -90 && p[0] < 140)
  ribbon(bank, 3.2, -0.15, 0x8d8478, root)
  ribbon(bank, 1.1, 0.7, 0x9aa3a8, root)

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
    const railMat = new THREE.MeshStandardMaterial({ color: 0xd6dde2 })
    for (const p of deck.pts) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), railMat)
      post.position.set(p[0], 5.9, p[1])
      root.add(post)
    }
  }
  geometry.puenteEjercito.filter((w) => w.pts.length === 2).forEach((way) => ribbon(way.pts, 3.2, 5.4, 0x9f1239, root))

  // Siluetas urbanas lejanas, sin texturas externas.
  const cityMat = new THREE.MeshStandardMaterial({ color: 0xc5ced4, roughness: 0.85 })
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2
    const r = 250 + (i % 4) * 18
    const h = 10 + (i % 5) * 4
    const b = new THREE.Mesh(new THREE.BoxGeometry(16, h, 12), cityMat)
    b.position.set(Math.cos(ang) * r, h / 2 - 0.2, Math.sin(ang) * r)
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

export function buildWorld(): WorldHandles {
  const root = new THREE.Group()
  const occluders: THREE.Object3D[] = []

  buildPitch(root)
  buildStandBlock(root, occluders, {
    u0: -52, u1: 52, vInner: -40.8, vOuter: -56.5, rows: 16, baseH: 0.7, rise: 0.42, color: 0x9eb0ba,
  })
  buildStandBlock(root, occluders, {
    u0: -52, u1: 52, vInner: 40.6, vOuter: 56.8, rows: 15, baseH: 0.65, rise: 0.4, color: 0xa8b6be,
  })
  buildEndStand(root, occluders, { v0: -34, v1: 34, uInner: HALF_L + 4.4, uOuter: HALF_L + 17.2, rows: 13, color: 0x93c5d6 })
  buildEndStand(root, occluders, { v0: -30, v1: 30, uInner: -(HALF_L + 3.4), uOuter: -(HALF_L + 10.2), rows: 7, color: 0x8aa0aa })
  buildRoof(root, occluders)
  buildPressAndPalco(root, occluders)
  buildScoreboard(root)
  buildSponsors(root)
  buildInteriors(root)

  // Muro exterior siguiendo la huella OSM.
  const wallMat = standMaterial(CONCRETE)
  for (let i = 0; i < geometry.standsOuter.length - 1; i++) {
    const a = geometry.standsOuter[i]
    const b = geometry.standsOuter[i + 1]
    const dx = b[0] - a[0]
    const dz = b[1] - a[1]
    const len = Math.hypot(dx, dz)
    if (len < 0.4) continue
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 3.2, 0.4), wallMat)
    mesh.position.set((a[0] + b[0]) / 2, 1.6, (a[1] + b[1]) / 2)
    mesh.rotation.y = Math.atan2(dx, dz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    root.add(mesh)
  }

  const { seats, mesh, highlight } = buildSeats(root)
  const surroundings = buildSurroundings(root)
  const floodPositions = buildFloodTowers(root)

  // Marca de norte verdadero junto a la explanada.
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
