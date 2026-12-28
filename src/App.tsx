import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { POIS, SECTORS, TOUR_IDS, TRIBUNAS, WALK_SPOTS, type Poi } from './data/catalog'
import { StadiumAmbience } from './lib/audio'
import { composeShareUrl, readShareState, writeShareState, type LightId, type ShareState, type TribunaId } from './lib/share'
import { ShareModal } from './components/ShareModal'
import { GolesDock } from './components/GolesDock'
import { PitchDock } from './components/PitchDock'
import { RecibimientoDock } from './components/RecibimientoDock'
import { AbonoPriceChip, AbonoPricingCard, abonoMapCaption } from './components/AbonoPricingCard'
import { TributeCard } from './components/TributeCard'
import { SunComparePanel, type CompareRowSample } from './components/SunCompare'
import { SunWeatherPanel } from './components/SunWeather'
import { DEFAULT_MATCH_ID, goalByIndex, matchById } from './data/matchGoals'
import { TRIBUTE_MILESTONES, TRIBUTE_POI_ID, type TributeOpenSource } from './data/tribute'
import { COMPARE_DAY_END, COMPARE_DAY_START, COMPARE_DAY_STEP, defaultMatchDate, limaDate, representativeRows, sampleSun, sunsetLabel, weatherCoverNote, weatherSkyNote, weatherStatusLabel, type SunStatus } from './lib/sun'
import { fetchLimaForecast, liveWeatherBadge, resolveLiveWeather, WEATHER_FETCH_ERROR, type LimaForecast, type LimaSky } from './lib/weather'
import { Vector3 } from 'three'
import { OccupancyControls, SightlineBadge } from './components/SightlineControls'
import { IconAudio, IconCompass, IconEye, IconMore, IconSeat, IconShare, IconSpark, IconSunMoon } from './components/NavIcons'
import { RealPhotoViewer, type RealPhotoLayout } from './components/RealPhotoViewer'
import { SectorCompareOverlay, compareFila, type CompareSideView } from './components/SectorCompare'
import { getPhotosForStand, normalizeStandId, type StandPhotoStand } from './data/standReferencePhotos'
import {
  defaultCompareSectors,
  middleAsiento,
  rowLevelFromFila,
  sectorById,
  type CompareSide,
  type RowLevel,
} from './lib/sectorCompare'
import { GallardoEngine, type LightPreset, type OccupancyLevel, type ReceptionCamera, type SeatNavHud } from './three/engine'
import type { GoalReplayHud } from './three/goalReplay'
import type { LiveMatchHud } from './three/liveMatch'
import type { PitchPlayHud } from './three/pitchPlay'
import { seatBadgeLabel, walkPillLabel } from './three/seatNav'
import type { SeatRecord } from './three/world'
import { trackEvent } from './utils/analytics'

type PoiSource = 'explore_modal' | 'pin_3d' | 'nav_bar'
type NavSheet = 'explorar' | 'butacas' | 'experiencias' | 'ambiente'

const PRESETS: Array<{ id: LightPreset; label: string }> = [
  { id: 'dia', label: 'Día' },
  { id: 'tarde', label: 'Tarde' },
  { id: 'atardecer', label: 'Atardecer' },
  { id: 'noche', label: 'Noche' },
]

function Crest() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 4 L58 14 V34 C58 48 46 58 32 62 C18 58 6 48 6 34 V14 Z" fill="#00A8E8" />
      <path d="M32 9 L53 17 V34 C53 45 44 53 32 57 C20 53 11 45 11 34 V17 Z" fill="#F7FCFF" />
      <text x="32" y="40" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="18" fontWeight="700" fill="#0077A8">SC</text>
    </svg>
  )
}

