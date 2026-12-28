import * as THREE from 'three'
import { HALF_L, pitchToWorld, yawFromPitch } from './frame'
import { safetyNetTexture } from './textures'

export interface Fidelity2026Handles {
  group: THREE.Group
  floodCones: THREE.Mesh[]
  floodBanks: THREE.MeshStandardMaterial[]
  setNightMix: (mix: number) => void
  setFloodMixes: (mixes: number[]) => void
}

type Face = 'nne' | 'ssw' | 'ese' | 'wnw'

const NAVY = '#0B3B75'
const CELESTE = '#29A9E1'
const CELESTE_DEEP = '#0EA5E9'
const GATORADE = '#F97316'
const MATTE_BLACK = '#111111'
const MATTE_DARK = '#111827'
const GWM_SLATE = '#2A3038'

const ORI_IN = 40.6
const ORI_ROWS = 13
const ORI_TREAD = 0.86
const ORI_RISE = 0.39
const ORI_BASE = 0.55
const ORI_BACK = ORI_IN + ORI_ROWS * ORI_TREAD + 1.0
const ORI_TOP = ORI_BASE + ORI_ROWS * ORI_RISE

const PN_IN = HALF_L + 4.6
const PN_ROWS = 13
const PN_TREAD = 0.8
const PN_RISE = 0.38
const PN_BASE = 0.6
const PN_BACK = PN_IN + PN_ROWS * PN_TREAD + 1.0
const PN_TOP = PN_BASE + PN_ROWS * PN_RISE

const ROOF_MAIN: [number, number] = [-19.0, 31.0]
const ROOF_SOUTH: [number, number] = [-36.0, -19.0]
const ROOF_VB = -59.6
const ROOF_VF = -37.6
const ROOF_T = 0.28

const SUR_UI = -(HALF_L + 3.2)
const SUR_UO = -(HALF_L + 12.4)
const SUR_V0 = -36
const SUR_V1 = 36

const DUGOUT_V = -39.05
const DUGOUT_U = [-12.2, 12.2] as const

const LOGO_FILES = [
  '/sponsors/caja-piura-white.png',
  '/sponsors/sporting-cristal-crest.png',
  '/sponsors/puma-white.png',
  '/sponsors/1xbet-white.png',
  '/sponsors/gwm-white.png',
  '/sponsors/sporade-white.png',
  '/sponsors/pagoefectivo-dark.png',
] as const

const logoImages = new Map<string, HTMLImageElement>()

function roofProfile(t: number, south: boolean): number {
  if (!south) return 12.3 + 2.2 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 1.2 * t
  return 11.6 + 1.2 * Math.sin(Math.PI * (0.1 + 0.8 * t)) + 0.6 * t
}

function faceQuaternion(face: Face): THREE.Quaternion {
  // Same yaw convention as world.placeFacing: local +Z faces the named side,
  // local +X is the viewer's right when looking in from the pitch.
  const yaw = yawFromPitch()
  let ry = yaw
  if (face === 'ssw') ry = yaw + Math.PI
  else if (face === 'ese') ry = yaw - Math.PI / 2
  else if (face === 'wnw') ry = yaw + Math.PI / 2
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry)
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

