export type TributeOpenSource = 'poi' | 'memorial_3d' | 'hud'

export interface TributeMilestone {
  year: number
  title: string
  detail: string
}

export const TRIBUTE_POI_ID = 'homenaje'

export const TRIBUTE_HEADER = {
  title: 'ALBERTO GALLARDO · "EL JET" #11',
  years: '1940 – 2001',
  note: 'Memorial 3D conmemorativo interactivo basado en datos históricos oficiales.',
} as const

export const TRIBUTE_STATS = [
  '14 temporadas',
  '148 goles',
  '5 títulos (4 jugador · 1 DT)',
  'México 1970',
] as const

export const TRIBUTE_MILESTONES: TributeMilestone[] = [
  {
    year: 1961,
    title: 'Primer título y goleador',
    detail: 'Campeón ante Alianza Lima y máximo artillero del torneo peruano.',
  },
  {
    year: 1968,
    title: 'Final inolvidable',
    detail: 'Entró desde el banco ante Juan Aurich y anotó 2 goles en 5 minutos para el título.',
  },
  {
    year: 1970,
    title: 'Mundial de México y gloria celeste',
    detail: 'Goles a Bulgaria y Brasil en México 70, y campeón nacional con Cristal.',
  },
  {
    year: 1988,
    title: 'Campeón como DT',
    detail: 'Levantó su quinto título con Sporting Cristal, ahora desde el banquillo.',
  },
  {
    year: 2012,
    title: 'Su casa, su nombre',
    detail: 'En mayo de 2012 el estadio del Rímac pasó a llamarse oficialmente Estadio Alberto Gallardo.',
  },
]
