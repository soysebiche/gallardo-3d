export type GoalTeam = 'Sporting Cristal' | 'Cienciano' | 'ADT' | 'José Gálvez'
export type GoalEnd = 'south' | 'north'
export type FinishKind =
  | 'box'
  | 'penalty'
  | 'cross'
  | 'edge'
  | 'right'
  | 'left-curler'
  | 'header'
  | 'through'
  | 'classic'
  | 'power'

export interface KitPalette {
  shirt: number
  shorts: number
  socks: number
  accent: string
}

export interface MatchGoal {
  index: number
  minute: number
  minuteLabel: string
  chip: string
  scorer: string
  shortScorer: string
  assist?: string
  team: GoalTeam
  score: string
  homeScore: number
  awayScore: number
  penalty?: boolean
  end: GoalEnd
  finish: FinishKind
  description: string
}

export interface HistoricalMatch {
  id: string
  year: number
  title: string
  dateLine: string
  contextLine: string
  badge: string
  selectorLabel: string
  opponent: string
  opponentShort: string
  opponentBoard: string
  homeFinal: number
  awayFinal: number
  awayKit: KitPalette
  goals: MatchGoal[]
}

export const GOLES_CAPTION = 'Datos oficiales verificados · Trayectoria 3D ilustrativa'

export const CRISTAL_KIT: KitPalette = {
  shirt: 0x38bdf8,
  shorts: 0xf4fbff,
  socks: 0x0ea5e9,
  accent: '#7dd3fc',
}

export const GK_CRISTAL_KIT: KitPalette = {
  shirt: 0x14532d,
  shorts: 0x052e16,
  socks: 0x86efac,
  accent: '#bbf7d0',
}

export const GK_AWAY_KIT: KitPalette = {
  shirt: 0xf59e0b,
  shorts: 0x1f2937,
  socks: 0xfbbf24,
  accent: '#fde68a',
}

const CIENCIANO_KIT: KitPalette = {
  shirt: 0xb91c1c,
  shorts: 0xf8fafc,
  socks: 0xb91c1c,
  accent: '#fecaca',
}

const ADT_KIT: KitPalette = {
  shirt: 0x1e3a8a,
  shorts: 0x7dd3fc,
  socks: 0x1e3a8a,
  accent: '#93c5fd',
}

const GALVEZ_KIT: KitPalette = {
  shirt: 0x991b1b,
  shorts: 0xf8fafc,
  socks: 0x111827,
  accent: '#fecaca',
}

function endFor(team: GoalTeam, minute: number): GoalEnd {
  const homeAttacksSouth = minute <= 45
  if (team === 'Sporting Cristal') return homeAttacksSouth ? 'south' : 'north'
  return homeAttacksSouth ? 'north' : 'south'
}

/** Official home match: Sporting Cristal 4–1 Cienciano, 22 nov 2026. */
const MATCH_2026: HistoricalMatch = {
  id: 'sc-2026-cienciano',
  year: 2026,
  title: 'Sporting Cristal 4–1 Cienciano',
  dateLine: '22 nov 2026 · 15:00 · Liga 1 Clausura F17',
  contextLine: 'Último partido en casa',
  badge: '2026 · Último en casa',
  selectorLabel: '2026 · 4–1 Cienciano',
  opponent: 'Cienciano',
  opponentShort: 'CIE',
  opponentBoard: 'CIENCIANO',
  homeFinal: 4,
  awayFinal: 1,
  awayKit: CIENCIANO_KIT,
  goals: [
    {
      index: 1,
      minute: 12,
      minuteLabel: "12'",
      chip: "12' Iberico",
      scorer: 'Luis Iberico',
      shortScorer: 'Iberico',
      assist: 'Martín Távara',
      team: 'Sporting Cristal',
      score: '1–0',
      homeScore: 1,
      awayScore: 0,
      end: 'south',
      finish: 'box',
      description: 'Asistencia de Martín Távara; definición dentro del área.',
    },
    {
      index: 2,
      minute: 17,
      minuteLabel: "17'",
      chip: "17' Barcos (P)",
      scorer: 'Hernán Barcos',
      shortScorer: 'Barcos',
      team: 'Sporting Cristal',
      score: '2–0',
      homeScore: 2,
      awayScore: 0,
      penalty: true,
      end: 'south',
      finish: 'penalty',
      description: 'Remate certero desde el punto penal.',
    },
    {
      index: 3,
      minute: 36,
      minuteLabel: "36'",
      chip: "36' Bandiera",
      scorer: 'Neri Bandiera',
      shortScorer: 'Bandiera',
      assist: 'Carlos Garcés',
      team: 'Cienciano',
      score: '2–1',
      homeScore: 2,
      awayScore: 1,
      end: 'north',
      finish: 'cross',
      description: 'Centro de Carlos Garcés y definición frente al arco.',
    },
    {
      index: 4,
      minute: 47,
      minuteLabel: "47'",
      chip: "47' S. González",
      scorer: 'Santiago González',
      shortScorer: 'S. González',
      assist: 'Martín Távara',
      team: 'Sporting Cristal',
      score: '3–1',
      homeScore: 3,
      awayScore: 1,
      end: 'north',
      finish: 'power',
      description: 'Pase de Martín Távara, amague en el borde del área y remate potente.',
    },
    {
      index: 5,
      minute: 84,
      minuteLabel: "84'",
      chip: "84' Hoyos",
      scorer: 'Michael Hoyos',
      shortScorer: 'Hoyos',
      assist: 'Juan Manuel Cuesta',
      team: 'Sporting Cristal',
      score: '4–1',
      homeScore: 4,
      awayScore: 1,
      end: 'north',
      finish: 'left-curler',
      description: 'Asistencia de Juan Manuel Cuesta y definición de zurda.',
    },
  ],
}

