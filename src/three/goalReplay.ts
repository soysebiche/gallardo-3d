import * as THREE from 'three'
import {
  CRISTAL_KIT,
  DEFAULT_MATCH_ID,
  GK_AWAY_KIT,
  GK_CRISTAL_KIT,
  goalByIndex,
  kitForTeam,
  matchById,
  scoreBefore,
  type HistoricalMatch,
  type KitPalette,
  type MatchGoal,
} from '../data/matchGoals'
import { HALF_L, pitchToWorld, yawFromPitch } from './frame'
import { actorLabel, sequenceFor, type ActorPath, type Keyframe, type Sequence } from './goalSequences'

export interface GoalReplayHud {
  matchId: string
  index: number
  playing: boolean
  speed: 0.5 | 1
  progress: number
  scored: boolean
  flash: boolean
  homeScore: number
  awayScore: number
  opponentShort: string
  opponentBoard: string
  visible: boolean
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
}

const BALL_R = 0.13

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

function makeLimb(material: THREE.Material, radius: number, length: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material)
  mesh.castShadow = true
  return mesh
}

function createPlayer(id: string, kit: KitPalette, label?: string): PlayerRig {
  const shirt = new THREE.MeshStandardMaterial({ color: kit.shirt, roughness: 0.48, metalness: 0.04 })
  const shorts = new THREE.MeshStandardMaterial({ color: kit.shorts, roughness: 0.55 })
  const socks = new THREE.MeshStandardMaterial({ color: kit.socks, roughness: 0.5 })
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
    const map = labelTexture(label, kit.accent)
    sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }))
    sprite.scale.set(2.35, 0.7, 1)
    sprite.position.y = 2.18
    sprite.renderOrder = 4
    root.add(sprite)
  }

  return { id, root, body, leftLeg, rightLeg, leftArm, rightArm, label: sprite }
}

function kitsFor(match: HistoricalMatch, goal: MatchGoal, actors: ActorPath[]): Record<string, { kit: KitPalette; label?: string }> {
  const cristalAttack = goal.team === 'Sporting Cristal'
  const attack = kitForTeam(match, goal.team)
  const defend = cristalAttack ? match.awayKit : CRISTAL_KIT
  const gk = cristalAttack ? GK_AWAY_KIT : GK_CRISTAL_KIT
  const kits: Record<string, { kit: KitPalette; label?: string }> = {}
  actors.forEach((actor) => {
    if (actor.id === 'gk') kits[actor.id] = { kit: gk, label: actorLabel(goal, actor.id) }
    else if (actor.id.startsWith('def-')) kits[actor.id] = { kit: defend }
    else kits[actor.id] = { kit: attack, label: actorLabel(goal, actor.id) }
  })
  return kits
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
  private match: HistoricalMatch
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
    this.match = matchById(DEFAULT_MATCH_ID)
    this.goal = this.match.goals[0]
    this.sequence = sequenceFor(this.match, this.goal)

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

  selectMatch(matchId: string, autoplay = true): void {
    this.match = matchById(matchId)
    this.select(1, autoplay)
  }

  select(index: number, autoplay = true): void {
    const next = goalByIndex(this.match, index)
    this.goal = next
    this.sequence = sequenceFor(this.match, next)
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

  currentMatch(): HistoricalMatch {
    return this.match
  }

  hud(): GoalReplayHud {
    const before = scoreBefore(this.goal)
    return {
      matchId: this.match.id,
      index: this.goal.index,
      playing: this.playing,
      speed: this.speed,
      progress: THREE.MathUtils.clamp(this.time / this.sequence.duration, 0, 1),
      scored: this.scored,
      flash: performance.now() < this.flashUntil,
      homeScore: this.scored ? this.goal.homeScore : before.home,
      awayScore: this.scored ? this.goal.awayScore : before.away,
      opponentShort: this.match.opponentShort,
      opponentBoard: this.match.opponentBoard,
      visible: this.root.visible,
    }
  }

  broadcastPose(mobile = false): { position: THREE.Vector3; target: THREE.Vector3 } {
    const dir = this.goal.end === 'north' ? 1 : -1
    const g = this.goal.end === 'north' ? HALF_L : -HALF_L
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
    const kits = kitsFor(this.match, this.goal, this.sequence.actors)
    this.sequence.actors.forEach((actor) => {
      const spec = kits[actor.id]
      const rig = createPlayer(actor.id, spec.kit, spec.label)
      this.players.set(actor.id, rig)
      this.root.add(rig.root)
    })
    this.placeRipple()
  }

  private placeRipple(): void {
    const dir = this.goal.end === 'north' ? 1 : -1
    const g = this.goal.end === 'north' ? HALF_L : -HALF_L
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
      if (actor.jump) {
        const jumpT = THREE.MathUtils.clamp((t - actor.jump.t0) / Math.max(0.001, actor.jump.t1 - actor.jump.t0), 0, 1)
        if (jumpT > 0 && jumpT < 1) {
          rig.body.position.y = Math.sin(jumpT * Math.PI) * 0.42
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
    const origin = pitchToWorld((this.goal.end === 'north' ? HALF_L : -HALF_L) - (this.goal.end === 'north' ? 1 : -1) * 1.2, 0, 1.4)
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
    const key = `${hud.matchId}|${hud.index}|${hud.playing}|${hud.speed}|${hud.scored}|${hud.flash}|${hud.homeScore}|${hud.awayScore}|${hud.visible}`
    if (!force && key === this.lastHud) return
    this.lastHud = key
    this.onHud?.(hud)
  }
}

export { goalByIndex }
