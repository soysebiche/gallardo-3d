export type StandPhotoStand = 'Occidente' | 'Oriente' | 'Popular Norte' | 'General'

export interface StandReferencePhoto {
  id: string
  src: string
  title: string
  stand: StandPhotoStand
  caption: string
  sourceLabel: string
  sourceUrl: string
  isExactSeatPov: boolean
}

export const STAND_REFERENCE_PHOTOS: StandReferencePhoto[] = [
  {
    id: 'occidente-central',
    src: '/references/occidente-central.jpg',
    title: 'Vista desde Occidente hacia el campo y Oriente',
    stand: 'Occidente',
    caption: 'Vista real desde las butacas de Occidente mirando la cancha, la banca y la tribuna Oriente.',
    sourceLabel: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/',
    isExactSeatPov: true,
  },
  {
    id: 'occidente-matchday',
    src: '/references/occidente-matchday.jpg',
    title: 'Día de partido desde Occidente hacia Popular Norte y Oriente',
    stand: 'Occidente',
    caption: 'Ambiente real de partido visto desde Occidente mirando hacia Popular Norte (Extremo Celeste), pantalla gigante y Oriente llena.',
    sourceLabel: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/',
    isExactSeatPov: true,
  },
  {
    id: 'occidente-techo',
    src: '/references/occidente-techo.jpg',
    title: 'Tribuna Occidente bajo techo en día de partido',
    stand: 'Occidente',
    caption: 'Vista real del techo de Occidente con el escudo celeste y la tribuna llena.',
    sourceLabel: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/',
    isExactSeatPov: false,
  },
  {
    id: 'occidente-techo-2026',
    src: '/references/occidente-techo-2026.jpg',
    title: 'Techo de Occidente con fascia Caja Piura (2026)',
    stand: 'Occidente',
    caption: 'Foto real 2026 de la tribuna Occidente: fascia azul marino con Caja Piura, cerchas blancas y banquillos Gatorade naranja.',
    sourceLabel: 'Referencia verificada 2026 · Estadio Alberto Gallardo',
    sourceUrl: '/references/occidente-techo-2026.jpg',
    isExactSeatPov: false,
  },
  {
    id: 'oriente-frieze-2026',
    src: '/references/oriente-frieze-2026.jpg',
    title: 'Friso superior de Oriente (2026)',
    stand: 'Oriente',
    caption: 'Foto real 2026 de la tribuna Oriente: muro celeste, friso “El club que nació campeón”, Caja Piura y graderío descubierto.',
    sourceLabel: 'Referencia verificada 2026 · Estadio Alberto Gallardo',
    sourceUrl: '/references/oriente-frieze-2026.jpg',
    isExactSeatPov: false,
  },
  {
    id: 'noche-iluminacion-nov2026',
    src: '/references/noche-iluminacion-nov2026.jpg',
    title: 'Iluminación nocturna de noviembre 2026',
    stand: 'General',
    caption: 'Foto real de noviembre 2026: torres LED blancas encendidas, tribuna Oriente llena y banquillo Gatorade sobre la banda.',
    sourceLabel: 'Referencia verificada noviembre 2026 · Estadio Alberto Gallardo',
    sourceUrl: '/references/noche-iluminacion-nov2026.jpg',
    isExactSeatPov: false,
  },
  {
    id: 'popular-norte-partido',
    src: '/references/popular-norte-partido.jpg',
    title: 'Vista desde Popular Norte en recibimiento',
    stand: 'Popular Norte',
    caption: 'Fotograma real desde Popular Norte mirando hacia la cancha y el techo de Occidente en día de partido.',
    sourceLabel: 'Axel Grand SPORTS · YouTube',
    sourceUrl: 'https://www.youtube.com/watch?v=Z4g5cX2Vt04',
    isExactSeatPov: true,
  },
  {
    id: 'estadio-panoramica-cristal-tv',
    src: '/references/estadio-panoramica-cristal-tv.jpg',
    title: 'Panorámica del estadio y tribunas (Oriente, Norte y Occidente)',
    stand: 'Oriente',
    caption: 'Fotograma panorámico real de las tres tribunas (Oriente, Popular Norte y Occidente con techo) y el Puente del Ejército.',
    sourceLabel: 'Cristal TV · YouTube',
    sourceUrl: 'https://www.youtube.com/watch?v=7otGUS7aONQ',
    isExactSeatPov: false,
  },
  {
    id: 'panoramica-aerea-gallardo',
    src: '/references/panoramica-aerea-gallardo.jpg',
    title: 'Vista aérea del Estadio Alberto Gallardo y Av. Zarumilla',
    stand: 'General',
    caption: 'Fotografía aérea real del estadio, la cancha y el entorno de la Av. Zarumilla en el Rímac.',
    sourceLabel: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/',
    isExactSeatPov: false,
  },
]

const PRIMARY_PHOTO_ID: Record<StandPhotoStand, string> = {
  Occidente: 'occidente-central',
  Oriente: 'oriente-frieze-2026',
  'Popular Norte': 'popular-norte-partido',
  General: 'panoramica-aerea-gallardo',
}

export function normalizeStandId(standId: string): StandPhotoStand {
  const value = standId.trim().toLowerCase()
  if (value.includes('oriente') || value.startsWith('oriente')) return 'Oriente'
  if (value.includes('popular') || value.includes('norte')) return 'Popular Norte'
  if (value.includes('occidente') || value.includes('palco') || value.includes('platino') || value.includes('conadis')) {
    return 'Occidente'
  }
  if (value === 'general' || value.includes('aerea') || value.includes('exterior')) return 'General'
  return 'Occidente'
}

export function standLabel(stand: StandPhotoStand): string {
  if (stand === 'Popular Norte') return 'Popular Norte'
  if (stand === 'General') return 'Estadio'
  return stand
}

export function photoBadgeLabel(photo: StandReferencePhoto): string {
  return photo.isExactSeatPov
    ? 'Vista real desde la tribuna'
    : 'Referencia real de la tribuna (panorámica)'
}

export function getPhotoById(photoId: string): StandReferencePhoto | undefined {
  return STAND_REFERENCE_PHOTOS.find((item) => item.id === photoId)
}

/** Primary matching photo first, then the rest of the verified stadium gallery. */
export function getPhotosForStand(standId: string): StandReferencePhoto[] {
  const stand = normalizeStandId(standId)
  const primaryId = PRIMARY_PHOTO_ID[stand]
  const primary = STAND_REFERENCE_PHOTOS.find((item) => item.id === primaryId)
  const rest = STAND_REFERENCE_PHOTOS.filter((item) => item.id !== primaryId)
  return primary ? [primary, ...rest] : [...STAND_REFERENCE_PHOTOS]
}