const MATCH_2024: HistoricalMatch = {
  id: 'sc-2024-adt',
  year: 2024,
  title: 'Sporting Cristal 6–2 ADT',
  dateLine: '27 ene 2024 · Liga 1 Apertura F1 · Debut de Cauteruccio',
  contextLine: 'Hat-trick debut de Cauteruccio',
  badge: '2024 · Hat-trick debut',
  selectorLabel: '2024 · 6–2 ADT',
  opponent: 'ADT',
  opponentShort: 'ADT',
  opponentBoard: 'ADT',
  homeFinal: 6,
  awayFinal: 2,
  awayKit: ADT_KIT,
  goals: [
    {
      index: 1,
      minute: 22,
      minuteLabel: "22'",
      chip: "22' Cedrón",
      scorer: 'Víctor Cedrón',
      shortScorer: 'Cedrón',
      team: 'ADT',
      score: '0–1',
      homeScore: 0,
      awayScore: 1,
      end: endFor('ADT', 22),
      finish: 'edge',
      description: 'Remate desde el borde del área.',
    },
    {
      index: 2,
      minute: 39,
      minuteLabel: "39'",
      chip: "39' Cauteruccio",
      scorer: 'Martín Cauteruccio',
      shortScorer: 'Cauteruccio',
      team: 'Sporting Cristal',
      score: '1–1',
      homeScore: 1,
      awayScore: 1,
      end: endFor('Sporting Cristal', 39),
      finish: 'box',
      description: 'Definición en el corazón del área.',
    },
    {
      index: 3,
      minute: 51,
      minuteLabel: "51'",
      chip: "51' Távara",
      scorer: 'Martín Távara',
      shortScorer: 'Távara',
      team: 'Sporting Cristal',
      score: '2–1',
      homeScore: 2,
      awayScore: 1,
      end: endFor('Sporting Cristal', 51),
      finish: 'box',
      description: 'Gol de Martín Távara.',
    },
    {
      index: 4,
      minute: 56,
      minuteLabel: "56'",
      chip: "56' Cauteruccio",
      scorer: 'Martín Cauteruccio',
      shortScorer: 'Cauteruccio',
      team: 'Sporting Cristal',
      score: '3–1',
      homeScore: 3,
      awayScore: 1,
      end: endFor('Sporting Cristal', 56),
      finish: 'right',
      description: 'Jugada por derecha.',
    },
    {
      index: 5,
      minute: 63,
      minuteLabel: "63'",
      chip: "63' Cauteruccio",
      scorer: 'Martín Cauteruccio',
      shortScorer: 'Cauteruccio',
      assist: 'Martín Távara',
      team: 'Sporting Cristal',
      score: '4–1',
      homeScore: 4,
      awayScore: 1,
      end: endFor('Sporting Cristal', 63),
      finish: 'cross',
      description: 'Hat-trick tras centro/tiro libre de Martín Távara.',
    },
    {
      index: 6,
      minute: 68,
      minuteLabel: "68'",
      chip: "68' S. González",
      scorer: 'Santiago González',
      shortScorer: 'S. González',
      team: 'Sporting Cristal',
      score: '5–1',
      homeScore: 5,
      awayScore: 1,
      end: endFor('Sporting Cristal', 68),
      finish: 'left-curler',
      description: 'Zurdazo de Santiago González.',
    },
    {
      index: 7,
      minute: 73,
      minuteLabel: "73'",
      chip: "73' Da Silva",
      scorer: 'Ignácio Da Silva',
      shortScorer: 'Da Silva',
      team: 'Sporting Cristal',
      score: '6–1',
      homeScore: 6,
      awayScore: 1,
      end: endFor('Sporting Cristal', 73),
      finish: 'header',
      description: 'Cabezazo de Ignácio Da Silva.',
    },
    {
      index: 8,
      minute: 90,
      minuteLabel: "90+7'",
      chip: "90+7' Pósito (P)",
      scorer: 'Janio Pósito',
      shortScorer: 'Pósito',
      team: 'ADT',
      score: '6–2',
      homeScore: 6,
      awayScore: 2,
      penalty: true,
      end: endFor('ADT', 90),
      finish: 'penalty',
      description: 'Penal de Janio Pósito.',
    },
  ],
}

