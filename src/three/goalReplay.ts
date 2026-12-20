import * as THREE from 'three'
import { MATCH_GOALS, scoreBefore, type MatchGoal } from '../data/matchGoals'
import { HALF_L, pitchToWorld, yawFromPitch } from './frame'

export interface GoalReplayHud {
  index: number
  playing: boolean
  speed: 0.5 | 1
  progress: number
  scored: boolean
  flash: boolean
  homeScore: number
  awayScore: number
}

interface Keyframe {
  t: number
  u: number
  v: number
  y: number
}

interface ActorPath {
  id: string
  keys: Keyframe[]
  dive?: { t0: number; t1: number; v: number }
}

interface Sequence {
  duration: number
  ball: Keyframe[]
  actors: ActorPath[]
  shotAt: number
  netAt: number
}

interface PlayerRig {
  id: string
  root: THREE.Group
  body: THREE.Group
  leftLeg: THREE.Mesh
  rightLeg: THREE.Mesh
  leftArm: THREE.Mesh
  rightArm: THREE.Mesh
  label: THREE.Sprite | null
  kit: KitKind
}

type KitKind = 'cristal' | 'cienciano' | 'gk-cristal' | 'gk-cienciano'

const BALL_R = 0.13
const GROUND_Y = 0.09 + BALL_R
const NET_DEPTH = 1.55
const SOUTH_U = -HALF_L
const NORTH_U = HALF_L

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function smooth(t: number): number {
  const k = THREE.MathUtils.clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}

function sampleKeys(keys: Keyframe[], t: number): Keyframe {
  if (t <= keys[0].t) return keys[0]
  const last = keys[keys.length - 1]
  if (t >= last.t) return last
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]
    const b = keys[i + 1]
    if (t >= a.t && t <= b.t) {
      const k = smooth((t - a.t) / Math.max(1e-5, b.t - a.t))
      return { t, u: lerp(a.u, b.u, k), v: lerp(a.v, b.v, k), y: lerp(a.y, b.y, k) }
    }
  }
  return last
}

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas no disponible')
  draw(ctx, w, h)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function ballTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#f8fafc'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#111827'
    const spots = [
      [0.5, 0.5, 0.16],
      [0.18, 0.28, 0.1],
      [0.82, 0.3, 0.1],
      [0.22, 0.74, 0.1],
      [0.78, 0.72, 0.1],
    ]
    for (const [x, y, r] of spots) {
      ctx.beginPath()
      ctx.arc(x * w, y * h, r * w, 0, Math.PI * 2)
      ctx.fill()
    }
  }, 128, 128)
}

function labelTexture(text: string, accent: string): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(4, 18, 28, 0.82)'
    ctx.strokeStyle = accent
    ctx.lineWidth = 6
    roundRect(ctx, 8, 10, w - 16, h - 20, 18)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#f4fbff'
    ctx.font = 'bold 42px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2 + 2)
  }, 320, 96)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function kitColors(kit: KitKind): { shirt: number; shorts: number; socks: number; accent: string } {
  if (kit === 'cristal') return { shirt: 0x00a8e8, shorts: 0xf4fbff, socks: 0x00a8e8, accent: '#7dd3fc' }
  if (kit === 'cienciano') return { shirt: 0xd0122d, shorts: 0xf8fafc, socks: 0xd0122d, accent: '#fecaca' }
  if (kit === 'gk-cristal') return { shirt: 0x14532d, shorts: 0x052e16, socks: 0x86efac, accent: '#bbf7d0' }
  return { shirt: 0xf59e0b, shorts: 0x1f2937, socks: 0xfbbf24, accent: '#fde68a' }
}

function makeLimb(material: THREE.Material, radius: number, length: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material)
  mesh.castShadow = true
  return mesh
}

