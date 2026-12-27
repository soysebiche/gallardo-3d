import * as THREE from 'three'
import { ESE, HALF_L, HALF_W, LONG, pitchToWorld } from './frame'

export type BoardFace = 'nne' | 'ssw' | 'ese' | 'wnw'

export interface LedBoardHandle {
  material: THREE.MeshStandardMaterial
}

interface SponsorDef {
  id: string
  file: string
  bg: string
  accent: string
  kind: 'brand' | 'club'
}

interface RunSpec {
  face: BoardFace
  u: number
  v: number
  length: number
  alongU: boolean
  sequenceOffset: number
}

interface StripRecord {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  texture: THREE.CanvasTexture
  length: number
  sequenceOffset: number
}

const TILT = THREE.MathUtils.degToRad(7)
const BOARD_H = 1.0
const BOARD_BOTTOM = 0.035
const TOUCH_OFFSET = 1.28
const GOAL_OFFSET = 1.32
const PANEL_M = 6.4
const CABINET_M = 1.28
const STRIP_H = 256
const MAX_STRIP_W = 4096

const SPONSORS_2026: SponsorDef[] = [
  { id: 'puma', file: '/sponsors/puma-white.png', bg: '#111111', accent: '#E31837', kind: 'brand' },
  { id: '1xbet', file: '/sponsors/1xbet-white.png', bg: '#1A568A', accent: '#00A8E8', kind: 'brand' },
  { id: 'caja-piura', file: '/sponsors/caja-piura-white.png', bg: '#D41920', accent: '#FFFFFF', kind: 'brand' },
  { id: 'gwm', file: '/sponsors/gwm-white.png', bg: '#181C24', accent: '#E11D48', kind: 'brand' },
  { id: 'pagoefectivo', file: '/sponsors/pagoefectivo-dark.png', bg: '#FFD000', accent: '#111827', kind: 'brand' },
  { id: 'alkofarma', file: '/sponsors/alkofarma-white.png', bg: '#007A63', accent: '#FFFFFF', kind: 'brand' },
  { id: 'altos', file: '/sponsors/altos-white.png', bg: '#0D254C', accent: '#38BDF8', kind: 'brand' },
  { id: 'sporade', file: '/sponsors/sporade-white.png', bg: '#0052A5', accent: '#00D4FF', kind: 'brand' },
  { id: 'cristal', file: '/sponsors/cristal-white.png', bg: '#0B2241', accent: '#D4AF37', kind: 'brand' },
  { id: 'jetsmart', file: '/sponsors/jetsmart-white.png', bg: '#0C2340', accent: '#C8102E', kind: 'brand' },
]

const CLUB_PANEL: SponsorDef = {
  id: 'cristal-club',
  file: '/sponsors/sporting-cristal-crest.png',
  bg: '#0EA5E9',
  accent: '#FFFFFF',
  kind: 'club',
}

const SEQUENCE: SponsorDef[] = [
  SPONSORS_2026[0],
  SPONSORS_2026[1],
  SPONSORS_2026[2],
  SPONSORS_2026[3],
  CLUB_PANEL,
  SPONSORS_2026[4],
  SPONSORS_2026[5],
  SPONSORS_2026[6],
  SPONSORS_2026[7],
  SPONSORS_2026[8],
  SPONSORS_2026[9],
  CLUB_PANEL,
]

const ORI_BACK = 40.6 + 13 * 0.86 + 1.0
const ORI_TOP = 0.55 + 13 * 0.39
const PN_BACK = HALF_L + 4.6 + 13 * 0.8 + 1.0
const PN_TOP = 0.6 + 13 * 0.38

const logoImages = new Map<string, HTMLImageElement>()
let logosRequested = false

function vecFromPitch(axis: THREE.Vector2, sign = 1): THREE.Vector3 {
  return new THREE.Vector3(axis.x * sign, 0, axis.y * sign)
}

