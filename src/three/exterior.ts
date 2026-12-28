import * as THREE from 'three'
import { ESE, LONG, pitchToWorld } from './frame'

export interface ExteriorHandles {
  group: THREE.Group
  setNightMix: (mix: number) => void
  hideReplacedModelParts: (model: THREE.Object3D) => void
}

const SKY = '#1E90D6'
const SKY_DEEP = '#187ebc'
const TILE_CELESTE = '#8ec8de'
const TILE_CELESTE_GROUT = '#6aa8c0'
const TILE_BEIGE = '#d8c7a4'
const TILE_BEIGE_GROUT = '#b7a484'
const NAVY = '#0b2744'
const CONCRETE = 0xb7b3aa
const YELLOW = 0xe0b423
const RUST = 0xb85a32
const GRASS = 0x5f8a45

const FACADE_U0 = -56
const FACADE_U1 = 56
const FACADE_LEN = FACADE_U1 - FACADE_U0
const FACADE_UC = (FACADE_U0 + FACADE_U1) / 2
const WALL_OUTER_V = -73.55
const WALL_T = 0.5
const WALL_INNER_V = WALL_OUTER_V + WALL_T
const LOWER_H = 3.58
const UPPER_H = 3.12
const UPPER_Y = LOWER_H + UPPER_H / 2
const LOWER_Y = LOWER_H / 2
const CAP_Y = LOWER_H + UPPER_H + 0.08

const SIDEWALK_V0 = WALL_OUTER_V - 0.08
const SIDEWALK_V1 = -80.15
const ROAD_NEAR_V0 = SIDEWALK_V1
const MEDIAN_V0 = -86.55
const MEDIAN_V1 = -89.15
const ROAD_FAR_V1 = -96.35
const OPP_WALK_V1 = -99.15
const VIADUCT_V = -104.4

const logoImages = new Map<string, HTMLImageElement>()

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

function drawLogo(
  ctx: CanvasRenderingContext2D,
  file: string,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const img = logoImages.get(file)
  if (!img || img.naturalWidth <= 0) return false
  const scale = Math.min((w * 0.86) / img.width, (h * 0.78) / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  return true
}

/** Street-facing basis: +Z toward the avenue (WNW), +X toward the street viewer's right (−u). */
function streetQuaternion(): THREE.Quaternion {
  const xAxis = new THREE.Vector3(-LONG.x, 0, -LONG.y)
  const yAxis = new THREE.Vector3(0, 1, 0)
  const zAxis = new THREE.Vector3(-ESE.x, 0, -ESE.y)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis))
}

/** Avenue-facing basis for the opposite viaduct mural: +Z toward the stadium (ESE), +X = +u. */
function avenueQuaternion(): THREE.Quaternion {
  const xAxis = new THREE.Vector3(LONG.x, 0, LONG.y)
  const yAxis = new THREE.Vector3(0, 1, 0)
  const zAxis = new THREE.Vector3(ESE.x, 0, ESE.y)
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis))
}

function addBox(
  parent: THREE.Object3D,
  wU: number,
  h: number,
  dV: number,
  material: THREE.Material,
  u: number,
  v: number,
  y: number,
  cast = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(wU, h, dV), material)
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.quaternion.copy(streetQuaternion())
  mesh.castShadow = cast
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addStreetPlane(
  parent: THREE.Object3D,
  width: number,
  height: number,
  material: THREE.Material,
  u: number,
  v: number,
  y: number,
  name: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
  mesh.name = name
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.quaternion.copy(streetQuaternion())
  mesh.castShadow = false
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function addAvenuePlane(
  parent: THREE.Object3D,
  width: number,
  height: number,
  material: THREE.Material,
  u: number,
  v: number,
  y: number,
  name: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material)
  mesh.name = name
  mesh.position.copy(pitchToWorld(u, v, y))
  mesh.quaternion.copy(avenueQuaternion())
  mesh.castShadow = false
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function bannerMaterial(texture: THREE.Texture, extras: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.48,
    metalness: 0.04,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    ...extras,
  })
}