function configureMap(texture: THREE.CanvasTexture, anisotropy = 8): THREE.CanvasTexture {
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.repeat.set(1, 1)
  texture.offset.set(0, 0)
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function canvasMap(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w: number,
  h: number,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(w, h)
  draw(ctx, w, h)
  return configureMap(new THREE.CanvasTexture(canvas))
}

function drawLogo(
  ctx: CanvasRenderingContext2D,
  file: string,
  x: number,
  y: number,
  w: number,
  h: number,
  padX = 0.14,
  padY = 0.16,
  invert = false,
): boolean {
  const img = logoImages.get(file)
  if (!img || img.naturalWidth <= 0) return false
  const insetX = Math.max(0.12, padX)
  const insetY = Math.max(0.12, padY)
  const maxW = Math.max(8, w * (1 - insetX * 2))
  const maxH = Math.max(8, h * (1 - insetY * 2))
  const scale = Math.min(maxW / img.width, maxH / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(x + w * 0.04, y + h * 0.04, w * 0.92, h * 0.92)
  ctx.clip()
  if (invert) ctx.filter = 'invert(1)'
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  ctx.restore()
  return true
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  size: number,
  align: CanvasTextAlign = 'center',
): void {
  let fontSize = size
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  do {
    ctx.font = `bold ${Math.round(fontSize)}px Arial, sans-serif`
    if (ctx.measureText(text).width <= maxW || fontSize < 12) break
    fontSize -= 2
  } while (fontSize >= 12)
  ctx.fillText(text, x, y, maxW)
}

function fillPanel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
}

function paintOccidenteFascia(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w, h, NAVY)
  ctx.fillStyle = 'rgba(255,255,255,0.1)'
  ctx.fillRect(0, 0, w, Math.max(6, h * 0.06))
  ctx.fillRect(0, h - Math.max(6, h * 0.06), w, Math.max(6, h * 0.06))
  const crestW = w * 0.1
  if (!drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', w * 0.03, h * 0.1, crestW, h * 0.8, 0.12, 0.1)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'SC', w * 0.08, h * 0.5, crestW * 0.7, h * 0.28)
  }
  if (!drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', w * 0.87, h * 0.1, crestW, h * 0.8, 0.12, 0.1)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'SC', w * 0.92, h * 0.5, crestW * 0.7, h * 0.28)
  }
  if (!drawLogo(ctx, '/sponsors/caja-piura-white.png', w * 0.2, h * 0.12, w * 0.6, h * 0.76, 0.14, 0.16)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'CAJA PIURA', w * 0.5, h * 0.52, w * 0.52, h * 0.34)
  }
}

function paintGatorade(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w, h, GATORADE)
  ctx.fillStyle = '#ffffff'
  fitText(ctx, 'GATORADE', w / 2, h / 2, w * 0.72, h * 0.48)
}

function paintOrienteFrieze(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const panels = [
    { x: 0, w: 0.3, bg: CELESTE },
    { x: 0.3, w: 0.32, bg: NAVY },
    { x: 0.62, w: 0.22, bg: GWM_SLATE },
    { x: 0.84, w: 0.16, bg: CELESTE_DEEP },
  ]
  panels.forEach((panel) => fillPanel(ctx, panel.x * w, 0, panel.w * w, h, panel.bg))

  const clubX = 0
  const clubW = w * 0.3
  drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', clubX + clubW * 0.04, h * 0.14, clubW * 0.22, h * 0.72, 0.12, 0.1)
  ctx.fillStyle = '#ffffff'
  fitText(ctx, 'EL CLUB QUE', clubX + clubW * 0.62, h * 0.36, clubW * 0.62, h * 0.2)
  fitText(ctx, 'NACIÓ CAMPEÓN', clubX + clubW * 0.62, h * 0.66, clubW * 0.62, h * 0.2)

  if (!drawLogo(ctx, '/sponsors/caja-piura-white.png', w * 0.3, h * 0.14, w * 0.32, h * 0.72, 0.14, 0.16)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'CAJA PIURA', w * 0.46, h * 0.52, w * 0.26, h * 0.24)
  }
  if (!drawLogo(ctx, '/sponsors/gwm-white.png', w * 0.62, h * 0.16, w * 0.22, h * 0.68, 0.16, 0.18)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'GWM', w * 0.73, h * 0.52, w * 0.16, h * 0.28)
  }
  drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', w * 0.84, h * 0.16, w * 0.16, h * 0.68, 0.14, 0.12)
}

function paintSporade(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w, h, '#eceff2')
  if (!drawLogo(ctx, '/sponsors/sporade-white.png', w * 0.12, h * 0.16, w * 0.76, h * 0.68, 0.14, 0.16, true)) {
    ctx.fillStyle = '#1f2933'
    fitText(ctx, 'SPORADE', w / 2, h / 2, w * 0.72, h * 0.38)
  }
}

