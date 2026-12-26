import * as THREE from 'three'
import { HALF_L, pitchToWorld, yawFromPitch } from './frame'
import { PN_BASE, PN_IN, PN_RISE, PN_TREAD } from './world'
import type { SeatRecord } from './world'

export type ReceptionCamera = 'norte' | 'occidente' | 'aerial' | 'seat'

export interface ReceptionPose {
  position: THREE.Vector3
  target: THREE.Vector3
}

interface SmokePuff {
  sprite: THREE.Sprite
  origin: THREE.Vector3
  drift: THREE.Vector3
  age: number
  life: number
  scale: number
  tint: THREE.Color
}

interface Flare {
  core: THREE.Sprite
  halo: THREE.Sprite
  origin: THREE.Vector3
  phase: number
  speed: number
  celeste: boolean
}

interface Banner {
  mesh: THREE.Mesh
  rest: Float32Array
  phase: number
}

interface ConfettiBit {
  u: number
  v: number
  y: number
  spin: number
  fall: number
  sway: number
  phase: number
}

const CELESTE = new THREE.Color(0x38bdf8)
const WHITE = new THREE.Color(0xf4fbff)
const SMOKE_CELESTE = new THREE.Color(0x7dd3fc)
const SMOKE_WHITE = new THREE.Color(0xe8f4fb)