function createPlayer(id: string, kit: KitKind, label?: string): PlayerRig {
  const colors = kitColors(kit)
  const shirt = new THREE.MeshStandardMaterial({ color: colors.shirt, roughness: 0.48, metalness: 0.04 })
  const shorts = new THREE.MeshStandardMaterial({ color: colors.shorts, roughness: 0.55 })
  const socks = new THREE.MeshStandardMaterial({ color: colors.socks, roughness: 0.5 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9956c, roughness: 0.62 })
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 4, 10), shirt)
  torso.position.y = 1.18
  torso.castShadow = true
  body.add(torso)

  const hip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.2), shorts)
  hip.position.y = 0.86
  hip.castShadow = true
  body.add(hip)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skin)
  head.position.y = 1.62
  head.castShadow = true
  body.add(head)

  const leftLeg = makeLimb(socks, 0.055, 0.42)
  leftLeg.position.set(-0.09, 0.42, 0)
  const rightLeg = makeLimb(socks, 0.055, 0.42)
  rightLeg.position.set(0.09, 0.42, 0)
  const leftArm = makeLimb(shirt, 0.045, 0.34)
  leftArm.position.set(-0.26, 1.16, 0)
  const rightArm = makeLimb(shirt, 0.045, 0.34)
  rightArm.position.set(0.26, 1.16, 0)
  body.add(leftLeg, rightLeg, leftArm, rightArm)

  let sprite: THREE.Sprite | null = null
  if (label) {
    const map = labelTexture(label, colors.accent)
    sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }))
    sprite.scale.set(2.35, 0.7, 1)
    sprite.position.y = 2.18
    sprite.renderOrder = 4
    root.add(sprite)
  }

  return { id, root, body, leftLeg, rightLeg, leftArm, rightArm, label: sprite, kit }
}

function endSign(goal: MatchGoal): 1 | -1 {
  return goal.end === 'north' ? 1 : -1
}

function goalU(goal: MatchGoal): number {
  return goal.end === 'north' ? NORTH_U : SOUTH_U
}

function fromGoal(goal: MatchGoal, meters: number): number {
  return goalU(goal) - endSign(goal) * meters
}

function penaltyU(goal: MatchGoal): number {
  return fromGoal(goal, 11)
}

