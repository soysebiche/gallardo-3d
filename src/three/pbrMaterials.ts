import * as THREE from 'three'

export interface PbrMaps {
  map: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
  normalMap?: THREE.CanvasTexture
  alphaMap?: THREE.CanvasTexture
}

const cache = new Map<string, PbrMaps | THREE.CanvasTexture>()

function hash(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return n - Math.floor(n)
}

function noise(x: number, y: number, seed = 1): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash(x0, y0, seed)
  const b = hash(x0 + 1, y0, seed)
  const c = hash(x0, y0 + 1, seed)
  const d = hash(x0 + 1, y0 + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function fbm(x: number, y: number, seed = 1, octaves = 4): number {
  let value = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    value += noise(x * freq, y * freq, seed + i * 19) * amp
    amp *= 0.5
    freq *= 2
  }
  return value
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  return { canvas, ctx }
}

function toTexture(canvas: HTMLCanvasElement, color = true, repeat = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 8
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.needsUpdate = true
  return tex
}

function paintRgb(
  w: number,
  h: number,
  colorAt: (x: number, y: number) => [number, number, number, number?],
): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(w, h)
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = colorAt(x, y)
      const i = (y * w + x) * 4
      img.data[i] = Math.max(0, Math.min(255, r))
      img.data[i + 1] = Math.max(0, Math.min(255, g))
      img.data[i + 2] = Math.max(0, Math.min(255, b))
      img.data[i + 3] = Math.max(0, Math.min(255, a))
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function grayCanvas(w: number, h: number, paint: (x: number, y: number) => number): HTMLCanvasElement {
  return paintRgb(w, h, (x, y) => {
    const v = paint(x, y) * 255
    return [v, v, v]
  })
}

function mapsFrom(
  key: string,
  albedo: HTMLCanvasElement,
  roughness: HTMLCanvasElement,
  bump: HTMLCanvasElement,
  extras?: { alpha?: HTMLCanvasElement; normal?: HTMLCanvasElement },
): PbrMaps {
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const maps: PbrMaps = {
    map: toTexture(albedo, true),
    roughnessMap: toTexture(roughness, false),
    bumpMap: toTexture(bump, false),
  }
  if (extras?.alpha) maps.alphaMap = toTexture(extras.alpha, false)
  if (extras?.normal) maps.normalMap = toTexture(extras.normal, false)
  cache.set(key, maps)
  return maps
}

function heightToNormal(height: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const w = height.width
  const h = height.height
  const src = height.getContext('2d')!.getImageData(0, 0, w, h).data
  const { canvas, ctx } = makeCanvas(w, h)
  const img = ctx.createImageData(w, h)
  const sample = (x: number, y: number) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength
      const nx = -dx
      const ny = -dy
      const nz = 1
      const len = Math.hypot(nx, ny, nz) || 1
      const i = (y * w + x) * 4
      img.data[i] = ((nx / len) * 0.5 + 0.5) * 255
      img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255
      img.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export function concreteDetailMaps(kind: 'painted' | 'weathered' | 'retaining' | 'paving' = 'painted'): PbrMaps {
  const key = `concrete:${kind}`
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const size = 512
  const albedo = paintRgb(size, size, (x, y) => {
    const n = fbm(x * 0.035, y * 0.035, kind === 'retaining' ? 17 : 21, 5)
    const stain = fbm(x * 0.012, y * 0.02, 29, 3)
    const seamX = x % 64 < 1.4 ? -18 : 0
    const seamY = y % 64 < 1.2 ? -14 : 0
    const dust = kind === 'weathered' || kind === 'retaining' ? stain * 22 : stain * 10
    const streak = kind === 'retaining' ? Math.max(0, fbm(x * 0.08, y * 0.01, 44, 3) - 0.55) * 70 : 0
    const base = kind === 'retaining' ? 168 : kind === 'paving' ? 214 : 236
    const v = base + (n - 0.5) * 28 - dust + seamX + seamY - streak
    const warm = kind === 'retaining' ? 8 : 2
    return [v + warm, v, v - 4]
  })
  const roughness = grayCanvas(256, 256, (x, y) => 0.58 + fbm(x * 0.06, y * 0.06, 31) * 0.3)
  const bump = grayCanvas(256, 256, (x, y) => {
    const seam = x % 32 < 1 || y % 32 < 1 ? 0.22 : 0.5
    return seam + fbm(x * 0.14, y * 0.14, 33) * 0.28
  })
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 2.1) })
}