function faceAxes(face: BoardFace): { facing: THREE.Vector3; right: THREE.Vector3; outward: THREE.Vector3 } {
  if (face === 'ese') {
    return { facing: vecFromPitch(ESE), right: vecFromPitch(LONG), outward: vecFromPitch(ESE, -1) }
  }
  if (face === 'wnw') {
    return { facing: vecFromPitch(ESE, -1), right: vecFromPitch(LONG, -1), outward: vecFromPitch(ESE) }
  }
  if (face === 'nne') {
    return { facing: vecFromPitch(LONG), right: vecFromPitch(ESE), outward: vecFromPitch(LONG, -1) }
  }
  return { facing: vecFromPitch(LONG, -1), right: vecFromPitch(ESE, -1), outward: vecFromPitch(LONG) }
}

function runQuaternion(face: BoardFace, tilted: boolean): THREE.Quaternion {
  const { facing, right } = faceAxes(face)
  const up = new THREE.Vector3(0, 1, 0)
  const basis = new THREE.Matrix4().makeBasis(right, up, facing)
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis)
  if (!tilted) return quat
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT)
  return quat.multiply(tilt)
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

function configureTexture(texture: THREE.CanvasTexture, anisotropy: number): void {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
}

function ledMaterial(texture: THREE.CanvasTexture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: texture,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: texture,
    emissiveIntensity: 0.15,
    roughness: 0.28,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}

function paintLedGrain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.045)'
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1)
  ctx.fillStyle = 'rgba(0,0,0,0.07)'
  for (let x = 0; x < w; x += 3) ctx.fillRect(x, 0, 1, h)
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  padX: number,
  padY: number,
): void {
  const maxW = Math.max(8, w - padX * 2)
  const maxH = Math.max(8, h - padY * 2)
  const scale = Math.min(maxW / img.width, maxH / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function paintPanel(
  ctx: CanvasRenderingContext2D,
  sponsor: SponsorDef,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = sponsor.bg
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = sponsor.accent
  ctx.fillRect(x, y, w, Math.max(4, h * 0.045))
  ctx.fillRect(x, y + h - Math.max(5, h * 0.055), w, Math.max(5, h * 0.055))
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(x, y + h * 0.045, w, Math.max(2, h * 0.02))

  const img = logoImages.get(sponsor.file)
  if (img) {
    const padX = sponsor.kind === 'club' ? w * 0.28 : w * 0.1
    const padY = sponsor.kind === 'club' ? h * 0.12 : h * 0.16
    drawLogo(ctx, img, x, y, w, h, padX, padY)
  }

  ctx.fillStyle = 'rgba(8,10,14,0.55)'
  ctx.fillRect(x, y, 3, h)
  ctx.fillRect(x + w - 3, y, 3, h)
}

function paintStrip(record: StripRecord): void {
  const { ctx, canvas, length, sequenceOffset } = record
  const w = canvas.width
  const h = canvas.height
  const panels = Math.max(1, Math.round(length / PANEL_M))
  const pw = w / panels
  ctx.clearRect(0, 0, w, h)
  for (let i = 0; i < panels; i++) {
    const sponsor = SEQUENCE[(sequenceOffset + i) % SEQUENCE.length]
    paintPanel(ctx, sponsor, i * pw, 0, pw, h)
  }
  paintLedGrain(ctx, w, h)
  record.texture.needsUpdate = true
}

function paintStandPanel(sponsor: SponsorDef, w: number, h: number, anisotropy: number): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(w, h)
  paintPanel(ctx, sponsor, 0, 0, w, h)
  paintLedGrain(ctx, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  configureTexture(texture, anisotropy)
  return texture
}

function stripSize(length: number): { w: number; h: number } {
  const panels = Math.max(1, Math.round(length / PANEL_M))
  const w = Math.min(MAX_STRIP_W, Math.max(1024, panels * 1024))
  return { w, h: STRIP_H }
}

function loadLogo(file: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      logoImages.set(file, img)
      resolve()
    }
    img.onerror = () => resolve()
    img.src = file
  })
}

