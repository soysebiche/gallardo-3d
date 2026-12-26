import * as THREE from 'three'

export interface PbrMaps {
  map: THREE.CanvasTexture
  roughnessMap: THREE.CanvasTexture
  bumpMap: THREE.CanvasTexture
}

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

function toTexture(canvas: HTMLCanvasElement, color = true, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = 8
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.needsUpdate = true
  return tex
}

export function canvasTexture(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  w = 512,
  h = 512,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(w, h)
  draw(ctx, w, h)
  return toTexture(canvas, true, repeatX, repeatY)
}

function grayTexture(
  w: number,
  h: number,
  paint: (x: number, y: number) => number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(w, h)
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.max(0, Math.min(255, Math.round(paint(x, y) * 255)))
      const i = (y * w + x) * 4
      img.data[i] = v
      img.data[i + 1] = v
      img.data[i + 2] = v
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return toTexture(canvas, false, repeatX, repeatY)
}

function paintNoiseRgb(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  colorAt: (x: number, y: number) => [number, number, number],
): void {
  const img = ctx.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = colorAt(x, y)
      const i = (y * w + x) * 4
      img.data[i] = r
      img.data[i + 1] = g
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

const PITCH_L = 107.69
const PITCH_W = 72.77

function pitchUv(u: number, v: number, w: number, h: number): [number, number] {
  return [((u + PITCH_L / 2) / PITCH_L) * w, ((v + PITCH_W / 2) / PITCH_W) * h]
}

function strokePitchLine(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  points: Array<[number, number]>,
  widthM = 0.12,
): void {
  ctx.beginPath()
  points.forEach(([u, v], i) => {
    const [x, y] = pitchUv(u, v, w, h)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.strokeStyle = '#f7fbff'
  ctx.lineWidth = Math.max(2.2, (widthM / PITCH_W) * h)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
}

function strokePitchArc(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  cu: number,
  cv: number,
  radius: number,
  a0: number,
  a1: number,
): void {
  const pts: Array<[number, number]> = []
  const steps = 48
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps
    pts.push([cu + Math.cos(a) * radius, cv + Math.sin(a) * radius])
  }
  strokePitchLine(ctx, w, h, pts)
}

function paintPitchMarkings(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const halfL = PITCH_L / 2
  const halfW = PITCH_W / 2
  strokePitchLine(ctx, w, h, [
    [-halfL, -halfW],
    [halfL, -halfW],
    [halfL, halfW],
    [-halfL, halfW],
    [-halfL, -halfW],
  ])
  strokePitchLine(ctx, w, h, [
    [0, -halfW],
    [0, halfW],
  ])
  strokePitchArc(ctx, w, h, 0, 0, 9.15, 0, Math.PI * 2)
  const boxes: Array<[number, number, number, number]> = [
    [halfL, 16.5, 20.16, 1],
    [-halfL, 16.5, 20.16, -1],
    [halfL, 5.5, 9.16, 1],
    [-halfL, 5.5, 9.16, -1],
  ]
  for (const [goalU, depth, halfWidth, dir] of boxes) {
    const inner = goalU - dir * depth
    strokePitchLine(ctx, w, h, [
      [goalU, -halfWidth],
      [inner, -halfWidth],
      [inner, halfWidth],
      [goalU, halfWidth],
    ])
  }
  for (const dir of [1, -1]) {
    const penU = dir * (halfL - 11)
    strokePitchArc(ctx, w, h, penU, 0, 9.15, dir > 0 ? Math.PI * 0.64 : -Math.PI * 0.36, dir > 0 ? Math.PI * 1.36 : Math.PI * 0.36)
    const [sx, sy] = pitchUv(penU, 0, w, h)
    ctx.fillStyle = '#f7fbff'
    ctx.beginPath()
    ctx.arc(sx, sy, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }
  const [cx, cy] = pitchUv(0, 0, w, h)
  ctx.fillStyle = '#f7fbff'
  ctx.beginPath()
  ctx.arc(cx, cy, 3.4, 0, Math.PI * 2)
  ctx.fill()
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) {
      const a0 = su > 0 ? (sv > 0 ? Math.PI : Math.PI * 1.5) : sv > 0 ? Math.PI * 0.5 : 0
      strokePitchArc(ctx, w, h, su * halfL, sv * halfW, 1, a0, a0 + Math.PI / 2)
    }
  }
}

export function pitchMarkingTexture(): THREE.CanvasTexture {
  const w = 2048
  const h = 1408
  const { canvas, ctx } = makeCanvas(w, h)
  ctx.clearRect(0, 0, w, h)
  paintPitchMarkings(ctx, w, h)
  const map = toTexture(canvas, true)
  map.wrapS = THREE.ClampToEdgeWrapping
  map.wrapT = THREE.ClampToEdgeWrapping
  map.flipY = false
  map.premultiplyAlpha = false
  return map
}

export function grassMaps(): PbrMaps {
  const w = 2048
  const h = 1408
  const { canvas, ctx } = makeCanvas(w, h)
  paintNoiseRgb(ctx, w, h, (x, y) => {
    const u = (x / w) * PITCH_L - PITCH_L / 2
    const v = (y / h) * PITCH_W - PITCH_W / 2
    const stripe = Math.floor(((u + PITCH_L / 2) / PITCH_L) * 14)
    const grain = fbm(x * 0.045, y * 0.045, 3, 5)
    const blade = hash(x, y, 9)
    const wearBox =
      (Math.abs(u) > PITCH_L / 2 - 6.2 && Math.abs(v) < 10.2) ||
      (Math.abs(Math.abs(u) - (PITCH_L / 2 - 11)) < 1.4 && Math.abs(v) < 1.6)
    const wear = wearBox ? 0.16 + grain * 0.08 : 0
    const base = stripe % 2 === 0 ? [46, 132, 58] : [34, 112, 48]
    const lift = (grain - 0.5) * 22 + (blade - 0.5) * 10
    return [
      Math.max(18, Math.min(120, base[0] + lift + wear * 70)),
      Math.max(40, Math.min(170, base[1] + lift - wear * 28)),
      Math.max(16, Math.min(90, base[2] + lift * 0.6 - wear * 10)),
    ]
  })

  const map = toTexture(canvas, true)
  map.wrapS = THREE.ClampToEdgeWrapping
  map.wrapT = THREE.ClampToEdgeWrapping
  map.flipY = false
  const roughnessMap = grayTexture(512, 352, (x, y) => 0.78 + fbm(x * 0.04, y * 0.04, 4) * 0.16)
  const bumpMap = grayTexture(512, 352, (x, y) => 0.42 + fbm(x * 0.12, y * 0.12, 8) * 0.28 + hash(x, y, 2) * 0.08)
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping
  bumpMap.wrapS = THREE.ClampToEdgeWrapping
  bumpMap.wrapT = THREE.ClampToEdgeWrapping
  roughnessMap.flipY = false
  bumpMap.flipY = false
  return { map, roughnessMap, bumpMap }
}

export function apronMaps(): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.03, y * 0.03, 11)
      return [48 + n * 18, 118 + n * 22, 52 + n * 12]
    })
  }, 512, 512, 8, 8)
  return {
    map,
    roughnessMap: grayTexture(256, 256, (x, y) => 0.86 + fbm(x * 0.05, y * 0.05, 12) * 0.1, 8, 8),
    bumpMap: grayTexture(256, 256, (x, y) => 0.4 + fbm(x * 0.1, y * 0.1, 13) * 0.25, 8, 8),
  }
}