const MATCH_2012: HistoricalMatch = {
  id: 'sc-2012-galvez',
  year: 2012,
  title: 'Sporting Cristal 4–0 José Gálvez',
  dateLine: '19 may 2012 · 15:30 · Renombramiento a Estadio Alberto Gallardo · DT Roberto Mosquera',
  contextLine: 'Bautizo como Estadio Alberto Gallardo',
  badge: '2012 · Bautizo Gallardo',
  selectorLabel: '2012 · 4–0 Gálvez',
  opponent: 'José Gálvez',
  opponentShort: 'GAL',
  opponentBoard: 'GALVEZ',
  homeFinal: 4,
  awayFinal: 0,
  awayKit: GALVEZ_KIT,
  goals: [
    {
      index: 1,
      minute: 7,
      minuteLabel: "7'",
      chip: "7' Ávila",
      scorer: 'Irven Ávila',
      shortScorer: 'Ávila',
      assist: 'Hernán Rengifo',
      team: 'Sporting Cristal',
      score: '1–0',
      homeScore: 1,
      awayScore: 0,
      end: endFor('Sporting Cristal', 7),
      finish: 'through',
      description: 'Derechazo tras pase de Hernán Rengifo.',
    },
    {
      index: 2,
      minute: 44,
      minuteLabel: "44'",
      chip: "44' Mariño",
      scorer: 'Juan Carlos Mariño',
      shortScorer: 'Mariño',
      assist: 'Júnior Ross',
      team: 'Sporting Cristal',
      score: '2–0',
      homeScore: 2,
      awayScore: 0,
      end: endFor('Sporting Cristal', 44),
      finish: 'through',
      description: 'Derechazo tras pase de Júnior Ross.',
    },
    {
      index: 3,
      minute: 64,
      minuteLabel: "64'",
      chip: "64' Cazulo",
      scorer: 'Jorge Cazulo',
      shortScorer: 'Cazulo',
      assist: 'Yoshimar Yotún',
      team: 'Sporting Cristal',
      score: '3–0',
      homeScore: 3,
      awayScore: 0,
      end: endFor('Sporting Cristal', 64),
      finish: 'through',
      description: 'Derechazo tras pase de Yoshimar Yotún.',
    },
    {
      index: 4,
      minute: 78,
      minuteLabel: "78'",
      chip: "78' Rengifo",
      scorer: 'Hernán Rengifo',
      shortScorer: 'Rengifo',
      assist: 'Irven Ávila',
      team: 'Sporting Cristal',
      score: '4–0',
      homeScore: 4,
      awayScore: 0,
      end: endFor('Sporting Cristal', 78),
      finish: 'cross',
      description: 'Derechazo tras centro de Irven Ávila.',
    },
  ],
}

