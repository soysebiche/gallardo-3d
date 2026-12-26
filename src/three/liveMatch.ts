import * as THREE from 'three'
import { HALF_L, HALF_W, pitchToWorld } from './frame'

export interface LiveMatchHud {
  active: boolean
  homeScore: number
  awayScore: number
}

interface SimPlayer {
  team: 0 | 1
  gk: boolean
  homeU: number
  homeV: number
  u: number
  v: number
  speed: number
}

interface PassState {
  from: number
  to: number
  t: number
  duration: number
  loft: number
  shot: boolean
  targetU: number
  targetV: number
}

const BALL_R = 0.11
const GROUND_Y = 0.09 + BALL_R
const CRISTAL = 0x00a8e8
const RIVAL = 0x0b1f3a
const GK_HOME = 0x166534
const GK_AWAY = 0xd97706

function formation(team: 0 | 1): Array<{ gk: boolean; u: number; v: number }> {
  const sign = team === 0 ? -1 : 1
  return [
    { gk: true, u: sign * (HALF_L - 1.15), v: 0 },
    { gk: false, u: sign * 32, v: -20 },
    { gk: false, u: sign * 34, v: -7 },
    { gk: false, u: sign * 34, v: 7 },
    { gk: false, u: sign * 32, v: 20 },
    { gk: false, u: sign * 16, v: -16 },
    { gk: false, u: sign * 18, v: 0 },
    { gk: false, u: sign * 16, v: 16 },
    { gk: false, u: sign * 4, v: -18 },
    { gk: false, u: sign * 2, v: 0 },
    { gk: false, u: sign * 4, v: 18 },
  ]
}

export class LiveMatch {
  readonly root = new THREE.Group()
  private bodies: THREE.InstancedMesh
  private heads: THREE.InstancedMesh
  private ball: THREE.Mesh
  private dummy = new THREE.Object3D()
  private players: SimPlayer[] = []
  private ballU = 0
  private ballV = 0
  private ballY = GROUND_Y
  private holder = 9
  private pass: PassState | null = null
  private wait = 0.8
  private clock = 0
  private homeScore = 0
  private awayScore = 0
  private wanted = false
  private suppressed = false
  private lastHud = ''
  private onHud?: (hud: LiveMatchHud) => void
  private disposed = false
  private rng = 1