export function corrugatedRoofMaps(): PbrMaps {
  const key = 'roof'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(1024, 512, (x, y) => {
    const rib = Math.sin((y / 512) * Math.PI * 64) * 0.5 + 0.5
    const n = fbm(x * 0.02, y * 0.08, 51, 4)
    const weather = fbm(x * 0.01, y * 0.03, 52, 3)
    const shade = 78 + rib * 46 + (n - 0.5) * 12 - weather * 10
    return [shade, shade + 2, shade + 4]
  })
  const roughness = grayCanvas(512, 256, (x, y) => {
    const rib = Math.sin((y / 256) * Math.PI * 64) * 0.5 + 0.5
    return 0.28 + rib * 0.18 + fbm(x * 0.04, y * 0.04, 53) * 0.12
  })
  const bump = grayCanvas(512, 256, (_x, y) => 0.28 + (Math.sin((y / 256) * Math.PI * 64) * 0.5 + 0.5) * 0.62)
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 4.2) })
}

export function steelMaps(): PbrMaps {
  const key = 'steel'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(256, 256, (x, y) => {
    const n = fbm(x * 0.08, y * 0.08, 61, 4)
    const v = 92 + (n - 0.5) * 18
    return [v, v + 2, v + 4]
  })
  const roughness = grayCanvas(128, 128, (x, y) => 0.32 + fbm(x * 0.1, y * 0.1, 62) * 0.16)
  const bump = grayCanvas(128, 128, (x, y) => 0.48 + fbm(x * 0.16, y * 0.16, 63) * 0.12)
  return mapsFrom(key, albedo, roughness, bump)
}

export function seatMaps(): PbrMaps {
  const key = 'seats'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(512, 512, (x, y) => {
    const gx = x % 32
    const gy = y % 28
    const gap = gx < 2 || gy < 2 ? -38 : 0
    const bowl = gx > 6 && gx < 26 && gy > 6 && gy < 22 ? 10 : 0
    const n = fbm(x * 0.08, y * 0.08, 71, 3)
    const v = 214 + gap + bowl + (n - 0.5) * 16
    return [v, v, v + 2]
  })
  const roughness = grayCanvas(256, 256, (x, y) => {
    const gap = x % 16 < 1 || y % 14 < 1 ? 0.18 : 0
    return 0.38 + gap + fbm(x * 0.1, y * 0.1, 72) * 0.12
  })
  const bump = grayCanvas(256, 256, (x, y) => {
    const gx = x % 16
    const gy = y % 14
    if (gx < 1 || gy < 1) return 0.18
    if (gx > 3 && gx < 13 && gy > 3 && gy < 11) return 0.62
    return 0.48
  })
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 3.2) })
}

export function cliffMaps(): PbrMaps {
  const key = 'cliff'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(1024, 1024, (x, y) => {
    const layer = Math.sin(y * 0.045 + fbm(x * 0.01, y * 0.02, 81, 3) * 6) * 0.5 + 0.5
    const n = fbm(x * 0.03, y * 0.03, 82, 5)
    const grit = hash(x, y, 9)
    const veg = y < 180 ? Math.max(0, fbm(x * 0.02, y * 0.04, 83, 3) - 0.55) * 1.6 : 0
    const ochre = [168, 132, 86]
    const taupe = [122, 108, 92]
    const grey = [108, 104, 98]
    const mix = layer > 0.62 ? ochre : layer > 0.32 ? taupe : grey
    const lift = (n - 0.5) * 28 + (grit - 0.5) * 12
    return [
      mix[0] + lift - veg * 70,
      mix[1] + lift * 0.8 + veg * 20,
      mix[2] + lift * 0.5 - veg * 40,
    ]
  })
  const roughness = grayCanvas(512, 512, (x, y) => 0.78 + fbm(x * 0.05, y * 0.05, 84) * 0.18)
  const bump = grayCanvas(512, 512, (x, y) => {
    const layer = Math.sin(y * 0.09) * 0.5 + 0.5
    return 0.28 + layer * 0.28 + fbm(x * 0.08, y * 0.08, 85, 5) * 0.32
  })
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 3.6) })
}