function paintSurTarp(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#7ec8e3' : '#f4fbff'
    ctx.fillRect((i * w) / 16, 0, w / 16 + 1, h)
  }
  ctx.fillStyle = 'rgba(11, 59, 117, 0.16)'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#1A568A'
  ctx.fillRect(w * 0.18, h * 0.16, w * 0.64, h * 0.42)
  if (!drawLogo(ctx, '/sponsors/1xbet-white.png', w * 0.2, h * 0.18, w * 0.6, h * 0.38, 0.14, 0.12)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, '1XBET', w / 2, h * 0.37, w * 0.5, h * 0.16)
  }
  drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', w * 0.43, h * 0.58, w * 0.14, h * 0.24, 0.12, 0.1)
  ctx.fillStyle = '#0B3B75'
  fitText(ctx, 'DE UNA A MIL EMOCIONES', w / 2, h * 0.9, w * 0.72, h * 0.08)
}

function paintSurUpperWall(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cols = [
    { x: 0, w: 0.26, bg: MATTE_BLACK },
    { x: 0.26, w: 0.32, bg: '#e8eef3' },
    { x: 0.58, w: 0.18, bg: '#f7fbff' },
    { x: 0.76, w: 0.24, bg: MATTE_DARK },
  ]
  cols.forEach((col) => fillPanel(ctx, col.x * w, 0, col.w * w, h, col.bg))
  if (!drawLogo(ctx, '/sponsors/puma-white.png', 0, h * 0.14, w * 0.26, h * 0.72, 0.16, 0.18)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'PUMA', w * 0.13, h * 0.52, w * 0.18, h * 0.28)
  }
  drawLogo(ctx, '/sponsors/sporting-cristal-crest.png', w * 0.275, h * 0.16, w * 0.08, h * 0.68, 0.12, 0.1)
  ctx.fillStyle = '#123044'
  fitText(ctx, 'ESTADIO', w * 0.455, h * 0.36, w * 0.18, h * 0.14)
  fitText(ctx, 'ALBERTO GALLARDO', w * 0.42, h * 0.64, w * 0.24, h * 0.16)
  if (!drawLogo(ctx, '/sponsors/1xbet-white.png', w * 0.58, h * 0.16, w * 0.18, h * 0.68, 0.14, 0.16, true)) {
    ctx.fillStyle = '#1A568A'
    fitText(ctx, '1XBET', w * 0.67, h * 0.52, w * 0.14, h * 0.26)
  }
  if (!drawLogo(ctx, '/sponsors/pagoefectivo-dark.png', w * 0.76, h * 0.16, w * 0.24, h * 0.68, 0.14, 0.18, true)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'PagoEfectivo', w * 0.88, h * 0.52, w * 0.18, h * 0.18)
  }
}

function paintNorteWall(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w * 0.28, h, MATTE_BLACK)
  fillPanel(ctx, w * 0.28, 0, w * 0.36, h, NAVY)
  fillPanel(ctx, w * 0.64, 0, w * 0.36, h, '#1A568A')
  if (!drawLogo(ctx, '/sponsors/puma-white.png', 0, h * 0.14, w * 0.28, h * 0.72, 0.16, 0.18)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, 'PUMA', w * 0.14, h * 0.52, w * 0.2, h * 0.28)
  }
  ctx.fillStyle = '#ffffff'
  fitText(ctx, 'TRIBUNA CELESTE', w * 0.46, h * 0.52, w * 0.3, h * 0.28)
  if (!drawLogo(ctx, '/sponsors/1xbet-white.png', w * 0.64, h * 0.14, w * 0.36, h * 0.72, 0.16, 0.18)) {
    ctx.fillStyle = '#ffffff'
    fitText(ctx, '1XBET', w * 0.82, h * 0.52, w * 0.26, h * 0.28)
  }
}

function paintExtremoBanner(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w, h, '#f4fbff')
  ctx.fillStyle = CELESTE
  ctx.fillRect(0, 0, w, h * 0.12)
  ctx.fillStyle = '#E31837'
  ctx.fillRect(0, h * 0.88, w, h * 0.12)
  ctx.fillStyle = '#0B3B75'
  fitText(ctx, 'EXTREMO CELESTE', w / 2, h * 0.52, w * 0.72, h * 0.38)
}

function paintLedBank(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  fillPanel(ctx, 0, 0, w, h, '#dbe4ea')
  const cols = 8
  const rows = 4
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = 10 + c * ((w - 20) / cols)
      const y = 10 + r * ((h - 20) / rows)
      ctx.fillStyle = '#f8fbff'
      ctx.fillRect(x, y, (w - 20) / cols - 6, (h - 20) / rows - 6)
    }
  }
}