export function concreteMaps(tint: [number, number, number], painted = false): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.035, y * 0.035, painted ? 21 : 17, 5)
      const stain = fbm(x * 0.012, y * 0.02, 29, 3)
      const crack = hash(Math.floor(x / 3), Math.floor(y / 18), 5) > 0.985 ? -18 : 0
      const weather = painted ? stain * 16 : stain * 22
      return [
        Math.max(20, Math.min(245, tint[0] + (n - 0.5) * 28 - weather + crack)),
        Math.max(20, Math.min(245, tint[1] + (n - 0.5) * 26 - weather * 0.8 + crack)),
        Math.max(20, Math.min(245, tint[2] + (n - 0.5) * 24 - weather * 0.5 + crack)),
      ]
    })
    if (painted) {
      ctx.globalAlpha = 0.08
      ctx.fillStyle = '#ffffff'
      for (let i = 0; i < 18; i++) ctx.fillRect(0, (i * h) / 18, w, 1)
      ctx.globalAlpha = 1
    }
  }, 512, 512, 3, 3)
  return {
    map,
    roughnessMap: grayTexture(256, 256, (x, y) => 0.62 + fbm(x * 0.06, y * 0.06, 31) * 0.28, 3, 3),
    bumpMap: grayTexture(256, 256, (x, y) => 0.45 + fbm(x * 0.14, y * 0.14, 33) * 0.3, 3, 3),
  }
}

