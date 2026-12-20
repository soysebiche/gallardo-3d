import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { dryEarthMaps, applyPbrMaps } from './pbrMaterials'

const SAT_SIZE = 720
const SAT_HALF = SAT_SIZE / 2
const SAT_Y = -0.06
const FADE_INNER = 320
const FADE_OUTER = 360
const CANYON_FEATHER = 5.5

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

function inLocalRiver(x: number, z: number): boolean {
  if (!pointInRing(x, z, geometry.rioWater)) return false
  return x > -190 && x < 130 && z > 18 && z < 188
}

function inCliffRegion(x: number, z: number): boolean {
  if (inStadiumKeepout(x, z)) return false
  return x > -158 && x < 34 && z > 26 && z < 170
}

/** Río Rímac canyon + sculpted barranco, south of Cabecera Sur. */
export function inCanyonCutout(x: number, z: number): boolean {
  return inLocalRiver(x, z) || inCliffRegion(x, z)
}

function canyonCoverage(x: number, z: number): number {
  if (inCanyonCutout(x, z)) return 1
  const riverDist = inLocalRiver(x, z) ? 0 : distToRing(x, z, geometry.rioWater)
  const localRiver = x > -198 && x < 138 && z > 12 && z < 196 ? riverDist : Infinity
  let cliffDist = Infinity
  if (!inStadiumKeepout(x, z)) {
    const dx = x < -158 ? -158 - x : x > 34 ? x - 34 : 0
    const dz = z < 26 ? 26 - z : z > 170 ? z - 170 : 0
    cliffDist = Math.hypot(dx, dz)
    if (inCliffRegion(x, z)) cliffDist = 0
  }
  const d = Math.min(localRiver, cliffDist)
  if (d >= CANYON_FEATHER) return 0
  return 1 - d / CANYON_FEATHER
}

function radialFade(x: number, z: number): number {
  const r = Math.hypot(x, z)
  if (r <= FADE_INNER) return 1
  if (r >= FADE_OUTER) return 0
  const t = (r - FADE_INNER) / (FADE_OUTER - FADE_INNER)
  return 1 - t * t * (3 - 2 * t)
}

function satelliteAlphaMap(): THREE.CanvasTexture {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  const img = ctx.createImageData(size, size)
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
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.flipY = true
  tex.needsUpdate = true
  return tex
}

function satelliteGeometry(): THREE.BufferGeometry {
  const segs = 180
  const geo = new THREE.PlaneGeometry(SAT_SIZE, SAT_SIZE, segs, segs)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    uv.setXY(i, (x + SAT_HALF) / SAT_SIZE, 1 - (z + SAT_HALF) / SAT_SIZE)
  }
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
    alphaTest: 0.04,
    depthWrite: true,
    side: THREE.FrontSide,
  })

  const plane = new THREE.Mesh(satelliteGeometry(), material)
  plane.name = 'Rimac_Satellite_Ortho'
  plane.position.set(0, SAT_Y, 0)
  plane.receiveShadow = true
  plane.castShadow = false
  group.add(plane)

  const skirt = new THREE.Mesh(
    new THREE.RingGeometry(300, 980, 80, 1),
    applyPbrMaps(dryEarthMaps(), { roughness: 0.98, metalness: 0, bumpScale: 0.06, color: 0x8a7a62 }),
  )
  skirt.rotation.x = -Math.PI / 2
  skirt.position.y = -0.16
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
