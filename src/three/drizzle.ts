import * as THREE from 'three'

const VOLUME = { x: 92, y: 46, z: 92 }

export class GaruaDrizzle {
  readonly points: THREE.Points
  private positions: Float32Array
  private velocities: Float32Array
  private count: number
  private material: THREE.PointsMaterial
  private geometry: THREE.BufferGeometry
  private intensity = 0

  constructor(mobile: boolean) {
    this.count = mobile ? 380 : 820
    this.positions = new Float32Array(this.count * 3)
    this.velocities = new Float32Array(this.count)
    for (let i = 0; i < this.count; i++) this.spawn(i, true)

    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.material = new THREE.PointsMaterial({
      color: 0xd5e4ee,
      size: mobile ? 0.18 : 0.14,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
      fog: true,
    })
    this.points = new THREE.Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.visible = false
    this.points.renderOrder = 3
    this.points.name = 'GaruaDrizzle'
  }

  setIntensity(value: number): void {
    this.intensity = THREE.MathUtils.clamp(value, 0, 1)
    this.material.opacity = this.intensity * 0.42
    this.points.visible = this.intensity > 0.03
  }

  update(dt: number, night: boolean): void {
    if (!this.points.visible) return
    this.material.color.set(night ? 0x9eb4c4 : 0xd7e6ef)
    this.material.opacity = this.intensity * (night ? 0.28 : 0.42)
    const drift = 1.15
    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3
      this.positions[i3] += drift * dt
      this.positions[i3 + 1] -= this.velocities[i] * dt
      this.positions[i3 + 2] += drift * 0.35 * dt
      if (
        this.positions[i3 + 1] < 0.2
        || this.positions[i3] > VOLUME.x
        || this.positions[i3 + 2] > VOLUME.z
      ) {
        this.spawn(i, false)
      }
    }
    const attr = this.geometry.getAttribute('position')
    attr.needsUpdate = true
  }

  dispose(): void {
    this.geometry.dispose()
    this.material.dispose()
  }

  private spawn(index: number, scatterY: boolean): void {
    const i3 = index * 3
    this.positions[i3] = (Math.random() - 0.5) * VOLUME.x * 2
    this.positions[i3 + 1] = scatterY ? 2 + Math.random() * VOLUME.y : VOLUME.y * (0.72 + Math.random() * 0.28)
    this.positions[i3 + 2] = (Math.random() - 0.5) * VOLUME.z * 2
    this.velocities[index] = 7.5 + Math.random() * 5.5
  }
}