export function taludMaps(): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const stripe = Math.floor((x / w) * 18)
      const n = fbm(x * 0.04, y * 0.04, 41)
      const base = stripe % 2 === 0 ? [94, 182, 212] : [143, 212, 234]
      return [
        base[0] + (n - 0.5) * 18,
        base[1] + (n - 0.5) * 16,
        base[2] + (n - 0.5) * 12,
      ]
    })
  }, 1024, 512)
  map.wrapS = THREE.ClampToEdgeWrapping
  map.wrapT = THREE.ClampToEdgeWrapping
  return {
    map,
    roughnessMap: grayTexture(256, 128, (x, y) => 0.7 + fbm(x * 0.05, y * 0.05, 42) * 0.2),
    bumpMap: grayTexture(256, 128, (x, y) => 0.48 + fbm(x * 0.1, y * 0.08, 43) * 0.22),
  }
}

export function roofMaps(): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const rib = Math.sin((y / h) * Math.PI * 48) * 0.5 + 0.5
      const n = fbm(x * 0.03, y * 0.08, 51)
      const shade = 232 + rib * 16 + (n - 0.5) * 10
      return [shade, shade + 2, shade + 4]
    })
  }, 1024, 512, 2, 3)
  return {
    map,
    roughnessMap: grayTexture(256, 128, (_x, y) => 0.32 + (Math.sin(y * 0.4) * 0.5 + 0.5) * 0.12, 2, 3),
    bumpMap: grayTexture(256, 128, (_x, y) => 0.35 + (Math.sin(y * 0.55) * 0.5 + 0.5) * 0.45, 2, 3),
  }
}

export function asphaltMaps(): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.08, y * 0.08, 61, 5)
      const grit = hash(x, y, 7)
      const v = 52 + n * 22 + grit * 10
      return [v, v + 2, v + 4]
    })
    ctx.fillStyle = 'rgba(236, 232, 214, 0.82)'
    ctx.fillRect(w * 0.48, 0, w * 0.04, h)
    ctx.fillStyle = 'rgba(236, 232, 214, 0.55)'
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(w * 0.18, i * (h / 10) + 8, w * 0.035, h / 22)
      ctx.fillRect(w * 0.785, i * (h / 10) + 8, w * 0.035, h / 22)
    }
  }, 256, 512, 1, 18)
  return {
    map,
    roughnessMap: grayTexture(128, 256, (x, y) => 0.78 + fbm(x * 0.1, y * 0.1, 62) * 0.16, 1, 18),
    bumpMap: grayTexture(128, 256, (x, y) => 0.4 + hash(x, y, 8) * 0.25, 1, 18),
  }
}