function bannerMaterial(texture: THREE.CanvasTexture, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.46,
    metalness: 0.04,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    ...extras,
  })
}

function addFacingPlane(
  parent: THREE.Object3D,
  width: number,
  height: number,
  u: number,
  v: number,
  y: number,
  face: Face,
  material: THREE.Material,
  name: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
  mesh.name = name
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.quaternion.copy(faceQuaternion(face))
  mesh.castShadow = false
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function hideNamed(root: THREE.Object3D, names: string[]): void {
  names.forEach((name) => {
    const obj = root.getObjectByName(name)
    if (obj) obj.visible = false
  })
}

function recolorMesh(root: THREE.Object3D, name: string, color: string, extras: THREE.MeshStandardMaterialParameters = {}): void {
  const obj = root.getObjectByName(name)
  if (!(obj instanceof THREE.Mesh)) return
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
  mats.forEach((material) => {
    if (!(material instanceof THREE.MeshStandardMaterial)) return
    material.color.set(color)
    Object.assign(material, extras)
    material.needsUpdate = true
  })
}

function addOccidenteFascia(group: THREE.Group): void {
  const navy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.42, metalness: 0.08 })
  const texture = canvasMap(paintOccidenteFascia, 2048, 384)
  const branded = bannerMaterial(texture)

  const sections: Array<{ u0: number; u1: number; south: boolean }> = [
    { u0: ROOF_SOUTH[0], u1: ROOF_SOUTH[1], south: true },
    { u0: ROOF_MAIN[0], u1: ROOF_MAIN[1], south: false },
  ]

  sections.forEach((section, index) => {
    const length = section.u1 - section.u0
    const uc = (section.u0 + section.u1) / 2
    const y = roofProfile(1, section.south) - ROOF_T * 0.35
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(length + 0.2, 1.15, 0.16), navy)
    fascia.name = `Occidente_Fascia_Navy_${index}`
    fascia.position.copy(pitchToWorld(uc, ROOF_VF + 0.14, y - 0.18))
    fascia.quaternion.copy(faceQuaternion('ese'))
    fascia.castShadow = true
    fascia.receiveShadow = true
    group.add(fascia)

    addFacingPlane(
      group,
      length * 0.96,
      1.02,
      uc,
      ROOF_VF + 0.24,
      y - 0.18,
      'ese',
      branded,
      `Occidente_Fascia_Brand_${index}`,
    )
  })

  const ribMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.38, metalness: 0.22 })
  const ribGeo = new THREE.BoxGeometry(0.08, 0.08, 1)
  const ribs: THREE.Matrix4[] = []
  const dummy = new THREE.Object3D()
  for (const section of sections) {
    for (let u = section.u0 + 1.2; u < section.u1 - 0.6; u += 2.4) {
      for (let j = 0; j < 6; j++) {
        const t0 = j / 6
        const t1 = (j + 1) / 6
        const v0 = ROOF_VB + (ROOF_VF - ROOF_VB) * t0
        const v1 = ROOF_VB + (ROOF_VF - ROOF_VB) * t1
        const y0 = roofProfile(t0, section.south) - ROOF_T - 0.42
        const y1 = roofProfile(t1, section.south) - ROOF_T - 0.42
        const a = pitchToWorld(u, v0, y0)
        const b = pitchToWorld(u, v1, y1)
        dummy.position.copy(a).add(b).multiplyScalar(0.5)
        dummy.lookAt(b)
        dummy.scale.set(1, 1, a.distanceTo(b))
        dummy.updateMatrix()
        ribs.push(dummy.matrix.clone())
      }
    }
  }
  const ribMesh = new THREE.InstancedMesh(ribGeo, ribMat, ribs.length)
  ribMesh.name = 'Occidente_Roof_White_Ribs'
  ribs.forEach((matrix, i) => ribMesh.setMatrixAt(i, matrix))
  ribMesh.instanceMatrix.needsUpdate = true
  ribMesh.castShadow = false
  group.add(ribMesh)
}