function minutesLabel(minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0')
  const mm = String(minutes % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GallardoEngine | null>(null)
  const ambienceRef = useRef(new StadiumAmbience())
  const needleRef = useRef<HTMLDivElement>(null)
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const openTributeRef = useRef<((source: TributeOpenSource) => void) | null>(null)
  const shared = useMemo(() => readShareState(), [])

  const [ready, setReady] = useState(false)
  const [loadProgress, setLoadProgress] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [preset, setPreset] = useState<LightPreset>((shared.preset as LightPreset) || 'tarde')
  const [date, setDate] = useState(shared.date || defaultMatchDate())
  const [minutes, setMinutes] = useState(shared.minutes ?? 16 * 60)
  const [ambience, setAmbience] = useState(false)
  const [roofOn, setRoofOn] = useState(true)
  const [matchday, setMatchday] = useState(shared.matchday === true)
  const [occupancy, setOccupancy] = useState<OccupancyLevel>(shared.matchday === true ? 'medio' : 'vacio')
  const [crowdStanding, setCrowdStanding] = useState(false)
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState<'compartir' | null>(null)
  const [sheet, setSheet] = useState<NavSheet | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [cleanUi, setCleanUi] = useState(false)
  const [aforoOpen, setAforoOpen] = useState(false)
  const [butacasPane, setButacasPane] = useState<'mapa' | 'abono'>('mapa')
  const [capturing, setCapturing] = useState(false)
  const [tab, setTab] = useState<'Todo' | Poi['category']>('Todo')
  const [poiId, setPoiId] = useState(shared.poi || 'aerea')
  const [pinsOn, setPinsOn] = useState(false)
  const tribunaFromShare = (value?: TribunaId): (typeof TRIBUNAS)[number] => {
    if (value === 'oriente') return 'Oriente'
    if (value === 'popular') return 'Popular'
    return 'Occidente'
  }
  const [tribuna, setTribuna] = useState<(typeof TRIBUNAS)[number]>(tribunaFromShare(shared.tribuna))
  const [sectorId, setSectorId] = useState(shared.sector || 'occidente-b')
  const [fila, setFila] = useState(shared.fila || 4)
  const [asiento, setAsiento] = useState(shared.asiento || 8)
  const [seat, setSeat] = useState<SeatRecord | null>(null)
  const [sunStatus, setSunStatus] = useState<SunStatus>('directo')
  const [timeline, setTimeline] = useState<Array<{ minutes: number; status: SunStatus }>>([])
  const [compareRows, setCompareRows] = useState(false)
  const [compareSamples, setCompareSamples] = useState<CompareRowSample[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const compareOpenRef = useRef(false)
  compareOpenRef.current = compareOpen
  const [compareA, setCompareA] = useState<CompareSideView>({
    sectorId: 'occidente-c',
    fila: 4,
    rowLevel: 'media',
    status: 'directo',
  })
  const [compareB, setCompareB] = useState<CompareSideView>({
    sectorId: 'oriente-1955',
    fila: 4,
    rowLevel: 'media',
    status: 'directo',
  })
  const [sky, setSky] = useState<LimaSky>('despejado')
  const [liveWeather, setLiveWeather] = useState(false)
  const [liveBusy, setLiveBusy] = useState(false)
  const [liveBadge, setLiveBadge] = useState('')
  const [weatherMessage, setWeatherMessage] = useState('')
  const forecastRef = useRef<LimaForecast | null>(null)
  const liveWeatherRef = useRef(false)
  liveWeatherRef.current = liveWeather
  const skyRef = useRef<LimaSky>('despejado')
  skyRef.current = sky
  const [firstPerson, setFirstPerson] = useState(false)
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d')
  const [tourOn, setTourOn] = useState(false)
  const [tourPlaying, setTourPlaying] = useState(false)
  const [tourIndex, setTourIndex] = useState(0)
  const [joy, setJoy] = useState({ x: 0, y: 0 })
  const [seatNav, setSeatNav] = useState<SeatNavHud | null>(null)
  const seatNavRef = useRef<SeatNavHud | null>(null)
  seatNavRef.current = seatNav
  const [golesOpen, setGolesOpen] = useState(false)
  const [golesHud, setGolesHud] = useState<GoalReplayHud>({
    matchId: DEFAULT_MATCH_ID,
    index: 1,
    playing: false,
    speed: 1,
    progress: 0,
    scored: false,
    flash: false,
    homeScore: 0,
    awayScore: 0,
    opponentShort: 'CIE',
    opponentBoard: 'CIENCIANO',
    visible: false,
  })
  const [tributeOpen, setTributeOpen] = useState(false)
  const [tributeYear, setTributeYear] = useState(TRIBUTE_MILESTONES[0].year)
  const [tributeLights, setTributeLights] = useState(false)
  const tributeOpenRef = useRef(false)
  tributeOpenRef.current = tributeOpen
  const [recibimientoOpen, setRecibimientoOpen] = useState(false)
  const [recibimientoCamera, setRecibimientoCamera] = useState<ReceptionCamera>('occidente')
  const [recibimientoFlares, setRecibimientoFlares] = useState(true)
  const [recibimientoConfetti, setRecibimientoConfetti] = useState(true)
  const [recibimientoAudio, setRecibimientoAudio] = useState(false)
  const recibimientoPrevRef = useRef<{
    preset: LightPreset
    matchday: boolean
    ambience: boolean
    occupancy: OccupancyLevel
    crowdStanding: boolean
  } | null>(null)
  const [pitchOpen, setPitchOpen] = useState(false)
  const pitchOpenRef = useRef(false)
  pitchOpenRef.current = pitchOpen
  const togglePitchRef = useRef<(() => void) | null>(null)
  const [pitchHud, setPitchHud] = useState<PitchPlayHud>({
    active: false,
    goals: 0,
    flash: false,
    charge: 0,
    lastEnd: null,
  })
  const [liveMatchOn, setLiveMatchOn] = useState(false)
  const [liveMatchHud, setLiveMatchHud] = useState<LiveMatchHud>({ active: false, homeScore: 0, awayScore: 0 })
  const pitchPrevFirstPerson = useRef(false)
  const [realPhotoOpen, setRealPhotoOpen] = useState(false)
  const realPhotoOpenRef = useRef(false)
  realPhotoOpenRef.current = realPhotoOpen
  const [realPhotoId, setRealPhotoId] = useState('occidente-central')
  const [realPhotoStand, setRealPhotoStand] = useState<StandPhotoStand>('Occidente')
  const [realPhotoLayout, setRealPhotoLayout] = useState<RealPhotoLayout>('side')
  const [realPhotoMobile, setRealPhotoMobile] = useState(() => window.innerWidth < 768)

  const poi = POIS.find((item) => item.id === poiId) ?? POIS[0]
  const sector = SECTORS.find((item) => item.id === sectorId) ?? SECTORS[2]
  const sectorsForTribuna = SECTORS.filter((item) => item.tribuna === tribuna && !item.closed)
  const filteredPois = POIS.filter((item) => tab === 'Todo' || item.category === tab)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const engine = new GallardoEngine(
      {
        canvas,
        onHeading: (heading) => {
          if (needleRef.current) needleRef.current.style.transform = `rotate(${heading}deg)`
        },
        onPins: (pins) => {
          pins.forEach((pin) => {
            const el = pinRefs.current[pin.id]
            if (!el) return
            el.style.display = pin.visible ? 'grid' : 'none'
            el.style.left = `${pin.x}px`
            el.style.top = `${pin.y}px`
          })
        },
        onProgress: (ratio) => setLoadProgress(ratio),
        onReady: () => {
          setLoadProgress(1)
          setReady(true)
        },
        onError: (message) => setLoadError(message),
        onSeatNav: (hud) => {
          setSeatNav(hud)
          if (hud) {
            setFirstPerson(true)
            setSeat(hud.mode === 'standing' ? hud.nearest : hud.seat)
            if (hud.mode === 'standing') {
              setFila(Math.round(hud.nearest.fila))
              setAsiento(hud.nearest.asiento)
              setSectorId(hud.nearest.sectorId)
              setTribuna(hud.nearest.tribuna === 'Oriente' ? 'Oriente' : hud.nearest.tribuna === 'Popular' ? 'Popular' : 'Occidente')
            }
          }
        },
        onGoalReplay: (hud) => setGolesHud(hud),
        onPitchPlay: (hud) => setPitchHud(hud),
        onPitchKick: (area) => trackEvent('pitch_ball_kick', { area }),
        onPitchGoal: (end, goals) => trackEvent('pitch_goal_scored', { end, goals_count: goals }),
        onLiveMatch: (hud) => setLiveMatchHud(hud),
        onMemorialClick: () => {
          if (!tributeOpenRef.current) openTributeRef.current?.('memorial_3d')
        },
      },
      date,
      minutes,
    )
    engineRef.current = engine
    engine.setPinsVisible(false)
    if (shared.date || shared.minutes != null) {
      engine.setDateTime(date, minutes, shared.preset as LightId | undefined)
    }
    engine.setPreset(preset)
    engine.setWeather(skyRef.current)
    if (shared.minutes != null) engine.setDateTime(date, shared.minutes, preset)
    if (shared.matchday) engine.setMatchday(true)
    ambienceRef.current.setMatchday(Boolean(shared.matchday))
    if (shared.sector) {
      const restored = engine.findSeat(shared.sector, shared.fila || 4, shared.asiento || 8)
        ?? engine.findSeat(shared.sector, 1, 1)
        if (restored) {
        setSeat(restored)
        setPoiId('')
        setTribuna(restored.tribuna === 'Oriente' ? 'Oriente' : restored.tribuna === 'Popular' ? 'Popular' : 'Occidente')
        engine.highlightSeat(restored)
        if (shared.firstPerson) {
          engine.enterFirstPerson(restored.eye)
          setFirstPerson(true)
        } else {
          engine.flyToSeat(restored, true)
        }
      }
    } else if (shared.firstPerson) {
      engine.enterFirstPerson()
      setFirstPerson(true)
    } else if (shared.poi) {
      const found = POIS.find((item) => item.id === shared.poi)
      if (found?.id === TRIBUTE_POI_ID) {
        setTributeOpen(true)
        setPoiId(found.id)
        engine.openTributeView()
        trackEvent('tribute_open', { source: 'poi' })
      } else if (found) {
        engine.flyToPoi(found)
      }
    }
    window.setTimeout(() => {
      const current = engine.getDateTime()
      setMinutes(current.minutes)
      refreshSun(null, current.dateIso, current.minutes)
    }, 50)
    return () => {
      engine.dispose()
      engineRef.current = null
      ambienceRef.current.stop()
    }
    // Arranque único; el estado inicial ya leyó el enlace compartido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    engineRef.current?.setPinsVisible(pinsOn)
  }, [pinsOn])

  useEffect(() => {
    const onResize = () => setRealPhotoMobile(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!ambience) return
    const id = window.setInterval(() => {
      ambienceRef.current.setInsideBowl(engineRef.current?.isInsideBowl() ?? true)
    }, 700)
    return () => window.clearInterval(id)
  }, [ambience])

  useEffect(() => {
    if (!tourOn || !tourPlaying || capturing) return
    const id = window.setInterval(() => {
      setTourIndex((index) => (index + 1) % TOUR_IDS.length)
    }, 6500)
    return () => window.clearInterval(id)
  }, [tourOn, tourPlaying, capturing])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return
      if (event.key === 'Escape') {
        setSheet(null)
        setMenuOpen(false)
        setAforoOpen(false)
        return
      }
      if (event.key === 'g' || event.key === 'G') {
        event.preventDefault()
        togglePitchRef.current?.()
        return
      }
      if (event.code !== 'Space' && event.key !== ' ') return
      if (pitchOpenRef.current) return
      if (seatNavRef.current?.mode !== 'standing') return
      event.preventDefault()
      sitHere()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // sitHere lee el asiento más cercano desde el motor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!tourOn || capturing) return
    const next = POIS.find((item) => item.id === TOUR_IDS[tourIndex])
    if (!next) return
    setPoiId(next.id)
    engineRef.current?.flyToPoi(next)
  }, [tourOn, tourIndex, capturing])

  const refreshSun = (targetSeat: SeatRecord | null, iso = date, mins = minutes) => {
    const engine = engineRef.current
    if (!engine) return
    const point = targetSeat?.eye ?? new Vector3(0, 1.6, 0)
    const status = engine.sunStatusAt(point, iso, mins)
    setSunStatus(status)
    setTimeline(engine.hourlyStatuses(point, iso))
  }

  const fallbackPoint = () => {
    const found = engineRef.current?.findSeat(sectorId, fila, asiento) ?? engineRef.current?.findSeat('occidente-b', 4, 8)
    return found?.eye ?? new Vector3(0, 8, 0)
  }

  const showToast = (text: string) => {
    setToast(text)
    window.setTimeout(() => setToast(''), 2800)
  }

  const closePanels = () => {
    setSheet(null)
    setMenuOpen(false)
    setAforoOpen(false)
    setModal(null)
  }

  const togglePins = () => {
    const next = !pinsOn
    setPinsOn(next)
    trackEvent('pins_toggle', { enabled: next })
  }

  const applyPreset = (next: LightPreset) => {
    trackEvent('lighting_mode_change', { mode: next })
    setPreset(next)
    engineRef.current?.setPreset(next)
    const current = engineRef.current?.getDateTime()
    if (current) setMinutes(current.minutes)
    refreshSun(seat, date, current?.minutes ?? minutes)
  }

  const openTribute = (source: TributeOpenSource) => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (golesOpen) {
      engineRef.current?.closeGoalReplay()
      setGolesOpen(false)
    }
    if (pitchOpen) closePitch()
    if (recibimientoOpen) closeRecibimiento()
    if (compareOpenRef.current) closeSectorCompare(false)
    if (realPhotoOpenRef.current) setRealPhotoOpen(false)
    if (engineRef.current?.isSeatNavActive()) engineRef.current.exitSeatNav()
    closePanels()
    setSeatNav(null)
    setFirstPerson(false)
    setSeat(null)
    engineRef.current?.highlightSeat(null)
    setPoiId(TRIBUTE_POI_ID)
    setTributeOpen(true)
    engineRef.current?.openTributeView()
    if (viewMode === '2d') setViewMode('3d')
    trackEvent('tribute_open', { source })
  }
  openTributeRef.current = openTribute

  const closeTribute = (restore = true) => {
    if (restore) engineRef.current?.closeTributeView()
    else engineRef.current?.dismissTribute()
    setTributeOpen(false)
    setTributeLights(false)
    if (restore) {
      setFirstPerson(engineRef.current?.isFirstPerson() ?? false)
    }
  }

  const selectTributeYear = (year: number) => {
    setTributeYear(year)
    trackEvent('tribute_milestone_select', { year })
  }

  const toggleTributeLights = () => {
    const next = !tributeLights
    setTributeLights(next)
    engineRef.current?.setTributeLights(next)
    trackEvent('tribute_lights_toggle', { active: next })
  }

  const goPoi = (next: Poi, source: PoiSource) => {
    trackEvent('poi_select', { poi_id: next.id, poi_name: next.name, source })
    if (next.id === TRIBUTE_POI_ID) {
      openTribute('poi')
      return
    }
    if (tributeOpen) closeTribute(false)
    if (recibimientoOpen) closeRecibimiento()
    if (pitchOpen) closePitch()
    setPoiId(next.id)
    setSeat(null)
    engineRef.current?.highlightSeat(null)
    engineRef.current?.flyToPoi(next)
    closePanels()
    setFirstPerson(false)
    setSeatNav(null)
  }

  const currentSeat = () => engineRef.current?.findSeat(sectorId, fila, asiento) ?? null

  const viewSeat = (walk: boolean) => {
    const next = currentSeat()
    if (!next) return
    if (!walk) {
      trackEvent('seat_view_click', {
        tribuna: next.tribuna,
        sector: next.sector,
        fila: next.fila,
        asiento: next.asiento,
      })
    } else {
      trackEvent('walk_mode_toggle', { enabled: true })
    }
    setSeat(next)
    setPoiId('')
    engineRef.current?.highlightSeat(next)
    refreshSun(next)
    if (walk) {
      engineRef.current?.enterFirstPerson(next.eye, undefined)
      setFirstPerson(true)
      setSeatNav(null)
    } else {
      engineRef.current?.flyToSeat(next, true)
      setFirstPerson(false)
    }
    closePanels()
  }

  const walkToSeat = () => {
    const next = currentSeat()
    if (!next) return
    trackEvent('walk_to_seat_start', {
      tribuna: next.tribuna,
      sector: next.sector,
      fila: next.fila,
      asiento: next.asiento,
    })
    setSeat(next)
    setPoiId('')
    engineRef.current?.highlightSeat(next)
    refreshSun(next)
    engineRef.current?.startWalkToSeat(next)
    setFirstPerson(true)
    closePanels()
  }

  const applySeatSelection = (next: SeatRecord) => {
    setSeat(next)
    setSectorId(next.sectorId)
    setFila(next.fila)
    setAsiento(next.asiento)
    setTribuna(next.tribuna === 'Oriente' ? 'Oriente' : next.tribuna === 'Popular' ? 'Popular' : 'Occidente')
    engineRef.current?.highlightSeat(next)
    refreshSun(next)
  }

  const standUp = () => {
    const current = seatNavRef.current?.seat ?? seat
    if (!current) return
    trackEvent('seat_stand_up', {
      tribuna: current.tribuna,
      sector: current.sector,
      fila: current.fila,
      asiento: current.asiento,
    })
    engineRef.current?.standUp()
  }

  const sitHere = () => {
    const next = engineRef.current?.sitHere()
    if (!next) return
    trackEvent('seat_sit_here', {
      tribuna: next.tribuna,
      sector: next.sector,
      fila: next.fila,
      asiento: next.asiento,
    })
    applySeatSelection(next)
  }

  const leaveStand = () => {
    engineRef.current?.exitSeatNav()
    setSeatNav(null)
    setFirstPerson(false)
  }

  const shareStateFor = useCallback((includeSeat: boolean): ShareState => {
    const current = engineRef.current?.getDateTime()
    const chosen = includeSeat ? (seat ?? engineRef.current?.findSeat(sectorId, fila, asiento) ?? null) : null
    const tribunaId: TribunaId = chosen?.tribuna === 'Oriente' ? 'oriente' : chosen?.tribuna === 'Popular' ? 'popular' : 'occidente'
    return {
      preset: current?.preset ?? preset,
      date: current?.dateIso ?? date,
      minutes: current?.minutes ?? minutes,
      matchday,
      poi: chosen ? undefined : poiId || undefined,
      tribuna: chosen ? tribunaId : undefined,
      sector: chosen?.sectorId,
      fila: chosen?.fila,
      asiento: chosen?.asiento,
      firstPerson,
    }
  }, [asiento, date, fila, firstPerson, matchday, minutes, poiId, preset, seat, sectorId])

  const previewShareUrl = useCallback((includeSeat: boolean) => composeShareUrl(shareStateFor(includeSeat)), [shareStateFor])

  const commitShareUrl = useCallback((includeSeat: boolean) => writeShareState(shareStateFor(includeSeat)), [shareStateFor])

  const openShare = () => {
    setSheet(null)
    setMenuOpen(false)
    setAforoOpen(false)
    setModal('compartir')
    trackEvent('share_modal_open')
  }

  const toggleAmbience = async () => {
    const on = await ambienceRef.current.toggle()
    ambienceRef.current.setMatchday(matchday)
    ambienceRef.current.setInsideBowl(engineRef.current?.isInsideBowl() ?? true)
    setAmbience(on)
    if (recibimientoOpen) {
      ambienceRef.current.setReception(on)
      setRecibimientoAudio(on)
    }
    trackEvent('audio_toggle', { enabled: on })
  }

  const applyOccupancy = (level: OccupancyLevel, source: 'seated' | 'hud') => {
    engineRef.current?.setOccupancy(level)
    const crowdOn = level !== 'vacio'
    ambienceRef.current.setMatchday(crowdOn)
    setOccupancy(level)
    setMatchday(crowdOn)
    if (!crowdOn) {
      engineRef.current?.setCrowdStanding(false)
      setCrowdStanding(false)
    }
    trackEvent('sightline_occupancy_select', { level, source })
  }

  const applyCrowdStanding = (standing: boolean) => {
    if (occupancy === 'vacio') return
    engineRef.current?.setCrowdStanding(standing)
    setCrowdStanding(standing)
    const current = seatNav?.mode === 'standing' ? seatNav.nearest : seatNav?.seat ?? seat
    trackEvent('sightline_standing_toggle', {
      standing,
      stand: current?.tribuna ?? '',
      row: current?.fila ?? 0,
    })
  }

  const toggleMatchday = () => {
    const next = !matchday
    engineRef.current?.setMatchday(next)
    const level = engineRef.current?.getOccupancy() ?? (next ? 'medio' : 'vacio')
    ambienceRef.current.setMatchday(next)
    setMatchday(next)
    setOccupancy(level)
    if (!next) {
      engineRef.current?.setCrowdStanding(false)
      setCrowdStanding(false)
    }
    trackEvent('matchday_toggle', { enabled: next })
  }

  const enterWalk = (spotId?: string) => {
    if (!firstPerson) trackEvent('walk_mode_toggle', { enabled: true })
    const spot = WALK_SPOTS.find((item) => item.id === spotId) ?? WALK_SPOTS[3]
    engineRef.current?.teleportFirstPerson(spot.u, spot.v, spot.lookU, spot.lookV, spot.lookY)
    setFirstPerson(true)
    setSeat(null)
    setSeatNav(null)
    setPoiId('')
    closePanels()
  }

  const seatForRow = (row: number) => {
    const safeAsiento = Math.min(Math.max(1, asiento), sector.seats)
    return engineRef.current?.findSeat(sectorId, row, safeAsiento)
      ?? engineRef.current?.findSeat(sectorId, row, 1)
      ?? null
  }

  const refreshCompare = (iso = date, mins = minutes, rebuildTimelines = true, selectedFila = fila) => {
    const engine = engineRef.current
    if (!engine) return
    const rows = representativeRows(sector.rows, selectedFila)
    setCompareSamples((prev) => rows.map((row) => {
      const point = seatForRow(row)?.eye ?? fallbackPoint()
      const previous = prev.find((item) => item.fila === row)
      return {
        fila: row,
        status: engine.sunStatusAt(point, iso, mins),
        timeline: rebuildTimelines || !previous
          ? engine.dayStatuses(point, iso, COMPARE_DAY_START, COMPARE_DAY_END, COMPARE_DAY_STEP)
          : previous.timeline,
      }
    }))
  }

  const applyLiveClock = (iso: string, mins: number) => {
    engineRef.current?.setDateTime(iso, mins)
    const current = engineRef.current?.getDateTime()
    if (current) setPreset(current.preset)
  }

  const applySky = (next: LimaSky, source: 'manual' | 'open_meteo') => {
    setSky(next)
    engineRef.current?.setWeather(next)
    trackEvent('sun_weather_select', { weather: next, source })
  }

  const applyForecastToSky = (iso: string, mins: number, forecast: LimaForecast | null, trackFetch: boolean) => {
    const resolved = resolveLiveWeather(forecast, iso, mins)
    if (trackFetch) trackEvent('sun_weather_live_fetch', { status: resolved.status })
    if (resolved.status !== 'ok' || !resolved.sky || !resolved.sample) {
      setLiveBadge('')
      setWeatherMessage(resolved.message ?? WEATHER_FETCH_ERROR)
      return
    }
    setLiveBadge(liveWeatherBadge(resolved.sample))
    setWeatherMessage('')
    if (resolved.sky !== skyRef.current) applySky(resolved.sky, 'open_meteo')
    else engineRef.current?.setWeather(resolved.sky)
  }

  const syncLiveWeather = async (iso: string, mins: number, forceFetch = false) => {
    if (!liveWeatherRef.current && !forceFetch) return
    if (forecastRef.current && !forceFetch) {
      applyForecastToSky(iso, mins, forecastRef.current, false)
      return
    }
    setLiveBusy(true)
    try {
      const forecast = await fetchLimaForecast()
      forecastRef.current = forecast
      applyForecastToSky(iso, mins, forecast, true)
    } catch {
      forecastRef.current = null
      applyForecastToSky(iso, mins, null, true)
    } finally {
      setLiveBusy(false)
    }
  }

  const selectSky = (next: LimaSky) => {
    setLiveWeather(false)
    liveWeatherRef.current = false
    setLiveBadge('')
    setWeatherMessage('')
    applySky(next, 'manual')
  }

  const toggleLiveWeather = () => {
    const next = !liveWeather
    setLiveWeather(next)
    liveWeatherRef.current = next
    if (!next) {
      setLiveBadge('')
      setWeatherMessage('')
      return
    }
    void syncLiveWeather(date, minutes, true)
  }

  const openSun = () => {
    const next = currentSeat()
    if (next) setSeat(next)
    refreshSun(next ?? seat)
    if (compareRows) refreshCompare()
    setMenuOpen(false)
    setAforoOpen(false)
    setModal(null)
    setSheet('ambiente')
  }

  const toggleSheet = (next: NavSheet) => {
    setMenuOpen(false)
    setAforoOpen(false)
    setModal(null)
    if (sheet === next) {
      setSheet(null)
      return
    }
    if (next === 'explorar') trackEvent('explore_open')
    if (next === 'butacas') trackEvent('seat_selector_open')
    if (next === 'ambiente') {
      const seatNow = currentSeat()
      if (seatNow) setSeat(seatNow)
      refreshSun(seatNow ?? seat)
      if (compareRows) refreshCompare()
    }
    setSheet(next)
  }

  const toggleCompareRows = () => {
    const next = !compareRows
    setCompareRows(next)
    trackEvent('sun_compare_rows_toggle', { enabled: next, tribuna, sector: sector.name })
    if (next) refreshCompare()
  }

  const selectCompareRow = (nextFila: number) => {
    setFila(nextFila)
    const next = seatForRow(nextFila)
    if (next) {
      setSeat(next)
      engineRef.current?.highlightSeat(next)
      engineRef.current?.flyToSeat(next)
      refreshSun(next)
    }
    trackEvent('sun_compare_row_select', { tribuna, sector: sector.name, fila: nextFila })
    refreshCompare(date, minutes, true, nextFila)
  }

  const onCompareClock = (next: number) => {
    setMinutes(next)
    applyLiveClock(date, next)
    refreshSun(seat ?? currentSeat(), date, next)
    refreshCompare(date, next, false)
    if (liveWeather) void syncLiveWeather(date, next)
  }

  const onSectorPick = (id: string) => {
    const next = SECTORS.find((item) => item.id === id)
    if (!next || next.closed) return
    setSectorId(id)
    setTribuna(next.tribuna)
    setFila(1)
    setAsiento(1)
  }

  const selectedMatch = matchById(golesHud.matchId)
  const selectedGoal = goalByIndex(selectedMatch, golesHud.index)

  const trackGoalPlay = (index: number, matchId = golesHud.matchId) => {
    const match = matchById(matchId)
    const goal = goalByIndex(match, index)
    trackEvent('goal_replay_play', {
      match_id: match.id,
      match_year: match.year,
      opponent: match.opponent,
      goal_index: goal.index,
      minute: goal.minute,
      scorer: goal.scorer,
      team: goal.team,
    })
  }

  const openGoles = () => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (tributeOpen) closeTribute(false)
    if (recibimientoOpen) closeRecibimiento()
    if (pitchOpen) closePitch()
    if (compareOpenRef.current) closeSectorCompare(false)
    if (realPhotoOpenRef.current) setRealPhotoOpen(false)
    closePanels()
    setGolesOpen(true)
    engineRef.current?.openGoalReplay(golesHud.index || 1)
    if (viewMode === '2d') setViewMode('3d')
    trackEvent('goal_replay_open')
    trackGoalPlay(golesHud.index || 1)
  }

  const closeGoles = () => {
    engineRef.current?.closeGoalReplay()
    setGolesOpen(false)
  }

  const selectGoles = (index: number) => {
    engineRef.current?.selectGoalReplay(index)
    trackGoalPlay(index)
  }

  const selectGolesMatch = (matchId: string) => {
    const match = matchById(matchId)
    engineRef.current?.selectGoalMatch(match.id)
    trackEvent('goals_match_select', {
      match_id: match.id,
      match_year: match.year,
      opponent: match.opponent,
    })
    trackGoalPlay(1, match.id)
  }

  const toggleGolesPlay = () => {
    const next = !golesHud.playing
    engineRef.current?.setGoalReplayPlaying(next)
    if (next) trackGoalPlay(golesHud.index)
  }

  const replayGoles = () => {
    engineRef.current?.replayCurrentGoal()
    trackGoalPlay(golesHud.index)
  }

  const toggleGolesSpeed = () => {
    engineRef.current?.toggleGoalReplaySpeed()
  }

  const viewGolesFromSeat = () => {
    const next = seat ?? currentSeat()
    if (!next) {
      showToast('Elige una butaca para ver el gol desde ahí.')
      return
    }
    setSeat(next)
    engineRef.current?.highlightSeat(next)
    if (seatNav?.mode === 'seated' || seatNav?.mode === 'standing') {
      engineRef.current?.lookAtPitch()
    } else {
      engineRef.current?.flyToSeat(next)
      setFirstPerson(false)
    }
    trackEvent('goal_replay_camera', { mode: 'seat' })
  }

  const viewGolesBroadcast = () => {
    if (engineRef.current?.isSeatNavActive()) engineRef.current.exitSeatNav()
    engineRef.current?.flyToGoalBroadcast()
    setFirstPerson(false)
    setSeatNav(null)
    trackEvent('goal_replay_camera', { mode: 'broadcast' })
  }

  const openRecibimiento = () => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (golesOpen) {
      engineRef.current?.closeGoalReplay()
      setGolesOpen(false)
    }
    if (tributeOpen) closeTribute(false)
    if (pitchOpen) closePitch()
    if (compareOpenRef.current) closeSectorCompare(false)
    if (realPhotoOpenRef.current) setRealPhotoOpen(false)
    if (engineRef.current?.isSeatNavActive()) engineRef.current.exitSeatNav()
    closePanels()
    setSeatNav(null)
    setFirstPerson(false)
    recibimientoPrevRef.current = { preset, matchday, ambience, occupancy, crowdStanding }
    engineRef.current?.openReception()
    const current = engineRef.current?.getDateTime()
    if (current) {
      setPreset(current.preset)
      setMinutes(current.minutes)
    }
    setMatchday(true)
    setOccupancy('lleno')
    setCrowdStanding(true)
    ambienceRef.current.setMatchday(true)
    setRecibimientoOpen(true)
    setRecibimientoCamera('occidente')
    setRecibimientoFlares(true)
    setRecibimientoConfetti(true)
    setRecibimientoAudio(ambience)
    if (ambience) ambienceRef.current.setReception(true)
    if (viewMode === '2d') setViewMode('3d')
    trackEvent('reception_mode_open')
  }

  const closePitch = () => {
    engineRef.current?.exitPitchMode()
    setPitchOpen(false)
    setJoy({ x: 0, y: 0 })
    engineRef.current?.setJoystick(0, 0)
    const seated = engineRef.current?.isSeatNavActive() ?? false
    setFirstPerson(seated || (engineRef.current?.isFirstPerson() ?? false))
    if (!seated) setSeatNav(null)
  }

  const openPitch = () => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (golesOpen) {
      engineRef.current?.closeGoalReplay()
      setGolesOpen(false)
    }
    if (tributeOpen) closeTribute(false)
    if (recibimientoOpen) closeRecibimiento()
    if (compareOpenRef.current) closeSectorCompare(false)
    if (realPhotoOpenRef.current) setRealPhotoOpen(false)
    closePanels()
    pitchPrevFirstPerson.current = firstPerson
    engineRef.current?.enterPitchMode()
    setPitchOpen(true)
    setFirstPerson(true)
    setSeatNav(null)
    if (viewMode === '2d') setViewMode('3d')
    trackEvent('pitch_mode_enter')
  }

  const togglePitch = () => {
    if (pitchOpenRef.current) closePitch()
    else openPitch()
  }
  togglePitchRef.current = togglePitch

  const toggleLiveMatch = () => {
    const next = engineRef.current?.toggleLiveMatch() ?? !liveMatchOn
    setLiveMatchOn(next)
    trackEvent('live_match_mode_toggle', { active: next })
  }

  const closeRecibimiento = () => {
    engineRef.current?.closeReception()
    const prev = recibimientoPrevRef.current
    recibimientoPrevRef.current = null
    ambienceRef.current.setReception(false)
    if (prev) {
      setPreset(prev.preset)
      setMatchday(prev.matchday)
      setOccupancy(prev.occupancy)
      setCrowdStanding(prev.crowdStanding)
      ambienceRef.current.setMatchday(prev.matchday)
      if (!prev.ambience && ambienceRef.current.playing) {
        ambienceRef.current.stop()
        setAmbience(false)
      }
      const current = engineRef.current?.getDateTime()
      if (current) setMinutes(current.minutes)
    }
    setRecibimientoOpen(false)
    setRecibimientoAudio(false)
    setFirstPerson(engineRef.current?.isFirstPerson() ?? false)
  }

  const selectRecibimientoCamera = (angle: ReceptionCamera) => {
    if (angle === 'seat') {
      const next = seat ?? currentSeat()
      if (!next) {
        showToast('Elige una butaca para ver el recibimiento desde ahí.')
        return
      }
      setSeat(next)
      engineRef.current?.highlightSeat(next)
      engineRef.current?.flyToReceptionCamera('seat', next)
      setFirstPerson(false)
      setSeatNav(null)
    } else {
      engineRef.current?.flyToReceptionCamera(angle)
      setFirstPerson(false)
      setSeatNav(null)
    }
    setRecibimientoCamera(angle)
    trackEvent('reception_camera_select', { angle })
  }

  const toggleRecibimientoFlares = () => {
    const next = !recibimientoFlares
    setRecibimientoFlares(next)
    engineRef.current?.setReceptionFlaresSmoke(next)
    trackEvent('reception_effects_toggle', { effect: 'flares_smoke', active: next })
  }

  const toggleRecibimientoConfetti = () => {
    const next = !recibimientoConfetti
    setRecibimientoConfetti(next)
    engineRef.current?.setReceptionConfetti(next)
    trackEvent('reception_effects_toggle', { effect: 'confetti', active: next })
  }

  const toggleRecibimientoAudio = async () => {
    const next = !recibimientoAudio
    if (next) {
      if (!ambienceRef.current.playing) {
        await ambienceRef.current.start()
        setAmbience(true)
      }
      ambienceRef.current.setMatchday(true)
      ambienceRef.current.setReception(true)
      ambienceRef.current.setInsideBowl(engineRef.current?.isInsideBowl() ?? true)
    } else {
      ambienceRef.current.setReception(false)
      const prev = recibimientoPrevRef.current
      if (prev && !prev.ambience && ambienceRef.current.playing) {
        ambienceRef.current.stop()
        setAmbience(false)
      } else {
        ambienceRef.current.setMatchday(true)
      }
    }
    setRecibimientoAudio(next)
    trackEvent('reception_effects_toggle', { effect: 'audio', active: next })
  }

  const compareSeatFor = (sectorIdValue: string, filaValue: number, asientoValue?: number) => {
    const sectorDef = sectorById(sectorIdValue)
    const seatNo = asientoValue ?? middleAsiento(sectorDef)
    return engineRef.current?.findSeat(sectorIdValue, filaValue, seatNo)
      ?? engineRef.current?.findSeat(sectorIdValue, filaValue, 1)
      ?? engineRef.current?.findSeat(sectorIdValue, 1, 1)
      ?? null
  }

  const refreshCompareSides = (
    nextA = compareA,
    nextB = compareB,
    iso = date,
    mins = minutes,
  ) => {
    const engine = engineRef.current
    if (!engine) return
    const seatA = compareSeatFor(nextA.sectorId, nextA.fila)
    const seatB = compareSeatFor(nextB.sectorId, nextB.fila)
    if (seatA && seatB) engine.setCompareSeats(seatA, seatB)
    setCompareA({
      ...nextA,
      status: seatA ? engine.sunStatusAt(seatA.eye, iso, mins) : nextA.status,
    })
    setCompareB({
      ...nextB,
      status: seatB ? engine.sunStatusAt(seatB.eye, iso, mins) : nextB.status,
    })
  }

  const closeSectorCompare = (restore = true) => {
    engineRef.current?.closeSectorCompare(restore)
    setCompareOpen(false)
    if (restore) {
      const seated = engineRef.current?.isSeatNavActive() ?? false
      setFirstPerson(seated || (engineRef.current?.isFirstPerson() ?? false))
      if (!seated) setSeatNav(null)
    } else {
      setSeatNav(null)
      setFirstPerson(false)
    }
  }

  const openSectorCompare = (source: 'hud' | 'butaca' | 'seated') => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (golesOpen) {
      engineRef.current?.closeGoalReplay()
      setGolesOpen(false)
    }
    if (tributeOpen) closeTribute(false)
    if (recibimientoOpen) closeRecibimiento()
    if (pitchOpen) closePitch()
    if (realPhotoOpenRef.current) setRealPhotoOpen(false)

    const selected = seat ?? (source === 'butaca' || source === 'seated' ? currentSeat() : null)
    const defaults = defaultCompareSectors(selected?.sectorId)
    const sectorA = selected?.sectorId ?? defaults.sectorA
    const sectorB = defaults.sectorB === sectorA
      ? (sectorA === 'occidente-c' ? 'oriente-1955' : 'occidente-c')
      : defaults.sectorB
    const defA = sectorById(sectorA)
    const filaA = selected?.fila ?? compareFila(sectorA, 'media')
    const filaB = compareFila(sectorB, 'media')
    const nextA: CompareSideView = {
      sectorId: sectorA,
      fila: filaA,
      rowLevel: rowLevelFromFila(filaA, defA.rows),
      status: 'directo',
    }
    const nextB: CompareSideView = {
      sectorId: sectorB,
      fila: filaB,
      rowLevel: 'media',
      status: 'directo',
    }
    const seatA = compareSeatFor(sectorA, filaA, selected?.asiento)
    const seatB = compareSeatFor(sectorB, filaB)
    if (!seatA || !seatB) {
      showToast('No se pudieron cargar esas butacas para comparar.')
      return
    }
    closePanels()
    setSeatNav(null)
    setFirstPerson(false)
    engineRef.current?.openSectorCompare(seatA, seatB)
    const engine = engineRef.current
    setCompareA({
      ...nextA,
      status: engine ? engine.sunStatusAt(seatA.eye, date, minutes) : 'directo',
    })
    setCompareB({
      ...nextB,
      status: engine ? engine.sunStatusAt(seatB.eye, date, minutes) : 'directo',
    })
    setCompareOpen(true)
    if (viewMode === '2d') setViewMode('3d')
    trackEvent('compare_sectors_open', { sector_a: sectorA, sector_b: sectorB })
  }

  const closeRealPhoto = () => {
    setRealPhotoOpen(false)
  }

  const openRealPhoto = (source: 'seated_hud' | 'seat_modal') => {
    if (tourOn) {
      setTourOn(false)
      setTourPlaying(false)
    }
    if (golesOpen) {
      engineRef.current?.closeGoalReplay()
      setGolesOpen(false)
    }
    if (tributeOpen) closeTribute(false)
    if (recibimientoOpen) closeRecibimiento()
    if (pitchOpen) closePitch()
    if (compareOpenRef.current) closeSectorCompare(true)

    const seated = seatNavRef.current
    const selected = seated?.mode === 'standing'
      ? seated.nearest
      : seated?.seat ?? seat ?? (source === 'seat_modal' ? currentSeat() : null)
    const stand = normalizeStandId(selected?.tribuna ?? tribuna)
    const photos = getPhotosForStand(stand)
    const primary = photos[0]
    setRealPhotoStand(stand)
    setRealPhotoId(primary.id)
    setRealPhotoLayout('side')
    closePanels()
    if (source === 'seat_modal' && selected && !engineRef.current?.isSeatNavActive()) {
      setSeat(selected)
      setPoiId('')
      engineRef.current?.highlightSeat(selected)
      engineRef.current?.flyToSeat(selected, true)
      setFirstPerson(false)
      refreshSun(selected)
    }
    setRealPhotoOpen(true)
    trackEvent('real_photo_open', { stand, photo_id: primary.id, source })
  }

  const selectRealPhoto = (photoId: string) => {
    if (photoId === realPhotoId) return
    setRealPhotoId(photoId)
    trackEvent('real_photo_switch', { photo_id: photoId, stand: realPhotoStand })
  }

  const changeCompareSector = (side: CompareSide, nextSector: string) => {
    const current = side === 'a' ? compareA : compareB
    const filaNext = compareFila(nextSector, current.rowLevel)
    const next = {
      sectorId: nextSector,
      fila: filaNext,
      rowLevel: current.rowLevel,
      status: current.status,
    }
    const nextA = side === 'a' ? next : compareA
    const nextB = side === 'b' ? next : compareB
    refreshCompareSides(nextA, nextB)
    trackEvent('compare_sectors_change', { side, sector: nextSector, row_level: current.rowLevel })
  }

  const changeCompareRow = (side: CompareSide, level: RowLevel) => {
    const current = side === 'a' ? compareA : compareB
    const next = {
      ...current,
      fila: compareFila(current.sectorId, level),
      rowLevel: level,
    }
    const nextA = side === 'a' ? next : compareA
    const nextB = side === 'b' ? next : compareB
    refreshCompareSides(nextA, nextB)
    trackEvent('compare_sectors_change', { side, sector: current.sectorId, row_level: level })
  }

  const pickCompareSide = (side: CompareSide) => {
    const current = side === 'a' ? compareA : compareB
    const next = compareSeatFor(current.sectorId, current.fila)
    if (!next) return
    engineRef.current?.pickCompareSeat(next)
    setCompareOpen(false)
    applySeatSelection(next)
    setPoiId('')
    setFirstPerson(true)
    trackEvent('compare_sectors_pick', { sector: current.sectorId, side })
  }

  const onSectorCompareClock = (next: number) => {
    setMinutes(next)
    applyLiveClock(date, next)
    refreshSun(seat ?? currentSeat(), date, next)
    refreshCompareSides(compareA, compareB, date, next)
    if (liveWeather) void syncLiveWeather(date, next)
  }

  const immersive = golesOpen || tributeOpen || recibimientoOpen || pitchOpen || compareOpen
  const seatedMode = seatNav?.mode === 'seated' || seatNav?.mode === 'standing'
  const walkMode = firstPerson && !seatNav && !pitchOpen
  const walkingToSeat = seatNav?.mode === 'walking'
  const hideMainChrome = cleanUi || immersive || walkMode || walkingToSeat
  const nightLight = preset === 'noche' || preset === 'atardecer'
  const occupancyLabel = occupancy === 'vacio' ? 'Vacío' : occupancy === 'medio' ? 'Medio' : 'Lleno'
  const seatedSeat = seatNav?.mode === 'standing' ? seatNav.nearest : seatNav?.mode === 'seated' ? seatNav.seat : seat

  return (
    <div className={`stage ${capturing ? 'capturing' : ''} ${cleanUi ? 'clean-ui' : ''} ${seatNav ? `seat-nav seat-nav-${seatNav.mode}` : ''} ${golesOpen ? 'goles-open' : ''} ${tributeOpen ? 'tribute-open' : ''} ${recibimientoOpen ? 'recibimiento-open' : ''} ${pitchOpen ? 'pitch-open' : ''} ${liveMatchOn ? 'live-match' : ''} ${compareOpen ? 'compare-open' : ''} ${realPhotoOpen ? 'real-photo-open' : ''} ${sheet ? 'sheet-open' : ''}`}>
      <canvas ref={canvasRef} />

      <div className="pins">
        {POIS.map((item) => (
          <button
            key={item.id}
            ref={(el) => { pinRefs.current[item.id] = el }}
            className="pin"
            style={{ display: 'none' }}
            onClick={() => goPoi(item, 'pin_3d')}
            aria-label={item.name}
          >
            {item.n}
          </button>
        ))}
      </div>

      {cleanUi && !capturing && (
        <button className="show-ui-pill glass" onClick={() => setCleanUi(false)} aria-label="Mostrar interfaz">
          <IconEye />
          Mostrar UI
        </button>
      )}

      {!hideMainChrome && !seatedMode && (
        <header className="nav-top">
          <div className="nav-brand glass">
            <Crest />
            <div>
              <strong>Gallardo 3D</strong>
              <span>Rímac · Lima</span>
            </div>
          </div>
          <div className="nav-tools">
            <button
              type="button"
              className={`nav-icon glass ${sheet === 'ambiente' ? 'on' : ''}`}
              aria-label="Luz y clima"
              aria-pressed={sheet === 'ambiente'}
              onClick={() => toggleSheet('ambiente')}
            >
              <IconSunMoon night={nightLight} />
            </button>
            <button
              type="button"
              className={`nav-icon glass ${ambience ? 'on' : ''}`}
              aria-label={ambience ? 'Silenciar audio ambiente' : 'Activar audio ambiente'}
              aria-pressed={ambience}
              onClick={() => void toggleAmbience()}
            >
              <IconAudio on={ambience} />
            </button>
            <div className="nav-menu-wrap">
              <button
                type="button"
                className={`nav-icon glass ${menuOpen ? 'on' : ''}`}
                aria-label="Más opciones"
                aria-expanded={menuOpen}
                onClick={() => {
                  setSheet(null)
                  setMenuOpen((open) => !open)
                }}
              >
                <IconMore />
              </button>
              {menuOpen && (
                <>
                  <button type="button" className="nav-dismiss" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />
                  <div className="nav-menu glass" role="menu">
                    <button type="button" role="menuitem" onClick={openShare}>Compartir</button>
                    <button type="button" role="menuitem" aria-pressed={pinsOn} onClick={togglePins}>
                      Pines 3D · {pinsOn ? 'On' : 'Off'}
                    </button>
                    <button type="button" role="menuitem" onClick={() => {
                      setMenuOpen(false)
                      setCleanUi(true)
                    }}>Modo limpio (Ocultar UI)</button>
                    <button type="button" role="menuitem" onClick={() => {
                      setMenuOpen(false)
                      openRecibimiento()
                    }}>Recibimiento nocturno</button>
                    <button type="button" role="menuitem" aria-pressed={matchday} onClick={() => {
                      toggleMatchday()
                    }}>{matchday ? 'Día de partido · On' : 'Día de partido'}</button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
      )}

      {seatedMode && !immersive && !cleanUi && seatedSeat && (
        <header className="seated-top">
          <button type="button" className="seated-exit glass" onClick={leaveStand}>← Salir</button>
          <button
            type="button"
            className="seated-pill glass"
            aria-label={`${seatedSeat.sector} · Fila ${seatedSeat.fila} · Asiento ${seatedSeat.asiento}`}
            onClick={() => {
              setButacasPane('mapa')
              toggleSheet('butacas')
            }}
          >
            <span className="seated-pill-sector">{seatedSeat.sector}</span>
            <span className="seated-pill-seat">Fila {seatedSeat.fila} · Asiento {seatedSeat.asiento}</span>
          </button>
          <div className="nav-tools">
            <button type="button" className="nav-icon glass" aria-label="Sol y sombra" onClick={openSun}>
              <IconSunMoon night={nightLight} />
            </button>
            <button type="button" className="nav-icon glass" aria-label="Compartir" onClick={openShare}>
              <IconShare />
            </button>
          </div>
        </header>
      )}

      {tourOn && !cleanUi && (
        <div className="tourbar glass">
          <button onClick={() => setTourIndex((i) => (i - 1 + TOUR_IDS.length) % TOUR_IDS.length)}>Anterior</button>
          <button onClick={() => setTourPlaying((v) => !v)}>{tourPlaying ? 'Pausa' : 'Seguir'}</button>
          <button onClick={() => setTourIndex((i) => (i + 1) % TOUR_IDS.length)}>Siguiente</button>
          <p>{POIS.find((item) => item.id === TOUR_IDS[tourIndex])?.name}</p>
          <button onClick={() => {
            setTourOn(false)
            setTourPlaying(false)
            trackEvent('guided_tour_toggle', { action: 'stop' })
          }}>✕ Salir</button>
        </div>
      )}

      {!firstPerson && !seatNav && !compareOpen && !immersive && !cleanUi && (
        <div className="hud cam-cluster">
          <div
            className="compass glass"
            title="Norte verdadero"
            role="button"
            tabIndex={0}
            aria-label="Restablecer norte"
            onClick={() => {
              engineRef.current?.resetNorth()
              trackEvent('compass_reset')
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              engineRef.current?.resetNorth()
              trackEvent('compass_reset')
            }}
          >
            <small>N</small>
            <div className="needle" ref={needleRef} />
          </div>
          <div className="hud-col">
            <button className="cam-desktop-only" onClick={() => engineRef.current?.zoomBy(1.2)} aria-label="Acercar">+</button>
            <button className="cam-desktop-only" onClick={() => engineRef.current?.zoomBy(0.8)} aria-label="Alejar">−</button>
            <button onClick={() => {
              const next = viewMode === '3d' ? '2d' : '3d'
              engineRef.current?.setViewMode(next)
              setViewMode(next)
              trackEvent('camera_mode_toggle', { mode: next })
            }}>{viewMode === '3d' ? '2D' : '3D'}</button>
            <button className="cam-desktop-only" onClick={() => {
              const enabled = !document.fullscreenElement
              if (enabled) void document.documentElement.requestFullscreen()
              else void document.exitFullscreen()
              trackEvent('fullscreen_toggle', { enabled })
            }} aria-label="Pantalla completa">⛶</button>
          </div>
        </div>
      )}

      {!hideMainChrome && !tourOn && !cleanUi && (
        <nav className="nav-dock glass" aria-label="Navegación principal">
          <button type="button" className={sheet === 'explorar' ? 'active' : ''} onClick={() => toggleSheet('explorar')}>
            <IconCompass />
            <span>Explorar</span>
          </button>
          <button type="button" className={sheet === 'butacas' ? 'active' : ''} onClick={() => toggleSheet('butacas')}>
            <IconSeat />
            <span>Butacas</span>
          </button>
          <button type="button" className={sheet === 'experiencias' ? 'active' : ''} onClick={() => toggleSheet('experiencias')}>
            <IconSpark />
            <span>Experiencias</span>
          </button>
          <button type="button" className={sheet === 'ambiente' ? 'active' : ''} onClick={() => toggleSheet('ambiente')}>
            <IconSunMoon night={nightLight} />
            <span>Ambiente</span>
          </button>
        </nav>
      )}

      {firstPerson && !seatNav && !pitchOpen && !cleanUi && (
        <>
          <button className="walk-exit glass" onClick={() => {
            engineRef.current?.exitFirstPerson()
            setFirstPerson(false)
            setSeatNav(null)
            trackEvent('walk_mode_toggle', { enabled: false })
          }}>
            ✕ Salir
          </button>
          <div className="walk-pills">
            {WALK_SPOTS.map((spot) => (
              <button key={spot.id} className="glass" onClick={() => enterWalk(spot.id)}>{spot.name}</button>
            ))}
          </div>
          <div
            className="joystick glass"
            onPointerDown={(event) => {
              const rect = event.currentTarget.getBoundingClientRect()
              const move = (ev: PointerEvent) => {
                const x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
                const y = -(((ev.clientY - rect.top) / rect.height) * 2 - 1)
                const next = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }
                setJoy(next)
                engineRef.current?.setJoystick(next.x, next.y)
              }
              const up = () => {
                setJoy({ x: 0, y: 0 })
                engineRef.current?.setJoystick(0, 0)
                window.removeEventListener('pointermove', move)
                window.removeEventListener('pointerup', up)
              }
              move(event.nativeEvent)
              window.addEventListener('pointermove', move)
              window.addEventListener('pointerup', up)
            }}
          >
            <span style={{ transform: `translate(${joy.x * 28}px, ${-joy.y * 28}px)` }} />
          </div>
          <div className="dpad glass" aria-label="Pad direccional">
            <span />
            <button onPointerDown={() => engineRef.current?.setJoystick(0, 1)} onPointerUp={() => engineRef.current?.setJoystick(0, 0)}>↑</button>
            <span />
            <button onPointerDown={() => engineRef.current?.setJoystick(-1, 0)} onPointerUp={() => engineRef.current?.setJoystick(0, 0)}>←</button>
            <button onPointerDown={() => engineRef.current?.setJoystick(0, -1)} onPointerUp={() => engineRef.current?.setJoystick(0, 0)}>↓</button>
            <button onPointerDown={() => engineRef.current?.setJoystick(1, 0)} onPointerUp={() => engineRef.current?.setJoystick(0, 0)}>→</button>
          </div>
        </>
      )}

      {seatNav?.mode === 'walking' && !cleanUi && (
        <div className="walk-seat-pill glass" role="status">
          <span>{walkPillLabel(seatNav.seat)}</span>
          <button onClick={() => engineRef.current?.toggleWalkPause()}>
            {seatNav.paused ? 'Reanudar' : 'Pausar'}
          </button>
          <button onClick={() => engineRef.current?.turnAroundWalk()}>Dar la vuelta</button>
          <button className="primary" onClick={() => engineRef.current?.skipWalkToSeat()}>Ir al asiento</button>
          <button onClick={leaveStand}>✕ Salir</button>
        </div>
      )}

      {(seatNav?.mode === 'seated' || seatNav?.mode === 'standing') && !immersive && !cleanUi && (
        <>
          {seatNav.sightline && occupancy !== 'vacio' && !aforoOpen && (
            <SightlineBadge report={seatNav.sightline} />
          )}
          <div className="seated-dock glass">
            <button className={seatNav.mode === 'standing' ? 'on' : ''} onClick={() => {
              if (seatNav.mode === 'standing') sitHere()
              else standUp()
            }}>{seatNav.mode === 'standing' ? 'Sentarme' : 'Levantarme'}</button>
            <button className={aforoOpen ? 'on' : ''} onClick={() => {
              setSheet(null)
              setAforoOpen((open) => !open)
            }}>Aforo: {occupancyLabel}</button>
            <button className={realPhotoOpen ? 'on' : ''} onClick={() => {
              if (realPhotoOpen) closeRealPhoto()
              else openRealPhoto('seated_hud')
            }}>Foto real</button>
            <button onClick={() => openSectorCompare('seated')}>Comparar</button>
          </div>
          {aforoOpen && (
            <>
              <button type="button" className="nav-dismiss" aria-label="Cerrar aforo" onClick={() => setAforoOpen(false)} />
              <div className="aforo-pop glass">
                <OccupancyControls
                  occupancy={occupancy}
                  standing={crowdStanding}
                  source="seated"
                  onOccupancy={applyOccupancy}
                  onStanding={applyCrowdStanding}
                />
                {seatNav.sightline && occupancy !== 'vacio' && (
                  <SightlineBadge report={seatNav.sightline} />
                )}
              </div>
            </>
          )}
          {seatNav.mode === 'standing' && (
            <>
              <div className="seat-stand-badge glass">
                <span>{seatBadgeLabel(seatNav.nearest)}</span>
                <button className="primary" onClick={sitHere}>Sentarme aquí</button>
              </div>
              <div className="dpad seat-dpad glass" aria-label="Moverse en la grada">
                <span />
                <button
                  onPointerDown={() => engineRef.current?.setJoystick(0, 1)}
                  onPointerUp={() => engineRef.current?.setJoystick(0, 0)}
                  onPointerLeave={() => engineRef.current?.setJoystick(0, 0)}
                >↑</button>
                <span />
                <button
                  onPointerDown={() => engineRef.current?.setJoystick(-1, 0)}
                  onPointerUp={() => engineRef.current?.setJoystick(0, 0)}
                  onPointerLeave={() => engineRef.current?.setJoystick(0, 0)}
                >←</button>
                <button
                  onPointerDown={() => engineRef.current?.setJoystick(0, -1)}
                  onPointerUp={() => engineRef.current?.setJoystick(0, 0)}
                  onPointerLeave={() => engineRef.current?.setJoystick(0, 0)}
                >↓</button>
                <button
                  onPointerDown={() => engineRef.current?.setJoystick(1, 0)}
                  onPointerUp={() => engineRef.current?.setJoystick(0, 0)}
                  onPointerLeave={() => engineRef.current?.setJoystick(0, 0)}
                >→</button>
              </div>
            </>
          )}
        </>
      )}

      {golesOpen && (
        <GolesDock
          match={selectedMatch}
          goal={selectedGoal}
          playing={golesHud.playing}
          speed={golesHud.speed}
          homeScore={golesHud.homeScore}
          awayScore={golesHud.awayScore}
          flash={golesHud.flash}
          onSelectMatch={selectGolesMatch}
          onSelect={selectGoles}
          onTogglePlay={toggleGolesPlay}
          onReplay={replayGoles}
          onToggleSpeed={toggleGolesSpeed}
          onSeatCamera={viewGolesFromSeat}
          onBroadcastCamera={viewGolesBroadcast}
          onClose={closeGoles}
        />
      )}

      {golesOpen && golesHud.flash && (
        <div className="goles-flash" role="status">¡GOOOOL!</div>
      )}

      {pitchOpen && (
        <PitchDock
          goals={pitchHud.goals}
          charge={pitchHud.charge}
          joy={joy}
          onJoy={(x, y) => {
            setJoy({ x, y })
            engineRef.current?.setJoystick(x, y)
          }}
          onKickStart={() => engineRef.current?.beginPitchKick()}
          onKickEnd={() => engineRef.current?.releasePitchKick()}
          onResetBall={() => engineRef.current?.resetPitchBall()}
          onPenalty={() => engineRef.current?.goPitchPenalty()}
          onExit={closePitch}
        />
      )}

      {pitchOpen && pitchHud.flash && (
        <div className="goles-flash pitch-flash" role="status">¡GOOOOL EN EL GALLARDO!</div>
      )}

      {liveMatchOn && !pitchOpen && !golesOpen && !tributeOpen && !recibimientoOpen && !compareOpen && (
        <div className="live-match-pill glass" role="status">
          <span>En vivo</span>
          <b>SC {liveMatchHud.homeScore}–{liveMatchHud.awayScore} RIV</b>
          <button type="button" onClick={toggleLiveMatch}>✕ Salir</button>
        </div>
      )}

      {tributeOpen && (
        <TributeCard
          year={tributeYear}
          lightsOn={tributeLights}
          onSelectYear={selectTributeYear}
          onToggleLights={toggleTributeLights}
          onClose={() => closeTribute(true)}
        />
      )}

      {recibimientoOpen && (
        <RecibimientoDock
          camera={recibimientoCamera}
          flaresSmoke={recibimientoFlares}
          confetti={recibimientoConfetti}
          audio={recibimientoAudio}
          onCamera={selectRecibimientoCamera}
          onToggleFlaresSmoke={toggleRecibimientoFlares}
          onToggleConfetti={toggleRecibimientoConfetti}
          onToggleAudio={() => void toggleRecibimientoAudio()}
          onShare={openShare}
          onClose={closeRecibimiento}
        />
      )}

      {compareOpen && (
        <SectorCompareOverlay
          sideA={compareA}
          sideB={compareB}
          minutes={minutes}
          sky={sky}
          minutesLabel={minutesLabel}
          onSector={changeCompareSector}
          onRowLevel={changeCompareRow}
          onPick={pickCompareSide}
          onClock={onSectorCompareClock}
          onSky={(next) => selectSky(next)}
          onClose={() => closeSectorCompare(true)}
        />
      )}

      {realPhotoOpen && (
        <RealPhotoViewer
          photos={getPhotosForStand(realPhotoStand)}
          photoId={realPhotoId}
          stand={realPhotoStand}
          layout={realPhotoLayout}
          mobile={realPhotoMobile}
          onSelect={selectRealPhoto}
          onLayout={setRealPhotoLayout}
          onClose={closeRealPhoto}
        />
      )}

      {toast && <div className="toast glass">{toast}</div>}

      <p className="attrib">Satélite: Esri World Imagery · Edificios: © OpenStreetMap contributors</p>

      {modal === 'compartir' && (
        <ShareModal
          engine={engineRef.current}
          canvas={canvasRef.current}
          seat={seat}
          fallbackSeat={currentSeat()}
          includeSeatDefault={Boolean(seat)}
          pinsOn={pinsOn}
          buildShareUrl={commitShareUrl}
          previewShareUrl={previewShareUrl}
          onClose={() => { if (!capturing) closePanels() }}
          onCleanView={() => setCapturing(true)}
          onRestoreView={() => setCapturing(false)}
          onToast={showToast}
        />
      )}

      {sheet && !cleanUi && (
        <div className={`nav-sheet-backdrop ${sheet === 'ambiente' && compareRows ? 'compare-live' : ''}`} onClick={() => closePanels()}>
          <div
            className={`nav-sheet glass ${sheet === 'ambiente' ? 'sun-modal' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={sheet === 'explorar' ? 'Explorar' : sheet === 'butacas' ? 'Butacas' : sheet === 'experiencias' ? 'Experiencias' : 'Ambiente'}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="nav-sheet-handle" aria-hidden="true" />
            {sheet === 'explorar' && (
              <>
                <header>
                  <div>
                    <h2>Explorar</h2>
                    <p className="note">Elige un punto y la cámara vuela hasta ahí.</p>
                  </div>
                  <button className="close" onClick={() => closePanels()}>×</button>
                </header>
                <div className="sheet-chips">
                  <button type="button" onClick={() => {
                    closePanels()
                    setTourOn(true)
                    setTourPlaying(true)
                    setTourIndex(0)
                    trackEvent('guided_tour_toggle', { action: 'start' })
                  }}>Visita guiada</button>
                  <button type="button" onClick={() => enterWalk('borde')}>Caminar 360°</button>
                  <button type="button" className={pinsOn ? 'on' : ''} aria-pressed={pinsOn} onClick={togglePins}>
                    Pines 3D · {pinsOn ? 'On' : 'Off'}
                  </button>
                </div>
                <div className="tabs">
                  {(['Todo', 'Exterior', 'Dentro', 'Césped', 'Gradas'] as const).map((item) => (
                    <button key={item} className={tab === item ? 'active' : ''} onClick={() => {
                      setTab(item)
                      trackEvent('explore_tab_change', { tab: item })
                    }}>{item}</button>
                  ))}
                </div>
                <div className="explore">
                  <div className="preview">
                    <div className="kicker">{poi.category}</div>
                    <h3>{poi.n}. {poi.name}</h3>
                    <p>{poi.blurb}</p>
                    <button className="primary" onClick={() => goPoi(poi, 'explore_modal')}>Elegir la zona</button>
                  </div>
                  <div className="poi-grid">
                    {filteredPois.map((item) => (
                      <button key={item.id} onClick={() => goPoi(item, 'explore_modal')}>
                        <b>{item.n}</b>
                        <span>{item.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {sheet === 'butacas' && (
              <>
                <header>
                  <div>
                    <h2>Butacas</h2>
                    <p className="note">Sectores Joinnus: Occidente, Oriente y Popular Norte. La cabecera Sur no está habilitada: da al Río Rímac.</p>
                  </div>
                  <button className="close" onClick={() => closePanels()}>×</button>
                </header>
                <div className="sheet-chips">
                  <button type="button" className={butacasPane === 'mapa' ? 'on' : ''} onClick={() => setButacasPane('mapa')}>Mapa</button>
                  <button type="button" onClick={() => openSectorCompare(seatedMode ? 'seated' : 'butaca')}>Comparar 2 sectores</button>
                  <button type="button" className={butacasPane === 'abono' ? 'on' : ''} onClick={() => setButacasPane('abono')}>Abono 2027</button>
                </div>
                {butacasPane === 'abono' ? (
                  <AbonoPricingCard sectorId={sectorId} sectorName={sector.name} />
                ) : (
                  <>
                    <AbonoPriceChip sectorId={sectorId} sectorName={sector.name} source="seated_hud" />
                    <div className="seat-layout">
                      <SeatMap sectorId={sectorId} onPick={onSectorPick} />
                      <div className="fields">
                        <div className="tabs">
                          {TRIBUNAS.map((item) => (
                            <button key={item} className={tribuna === item ? 'active' : ''} onClick={() => {
                              setTribuna(item)
                              const first = SECTORS.find((s) => s.tribuna === item && !s.closed)
                              if (first) onSectorPick(first.id)
                            }}>{item}</button>
                          ))}
                        </div>
                        <label>Sector
                          <select value={sectorId} onChange={(e) => onSectorPick(e.target.value)}>
                            {sectorsForTribuna.map((item) => (
                              <option key={item.id} value={item.id} disabled={item.closed}>{item.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>Fila
                          <select value={fila} onChange={(e) => setFila(Number(e.target.value))}>
                            {Array.from({ length: sector.rows }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </label>
                        <label>Asiento
                          <select value={asiento} onChange={(e) => setAsiento(Number(e.target.value))}>
                            {Array.from({ length: sector.seats }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
                          </select>
                        </label>
                        <p className="note">{sector.note}</p>
                        <p className="estimate-badge">Filas y asientos estimados · pendiente de calibrar con el mapa en vivo de Joinnus</p>
                        <p className="note">Estado de sol ahora: {weatherStatusLabel(engineRef.current?.sunStatusAt(currentSeat()?.eye ?? fallbackPoint(), date, minutes) ?? 'directo', sky)}</p>
                        <button className="primary" onClick={() => viewSeat(false)}>Ver desde aquí</button>
                        <button onClick={walkToSeat}>Caminar hasta mi butaca</button>
                        <button onClick={() => viewSeat(true)}>Caminar desde aquí</button>
                        <button onClick={() => engineRef.current?.lookAtPitch()}>Ver campo</button>
                        <button onClick={openSun}>¿Me da el sol?</button>
                        <button onClick={() => openRealPhoto('seat_modal')}>Ver foto real de esta tribuna</button>
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {sheet === 'experiencias' && (
              <>
                <header>
                  <div>
                    <h2>Experiencias</h2>
                    <p className="note">Modos de partido e interacción en el Gallardo.</p>
                  </div>
                  <button className="close" onClick={() => closePanels()}>×</button>
                </header>
                <div className="exp-grid">
                  <button type="button" onClick={() => { closePanels(); openRecibimiento() }}>
                    <b>Recibimiento nocturno</b>
                    <span>Noche, humo celeste y la hinchada de local.</span>
                  </button>
                  <button type="button" className={matchday ? 'on' : ''} onClick={toggleMatchday}>
                    <b>Día de partido</b>
                    <span>{matchday ? 'Hinchada activa' : 'Activa el ambiente de partido.'}</span>
                  </button>
                  <button type="button" onClick={() => { closePanels(); openGoles() }}>
                    <b>Goles 3D</b>
                    <span>Cuatro partidos históricos verificados.</span>
                  </button>
                  <button type="button" className={liveMatchOn ? 'on' : ''} onClick={() => { closePanels(); toggleLiveMatch() }}>
                    <b>Partido 11v11</b>
                    <span>{liveMatchOn ? 'Simulación en vivo' : 'Celestes vs. rival en el campo.'}</span>
                  </button>
                  <button type="button" onClick={() => { closePanels(); openPitch() }}>
                    <b>Bajar al césped</b>
                    <span>Camina, regatea y patea al arco.</span>
                  </button>
                  <button type="button" onClick={() => { closePanels(); openTribute('hud') }}>
                    <b>Homenaje El Jet #11</b>
                    <span>Memorial 3D de Alberto Gallardo.</span>
                  </button>
                </div>
                {matchday && (
                  <OccupancyControls
                    occupancy={occupancy}
                    standing={crowdStanding}
                    source="hud"
                    onOccupancy={applyOccupancy}
                    onStanding={applyCrowdStanding}
                  />
                )}
              </>
            )}

            {sheet === 'ambiente' && (
              <>
                <header>
                  <div>
                    <h2>Ambiente</h2>
                    <p className="note">Luz, sol y clima de Lima sobre el Gallardo.</p>
                  </div>
                  <button className="close" onClick={() => closePanels()}>×</button>
                </header>
                <div className="presets sheet-presets">
                  {PRESETS.map((item) => (
                    <button key={item.id} className={preset === item.id ? 'active' : ''} onClick={() => applyPreset(item.id)}>
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="sun-fields">
                  <label>Fecha
                    <input type="date" value={date} onChange={(e) => {
                      const nextDate = e.target.value
                      setDate(nextDate)
                      if (compareRows) applyLiveClock(nextDate, minutes)
                      refreshSun(seat ?? currentSeat(), nextDate, minutes)
                      if (compareRows) refreshCompare(nextDate, minutes, true)
                      if (liveWeather) void syncLiveWeather(nextDate, minutes)
                    }} />
                  </label>
                  <label>Hora local · {minutesLabel(minutes)}
                    <input type="range" min={6 * 60} max={21 * 60} step={5} value={Math.min(21 * 60, Math.max(6 * 60, minutes))} onChange={(e) => {
                      const next = Number(e.target.value)
                      setMinutes(next)
                      if (compareRows) applyLiveClock(date, next)
                      refreshSun(seat ?? currentSeat(), date, next)
                      if (compareRows) refreshCompare(date, next, false)
                      if (liveWeather) void syncLiveWeather(date, next)
                    }} />
                  </label>
                </div>
                <SunWeatherPanel
                  sky={sky}
                  liveOn={liveWeather}
                  liveBusy={liveBusy}
                  liveBadge={liveBadge}
                  message={weatherMessage}
                  onSelect={selectSky}
                  onLive={toggleLiveWeather}
                />
                <div className="result-card">
                  <div className="kicker">{seat ? `${seat.sector} · Fila ${seat.fila}` : `${sector.name} · Fila ${fila}`}</div>
                  <h3>{weatherStatusLabel(sunStatus, sky)}</h3>
                  <p className="note">
                    Sol a {Math.round(sampleSun(limaDate(date, minutes)).azimuthCompass)}° · Atardecer en Lima a las {sunsetLabel(date)}.
                  </p>
                  <p className="note">{weatherSkyNote(sky)}</p>
                  {weatherCoverNote(sunStatus, sky, seat?.tribuna ?? tribuna) && (
                    <p className="note">{weatherCoverNote(sunStatus, sky, seat?.tribuna ?? tribuna)}</p>
                  )}
                  <div className={`timeline ${sky}`}>
                    {timeline.map((slot) => <i key={slot.minutes} className={slot.status} title={`${minutesLabel(slot.minutes)} · ${weatherStatusLabel(slot.status, sky)}`} />)}
                  </div>
                  <div className="timeline-labels"><span>10:00</span><span>14:30</span><span>19:00</span></div>
                </div>
                <SunComparePanel
                  enabled={compareRows}
                  rows={compareSamples}
                  selectedFila={fila}
                  minutes={minutes}
                  weather={sky}
                  minutesLabel={minutesLabel}
                  onToggle={toggleCompareRows}
                  onSelectRow={selectCompareRow}
                  onClock={onCompareClock}
                />
                <div className="sheet-chips">
                  <button type="button" className={ambience ? 'on' : ''} aria-pressed={ambience} onClick={() => void toggleAmbience()}>
                    Audio ambiente · {ambience ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    className={roofOn ? 'on' : ''}
                    aria-pressed={roofOn}
                    onClick={() => {
                      const next = !roofOn
                      setRoofOn(next)
                      engineRef.current?.setOccidenteRoofVisible(next)
                      trackEvent('occidente_roof_toggle', { enabled: next })
                    }}
                  >
                    Techo Occidente · {roofOn ? 'On' : 'Off'}
                  </button>
                </div>
                <button className="primary" onClick={() => {
                  trackEvent('sun_simulator_apply', { date, time: minutesLabel(minutes), sun_state: sunStatus })
                  engineRef.current?.setDateTime(date, minutes)
                  const current = engineRef.current?.getDateTime()
                  if (current) setPreset(current.preset)
                  closePanels()
                }}>Ver con esta luz</button>
              </>
            )}
          </div>
        </div>
      )}

      {!ready && (
        <div className="loader" role="status" aria-live="polite">
          <div className="loader-card glass">
            <Crest />
            <strong>Cargando el Gallardo v3.0</strong>
            <p>Descargando el modelo 3D del estadio…</p>
            <div className="loader-bar" aria-hidden="true">
              <span style={{ width: `${Math.round(loadProgress * 100)}%` }} />
            </div>
            <small>{loadError || `${Math.round(loadProgress * 100)}%`}</small>
          </div>
        </div>
      )}
    </div>
  )
}

const MAP_AZ = (30.02 * Math.PI) / 180
const MAP_LONG = { x: Math.sin(MAP_AZ), z: -Math.cos(MAP_AZ) }
const MAP_ESE = { x: Math.cos(MAP_AZ), z: Math.sin(MAP_AZ) }

function mapPoint(u: number, v: number): [number, number] {
  const x = u * MAP_LONG.x + v * MAP_ESE.x
  const z = u * MAP_LONG.z + v * MAP_ESE.z
  return [150 + x * 1.35, 148 + z * 1.35]
}

function mapRect(u0: number, v0: number, u1: number, v1: number): string {
  const corners = [mapPoint(u0, v0), mapPoint(u1, v0), mapPoint(u1, v1), mapPoint(u0, v1)]
  return corners.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z'
}

function SeatMap({ sectorId, onPick }: { sectorId: string; onPick: (id: string) => void }) {
  const [hoverId, setHoverId] = useState<string | null>(null)
  const captionId = hoverId ?? sectorId
  const captionSector = SECTORS.find((item) => item.id === captionId)
  const sectors: Array<{ id: string; d: string; fill: string; label: string; lu: number; lv: number; closed?: boolean }> = [
    { id: 'experienscia-platino', d: mapRect(-18, -60, 18, -56.2), fill: '#fef3c7', label: 'Exp', lu: 0, lv: -58.1 },
    { id: 'palco-platino', d: mapRect(-28, -56, 28, -52.4), fill: '#f8fafc', label: 'Palco', lu: 0, lv: -54.2 },
    { id: 'occidente-vip', d: mapRect(-24, -52.2, 24, -48), fill: '#e0f2fe', label: 'VIP', lu: 0, lv: -50.1 },
    { id: 'occidente-a', d: mapRect(17, -48, 34, -40), fill: '#38bdf8', label: 'A', lu: 25, lv: -44 },
    { id: 'occidente-b', d: mapRect(0, -48, 17, -40), fill: '#00a8e8', label: 'B', lu: 8, lv: -44 },
    { id: 'occidente-c', d: mapRect(-17, -48, 0, -40), fill: '#0284c7', label: 'C', lu: -8, lv: -44 },
    { id: 'occidente-d', d: mapRect(-34, -48, -17, -40), fill: '#0369a1', label: 'D', lu: -25, lv: -44 },
    { id: 'occidente-lateral', d: mapRect(-52, -48, -34, -40) + ' ' + mapRect(34, -48, 52, -40), fill: '#7dd3fc', label: 'Lat', lu: 43, lv: -44 },
    { id: 'occidente-conadis', d: mapRect(-8, -40, 8, -37), fill: '#fde68a', label: '', lu: 0, lv: -38 },
    { id: 'oriente-1955', d: mapRect(-30, 45.2, 30, 51), fill: '#38bdf8', label: '1955', lu: 0, lv: 48.1 },
    { id: 'oriente-central', d: mapRect(-30, 40, 30, 45), fill: '#0ea5e9', label: 'Cen', lu: 0, lv: 42.5 },
    { id: 'oriente-lateral', d: mapRect(-52, 40, -30, 51) + ' ' + mapRect(30, 40, 52, 51), fill: '#7dd3fc', label: 'Lat', lu: 41, lv: 45.5 },
    { id: 'popular-norte', d: mapRect(56, -32, 70, 32), fill: '#67e8f9', label: 'Norte', lu: 63, lv: 0 },
    { id: 'cabecera-sur', d: mapRect(-68, -30, -56, 30), fill: '#7dd3ea', label: '', lu: -62, lv: 0, closed: true },
  ]
  const pitch = [mapPoint(-53.8, -36.4), mapPoint(53.8, -36.4), mapPoint(53.8, 36.4), mapPoint(-53.8, 36.4)]
  const pitchPath = pitch.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + ' Z'
  return (
    <div className="seat-map-wrap">
    <svg className="seat-map" viewBox="0 0 300 300" role="img" aria-label="Mapa de tribunas">
      <rect x="0" y="0" width="300" height="300" fill="#08202c" />
      <path d="M18,232 C80,286 210,292 286,214" fill="none" stroke="#1d6f86" strokeWidth="18" />
      <path d={pitchPath} fill="#2f8a3a" stroke="#e5e7eb" />
      <circle cx={mapPoint(0, 0)[0]} cy={mapPoint(0, 0)[1]} r="12" fill="none" stroke="#e5e7eb" />
      {sectors.map((item) => {
        const [lx, ly] = mapPoint(item.lu, item.lv)
        return (
          <g key={item.id}>
            <path
              d={item.d}
              fill={item.fill}
              className={`sector ${sectorId === item.id ? 'active' : ''} ${item.closed ? 'closed' : ''}`}
              onMouseEnter={() => { if (!item.closed) setHoverId(item.id) }}
              onMouseLeave={() => setHoverId((current) => (current === item.id ? null : current))}
              onClick={() => {
                if (item.closed) return
                const next = SECTORS.find((sector) => sector.id === item.id)
                if (next) trackEvent('seat_map_select', { tribuna: next.tribuna, sector: next.name })
                onPick(item.id)
              }}
            />
            {item.label && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="#04202c" fontSize="8" pointerEvents="none">
                {item.label}
              </text>
            )}
            {item.closed && (
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fill="#04202c" fontSize="6.2" pointerEvents="none">
                Sur cerrada
              </text>
            )}
          </g>
        )
      })}
      <text x="150" y="18" textAnchor="middle" fill="#fecaca" fontSize="12">N</text>
      <text x="16" y="276" fill="#cbd5e1" fontSize="9">Pulsa una grada para elegir sector</text>
      <text x="16" y="290" fill="#7dd3ea" fontSize="8">Cabecera Sur · No habilitada (Río Rímac)</text>
    </svg>
    {captionSector && (
      <p className="seat-map-abono">{abonoMapCaption(captionSector.id, captionSector.name)}</p>
    )}
    </div>
  )
}