export function stoneMaps(): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.05, y * 0.05, 71, 5)
      const blockX = Math.floor(x / 28)
      const blockY = Math.floor(y / 16)
      const edge = x % 28 < 1.4 || y % 16 < 1.2 ? -22 : 0
      const tone = 118 + n * 28 + ((blockX + blockY) % 2) * 8 + edge
      return [tone, tone + 6, tone + 4]
    })
  }, 512, 256, 8, 2)
  return {
    map,
    roughnessMap: grayTexture(256, 128, (x, y) => 0.74 + fbm(x * 0.07, y * 0.07, 72) * 0.18, 8, 2),
    bumpMap: grayTexture(256, 128, (x, y) => {
      const edge = x % 28 < 2 || y % 16 < 2 ? 0.2 : 0.55
      return edge + fbm(x * 0.12, y * 0.12, 73) * 0.15
    }, 8, 2),
  }
}

export function buildingMaps(tint: [number, number, number]): PbrMaps {
  const map = canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.04, y * 0.04, 81)
      return [tint[0] + (n - 0.5) * 18, tint[1] + (n - 0.5) * 16, tint[2] + (n - 0.5) * 14]
    })
    const cols = 4
    const rows = 6
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 18 + c * ((w - 28) / cols)
        const y = 16 + r * ((h - 24) / rows)
        ctx.fillStyle = hash(c, r, 4) > 0.45 ? 'rgba(186, 214, 230, 0.85)' : 'rgba(42, 58, 72, 0.8)'
        ctx.fillRect(x, y, 22, 28)
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'
        ctx.strokeRect(x, y, 22, 28)
      }
    }
  }, 256, 384)
  map.wrapS = THREE.ClampToEdgeWrapping
  map.wrapT = THREE.ClampToEdgeWrapping
  return {
    map,
    roughnessMap: grayTexture(128, 192, (x, y) => 0.58 + fbm(x * 0.08, y * 0.08, 82) * 0.2),
    bumpMap: grayTexture(128, 192, (x, y) => 0.5 + fbm(x * 0.1, y * 0.1, 83) * 0.12),
  }
}

export function netTexture(): THREE.CanvasTexture {
  const tex = canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(245, 250, 255, 0.92)'
    ctx.lineWidth = 1.4
    const step = 10
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
  }, 256, 256, 8, 4)
  tex.premultiplyAlpha = false
  return tex
}

export function waterBump(): THREE.CanvasTexture {
  return grayTexture(256, 256, (x, y) => 0.45 + fbm(x * 0.06, y * 0.06, 91, 4) * 0.4, 6, 6)
}

export function foliageTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    paintNoiseRgb(ctx, w, h, (x, y) => {
      const n = fbm(x * 0.08, y * 0.08, 101)
      return [34 + n * 20, 92 + n * 40, 38 + n * 16]
    })
  }, 256, 256, 2, 2)
}