function makeSoftSpriteTexture(inner: string, mid: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
  g.addColorStop(0, inner)
  g.addColorStop(0.28, mid)
  g.addColorStop(0.62, 'rgba(180, 220, 240, 0.12)')
  g.addColorStop(1, 'rgba(160, 210, 230, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function makeFlareTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)
  const g = ctx.createRadialGradient(32, 62, 2, 32, 48, 40)
  g.addColorStop(0, 'rgba(255, 252, 230, 1)')
  g.addColorStop(0.18, 'rgba(255, 214, 120, 0.85)')
  g.addColorStop(0.42, 'rgba(56, 189, 248, 0.45)')
  g.addColorStop(0.72, 'rgba(14, 165, 233, 0.12)')
  g.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 96)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function norteRow(row: number): { u: number; y: number } {
  const t = THREE.MathUtils.clamp(row, 0, 11)
  return {
    u: PN_IN + (t + 0.55) * PN_TREAD,
    y: PN_BASE + t * PN_RISE + 0.55,
  }
}

export function receptionCameraPose(angle: Exclude<ReceptionCamera, 'seat'>, mobile: boolean): ReceptionPose {
  if (angle === 'norte') {
    return {
      position: pitchToWorld(mobile ? 42.8 : 44.5, mobile ? -8 : -6.5, mobile ? 6.2 : 7.1),
      target: pitchToWorld(PN_IN + 3.6, 0.8, 6.4),
    }
  }
  if (angle === 'aerial') {
    return {
      position: pitchToWorld(mobile ? -6 : -12, mobile ? -78 : -96, mobile ? 78 : 92),
      target: pitchToWorld(18, 2, 3),
    }
  }
  return {
    position: pitchToWorld(mobile ? 10 : 6, mobile ? -36 : -42, mobile ? 11 : 13.5),
    target: pitchToWorld(mobile ? 38 : 42, 2, 5.2),
  }
}

export class ReceptionShow {
  readonly root = new THREE.Group()
  private mobile: boolean
  private active = false
  private flaresSmoke = true
  private confettiOn = true
  private time = 0
  private smokeTex: THREE.CanvasTexture
  private flareTex: THREE.CanvasTexture
  private haloTex: THREE.CanvasTexture
  private bannerTex: THREE.CanvasTexture
  private smoke: SmokePuff[] = []
  private flares: Flare[] = []
  private banners: Banner[] = []
  private flashMesh: THREE.InstancedMesh
  private flashDummy = new THREE.Object3D()
  private flashColor = new THREE.Color()
  private flashSeats: Array<{ seat: SeatRecord; phase: number; rate: number }> = []
  private confetti: THREE.InstancedMesh
  private confettiBits: ConfettiBit[] = []
  private confettiDummy = new THREE.Object3D()
  private glowLights: THREE.PointLight[] = []
  private tunnelSpot: THREE.SpotLight
  private tunnelTarget: THREE.Object3D
  private tunnelHalo: THREE.Sprite
  private materials: THREE.Material[] = []
  private geometries: THREE.BufferGeometry[] = []

  constructor(seats: SeatRecord[], mobile: boolean) {
    this.mobile = mobile
    this.root.name = 'recibimiento'
    this.root.visible = false

    this.smokeTex = makeSoftSpriteTexture('rgba(232, 246, 255, 0.72)', 'rgba(125, 211, 252, 0.34)')
    this.flareTex = makeFlareTexture()
    this.haloTex = makeSoftSpriteTexture('rgba(255, 244, 210, 0.95)', 'rgba(56, 189, 248, 0.38)')
    this.bannerTex = this.makeBannerTexture()

    this.buildSmoke()
    this.buildFlares()
    this.buildBanners()
    this.flashMesh = this.buildFlashlights(seats)
    this.confetti = this.buildConfetti()
    this.buildLights()

    this.tunnelTarget = new THREE.Object3D()
    this.tunnelTarget.position.copy(pitchToWorld(8, -8, 1.2))
    this.tunnelSpot = new THREE.SpotLight(0xe8f7ff, 0, 48, Math.PI / 7.5, 0.42, 1.1)
    this.tunnelSpot.position.copy(pitchToWorld(1.2, -36.8, 3.4))
    this.tunnelSpot.target = this.tunnelTarget
    this.tunnelSpot.castShadow = false
    this.tunnelHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.haloTex,
        color: 0xdff6ff,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    )
    this.tunnelHalo.position.copy(this.tunnelSpot.position)
    this.tunnelHalo.scale.set(7.5, 7.5, 1)
    this.materials.push(this.tunnelHalo.material)
    this.root.add(this.tunnelSpot, this.tunnelTarget, this.tunnelHalo)
  }

  isActive(): boolean {
    return this.active
  }

  setActive(on: boolean): void {
    this.active = on
    this.root.visible = on
    this.applyVisibility()
    if (!on) {
      this.glowLights.forEach((light) => {
        light.intensity = 0
      })
      this.tunnelSpot.intensity = 0
      const halo = this.tunnelHalo.material as THREE.SpriteMaterial
      halo.opacity = 0
    }
  }

  setFlaresSmoke(on: boolean): void {
    this.flaresSmoke = on
    this.applyVisibility()
  }

  setConfetti(on: boolean): void {
    this.confettiOn = on
    this.applyVisibility()
  }

  floodShimmer(): number {
    if (!this.active) return 1
    return 1 + Math.sin(this.time * 2.4) * 0.045 + Math.sin(this.time * 7.1) * 0.018
  }

  update(dt: number, nightMix: number): void {
    if (!this.active) return
    this.time += dt
    const glow = THREE.MathUtils.clamp(nightMix, 0.15, 1)

    if (this.flaresSmoke) {
      this.updateSmoke(dt, glow)
      this.updateFlares(glow)
      this.updateBanners()
      this.updateFlashlights()
    }
    if (this.confettiOn) this.updateConfetti(dt)

    const tunnelPulse = 0.72 + Math.sin(this.time * 3.1) * 0.18 + Math.sin(this.time * 8.4) * 0.06
    this.tunnelSpot.intensity = glow * 18 * tunnelPulse
    const halo = this.tunnelHalo.material as THREE.SpriteMaterial
    halo.opacity = glow * 0.55 * tunnelPulse
  }

  dispose(): void {
    this.setActive(false)
    this.smokeTex.dispose()
    this.flareTex.dispose()
    this.haloTex.dispose()
    this.bannerTex.dispose()
    this.materials.forEach((material) => material.dispose())
    this.geometries.forEach((geometry) => geometry.dispose())
    this.root.removeFromParent()
  }

  private applyVisibility(): void {
    const showFx = this.active && this.flaresSmoke
    this.smoke.forEach((puff) => {
      puff.sprite.visible = showFx
    })
    this.flares.forEach((flare) => {
      flare.core.visible = showFx
      flare.halo.visible = showFx
    })
    this.banners.forEach((banner) => {
      banner.mesh.visible = showFx
    })
    this.flashMesh.visible = showFx
    this.glowLights.forEach((light) => {
      light.visible = showFx
    })
    this.confetti.visible = this.active && this.confettiOn
    this.tunnelSpot.visible = this.active
    this.tunnelHalo.visible = this.active
  }

  private buildSmoke(): void {
    const count = this.mobile ? 22 : 34
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: i % 2 === 0 ? SMOKE_CELESTE : SMOKE_WHITE,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.55,
      })
      this.materials.push(mat)
      const sprite = new THREE.Sprite(mat)
      const puff: SmokePuff = {
        sprite,
        origin: new THREE.Vector3(),
        drift: new THREE.Vector3(),
        age: Math.random() * 6,
        life: 5.4 + Math.random() * 3.2,
        scale: 6.2 + Math.random() * 5.4,
        tint: i % 2 === 0 ? SMOKE_CELESTE.clone() : SMOKE_WHITE.clone(),
      }
      this.resetSmoke(puff, true)
      this.smoke.push(puff)
      this.root.add(sprite)
    }
  }

  private resetSmoke(puff: SmokePuff, scatter: boolean): void {
    const behindGoal = Math.random() < 0.28
    const row = behindGoal ? 0 : Math.floor(Math.random() * 8)
    const stand = norteRow(row)
    const u = behindGoal ? HALF_L + 1.4 + Math.random() * 3.2 : stand.u + Math.random() * 2.4
    const v = (Math.random() - 0.5) * (behindGoal ? 16 : 22)
    const y = behindGoal ? 1.4 + Math.random() * 1.2 : stand.y + Math.random() * 1.4
    puff.origin.copy(pitchToWorld(u, v, y))
    puff.drift.set((Math.random() - 0.5) * 0.35, 0.55 + Math.random() * 0.45, (Math.random() - 0.5) * 0.35)
    puff.age = scatter ? Math.random() * puff.life : 0
    puff.life = 5.2 + Math.random() * 3.4
    puff.scale = 6.4 + Math.random() * 5.8
    puff.sprite.position.copy(puff.origin)
  }

  private updateSmoke(dt: number, glow: number): void {
    this.smoke.forEach((puff) => {
      puff.age += dt
      if (puff.age >= puff.life) this.resetSmoke(puff, false)
      const t = puff.age / puff.life
      puff.sprite.position.copy(puff.origin).addScaledVector(puff.drift, puff.age)
      puff.sprite.position.y += Math.sin(this.time * 0.7 + puff.origin.x) * 0.08
      const size = puff.scale * (0.7 + t * 1.25)
      puff.sprite.scale.set(size, size * 1.28, 1)
      const mat = puff.sprite.material as THREE.SpriteMaterial
      mat.color.copy(puff.tint)
      mat.opacity = glow * (t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84) * 0.7
    })
  }

  private buildFlares(): void {
    const count = this.mobile ? 10 : 16
    for (let i = 0; i < count; i++) {
      const row = i % 6
      const stand = norteRow(row)
      const v = -11 + (i / Math.max(1, count - 1)) * 22 + ((i * 1.7) % 1.4) - 0.7
      const origin = pitchToWorld(stand.u - 0.35, v, stand.y + 1.05)
      const celeste = i % 2 === 0
      const coreMat = new THREE.SpriteMaterial({
        map: this.flareTex,
        color: celeste ? 0x9ae6ff : 0xfff4d2,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.9,
      })
      const haloMat = new THREE.SpriteMaterial({
        map: this.haloTex,
        color: celeste ? 0x38bdf8 : 0xffe7a8,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.45,
      })
      this.materials.push(coreMat, haloMat)
      const core = new THREE.Sprite(coreMat)
      const halo = new THREE.Sprite(haloMat)
      core.position.copy(origin)
      halo.position.copy(origin)
      core.scale.set(1.7, 2.5, 1)
      halo.scale.set(5.2, 5.2, 1)
      this.root.add(core, halo)
      this.flares.push({
        core,
        halo,
        origin,
        phase: Math.random() * Math.PI * 2,
        speed: 2.1 + Math.random() * 1.6,
        celeste,
      })
    }
  }

  private updateFlares(glow: number): void {
    this.flares.forEach((flare, i) => {
      const pulse = 0.62 + Math.sin(this.time * flare.speed + flare.phase) * 0.28
      const flicker = 0.88 + Math.sin(this.time * 11 + i) * 0.12
      flare.core.position.copy(flare.origin)
      flare.core.position.y += Math.sin(this.time * 1.4 + flare.phase) * 0.06
      flare.halo.position.copy(flare.core.position)
      const coreMat = flare.core.material as THREE.SpriteMaterial
      const haloMat = flare.halo.material as THREE.SpriteMaterial
      coreMat.opacity = glow * pulse * flicker
      haloMat.opacity = glow * pulse * 0.62
      const s = 1.12 + pulse * 0.34
      flare.core.scale.set(1.55 * s, 2.35 * s, 1)
      flare.halo.scale.set(4.8 * s, 4.8 * s, 1)
    })
    this.glowLights.forEach((light, i) => {
      const pulse = 0.7 + Math.sin(this.time * 2.6 + i * 1.3) * 0.3
      light.intensity = glow * (this.mobile ? 7.5 : 11) * pulse
    })
  }

  private makeBannerTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) return new THREE.CanvasTexture(canvas)
    ctx.fillStyle = '#00a8e8'
    ctx.fillRect(0, 0, 256, 128)
    ctx.fillStyle = '#f4fbff'
    ctx.fillRect(0, 48, 256, 32)
    ctx.fillStyle = '#0077a8'
    ctx.font = 'bold 28px Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('FUERZA CRISTAL', 128, 64)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.needsUpdate = true
    return tex
  }

  private buildBanners(): void {
    const count = this.mobile ? 4 : 6
    const geo = new THREE.PlaneGeometry(2.4, 1.15, 10, 4)
    this.geometries.push(geo)
    for (let i = 0; i < count; i++) {
      const white = i % 2 === 1
      const mat = new THREE.MeshStandardMaterial({
        map: white ? null : this.bannerTex,
        color: white ? 0xf4fbff : 0xffffff,
        emissive: white ? 0x9ad8f0 : 0x0a4d6e,
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
        roughness: 0.55,
      })
      this.materials.push(mat)
      const mesh = new THREE.Mesh(geo.clone(), mat)
      this.geometries.push(mesh.geometry)
      const row = 3 + (i % 4)
      const stand = norteRow(row)
      const v = -10 + i * 4.1
      mesh.position.copy(pitchToWorld(stand.u + 0.4, v, stand.y + 1.55))
      mesh.rotation.y = yawFromPitch() + Math.PI
      const rest = Float32Array.from(mesh.geometry.attributes.position.array as Float32Array)
      this.banners.push({ mesh, rest, phase: i * 0.85 })
      this.root.add(mesh)
    }
  }

  private updateBanners(): void {
    this.banners.forEach((banner) => {
      const pos = banner.mesh.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const x = banner.rest[i * 3]
        const y = banner.rest[i * 3 + 1]
        const wave = Math.sin(this.time * 3.4 + x * 2.2 + banner.phase) * 0.12 * (x + 1.2)
        pos.setXYZ(i, x, y, wave)
      }
      pos.needsUpdate = true
      banner.mesh.rotation.z = Math.sin(this.time * 1.5 + banner.phase) * 0.08
    })
  }

  private buildFlashlights(seats: SeatRecord[]): THREE.InstancedMesh {
    const pool = seats.filter((seat) => seat.tribuna === 'Occidente' || seat.tribuna === 'Oriente')
    const stride = this.mobile ? 5 : 3
    const chosen = pool.filter((_, i) => i % stride === 0)
    const geo = new THREE.SphereGeometry(0.12, 6, 6)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    this.geometries.push(geo)
    this.materials.push(mat)
    const mesh = new THREE.InstancedMesh(geo, mat, chosen.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    chosen.forEach((seat, i) => {
      this.flashDummy.position.copy(seat.position).add(new THREE.Vector3(0, 1.05, 0))
      this.flashDummy.scale.setScalar(0.2)
      this.flashDummy.updateMatrix()
      mesh.setMatrixAt(i, this.flashDummy.matrix)
      mesh.setColorAt(i, WHITE)
      this.flashSeats.push({
        seat,
        phase: Math.random() * Math.PI * 2,
        rate: 3.4 + Math.random() * 5.2,
      })
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    this.root.add(mesh)
    return mesh
  }

  private updateFlashlights(): void {
    this.flashSeats.forEach((item, i) => {
      const twinkle = Math.max(0, Math.sin(this.time * item.rate + item.phase))
      const on = twinkle > 0.72
      const scale = on ? 1.45 + twinkle * 0.9 : 0.12
      this.flashDummy.position.copy(item.seat.position).add(new THREE.Vector3(0, 1.08, 0))
      this.flashDummy.scale.setScalar(scale)
      this.flashDummy.updateMatrix()
      this.flashMesh.setMatrixAt(i, this.flashDummy.matrix)
      this.flashColor.copy(i % 3 === 0 ? CELESTE : WHITE).multiplyScalar(on ? 1 : 0.05)
      this.flashMesh.setColorAt(i, this.flashColor)
    })
    this.flashMesh.instanceMatrix.needsUpdate = true
    if (this.flashMesh.instanceColor) this.flashMesh.instanceColor.needsUpdate = true
  }

  private buildConfetti(): THREE.InstancedMesh {
    const count = this.mobile ? 120 : 220
    const geo = new THREE.PlaneGeometry(0.42, 0.24)
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
    this.geometries.push(geo)
    this.materials.push(mat)
    const mesh = new THREE.InstancedMesh(geo, mat, count)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < count; i++) {
      const bit: ConfettiBit = {
        u: -8 + Math.random() * (HALF_L + 18),
        v: (Math.random() - 0.5) * 48,
        y: 4 + Math.random() * 16,
        spin: (Math.random() - 0.5) * 4,
        fall: 0.55 + Math.random() * 0.7,
        sway: 0.4 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
      }
      this.confettiBits.push(bit)
      mesh.setColorAt(i, i % 2 === 0 ? CELESTE : WHITE)
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    this.root.add(mesh)
    return mesh
  }

  private updateConfetti(dt: number): void {
    this.confettiBits.forEach((bit, i) => {
      bit.y -= bit.fall * dt
      bit.phase += dt * bit.sway
      if (bit.y < 0.35) {
        bit.y = 12 + Math.random() * 8
        bit.u = -6 + Math.random() * (HALF_L + 16)
        bit.v = (Math.random() - 0.5) * 50
      }
      const u = bit.u + Math.sin(bit.phase) * 0.55
      const v = bit.v + Math.cos(bit.phase * 0.8) * 0.4
      this.confettiDummy.position.copy(pitchToWorld(u, v, bit.y))
      this.confettiDummy.rotation.set(bit.phase, bit.phase * 0.7 + bit.spin, bit.phase * 0.4)
      this.confettiDummy.updateMatrix()
      this.confetti.setMatrixAt(i, this.confettiDummy.matrix)
    })
    this.confetti.instanceMatrix.needsUpdate = true
  }

  private buildLights(): void {
    const spots = this.mobile ? 2 : 3
    for (let i = 0; i < spots; i++) {
      const row = 1 + i * 2
      const stand = norteRow(row)
      const light = new THREE.PointLight(i % 2 === 0 ? 0x7dd3fc : 0xffe7b0, 0, 22, 1.6)
      light.position.copy(pitchToWorld(stand.u - 0.4, -6 + i * 6, stand.y + 1.4))
      this.glowLights.push(light)
      this.root.add(light)
    }
  }
}