export function dryEarthMaps(): PbrMaps {
  const key = 'earth'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(512, 512, (x, y) => {
    const n = fbm(x * 0.03, y * 0.03, 91, 5)
    const pebble = hash(Math.floor(x / 3), Math.floor(y / 3), 4)
    return [148 + n * 28 + pebble * 10, 124 + n * 20, 88 + n * 14]
  })
  const roughness = grayCanvas(256, 256, (x, y) => 0.86 + fbm(x * 0.06, y * 0.06, 92) * 0.1)
  const bump = grayCanvas(256, 256, (x, y) => 0.4 + fbm(x * 0.12, y * 0.12, 93) * 0.3)
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 2.4) })
}

export function asphaltDetailMaps(markings = false): PbrMaps {
  const key = `asphalt:${markings ? 'park' : 'road'}`
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(512, 512, (x, y) => {
    const n = fbm(x * 0.07, y * 0.07, 101, 5)
    const grit = hash(x, y, 7)
    const wear = Math.abs(Math.sin(x * 0.02)) * 8
    const v = 48 + n * 22 + grit * 12 - wear
    return [v, v + 1, v + 3]
  })
  if (markings) {
    const ctx = albedo.getContext('2d')!
    ctx.fillStyle = 'rgba(232, 228, 210, 0.78)'
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(28, 24 + i * 60, 8, 42)
      ctx.fillRect(476, 24 + i * 60, 8, 42)
    }
  }
  const roughness = grayCanvas(256, 256, (x, y) => 0.76 + fbm(x * 0.1, y * 0.1, 102) * 0.16)
  const bump = grayCanvas(256, 256, (x, y) => 0.38 + hash(x, y, 8) * 0.28)
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 1.8) })
}

export function gravelMaps(): PbrMaps {
  const key = 'gravel'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(512, 512, (x, y) => {
    const n = fbm(x * 0.08, y * 0.08, 111, 4)
    const stone = hash(Math.floor(x / 4), Math.floor(y / 4), 12)
    const v = 118 + n * 24 + stone * 22
    return [v + 8, v + 2, v - 8]
  })
  const roughness = grayCanvas(256, 256, (x, y) => 0.82 + fbm(x * 0.08, y * 0.08, 112) * 0.12)
  const bump = grayCanvas(256, 256, (x, y) => 0.3 + hash(Math.floor(x / 2), Math.floor(y / 2), 13) * 0.5)
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 3.0) })
}

export function urbanGroundMaps(): PbrMaps {
  const key = 'urban'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(1024, 1024, (x, y) => {
    const n = fbm(x * 0.018, y * 0.018, 121, 5)
    const n2 = fbm(x * 0.05, y * 0.05, 124, 3)
    const streetX = Math.abs(((x + 40) % 220) - 110) < 10
    const streetY = Math.abs(((y + 18) % 180) - 90) < 9
    const park = n > 0.62 && n2 > 0.48 && !streetX && !streetY
    if (streetX || streetY) {
      const v = 58 + n2 * 14
      return [v, v + 1, v + 2]
    }
    if (park) return [78 + n * 16, 108 + n2 * 18, 62 + n * 10]
    return [138 + n * 22, 126 + n * 16, 104 + n2 * 12]
  })
  const roughness = grayCanvas(256, 256, (x, y) => 0.82 + fbm(x * 0.06, y * 0.06, 122) * 0.12)
  const bump = grayCanvas(256, 256, (x, y) => 0.44 + fbm(x * 0.12, y * 0.12, 123) * 0.2)
  return mapsFrom(key, albedo, roughness, bump)
}