export function sponsorTexture(label: string, bg: string, fg: string): THREE.CanvasTexture {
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

const LED_STYLES: Record<string, { bg: string; fg: string; accent: string; sub?: string }> = {
  '1xBet': { bg: '#071428', fg: '#ffffff', accent: '#f5b942', sub: 'APUESTA EN VIVO' },
  Alkofarma: { bg: '#003a78', fg: '#ffffff', accent: '#7dd3fc', sub: 'SALUD Y BIENESTAR' },
  GWM: { bg: '#0b0b0d', fg: '#ffffff', accent: '#e10600', sub: 'GREAT WALL MOTORS' },
  Puma: { bg: '#111111', fg: '#ffffff', accent: '#f4fbff', sub: 'FOREVER FASTER' },
  'Caja Piura': { bg: '#0057a8', fg: '#ffe14a', accent: '#ffffff', sub: 'CAJA MUNICIPAL' },
  'Sporting Cristal': { bg: '#00a8e8', fg: '#ffffff', accent: '#f4fbff', sub: 'FUERZA CRISTAL' },
}

const ledCache = new Map<string, THREE.CanvasTexture>()

export function ledSponsorTexture(label: string): THREE.CanvasTexture {
  const cached = ledCache.get(label)
  if (cached) return cached
  const style = LED_STYLES[label] ?? { bg: '#0b0f14', fg: '#f8fafc', accent: '#38bdf8' }
  const tex = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = style.bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = style.accent
    ctx.fillRect(0, 0, 14, h)
    ctx.fillRect(w - 14, 0, 14, h)
    ctx.fillStyle = 'rgba(255,255,255,0.08)'
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1)
    if (label === 'Sporting Cristal') {
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.moveTo(54, 18)
      ctx.lineTo(86, 30)
      ctx.lineTo(86, 62)
      ctx.quadraticCurveTo(86, 92, 54, 108)
      ctx.quadraticCurveTo(22, 92, 22, 62)
      ctx.lineTo(22, 30)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#0077A8'
      ctx.font = 'bold 28px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('SC', 54, 70)
      ctx.fillStyle = style.fg
      ctx.font = 'bold 42px Arial, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText('SPORTING CRISTAL', 108, 62)
      ctx.font = 'bold 18px Arial, sans-serif'
      ctx.fillStyle = style.accent
      ctx.fillText(style.sub ?? '', 110, 92)
    } else {
      ctx.fillStyle = style.fg
      ctx.font = 'bold 58px Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, w / 2, h / 2 - 8)
      ctx.fillStyle = style.accent
      ctx.font = 'bold 16px Arial, sans-serif'
      ctx.fillText(style.sub ?? '', w / 2, h - 22)
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)'
    ctx.lineWidth = 4
    ctx.strokeRect(3, 3, w - 6, h - 6)
  }, 768, 128)
  ledCache.set(label, tex)
  return tex
}

export function staticSponsorTexture(label: string): THREE.CanvasTexture {
  const style = LED_STYLES[label] ?? { bg: '#0b4f78', fg: '#f8fafc', accent: '#7dd3fc' }
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = style.bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = style.accent
    ctx.fillRect(0, h - 10, w, 10)
    ctx.fillStyle = style.fg
    ctx.font = 'bold 52px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w / 2, h / 2 - 2)
  }, 640, 128)
}

export function gateSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#07344c'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#00a8e8'
    ctx.fillRect(0, 0, w, 16)
    ctx.fillRect(0, h - 16, w, 16)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(58, 28)
    ctx.lineTo(96, 42)
    ctx.lineTo(96, 78)
    ctx.quadraticCurveTo(96, 108, 58, 124)
    ctx.quadraticCurveTo(20, 108, 20, 78)
    ctx.lineTo(20, 42)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#0077A8'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SC', 58, 86)
    ctx.fillStyle = '#f4fbff'
    ctx.font = 'bold 36px Arial, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(title, 118, 70)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 20px Arial, sans-serif'
    ctx.fillText(subtitle, 118, 104)
  }, 640, 160)
}

export function safetyNetTexture(): THREE.CanvasTexture {
  const tex = canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(18, 24, 32, 0.92)'
    ctx.lineWidth = 1.6
    const step = 8
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.18)'
    ctx.lineWidth = 0.7
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath()
      ctx.moveTo(x + 0.6, 0)
      ctx.lineTo(x + 0.6, h)
      ctx.stroke()
    }
  }, 256, 256, 10, 6)
  tex.premultiplyAlpha = false
  return tex
}

export function technicalAreaTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(247, 251, 255, 0.92)'
    ctx.lineWidth = 8
    ctx.strokeRect(10, 10, w - 20, h - 20)
    ctx.setLineDash([18, 12])
    ctx.lineWidth = 4
    ctx.strokeRect(28, 28, w - 56, h - 56)
  }, 512, 256)
}

export function canopyTexture(tint: string): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, tint)
    g.addColorStop(1, '#f4fbff')
    ctx.fillStyle = g
    ctx.globalAlpha = 0.72
    ctx.fillRect(0, 0, w, h)
    ctx.globalAlpha = 1
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 2
    for (let x = 0; x < w; x += 28) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
  }, 256, 128)
}