const MATCH_1995: HistoricalMatch = {
  id: 'sc-1995-cienciano',
  year: 1995,
  title: 'Sporting Cristal 6–0 Cienciano',
  dateLine: '24 sep 1995 · 11:30 · Reapertura oficial del estadio (14,199 espectadores)',
  contextLine: 'El Cristal del tricampeonato',
  badge: '1995 · Reapertura 6–0',
  selectorLabel: '1995 · 6–0 Cienciano',
  opponent: 'Cienciano',
  opponentShort: 'CIE',
  opponentBoard: 'CIENCIANO',
  homeFinal: 6,
  awayFinal: 0,
  awayKit: CIENCIANO_KIT,
  goals: [
    {
      index: 1,
      minute: 13,
      minuteLabel: "13'",
      chip: "13' Maestri",
      scorer: 'Flavio Maestri',
      shortScorer: 'Maestri',
      team: 'Sporting Cristal',
      score: '1–0',
      homeScore: 1,
      awayScore: 0,
      end: endFor('Sporting Cristal', 13),
      finish: 'classic',
      description: 'Gol de Flavio Maestri.',
    },
    {
      index: 2,
      minute: 16,
      minuteLabel: "16'",
      chip: "16' Julinho",
      scorer: 'Julinho',
      shortScorer: 'Julinho',
      team: 'Sporting Cristal',
      score: '2–0',
      homeScore: 2,
      awayScore: 0,
      end: endFor('Sporting Cristal', 16),
      finish: 'classic',
      description: 'Gol de Julinho.',
    },
    {
      index: 3,
      minute: 24,
      minuteLabel: "24'",
      chip: "24' Maestri",
      scorer: 'Flavio Maestri',
      shortScorer: 'Maestri',
      team: 'Sporting Cristal',
      score: '3–0',
      homeScore: 3,
      awayScore: 0,
      end: endFor('Sporting Cristal', 24),
      finish: 'classic',
      description: 'Doblete de Flavio Maestri.',
    },
    {
      index: 4,
      minute: 53,
      minuteLabel: "53'",
      chip: "53' Palacios",
      scorer: 'Roberto "El Chorri" Palacios',
      shortScorer: 'Palacios',
      team: 'Sporting Cristal',
      score: '4–0',
      homeScore: 4,
      awayScore: 0,
      end: endFor('Sporting Cristal', 53),
      finish: 'classic',
      description: 'Gol de Roberto "El Chorri" Palacios.',
    },
    {
      index: 5,
      minute: 72,
      minuteLabel: "72'",
      chip: "72' Palacios",
      scorer: 'Roberto "El Chorri" Palacios',
      shortScorer: 'Palacios',
      team: 'Sporting Cristal',
      score: '5–0',
      homeScore: 5,
      awayScore: 0,
      end: endFor('Sporting Cristal', 72),
      finish: 'classic',
      description: 'Doblete de Roberto "El Chorri" Palacios.',
    },
    {
      index: 6,
      minute: 91,
      minuteLabel: "91'",
      chip: "91' Soto",
      scorer: 'Jorge "El Camello" Soto',
      shortScorer: 'Soto',
      team: 'Sporting Cristal',
      score: '6–0',
      homeScore: 6,
      awayScore: 0,
      end: endFor('Sporting Cristal', 91),
      finish: 'classic',
      description: 'Gol de Jorge "El Camello" Soto.',
    },
  ],
}

export const HISTORICAL_MATCHES: HistoricalMatch[] = [MATCH_2026, MATCH_2024, MATCH_2012, MATCH_1995]

export const DEFAULT_MATCH_ID = MATCH_2026.id

export function matchById(id: string | undefined): HistoricalMatch {
  return HISTORICAL_MATCHES.find((item) => item.id === id) ?? HISTORICAL_MATCHES[0]
}

export function goalByIndex(match: HistoricalMatch, index: number): MatchGoal {
  return match.goals.find((item) => item.index === index) ?? match.goals[0]
}

export function scoreBefore(goal: MatchGoal): { home: number; away: number } {
  if (goal.team === 'Sporting Cristal') return { home: goal.homeScore - 1, away: goal.awayScore }
  return { home: goal.homeScore, away: goal.awayScore - 1 }
}

export function kitForTeam(match: HistoricalMatch, team: GoalTeam): KitPalette {
  return team === 'Sporting Cristal' ? CRISTAL_KIT : match.awayKit
}
