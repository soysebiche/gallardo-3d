import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { POIS, type Poi } from '../data/catalog'
import { limaDate, sampleSun, type SunStatus } from '../lib/sun'
import type { LimaSky } from '../lib/weather'
import { createAtmosphere, type AtmosphereHandles } from './environment'
import { GaruaDrizzle } from './drizzle'
import { HALF_L, HALF_W, pitchToWorld, worldToPitch, yawFromPitch } from './frame'
import { GoalReplay, type GoalReplayHud } from './goalReplay'
import { LiveMatch, type LiveMatchHud } from './liveMatch'
import { MEMORIAL_U, MEMORIAL_V, MEMORIAL_WALK_RADIUS } from './memorial'
import {
  PITCH_EYE,
  PitchPlay,
  pitchSpawnPose,
  pitchWalkBounds,
  type PitchGoalEnd,
  type PitchKickArea,
  type PitchPlayHud,
} from './pitchPlay'
import { loadStadiumModel } from './model'
import { ReceptionShow, receptionCameraPose, type ReceptionCamera } from './reception'
import { perimeterGlowIntensity } from './sponsorBoards'
import { goalScoreboardTexture, receptionScoreboardTexture } from './textures'
import {
  PITCH_LOOK,
  STAND_EYE_LIFT,
  buildWalkPath,
  pathLength,
  samplePath,
  sampleStandPose,
  wingHintFor,
  type SeatNavMode,
  type WalkWaypoint,
} from './seatNav'
import { type OccupancyLevel } from './crowd'
import { estimateSightline, type SightlineReport } from './sightline'
import { buildWorld, type SeatRecord, type WorldHandles } from './world'
import { createNightShow, staggeredTowerMix, type NightShowHandles } from './nightShow'
import { isOccidenteRoofObject } from './roofToggle'

export type LightPreset = 'dia' | 'tarde' | 'atardecer' | 'noche'
export type ViewMode = '3d' | '2d'
export type { ReceptionCamera }
export type { LiveMatchHud, PitchPlayHud, PitchGoalEnd, PitchKickArea }
export type { OccupancyLevel }
export type { SightlineReport }

export interface CameraPose {
  position: THREE.Vector3
  target: THREE.Vector3
}

export interface ViewSnapshot {
  px: number
  py: number
  pz: number
  tx: number
  ty: number
  tz: number
  firstPerson: boolean
  yaw: number
  pitch: number
  viewMode: ViewMode
  dateIso: string
  minutes: number
  preset: LightPreset
}

export interface EngineHud {
  heading: number
  mode: ViewMode
  firstPerson: boolean
}

export interface SeatNavHud {
  mode: SeatNavMode
  paused: boolean
  lookingBack: boolean
  seat: SeatRecord
  nearest: SeatRecord
  sightline: SightlineReport | null
}

export interface GallardoEngineOptions {
  canvas: HTMLCanvasElement
  onHeading: (heading: number) => void
  onPins: (pins: Array<{ id: string; x: number; y: number; visible: boolean }>) => void
  onSeatNav?: (hud: SeatNavHud | null) => void
  onGoalReplay?: (hud: GoalReplayHud) => void
  onPitchPlay?: (hud: PitchPlayHud) => void
  onPitchKick?: (area: PitchKickArea) => void
  onPitchGoal?: (end: PitchGoalEnd, goals: number) => void
  onLiveMatch?: (hud: LiveMatchHud) => void
  onMemorialClick?: () => void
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
  private atmosphere: AtmosphereHandles
  private mobile = window.innerWidth < 760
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
  private weather: LimaSky = 'despejado'
  private cloudMix = 0
  private garuaMix = 0
  private weatherSettled = true
  private lastSunDir = new THREE.Vector3(0, 1, 0)
  private lastNight = false
  private baseSunIntensity = 2.15
  private baseHemiIntensity = 0.56
  private baseAmbientIntensity = 0.08
  private baseExposure = 0.94
  private drizzle: GaruaDrizzle
  private nightMix = 0
  private targetNight = 0
  private nightSeq = 0
  private nightAnim = false
  private lastDayPreset: LightPreset = 'tarde'
  private nightShow: NightShowHandles
  private roofVisible = true
  private lightFrom = {
    sun: 2.15,
    hemi: 0.56,
    ambient: 0.08,
    exposure: 0.94,
    sunColor: new THREE.Color('#ffe2b8'),
    hemiColor: new THREE.Color('#d7ecf8'),
    groundColor: new THREE.Color('#8a7358'),
  }
  private lightTo = {
    sun: 2.15,
    hemi: 0.56,
    ambient: 0.08,
    exposure: 0.94,
    sunColor: new THREE.Color('#ffe2b8'),
    hemiColor: new THREE.Color('#d7ecf8'),
    groundColor: new THREE.Color('#8a7358'),
  }
  private onHeading: (heading: number) => void
  private onPins: GallardoEngineOptions['onPins']
  private canvas: HTMLCanvasElement
  private lookTarget = new THREE.Vector3()
  private modelReady = false
  private onProgress?: (ratio: number) => void
  private onReady?: () => void
  private onError?: (message: string) => void
  private lastHeading = Number.NaN
  private lastPinsAt = 0
  private lastPinsCamKey = ''
  private pinsNeedSettle = true
  private lastViewportKey = ''
  private cinematic = false
  private afterRender: (() => void) | null = null
  private goalReplay: GoalReplay
  private pitchPlay: PitchPlay
  private liveMatch: LiveMatch
  private pitchMode = false
  private pitchSnapshot: ViewSnapshot | null = null
  private pitchSeat: SeatRecord | null = null
  private pitchSeatMode: SeatNavMode | null = null
  private pitchBob = 0
  private kickHeld = false
  private lastPitchU = 0
  private lastPitchV = 0
  private onSeatNav?: GallardoEngineOptions['onSeatNav']
  private onGoalReplay?: GallardoEngineOptions['onGoalReplay']
  private onPitchPlay?: GallardoEngineOptions['onPitchPlay']
  private onLiveMatch?: GallardoEngineOptions['onLiveMatch']
  private onMemorialClick?: GallardoEngineOptions['onMemorialClick']
  private memorialHover = false
  private orbitPick = { x: 0, y: 0, active: false }
  private tributeOpen = false
  private tributeSnapshot: ViewSnapshot | null = null
  private reception: ReceptionShow
  private receptionOpen = false
  private receptionSnapshot: ViewSnapshot | null = null
  private receptionCrowdWasOn = false
  private receptionOccupancyWas: OccupancyLevel = 'vacio'
  private receptionStandingWas = false
  private occupancy: OccupancyLevel = 'vacio'
  private lastCrowdOccupancy: OccupancyLevel = 'medio'
  private crowdStanding = false
  private scoreboardIdleMap: THREE.Texture | null = null
  private receptionBoardMap: THREE.CanvasTexture | null = null
  private goalBoardMap: THREE.CanvasTexture | null = null
  private goalBoardKey = ''
  private seatNavMode: SeatNavMode | null = null
  private seatNavSeat: SeatRecord | null = null
  private seatNavNearest: SeatRecord | null = null
  private walkPath: WalkWaypoint[] = []
  private walkDistance = 0
  private walkLength = 0
  private walkPaused = false
  private walkLookBack = false
  private walkBob = 0
  private pendingSit: SeatRecord | null = null
  private standFila = 1
  private standAsiento = 1
  private standWing = 0
  private lookBlend: { yaw: number; pitch: number } | null = null
  private lastSeatNavKey = ''
  private compareOpen = false
  private compareCamA = new THREE.PerspectiveCamera(55, 1, 0.35, 1800)
  private compareCamB = new THREE.PerspectiveCamera(55, 1, 0.35, 1800)
  private compareLookA = { baseYaw: 0, basePitch: 0, yawOff: 0, pitchOff: 0 }
  private compareLookB = { baseYaw: 0, basePitch: 0, yawOff: 0, pitchOff: 0 }
  private compareLookASeatId = ''
  private compareLookBSeatId = ''
  private compareDrag: { side: 'a' | 'b'; x: number; y: number } | null = null
  private compareSnapshot: ViewSnapshot | null = null
  private compareSeat: SeatRecord | null = null
  private compareSeatMode: SeatNavMode | null = null

