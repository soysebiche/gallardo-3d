import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { POIS, SPONSORS, type Poi } from '../data/catalog'
import { limaDate, sampleSun, type SunStatus } from '../lib/sun'
import { HALF_L, HALF_W, pitchToWorld, worldToPitch, yawFromPitch } from './frame'
import { loadStadiumModel } from './model'
import { ledSponsorTexture } from './textures'
import { buildWorld, type SeatRecord, type WorldHandles } from './world'

export type LightPreset = 'dia' | 'tarde' | 'atardecer' | 'noche'
export type ViewMode = '3d' | '2d'

export interface CameraPose {
  position: THREE.Vector3
  target: THREE.Vector3
}

export interface EngineHud {
  heading: number
  mode: ViewMode
  firstPerson: boolean
}

export interface GallardoEngineOptions {
  canvas: HTMLCanvasElement
  onHeading: (heading: number) => void
  onPins: (pins: Array<{ id: string; x: number; y: number; visible: boolean }>) => void
  onProgress?: (ratio: number) => void
  onReady?: () => void
  onError?: (message: string) => void
}

interface FlyState {
  fromPos: THREE.Vector3
  fromTarget: THREE.Vector3
  toPos: THREE.Vector3
  toTarget: THREE.Vector3
  start: number
  duration: number
}

const PRESET_MINUTES: Record<LightPreset, number | 'sunset'> = {
  dia: 12 * 60 + 20,
  tarde: 16 * 60,
  atardecer: 'sunset',
  noche: 20 * 60 + 10,
}

export class GallardoEngine {
  readonly seats: SeatRecord[]
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera: THREE.PerspectiveCamera
  private ortho: THREE.OrthographicCamera
  private controls: OrbitControls
  private world: WorldHandles
  private sun = new THREE.DirectionalLight(0xfff1d2, 2.4)
  private hemi = new THREE.HemisphereLight(0xbfe9ff, 0x6b7c59, 0.85)
  private ambient = new THREE.AmbientLight(0xffffff, 0.18)
  private floods: THREE.SpotLight[] = []
  private sky: THREE.Mesh
  private skyUniforms: { top: { value: THREE.Color }; bottom: { value: THREE.Color }; offset: { value: number } }
  private raycaster = new THREE.Raycaster()
  private clock = new THREE.Clock()
  private raf = 0
  private disposed = false
  private fly: FlyState | null = null
  private mode: ViewMode = '3d'
  private firstPerson = false
  private keys = new Set<string>()
  private yaw = 0
  private pitch = 0
  private dragging = false
  private lastPointer = { x: 0, y: 0 }
  private joystick = { x: 0, y: 0 }
  private pinsVisible = true
  private dateIso: string
  private minutes: number
  private preset: LightPreset = 'tarde'
  private nightMix = 0
  private targetNight = 0
  private onHeading: (heading: number) => void
  private onPins: GallardoEngineOptions['onPins']
  private canvas: HTMLCanvasElement
  private lookTarget = new THREE.Vector3()
  private ledPhase = 0
  private ledClock = 0
  private modelReady = false
  private onProgress?: (ratio: number) => void
  private onReady?: () => void
  private onError?: (message: string) => void

  constructor(options: GallardoEngineOptions, dateIso: string, minutes: number) {
    this.canvas = options.canvas
    this.onHeading = options.onHeading
    this.onPins = options.onPins
    this.onProgress = options.onProgress
    this.onReady = options.onReady
    this.onError = options.onError
    this.dateIso = dateIso
    this.minutes = minutes

    this.renderer = new THREE.WebGLRenderer({ canvas: options.canvas, antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.05

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 2200)
    this.ortho = new THREE.OrthographicCamera(-120, 120, 120, -120, 0.1, 800)
    this.camera.position.copy(pitchToWorld(-70, -175, 118))
    this.lookTarget.set(0, 4, 0)

    this.controls = new OrbitControls(this.camera, options.canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.06
    this.controls.maxPolarAngle = Math.PI * 0.49
    this.controls.minDistance = 8
    this.controls.maxDistance = 420
    this.controls.enablePan = true
    this.controls.screenSpacePanning = true
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    this.controls.target.copy(this.lookTarget)
    options.canvas.style.touchAction = 'none'

    this.world = buildWorld()
    this.seats = this.world.seats
    this.scene.add(this.world.root)
    this.scene.fog = new THREE.Fog(0xd3e0e6, 220, 980)
    this.onProgress?.(0.04)
    void this.loadModel()

    this.skyUniforms = {
      top: { value: new THREE.Color('#4aa3d8') },
      bottom: { value: new THREE.Color('#d7eef8') },
      offset: { value: 0.2 },
    }
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.skyUniforms,
        vertexShader: `
          varying vec3 vPos;
          void main() {
            vPos = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vPos;
          uniform vec3 top;
          uniform vec3 bottom;
          uniform float offset;
          void main() {
            float h = normalize(vPos).y;
            float t = smoothstep(-0.15, 0.65, h + offset);
            gl_FragColor = vec4(mix(bottom, top, t), 1.0);
          }
        `,
      }),
    )
    this.scene.add(this.sky)

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.camera.near = 10
    this.sun.shadow.camera.far = 420
    this.sun.shadow.camera.left = -160
    this.sun.shadow.camera.right = 160
    this.sun.shadow.camera.top = 160
    this.sun.shadow.camera.bottom = -160
    this.sun.shadow.bias = -0.00025
    this.scene.add(this.sun, this.sun.target, this.hemi, this.ambient)