function paintTiles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fill: string,
  grout: string,
  tile = 28,
): void {
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = grout
  ctx.lineWidth = 2
  for (let x = 0; x <= w; x += tile) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, 0)
    ctx.lineTo(x + 0.5, h)
    ctx.stroke()
  }
  for (let y = 0; y <= h; y += tile) {
    ctx.beginPath()
    ctx.moveTo(0, y + 0.5)
    ctx.lineTo(w, y + 0.5)
    ctx.stroke()
  }
  for (let i = 0; i < 90; i++) {
    const x = ((i * 97) % w)
    const y = ((i * 53) % h)
    ctx.fillStyle = `rgba(40, 36, 28, ${0.03 + (i % 5) * 0.012})`
    ctx.fillRect(x, y, 18 + (i % 7), 10 + (i % 4))
  }
  const dirt = ctx.createLinearGradient(0, h * 0.72, 0, h)
  dirt.addColorStop(0, 'rgba(70, 62, 48, 0)')
  dirt.addColorStop(1, 'rgba(70, 62, 48, 0.22)')
  ctx.fillStyle = dirt
  ctx.fillRect(0, 0, w, h)
}

function paintSportingPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  paintTiles(ctx, w, h, TILE_CELESTE, TILE_CELESTE_GROUT, 26)
  ctx.fillStyle = '#1a1a1a'
  ctx.font = `700 ${Math.round(h * 0.42)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Sporting', w / 2, h * 0.52)
}

function paintCristalPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  paintTiles(ctx, w, h, TILE_CELESTE, TILE_CELESTE_GROUT, 26)
  ctx.fillStyle = '#1a1a1a'
  ctx.font = `700 ${Math.round(h * 0.46)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Cristal', w / 2, h * 0.52)
}

function paintScPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  paintTiles(ctx, w, h, TILE_BEIGE, TILE_BEIGE_GROUT, 26)
  ctx.strokeStyle = '#1a1a1a'
  ctx.lineWidth = Math.max(10, h * 0.035)
  ctx.beginPath()
  ctx.moveTo(w * 0.18, h * 0.18)
  ctx.lineTo(w * 0.82, h * 0.82)
  ctx.stroke()
  ctx.fillStyle = '#1a1a1a'
  ctx.font = `800 ${Math.round(h * 0.34)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('S', w * 0.34, h * 0.34)
  ctx.fillText('C', w * 0.66, h * 0.68)
}

function paintCelimaPanel(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  paintTiles(ctx, w, h, TILE_CELESTE, TILE_CELESTE_GROUT, 26)
  ctx.strokeStyle = '#1d4f78'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.moveTo(w * 0.12, h * 0.5)
  ctx.lineTo(w * 0.2, h * 0.28)
  ctx.lineTo(w * 0.28, h * 0.5)
  ctx.lineTo(w * 0.2, h * 0.72)
  ctx.closePath()
  ctx.stroke()
  ctx.fillStyle = '#1a1a1a'
  ctx.font = `800 ${Math.round(h * 0.28)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('CELIMA', w * 0.32, h * 0.42)
  ctx.font = `600 ${Math.round(h * 0.12)}px Arial, sans-serif`
  ctx.fillText('Apoya el deporte', w * 0.32, h * 0.64)
}

function paintBeigeBay(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  paintTiles(ctx, w, h, TILE_BEIGE, TILE_BEIGE_GROUT, 26)
}

