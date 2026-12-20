import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { dryEarthMaps, applyPbrMaps } from './pbrMaterials'

const SAT_SIZE = 720
const SAT_HALF = SAT_SIZE / 2
const SAT_Y = -0.22
const FADE_INNER = 320
const FADE_OUTER = 360
const CANYON_FEATHER = 22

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

function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

function distToRing(x: number, z: number, ring: number[][]): number {
  let best = Infinity
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    best = Math.min(best, distToSegment(x, z, ring[j][0], ring[j][1], ring[i][0], ring[i][1]))
  }
  return best
}

function inStadiumKeepout(x: number, z: number): boolean {
  if (pointInRing(x, z, geometry.standsOuter) || pointInRing(x, z, geometry.leisure)) return true
  return Math.hypot(x, z) < 78
}

function inLocalRiverBand(x: number, z: number): boolean {
  return x > -200 && x < 178 && z > 14 && z < 196
}

function inCliffRegion(x: number, z: number): boolean {
  if (inStadiumKeepout(x, z)) return false
  return x > -157.1 && x < 30.4 && z > 24.7 && z < 166.9
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function signedRiverDistance(x: number, z: number): number {
  const dist = distToRing(x, z, geometry.rioWater)
  return pointInRing(x, z, geometry.rioWater) ? -dist : dist
}

function signedCliffDistance(x: number, z: number): number {
  if (inStadiumKeepout(x, z)) return CANYON_FEATHER + 1
  const dx = x < -157.1 ? -157.1 - x : x > 30.4 ? x - 30.4 : 0
  const dz = z < 24.7 ? 24.7 - z : z > 166.9 ? z - 166.9 : 0
  if (dx === 0 && dz === 0) {
    const inside = Math.min(x + 157.1, 30.4 - x, z - 24.7, 166.9 - z)
    return -inside
  }
  return Math.hypot(dx, dz)
}

/** Río Rímac canyon + sculpted barranco, south of Cabecera Sur. */
export function inCanyonCutout(x: number, z: number): boolean {
  return (inLocalRiverBand(x, z) && pointInRing(x, z, geometry.rioWater)) || inCliffRegion(x, z)
}

function canyonCoverage(x: number, z: number): number {
  const river = inLocalRiverBand(x, z) ? signedRiverDistance(x, z) : CANYON_FEATHER + 1
  const cliff = signedCliffDistance(x, z)
  const signed = Math.min(river, cliff)
  return 1 - smoothstep(-4, CANYON_FEATHER, signed)
}

function radialFade(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r <= FADE_INNER) return 1
  if (r >= FADE_OUTER) return 0
  const t = (r - FADE_INNER) / (FADE_OUTER - FADE_INNER)
  return 1 - t * t * (3 - 2 * t)
}

function satelliteAlphaMap(): THREE.CanvasTexture {
  const size = 2048
  const raw = document.createElement('canvas')
  raw.width = size
  raw.height = size
  const rawCtx = raw.getContext('2d')
  if (!rawCtx) throw new Error('Canvas no disponible')
  const img = rawCtx.createImageData(size, size)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = -SAT_HALF + ((px + 0.5) / size) * SAT_SIZE
      const z = -SAT_HALF + ((py + 0.5) / size) * SAT_SIZE
      const alpha = radialFade(x, z) * (1 - canyonCoverage(x, z))
      const v = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
      const i = (py * size + px) * 4
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  }
  rawCtx.putImageData(img, 0, 0)

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  ctx.filter = 'blur(10px)'
  ctx.drawImage(raw, 0, 0)
  ctx.filter = 'none'

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.flipY = true
  tex.minFilter = THREE.LinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

function satelliteGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(SAT_SIZE, SAT_SIZE, 1, 1)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    pos.setY(i, 0)
    uv.setXY(i, (x + SAT_HALF) / SAT_SIZE, 1 - (z + SAT_HALF) / SAT_SIZE)
  }
  pos.needsUpdate = true
  uv.needsUpdate = true
  geo.computeVertexNormals()
  return geo
}

export interface SatelliteHandles {
  group: THREE.Group
  texture: THREE.Texture
  setAnisotropy: (value: number) => void
}

export function buildSatelliteTerrain(): SatelliteHandles {
  const group = new THREE.Group()
  group.name = 'satellite-terrain'

  const texture = new THREE.TextureLoader().load('/textures/rimac_satellite_2k.jpg')
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.flipY = true

  const alphaMap = satelliteAlphaMap()
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    alphaMap,
    roughness: 0.94,
    metalness: 0,
    transparent: true,
    alphaTest: 0.01,
    depthWrite: false,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: 4,
    polygonOffsetUnits: 4,
  })

  const plane = new THREE.Mesh(satelliteGeometry(), material)
  plane.name = 'Rimac_Satellite_Ortho'
  plane.position.set(0, SAT_Y, 0)
  plane.receiveShadow = true
  plane.castShadow = false
  plane.renderOrder = 1
  group.add(plane)

  const skirt = new THREE.Mesh(
    new THREE.RingGeometry(300, 980, 80, 1),
    applyPbrMaps(dryEarthMaps(), { roughness: 0.98, metalness: 0, bumpScale: 0.06, color: 0x8a7a62 }),
  )
  skirt.rotation.x = -Math.PI / 2
  skirt.position.y = -0.45
  skirt.receiveShadow = true
  skirt.name = 'Lima_Earth_Skirt'
  group.add(skirt)

  return {
    group,
    texture,
    setAnisotropy: (value: number) => {
      texture.anisotropy = value
      texture.needsUpdate = true
    },
  }
}