function requestLogos(onReady: () => void): void {
  if (logosRequested) {
    if (logoImages.size > 0) onReady()
    return
  }
  logosRequested = true
  const files = [...SPONSORS_2026.map((s) => s.file), CLUB_PANEL.file]
  void Promise.all(files.map(loadLogo)).then(onReady)
}

function perimeterRuns(): RunSpec[] {
  const touchV = HALF_W + TOUCH_OFFSET
  const goalU = HALF_L + GOAL_OFFSET
  const corner = 2.35
  const dugoutInner = 7.7
  const dugoutOuter = 16.75
  const tunnel = 2.7
  const runs: RunSpec[] = []

  const occidente: Array<[number, number]> = [
    [-HALF_L + corner, -dugoutOuter],
    [-dugoutInner, -tunnel],
    [tunnel, dugoutInner],
    [dugoutOuter, HALF_L - corner],
  ]
  occidente.forEach(([u0, u1], i) => {
    runs.push({
      face: 'ese',
      u: (u0 + u1) / 2,
      v: -touchV,
      length: u1 - u0,
      alongU: true,
      sequenceOffset: i * 2,
    })
  })

  runs.push({
    face: 'wnw',
    u: 0,
    v: touchV,
    length: HALF_L * 2 - corner * 2,
    alongU: true,
    sequenceOffset: 3,
  })
  runs.push({
    face: 'ssw',
    u: goalU,
    v: 0,
    length: HALF_W * 2 - corner * 2,
    alongU: false,
    sequenceOffset: 6,
  })
  runs.push({
    face: 'nne',
    u: -goalU,
    v: 0,
    length: HALF_W * 2 - corner * 2,
    alongU: false,
    sequenceOffset: 9,
  })
  return runs
}

function addInstances(
  root: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  name: string,
): void {
  if (matrices.length === 0) return
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length)
  mesh.name = name
  mesh.castShadow = true
  mesh.receiveShadow = true
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  mesh.instanceMatrix.needsUpdate = true
  root.add(mesh)
}

function composeMatrix(
  position: THREE.Vector3,
  quaternion: THREE.Quaternion,
  scale: THREE.Vector3,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(position, quaternion, scale)
}

export interface PerimeterBoardKit {
  group: THREE.Group
  ledBoards: LedBoardHandle[]
  strips: StripRecord[]
  standTextures: THREE.CanvasTexture[]
  anisotropy: number
}