  constructor(options: GallardoEngineOptions, dateIso: string, minutes: number) {
    this.canvas = options.canvas
    this.onHeading = options.onHeading
    this.onPins = options.onPins
    this.onProgress = options.onProgress
    this.onReady = options.onReady
    this.onError = options.onError
    this.onSeatNav = options.onSeatNav
    this.onGoalReplay = options.onGoalReplay
    this.onPitchPlay = options.onPitchPlay
    this.onLiveMatch = options.onLiveMatch
    this.onMemorialClick = options.onMemorialClick
    this.dateIso = dateIso
    this.minutes = minutes

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.mobile ? 1.75 : 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.96

    this.camera = new THREE.PerspectiveCamera(55, 1, 1.0, 1800)
    this.compareCamA = new THREE.PerspectiveCamera(55, 1, 0.35, 1800)
    this.compareCamB = new THREE.PerspectiveCamera(55, 1, 0.35, 1800)
    this.ortho = new THREE.OrthographicCamera(-120, 120, 120, -120, 1, 600)
    this.camera.position.copy(pitchToWorld(-70, -175, 118))
    this.lookTarget.set(0, 4, 0)

    this.controls = new OrbitControls(this.camera, options.canvas)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.06
    this.controls.maxPolarAngle = Math.PI * 0.49
    this.controls.minDistance = 8
    this.controls.maxDistance = 560
    this.controls.enablePan = true
    this.controls.screenSpacePanning = true
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    this.controls.target.copy(this.lookTarget)
    options.canvas.style.touchAction = 'none'

    this.world = buildWorld()
    this.seats = this.world.seats
    this.scene.add(this.world.root)
    this.goalReplay = new GoalReplay((hud) => {
      this.syncGoalReplayScoreboard(hud)
      this.onGoalReplay?.(hud)
    })
    this.scene.add(this.goalReplay.root)
    this.pitchPlay = new PitchPlay({
      onHud: (hud) => this.onPitchPlay?.(hud),
      onKick: (area) => options.onPitchKick?.(area),
      onGoal: (end, goals) => options.onPitchGoal?.(end, goals),
    })
    this.scene.add(this.pitchPlay.root)
    this.liveMatch = new LiveMatch((hud) => this.onLiveMatch?.(hud))
    this.scene.add(this.liveMatch.root)
    this.reception = new ReceptionShow(this.seats, this.mobile)
    this.scene.add(this.reception.root)
    this.world.satelliteAnisotropy(this.renderer.capabilities.getMaxAnisotropy())
    this.world.setBoardAnisotropy(this.renderer.capabilities.getMaxAnisotropy())
    this.onProgress?.(0.04)
    void this.loadModel()

    this.sun.castShadow = true
    const shadowSize = this.mobile ? 1024 : 2048
    this.sun.shadow.mapSize.set(shadowSize, shadowSize)
    this.sun.shadow.camera.near = 12
    this.sun.shadow.camera.far = 460
    this.sun.shadow.camera.left = -170
    this.sun.shadow.camera.right = 170
    this.sun.shadow.camera.top = 170
    this.sun.shadow.camera.bottom = -170
    this.sun.shadow.bias = this.mobile ? -0.0005 : -0.0003
    this.sun.shadow.normalBias = this.mobile ? 0.08 : 0.04
    this.sun.shadow.intensity = 1
    this.hemi.groundColor.set('#9a7d5c')
    this.scene.add(this.sun, this.sun.target, this.hemi, this.ambient)
    this.nightShow = createNightShow(this.world.floodPositions)
    this.scene.add(this.nightShow.group)

    this.world.floodPositions.forEach((pos) => {
      const spot = new THREE.SpotLight(0xfff6dd, 0, 220, Math.PI / 4.2, 0.45, 1.0)
      spot.position.copy(pos)
      spot.target.position.set(0, 0, 0)
      spot.castShadow = false
      this.scene.add(spot, spot.target)
      this.floods.push(spot)
    })

    this.atmosphere = createAtmosphere(this.renderer, this.scene, this.world.floodPositions)
    this.drizzle = new GaruaDrizzle(this.mobile)
    this.scene.add(this.drizzle.points)

    this.bind()
    this.resize()
    this.applySun(true)
    this.loop()
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.controls.dispose()
    this.atmosphere.dispose()
    this.nightShow.dispose()
    this.drizzle.dispose()
    this.goalReplay.dispose()
    this.pitchPlay.dispose()
    this.liveMatch.dispose()
    this.reception.dispose()
    this.receptionBoardMap?.dispose()
    this.goalBoardMap?.dispose()
    this.world.memorial.dispose()
    this.renderer.dispose()
    window.removeEventListener('resize', this.resize)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave)
  }

  setPinsVisible(visible: boolean): void {
    this.pinsVisible = visible
    this.pinsNeedSettle = true
  }

  setMatchday(on: boolean): void {
    if (on) this.setOccupancy(this.occupancy === 'vacio' ? this.lastCrowdOccupancy : this.occupancy)
    else this.setOccupancy('vacio')
  }

  setOccupancy(level: OccupancyLevel): void {
    this.occupancy = level
    if (level !== 'vacio') this.lastCrowdOccupancy = level
    this.world.crowdCtl.setOccupancy(level)
    this.applyCrowdVisibility()
    this.syncCrowdClearance()
    this.publishSeatNav(true)
  }

  getOccupancy(): OccupancyLevel {
    return this.occupancy
  }

  setCrowdStanding(standing: boolean): void {
    this.crowdStanding = standing
    this.world.crowdCtl.setStanding(standing)
    this.publishSeatNav(true)
  }

  isCrowdStanding(): boolean {
    return this.crowdStanding
  }

  private applyCrowdVisibility(): void {
    this.world.crowd.visible = this.occupancy !== 'vacio'
  }

  private syncCrowdClearance(): void {
    if (this.seatNavMode && this.occupancy !== 'vacio') {
      const seat = this.seatNavMode === 'standing'
        ? this.seatNavNearest ?? this.seatNavSeat
        : this.seatNavSeat
      this.world.crowdCtl.setClearance(this.camera.position, seat?.id ?? null)
      return
    }
    this.world.crowdCtl.setClearance(null, null)
  }

  private currentSightline(): SightlineReport | null {
    if (this.occupancy === 'vacio') return null
    if (this.seatNavMode !== 'seated' && this.seatNavMode !== 'standing') return null
    const seat = this.seatNavMode === 'standing'
      ? this.seatNavNearest ?? this.seatNavSeat
      : this.seatNavSeat
    if (!seat) return null
    return estimateSightline(this.seats, seat, this.crowdStanding, this.seatNavMode === 'standing')
  }

  openGoalReplay(index = 1): void {
    if (this.pitchMode) this.exitPitchMode()
    if (this.mode === '2d') this.setViewMode('3d')
    this.goalReplay.open(index)
    this.syncLiveMatchVisibility()
  }

  closeGoalReplay(): void {
    this.goalReplay.close()
    this.syncLiveMatchVisibility()
  }

  isGoalReplayOpen(): boolean {
    return this.goalReplay.isVisible()
  }

  selectGoalReplay(index: number): void {
    this.goalReplay.select(index, true)
  }

  selectGoalMatch(matchId: string): void {
    this.goalReplay.selectMatch(matchId, true)
  }

  setGoalReplayPlaying(playing: boolean): void {
    this.goalReplay.setPlaying(playing)
  }

  replayCurrentGoal(): void {
    this.goalReplay.replay()
  }

  toggleGoalReplaySpeed(): 0.5 | 1 {
    return this.goalReplay.toggleSpeed()
  }

  openTributeView(): void {
    if (!this.tributeOpen) this.tributeSnapshot = this.snapshotView()
    if (this.pitchMode) this.exitPitchMode()
    if (this.seatNavMode) this.exitSeatNav()
    this.exitFirstPerson()
    this.syncLiveMatchVisibility()
    if (this.mode === '2d') this.setViewMode('3d')
    this.tributeOpen = true
    const pose = this.world.memorial.heroPose(this.canvas.clientWidth < 760)
    this.flyToPose(pose.position, pose.target, 1.45)
  }

  closeTributeView(): void {
    this.tributeOpen = false
    this.world.memorial.setTributeLights(false)
    const snapshot = this.tributeSnapshot
    this.tributeSnapshot = null
    if (snapshot) this.restoreView(snapshot)
    this.syncLiveMatchVisibility()
  }

  dismissTribute(): void {
    this.tributeOpen = false
    this.tributeSnapshot = null
    this.world.memorial.setTributeLights(false)
    this.syncLiveMatchVisibility()
  }

  setTributeLights(active: boolean): void {
    this.world.memorial.setTributeLights(active)
  }

  isTributeOpen(): boolean {
    return this.tributeOpen
  }

  flyToGoalBroadcast(): void {
    const pose = this.goalReplay.broadcastPose(this.canvas.clientWidth < 760)
    this.flyToPose(pose.position, pose.target, 1.25)
  }

  isMatchday(): boolean {
    return this.occupancy !== 'vacio'
  }

  openReception(): void {
    if (this.receptionOpen) return
    if (this.tributeOpen) this.dismissTribute()
    if (this.goalReplay.isVisible()) this.goalReplay.close()
    if (this.pitchMode) this.exitPitchMode()
    if (this.seatNavMode) this.exitSeatNav()
    this.exitFirstPerson()
    this.syncLiveMatchVisibility()
    if (this.mode === '2d') this.setViewMode('3d')
    this.receptionSnapshot = this.snapshotView()
    this.receptionCrowdWasOn = this.occupancy !== 'vacio'
    this.receptionOccupancyWas = this.occupancy
    this.receptionStandingWas = this.crowdStanding
    this.receptionOpen = true
    this.setPreset('noche')
    this.setOccupancy('lleno')
    this.setCrowdStanding(true)
    this.reception.setActive(true)
    this.reception.setFlaresSmoke(true)
    this.reception.setConfetti(true)
    this.applyReceptionScoreboard(true)
    this.flyToReceptionCamera('occidente')
  }

  closeReception(): void {
    if (!this.receptionOpen) return
    this.receptionOpen = false
    this.reception.setActive(false)
    this.applyReceptionScoreboard(false)
    this.setCrowdStanding(this.receptionStandingWas)
    this.setOccupancy(this.receptionCrowdWasOn ? this.receptionOccupancyWas : 'vacio')
    const snapshot = this.receptionSnapshot
    this.receptionSnapshot = null
    if (snapshot) this.restoreView(snapshot)
    this.syncLiveMatchVisibility()
  }

  isReceptionOpen(): boolean {
    return this.receptionOpen
  }

  setReceptionFlaresSmoke(on: boolean): void {
    this.reception.setFlaresSmoke(on)
  }

  setReceptionConfetti(on: boolean): void {
    this.reception.setConfetti(on)
  }

  flyToReceptionCamera(angle: ReceptionCamera, seat?: SeatRecord | null): void {
    if (angle === 'seat') {
      if (!seat) return
      this.flyToSeat(seat)
      return
    }
    const pose = receptionCameraPose(angle, this.canvas.clientWidth < 760)
    this.flyToPose(pose.position, pose.target, 1.3)
  }

  setJoystick(x: number, y: number): void {
    this.joystick.x = x
    this.joystick.y = y
  }

  enterPitchMode(penalty = false): void {
    if (this.pitchMode) {
      if (penalty) this.goPitchPenalty()
      return
    }
    if (this.tributeOpen) this.dismissTribute()
    if (this.receptionOpen) this.closeReception()
    if (this.goalReplay.isVisible()) this.goalReplay.close()
    this.pitchSnapshot = this.snapshotView()
    this.pitchSeat = this.seatNavSeat
    this.pitchSeatMode = this.seatNavMode
    if (this.seatNavMode) this.clearSeatNav(true)
    if (this.mode === '2d') this.setViewMode('3d')
    this.pitchMode = true
    this.pitchBob = 0
    this.kickHeld = false
    this.pitchPlay.open(penalty)
    this.placePitchCamera(penalty)
    this.syncLiveMatchVisibility()
  }

  exitPitchMode(): void {
    if (!this.pitchMode) return
    this.pitchMode = false
    this.kickHeld = false
    this.pitchPlay.close()
    this.joystick.x = 0
    this.joystick.y = 0
    const snapshot = this.pitchSnapshot
    const seat = this.pitchSeat
    const seatMode = this.pitchSeatMode
    this.pitchSnapshot = null
    this.pitchSeat = null
    this.pitchSeatMode = null
    if (seat && (seatMode === 'seated' || seatMode === 'standing')) {
      this.enterSeated(seat)
      if (seatMode === 'standing') this.standUp()
      this.syncLiveMatchVisibility()
      return
    }
    if (snapshot) this.restoreView(snapshot)
    else this.exitFirstPerson()
    this.syncLiveMatchVisibility()
  }

  togglePitchMode(): boolean {
    if (this.pitchMode) this.exitPitchMode()
    else this.enterPitchMode()
    return this.pitchMode
  }

  isPitchMode(): boolean {
    return this.pitchMode
  }

  beginPitchKick(): void {
    if (!this.pitchMode) return
    this.pitchPlay.beginCharge()
  }

  releasePitchKick(): void {
    if (!this.pitchMode) return
    this.pitchPlay.releaseKick(this.yaw, this.pitch)
  }

  resetPitchBall(): void {
    if (!this.pitchMode) return
    const local = worldToPitch(this.camera.position.x, this.camera.position.z)
    this.pitchPlay.resetBall(true, local.u, local.v, this.yaw)
  }

  goPitchPenalty(): void {
    if (!this.pitchMode) this.enterPitchMode(true)
    this.pitchPlay.placePenalty()
    this.placePitchCamera(true)
  }

  setLiveMatch(on: boolean): void {
    this.liveMatch.setWanted(on)
    this.syncLiveMatchVisibility()
  }

  toggleLiveMatch(): boolean {
    const next = !this.liveMatch.isWanted()
    this.setLiveMatch(next)
    return next
  }

  isLiveMatch(): boolean {
    return this.liveMatch.isWanted()
  }

  private placePitchCamera(penalty: boolean): void {
    const spawn = pitchSpawnPose(penalty)
    const from = pitchToWorld(spawn.u, spawn.v, PITCH_EYE)
    const look = pitchToWorld(spawn.lookU, spawn.lookV, spawn.lookY)
    this.enterFirstPerson(from, look, true)
    this.pitch = Math.min(this.pitch, -0.28)
    this.applyFirstPersonLook()
    this.camera.position.y = PITCH_EYE
    this.lastPitchU = spawn.u
    this.lastPitchV = spawn.v
  }

  private syncLiveMatchVisibility(): void {
    const hide = this.pitchMode || this.goalReplay.isVisible() || this.receptionOpen || this.tributeOpen
    this.liveMatch.setSuppressed(hide)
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

  setOccidenteRoofVisible(visible: boolean): void {
    this.roofVisible = visible
    this.world.setOccidenteRoofVisible(visible)
    this.nightShow.setRoofVisible(visible)
  }

  isOccidenteRoofVisible(): boolean {
    return this.roofVisible
  }

  setWeather(weather: LimaSky): void {
    if (this.weather === weather) return
    this.weather = weather
    this.weatherSettled = false
    this.applySun(false)
  }

  getWeather(): LimaSky {
    return this.weather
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

  getCanvas(): HTMLCanvasElement {
    return this.canvas
  }

  renderFrame(): void {
    this.renderScene()
    this.afterRender?.()
  }

  openSectorCompare(seatA: SeatRecord, seatB: SeatRecord): void {
    if (this.tributeOpen) this.dismissTribute()
    if (this.receptionOpen) this.closeReception()
    if (this.goalReplay.isVisible()) this.goalReplay.close()
    if (this.pitchMode) this.exitPitchMode()
    if (!this.compareOpen) {
      this.compareSnapshot = this.snapshotView()
      this.compareSeat = this.seatNavSeat
      this.compareSeatMode = this.seatNavMode
    }
    if (this.seatNavMode) this.clearSeatNav(true)
    this.exitFirstPerson()
    if (this.mode === '2d') this.setViewMode('3d')
    this.fly = null
    this.cinematic = false
    this.controls.enabled = false
    this.compareOpen = true
    this.compareDrag = null
    this.placeCompareCamera('a', seatA, true)
    this.placeCompareCamera('b', seatB, true)
    this.syncCompareAspects()
    this.highlightSeat(null)
    this.pinsNeedSettle = true
    this.syncLiveMatchVisibility()
  }

  setCompareSeats(seatA: SeatRecord, seatB: SeatRecord): void {
    if (!this.compareOpen) {
      this.openSectorCompare(seatA, seatB)
      return
    }
    const resetA = this.compareLookASeatId !== seatA.id
    const resetB = this.compareLookBSeatId !== seatB.id
    this.placeCompareCamera('a', seatA, resetA)
    this.placeCompareCamera('b', seatB, resetB)
  }

  closeSectorCompare(restore = true): void {
    if (!this.compareOpen) return
    this.compareOpen = false
    this.compareDrag = null
    this.restoreFullViewport()
    const snapshot = this.compareSnapshot
    const seat = this.compareSeat
    const seatMode = this.compareSeatMode
    this.compareSnapshot = null
    this.compareSeat = null
    this.compareSeatMode = null
    this.compareLookASeatId = ''
    this.compareLookBSeatId = ''
    if (!restore) {
      this.controls.enabled = this.mode === '3d' && !this.firstPerson
      this.pinsNeedSettle = true
      this.syncLiveMatchVisibility()
      return
    }
    if (seat && (seatMode === 'seated' || seatMode === 'standing')) {
      this.enterSeated(seat)
      if (seatMode === 'standing') this.standUp()
      this.syncLiveMatchVisibility()
      return
    }
    if (snapshot) this.restoreView(snapshot)
    else {
      this.controls.enabled = this.mode === '3d'
    }
    this.pinsNeedSettle = true
    this.syncLiveMatchVisibility()
  }

  pickCompareSeat(seat: SeatRecord): void {
    this.closeSectorCompare(false)
    this.enterSeated(seat)
    this.highlightSeat(seat)
  }

  isSectorCompare(): boolean {
    return this.compareOpen
  }

  setAfterRender(handler: (() => void) | null): void {
    this.afterRender = handler
  }

  setCinematicLock(locked: boolean): void {
    this.cinematic = locked
    if (locked) {
      this.fly = null
      this.controls.enabled = false
      return
    }
    this.controls.enabled = this.mode === '3d' && !this.firstPerson
  }

  setCinematicPose(position: THREE.Vector3, target: THREE.Vector3): void {
    this.exitFirstPerson()
    if (this.mode === '2d') this.setViewMode('3d')
    this.fly = null
    this.cinematic = true
    this.controls.enabled = false
    this.camera.position.copy(position)
    this.controls.target.copy(target)
    this.camera.lookAt(target)
  }

  setLiveMinutes(minutes: number): void {
    this.minutes = minutes
    this.preset = this.inferPreset(minutes)
    this.applySun(false)
  }

  snapshotView(): ViewSnapshot {
    const p = this.camera.position
    const t = this.controls.target
    return {
      px: p.x,
      py: p.y,
      pz: p.z,
      tx: t.x,
      ty: t.y,
      tz: t.z,
      firstPerson: this.firstPerson,
      yaw: this.yaw,
      pitch: this.pitch,
      viewMode: this.mode,
      dateIso: this.dateIso,
      minutes: this.minutes,
      preset: this.preset,
    }
  }

  restoreView(snapshot: ViewSnapshot): void {
    this.cinematic = false
    this.fly = null
    this.setDateTime(snapshot.dateIso, snapshot.minutes, snapshot.preset)
    if (snapshot.viewMode === '2d') {
      this.exitFirstPerson()
      this.setViewMode('2d')
      return
    }
    this.setViewMode('3d')
    if (snapshot.firstPerson) {
      const from = new THREE.Vector3(snapshot.px, snapshot.py, snapshot.pz)
      const look = from.clone().add(new THREE.Vector3(
        Math.sin(snapshot.yaw) * Math.cos(snapshot.pitch),
        Math.sin(snapshot.pitch),
        Math.cos(snapshot.yaw) * Math.cos(snapshot.pitch),
      ))
      this.enterFirstPerson(from, look)
      return
    }
    this.exitFirstPerson()
    this.camera.position.set(snapshot.px, snapshot.py, snapshot.pz)
    this.controls.target.set(snapshot.tx, snapshot.ty, snapshot.tz)
    this.controls.enabled = true
    this.controls.update()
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

  flyToSeat(seat: SeatRecord, thenSit = false): void {
    const target = new THREE.Vector3(0, 1.2, 0)
    this.clearSeatNav(false)
    this.flyToPose(seat.eye.clone(), target, 1.5)
    this.pendingSit = thenSit ? seat : null
  }

  startWalkToSeat(seat: SeatRecord): void {
    this.pendingSit = null
    this.fly = null
    this.walkPath = buildWalkPath(this.seats, seat)
    this.walkLength = Math.max(0.001, pathLength(this.walkPath))
    this.walkDistance = 0
    this.walkPaused = false
    this.walkLookBack = false
    this.walkBob = 0
    this.seatNavSeat = seat
    this.seatNavNearest = seat
    this.seatNavMode = 'walking'
    this.standWing = wingHintFor(seat)
    this.standFila = seat.fila
    this.standAsiento = seat.asiento
    const start = this.walkPath[0]
    this.enterFirstPerson(start.position, start.lookAt, true)
    this.publishSeatNav(true)
  }

  pauseWalkToSeat(): void {
    if (this.seatNavMode !== 'walking') return
    this.walkPaused = true
    this.publishSeatNav(true)
  }

  resumeWalkToSeat(): void {
    if (this.seatNavMode !== 'walking') return
    this.walkPaused = false
    this.publishSeatNav(true)
  }

  toggleWalkPause(): void {
    if (this.walkPaused) this.resumeWalkToSeat()
    else this.pauseWalkToSeat()
  }

  turnAroundWalk(): void {
    if (this.seatNavMode !== 'walking') return
    this.walkLookBack = !this.walkLookBack
    this.yaw += Math.PI
    this.applyFirstPersonLook()
    this.publishSeatNav(true)
  }

  skipWalkToSeat(): void {
    if (this.seatNavMode !== 'walking' || !this.seatNavSeat) return
    this.enterSeated(this.seatNavSeat)
  }

  enterSeated(seat: SeatRecord): void {
    this.pendingSit = null
    this.fly = null
    this.walkPath = []
    this.walkPaused = false
    this.walkLookBack = false
    this.seatNavSeat = seat
    this.seatNavNearest = seat
    this.seatNavMode = 'seated'
    this.standWing = wingHintFor(seat)
    this.standFila = seat.fila
    this.standAsiento = seat.asiento
    this.enterFirstPerson(seat.eye, PITCH_LOOK, true)
    this.publishSeatNav(true)
  }

  standUp(): void {
    if (!this.seatNavSeat || this.seatNavMode !== 'seated') return
    const stand = this.seatNavSeat.eye.clone().add(new THREE.Vector3(0, STAND_EYE_LIFT, 0))
    this.seatNavMode = 'standing'
    this.seatNavNearest = this.seatNavSeat
    this.standFila = this.seatNavSeat.fila
    this.standAsiento = this.seatNavSeat.asiento
    this.camera.position.copy(stand)
    this.applyFirstPersonLook()
    this.publishSeatNav(true)
  }

  sitHere(seat?: SeatRecord): SeatRecord | null {
    const next = seat ?? this.seatNavNearest ?? this.seatNavSeat
    if (!next) return null
    this.enterSeated(next)
    return next
  }

  lookAtPitch(): void {
    if (!this.firstPerson) return
    const dir = PITCH_LOOK.clone().sub(this.camera.position).normalize()
    this.lookBlend = {
      yaw: Math.atan2(dir.x, dir.z),
      pitch: Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9)),
    }
  }

  exitSeatNav(): void {
    this.clearSeatNav(true)
    this.exitFirstPerson()
  }

  getSeatNavMode(): SeatNavMode | null {
    return this.seatNavMode
  }

  isSeatNavActive(): boolean {
    return this.seatNavMode != null
  }

  enterFirstPerson(from?: THREE.Vector3, lookAt?: THREE.Vector3, keepHeight = false): void {
    if (this.pitchMode && !keepHeight) this.exitPitchMode()
    if (this.mode === '2d') this.setViewMode('3d')
    this.fly = null
    if (!keepHeight) this.clearSeatNav(true)
    this.firstPerson = true
    this.controls.enabled = false
    const start = from?.clone() ?? pitchToWorld(0, -94, 1.7)
    const local = worldToPitch(start.x, start.z)
    if (!keepHeight) start.y = Math.max(start.y, this.walkHeight(local.u, local.v))
    this.camera.position.copy(start)
    const target = lookAt ?? new THREE.Vector3(0, 1.6, 0)
    const dir = target.clone().sub(start).normalize()
    this.yaw = Math.atan2(dir.x, dir.z)
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9))
    this.syncClipPlanes()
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
    if (this.pitchMode) {
      this.pitchMode = false
      this.kickHeld = false
      this.pitchPlay.close()
      this.pitchSnapshot = null
      this.pitchSeat = null
      this.pitchSeatMode = null
      this.syncLiveMatchVisibility()
    }
    this.clearSeatNav(true)
    if (!this.firstPerson) return
    this.firstPerson = false
    this.controls.enabled = this.mode === '3d'
    this.controls.target.copy(this.camera.position).add(this.forward().multiplyScalar(18))
    this.controls.target.y = Math.max(1, this.controls.target.y)
    this.world.interiors.visible = false
    this.world.interiorBlockers.forEach((obj) => {
      obj.visible = true
    })
    this.syncClipPlanes()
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

  resetNorth(): void {
    if (this.mode !== '3d' || this.firstPerson) return
    const offset = this.camera.position.clone().sub(this.controls.target)
    const spherical = new THREE.Spherical().setFromVector3(offset)
    spherical.theta = 0
    offset.setFromSpherical(spherical)
    this.camera.position.copy(this.controls.target).add(offset)
    this.controls.update()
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
      const occluders = this.roofVisible
        ? this.world.occluders
        : this.world.occluders.filter((obj) => !isOccidenteRoofObject(obj))
      const hits = this.raycaster.intersectObjects(occluders, false)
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

  dayStatuses(
    point: THREE.Vector3,
    dateIso: string,
    startMinutes: number,
    endMinutes: number,
    stepMinutes: number,
  ): Array<{ minutes: number; status: SunStatus }> {
    const rows: Array<{ minutes: number; status: SunStatus }> = []
    const step = Math.max(1, stepMinutes)
    for (let minutes = startMinutes; minutes <= endMinutes; minutes += step) {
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

  private captureLightRig(): void {
    this.lightFrom.sun = this.sun.intensity
    this.lightFrom.hemi = this.hemi.intensity
    this.lightFrom.ambient = this.ambient.intensity
    this.lightFrom.exposure = this.renderer.toneMappingExposure
    this.lightFrom.sunColor.copy(this.sun.color)
    this.lightFrom.hemiColor.copy(this.hemi.color)
    this.lightFrom.groundColor.copy(this.hemi.groundColor)
  }

  private computeLightRig(sun: ReturnType<typeof sampleSun>, night: boolean): void {
    const alt = THREE.MathUtils.clamp(sun.altitude, 0, 1.2)
    if (this.preset === 'atardecer' || (sun.aboveHorizon && sun.altitude < 0.18)) {
      this.lightTo.sunColor.set('#ffb077')
      this.lightTo.sun = 1.78
      this.lightTo.hemiColor.set('#f0b089')
      this.lightTo.groundColor.set('#8a5a3a')
      this.lightTo.exposure = 0.97
      this.lightTo.hemi = 0.58
      this.lightTo.ambient = 0.06
    } else if (this.preset === 'dia') {
      this.lightTo.sunColor.set('#fff1d6')
      this.lightTo.sun = 2.28
      this.lightTo.hemiColor.set('#d4e8f4')
      this.lightTo.groundColor.set('#9a7d5c')
      this.lightTo.exposure = 0.84
      this.lightTo.hemi = 0.52
      this.lightTo.ambient = 0.04
    } else {
      this.lightTo.sunColor.set('#ffe0b0')
      this.lightTo.sun = 2.08
      this.lightTo.hemiColor.set('#e4dcc8')
      this.lightTo.groundColor.set('#8d6e4e')
      this.lightTo.exposure = 0.93
      this.lightTo.hemi = 0.58
      this.lightTo.ambient = 0.06
    }
    this.lightTo.sun *= 0.35 + alt
    if (night) {
      this.lightTo.sun = 0.05
      this.lightTo.sunColor.set('#8ea4c8')
      this.lightTo.hemi = 0.26
      this.lightTo.hemiColor.set('#7a9bb8')
      this.lightTo.groundColor.set('#1c1814')
      this.lightTo.ambient = 0.12
      this.lightTo.exposure = 1.04
    }
  }

  private applyLightRig(rig: typeof this.lightTo): void {
    this.sun.intensity = rig.sun
    this.sun.color.copy(rig.sunColor)
    this.hemi.intensity = rig.hemi
    this.hemi.color.copy(rig.hemiColor)
    this.hemi.groundColor.copy(rig.groundColor)
    this.ambient.intensity = rig.ambient
    this.renderer.toneMappingExposure = rig.exposure
    this.baseSunIntensity = rig.sun
    this.baseHemiIntensity = rig.hemi
    this.baseAmbientIntensity = rig.ambient
    this.baseExposure = rig.exposure
  }

  private lerpLightRig(t: number): void {
    const k = THREE.MathUtils.clamp(t, 0, 1)
    this.sun.intensity = THREE.MathUtils.lerp(this.lightFrom.sun, this.lightTo.sun, k)
    this.sun.color.copy(this.lightFrom.sunColor).lerp(this.lightTo.sunColor, k)
    this.hemi.intensity = THREE.MathUtils.lerp(this.lightFrom.hemi, this.lightTo.hemi, k)
    this.hemi.color.copy(this.lightFrom.hemiColor).lerp(this.lightTo.hemiColor, k)
    this.hemi.groundColor.copy(this.lightFrom.groundColor).lerp(this.lightTo.groundColor, k)
    this.ambient.intensity = THREE.MathUtils.lerp(this.lightFrom.ambient, this.lightTo.ambient, k)
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.lightFrom.exposure, this.lightTo.exposure, k)
    this.baseSunIntensity = this.sun.intensity
    this.baseHemiIntensity = this.hemi.intensity
    this.baseAmbientIntensity = this.ambient.intensity
    this.baseExposure = this.renderer.toneMappingExposure
  }

  private applySun(immediate: boolean): void {
    const sun = sampleSun(limaDate(this.dateIso, this.minutes))
    const night = this.preset === 'noche' || !sun.aboveHorizon
    const wasNight = this.lastNight
    this.targetNight = night ? 1 : 0
    if (!night && this.preset !== 'noche') this.lastDayPreset = this.preset

    const dir = sun.direction.clone()
    if (!sun.aboveHorizon) dir.set(0.2, 0.15, 0.3).normalize()
    this.sun.position.copy(dir.multiplyScalar(180))
    this.sun.target.position.set(0, 0, 0)

    this.computeLightRig(sun, night)
    this.lastSunDir.copy(sun.direction)

    if (immediate || night === wasNight) {
      this.nightAnim = false
      this.nightSeq = this.targetNight
      this.nightMix = this.nightSeq
      this.lastNight = night
      this.applyLightRig(this.lightTo)
      this.applyWeatherOverlay()
      if (this.weatherSettled) this.atmosphere.update(this.preset, sun.direction, night, this.weather)
      else this.atmosphere.applyWeatherMix(this.cloudMix, this.garuaMix, night, this.preset)
      this.syncScoreboardGlow(night)
      return
    }

    this.captureLightRig()
    this.nightAnim = true
    this.lastNight = night
    this.applyWeatherOverlay()
    this.atmosphere.setDayNightBlend(this.nightSeq, this.lastDayPreset, sun.direction, this.weather)
    this.syncScoreboardGlow(night)
  }

  private applyWeatherOverlay(): void {
    const cloud = this.cloudMix
    const rain = this.garuaMix
    const night = this.lastNight
    const sunScale = night
      ? 1
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(1, 0.38, cloud), 0.2, rain)
    const hemiBoost = night
      ? THREE.MathUtils.lerp(1, 1.08, Math.max(cloud, rain) * 0.35)
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(1, 1.55, cloud), 1.72, rain)
    const ambientBoost = night
      ? THREE.MathUtils.lerp(0, 0.03, rain)
      : THREE.MathUtils.lerp(THREE.MathUtils.lerp(0, 0.16, cloud), 0.2, rain)
    this.sun.intensity = this.baseSunIntensity * sunScale
    this.hemi.intensity = this.baseHemiIntensity * hemiBoost
    this.ambient.intensity = this.baseAmbientIntensity + ambientBoost
    this.renderer.toneMappingExposure = night
      ? this.baseExposure
      : this.baseExposure * THREE.MathUtils.lerp(THREE.MathUtils.lerp(1, 0.9, cloud), 0.82, rain)
    this.sun.shadow.radius = THREE.MathUtils.lerp(1, night ? 2 : 5.5, Math.max(cloud, rain))
    const wet = rain
    this.world.pitch.roughness = THREE.MathUtils.lerp(0.9, 0.38, wet)
    this.world.pitch.metalness = THREE.MathUtils.lerp(0, 0.12, wet)
    this.world.turf.setWet(wet)
    this.world.pitch.color.setRGB(1, 1, 1)
    this.drizzle.setIntensity(rain)
    if (!this.weatherSettled) {
      this.atmosphere.applyWeatherMix(cloud, rain, night, this.preset)
    }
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
      this.world.floodLamps = model.floodLamps
      this.scoreboardIdleMap = model.scoreboard?.map ?? null
      this.modelReady = true
      this.syncScoreboardGlow(this.preset === 'noche')
      if (this.receptionOpen) this.applyReceptionScoreboard(true)
      else if (this.goalReplay.isVisible()) this.syncGoalReplayScoreboard(this.goalReplay.hud())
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

  private applyReceptionScoreboard(on: boolean): void {
    const board = this.world.scoreboard
    if (!board) return
    if (on) {
      if (!this.receptionBoardMap) this.receptionBoardMap = receptionScoreboardTexture()
      board.map = this.receptionBoardMap
      board.emissiveMap = this.receptionBoardMap
    } else if (this.goalReplay.isVisible()) {
      this.syncGoalReplayScoreboard(this.goalReplay.hud())
      return
    } else if (this.scoreboardIdleMap) {
      board.map = this.scoreboardIdleMap
      board.emissiveMap = this.scoreboardIdleMap
    }
    board.needsUpdate = true
  }

  private syncGoalReplayScoreboard(hud: GoalReplayHud): void {
    const board = this.world.scoreboard
    if (!board || this.receptionOpen) return
    if (!hud.visible) {
      if (this.scoreboardIdleMap) {
        board.map = this.scoreboardIdleMap
        board.emissiveMap = this.scoreboardIdleMap
        board.needsUpdate = true
      }
      return
    }
    const key = `${hud.homeScore}-${hud.awayScore}-${hud.opponentBoard}`
    if (this.goalBoardKey !== key || !this.goalBoardMap) {
      this.goalBoardMap?.dispose()
      this.goalBoardMap = goalScoreboardTexture(hud.homeScore, hud.awayScore, hud.opponentBoard)
      this.goalBoardKey = key
    }
    board.map = this.goalBoardMap
    board.emissiveMap = this.goalBoardMap
    board.needsUpdate = true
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
    this.canvas.addEventListener('pointerleave', this.onPointerLeave)
  }

  private resize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(h, 1)
    this.camera.updateProjectionMatrix()
    this.syncCompareAspects()
    const aspect = w / Math.max(h, 1)
    const span = 150
    this.ortho.left = -span * aspect
    this.ortho.right = span * aspect
    this.ortho.top = span
    this.ortho.bottom = -span
    this.ortho.updateProjectionMatrix()
    this.pinsNeedSettle = true
  }

  private syncClipPlanes(): void {
    const near = this.firstPerson ? 0.35 : 1.0
    if (this.camera.near === near && this.camera.far === 1800) return
    this.camera.near = near
    this.camera.far = 1800
    this.camera.updateProjectionMatrix()
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    this.keys.add(event.key.toLowerCase())
    if (!this.pitchMode) return
    if (event.code !== 'Space' && event.key !== ' ') return
    const target = event.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return
    event.preventDefault()
    if (this.kickHeld) return
    this.kickHeld = true
    this.pitchPlay.beginCharge()
  }

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.key.toLowerCase())
    if (!this.pitchMode) return
    if (event.code !== 'Space' && event.key !== ' ') return
    if (!this.kickHeld) return
    this.kickHeld = false
    this.pitchPlay.releaseKick(this.yaw, this.pitch)
  }

  private onPointerDown = (event: PointerEvent): void => {
    if (this.cinematic) return
    if (this.compareOpen) {
      this.compareDrag = {
        side: this.compareSideAt(event.clientX, event.clientY),
        x: event.clientX,
        y: event.clientY,
      }
      this.canvas.setPointerCapture?.(event.pointerId)
      return
    }
    if (this.firstPerson) {
      this.dragging = true
      this.lastPointer = { x: event.clientX, y: event.clientY }
      this.canvas.setPointerCapture?.(event.pointerId)
      return
    }
    this.orbitPick = { x: event.clientX, y: event.clientY, active: true }
  }

  private onPointerMove = (event: PointerEvent): void => {
    if (this.compareOpen && this.compareDrag) {
      const dx = event.clientX - this.compareDrag.x
      const dy = event.clientY - this.compareDrag.y
      this.compareDrag.x = event.clientX
      this.compareDrag.y = event.clientY
      this.nudgeCompareLook(this.compareDrag.side, dx, dy)
      return
    }
    if (this.firstPerson && this.dragging) {
      const dx = event.clientX - this.lastPointer.x
      const dy = event.clientY - this.lastPointer.y
      this.lastPointer = { x: event.clientX, y: event.clientY }
      this.yaw -= dx * 0.005
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.2, 1.2)
      return
    }
    if (this.firstPerson || this.mode !== '3d' || this.cinematic) {
      this.setMemorialHover(false)
      return
    }
    this.setMemorialHover(this.hitMemorial(event.clientX, event.clientY))
  }

  private onPointerUp = (event: PointerEvent): void => {
    this.dragging = false
    this.compareDrag = null
    if (!this.orbitPick.active) return
    const dx = event.clientX - this.orbitPick.x
    const dy = event.clientY - this.orbitPick.y
    this.orbitPick.active = false
    if (this.firstPerson || this.mode !== '3d' || this.cinematic) return
    if (Math.hypot(dx, dy) > 7) return
    if (this.hitMemorial(event.clientX, event.clientY)) this.onMemorialClick?.()
  }

  private onPointerLeave = (): void => {
    this.setMemorialHover(false)
  }

  private hitMemorial(clientX: number, clientY: number): boolean {
    const rect = this.canvas.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) return false
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(ndc, this.camera)
    this.raycaster.far = 240
    const hits = this.raycaster.intersectObject(this.world.memorial.root, true)
    return hits.some((hit) => hit.object.visible && this.world.memorial.contains(hit.object))
  }

  private setMemorialHover(hover: boolean): void {
    if (this.memorialHover === hover) return
    this.memorialHover = hover
    this.canvas.style.cursor = hover ? 'pointer' : ''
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

  private lookToward(target: THREE.Vector3, lookBack: boolean): void {
    const dir = target.clone().sub(this.camera.position)
    if (lookBack) dir.multiplyScalar(-1)
    if (dir.lengthSq() < 0.0001) return
    dir.normalize()
    this.yaw = Math.atan2(dir.x, dir.z)
    this.pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.9, 0.9))
  }

  private sectorSeats(sectorId: string): SeatRecord[] {
    return this.seats.filter((seat) => seat.sectorId === sectorId)
  }

  private clearSeatNav(notify: boolean): void {
    const had = this.seatNavMode != null
    this.seatNavMode = null
    this.seatNavSeat = null
    this.seatNavNearest = null
    this.walkPath = []
    this.walkPaused = false
    this.walkLookBack = false
    this.pendingSit = null
    this.lookBlend = null
    this.lastSeatNavKey = ''
    this.world.crowdCtl.setClearance(null, null)
    if (notify && had) this.onSeatNav?.(null)
  }

  private publishSeatNav(force = false): void {
    if (!this.seatNavMode || !this.seatNavSeat) {
      if (force) this.onSeatNav?.(null)
      return
    }
    const nearest = this.seatNavNearest ?? this.seatNavSeat
    const sightline = this.currentSightline()
    const key = `${this.seatNavMode}|${this.walkPaused ? 1 : 0}|${this.walkLookBack ? 1 : 0}|${nearest.id}|${this.occupancy}|${this.crowdStanding ? 1 : 0}|${sightline?.label ?? ''}`
    if (!force && key === this.lastSeatNavKey) return
    this.lastSeatNavKey = key
    this.onSeatNav?.({
      mode: this.seatNavMode,
      paused: this.walkPaused,
      lookingBack: this.walkLookBack,
      seat: this.seatNavSeat,
      nearest,
      sightline,
    })
  }

  private updateSeatNav(dt: number): void {
    if (!this.seatNavMode || this.cinematic) return
    this.syncCrowdClearance()
    if (this.lookBlend) {
      const yawDelta = Math.atan2(Math.sin(this.lookBlend.yaw - this.yaw), Math.cos(this.lookBlend.yaw - this.yaw))
      this.yaw += yawDelta * Math.min(1, dt * 6)
      this.pitch += (this.lookBlend.pitch - this.pitch) * Math.min(1, dt * 6)
      if (Math.abs(yawDelta) < 0.01 && Math.abs(this.lookBlend.pitch - this.pitch) < 0.01) this.lookBlend = null
    }

    if (this.seatNavMode === 'walking') {
      if (!this.walkPaused) {
        const speed = 2.15
        this.walkDistance = Math.min(this.walkLength, this.walkDistance + speed * dt)
        this.walkBob += dt * 8.4
      }
      const sample = samplePath(this.walkPath, this.walkDistance)
      const bob = this.walkPaused || sample.sit > 0.85 ? 0 : Math.sin(this.walkBob) * 0.028
      this.camera.position.copy(sample.position)
      this.camera.position.y += bob
      if (!this.dragging && !this.lookBlend) this.lookToward(sample.lookAt, this.walkLookBack)
      this.applyFirstPersonLook()
      if (this.walkDistance >= this.walkLength - 0.001 && this.seatNavSeat) {
        this.enterSeated(this.seatNavSeat)
      }
      return
    }

    if (this.seatNavMode === 'standing' && this.seatNavSeat) {
      let along = this.joystick.x
      let climb = this.joystick.y
      if (this.keys.has('d') || this.keys.has('arrowright')) along += 1
      if (this.keys.has('a') || this.keys.has('arrowleft')) along -= 1
      if (this.keys.has('w') || this.keys.has('arrowup')) climb += 1
      if (this.keys.has('s') || this.keys.has('arrowdown')) climb -= 1
      along = THREE.MathUtils.clamp(along, -1, 1)
      climb = THREE.MathUtils.clamp(climb, -1, 1)
      if (along !== 0 || climb !== 0) {
        this.standAsiento += along * 3.4 * dt
        this.standFila += climb * 2.1 * dt
      }
      const pose = sampleStandPose(
        this.sectorSeats(this.seatNavSeat.sectorId),
        this.seatNavSeat.sectorId,
        this.standFila,
        this.standAsiento,
        this.standWing,
      )
      if (pose) {
        this.standFila = pose.fila
        this.standAsiento = pose.asiento
        this.camera.position.copy(pose.position)
        this.seatNavNearest = pose.nearest
        this.standWing = wingHintFor(pose.nearest)
      }
      this.applyFirstPersonLook()
      this.publishSeatNav()
      return
    }

    if (this.seatNavMode === 'seated' && this.seatNavSeat) {
      this.camera.position.copy(this.seatNavSeat.eye)
      this.applyFirstPersonLook()
    }
  }

  private walkPitch(dt: number): void {
    if (!this.pitchMode) return
    const running = this.keys.has('shift')
    const speed = running ? 7.15 : 4.35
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
    const clamped = pitchWalkBounds(local.u, local.v)
    const placed = pitchToWorld(clamped.u, clamped.v, PITCH_EYE)
    const moving = Math.hypot(ix, iy) > 0.08
    if (moving) this.pitchBob += dt * (running ? 11.2 : 8.2)
    placed.y = PITCH_EYE + (moving ? Math.sin(this.pitchBob) * 0.028 : 0)
    this.camera.position.copy(placed)
    const moveWorldU = (clamped.u - this.lastPitchU) / Math.max(dt, 1e-4)
    const moveWorldV = (clamped.v - this.lastPitchV) / Math.max(dt, 1e-4)
    this.pitchPlay.update(dt, clamped.u, clamped.v, moveWorldU, moveWorldV)
    this.lastPitchU = clamped.u
    this.lastPitchV = clamped.v
    this.applyFirstPersonLook()
  }

  private walk(dt: number): void {
    if (this.pitchMode) {
      this.walkPitch(dt)
      return
    }
    if (!this.firstPerson || this.seatNavMode) return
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
    if (Math.hypot(u - MEMORIAL_U, v - MEMORIAL_V) < MEMORIAL_WALK_RADIUS) return false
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
      const sit = this.pendingSit
      this.pendingSit = null
      if (sit) {
        this.enterSeated(sit)
        return
      }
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

  private headingDelta(a: number, b: number): number {
    const delta = Math.abs(a - b) % 360
    return delta > 180 ? 360 - delta : delta
  }

  private cameraMotionKey(cam: THREE.Camera): string {
    const p = cam.projectionMatrix.elements
    const w = cam.matrixWorld.elements
    return [
      this.mode,
      this.firstPerson ? 1 : 0,
      this.pinsVisible ? 1 : 0,
      this.canvas.clientWidth,
      this.canvas.clientHeight,
      p[0].toFixed(4),
      p[5].toFixed(4),
      p[10].toFixed(4),
      p[14].toFixed(4),
      w[12].toFixed(3),
      w[13].toFixed(3),
      w[14].toFixed(3),
      w[0].toFixed(3),
      w[2].toFixed(3),
      w[8].toFixed(3),
      w[10].toFixed(3),
    ].join('|')
  }

  private publishHud(now: number): void {
    const heading = this.heading()
    if (!Number.isFinite(this.lastHeading) || this.headingDelta(heading, this.lastHeading) >= 0.25) {
      this.lastHeading = heading
      this.onHeading(heading)
    }

    const cam = this.mode === '2d' ? this.ortho : this.camera
    const viewportKey = `${this.canvas.clientWidth}x${this.canvas.clientHeight}`
    const camKey = this.cameraMotionKey(cam)
    const projectionOrViewportChanged = viewportKey !== this.lastViewportKey || camKey !== this.lastPinsCamKey
    if (projectionOrViewportChanged) {
      this.lastViewportKey = viewportKey
      this.lastPinsCamKey = camKey
      this.pinsNeedSettle = true
      if (now - this.lastPinsAt >= 100) {
        this.publishPins()
        this.lastPinsAt = now
      }
      return
    }
    if (this.pinsNeedSettle) {
      this.publishPins()
      this.lastPinsAt = now
      this.pinsNeedSettle = false
    }
  }

  private publishPins(): void {
    const cam = this.mode === '2d' ? this.ortho : this.camera
    const w = this.canvas.clientWidth
    const h = this.canvas.clientHeight
    const pins = POIS.map((poi) => {
      const world = pitchToWorld(poi.u, poi.v, poi.y + 1.2)
      const projected = world.clone().project(cam)
      const visible = this.pinsVisible && projected.z < 1 && projected.z > -1 && this.mode === '3d' && !this.firstPerson && !this.compareOpen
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
    const nightDuration = this.targetNight > this.nightSeq ? 1.5 : 1.05
    if (this.nightSeq !== this.targetNight) {
      const dir = this.targetNight > this.nightSeq ? 1 : -1
      this.nightSeq = THREE.MathUtils.clamp(this.nightSeq + dir * (dt / nightDuration), 0, 1)
      if (Math.abs(this.nightSeq - this.targetNight) < 0.001) this.nightSeq = this.targetNight
    }
    this.nightMix = this.nightSeq
    if (this.nightAnim) {
      this.lerpLightRig(this.nightSeq)
      this.atmosphere.setDayNightBlend(this.nightSeq, this.lastDayPreset, this.lastSunDir, this.weather)
      if (this.nightSeq === this.targetNight) {
        this.nightAnim = false
        this.applyLightRig(this.lightTo)
        if (this.weatherSettled) this.atmosphere.update(this.preset, this.lastSunDir, this.lastNight, this.weather)
      }
    }
    const cloudTarget = this.weather === 'despejado' ? 0 : 1
    const garuaTarget = this.weather === 'garua' ? 1 : 0
    const weatherEase = Math.min(1, dt * 3.1)
    this.cloudMix += (cloudTarget - this.cloudMix) * weatherEase
    this.garuaMix += (garuaTarget - this.garuaMix) * weatherEase
    if (Math.abs(this.cloudMix - cloudTarget) < 0.01) this.cloudMix = cloudTarget
    if (Math.abs(this.garuaMix - garuaTarget) < 0.01) this.garuaMix = garuaTarget
    this.applyWeatherOverlay()
    if (!this.weatherSettled && this.cloudMix === cloudTarget && this.garuaMix === garuaTarget) {
      this.atmosphere.settleWeather(this.lastSunDir, this.preset, this.lastNight, this.weather)
      this.weatherSettled = true
    }
    this.drizzle.update(dt, this.lastNight || this.nightMix > 0.55)
    const floodPulse = this.reception.floodShimmer()
    const goingNight = this.targetNight >= 0.5
    const floodMixes = this.floods.map((_, index) => staggeredTowerMix(this.nightSeq, index, goingNight) * floodPulse)
    this.floods.forEach((spot, index) => {
      spot.intensity = floodMixes[index] * 92
    })
    this.atmosphere.setHaloMixes(floodMixes)
    this.nightShow.setSkyMix(this.nightSeq)
    this.nightShow.setFloodMixes(floodMixes)
    if (this.world.scoreboard) {
      this.world.scoreboard.emissiveIntensity = 0.72 + this.nightMix * 1.35
    }
    const boardGlow = perimeterGlowIntensity(this.preset, this.nightMix, this.receptionOpen)
    this.world.ledBoards.forEach((board) => {
      board.material.emissiveIntensity = boardGlow
    })
    this.world.floodLamps.forEach((lamp) => {
      const avg = floodMixes.reduce((sum, value) => sum + value, 0) / Math.max(1, floodMixes.length)
      lamp.emissiveIntensity = avg * 4.4
    })
    this.world.fidelity?.setFloodMixes(floodMixes)
    const duskMix = this.preset === 'atardecer' ? Math.max(this.nightMix, 0.78) : this.nightMix
    this.world.exterior.setNightMix(duskMix)
    this.world.waterUniforms.uTime.value += dt
    if (this.occupancy !== 'vacio') {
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
    this.updateSeatNav(dt)
    this.goalReplay.update(dt)
    this.liveMatch.update(dt)
    this.world.memorial.setNightMix(this.nightMix)
    this.world.memorial.update(dt, this.world.waterUniforms.uTime.value)
    this.reception.update(dt, this.nightMix)
    if (!this.cinematic) this.walk(dt)
    if (!this.fly && !this.firstPerson && !this.cinematic && !this.compareOpen && this.mode === '3d') this.controls.update()
    this.renderScene()
    this.afterRender?.()
    this.publishHud(performance.now())
  }

  private renderScene(): void {
    if (this.compareOpen) {
      this.renderCompare()
      return
    }
    this.restoreFullViewport()
    const cam = this.mode === '2d' ? this.ortho : this.camera
    this.renderer.render(this.scene, cam)
  }

  private compareStacked(): boolean {
    return (this.canvas.clientWidth || window.innerWidth) < 768
  }

  private compareHalfSize(): { w: number; h: number; halfW: number; halfH: number; stacked: boolean } {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    const stacked = w < 768
    return {
      w,
      h,
      halfW: stacked ? w : Math.floor(w / 2),
      halfH: stacked ? Math.floor(h / 2) : h,
      stacked,
    }
  }

  private syncCompareAspects(): void {
    const { halfW, halfH } = this.compareHalfSize()
    const aspect = halfW / Math.max(halfH, 1)
    this.compareCamA.aspect = aspect
    this.compareCamB.aspect = aspect
    this.compareCamA.updateProjectionMatrix()
    this.compareCamB.updateProjectionMatrix()
  }

  private restoreFullViewport(): void {
    const w = this.canvas.clientWidth || window.innerWidth
    const h = this.canvas.clientHeight || window.innerHeight
    this.renderer.setScissorTest(false)
    this.renderer.setViewport(0, 0, w, h)
    this.renderer.setScissor(0, 0, w, h)
  }

  private renderCompare(): void {
    const { w, h, halfW, halfH, stacked } = this.compareHalfSize()
    this.syncCompareAspects()
    this.renderer.setScissorTest(true)
    if (stacked) {
      const topH = h - halfH
      this.renderer.setViewport(0, halfH, w, topH)
      this.renderer.setScissor(0, halfH, w, topH)
      this.renderer.render(this.scene, this.compareCamA)
      this.renderer.setViewport(0, 0, w, halfH)
      this.renderer.setScissor(0, 0, w, halfH)
      this.renderer.render(this.scene, this.compareCamB)
    } else {
      const rightW = w - halfW
      this.renderer.setViewport(0, 0, halfW, h)
      this.renderer.setScissor(0, 0, halfW, h)
      this.renderer.render(this.scene, this.compareCamA)
      this.renderer.setViewport(halfW, 0, rightW, h)
      this.renderer.setScissor(halfW, 0, rightW, h)
      this.renderer.render(this.scene, this.compareCamB)
    }
    this.renderer.setScissorTest(false)
  }

  private placeCompareCamera(side: 'a' | 'b', seat: SeatRecord, resetLook: boolean): void {
    const camera = side === 'a' ? this.compareCamA : this.compareCamB
    const look = side === 'a' ? this.compareLookA : this.compareLookB
    camera.position.copy(seat.eye)
    const dir = PITCH_LOOK.clone().sub(seat.eye)
    const length = Math.max(dir.length(), 0.001)
    look.baseYaw = Math.atan2(dir.x, dir.z)
    look.basePitch = Math.asin(THREE.MathUtils.clamp(dir.y / length, -0.9, 0.9))
    if (resetLook) {
      look.yawOff = 0
      look.pitchOff = 0
    }
    if (side === 'a') this.compareLookASeatId = seat.id
    else this.compareLookBSeatId = seat.id
    this.applyCompareLook(side)
  }

  private applyCompareLook(side: 'a' | 'b'): void {
    const camera = side === 'a' ? this.compareCamA : this.compareCamB
    const look = side === 'a' ? this.compareLookA : this.compareLookB
    const yaw = look.baseYaw + look.yawOff
    const pitch = THREE.MathUtils.clamp(look.basePitch + look.pitchOff, -1.05, 0.55)
    const dir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    )
    camera.lookAt(camera.position.clone().add(dir))
  }

  private nudgeCompareLook(side: 'a' | 'b', dx: number, dy: number): void {
    const look = side === 'a' ? this.compareLookA : this.compareLookB
    look.yawOff = THREE.MathUtils.clamp(look.yawOff - dx * 0.0045, -0.62, 0.62)
    look.pitchOff = THREE.MathUtils.clamp(look.pitchOff - dy * 0.0036, -0.38, 0.38)
    this.applyCompareLook(side)
  }

  private compareSideAt(clientX: number, clientY: number): 'a' | 'b' {
    const rect = this.canvas.getBoundingClientRect()
    if (this.compareStacked()) {
      return clientY - rect.top < rect.height / 2 ? 'a' : 'b'
    }
    return clientX - rect.left < rect.width / 2 ? 'a' : 'b'
  }
}