export function facadeTexture(): THREE.CanvasTexture {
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

export function estadioSignTexture(): THREE.CanvasTexture {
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

export function cristalBannerTexture(): THREE.CanvasTexture {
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

export function xtremoTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#111111'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 54px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('XTREMO CELESTE', w / 2 - 18, h / 2)
    ctx.beginPath()
    ctx.moveTo(w - 70, h / 2)
    ctx.lineTo(w - 28, h / 2 - 22)
    ctx.lineTo(w - 28, h / 2 + 22)
    ctx.closePath()
    ctx.fill()
  }, 640, 140)
}

export function scoreboardTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#071018')
    g.addColorStop(1, '#0b2740')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SPORTING CRISTAL', w / 2, 42)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 46px Arial, sans-serif'
    ctx.fillText('SC  ·  ALBERTO GALLARDO', w / 2, h / 2 + 8)
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 26px Arial, sans-serif'
    ctx.fillText('ESTADIO ALBERTO GALLARDO', w / 2, h - 36)
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, w - 20, h - 20)
  }, 1024, 512)
}

export function goalScoreboardTexture(home: number, away: number, opponentBoard: string): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#041018')
    g.addColorStop(1, '#0b2740')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SPORTING CRISTAL', w / 2, 48)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 64px Arial, sans-serif'
    ctx.fillText(`SC ${home} - ${away} ${opponentBoard}`, w / 2, h / 2 + 10)
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.fillText('GOLES 3D · ESTADIO ALBERTO GALLARDO', w / 2, h - 42)
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, w - 20, h - 20)
  }, 1024, 512)
}

export function receptionScoreboardTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#041018')
    g.addColorStop(1, '#08324a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#7dd3fc'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SPORTING CRISTAL', w / 2, 48)
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 52px Arial, sans-serif'
    ctx.fillText('¡FUERZA CRISTAL!', w / 2, h / 2 + 4)
    ctx.fillStyle = '#38bdf8'
    ctx.font = 'bold 30px Arial, sans-serif'
    ctx.fillText('RECIBIMIENTO', w / 2, h - 42)
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, w - 20, h - 20)
  }, 1024, 512)
}

export function crestTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#00A8E8'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(w / 2, 18)
    ctx.lineTo(w - 28, 48)
    ctx.lineTo(w - 28, h * 0.55)
    ctx.quadraticCurveTo(w - 28, h - 28, w / 2, h - 16)
    ctx.quadraticCurveTo(28, h - 28, 28, h * 0.55)
    ctx.lineTo(28, 48)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#0077A8'
    ctx.font = 'bold 92px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('SC', w / 2, h / 2 + 10)
  }, 256, 256)
}

export function tacticalBoardTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#0f3d2e'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#d1fae5'
    ctx.lineWidth = 4
    ctx.strokeRect(24, 24, w - 48, h - 48)
    ctx.beginPath()
    ctx.moveTo(w / 2, 24)
    ctx.lineTo(w / 2, h - 24)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, 36, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#7dd3fc'
    const dots = [
      [0.28, 0.5],
      [0.4, 0.32],
      [0.4, 0.68],
      [0.55, 0.4],
      [0.55, 0.6],
      [0.7, 0.5],
    ]
    dots.forEach(([x, y]) => {
      ctx.beginPath()
      ctx.arc(x * w, y * h, 8, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = '#f8fafc'
    ctx.font = 'bold 22px Arial, sans-serif'
    ctx.fillText('PLAN DE PARTIDO', 36, 48)
  }, 512, 320)
}

export function tunnelStripeTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#00A8E8' : '#f4fbff'
      ctx.fillRect((i * w) / 12, 0, w / 12 + 1, h)
    }
  }, 512, 256, 4, 1)
}

export function applyPbr(
  maps: PbrMaps,
  extras: THREE.MeshStandardMaterialParameters = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: maps.map,
    roughnessMap: maps.roughnessMap,
    bumpMap: maps.bumpMap,
    bumpScale: 0.08,
    roughness: 0.86,
    metalness: 0.04,
    ...extras,
  })
}