function addGatoradeDugouts(group: THREE.Group): void {
  const brand = bannerMaterial(canvasMap(paintGatorade, 1024, 192))
  DUGOUT_U.forEach((u, i) => {
    addFacingPlane(group, 6.6, 0.38, u, DUGOUT_V + 1.28, 1.18, 'ese', brand, `Gatorade_Brand_Front_${i}`)
    const top = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 0.72), brand)
    top.name = `Gatorade_Brand_Top_${i}`
    top.position.copy(pitchToWorld(u, DUGOUT_V + 0.08, 1.58))
    top.quaternion.copy(faceQuaternion('ese'))
    top.rotateX(-Math.PI / 2.15)
    top.castShadow = false
    top.receiveShadow = true
    group.add(top)
  })
}

function addOrienteFrieze(group: THREE.Group): void {
  const texture = canvasMap(paintOrienteFrieze, 4096, 512)
  addFacingPlane(group, 102.4, 3.15, 0, ORI_BACK - 0.38, ORI_TOP + 1.85, 'wnw', bannerMaterial(texture), 'Oriente_Frieze_2026')

  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(104.2, 3.4, 0.18),
    new THREE.MeshStandardMaterial({ color: CELESTE_DEEP, roughness: 0.62, metalness: 0.04 }),
  )
  wall.name = 'Oriente_Frieze_Backing'
  wall.position.copy(pitchToWorld(0, ORI_BACK - 0.22, ORI_TOP + 1.85))
  wall.quaternion.copy(faceQuaternion('wnw'))
  wall.receiveShadow = true
  group.add(wall)

  addFacingPlane(
    group,
    14.5,
    2.2,
    -46.5,
    ORI_IN + 2.4,
    2.4,
    'nne',
    bannerMaterial(canvasMap(paintSporade, 1024, 256)),
    'Oriente_Sporade_Corner',
  )
}

function addCabeceraSur(group: THREE.Group): void {
  const tarpTex = canvasMap(paintSurTarp, 2048, 1024)
  const tarpMat = bannerMaterial(tarpTex, { roughness: 0.58, side: THREE.FrontSide })
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const segs = 24
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const v = SUR_V0 + (SUR_V1 - SUR_V0) * t
    const inner = pitchToWorld(SUR_UI + 0.08, v, 0.2)
    const outer = pitchToWorld(SUR_UO - 0.05, v, 4.68)
    positions.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z)
    uvs.push(1 - t, 0, 1 - t, 1)
    if (i < segs) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const tarp = new THREE.Mesh(geo, tarpMat)
  tarp.name = 'CabeceraSur_Lona_2026'
  tarp.receiveShadow = true
  group.add(tarp)

  addFacingPlane(
    group,
    70.5,
    5.2,
    SUR_UO + 1.4,
    0,
    7.35,
    'nne',
    bannerMaterial(canvasMap(paintSurUpperWall, 4096, 640)),
    'CabeceraSur_UpperWall_2026',
  )
}

function addPopularNorte(group: THREE.Group): void {
  addFacingPlane(
    group,
    58.5,
    2.7,
    PN_BACK - 0.28,
    -1,
    PN_TOP + 1.85,
    'ssw',
    bannerMaterial(canvasMap(paintNorteWall, 3072, 512)),
    'PopularNorte_Wall_2026',
  )
  addFacingPlane(
    group,
    22.5,
    1.35,
    PN_IN - 0.72,
    0,
    1.55,
    'ssw',
    bannerMaterial(canvasMap(paintExtremoBanner, 2048, 256)),
    'PopularNorte_Extremo_Banner',
  )

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1f2933, roughness: 0.42, metalness: 0.35 })
  const poleGeo = new THREE.CylinderGeometry(0.045, 0.045, 6.4, 6)
  const poles: THREE.Matrix4[] = []
  const dummy = new THREE.Object3D()
  for (let v = -28; v <= 28; v += 4) {
    dummy.position.copy(pitchToWorld(PN_IN - 1.15, v, 3.2))
    dummy.rotation.set(0, 0, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    poles.push(dummy.matrix.clone())
  }
  const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, poles.length)
  poleMesh.name = 'PopularNorte_Net_Poles'
  poles.forEach((matrix, i) => poleMesh.setMatrixAt(i, matrix))
  poleMesh.instanceMatrix.needsUpdate = true
  group.add(poleMesh)

  const netMat = new THREE.MeshStandardMaterial({
    map: safetyNetTexture(),
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.8,
    color: 0x1a1f24,
  })
  addFacingPlane(group, 58, 6.1, PN_IN - 1.12, 0, 3.15, 'ssw', netMat, 'PopularNorte_Safety_Net')
}

function floodGlowTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 256)
  const glow = ctx.createRadialGradient(128, 128, 4, 128, 128, 124)
  glow.addColorStop(0, 'rgba(248,250,252,0.95)')
  glow.addColorStop(0.16, 'rgba(224,242,254,0.42)')
  glow.addColorStop(0.42, 'rgba(186,230,253,0.14)')
  glow.addColorStop(0.72, 'rgba(186,230,253,0.04)')
  glow.addColorStop(1, 'rgba(186,230,253,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 256, 256)
  return configureMap(new THREE.CanvasTexture(canvas), 4)
}

function createFloodBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#e0f2fe') },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float rim = pow(clamp(facing, 0.0, 1.0), 1.55);
        float along = clamp(vUv.y, 0.0, 1.0);
        float lampFade = 1.0 - smoothstep(0.9, 1.0, along);
        float pitchFade = smoothstep(0.0, 0.52, along);
        float alpha = uOpacity * rim * lampFade * pitchFade;
        if (alpha < 0.0015) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
}

function addFloodUpgrade(
  group: THREE.Group,
  model: THREE.Object3D,
): { cones: THREE.Mesh[]; banks: THREE.MeshStandardMaterial[]; glows: THREE.Sprite[] } {
  const towers = model.getObjectByName('Floodlight_Towers_V3')
  towers?.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    mats.forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return
      if (material.name === 'Floodlight_LED_Lamp') {
        material.color.set('#f8fafc')
        material.emissive.set('#e0f2fe')
        return
      }
      if (material.name === 'Floodlight_Lamp_Housing') {
        material.color.set('#e8eef3')
        return
      }
      material.color.set('#f4f7fa')
      material.metalness = 0.38
      material.roughness = 0.36
    })
  })
  recolorMesh(model, 'Occidente_Roof_Trusses', '#f4fbff', { metalness: 0.28, roughness: 0.4 })
  recolorMesh(model, 'Oriente_Bowl', CELESTE, { roughness: 0.7 })
  recolorMesh(model, 'Oriente_YellowStairs', '#e8b423', { roughness: 0.55 })
  recolorMesh(model, 'Oriente_BackWall_Sponsors', CELESTE, { roughness: 0.68 })
  recolorMesh(model, 'NE_Scoreboard_Structure', '#1d4f91', { roughness: 0.4, metalness: 0.18 })

  const heads = [
    new THREE.Vector3(-83.971, 37.6, 23.926),
    new THREE.Vector3(18.617, 37.6, 83.196),
    new THREE.Vector3(-16.363, 37.6, -91.12),
    new THREE.Vector3(86.89, 37.6, -34.914),
  ]
  const bankTex = canvasMap(paintLedBank, 512, 256)
  const banks: THREE.MeshStandardMaterial[] = []
  const cones: THREE.Mesh[] = []
  const glows: THREE.Sprite[] = []
  const glowMap = floodGlowTexture()
  const target = new THREE.Vector3(0, 1.2, 0)
  const yAxis = new THREE.Vector3(0, 1, 0)
  const beamLength = 34

  heads.forEach((head, i) => {
    const bankMat = new THREE.MeshStandardMaterial({
      map: bankTex,
      emissive: new THREE.Color('#f8fafc'),
      emissiveMap: bankTex,
      emissiveIntensity: 0,
      roughness: 0.18,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
    banks.push(bankMat)
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 3.4), bankMat)
    bank.name = `Floodlight_LED_Bank_${i}`
    bank.position.copy(head)
    bank.lookAt(target)
    bank.translateZ(0.55)
    group.add(bank)

    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowMap,
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    )
    glow.name = `Floodlight_Glow_${i}`
    glow.position.copy(head)
    glow.scale.set(13.5, 8.2, 1)
    glow.renderOrder = 4
    group.add(glow)
    glows.push(glow)

    const coneMat = createFloodBeamMaterial()
    const cone = new THREE.Mesh(new THREE.ConeGeometry(11.5, beamLength, 32, 10, true), coneMat)
    cone.name = `Floodlight_Cone_${i}`
    const beamDir = target.clone().sub(head).normalize()
    cone.position.copy(head).addScaledVector(beamDir, beamLength * 0.5)
    cone.quaternion.setFromUnitVectors(yAxis, beamDir.clone().negate())
    cone.renderOrder = 3
    group.add(cone)
    cones.push(cone)
  })

  return { cones, banks, glows }
}