function paintSportingCristalFascia(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = SKY
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(0, 0, w, h * 0.08)
  ctx.fillStyle = '#f4f7f8'
  ctx.font = `800 ${Math.round(h * 0.46)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('SPORTING CRISTAL', w / 2, h * 0.54)
}

function drawGallardoShield(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
  const w = size
  const h = size * 1.12
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.moveTo(0, -h * 0.48)
  ctx.lineTo(w * 0.42, -h * 0.34)
  ctx.lineTo(w * 0.42, h * 0.08)
  ctx.quadraticCurveTo(w * 0.42, h * 0.38, 0, h * 0.5)
  ctx.quadraticCurveTo(-w * 0.42, h * 0.38, -w * 0.42, h * 0.08)
  ctx.lineTo(-w * 0.42, -h * 0.34)
  ctx.closePath()
  ctx.fillStyle = '#f0c43a'
  ctx.fill()
  ctx.lineWidth = size * 0.035
  ctx.strokeStyle = '#d4a017'
  ctx.stroke()

  ctx.beginPath()
  ctx.moveTo(0, -h * 0.42)
  ctx.lineTo(w * 0.36, -h * 0.3)
  ctx.lineTo(w * 0.36, h * 0.06)
  ctx.quadraticCurveTo(w * 0.36, h * 0.32, 0, h * 0.43)
  ctx.quadraticCurveTo(-w * 0.36, h * 0.32, -w * 0.36, h * 0.06)
  ctx.lineTo(-w * 0.36, -h * 0.3)
  ctx.closePath()
  ctx.fillStyle = '#5eb4dc'
  ctx.fill()

  ctx.fillStyle = '#c68642'
  ctx.beginPath()
  ctx.ellipse(0, -h * 0.08, w * 0.13, h * 0.16, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2b2118'
  ctx.beginPath()
  ctx.ellipse(0, -h * 0.2, w * 0.14, h * 0.08, 0, Math.PI, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#1a120c'
  ctx.beginPath()
  ctx.arc(-w * 0.045, -h * 0.1, size * 0.012, 0, Math.PI * 2)
  ctx.arc(w * 0.045, -h * 0.1, size * 0.012, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#5a3a22'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(0, -h * 0.04, w * 0.04, 0.15, Math.PI - 0.15)
  ctx.stroke()

  ctx.fillStyle = '#7ec8e8'
  ctx.beginPath()
  ctx.moveTo(-w * 0.28, h * 0.08)
  ctx.quadraticCurveTo(0, h * 0.02, w * 0.28, h * 0.08)
  ctx.lineTo(w * 0.24, h * 0.34)
  ctx.quadraticCurveTo(0, h * 0.4, -w * 0.24, h * 0.34)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f4fbff'
  ctx.fillRect(-w * 0.035, h * 0.1, w * 0.07, h * 0.2)
  ctx.restore()
}

function paintMainFascia(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = SKY
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(0, 0, w, h * 0.08)
  drawGallardoShield(ctx, w * 0.13, h * 0.52, h * 0.78)
  ctx.fillStyle = '#f4f7f8'
  ctx.font = `800 ${Math.round(h * 0.38)}px "Arial Black", Arial, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('ESTADIO ALBERTO GALLARDO', w * 0.26, h * 0.54)
}