  constructor(onHud?: (hud: LiveMatchHud) => void) {
    this.onHud = onHud
    this.root.name = 'LiveMatch'
    this.root.visible = false

    const bodyGeo = new THREE.CapsuleGeometry(0.2, 0.62, 3, 8)
    const headGeo = new THREE.SphereGeometry(0.13, 10, 8)
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.04 })
    const headMat = new THREE.MeshStandardMaterial({ color: 0xc9956c, roughness: 0.62 })
    this.bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, 22)
    this.heads = new THREE.InstancedMesh(headGeo, headMat, 22)
    this.bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.bodies.castShadow = true
    this.heads.castShadow = true
    this.bodies.frustumCulled = false
    this.heads.frustumCulled = false
    this.root.add(this.bodies, this.heads)

    const ballMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.04 })
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), ballMat)
    this.ball.castShadow = true
    this.root.add(this.ball)

    this.seedPlayers()
    this.paintKits()
    this.resetKickoff()
    this.syncMeshes()
  }

  setWanted(on: boolean): void {
    this.wanted = on
    if (on) this.resetKickoff()
    this.syncVisible()
    this.publish(true)
  }

  isWanted(): boolean {
    return this.wanted
  }

  setSuppressed(suppressed: boolean): void {
    this.suppressed = suppressed
    this.syncVisible()
    this.publish(true)
  }

  isVisible(): boolean {
    return this.root.visible
  }

  hud(): LiveMatchHud {
    return { active: this.wanted, homeScore: this.homeScore, awayScore: this.awayScore }
  }

  update(dt: number): void {
    if (this.disposed || !this.wanted) return
    if (this.suppressed) {
      this.syncVisible()
      return
    }
    this.clock += dt
    this.wait -= dt
    this.updatePass(dt)
    this.updatePlayers(dt)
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
  }

  private seedPlayers(): void {
    this.players = []
    for (const team of [0, 1] as const) {
      formation(team).forEach((slot) => {
        this.players.push({
          team,
          gk: slot.gk,
          homeU: slot.u,
          homeV: slot.v,
          u: slot.u,
          v: slot.v,
          speed: slot.gk ? 3.4 : 5.1 + (team === 0 ? 0.15 : 0),
        })
      })
    }
  }

  private paintKits(): void {
    const color = new THREE.Color()
    this.players.forEach((player, i) => {
      if (player.gk) color.setHex(player.team === 0 ? GK_HOME : GK_AWAY)
      else color.setHex(player.team === 0 ? CRISTAL : RIVAL)
      this.bodies.setColorAt(i, color)
    })
    if (this.bodies.instanceColor) this.bodies.instanceColor.needsUpdate = true
  }

  private resetKickoff(): void {
    this.players.forEach((player) => {
      player.u = player.homeU
      player.v = player.homeV
    })
    this.holder = 9
    this.ballU = 0
    this.ballV = 0
    this.ballY = GROUND_Y
    this.pass = null
    this.wait = 0.7
  }

  private rand(): number {
    this.rng = (this.rng * 16807) % 2147483647
    return (this.rng - 1) / 2147483646
  }

  private teamRange(team: 0 | 1): [number, number] {
    return team === 0 ? [0, 11] : [11, 22]
  }

  private attackDir(team: 0 | 1): 1 | -1 {
    return team === 0 ? 1 : -1
  }

  private updatePass(dt: number): void {
    if (!this.pass) {
      const holder = this.players[this.holder]
      this.ballU = holder.u + this.attackDir(holder.team) * 0.42
      this.ballV = holder.v
      this.ballY = GROUND_Y
      if (this.wait <= 0) this.chooseAction()
      return
    }
    this.pass.t += dt
    const k = THREE.MathUtils.clamp(this.pass.t / this.pass.duration, 0, 1)
    const from = this.players[this.pass.from]
    const startU = from.u
    const startV = from.v
    const endU = this.pass.shot ? this.pass.targetU : this.players[this.pass.to].u
    const endV = this.pass.shot ? this.pass.targetV : this.players[this.pass.to].v
    this.ballU = THREE.MathUtils.lerp(startU, endU, k)
    this.ballV = THREE.MathUtils.lerp(startV, endV, k)
    this.ballY = GROUND_Y + Math.sin(k * Math.PI) * this.pass.loft
    if (k < 1) return
    if (this.pass.shot) this.resolveShot()
    else this.holder = this.pass.to
    this.pass = null
    this.wait = 0.85 + this.rand() * 0.9
  }

  private chooseAction(): void {
    const holder = this.players[this.holder]
    const dir = this.attackDir(holder.team)
    const distToGoal = dir > 0 ? HALF_L - holder.u : holder.u + HALF_L
    if (!holder.gk && distToGoal < 24 && this.rand() > 0.42) {
      const goalU = dir * (HALF_L + 0.85)
      const goalV = (this.rand() - 0.5) * 4.4
      this.pass = {
        from: this.holder,
        to: this.holder,
        t: 0,
        duration: 0.72 + distToGoal * 0.012,
        loft: 1.15 + this.rand() * 0.7,
        shot: true,
        targetU: goalU,
        targetV: goalV,
      }
      return
    }
    const [start, end] = this.teamRange(holder.team)
    let best = this.holder
    let bestScore = -Infinity
    for (let i = start; i < end; i++) {
      if (i === this.holder || this.players[i].gk) continue
      const mate = this.players[i]
      const ahead = (mate.u - holder.u) * dir
      const dist = Math.hypot(mate.u - holder.u, mate.v - holder.v)
      const score = ahead * 1.4 - dist * 0.18 + this.rand() * 4
      if (score > bestScore) {
        bestScore = score
        best = i
      }
    }
    const target = this.players[best]
    const dist = Math.hypot(target.u - holder.u, target.v - holder.v)
    this.pass = {
      from: this.holder,
      to: best,
      t: 0,
      duration: THREE.MathUtils.clamp(dist / 16, 0.45, 1.15),
      loft: dist > 18 ? 0.85 : 0.22,
      shot: false,
      targetU: target.u,
      targetV: target.v,
    }
  }

  private resolveShot(): void {
    if (!this.pass) return
    const shooter = this.players[this.pass.from]
    const scored = Math.abs(this.pass.targetV) < 3.15 && this.rand() > 0.38
    if (scored) {
      if (shooter.team === 0) this.homeScore += 1
      else this.awayScore += 1
      this.wait = 1.6
      this.resetKickoff()
      return
    }
    const gkIndex = shooter.team === 0 ? 11 : 0
    this.holder = gkIndex
    this.ballU = this.players[gkIndex].u
    this.ballV = this.players[gkIndex].v
    this.wait = 1.1
  }

  private updatePlayers(dt: number): void {
    const holder = this.players[this.holder]
    const ballU = this.ballU
    this.players.forEach((player, index) => {
      const dir = this.attackDir(player.team)
      const press = player.team === holder.team ? 1 : -0.55
      let targetU = player.homeU + ballU * 0.18 * press
      let targetV = player.homeV + this.ballV * 0.12
      if (player.gk) {
        targetU = player.homeU
        targetV = THREE.MathUtils.clamp(this.ballV * 0.42, -4.2, 4.2)
      } else if (index === this.holder && !this.pass) {
        targetU = player.u + dir * 1.4
        targetV = player.v + Math.sin(this.clock * 0.7 + index) * 0.4
      } else if (player.team === holder.team) {
        targetU += dir * 3.2
      } else {
        const du = ballU - player.u
        const dv = this.ballV - player.v
        if (Math.hypot(du, dv) < 16) {
          targetU = player.u + du * 0.35
          targetV = player.v + dv * 0.35
        }
      }
      targetU = THREE.MathUtils.clamp(targetU, -HALF_L + 1.2, HALF_L - 1.2)
      targetV = THREE.MathUtils.clamp(targetV, -HALF_W + 1.4, HALF_W - 1.4)
      const du = targetU - player.u
      const dv = targetV - player.v
      const dist = Math.hypot(du, dv)
      if (dist > 0.04) {
        const step = Math.min(dist, player.speed * dt)
        player.u += (du / dist) * step
        player.v += (dv / dist) * step
      }
    })
  }

  private syncMeshes(): void {
    this.players.forEach((player, i) => {
      const world = pitchToWorld(player.u, player.v, 0.09)
      const ahead = pitchToWorld(player.u + this.attackDir(player.team) * 0.4, player.v, 0.09)
      const yaw = Math.atan2(ahead.x - world.x, ahead.z - world.z)
      const bob = Math.abs(Math.sin(this.clock * 8 + i)) * 0.035
      this.dummy.position.set(world.x, 0.86 + bob, world.z)
      this.dummy.rotation.set(0, yaw, 0)
      this.dummy.scale.set(1.12, 1.18, 1.12)
      this.dummy.updateMatrix()
      this.bodies.setMatrixAt(i, this.dummy.matrix)
      this.dummy.position.y = 1.74 + bob
      this.dummy.updateMatrix()
      this.heads.setMatrixAt(i, this.dummy.matrix)
    })
    this.bodies.instanceMatrix.needsUpdate = true
    this.heads.instanceMatrix.needsUpdate = true
    this.ball.position.copy(pitchToWorld(this.ballU, this.ballV, this.ballY))
    this.ball.rotation.x += 0.12
    this.ball.rotation.z += 0.08
  }

  private syncVisible(): void {
    this.root.visible = this.wanted && !this.suppressed
  }

  private publish(force: boolean): void {
    const hud = this.hud()
    const key = `${hud.active}|${hud.homeScore}|${hud.awayScore}|${this.root.visible}`
    if (!force && key === this.lastHud) return
    this.lastHud = key
    this.onHud?.(hud)
  }
}