function loadLogo(file: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      if (img.naturalWidth > 0) logoImages.set(file, img)
      resolve()
    }
    img.onerror = () => resolve()
    img.src = file
  })
}

function loadLogos(onReady: () => void): void {
  void Promise.all(LOGO_FILES.map(loadLogo)).then(onReady)
}

function repaintMaps(group: THREE.Group): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const material = obj.material
    if (!(material instanceof THREE.MeshStandardMaterial) || !(material.map instanceof THREE.CanvasTexture)) return
    const canvas = material.map.image as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    if (obj.name.startsWith('Occidente_Fascia_Brand_')) paintOccidenteFascia(ctx, canvas.width, canvas.height)
    else if (obj.name.startsWith('Gatorade_Brand_')) paintGatorade(ctx, canvas.width, canvas.height)
    else if (obj.name === 'Oriente_Frieze_2026') paintOrienteFrieze(ctx, canvas.width, canvas.height)
    else if (obj.name === 'Oriente_Sporade_Corner') paintSporade(ctx, canvas.width, canvas.height)
    else if (obj.name === 'CabeceraSur_Lona_2026') paintSurTarp(ctx, canvas.width, canvas.height)
    else if (obj.name === 'CabeceraSur_UpperWall_2026') paintSurUpperWall(ctx, canvas.width, canvas.height)
    else if (obj.name === 'PopularNorte_Wall_2026') paintNorteWall(ctx, canvas.width, canvas.height)
    else if (obj.name === 'PopularNorte_Extremo_Banner') paintExtremoBanner(ctx, canvas.width, canvas.height)
    else return
    material.map.needsUpdate = true
  })
}

export function applyFidelity2026(model: THREE.Object3D): Fidelity2026Handles {
  hideNamed(model, [
    'CabeceraSur_Talud',
    'CabeceraSur_SignFrame',
    'CabeceraSur_SignText_1',
    'CabeceraSur_SignText_2',
    'CabeceraSur_BannerText',
  ])

  const group = new THREE.Group()
  group.name = 'Fidelity_2026'
  model.add(group)

  addOccidenteFascia(group)
  addGatoradeDugouts(group)
  addOrienteFrieze(group)
  addCabeceraSur(group)
  addPopularNorte(group)
  const floods = addFloodUpgrade(group, model)

  loadLogos(() => repaintMaps(group))
  window.setTimeout(() => repaintMaps(group), 500)

  return {
    group,
    floodCones: floods.cones,
    floodBanks: floods.banks,
    setNightMix: (mix: number) => {
      floods.banks.forEach((bank) => {
        bank.emissiveIntensity = mix * 6.4
      })
      floods.cones.forEach((cone) => {
        const mat = cone.material as THREE.ShaderMaterial
        mat.uniforms.uOpacity.value = mix * 0.08
      })
      floods.glows.forEach((glow) => {
        const mat = glow.material as THREE.SpriteMaterial
        mat.opacity = mix * 0.42
      })
    },
    setFloodMixes: (mixes: number[]) => {
      floods.banks.forEach((bank, index) => {
        bank.emissiveIntensity = (mixes[index] ?? 0) * 6.4
      })
      floods.cones.forEach((cone, index) => {
        const mat = cone.material as THREE.ShaderMaterial
        mat.uniforms.uOpacity.value = (mixes[index] ?? 0) * 0.09
      })
      floods.glows.forEach((glow, index) => {
        const mat = glow.material as THREE.SpriteMaterial
        mat.opacity = (mixes[index] ?? 0) * 0.46
      })
    },
  }
}
