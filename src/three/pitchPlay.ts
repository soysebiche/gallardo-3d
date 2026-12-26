import * as THREE from 'three'
import { HALF_L, HALF_W, pitchToWorld, worldToPitch, yawFromPitch } from './frame'

export type PitchGoalEnd = 'norte' | 'sur'
export type PitchKickArea = 'penalty' | 'open_play'

export interface PitchPlayHud {
  active: boolean
  goals: number
  flash: boolean
  charge: number
  lastEnd: PitchGoalEnd | null
}

export interface PitchPlayEvents {
  onHud?: (hud: PitchPlayHud) => void
  onKick?: (area: PitchKickArea) => void
  onGoal?: (end: PitchGoalEnd, goals: number) => void
}

export const PITCH_EYE = 1.72
export const BALL_R = 0.11
const GRASS_Y = 0.09
const GROUND_Y = GRASS_Y + BALL_R
const GOAL_HALF = 3.66
const GOAL_H = 2.44
const POST_R = 0.06
const NET_DEPTH = 1.7
const BOARD_V = HALF_W + 1.22
const BOARD_U = HALF_L + 1.28
const BOARD_H = 1.08
const PENALTY_NORTH_U = HALF_L - 11
const GRAVITY = 18.4
const BOUNCE = 0.52
const ROLL_FRICTION = 1.85
const AIR_DRAG = 0.18
const WALK_U = HALF_L + 1.85
const WALK_V = HALF_W + 1.85

interface BallState {
  u: number
  v: number
  y: number
  vu: number
  vv: number
  vy: number
  wu: number
  wv: number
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
    ctx.fillStyle = '#f7fbff'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 3
    const spots: Array<[number, number, number]> = [
      [0.5, 0.5, 0.17],
      [0.18, 0.26, 0.1],
      [0.82, 0.28, 0.1],
      [0.2, 0.74, 0.1],
      [0.8, 0.72, 0.1],
      [0.5, 0.12, 0.08],
      [0.5, 0.88, 0.08],
    ]
    ctx.fillStyle = '#111827'
    for (const [x, y, r] of spots) {
      ctx.beginPath()
      ctx.arc(x * w, y * h, r * w, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.5, w * 0.46, 0, Math.PI * 2)
    ctx.stroke()
  }, 128, 128)
}

function inPenaltyBox(u: number, v: number): boolean {
  const nearNorth = u > HALF_L - 16.5 && u < HALF_L + 0.4
  const nearSouth = u < -(HALF_L - 16.5) && u > -(HALF_L + 0.4)
  return (nearNorth || nearSouth) && Math.abs(v) < 20.16
}

export function pitchWalkBounds(u: number, v: number): { u: number; v: number } {
  return {
    u: THREE.MathUtils.clamp(u, -WALK_U, WALK_U),
    v: THREE.MathUtils.clamp(v, -WALK_V, WALK_V),
  }
}

export function pitchSpawnPose(penalty = false): { u: number; v: number; lookU: number; lookV: number; lookY: number } {
  if (penalty) {
    return { u: PENALTY_NORTH_U - 4.4, v: 0.1, lookU: PENALTY_NORTH_U, lookV: 0, lookY: 0.18 }
  }
  return { u: -4.8, v: 0.16, lookU: 0.2, lookV: 0.16, lookY: 0.16 }
}

export class PitchPlay {
  readonly root = new THREE.Group()
  private ballMesh: THREE.Mesh
  private shadow: THREE.Mesh
  private rippleNorth: THREE.Mesh
  private rippleSouth: THREE.Mesh
  private sparkles: THREE.InstancedMesh
  private dummy = new THREE.Object3D()
  private ball: BallState = { u: 0.6, v: 0, y: GROUND_Y, vu: 0, vv: 0, vy: 0, wu: 0, wv: 0 }
  private active = false
  private goals = 0
  private flashUntil = 0
  private lastEnd: PitchGoalEnd | null = null
  private charge = 0
  private charging = false
  private scoredLock = 0
  private sparkleAge = 99
  private sparkleEnd: PitchGoalEnd = 'norte'
  private lastHud = ''
  private events: PitchPlayEvents
  private disposed = false
  private ballMap: THREE.CanvasTexture