function paintSponsorFascia(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = SKY_DEEP
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(0, 0, w, h * 0.08)
  const drew1x = drawLogo(ctx, '/sponsors/1xbet-white.png', w * 0.04, h * 0.12, w * 0.44, h * 0.76)
  const drewCaja = drawLogo(ctx, '/sponsors/caja-piura-white.png', w * 0.5, h * 0.12, w * 0.46, h * 0.76)
  if (!drew1x) {
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${Math.round(h * 0.28)}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('1XBET', w * 0.26, h * 0.54)
  }
  if (!drewCaja) {
    ctx.fillStyle = '#ffffff'
    ctx.font = `800 ${Math.round(h * 0.22)}px Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CAJA PIURA', w * 0.74, h * 0.54)
  }
}

function paintGateLintel(ctx: CanvasRenderingContext2D, w: number, h: number, kind: '6' | '78' | '10'): void {
  ctx.fillStyle = NAVY
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#f4f7f8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (kind === '78') {
    ctx.font = `800 ${Math.round(h * 0.52)}px Arial, sans-serif`
    ctx.fillText('7', w * 0.12, h * 0.5)
    ctx.fillText('8', w * 0.88, h * 0.5)
    ctx.font = `700 ${Math.round(h * 0.22)}px Arial, sans-serif`
    ctx.fillText('Puerta', w * 0.12, h * 0.82)
    ctx.fillText('Puerta', w * 0.88, h * 0.82)
    ctx.fillStyle = '#7ec8e8'
    ctx.font = `800 ${Math.round(h * 0.28)}px Arial, sans-serif`
    ctx.fillText('TRIBUNA POPULAR', w * 0.5, h * 0.5)
  } else {
    ctx.font = `800 ${Math.round(h * 0.46)}px Arial, sans-serif`
    ctx.fillText(`Puerta ${kind}`, w / 2, h * 0.52)
  }
}

function paintAsphalt(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#3c4044'
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 1800; i++) {
    const n = (i * 47) % 255
    ctx.fillStyle = `rgba(${n},${n},${n},0.05)`
    ctx.fillRect((i * 73) % w, (i * 31) % h, 2, 2)
  }
}

function paintLaneMarks(ctx: CanvasRenderingContext2D, w: number, h: number, farSide: boolean): void {
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#f4f6f8'
  const dash = 46
  const gap = 28
  for (let x = 20; x < w; x += dash + gap) {
    ctx.fillRect(x, h * 0.48, dash, 11)
  }
  ctx.fillRect(0, 10, w, 6)
  ctx.fillRect(0, h - 16, w, 6)
  const arrowY = farSide ? h * 0.28 : h * 0.7
  for (let x = 80; x < w - 40; x += 220) {
    ctx.beginPath()
    if (!farSide) {
      ctx.moveTo(x, arrowY)
      ctx.lineTo(x + 34, arrowY - 16)
      ctx.lineTo(x + 34, arrowY - 6)
      ctx.lineTo(x + 70, arrowY - 6)
      ctx.lineTo(x + 70, arrowY + 6)
      ctx.lineTo(x + 34, arrowY + 6)
      ctx.lineTo(x + 34, arrowY + 16)
    } else {
      ctx.moveTo(x + 70, arrowY)
      ctx.lineTo(x + 36, arrowY - 16)
      ctx.lineTo(x + 36, arrowY - 6)
      ctx.lineTo(x, arrowY - 6)
      ctx.lineTo(x, arrowY + 6)
      ctx.lineTo(x + 36, arrowY + 6)
      ctx.lineTo(x + 36, arrowY + 16)
    }
    ctx.closePath()
    ctx.fill()
  }
}

function paintMural(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#7ec8e8')
  sky.addColorStop(0.55, '#f0d24a')
  sky.addColorStop(1, '#3f8f4a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#2f7a3c'
  ctx.beginPath()
  ctx.moveTo(0, h * 0.62)
  ctx.quadraticCurveTo(w * 0.25, h * 0.48, w * 0.5, h * 0.64)
  ctx.quadraticCurveTo(w * 0.75, h * 0.8, w, h * 0.58)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.fill()
  ctx.fillStyle = '#f4fbff'
  ctx.beginPath()
  ctx.arc(w * 0.5, h * 0.46, h * 0.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1a1a1a'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.fillStyle = '#1a1a1a'
  ctx.beginPath()
  ctx.arc(w * 0.5, h * 0.46, h * 0.07, 0, Math.PI * 2)
  ctx.fill()
  const players = [
    { x: 0.16, shirt: '#f8fafc', shorts: '#1d4ed8' },
    { x: 0.34, shirt: '#7dd3fc', shorts: '#0f172a' },
    { x: 0.68, shirt: '#fde68a', shorts: '#7f1d1d' },
    { x: 0.84, shirt: '#fecaca', shorts: '#111827' },
  ]
  players.forEach((p) => {
    const x = w * p.x
    ctx.fillStyle = '#c68642'
    ctx.beginPath()
    ctx.arc(x, h * 0.28, h * 0.09, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = p.shirt
    ctx.fillRect(x - h * 0.11, h * 0.38, h * 0.22, h * 0.28)
    ctx.fillStyle = p.shorts
    ctx.fillRect(x - h * 0.1, h * 0.66, h * 0.09, h * 0.22)
    ctx.fillRect(x + h * 0.01, h * 0.66, h * 0.09, h * 0.22)
  })
}

function paintSidewalk(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#c5c1b6'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#a9a498'
  ctx.lineWidth = 2
  for (let x = 0; x < w; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, h)
    ctx.stroke()
  }
  for (let y = 0; y < h; y += 48) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y)
    ctx.stroke()
  }
}

function addGooseneck(
  parent: THREE.Object3D,
  u: number,
  lamps: THREE.MeshStandardMaterial[],
  spots: THREE.SpotLight[],
): void {
  const metal = new THREE.MeshStandardMaterial({ color: 0x4b5560, metalness: 0.55, roughness: 0.38 })
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe2,
    emissive: 0xffe6b0,
    emissiveIntensity: 0.05,
    roughness: 0.28,
  })
  lamps.push(lampMat)
  const arm = addBox(parent, 0.06, 0.06, 0.72, metal, u, WALL_OUTER_V - 0.28, CAP_Y + 0.18, false)
  arm.castShadow = false
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.28), lampMat)
  head.position.copy(pitchToWorld(u, WALL_OUTER_V - 0.62, CAP_Y + 0.08))
  head.quaternion.copy(streetQuaternion())
  parent.add(head)
  const spot = new THREE.SpotLight(0xffe2b0, 0, 9, Math.PI / 5.4, 0.45, 1.2)
  spot.position.copy(pitchToWorld(u, WALL_OUTER_V - 0.58, CAP_Y + 0.02))
  spot.target.position.copy(pitchToWorld(u, WALL_OUTER_V - 0.02, UPPER_Y - 0.2))
  parent.add(spot, spot.target)
  spots.push(spot)
}

function addStreetLamp(
  parent: THREE.Object3D,
  u: number,
  heads: THREE.MeshStandardMaterial[],
  lights: THREE.PointLight[],
): void {
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.45, roughness: 0.4 })
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8f1d8,
    emissive: 0xffe7b0,
    emissiveIntensity: 0.04,
    roughness: 0.25,
  })
  heads.push(headMat)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 8.4, 10), poleMat)
  pole.position.copy(pitchToWorld(u, (MEDIAN_V0 + MEDIAN_V1) / 2, 4.2))
  pole.castShadow = true
  parent.add(pole)
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 8), poleMat)
    arm.position.copy(pitchToWorld(u, (MEDIAN_V0 + MEDIAN_V1) / 2 + side * 1.15, 8.15))
    arm.quaternion.copy(streetQuaternion())
    arm.rotateX(Math.PI / 2.15)
    parent.add(arm)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.3), headMat)
    head.position.copy(pitchToWorld(u, (MEDIAN_V0 + MEDIAN_V1) / 2 + side * 2.15, 7.85))
    head.quaternion.copy(streetQuaternion())
    parent.add(head)
  }
  const light = new THREE.PointLight(0xffe2b8, 0, 22, 1.6)
  light.position.copy(pitchToWorld(u, (MEDIAN_V0 + MEDIAN_V1) / 2, 7.6))
  parent.add(light)
  lights.push(light)
}

function addTree(parent: THREE.Object3D, u: number, v: number, scale: number): void {
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12 * scale, 0.18 * scale, 1.8 * scale, 7),
    new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 0.9 }),
  )
  trunk.position.copy(pitchToWorld(u, v, 0.9 * scale))
  trunk.castShadow = true
  parent.add(trunk)
  const crown = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15 * scale, 1),
    new THREE.MeshStandardMaterial({ color: 0x4f7a3c, roughness: 0.86 }),
  )
  crown.position.copy(pitchToWorld(u, v, 2.15 * scale))
  crown.castShadow = true
  parent.add(crown)
}

function addGate(
  parent: THREE.Object3D,
  u: number,
  width: number,
  lintel: THREE.Texture,
): void {
  const recess = new THREE.MeshStandardMaterial({ color: 0x2a3036, roughness: 0.62, metalness: 0.28 })
  const metal = new THREE.MeshStandardMaterial({ color: 0x3a4148, roughness: 0.45, metalness: 0.42 })
  const step = new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.86 })
  addBox(parent, width, 2.55, 0.18, recess, u, WALL_OUTER_V + 0.16, 1.32)
  addBox(parent, width * 0.48, 2.42, 0.06, metal, u - width * 0.24, WALL_OUTER_V - 0.02, 1.28, false)
  addBox(parent, width * 0.48, 2.42, 0.06, metal, u + width * 0.24, WALL_OUTER_V - 0.02, 1.28, false)
  addBox(parent, width + 0.35, 0.18, 0.7, step, u, WALL_OUTER_V - 0.42, 0.09, false)
  addBox(parent, width + 0.15, 0.12, 0.42, step, u, WALL_OUTER_V - 0.22, 0.22, false)
  addStreetPlane(parent, width + 0.2, 0.42, bannerMaterial(lintel), u, WALL_OUTER_V - 0.04, 2.78, `Gate_Lintel_${u}`)
}

function pitchGround(
  parent: THREE.Object3D,
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  y: number,
  material: THREE.Material,
  name: string,
): THREE.Mesh {
  const uMin = Math.min(u0, u1)
  const uMax = Math.max(u0, u1)
  const vMin = Math.min(v0, v1)
  const vMax = Math.max(v0, v1)
  const corners = [
    pitchToWorld(uMin, vMin, y),
    pitchToWorld(uMin, vMax, y),
    pitchToWorld(uMax, vMax, y),
    pitchToWorld(uMax, vMin, y),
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
  const mesh = new THREE.Mesh(geo, material)
  mesh.name = name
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

function hideFloatingWhitePlanes(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const geo = obj.geometry
    if (!geo) return
    geo.computeBoundingBox()
    const box = geo.boundingBox
    if (!box) return
    const size = new THREE.Vector3()
    box.getSize(size)
    const world = new THREE.Box3().setFromObject(obj)
    const worldSize = new THREE.Vector3()
    world.getSize(worldSize)
    const thin = Math.min(worldSize.x, worldSize.y, worldSize.z) < 0.18
    const wide = Math.max(worldSize.x, worldSize.z) > 2.4
    const floating = world.min.y > 6.5
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
    const white = mats.some((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial) && !(material instanceof THREE.MeshBasicMaterial)) return false
      const c = material.color
      return c.r > 0.9 && c.g > 0.9 && c.b > 0.9 && !material.map
    })
    if (thin && wide && floating && white) obj.visible = false
  })
}

export function buildExterior(): ExteriorHandles {
  const group = new THREE.Group()
  group.name = 'Gallardo_Exterior_StreetView'

  const tileCeleste = canvasMap((ctx, w, h) => paintTiles(ctx, w, h, TILE_CELESTE, TILE_CELESTE_GROUT), 512, 512)
  tileCeleste.wrapS = THREE.RepeatWrapping
  tileCeleste.wrapT = THREE.RepeatWrapping
  tileCeleste.repeat.set(8, 3)
  const tileBeige = canvasMap((ctx, w, h) => paintTiles(ctx, w, h, TILE_BEIGE, TILE_BEIGE_GROUT), 512, 512)
  tileBeige.wrapS = THREE.RepeatWrapping
  tileBeige.wrapT = THREE.RepeatWrapping
  tileBeige.repeat.set(6, 3)

  const skyMat = new THREE.MeshStandardMaterial({ color: SKY, roughness: 0.46, metalness: 0.06 })
  const beigeMat = bannerMaterial(tileBeige)
  const celesteMat = bannerMaterial(tileCeleste)
  const wallCore = new THREE.MeshStandardMaterial({ color: 0x8aa8b4, roughness: 0.78 })

  addBox(group, FACADE_LEN, LOWER_H + UPPER_H, WALL_T, wallCore, FACADE_UC, (WALL_OUTER_V + WALL_INNER_V) / 2, (LOWER_H + UPPER_H) / 2)
  addBox(group, FACADE_LEN + 0.3, 0.16, WALL_T + 0.12, skyMat, FACADE_UC, WALL_OUTER_V + 0.18, CAP_Y)

  const leftFascia = canvasMap(paintSportingCristalFascia, 2048, 512)
  const mainFascia = canvasMap(paintMainFascia, 3072, 512)
  const sponsorFascia = canvasMap(paintSponsorFascia, 1536, 512)
  addStreetPlane(group, 34.5, UPPER_H - 0.12, bannerMaterial(leftFascia), 38.4, WALL_OUTER_V - 0.03, UPPER_Y, 'Facade_Fascia_SportingCristal')
  addStreetPlane(group, 46.5, UPPER_H - 0.08, bannerMaterial(mainFascia), -1.2, WALL_OUTER_V - 0.03, UPPER_Y, 'Facade_Fascia_Gallardo')
  addStreetPlane(group, 24.8, UPPER_H - 0.12, bannerMaterial(sponsorFascia), -41.6, WALL_OUTER_V - 0.03, UPPER_Y, 'Facade_Fascia_Sponsors')

  const sportingTex = canvasMap(paintSportingPanel, 1024, 768)
  const cristalTex = canvasMap(paintCristalPanel, 1024, 768)
  const scTex = canvasMap(paintScPanel, 1024, 768)
  const celimaTex = canvasMap(paintCelimaPanel, 1280, 768)
  const beigeTex = canvasMap(paintBeigeBay, 1024, 768)
  const lintel6 = canvasMap((ctx, w, h) => paintGateLintel(ctx, w, h, '6'), 768, 192)
  const lintel78 = canvasMap((ctx, w, h) => paintGateLintel(ctx, w, h, '78'), 1280, 220)
  const lintel10 = canvasMap((ctx, w, h) => paintGateLintel(ctx, w, h, '10'), 768, 192)

  addStreetPlane(group, 14.5, LOWER_H - 0.08, bannerMaterial(sportingTex), 40.2, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Sporting_N')
  addStreetPlane(group, 10.4, LOWER_H - 0.08, bannerMaterial(scTex), 27.6, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_SC')
  addStreetPlane(group, 14.8, LOWER_H - 0.08, bannerMaterial(cristalTex), 14.8, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Cristal')
  addStreetPlane(group, 8.6, LOWER_H - 0.08, bannerMaterial(beigeTex), 3.0, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Beige_78L')
  addStreetPlane(group, 8.6, LOWER_H - 0.08, bannerMaterial(beigeTex), -10.6, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Beige_78R')
  addStreetPlane(group, 16.4, LOWER_H - 0.08, bannerMaterial(celimaTex), -22.4, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Celima')
  addStreetPlane(group, 8.2, LOWER_H - 0.08, bannerMaterial(beigeTex), -35.2, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Beige_10L')
  addStreetPlane(group, 8.2, LOWER_H - 0.08, bannerMaterial(beigeTex), -46.6, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Beige_10R')
  addStreetPlane(group, 12.4, LOWER_H - 0.08, bannerMaterial(sportingTex), 51.4, WALL_OUTER_V - 0.025, LOWER_Y, 'Facade_Tile_Sporting_End')
  addBox(group, 7.4, LOWER_H, 0.08, beigeMat, 50.8, WALL_OUTER_V - 0.01, LOWER_Y, false)
  addBox(group, 6.6, LOWER_H, 0.08, celesteMat, -53.2, WALL_OUTER_V - 0.01, LOWER_Y, false)

  addGate(group, 50.6, 4.4, lintel6)
  addGate(group, -3.8, 6.6, lintel78)
  addGate(group, -40.9, 4.6, lintel10)

  const lamps: THREE.MeshStandardMaterial[] = []
  const fasciaSpots: THREE.SpotLight[] = []
  for (let u = FACADE_U0 + 3; u <= FACADE_U1 - 2; u += 6.4) addGooseneck(group, u, lamps, fasciaSpots)

  const sidewalkMap = canvasMap(paintSidewalk, 1024, 256)
  sidewalkMap.wrapS = THREE.RepeatWrapping
  sidewalkMap.wrapT = THREE.RepeatWrapping
  sidewalkMap.repeat.set(18, 2)
  pitchGround(
    group,
    FACADE_U0 - 5,
    FACADE_U1 + 5,
    SIDEWALK_V1,
    SIDEWALK_V0,
    0.03,
    bannerMaterial(sidewalkMap, { roughness: 0.9 }),
    'Exterior_Sidewalk',
  )

  const plaza = addBox(
    group,
    12.4,
    0.08,
    6.4,
    new THREE.MeshStandardMaterial({ color: CONCRETE, roughness: 0.88 }),
    -47.2,
    -77.35,
    0.04,
    false,
  )
  plaza.name = 'Gallardo_Memorial_Plaza'

  const asphaltMap = canvasMap(paintAsphalt, 512, 512)
  asphaltMap.wrapS = THREE.RepeatWrapping
  asphaltMap.wrapT = THREE.RepeatWrapping
  asphaltMap.repeat.set(20, 4)
  const asphaltMat = bannerMaterial(asphaltMap, { roughness: 0.92 })
  pitchGround(group, FACADE_U0 - 9, FACADE_U1 + 9, MEDIAN_V0, ROAD_NEAR_V0, 0.02, asphaltMat, 'Exterior_Avenue_Near')
  pitchGround(group, FACADE_U0 - 9, FACADE_U1 + 9, ROAD_FAR_V1, MEDIAN_V1, 0.02, asphaltMat, 'Exterior_Avenue_Far')

  const nearMarks = canvasMap((ctx, w, h) => paintLaneMarks(ctx, w, h, false), 2048, 256)
  const farMarks = canvasMap((ctx, w, h) => paintLaneMarks(ctx, w, h, true), 2048, 256)
  pitchGround(
    group,
    FACADE_U0 - 8,
    FACADE_U1 + 8,
    MEDIAN_V0 - 0.15,
    ROAD_NEAR_V0 + 0.15,
    0.035,
    new THREE.MeshStandardMaterial({
      map: nearMarks,
      transparent: true,
      roughness: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    }),
    'Exterior_LaneMarks_Near',
  )
  pitchGround(
    group,
    FACADE_U0 - 8,
    FACADE_U1 + 8,
    ROAD_FAR_V1 - 0.15,
    MEDIAN_V1 + 0.15,
    0.035,
    new THREE.MeshStandardMaterial({
      map: farMarks,
      transparent: true,
      roughness: 0.7,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    }),
    'Exterior_LaneMarks_Far',
  )

  const medianMat = new THREE.MeshStandardMaterial({ color: 0x8d9094, roughness: 0.86 })
  const curbMat = new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.55 })
  addBox(group, FACADE_LEN + 16, 0.16, MEDIAN_V1 - MEDIAN_V0, medianMat, FACADE_UC, (MEDIAN_V0 + MEDIAN_V1) / 2, 0.08, false)
  addBox(group, FACADE_LEN + 16, 0.18, 0.16, curbMat, FACADE_UC, MEDIAN_V0, 0.1, false)
  addBox(group, FACADE_LEN + 16, 0.18, 0.16, curbMat, FACADE_UC, MEDIAN_V1, 0.1, false)
  addBox(group, FACADE_LEN + 10, 0.14, 0.14, curbMat, FACADE_UC, SIDEWALK_V1, 0.08, false)
  addBox(group, FACADE_LEN + 10, 0.14, 0.14, curbMat, FACADE_UC, ROAD_FAR_V1, 0.08, false)

  const lampHeads: THREE.MeshStandardMaterial[] = []
  const lampLights: THREE.PointLight[] = []
  for (let u = -48; u <= 48; u += 16) addStreetLamp(group, u, lampHeads, lampLights)

  pitchGround(
    group,
    FACADE_U0 - 8,
    FACADE_U1 + 8,
    OPP_WALK_V1,
    ROAD_FAR_V1,
    0.03,
    bannerMaterial(sidewalkMap, { roughness: 0.9 }),
    'Exterior_Opposite_Sidewalk',
  )
  pitchGround(
    group,
    FACADE_U0 - 9,
    FACADE_U1 + 9,
    -105.6,
    OPP_WALK_V1,
    0.05,
    new THREE.MeshStandardMaterial({ color: GRASS, roughness: 0.94 }),
    'Exterior_Viaduct_Embankment',
  )

  const retain = new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.88 })
  addBox(group, FACADE_LEN + 16, 3.15, 0.42, retain, FACADE_UC, -102.85, 1.58)
  const mural = canvasMap(paintMural, 1024, 512)
  mural.wrapS = THREE.RepeatWrapping
  mural.wrapT = THREE.ClampToEdgeWrapping
  const muralW = FACADE_LEN + 12
  const muralH = 2.95
  mural.repeat.set((muralW / muralH) / (1024 / 512), 1)
  addAvenuePlane(
    group,
    muralW,
    muralH,
    bannerMaterial(mural, { side: THREE.DoubleSide }),
    FACADE_UC,
    -102.52,
    1.62,
    'Evitamiento_Soccer_Mural',
  )

  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8b9094, roughness: 0.8 })
  const girderMat = new THREE.MeshStandardMaterial({ color: RUST, roughness: 0.48, metalness: 0.38 })
  addBox(group, FACADE_LEN + 22, 0.55, 8.6, deckMat, FACADE_UC, VIADUCT_V, 6.55)
  addBox(group, FACADE_LEN + 22, 0.85, 0.28, girderMat, FACADE_UC, VIADUCT_V - 3.9, 5.85)
  addBox(group, FACADE_LEN + 22, 0.85, 0.28, girderMat, FACADE_UC, VIADUCT_V + 3.9, 5.85)
  addBox(group, FACADE_LEN + 22, 0.7, 0.22, girderMat, FACADE_UC, VIADUCT_V, 5.78)
  for (let u = FACADE_U0 - 4; u <= FACADE_U1 + 4; u += 14) {
    addBox(group, 1.15, 5.4, 1.15, deckMat, u, VIADUCT_V, 2.7)
  }
  const railMat = new THREE.MeshStandardMaterial({ color: 0xd5dbe0, metalness: 0.35, roughness: 0.4 })
  addBox(group, FACADE_LEN + 22, 0.9, 0.08, railMat, FACADE_UC, VIADUCT_V - 4.2, 7.2, false)
  addBox(group, FACADE_LEN + 22, 0.9, 0.08, railMat, FACADE_UC, VIADUCT_V + 4.2, 7.2, false)

  for (let i = 0; i < 11; i++) {
    addTree(group, -50 + i * 10, -99.85 - (i % 3) * 0.2, 0.62 + (i % 4) * 0.05)
  }

  const refreshSponsor = () => {
    const canvas = sponsorFascia.image as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    paintSponsorFascia(ctx, canvas.width, canvas.height)
    sponsorFascia.needsUpdate = true
  }
  void Promise.all([loadLogo('/sponsors/1xbet-white.png'), loadLogo('/sponsors/caja-piura-white.png')]).then(refreshSponsor)
  window.setTimeout(refreshSponsor, 600)

  return {
    group,
    setNightMix: (mix: number) => {
      lamps.forEach((lamp) => {
        lamp.emissiveIntensity = 0.05 + mix * 2.8
      })
      fasciaSpots.forEach((spot) => {
        spot.intensity = mix * 7.5
      })
      lampHeads.forEach((head) => {
        head.emissiveIntensity = 0.04 + mix * 6.2
      })
      lampLights.forEach((light) => {
        light.intensity = mix * 16
      })
    },
    hideReplacedModelParts: (model: THREE.Object3D) => {
      hideNamed(model, [
        'Occidente_Parking_Lot',
        'Occidente_Facade_Detail_V3',
        'Occidente_Facade_SignBoards_V3',
        'Occidente_Facade_Text_1',
        'Occidente_Facade_Text_2',
        'Occidente_Facade_Text_3',
      ])
      hideFloatingWhitePlanes(model)
      hideFloatingWhitePlanes(group)
    },
  }
}