function sequenceFor(goal: MatchGoal): Sequence {
  const g = goalU(goal)
  const dir = endSign(goal)
  const box = fromGoal(goal, 12.5)
  const six = fromGoal(goal, 5.2)
  const net = g + dir * NET_DEPTH
  const pen = penaltyU(goal)

  if (goal.index === 1) {
    return {
      duration: 6.4,
      shotAt: 0.62,
      netAt: 0.8,
      ball: [
        { t: 0, u: fromGoal(goal, 28), v: -7.4, y: GROUND_Y },
        { t: 0.22, u: fromGoal(goal, 26.2), v: -6.6, y: GROUND_Y },
        { t: 0.4, u: fromGoal(goal, 16.4), v: 1.6, y: 0.55 },
        { t: 0.52, u: box, v: 2.4, y: GROUND_Y },
        { t: 0.62, u: fromGoal(goal, 10.4), v: 1.8, y: GROUND_Y },
        { t: 0.72, u: fromGoal(goal, 3.4), v: 0.6, y: 1.35 },
        { t: 0.8, u: net, v: -1.15, y: 0.92 },
        { t: 1, u: net + dir * 0.08, v: -1.05, y: 0.28 },
      ],
      actors: [
        {
          id: 'tvara',
          keys: [
            { t: 0, u: fromGoal(goal, 28.4), v: -7.6, y: 0 },
            { t: 0.22, u: fromGoal(goal, 26.4), v: -6.8, y: 0 },
            { t: 0.4, u: fromGoal(goal, 25.2), v: -6.2, y: 0 },
            { t: 1, u: fromGoal(goal, 24.4), v: -5.4, y: 0 },
          ],
        },
        {
          id: 'iberico',
          keys: [
            { t: 0, u: fromGoal(goal, 22), v: 6.2, y: 0 },
            { t: 0.28, u: fromGoal(goal, 16.8), v: 3.4, y: 0 },
            { t: 0.5, u: box, v: 2.5, y: 0 },
            { t: 0.62, u: fromGoal(goal, 10.6), v: 1.9, y: 0 },
            { t: 0.78, u: six, v: 0.8, y: 0 },
            { t: 1, u: fromGoal(goal, 6.4), v: 0.2, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
            { t: 0.62, u: fromGoal(goal, 0.55), v: 0.1, y: 0 },
            { t: 0.8, u: fromGoal(goal, 0.35), v: 2.35, y: 0 },
            { t: 1, u: fromGoal(goal, 0.4), v: 2.45, y: 0 },
          ],
          dive: { t0: 0.64, t1: 0.8, v: 2.4 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 14.2), v: -3.4, y: 0 },
            { t: 0.55, u: fromGoal(goal, 11.4), v: -1.2, y: 0 },
            { t: 1, u: fromGoal(goal, 9.6), v: -0.4, y: 0 },
          ],
        },
        {
          id: 'def-b',
          keys: [
            { t: 0, u: fromGoal(goal, 18.5), v: 8.4, y: 0 },
            { t: 1, u: fromGoal(goal, 13.2), v: 5.6, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 2) {
    return {
      duration: 6.1,
      shotAt: 0.58,
      netAt: 0.76,
      ball: [
        { t: 0, u: pen - dir * 0.15, v: 0.05, y: GROUND_Y },
        { t: 0.5, u: pen, v: 0, y: GROUND_Y },
        { t: 0.58, u: pen + dir * 0.2, v: 0, y: GROUND_Y },
        { t: 0.68, u: fromGoal(goal, 4.2), v: -1.55, y: 1.15 },
        { t: 0.76, u: net, v: -2.35, y: 0.78 },
        { t: 1, u: net + dir * 0.05, v: -2.2, y: 0.26 },
      ],
      actors: [
        {
          id: 'barcos',
          keys: [
            { t: 0, u: pen - dir * 4.4, v: 0.35, y: 0 },
            { t: 0.42, u: pen - dir * 1.3, v: 0.12, y: 0 },
            { t: 0.58, u: pen - dir * 0.35, v: 0.05, y: 0 },
            { t: 0.78, u: pen + dir * 1.6, v: -0.4, y: 0 },
            { t: 1, u: fromGoal(goal, 8.2), v: -1.1, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.65), v: 0, y: 0 },
            { t: 0.58, u: fromGoal(goal, 0.5), v: 0, y: 0 },
            { t: 0.76, u: fromGoal(goal, 0.3), v: 2.45, y: 0 },
            { t: 1, u: fromGoal(goal, 0.35), v: 2.55, y: 0 },
          ],
          dive: { t0: 0.6, t1: 0.76, v: 2.5 },
        },
        {
          id: 'tvara',
          keys: [
            { t: 0, u: fromGoal(goal, 18.4), v: -8.2, y: 0 },
            { t: 1, u: fromGoal(goal, 16.8), v: -7.4, y: 0 },
          ],
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 16.6), v: 7.8, y: 0 },
            { t: 1, u: fromGoal(goal, 15.4), v: 7.1, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 3) {
    return {
      duration: 6.5,
      shotAt: 0.64,
      netAt: 0.81,
      ball: [
        { t: 0, u: fromGoal(goal, 18.5), v: 24.5, y: GROUND_Y },
        { t: 0.24, u: fromGoal(goal, 14.2), v: 26.2, y: GROUND_Y },
        { t: 0.46, u: fromGoal(goal, 8.4), v: 12.4, y: 2.15 },
        { t: 0.58, u: six, v: 1.4, y: 1.55 },
        { t: 0.64, u: fromGoal(goal, 6.1), v: 0.6, y: 0.85 },
        { t: 0.74, u: fromGoal(goal, 2.2), v: -0.4, y: 1.22 },
        { t: 0.81, u: net, v: 1.05, y: 0.88 },
        { t: 1, u: net + dir * 0.06, v: 0.95, y: 0.27 },
      ],
      actors: [
        {
          id: 'garces',
          keys: [
            { t: 0, u: fromGoal(goal, 20.4), v: 23.8, y: 0 },
            { t: 0.24, u: fromGoal(goal, 14.6), v: 26.4, y: 0 },
            { t: 0.4, u: fromGoal(goal, 12.8), v: 27.1, y: 0 },
            { t: 1, u: fromGoal(goal, 11.5), v: 25.4, y: 0 },
          ],
        },
        {
          id: 'bandiera',
          keys: [
            { t: 0, u: fromGoal(goal, 16.8), v: -2.4, y: 0 },
            { t: 0.36, u: fromGoal(goal, 10.2), v: 0.4, y: 0 },
            { t: 0.58, u: six, v: 1.2, y: 0 },
            { t: 0.7, u: fromGoal(goal, 5.4), v: 0.5, y: 0 },
            { t: 1, u: fromGoal(goal, 6.8), v: 0.2, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0.2, y: 0 },
            { t: 0.64, u: fromGoal(goal, 0.5), v: 0.4, y: 0 },
            { t: 0.81, u: fromGoal(goal, 0.32), v: -2.3, y: 0 },
            { t: 1, u: fromGoal(goal, 0.38), v: -2.4, y: 0 },
          ],
          dive: { t0: 0.66, t1: 0.81, v: -2.35 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 9.4), v: 3.6, y: 0 },
            { t: 0.6, u: fromGoal(goal, 7.2), v: 2.1, y: 0 },
            { t: 1, u: fromGoal(goal, 6.4), v: 1.6, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 4) {
    return {
      duration: 6.6,
      shotAt: 0.66,
      netAt: 0.82,
      ball: [
        { t: 0, u: fromGoal(goal, 26.5), v: -9.2, y: GROUND_Y },
        { t: 0.22, u: fromGoal(goal, 24.8), v: -8.4, y: GROUND_Y },
        { t: 0.4, u: fromGoal(goal, 17.2), v: 1.4, y: 0.48 },
        { t: 0.52, u: fromGoal(goal, 16.6), v: 2.8, y: GROUND_Y },
        { t: 0.6, u: fromGoal(goal, 15.8), v: 1.1, y: GROUND_Y },
        { t: 0.66, u: fromGoal(goal, 15.2), v: 2.2, y: GROUND_Y },
        { t: 0.75, u: fromGoal(goal, 5.4), v: 0.4, y: 1.55 },
        { t: 0.82, u: net, v: -1.35, y: 1.05 },
        { t: 1, u: net + dir * 0.05, v: -1.2, y: 0.28 },
      ],
      actors: [
        {
          id: 'tvara',
          keys: [
            { t: 0, u: fromGoal(goal, 27), v: -9.4, y: 0 },
            { t: 0.22, u: fromGoal(goal, 25), v: -8.6, y: 0 },
            { t: 0.42, u: fromGoal(goal, 23.6), v: -7.5, y: 0 },
            { t: 1, u: fromGoal(goal, 21.8), v: -6.2, y: 0 },
          ],
        },
        {
          id: 'gonzalez',
          keys: [
            { t: 0, u: fromGoal(goal, 21.4), v: 5.6, y: 0 },
            { t: 0.34, u: fromGoal(goal, 17.4), v: 3.2, y: 0 },
            { t: 0.52, u: fromGoal(goal, 16.5), v: 2.9, y: 0 },
            { t: 0.6, u: fromGoal(goal, 15.7), v: 1.0, y: 0 },
            { t: 0.66, u: fromGoal(goal, 15.1), v: 2.3, y: 0 },
            { t: 0.84, u: fromGoal(goal, 12.4), v: 1.4, y: 0 },
            { t: 1, u: fromGoal(goal, 11.2), v: 0.6, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
            { t: 0.66, u: fromGoal(goal, 0.5), v: 0.15, y: 0 },
            { t: 0.82, u: fromGoal(goal, 0.3), v: 2.4, y: 0 },
            { t: 1, u: fromGoal(goal, 0.36), v: 2.5, y: 0 },
          ],
          dive: { t0: 0.68, t1: 0.82, v: 2.45 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 13.8), v: -2.8, y: 0 },
            { t: 0.62, u: fromGoal(goal, 14.6), v: 0.4, y: 0 },
            { t: 1, u: fromGoal(goal, 12.8), v: 0.8, y: 0 },
          ],
        },
      ],
    }
  }

  return {
    duration: 6.3,
    shotAt: 0.63,
    netAt: 0.8,
    ball: [
      { t: 0, u: fromGoal(goal, 22.4), v: 13.6, y: GROUND_Y },
      { t: 0.22, u: fromGoal(goal, 20.6), v: 14.4, y: GROUND_Y },
      { t: 0.4, u: fromGoal(goal, 12.2), v: 3.4, y: 0.5 },
      { t: 0.54, u: fromGoal(goal, 9.4), v: -1.6, y: GROUND_Y },
      { t: 0.63, u: fromGoal(goal, 8.6), v: -2.1, y: GROUND_Y },
      { t: 0.73, u: fromGoal(goal, 2.8), v: -1.4, y: 1.18 },
      { t: 0.8, u: net, v: 1.55, y: 0.84 },
      { t: 1, u: net + dir * 0.05, v: 1.4, y: 0.26 },
    ],
    actors: [
      {
        id: 'cuesta',
        keys: [
          { t: 0, u: fromGoal(goal, 22.8), v: 13.8, y: 0 },
          { t: 0.22, u: fromGoal(goal, 20.8), v: 14.6, y: 0 },
          { t: 0.42, u: fromGoal(goal, 19.2), v: 13.4, y: 0 },
          { t: 1, u: fromGoal(goal, 17.6), v: 12.2, y: 0 },
        ],
      },
      {
        id: 'hoyos',
        keys: [
          { t: 0, u: fromGoal(goal, 18.4), v: -4.8, y: 0 },
          { t: 0.32, u: fromGoal(goal, 13.2), v: -2.6, y: 0 },
          { t: 0.54, u: fromGoal(goal, 9.5), v: -1.7, y: 0 },
          { t: 0.63, u: fromGoal(goal, 8.7), v: -2.2, y: 0 },
          { t: 0.82, u: six, v: -1.1, y: 0 },
          { t: 1, u: fromGoal(goal, 6.2), v: -0.4, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.63, u: fromGoal(goal, 0.5), v: -0.2, y: 0 },
          { t: 0.8, u: fromGoal(goal, 0.32), v: -2.35, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: -2.45, y: 0 },
        ],
        dive: { t0: 0.65, t1: 0.8, v: -2.4 },
      },
      {
        id: 'def-a',
        keys: [
          { t: 0, u: fromGoal(goal, 11.6), v: 2.8, y: 0 },
          { t: 1, u: fromGoal(goal, 8.8), v: 1.2, y: 0 },
        ],
      },
    ],
  }
}

function kitsFor(goal: MatchGoal): Record<string, { kit: KitKind; label?: string }> {
  const cristalAttack = goal.team === 'Sporting Cristal'
  const gk: KitKind = cristalAttack ? 'gk-cienciano' : 'gk-cristal'
  const attack: KitKind = cristalAttack ? 'cristal' : 'cienciano'
  const defend: KitKind = cristalAttack ? 'cienciano' : 'cristal'
  if (goal.index === 1) {
    return {
      tvara: { kit: attack, label: 'Távara' },
      iberico: { kit: attack, label: 'Iberico' },
      gk: { kit: gk, label: 'Arquero' },
      'def-a': { kit: defend },
      'def-b': { kit: defend },
    }
  }
  if (goal.index === 2) {
    return {
      barcos: { kit: attack, label: 'Barcos' },
      gk: { kit: gk, label: 'Arquero' },
      tvara: { kit: attack },
      'def-a': { kit: defend },
    }
  }
  if (goal.index === 3) {
    return {
      garces: { kit: attack, label: 'Garcés' },
      bandiera: { kit: attack, label: 'Bandiera' },
      gk: { kit: gk, label: 'Arquero' },
      'def-a': { kit: defend },
    }
  }
  if (goal.index === 4) {
    return {
      tvara: { kit: attack, label: 'Távara' },
      gonzalez: { kit: attack, label: 'S. González' },
      gk: { kit: gk, label: 'Arquero' },
      'def-a': { kit: defend },
    }
  }
  return {
    cuesta: { kit: attack, label: 'Cuesta' },
    hoyos: { kit: attack, label: 'Hoyos' },
    gk: { kit: gk, label: 'Arquero' },
    'def-a': { kit: defend },
  }
}

export class GoalReplay {
  readonly root = new THREE.Group()
  private ball: THREE.Mesh
  private trail: THREE.Mesh
  private trailGlow: THREE.Mesh
  private ripple: THREE.Mesh
  private confetti: THREE.InstancedMesh
  private players = new Map<string, PlayerRig>()
  private trailPoints: THREE.Vector3[] = []
  private sequence: Sequence
  private goal: MatchGoal
  private time = 0
  private playing = true
  private speed: 0.5 | 1 = 1
  private scored = false
  private flashUntil = 0
  private hold = 0
  private dummy = new THREE.Object3D()
  private confettiSeed: Array<{ x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number }> = []
  private onHud?: (hud: GoalReplayHud) => void
  private lastHud = ''
  private disposed = false

  constructor(onHud?: (hud: GoalReplayHud) => void) {
    this.onHud = onHud
    this.root.name = 'GoalReplay'
    this.root.visible = false
    this.goal = MATCH_GOALS[0]
    this.sequence = sequenceFor(this.goal)

    const ballMat = new THREE.MeshStandardMaterial({
      map: ballTexture(),
      roughness: 0.38,
      metalness: 0.04,
    })
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 18, 14), ballMat)
    this.ball.castShadow = true
    this.root.add(this.ball)

    const trailMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xf5d76e,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.trail = new THREE.Mesh(this.makeRibbonGeometry(), trailMat)
    this.trailGlow = new THREE.Mesh(this.makeRibbonGeometry(), glowMat)
    this.trail.renderOrder = 3
    this.trailGlow.renderOrder = 2
    this.trail.frustumCulled = false
    this.trailGlow.frustumCulled = false
    this.root.add(this.trail, this.trailGlow)

    const rippleGeo = new THREE.PlaneGeometry(7.32, 2.44, 18, 10)
    const rippleMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      roughness: 0.7,
      depthWrite: false,
    })
    this.ripple = new THREE.Mesh(rippleGeo, rippleMat)
    this.root.add(this.ripple)

    const confettiGeo = new THREE.BoxGeometry(0.12, 0.04, 0.18)
    const confettiMat = new THREE.MeshBasicMaterial({ vertexColors: false, color: 0x7dd3fc })
    this.confetti = new THREE.InstancedMesh(confettiGeo, confettiMat, 72)
    this.confetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.confetti.frustumCulled = false
    this.root.add(this.confetti)
    this.seedConfetti()
    this.rebuildCast()
    this.applyTime(0)
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible
    if (!visible) this.publish(true)
  }

  isVisible(): boolean {
    return this.root.visible
  }

  open(index = 1): void {
    this.root.visible = true
    this.select(index, true)
  }

  close(): void {
    this.root.visible = false
    this.playing = false
    this.publish(true)
  }

  select(index: number, autoplay = true): void {
    const next = MATCH_GOALS.find((item) => item.index === index) ?? MATCH_GOALS[0]
    this.goal = next
    this.sequence = sequenceFor(next)
    this.rebuildCast()
    this.time = 0
    this.hold = 0
    this.scored = false
    this.flashUntil = 0
    this.trailPoints = []
    this.playing = autoplay
    this.applyTime(0)
    this.publish(true)
  }

  setPlaying(playing: boolean): void {
    this.playing = playing
    this.publish(true)
  }

  togglePlaying(): boolean {
    this.playing = !this.playing
    this.publish(true)
    return this.playing
  }

  replay(): void {
    this.time = 0
    this.hold = 0
    this.scored = false
    this.flashUntil = 0
    this.trailPoints = []
    this.playing = true
    this.applyTime(0)
    this.publish(true)
  }

  setSpeed(speed: 0.5 | 1): void {
    this.speed = speed
    this.publish(true)
  }

  toggleSpeed(): 0.5 | 1 {
    this.speed = this.speed === 1 ? 0.5 : 1
    this.publish(true)
    return this.speed
  }

  currentGoal(): MatchGoal {
    return this.goal
  }

  hud(): GoalReplayHud {
    const before = scoreBefore(this.goal)
    return {
      index: this.goal.index,
      playing: this.playing,
      speed: this.speed,
      progress: THREE.MathUtils.clamp(this.time / this.sequence.duration, 0, 1),
      scored: this.scored,
      flash: performance.now() < this.flashUntil,
      homeScore: this.scored ? this.goal.homeScore : before.home,
      awayScore: this.scored ? this.goal.awayScore : before.away,
    }
  }

  broadcastPose(mobile = false): { position: THREE.Vector3; target: THREE.Vector3 } {
    const dir = endSign(this.goal)
    const g = goalU(this.goal)
    // Stay inside the bowl: Cabecera Sur and Popular Norte sit behind the nets.
    if (mobile) {
      return {
        position: pitchToWorld(g - dir * 11.5, -6.5, 5.6),
        target: pitchToWorld(g - dir * 1.4, 0.1, 1.15),
      }
    }
    return {
      position: pitchToWorld(g - dir * 1.6, -17.8, 9.4),
      target: pitchToWorld(g - dir * 13.5, 0.2, 1.15),
    }
  }

  update(dt: number): void {
    if (!this.root.visible || this.disposed) return
    if (this.playing) {
      if (this.time >= this.sequence.duration) {
        this.hold += dt * this.speed
        if (this.hold > 0.85) {
          this.time = 0
          this.hold = 0
          this.scored = false
          this.trailPoints = []
        }
      } else {
        this.time = Math.min(this.sequence.duration, this.time + dt * this.speed)
      }
    }
    this.applyTime(this.time / this.sequence.duration)
    this.publish(false)
  }

  dispose(): void {
    this.disposed = true
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.geometry) mesh.geometry.dispose()
      const material = mesh.material
      if (!material) return
      const list = Array.isArray(material) ? material : [material]
      list.forEach((item) => {
        const mat = item as THREE.MeshStandardMaterial
        mat.map?.dispose()
        mat.dispose()
      })
    })
  }

  private rebuildCast(): void {
    this.players.forEach((player) => {
      this.root.remove(player.root)
      player.root.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (mesh.geometry) mesh.geometry.dispose()
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined
        if (!material) return
        const list = Array.isArray(material) ? material : [material]
        list.forEach((item) => {
          const mat = item as THREE.SpriteMaterial
          mat.map?.dispose()
          mat.dispose()
        })
      })
    })
    this.players.clear()
    const kits = kitsFor(this.goal)
    this.sequence.actors.forEach((actor) => {
      const spec = kits[actor.id]
      const rig = createPlayer(actor.id, spec.kit, spec.label)
      this.players.set(actor.id, rig)
      this.root.add(rig.root)
    })
    this.placeRipple()
  }

  private placeRipple(): void {
    const dir = endSign(this.goal)
    const g = goalU(this.goal)
    this.ripple.position.copy(pitchToWorld(g + dir * 1.7, 0, 1.18))
    this.ripple.rotation.set(0, yawFromPitch() + Math.PI / 2, 0)
    const mat = this.ripple.material as THREE.MeshStandardMaterial
    mat.opacity = 0
  }

  private applyTime(t: number): void {
    const ball = sampleKeys(this.sequence.ball, t)
    const ballWorld = pitchToWorld(ball.u, ball.v, ball.y)
    this.ball.position.copy(ballWorld)
    this.ball.rotation.x += 0.18
    this.ball.rotation.z += 0.11

    this.sequence.actors.forEach((actor) => {
      const rig = this.players.get(actor.id)
      if (!rig) return
      const pose = sampleKeys(actor.keys, t)
      const prev = sampleKeys(actor.keys, Math.max(0, t - 0.03))
      const world = pitchToWorld(pose.u, pose.v, 0.09)
      rig.root.position.copy(world)
      const ahead = pitchToWorld(pose.u + (pose.u - prev.u), pose.v + (pose.v - prev.v), 0.09)
      const dx = ahead.x - world.x
      const dz = ahead.z - world.z
      if (Math.hypot(dx, dz) > 0.001) rig.root.rotation.y = Math.atan2(dx, dz)
      const speed = Math.hypot(pose.u - prev.u, pose.v - prev.v)
      const swing = Math.sin(t * 42) * Math.min(0.7, speed * 18)
      rig.leftLeg.rotation.x = swing
      rig.rightLeg.rotation.x = -swing
      rig.leftArm.rotation.x = -swing * 0.7
      rig.rightArm.rotation.x = swing * 0.7
      rig.body.rotation.z = 0
      rig.body.position.y = Math.abs(Math.sin(t * 42)) * Math.min(0.05, speed * 1.4)
      if (actor.dive) {
        const diveT = THREE.MathUtils.clamp((t - actor.dive.t0) / Math.max(0.001, actor.dive.t1 - actor.dive.t0), 0, 1)
        if (diveT > 0) {
          const side = actor.dive.v >= 0 ? 1 : -1
          rig.body.rotation.z = -side * diveT * 1.15
          rig.body.position.y = 0.12 + diveT * 0.18
          rig.leftArm.rotation.z = side * diveT * 0.9
          rig.rightArm.rotation.z = side * diveT * 0.9
        }
      }
    })

    this.pushTrail(ballWorld, t)
    this.updateRipple(t)
    this.updateConfetti(t)

    if (!this.scored && t >= this.sequence.netAt) {
      this.scored = true
      this.flashUntil = performance.now() + 1400
    }
  }

  private pushTrail(point: THREE.Vector3, t: number): void {
    const last = this.trailPoints[this.trailPoints.length - 1]
    if (!last || last.distanceTo(point) > 0.18) this.trailPoints.push(point.clone())
    if (this.trailPoints.length > 56) this.trailPoints.shift()
    if (t < 0.04) this.trailPoints = [point.clone()]
    this.writeRibbon(this.trail, 0.16)
    this.writeRibbon(this.trailGlow, 0.28)
  }

  private makeRibbonGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 2 * 3), 3))
    const indices: number[] = []
    for (let i = 0; i < 63; i++) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geo.setIndex(indices)
    geo.setDrawRange(0, 0)
    return geo
  }

  private writeRibbon(mesh: THREE.Mesh, width: number): void {
    const attr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const count = Math.min(this.trailPoints.length, 64)
    const up = new THREE.Vector3(0, 1, 0)
    for (let i = 0; i < count; i++) {
      const point = this.trailPoints[this.trailPoints.length - count + i]
      const prev = this.trailPoints[Math.max(0, this.trailPoints.length - count + i - 1)]
      const next = this.trailPoints[Math.min(this.trailPoints.length - 1, this.trailPoints.length - count + i + 1)]
      const dir = next.clone().sub(prev)
      if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0)
      const side = new THREE.Vector3().crossVectors(dir.normalize(), up)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      side.normalize().multiplyScalar(width)
      attr.setXYZ(i * 2, point.x + side.x, point.y + side.y, point.z + side.z)
      attr.setXYZ(i * 2 + 1, point.x - side.x, point.y - side.y, point.z - side.z)
    }
    attr.needsUpdate = true
    mesh.geometry.setDrawRange(0, Math.max(0, (count - 1) * 6))
    mesh.visible = count >= 2
  }

  private updateRipple(t: number): void {
    const mat = this.ripple.material as THREE.MeshStandardMaterial
    const geo = this.ripple.geometry
    const pos = geo.attributes.position
    const hit = t >= this.sequence.netAt
    const age = hit ? Math.min(1, (t - this.sequence.netAt) / 0.18) : 0
    mat.opacity = hit ? 0.28 * (1 - Math.min(1, (t - this.sequence.netAt) / 0.22)) : 0
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const wave = hit ? Math.sin(age * 14 + x * 1.6 + y * 1.2) * 0.16 * (1 - age) : 0
      pos.setZ(i, wave)
    }
    pos.needsUpdate = true
  }

  private seedConfetti(): void {
    this.confettiSeed = Array.from({ length: 72 }, (_, i) => ({
      x: ((i * 17) % 10) - 5,
      y: 1.2 + (i % 5) * 0.15,
      z: ((i * 11) % 8) - 4,
      vx: ((i % 7) - 3) * 0.55,
      vy: 2.4 + (i % 5) * 0.35,
      vz: ((i % 9) - 4) * 0.4,
      rx: i * 0.3,
      ry: i * 0.17,
    }))
    this.hideConfetti()
  }

  private hideConfetti(): void {
    for (let i = 0; i < 72; i++) {
      this.dummy.position.set(0, -20, 0)
      this.dummy.scale.setScalar(0.001)
      this.dummy.updateMatrix()
      this.confetti.setMatrixAt(i, this.dummy.matrix)
    }
    this.confetti.instanceMatrix.needsUpdate = true
  }

  private updateConfetti(t: number): void {
    if (t < this.sequence.netAt) {
      this.hideConfetti()
      return
    }
    const age = (t - this.sequence.netAt) * this.sequence.duration
    const origin = pitchToWorld(goalU(this.goal) - endSign(this.goal) * 1.2, 0, 1.4)
    for (let i = 0; i < this.confettiSeed.length; i++) {
      const p = this.confettiSeed[i]
      this.dummy.position.set(
        origin.x + p.x * 0.15 + p.vx * age,
        origin.y + p.y + p.vy * age - 3.2 * age * age,
        origin.z + p.z * 0.15 + p.vz * age,
      )
      this.dummy.rotation.set(p.rx + age * 4, p.ry + age * 3, 0)
      this.dummy.scale.setScalar(age > 1.6 ? 0.001 : 1)
      this.dummy.updateMatrix()
      this.confetti.setMatrixAt(i, this.dummy.matrix)
    }
    this.confetti.instanceMatrix.needsUpdate = true
  }

  private publish(force: boolean): void {
    const hud = this.hud()
    const key = `${hud.index}|${hud.playing}|${hud.speed}|${hud.scored}|${hud.flash}|${hud.homeScore}|${hud.awayScore}|${this.root.visible}`
    if (!force && key === this.lastHud) return
    this.lastHud = key
    this.onHud?.(hud)
  }
}

export function goalByIndex(index: number): MatchGoal {
  return MATCH_GOALS.find((item) => item.index === index) ?? MATCH_GOALS[0]
}