export function buildingFacadeMaps(tint: [number, number, number]): PbrMaps {
  const key = `bldg:${tint.join(',')}`
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const { canvas, ctx } = makeCanvas(256, 384)
  const img = ctx.createImageData(256, 384)
  for (let y = 0; y < 384; y++) {
    for (let x = 0; x < 256; x++) {
      const n = fbm(x * 0.05, y * 0.05, 131, 3)
      const i = (y * 256 + x) * 4
      img.data[i] = tint[0] + (n - 0.5) * 18
      img.data[i + 1] = tint[1] + (n - 0.5) * 16
      img.data[i + 2] = tint[2] + (n - 0.5) * 14
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  ctx.fillStyle = '#6b5a4a'
  ctx.fillRect(0, 0, 256, 18)
  const cols = 4
  const rows = 6
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = 18 + c * 58
      const y = 32 + r * 56
      const lit = hash(c, r, tint[0]) > 0.42
      ctx.fillStyle = lit ? 'rgba(186, 214, 230, 0.9)' : 'rgba(36, 48, 60, 0.88)'
      ctx.fillRect(x, y, 28, 34)
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'
      ctx.strokeRect(x, y, 28, 34)
    }
  }
  ctx.fillStyle = '#8a8176'
  ctx.fillRect(188, 8, 28, 16)
  const albedo = canvas
  const roughness = grayCanvas(128, 192, (x, y) => 0.56 + fbm(x * 0.08, y * 0.08, 132) * 0.2)
  const bump = grayCanvas(128, 192, (x, y) => 0.5 + fbm(x * 0.1, y * 0.1, 133) * 0.12)
  return mapsFrom(key, albedo, roughness, bump)
}

export function foliageMaps(): PbrMaps {
  const key = 'foliage'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(256, 256, (x, y) => {
    const n = fbm(x * 0.08, y * 0.08, 141, 4)
    const clump = fbm(x * 0.03, y * 0.03, 142, 3)
    return [22 + n * 12 + clump * 6, 48 + n * 22 + clump * 10, 24 + n * 10]
  })
  const roughness = grayCanvas(128, 128, (x, y) => 0.78 + fbm(x * 0.1, y * 0.1, 143) * 0.12)
  const bump = grayCanvas(128, 128, (x, y) => 0.4 + fbm(x * 0.16, y * 0.16, 144) * 0.3)
  return mapsFrom(key, albedo, roughness, bump)
}

export function safetyNetMaps(): PbrMaps {
  const key = 'net'
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const { canvas, ctx } = makeCanvas(256, 256)
  ctx.clearRect(0, 0, 256, 256)
  ctx.strokeStyle = 'rgba(18, 22, 26, 0.95)'
  ctx.lineWidth = 1.5
  for (let i = 0; i <= 256; i += 8) {
    ctx.beginPath()
    ctx.moveTo(i, 0)
    ctx.lineTo(i, 256)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i)
    ctx.lineTo(256, i)
    ctx.stroke()
  }
  const alpha = grayCanvas(256, 256, (x, y) => {
    const gx = x % 8
    const gy = y % 8
    return gx < 1.4 || gy < 1.4 ? 1 : 0
  })
  const roughness = grayCanvas(64, 64, () => 0.7)
  const bump = grayCanvas(64, 64, () => 0.5)
  return mapsFrom(key, canvas, roughness, bump, { alpha })
}

export function canopyMaps(tint: [number, number, number]): PbrMaps {
  const key = `canopy:${tint.join(',')}`
  const hit = cache.get(key) as PbrMaps | undefined
  if (hit) return hit
  const albedo = paintRgb(256, 128, (x) => {
    const rib = Math.sin((x / 256) * Math.PI * 18) * 0.5 + 0.5
    return [tint[0] + rib * 18, tint[1] + rib * 16, tint[2] + rib * 12, 210]
  })
  const roughness = grayCanvas(128, 64, (x) => 0.12 + (Math.sin(x * 0.4) * 0.5 + 0.5) * 0.1)
  const bump = grayCanvas(128, 64, (x) => 0.35 + (Math.sin(x * 0.55) * 0.5 + 0.5) * 0.4)
  return mapsFrom(key, albedo, roughness, bump, { normal: heightToNormal(bump, 2.8) })
}

