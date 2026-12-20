export type GoalTeam = 'Sporting Cristal' | 'Cienciano'
export type GoalEnd = 'south' | 'north'

export interface MatchGoal {
  index: number
  minute: number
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
  description: string
}

export const MATCH_HEADER = {
  dateLine: '22 nov 2026 · Liga 1 Clausura',
  scoreLine: 'Sporting Cristal 4–1 Cienciano',
  venue: 'Fecha 17 · Estadio Alberto Gallardo · 15:00',
  note: 'Datos oficiales del partido; trayectorias recreadas en 3D.',
} as const

/** Official home match: Sporting Cristal 4–1 Cienciano, 22 nov 2026. */
export const MATCH_GOALS: MatchGoal[] = [
  {
    index: 1,
    minute: 12,
    chip: "12' Iberico",
    scorer: 'Luis Iberico',
    shortScorer: 'Iberico',
    assist: 'Martín Távara',
    team: 'Sporting Cristal',
    score: '1–0',
    homeScore: 1,
    awayScore: 0,
    end: 'south',
    description: 'Asistencia de Martín Távara; definición dentro del área.',
  },
  {
    index: 2,
    minute: 17,
    chip: "17' Barcos (P)",
    scorer: 'Hernán Barcos',
    shortScorer: 'Barcos',
    team: 'Sporting Cristal',
    score: '2–0',
    homeScore: 2,
    awayScore: 0,
    penalty: true,
    end: 'south',
    description: 'Remate certero desde el punto penal.',
  },
  {
    index: 3,
    minute: 36,
    chip: "36' Bandiera",
    scorer: 'Neri Bandiera',
    shortScorer: 'Bandiera',
    assist: 'Carlos Garcés',
    team: 'Cienciano',
    score: '2–1',
    homeScore: 2,
    awayScore: 1,
    end: 'north',
    description: 'Centro de Carlos Garcés y definición frente al arco.',
  },
  {
    index: 4,
    minute: 47,
    chip: "47' S. González",
    scorer: 'Santiago González',
    shortScorer: 'S. González',
    assist: 'Martín Távara',
    team: 'Sporting Cristal',
    score: '3–1',
    homeScore: 3,
    awayScore: 1,
    end: 'north',
    description: 'Pase de Martín Távara, amague en el borde del área y remate potente.',
  },
  {
    index: 5,
    minute: 84,
    chip: "84' Hoyos",
    scorer: 'Michael Hoyos',
    shortScorer: 'Hoyos',
    assist: 'Juan Manuel Cuesta',
    team: 'Sporting Cristal',
    score: '4–1',
    homeScore: 4,
    awayScore: 1,
    end: 'north',
    description: 'Asistencia de Juan Manuel Cuesta y definición de zurda.',
  },
]

export function scoreBefore(goal: MatchGoal): { home: number; away: number } {
  if (goal.team === 'Sporting Cristal') return { home: goal.homeScore - 1, away: goal.awayScore }
  return { home: goal.homeScore, away: goal.awayScore - 1 }
}