export function buildPerimeterBoards(root: THREE.Group): PerimeterBoardKit {
  const group = new THREE.Group()
  group.name = 'Perimeter_LED_Boards'
  root.add(group)

  const anisotropy = 8
  const strips: StripRecord[] = []
  const ledBoards: LedBoardHandle[] = []
  const metal = new THREE.MeshStandardMaterial({
    color: 0x1b2128,
    roughness: 0.4,
    metalness: 0.58,
  })
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x0d1116,
    roughness: 0.52,
    metalness: 0.28,
  })

  const housingMatrices: THREE.Matrix4[] = []
  const bezelMatrices: THREE.Matrix4[] = []
  const jointMatrices: THREE.Matrix4[] = []
  const strutMatrices: THREE.Matrix4[] = []
  const footMatrices: THREE.Matrix4[] = []

  const faceY = BOARD_BOTTOM + BOARD_H * 0.5 * Math.cos(TILT)
  const runs = perimeterRuns()

  runs.forEach((run) => {
    const size = stripSize(run.length)
    const { canvas, ctx } = makeCanvas(size.w, size.h)
    const texture = new THREE.CanvasTexture(canvas)
    configureTexture(texture, anisotropy)
    const record: StripRecord = {
      canvas,
      ctx,
      texture,
      length: run.length,
      sequenceOffset: run.sequenceOffset,
    }
    paintStrip(record)
    strips.push(record)

    const material = ledMaterial(texture)
    ledBoards.push({ material })

    const quat = runQuaternion(run.face, false)
    const tiltedQuat = runQuaternion(run.face, true)
    const { outward } = faceAxes(run.face)
    const origin = pitchToWorld(run.u, run.v, 0)

    const face = new THREE.Mesh(new THREE.PlaneGeometry(run.length, BOARD_H), material)
    face.name = `LED_Board_${run.face}_${run.u.toFixed(1)}_${run.v.toFixed(1)}`
    face.position.copy(origin).setY(faceY)
    face.quaternion.copy(tiltedQuat)
    face.castShadow = false
    face.receiveShadow = true
    group.add(face)

    const housingPos = origin.clone().addScaledVector(outward, 0.07).setY(faceY)
    housingMatrices.push(composeMatrix(housingPos, tiltedQuat, new THREE.Vector3(run.length + 0.04, BOARD_H + 0.05, 0.1)))

    const topPos = origin.clone().addScaledVector(outward, 0.01)
    topPos.y = BOARD_BOTTOM + BOARD_H * Math.cos(TILT) + 0.02
    topPos.addScaledVector(outward, Math.sin(TILT) * BOARD_H)
    bezelMatrices.push(composeMatrix(topPos, tiltedQuat, new THREE.Vector3(run.length + 0.06, 0.045, 0.08)))

    const botPos = origin.clone().setY(BOARD_BOTTOM + 0.02)
    bezelMatrices.push(composeMatrix(botPos, tiltedQuat, new THREE.Vector3(run.length + 0.06, 0.05, 0.08)))

    const cabinets = Math.max(1, Math.round(run.length / CABINET_M))
    for (let i = 0; i <= cabinets; i++) {
      const t = i / cabinets - 0.5
      const jointPos = origin.clone()
      if (run.alongU) jointPos.add(pitchToWorld(t * run.length, 0, 0))
      else jointPos.add(pitchToWorld(0, t * run.length, 0))
      jointPos.y = faceY
      jointMatrices.push(composeMatrix(jointPos, tiltedQuat, new THREE.Vector3(0.035, BOARD_H + 0.04, 0.07)))
    }

    const strutCount = Math.max(2, Math.round(run.length / 2.6))
    for (let i = 0; i < strutCount; i++) {
      const t = strutCount === 1 ? 0 : i / (strutCount - 1) - 0.5
      const base = origin.clone()
      if (run.alongU) base.add(pitchToWorld(t * run.length * 0.92, 0, 0))
      else base.add(pitchToWorld(0, t * run.length * 0.92, 0))

      const rear = base.clone().addScaledVector(outward, 0.42)
      rear.y = 0.03
      footMatrices.push(composeMatrix(rear, quat, new THREE.Vector3(0.16, 0.04, 0.22)))

      const strutTop = base.clone().addScaledVector(outward, 0.12)
      strutTop.y = BOARD_H * 0.78
      const strutDir = new THREE.Vector3().subVectors(rear.clone().setY(0.06), strutTop)
      const strutLen = strutDir.length()
      const strutMid = strutTop.clone().add(rear.clone().setY(0.06)).multiplyScalar(0.5)
      const strutQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), strutDir.normalize())
      strutMatrices.push(composeMatrix(strutMid, strutQuat, new THREE.Vector3(0.035, strutLen, 0.035)))
    }
  })

  addInstances(group, new THREE.BoxGeometry(1, 1, 1), housingMat, housingMatrices, 'LED_Board_Housings')
  addInstances(group, new THREE.BoxGeometry(1, 1, 1), metal, bezelMatrices, 'LED_Board_Bezels')
  addInstances(group, new THREE.BoxGeometry(1, 1, 1), metal, jointMatrices, 'LED_Board_Joints')
  addInstances(group, new THREE.BoxGeometry(1, 1, 1), metal, strutMatrices, 'LED_Board_Struts')
  addInstances(group, new THREE.BoxGeometry(1, 1, 1), housingMat, footMatrices, 'LED_Board_Feet')

  const kit: PerimeterBoardKit = {
    group,
    ledBoards,
    strips,
    standTextures: [],
    anisotropy,
  }

  requestLogos(() => {
    strips.forEach(paintStrip)
    kit.standTextures.forEach((texture) => {
      const canvas = texture.image as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const sponsorId = texture.userData.sponsorId as string | undefined
      const sponsor = SEQUENCE.find((item) => item.id === sponsorId) ?? SPONSORS_2026.find((item) => item.id === sponsorId)
      if (!sponsor) return
      paintPanel(ctx, sponsor, 0, 0, canvas.width, canvas.height)
      paintLedGrain(ctx, canvas.width, canvas.height)
      texture.needsUpdate = true
    })
  })

  return kit
}