export function contactShadowTexture(): THREE.CanvasTexture {
  const key = 'contact'
  const hit = cache.get(key) as THREE.CanvasTexture | undefined
  if (hit) return hit
  const { canvas, ctx } = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62)
  g.addColorStop(0, 'rgba(0,0,0,0.55)')
  g.addColorStop(0.55, 'rgba(0,0,0,0.22)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = toTexture(canvas, true)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  cache.set(key, tex)
  return tex
}

export function floodHaloTexture(): THREE.CanvasTexture {
  const key = 'halo'
  const hit = cache.get(key) as THREE.CanvasTexture | undefined
  if (hit) return hit
  const { canvas, ctx } = makeCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62)
  g.addColorStop(0, 'rgba(255,248,220,0.95)')
  g.addColorStop(0.18, 'rgba(255,236,180,0.45)')
  g.addColorStop(0.55, 'rgba(255,220,140,0.12)')
  g.addColorStop(1, 'rgba(255,210,120,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = toTexture(canvas, true)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  cache.set(key, tex)
  return tex
}

function uvRange(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number {
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getX(i)
    const v = attr.getY(i)
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
  }
  return Math.max(maxU - minU, maxV - minV)
}

export function ensureWorldBoxUVs(mesh: THREE.Mesh, metersPerTile = 4): void {
  const geometry = mesh.geometry
  const existing = geometry.getAttribute('uv')
  if (existing && uvRange(existing) > 0.05) return
  if (geometry.index && !geometry.getAttribute('normal')) geometry.computeVertexNormals()
  const pos = geometry.getAttribute('position')
  const nrm = geometry.getAttribute('normal')
  if (!pos) return
  mesh.updateWorldMatrix(true, false)
  const uv = new Float32Array(pos.count * 2)
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld)
  const scale = 1 / metersPerTile
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    if (nrm) n.fromBufferAttribute(nrm, i).applyMatrix3(normalMatrix).normalize()
    else n.set(0, 1, 0)
    const ax = Math.abs(n.x)
    const ay = Math.abs(n.y)
    const az = Math.abs(n.z)
    if (ay >= ax && ay >= az) {
      uv[i * 2] = v.x * scale
      uv[i * 2 + 1] = v.z * scale
    } else if (ax >= az) {
      uv[i * 2] = v.z * scale
      uv[i * 2 + 1] = v.y * scale
    } else {
      uv[i * 2] = v.x * scale
      uv[i * 2 + 1] = v.y * scale
    }
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function applyMaps(
  material: THREE.MeshStandardMaterial,
  maps: PbrMaps,
  extras: THREE.MeshStandardMaterialParameters = {},
): void {
  material.map = maps.map
  material.roughnessMap = maps.roughnessMap
  material.bumpMap = maps.bumpMap
  material.bumpScale = extras.bumpScale ?? 0.08
  if (maps.normalMap) {
    material.normalMap = maps.normalMap
    material.normalScale = new THREE.Vector2(0.7, 0.7)
  }
  if (maps.alphaMap) {
    material.alphaMap = maps.alphaMap
    material.transparent = true
    material.alphaTest = 0.35
    material.depthWrite = false
  }
  Object.assign(material, extras)
  material.envMapIntensity = extras.envMapIntensity ?? 1
  material.needsUpdate = true
}

const CONCRETE_MESHES = new Set([
  'Occidente_Bowl',
  'Oriente_Bowl',
  'PopularNorte_Bowl',
  'PopularNorte_Curve_NE',
  'PopularNorte_Curve_NW',
  'CabeceraSur_Talud',
  'Occidente_Exterior_Wall',
  'PopularNorte_BackWall',
  'Corner_BackWalls',
  'Occidente_Stairs',
  'Oriente_YellowStairs',
  'PopularNorte_YellowStairs',
  'Occidente_Vomitorios',
  'Oriente_Vomitorios',
  'Oriente_BackWall_Sponsors',
  'CabeceraSur_CornerWalls',
  'CabeceraSur_SignFrame',
  'Occidente_Parapet_Rails',
  'Occidente_Facade_Detail_V3',
  'Occidente_Roof_Fascia_V3',
  'Occidente_Window_Mullions_V3',
  'Stand_Aisle_Rails_V3',
])