  constructor(events: PitchPlayEvents = {}) {
    this.events = events
    this.root.name = 'PitchPlay'
    this.root.visible = false

    this.ballMap = ballTexture()
    const ballMat = new THREE.MeshStandardMaterial({
      map: this.ballMap,
      roughness: 0.34,
      metalness: 0.05,
    })
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * 1.18, 22, 16), ballMat)
    this.ballMesh.castShadow = true
    this.ballMesh.receiveShadow = true
    this.root.add(this.ballMesh)

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(BALL_R * 1.15, 16),
      new THREE.MeshBasicMaterial({ color: 0x052012, transparent: true, opacity: 0.28, depthWrite: false }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.root.add(this.shadow)

    this.rippleNorth = this.makeRipple(1)
    this.rippleSouth = this.makeRipple(-1)
    this.root.add(this.rippleNorth, this.rippleSouth)

    const sparkGeo = new THREE.SphereGeometry(0.045, 6, 6)
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    this.sparkles = new THREE.InstancedMesh(sparkGeo, sparkMat, 36)
    this.sparkles.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.sparkles.frustumCulled = false
    this.root.add(this.sparkles)
    this.hideSparkles()
    this.syncMeshes()
  }

  isActive(): boolean {
    return this.active
  }

  hud(): PitchPlayHud {
    return {
      active: this.active,
      goals: this.goals,
      flash: performance.now() < this.flashUntil,
      charge: this.charge,
      lastEnd: this.lastEnd,
    }
  }

  open(penalty = false): void {
    this.active = true
    this.root.visible = true
    this.goals = 0
    this.flashUntil = 0
    this.lastEnd = null
    this.charge = 0
    this.charging = false
    this.scoredLock = 0
    this.sparkleAge = 99
    if (penalty) this.placePenalty()
    else this.resetBall(false)
    this.publish(true)
  }

  close(): void {
    this.active = false
    this.root.visible = false
    this.charging = false
    this.charge = 0
    this.hideSparkles()
    this.publish(true)
  }

  resetBall(notify = true, playerU?: number, playerV?: number, lookYaw?: number): void {
    if (playerU != null && playerV != null && lookYaw != null) {
      const dir = worldToPitch(Math.sin(lookYaw), Math.cos(lookYaw))
      const len = Math.hypot(dir.u, dir.v) || 1
      this.ball = {
        u: playerU + (dir.u / len) * 4.3,
        v: playerV + (dir.v / len) * 4.3,
        y: GROUND_Y,
        vu: 0,
        vv: 0,
        vy: 0,
        wu: 0,
        wv: 0,
      }
    } else {
      this.ball = { u: 0.15, v: 0.16, y: GROUND_Y, vu: 0, vv: 0, vy: 0, wu: 0, wv: 0 }
    }
    this.scoredLock = 0
    this.syncMeshes()
    if (notify) this.publish(true)
  }

  placePenalty(): void {
    this.ball = { u: PENALTY_NORTH_U, v: 0, y: GROUND_Y, vu: 0, vv: 0, vy: 0, wu: 0, wv: 0 }
    this.scoredLock = 0
    this.syncMeshes()
    this.publish(true)
  }

  beginCharge(): void {
    if (!this.active) return
    this.charging = true
  }

  releaseKick(lookYaw: number, lookPitch: number): boolean {
    if (!this.active) return false
    const power = this.charging ? THREE.MathUtils.clamp(0.38 + this.charge * 0.62, 0.38, 1) : 0.62
    this.charging = false
    this.charge = 0
    return this.kick(lookYaw, lookPitch, power)
  }

  kick(lookYaw: number, lookPitch: number, power = 0.7): boolean {
    if (!this.active) return false
    const dir = new THREE.Vector3(
      Math.sin(lookYaw) * Math.cos(lookPitch),
      Math.sin(lookPitch),
      Math.cos(lookYaw) * Math.cos(lookPitch),
    )
    const local = worldToPitch(dir.x, dir.z)
    const len = Math.hypot(local.u, local.v) || 1
    const speed = 11.5 + power * 15.5
    this.ball.vu = (local.u / len) * speed
    this.ball.vv = (local.v / len) * speed
    this.ball.vy = 3.1 + power * 4.4 + Math.max(0, lookPitch) * 3.2
    this.ball.wu = this.ball.vv * 4.2
    this.ball.wv = -this.ball.vu * 4.2
    this.scoredLock = 0
    this.events.onKick?.(inPenaltyBox(this.ball.u, this.ball.v) ? 'penalty' : 'open_play')
    this.publish(true)
    return true
  }

  update(
    dt: number,
    playerU: number,
    playerV: number,
    moveU: number,
    moveV: number,
  ): void {
    if (!this.active || this.disposed) return
    if (this.charging) this.charge = Math.min(1, this.charge + dt / 0.72)
    const steps = 3
    const h = dt / steps
    for (let i = 0; i < steps; i++) this.step(h, playerU, playerV, moveU, moveV)
    this.sparkleAge += dt
    this.updateRipples(dt)
    this.updateSparkles()
    this.syncMeshes()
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
      list.forEach((item) => item.dispose())
    })
    this.ballMap.dispose()
  }

  private makeRipple(dir: 1 | -1): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(7.32, 2.44, 16, 10)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      roughness: 0.7,
      depthWrite: false,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.copy(pitchToWorld(dir * (HALF_L + 1.55), 0, 1.18))
    mesh.rotation.y = yawFromPitch() + Math.PI / 2
    mesh.userData.base = geo.attributes.position.array.slice()
    return mesh
  }

  private step(dt: number, playerU: number, playerV: number, moveU: number, moveV: number): void {
    const ball = this.ball
    const onGround = ball.y <= GROUND_Y + 0.012

    ball.vy -= GRAVITY * dt
    ball.vu *= 1 - AIR_DRAG * dt
    ball.vv *= 1 - AIR_DRAG * dt
    ball.u += ball.vu * dt
    ball.v += ball.vv * dt
    ball.y += ball.vy * dt

    if (ball.y < GROUND_Y) {
      ball.y = GROUND_Y
      if (ball.vy < -0.55) ball.vy = -ball.vy * BOUNCE
      else ball.vy = 0
      const damp = Math.exp(-ROLL_FRICTION * dt)
      ball.vu *= damp
      ball.vv *= damp
      if (Math.hypot(ball.vu, ball.vv) < 0.08) {
        ball.vu = 0
        ball.vv = 0
      }
    }

    this.dribble(playerU, playerV, moveU, moveV, onGround)
    this.collideBoards()
    this.collideGoals()
    this.detectGoal()

    ball.wu += ball.vv * dt * 6
    ball.wv -= ball.vu * dt * 6
  }

  private dribble(playerU: number, playerV: number, moveU: number, moveV: number, onGround: boolean): void {
    const du = this.ball.u - playerU
    const dv = this.ball.v - playerV
    const dist = Math.hypot(du, dv)
    if (dist > 0.92 || this.ball.y > GROUND_Y + 0.55) return
    const speed = Math.hypot(moveU, moveV)
    if (speed < 0.12 && dist > 0.42) return
    const pushU = speed > 0.12 ? moveU / speed : du / Math.max(dist, 0.001)
    const pushV = speed > 0.12 ? moveV / speed : dv / Math.max(dist, 0.001)
    const target = 0.58
    if (dist < target) {
      this.ball.u = playerU + (du / Math.max(dist, 0.001)) * target
      this.ball.v = playerV + (dv / Math.max(dist, 0.001)) * target
    }
    const dribbleSpeed = 3.4 + speed * 3.8
    this.ball.vu = THREE.MathUtils.lerp(this.ball.vu, pushU * dribbleSpeed, 0.42)
    this.ball.vv = THREE.MathUtils.lerp(this.ball.vv, pushV * dribbleSpeed, 0.42)
    if (onGround) this.ball.vy = Math.min(this.ball.vy, 0.15)
  }

  private collideBoards(): void {
    const ball = this.ball
    const inNorthMouth = Math.abs(ball.v) < GOAL_HALF - BALL_R * 0.2 && ball.u > HALF_L - 0.4
    const inSouthMouth = Math.abs(ball.v) < GOAL_HALF - BALL_R * 0.2 && ball.u < -HALF_L + 0.4

    if (ball.v > BOARD_V - BALL_R && ball.y < BOARD_H + BALL_R) {
      ball.v = BOARD_V - BALL_R
      ball.vv = -Math.abs(ball.vv) * 0.62
    } else if (ball.v < -BOARD_V + BALL_R && ball.y < BOARD_H + BALL_R) {
      ball.v = -BOARD_V + BALL_R
      ball.vv = Math.abs(ball.vv) * 0.62
    }

    if (!inNorthMouth && ball.u > BOARD_U - BALL_R && ball.y < BOARD_H + BALL_R) {
      ball.u = BOARD_U - BALL_R
      ball.vu = -Math.abs(ball.vu) * 0.62
    } else if (!inSouthMouth && ball.u < -BOARD_U + BALL_R && ball.y < BOARD_H + BALL_R) {
      ball.u = -BOARD_U + BALL_R
      ball.vu = Math.abs(ball.vu) * 0.62
    }
  }

  private collideGoals(): void {
    this.collideGoalEnd(1)
    this.collideGoalEnd(-1)
  }

  private collideGoalEnd(dir: 1 | -1): void {
    const ball = this.ball
    const goalU = dir * HALF_L
    for (const postV of [-GOAL_HALF, GOAL_HALF]) {
      const du = ball.u - goalU
      const dv = ball.v - postV
      const dist = Math.hypot(du, dv)
      const min = POST_R + BALL_R
      if (dist < min && ball.y < GOAL_H + BALL_R && dist > 1e-5) {
        const nx = du / dist
        const ny = dv / dist
        ball.u = goalU + nx * min
        ball.v = postV + ny * min
        const vn = ball.vu * nx + ball.vv * ny
        if (vn < 0) {
          ball.vu -= 1.72 * vn * nx
          ball.vv -= 1.72 * vn * ny
        }
      }
    }

    const barDistU = ball.u - goalU
    if (Math.abs(barDistU) < POST_R + BALL_R && Math.abs(ball.v) < GOAL_HALF + BALL_R) {
      const dy = ball.y - GOAL_H
      const dist = Math.hypot(barDistU, dy)
      const min = POST_R + BALL_R
      if (dist < min && dist > 1e-5) {
        const nx = barDistU / dist
        const ny = dy / dist
        ball.u = goalU + nx * min
        ball.y = GOAL_H + ny * min
        const vn = ball.vu * nx + ball.vy * ny
        if (vn < 0) {
          ball.vu -= 1.68 * vn * nx
          ball.vy -= 1.68 * vn * ny
        }
      }
    }

    const insideNet =
      dir > 0
        ? ball.u > HALF_L + BALL_R * 0.2 && ball.u < HALF_L + NET_DEPTH
        : ball.u < -HALF_L - BALL_R * 0.2 && ball.u > -HALF_L - NET_DEPTH
    if (!insideNet) return
    if (Math.abs(ball.v) > GOAL_HALF - BALL_R * 0.15) {
      ball.v = Math.sign(ball.v) * (GOAL_HALF - BALL_R * 0.15)
      ball.vv *= -0.35
    }
    if (ball.y > GOAL_H - BALL_R * 0.2) {
      ball.y = GOAL_H - BALL_R * 0.2
      ball.vy *= -0.28
    }
    const back = dir * (HALF_L + NET_DEPTH - BALL_R)
    if ((dir > 0 && ball.u > back) || (dir < 0 && ball.u < back)) {
      ball.u = back
      ball.vu *= -0.22
      ball.vv *= 0.7
      ball.vy *= 0.55
    }
    ball.vu *= 0.92
    ball.vv *= 0.92
  }

  private detectGoal(): void {
    if (this.scoredLock > 0) {
      this.scoredLock -= 1
      return
    }
    const ball = this.ball
    const inMouth = Math.abs(ball.v) < GOAL_HALF - BALL_R * 0.35 && ball.y < GOAL_H - BALL_R * 0.25
    if (!inMouth) return
    let end: PitchGoalEnd | null = null
    if (ball.u > HALF_L + BALL_R * 0.15 && ball.u < HALF_L + NET_DEPTH) end = 'norte'
    if (ball.u < -HALF_L - BALL_R * 0.15 && ball.u > -HALF_L - NET_DEPTH) end = 'sur'
    if (!end) return
    this.goals += 1
    this.lastEnd = end
    this.flashUntil = performance.now() + 1800
    this.scoredLock = 48
    this.sparkleAge = 0
    this.sparkleEnd = end
    this.events.onGoal?.(end, this.goals)
    this.publish(true)
  }

  private updateRipples(_dt: number): void {
    this.pulseRipple(this.rippleNorth, this.lastEnd === 'norte')
    this.pulseRipple(this.rippleSouth, this.lastEnd === 'sur')
  }

  private pulseRipple(mesh: THREE.Mesh, hit: boolean): void {
    const mat = mesh.material as THREE.MeshStandardMaterial
    const flashing = hit && performance.now() < this.flashUntil
    const age = flashing ? 1 - (this.flashUntil - performance.now()) / 1800 : 1
    mat.opacity = flashing ? 0.34 * (1 - age) : 0
    const pos = mesh.geometry.attributes.position
    const base = mesh.userData.base as Float32Array
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3]
      const y = base[i * 3 + 1]
      const wave = flashing ? Math.sin(age * 16 + x * 1.7 + y * 1.3) * 0.18 * (1 - age) : 0
      pos.setZ(i, wave)
    }
    pos.needsUpdate = true
  }

  private hideSparkles(): void {
    for (let i = 0; i < 36; i++) {
      this.dummy.position.set(0, -20, 0)
      this.dummy.scale.setScalar(0.001)
      this.dummy.updateMatrix()
      this.sparkles.setMatrixAt(i, this.dummy.matrix)
    }
    this.sparkles.instanceMatrix.needsUpdate = true
  }

  private updateSparkles(): void {
    if (this.sparkleAge > 1.35) {
      this.hideSparkles()
      return
    }
    const dir = this.sparkleEnd === 'norte' ? 1 : -1
    const origin = pitchToWorld(dir * (HALF_L + 0.7), 0, 1.25)
    const t = this.sparkleAge
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2
      const spread = 0.4 + t * 2.4
      this.dummy.position.set(
        origin.x + Math.cos(a) * spread * 0.55,
        origin.y + 0.2 + t * 1.6 - t * t * 1.1 + (i % 5) * 0.05,
        origin.z + Math.sin(a) * spread * 0.55,
      )
      this.dummy.scale.setScalar(t > 1.2 ? 0.001 : 1 - t * 0.45)
      this.dummy.updateMatrix()
      this.sparkles.setMatrixAt(i, this.dummy.matrix)
    }
    this.sparkles.instanceMatrix.needsUpdate = true
  }

  private syncMeshes(): void {
    const world = pitchToWorld(this.ball.u, this.ball.v, this.ball.y)
    this.ballMesh.position.copy(world)
    this.ballMesh.rotation.x += this.ball.wu * 0.016
    this.ballMesh.rotation.z += this.ball.wv * 0.016
    this.shadow.position.copy(pitchToWorld(this.ball.u, this.ball.v, GRASS_Y + 0.012))
    const lift = THREE.MathUtils.clamp((this.ball.y - GROUND_Y) / 2.4, 0, 1)
    const mat = this.shadow.material as THREE.MeshBasicMaterial
    mat.opacity = 0.3 * (1 - lift * 0.75)
    this.shadow.scale.setScalar(1 + lift * 0.8)
  }

  private publish(force: boolean): void {
    const hud = this.hud()
    const key = `${hud.active}|${hud.goals}|${hud.flash}|${hud.charge.toFixed(2)}|${hud.lastEnd}`
    if (!force && key === this.lastHud) return
    this.lastHud = key
    this.events.onHud?.(hud)
  }
}