    this.world.floodPositions.forEach((pos) => {
      const spot = new THREE.SpotLight(0xfff6dd, 0, 220, Math.PI / 4.2, 0.45, 1.0)
      spot.position.copy(pos)
      spot.target.position.set(0, 0, 0)
      spot.castShadow = false
      this.scene.add(spot, spot.target)
      this.floods.push(spot)
    })

    this.bind()
    this.resize()
    this.applySun(true)
    this.loop()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.controls.dispose()
    this.renderer.dispose()
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
  }

  setPinsVisible(visible: boolean): void {
    this.pinsVisible = visible
  }

  setMatchday(on: boolean): void {
    this.world.crowd.visible = on
  }

  isMatchday(): boolean {
    return this.world.crowd.visible
  }

  setJoystick(x: number, y: number): void {
    this.joystick.x = x
    this.joystick.y = y
  }

  setPreset(preset: LightPreset): void {
    this.preset = preset
    if (preset === 'atardecer') {
      this.minutes = this.sunsetMinutes()
    } else {
      const value = PRESET_MINUTES[preset]
      this.minutes = typeof value === 'number' ? value : this.minutes
    }
    this.applySun(false)
  }

  setDateTime(dateIso: string, minutes: number, preset?: LightPreset): void {
    this.dateIso = dateIso
    this.minutes = minutes
    if (preset) this.preset = preset
    else this.preset = this.inferPreset(minutes)
    this.applySun(false)
  }

  getDateTime(): { dateIso: string; minutes: number; preset: LightPreset } {
    return { dateIso: this.dateIso, minutes: this.minutes, preset: this.preset }
  }

  getCameraToken(): string {
    const p = this.camera.position
    const t = this.controls.target
    return [p.x, p.y, p.z, t.x, t.y, t.z].map((n) => n.toFixed(2)).join(',')
  }

  restoreCamera(token: string): void {
    const n = token.split(',').map(Number)
    if (n.length !== 6 || n.some((v) => !Number.isFinite(v))) return
    this.exitFirstPerson()
    this.camera.position.set(n[0], n[1], n[2])
    this.controls.target.set(n[3], n[4], n[5])
    this.controls.update()
  }

  flyToPose(position: THREE.Vector3, target: THREE.Vector3, duration = 1.35): void {
    this.exitFirstPerson()
    if (this.mode === '2d') this.setViewMode('3d')
    this.controls.enabled = false
    this.fly = {
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: position.clone(),
      toTarget: target.clone(),
      start: performance.now(),
      duration,
    }
  }

  flyToPoi(poi: Poi): void {
    this.flyToPose(pitchToWorld(poi.u, poi.v, poi.y), pitchToWorld(poi.lookU, poi.lookV, poi.lookY))
  }

  flyToSeat(seat: SeatRecord): void {
    const target = new THREE.Vector3(0, 1.2, 0)
    this.flyToPose(seat.eye.clone(), target, 1.5)
  }

  enterFirstPerson(from?: THREE.Vector3, lookAt?: THREE.Vector3): void {
    if (this.mode === '2d') this.setViewMode('3d')
    this.fly = null
    this.firstPerson = true
    this.controls.enabled = false
    const start = from?.clone() ?? pitchToWorld(0, -94, 1.7)
    const local = worldToPitch(start.x, start.z)
    start.y = Math.max(start.y, this.walkHeight(local.u, local.v))
    this.camera.position.copy(start)
    const target = lookAt ?? new THREE.Vector3(0, 1.6, 0)
    const dir = target.clone().sub(start).normalize()
    this.yaw = Math.atan2(dir.x, dir.z)
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9))
    this.applyFirstPersonLook()
    this.syncInteriorView()
  }

  teleportFirstPerson(u: number, v: number, lookU: number, lookV: number, lookY = 1.6): void {
    this.enterFirstPerson(pitchToWorld(u, v, 1.7), pitchToWorld(lookU, lookV, lookY))
  }

  isInsideBowl(): boolean {
    const { u, v } = worldToPitch(this.camera.position.x, this.camera.position.z)
    return Math.abs(u) < HALF_L + 22 && Math.abs(v) < HALF_W + 24
  }

  exitFirstPerson(): void {
    if (!this.firstPerson) return
    this.firstPerson = false
    this.controls.enabled = this.mode === '3d'
    this.controls.target.copy(this.camera.position).add(this.forward().multiplyScalar(18))
    this.controls.target.y = Math.max(1, this.controls.target.y)
    this.world.interiors.visible = false
    this.world.interiorBlockers.forEach((obj) => {
      obj.visible = true
    })
  }

  isFirstPerson(): boolean {
    return this.firstPerson
  }

  setViewMode(mode: ViewMode): void {
    this.mode = mode
    if (mode === '2d') {
      this.exitFirstPerson()
      this.controls.enabled = false
      this.ortho.position.set(0, 220, 0.01)
      this.ortho.up.set(0, 0, -1)
      this.ortho.lookAt(0, 0, 0)
      this.ortho.zoom = 1
      this.ortho.updateProjectionMatrix()
    } else {
      this.controls.enabled = !this.firstPerson
    }
  }

  getViewMode(): ViewMode {
    return this.mode
  }

  zoomBy(factor: number): void {
    if (this.mode === '2d') {
      this.ortho.zoom = THREE.MathUtils.clamp(this.ortho.zoom * factor, 0.45, 3.2)
      this.ortho.updateProjectionMatrix()
      return
    }
    if (this.firstPerson) return
    const offset = this.camera.position.clone().sub(this.controls.target)
    offset.multiplyScalar(factor > 1 ? 0.86 : 1.16)
    this.camera.position.copy(this.controls.target).add(offset)
  }

  orbitBy(dx: number, dy: number): void {
    if (this.mode !== '3d' || this.firstPerson) return
    const offset = this.camera.position.clone().sub(this.controls.target)
    const spherical = new THREE.Spherical().setFromVector3(offset)
    spherical.theta -= dx
    spherical.phi = THREE.MathUtils.clamp(spherical.phi + dy, 0.12, Math.PI * 0.48)
    offset.setFromSpherical(spherical)
    this.camera.position.copy(this.controls.target).add(offset)
  }

  highlightSeat(seat: SeatRecord | null): void {
    this.world.highlight.visible = Boolean(seat)
    if (seat) this.world.highlight.position.copy(seat.position).add(new THREE.Vector3(0, 0.15, 0))
  }

  sunStatusAt(point: THREE.Vector3, dateIso = this.dateIso, minutes = this.minutes): SunStatus {
    const sun = sampleSun(limaDate(dateIso, minutes))
    if (!sun.aboveHorizon) return 'noche'
    const offsets = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.35, 0, 0),
      new THREE.Vector3(-0.35, 0, 0),
      new THREE.Vector3(0, 0, 0.35),
      new THREE.Vector3(0, 0.25, 0),
    ]
    let blocked = 0
    for (const offset of offsets) {
      const origin = point.clone().add(offset)
      origin.y += 0.35
      this.raycaster.set(origin, sun.direction)
      this.raycaster.far = 220
      const hits = this.raycaster.intersectObjects(this.world.occluders, false)
      if (hits.length > 0) blocked++
    }
    if (blocked === 0) return 'directo'
    if (blocked === offsets.length) return 'sombra'
    return 'parcial'
  }

  hourlyStatuses(point: THREE.Vector3, dateIso: string, startHour = 10, endHour = 19): Array<{ minutes: number; status: SunStatus }> {
    const rows: Array<{ minutes: number; status: SunStatus }> = []
    for (let minutes = startHour * 60; minutes <= endHour * 60; minutes += 20) {
      rows.push({ minutes, status: this.sunStatusAt(point, dateIso, minutes) })
    }
    return rows
  }

  findSeat(sectorId: string, fila: number, asiento: number): SeatRecord | undefined {
    return this.seats.find((s) => s.sectorId === sectorId && s.fila === fila && s.asiento === asiento)
  }

  private sunsetMinutes(): number {
    // Aproximación estable: el preset Atardecer usa la hora de puesta calculada.
    const sample = limaDate(this.dateIso, 12 * 60)
    const sun = sampleSun(sample)
    void sun
    // Recorre la tarde hasta cruzar el horizonte.
    for (let m = 17 * 60; m <= 19 * 60 + 30; m += 2) {
      if (!sampleSun(limaDate(this.dateIso, m)).aboveHorizon) return Math.max(17 * 60, m - 18)
    }
    return 18 * 60 + 20
  }

  private inferPreset(minutes: number): LightPreset {
    if (minutes < 14 * 60) return 'dia'
    if (minutes < 17 * 60 + 20) return 'tarde'
    if (minutes < 19 * 60) return 'atardecer'
    return 'noche'
  }

  private applySun(immediate: boolean): void {
    const sun = sampleSun(limaDate(this.dateIso, this.minutes))
    const night = this.preset === 'noche' || !sun.aboveHorizon
    this.targetNight = night ? 1 : 0
    if (immediate) this.nightMix = this.targetNight

    const dir = sun.direction.clone()
    if (!sun.aboveHorizon) dir.set(0.2, 0.15, 0.3).normalize()
    this.sun.position.copy(dir.multiplyScalar(180))
    this.sun.target.position.set(0, 0, 0)

    const alt = THREE.MathUtils.clamp(sun.altitude, 0, 1.2)
    if (this.preset === 'atardecer' || (sun.aboveHorizon && sun.altitude < 0.18)) {
      this.sun.color.set('#ffb077')
      this.sun.intensity = 1.7
      this.skyUniforms.top.value.set('#3d4f86')
      this.skyUniforms.bottom.value.set('#f0a27a')
      this.hemi.color.set('#f0b089')
      this.scene.fog = new THREE.Fog(0xe7b193, 180, 860)
    } else if (this.preset === 'dia') {
      this.sun.color.set('#fff6e4')
      this.sun.intensity = 2.6
      this.skyUniforms.top.value.set('#3d9ad4')
      this.skyUniforms.bottom.value.set('#d5eaf4')
      this.hemi.color.set('#c9ecff')
      this.scene.fog = new THREE.Fog(0xd4e4ea, 240, 1040)
    } else {
      this.sun.color.set('#ffe2b8')
      this.sun.intensity = 2.1
      this.skyUniforms.top.value.set('#4f93c4')
      this.skyUniforms.bottom.value.set('#e4eef2')
      this.hemi.color.set('#d7ecf8')
      this.scene.fog = new THREE.Fog(0xd9e2e4, 220, 980)
    }
    this.hemi.intensity = 0.85
    this.ambient.intensity = 0.18
    this.sun.intensity *= 0.35 + alt
    if (night) {
      this.sun.intensity = 0.08
      this.sun.color.set('#8ea4c8')
      this.skyUniforms.top.value.set('#071525')
      this.skyUniforms.bottom.value.set('#16324a')
      this.hemi.intensity = 0.55
      this.hemi.color.set('#8fb4d4')
      this.hemi.groundColor.set('#1a2420')
      this.ambient.intensity = 0.28
      this.scene.fog = new THREE.Fog(0x0b1a28, 140, 760)
    }
    this.syncScoreboardGlow(night)
  }

  private async loadModel(): Promise<void> {
    try {
      const model = await loadStadiumModel((ratio) => {
        if (!this.disposed) this.onProgress?.(0.08 + ratio * 0.9)
      })
      if (this.disposed) return
      this.world.attachModel(model.root)
      this.world.occluders.push(...model.occluders)
      this.world.interiorBlockers.push(...model.interiorBlockers)
      this.world.scoreboard = model.scoreboard
      this.modelReady = true
      this.syncScoreboardGlow(this.preset === 'noche')
      this.onProgress?.(1)
      this.onReady?.()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo cargar el modelo 3D'
      this.onError?.(message)
    }
  }

  private syncScoreboardGlow(night: boolean): void {
    const board = this.world.scoreboard
    if (!board) return
    if (night) board.emissiveIntensity = 1.55
    else if (this.preset === 'atardecer') board.emissiveIntensity = 1.15
    else if (this.preset === 'tarde') board.emissiveIntensity = 0.95
    else board.emissiveIntensity = 0.72
  }

  isModelReady(): boolean {
    return this.modelReady
  }

  private bind(): void {
    window.addEventListener('resize', this.resize)
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
  }

  private resize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    const aspect = w / Math.max(h, 1)
    const span = 150
    this.ortho.left = -span * aspect
    this.ortho.right = span * aspect
    this.ortho.top = span
    this.ortho.bottom = -span
    this.ortho.updateProjectionMatrix()
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    this.keys.add(event.key.toLowerCase())
  }

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase())
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (!this.firstPerson) return
    this.dragging = true
    this.lastPointer = { x: event.clientX, y: event.clientY }
    this.canvas.setPointerCapture?.(event.pointerId)
  }

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.firstPerson || !this.dragging) return
    const dx = event.clientX - this.lastPointer.x
    const dy = event.clientY - this.lastPointer.y
    this.lastPointer = { x: event.clientX, y: event.clientY }
    this.yaw -= dx * 0.005
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.2, 1.2)
  }

  private onPointerUp = (): void => {
    this.dragging = false
  }

  private forward(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))
  }

  private applyFirstPersonLook(): void {
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    )
    this.camera.lookAt(this.camera.position.clone().add(dir))
  }

  private walk(dt: number): void {
    if (!this.firstPerson) return
    const speed = 7.5
    let ix = this.joystick.x
    let iy = this.joystick.y
    if (this.keys.has('w') || this.keys.has('arrowup')) iy += 1
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy -= 1
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1
    const len = Math.hypot(ix, iy)
    if (len > 1) {
      ix /= len
      iy /= len
    }
    const forward = this.forward()
    const right = new THREE.Vector3(forward.z, 0, -forward.x)
    const next = this.camera.position.clone()
    next.addScaledVector(forward, iy * speed * dt)
    next.addScaledVector(right, ix * speed * dt)
    const local = worldToPitch(next.x, next.z)
    next.y = this.walkHeight(local.u, local.v)
    if (this.canWalk(next)) this.camera.position.copy(next)
    else {
      const slideU = this.camera.position.clone()
      const slideV = this.camera.position.clone()
      const onlyU = worldToPitch(next.x, this.camera.position.z)
      const onlyV = worldToPitch(this.camera.position.x, next.z)
      slideU.x = next.x
      slideU.y = this.walkHeight(onlyU.u, onlyU.v)
      slideV.z = next.z
      slideV.y = this.walkHeight(onlyV.u, onlyV.v)
      if (this.canWalk(slideU)) this.camera.position.copy(slideU)
      else if (this.canWalk(slideV)) this.camera.position.copy(slideV)
    }
    this.applyFirstPersonLook()
    this.syncInteriorView()
  }

  private inApproxInterior(u: number, v: number): boolean {
    const inTunnel = Math.abs(u) < 1.85 && v < -39.2 && v > -58.4
    const inLocker = Math.abs(u) < 6.5 && v < -59.4 && v > -68.6
    return inTunnel || inLocker
  }

  private syncInteriorView(): void {
    const { u, v } = worldToPitch(this.camera.position.x, this.camera.position.z)
    const inside = this.firstPerson && this.inApproxInterior(u, v)
    this.world.interiors.visible = inside
    this.world.interiorBlockers.forEach((obj) => {
      obj.visible = !inside
    })
  }

  private walkHeight(u: number, v: number): number {
    if (this.inApproxInterior(u, v)) return 1.7
    if (v < -40.8 && v > -54.7 && Math.abs(u) < 52) {
      const t = THREE.MathUtils.clamp((-40.8 - v) / 13.76, 0, 1)
      return 1.72 + t * 5.5
    }
    if (v > 40.6 && v < 52.0 && Math.abs(u) < 52) {
      const t = THREE.MathUtils.clamp((v - 40.6) / 11.18, 0, 1)
      return 1.68 + t * 4.1
    }
    if (u > HALF_L + 4.6 && u < HALF_L + 15.2 && Math.abs(v) < 31) {
      const t = THREE.MathUtils.clamp((u - (HALF_L + 4.6)) / 10.4, 0, 1)
      return 1.7 + t * 4.0
    }
    return 1.65
  }

  private canWalk(pos: THREE.Vector3): boolean {
    const { u, v } = worldToPitch(pos.x, pos.z)
    if (Math.hypot(pos.x, pos.z) > 128) return false
    if (pos.y < 1.5) return false
    if (u < -(HALF_L + 2.6)) return false
    const orienteGate = Math.abs(u) < 4.2 && v > 53.2 && v < 60
    const norteGate = Math.abs(v) < 4.2 && u > HALF_L + 16.2 && u < HALF_L + 22
    if (v > 53.6 && !orienteGate) return false
    if (u > HALF_L + 16.8 && !norteGate) return false
    if (v < -108) return false
    const inTunnel = Math.abs(u) < 1.85 && v < -39.2 && v > -58.4
    const inLocker = Math.abs(u) < 6.5 && v < -59.4 && v > -68.6
    const occidenteGate = v < -69.2 && v > -73.4 && (Math.abs(u + 22) < 3.5 || Math.abs(u) < 3.5 || Math.abs(u - 22) < 3.5)
    if (v < -56.2 && v > -70.8 && !inTunnel && !inLocker && !occidenteGate) return false
    if (Math.abs(v) > HALF_W + 0.4 && Math.abs(v) < HALF_W + 3.4 && Math.abs(u) < 8.4 && v < 0) return false
    return true
  }

  private updateFly(_dt: number): void {
    if (!this.fly) return
    const t = Math.min(1, (performance.now() - this.fly.start) / (this.fly.duration * 1000))
    const k = t * t * (3 - 2 * t)
    this.camera.position.lerpVectors(this.fly.fromPos, this.fly.toPos, k)
    this.controls.target.lerpVectors(this.fly.fromTarget, this.fly.toTarget, k)
    this.camera.lookAt(this.controls.target)
    if (t >= 1) {
      this.fly = null
      this.controls.enabled = this.mode === '3d' && !this.firstPerson
      this.controls.update()
    }
  }

  private heading(): number {
    const cam = this.mode === '2d' ? this.ortho : this.camera
    const dir = new THREE.Vector3()
    cam.getWorldDirection(dir)
    // Norte verdadero = -Z. Rumbo horario desde el norte.
    const deg = (Math.atan2(dir.x, -dir.z) * 180) / Math.PI
    return (deg + 360) % 360
  }

  private publishPins(): void {
    const cam = this.mode === '2d' ? this.ortho : this.camera
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    const pins = POIS.map((poi) => {
      const world = pitchToWorld(poi.u, poi.v, poi.y + 1.2)
      const projected = world.clone().project(cam)
      const visible = this.pinsVisible && projected.z < 1 && projected.z > -1 && this.mode === '3d' && !this.firstPerson
      return {
        id: poi.id,
        x: (projected.x * 0.5 + 0.5) * w,
        y: (-projected.y * 0.5 + 0.5) * h,
        visible,
      }
    })
    this.onPins(pins)
  }

  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.1)
    this.nightMix += (this.targetNight - this.nightMix) * Math.min(1, dt * 2.2)
    this.floods.forEach((spot) => {
      spot.intensity = this.nightMix * 78
    })
    if (this.world.scoreboard) {
      this.world.scoreboard.emissiveIntensity = 0.72 + this.nightMix * 0.9
    }
    this.world.root.traverse((obj) => {
      if (obj.name === 'flood-head' && obj instanceof THREE.Mesh) {
        const mat = obj.material
        if (mat instanceof THREE.MeshStandardMaterial) mat.emissiveIntensity = this.nightMix * 2.4
      }
    })
    this.world.waterUniforms.uTime.value += dt
    this.ledClock += dt
    if (this.ledClock > 3.4) {
      this.ledClock = 0
      this.ledPhase = (this.ledPhase + 1) % SPONSORS.length
      this.world.ledBoards.forEach((board) => {
        const sponsor = SPONSORS[(board.index + this.ledPhase) % SPONSORS.length]
        board.material.map = ledSponsorTexture(sponsor)
        board.material.needsUpdate = true
      })
    }
    if (this.world.crowd.visible) {
      const t = this.world.waterUniforms.uTime.value
      this.world.flags.forEach((flag, i) => {
        flag.rotation.y = yawFromPitch() + Math.sin(t * 1.8 + i * 0.7) * 0.22
        const pos = flag.geometry.attributes.position
        for (let v = 0; v < pos.count; v++) {
          const x = pos.getX(v)
          pos.setZ(v, Math.sin(t * 4.2 + x * 3.4 + i) * 0.08 * (x + 0.55))
        }
        pos.needsUpdate = true
      })
    }
    this.updateFly(dt)
    this.walk(dt)
    if (!this.fly && !this.firstPerson && this.mode === '3d') this.controls.update()
    const cam = this.mode === '2d' ? this.ortho : this.camera
    this.renderer.render(this.scene, cam)
    this.onHeading(this.heading())
    this.publishPins()
  }
}