const SEAT_MESHES = new Set([
  'Occidente_Seats_Celeste',
  'Occidente_Seats_White',
  'Oriente_Seats',
  'PopularNorte_Seats',
])

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function upgradeOne(mesh: THREE.Mesh, material: THREE.Material): THREE.Material {
  if (!(material instanceof THREE.MeshStandardMaterial)) return material
  const meshName = mesh.name
  const matName = material.name

  if (matName === 'Safety_Net' || meshName === 'CabeceraSur_NetPylons' && matName === 'Safety_Net') {
    const maps = safetyNetMaps()
    material.map = maps.map
    material.alphaMap = maps.alphaMap ?? null
    material.transparent = true
    material.opacity = 1
    material.alphaTest = 0.32
    material.depthWrite = false
    material.roughness = 0.72
    material.color.set('#1a1f24')
    material.side = THREE.DoubleSide
    material.needsUpdate = true
    return material
  }

  if (matName === 'Glass_Palco') {
    const glass = new THREE.MeshPhysicalMaterial({
      name: matName,
      color: 0x1b3344,
      metalness: 0.08,
      roughness: 0.06,
      transmission: 0.18,
      thickness: 0.35,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    return glass
  }

  if (matName === 'Dugout_Celeste_Canopy' || matName === 'Dugout_Orange_Canopy') {
    const celeste = matName === 'Dugout_Celeste_Canopy'
    const maps = canopyMaps(celeste ? [90, 180, 214] : [214, 140, 78])
    const canopy = new THREE.MeshPhysicalMaterial({
      name: matName,
      map: maps.map,
      roughnessMap: maps.roughnessMap,
      normalMap: maps.normalMap,
      color: celeste ? 0xbfe9fb : 0xffd7b0,
      metalness: 0.04,
      roughness: 0.16,
      transmission: 0.42,
      thickness: 0.2,
      transparent: true,
      opacity: 0.78,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    return canopy
  }

  if (meshName === 'Occidente_Roof_Main' || meshName === 'Occidente_Roof_SouthWing') {
    if (matName === 'Roof_Underside') {
      applyMaps(material, steelMaps(), { roughness: 0.62, metalness: 0.28, envMapIntensity: 0.7, bumpScale: 0.04 })
    } else {
      applyMaps(material, corrugatedRoofMaps(), {
        roughness: 0.38,
        metalness: 0.52,
        envMapIntensity: 1.35,
        bumpScale: 0.16,
        color: new THREE.Color('#6a7076'),
      })
    }
    return material
  }

  if (meshName === 'Occidente_Roof_Trusses' || matName === 'Steel_Dark' || matName === 'Steel_Galvanized') {
    applyMaps(material, steelMaps(), {
      roughness: matName === 'Steel_Galvanized' ? 0.38 : 0.35,
      metalness: 0.72,
      envMapIntensity: 1.25,
      bumpScale: 0.04,
    })
    return material
  }

  if (SEAT_MESHES.has(meshName) || matName === 'Seat_Celeste' || matName === 'Seat_White') {
    applyMaps(material, seatMaps(), {
      roughness: 0.42,
      metalness: 0.08,
      envMapIntensity: 0.85,
      bumpScale: 0.12,
    })
    return material
  }

  if (meshName === 'Sur_Retaining_Wall' || matName.startsWith('Retaining_Wall')) {
    applyMaps(material, concreteDetailMaps('retaining'), {
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0.55,
      bumpScale: 0.14,
      color: new THREE.Color(matName === 'Retaining_Wall_Rib' ? '#5a5348' : '#6d655a'),
    })
    return material
  }

  if (meshName === 'Sur_Barranco_Cliff' || matName === 'Barranco_Earth') {
    applyMaps(material, cliffMaps(), {
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.45,
      bumpScale: 0.22,
      vertexColors: true,
      color: new THREE.Color('#ffffff'),
    })
    return material
  }

  if (
    meshName.startsWith('Occidente_Facade_Text_') ||
    meshName === 'Occidente_Facade_SignBoards_V3' ||
    matName === 'Facade_Sign_Celeste'
  ) {
    material.roughness = 0.42
    material.metalness = 0.04
    material.envMapIntensity = 0.55
    material.polygonOffset = true
    material.polygonOffsetFactor = -1
    material.polygonOffsetUnits = -1
    material.needsUpdate = true
    return material
  }

  if (matName === 'Floodlight_LED_Lamp') {
    material.emissive = new THREE.Color('#fff4cc')
    material.emissiveIntensity = 0
    material.roughness = 0.2
    material.metalness = 0.05
    material.envMapIntensity = 0.4
    material.needsUpdate = true
    return material
  }

  if (meshName === 'Sur_Cliff_Top_Ground' || matName === 'Ground_Dry') {
    applyMaps(material, dryEarthMaps(), { roughness: 0.96, bumpScale: 0.12, envMapIntensity: 0.4 })
    return material
  }

  if (matName === 'Rio_Bed_Stone') {
    applyMaps(material, gravelMaps(), { roughness: 0.92, bumpScale: 0.16, envMapIntensity: 0.5 })
    return material
  }

  if (
    matName === 'Asphalt' ||
    matName === 'Parking_Concrete' ||
    meshName === 'Occidente_Parking_Lot' ||
    meshName === 'Evitamiento_Viaduct' ||
    meshName === 'Ground_Surround'
  ) {
    if (matName === 'White_Paint') {
      applyMaps(material, concreteDetailMaps('painted'), { roughness: 0.55, bumpScale: 0.03 })
      return material
    }
    if (matName === 'Concourse_Paving' || meshName === 'Ground_Surround') {
      applyMaps(material, concreteDetailMaps('paving'), { roughness: 0.9, bumpScale: 0.06, envMapIntensity: 0.45 })
      return material
    }
    applyMaps(material, asphaltDetailMaps(meshName === 'Occidente_Parking_Lot'), {
      roughness: 0.88,
      bumpScale: 0.08,
      envMapIntensity: 0.4,
      color: new THREE.Color('#8a8d90'),
    })
    return material
  }

  if (CONCRETE_MESHES.has(meshName) || matName.includes('Concrete') || matName.includes('Wall') || matName.includes('Talud') || matName === 'Yellow_Stairs' || matName === 'Red_Paint' || matName === 'White_Paint' || matName === 'Cabin_White') {
    const painted = matName !== 'Concourse_Paving'
    applyMaps(material, concreteDetailMaps(painted ? 'painted' : 'paving'), {
      roughness: material.roughness,
      metalness: material.metalness,
      bumpScale: meshName.includes('Stairs') ? 0.1 : 0.07,
      envMapIntensity: 0.55,
    })
    return material
  }

  if (matName === 'Lima_Hills') {
    material.roughness = 1
    material.envMapIntensity = 0.25
    material.fog = true
    return material
  }

  material.envMapIntensity = 0.7
  return material
}

export function upgradeStadiumMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (obj.name === 'Occidente_Parking_Cars' || obj.parent?.name === 'Occidente_Parking_Cars') {
      obj.visible = false
      return
    }
    const mats = materialsOf(obj)
    if (!obj.name.startsWith('Occidente_Facade_Text_') && obj.name !== 'Occidente_Facade_SignBoards_V3') {
      ensureWorldBoxUVs(obj, SEAT_MESHES.has(obj.name) ? 0.55 : obj.name.includes('Roof') ? 2.4 : 3.6)
    }
    const next = mats.map((material) => upgradeOne(obj, material))
    obj.material = Array.isArray(obj.material) ? next : next[0]
  })
}

export function applyPbrMaps(
  maps: PbrMaps,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    map: maps.map,
    roughnessMap: maps.roughnessMap,
    bumpMap: maps.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.04,
    envMapIntensity: 0.7,
    ...extras,
  })
  if (maps.normalMap) material.normalMap = maps.normalMap
  return material
}