export function setPerimeterAnisotropy(kit: PerimeterBoardKit, maxAnisotropy: number): void {
  const anisotropy = Math.min(8, Math.max(1, maxAnisotropy))
  kit.anisotropy = anisotropy
  kit.strips.forEach((strip) => {
    strip.texture.anisotropy = anisotropy
    strip.texture.needsUpdate = true
  })
  kit.standTextures.forEach((texture) => {
    texture.anisotropy = anisotropy
    texture.needsUpdate = true
  })
}

export function perimeterGlowIntensity(preset: string, nightMix: number, reception: boolean): number {
  if (reception || preset === 'noche' || nightMix > 0.55) return 0.8
  if (preset === 'atardecer') return 0.72
  if (preset === 'tarde') return 0.16
  return 0.14
}

function hideNamed(root: THREE.Object3D, names: string[]): void {
  names.forEach((name) => {
    const obj = root.getObjectByName(name)
    if (obj) obj.visible = false
  })
}

function addStandPanel(
  parent: THREE.Object3D,
  kit: PerimeterBoardKit,
  sponsor: SponsorDef,
  width: number,
  height: number,
  u: number,
  v: number,
  y: number,
  face: BoardFace,
): void {
  const texture = paintStandPanel(sponsor, 1024, 256, kit.anisotropy)
  texture.userData.sponsorId = sponsor.id
  kit.standTextures.push(texture)
  const material = ledMaterial(texture)
  material.emissiveIntensity = 0.18
  kit.ledBoards.push({ material })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
  mesh.name = `Stand_Sponsor_${sponsor.id}`
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.quaternion.copy(runQuaternion(face, false))
  mesh.castShadow = false
  mesh.receiveShadow = true
  parent.add(mesh)
}

export function applyStandSponsorLogos(model: THREE.Object3D, kit: PerimeterBoardKit): void {
  hideNamed(model, [
    'Oriente_SponsorText_0',
    'Oriente_SponsorText_1',
    'Oriente_SponsorText_2',
    'Oriente_SponsorText_3',
    'Oriente_SponsorText_4',
    'Oriente_SponsorText_5',
    'Norte_BannerText_0',
    'Norte_BannerText_1',
    'Norte_BannerText_2',
    'Norte_BannerText_3',
    'CabeceraSur_BannerText',
  ])

  const overlay = new THREE.Group()
  overlay.name = 'Stand_Sponsor_Logos'
  model.add(overlay)

  const orienteSponsors = [
    SPONSORS_2026[2],
    SPONSORS_2026[8],
    SPONSORS_2026[0],
    CLUB_PANEL,
    SPONSORS_2026[1],
    SPONSORS_2026[3],
  ]
  orienteSponsors.forEach((sponsor, i) => {
    const uc = -46.5 + i * 18.6
    addStandPanel(overlay, kit, sponsor, 14.6, 2.35, uc, ORI_BACK - 0.22, ORI_TOP + 1.9, 'wnw')
  })

  const norteSponsors = [SPONSORS_2026[8], SPONSORS_2026[0], SPONSORS_2026[5], CLUB_PANEL]
  norteSponsors.forEach((sponsor, i) => {
    const vc = -24 + i * 16
    addStandPanel(overlay, kit, sponsor, 12.2, 2.15, PN_BACK - 0.2, vc, PN_TOP + 1.8, 'ssw')
  })

  addStandPanel(
    overlay,
    kit,
    SPONSORS_2026[8],
    18.5,
    3.6,
    -(HALF_L + 11.42),
    9.4,
    8.1,
    'nne',
  )
}
