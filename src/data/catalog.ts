export type PoiCategory = 'Exterior' | 'Dentro' | 'Césped' | 'Gradas'

export interface Poi {
  id: string
  n: number
  name: string
  category: PoiCategory
  blurb: string
  /** Pitch-local meters: u toward NNE goal, v toward Oriente (ESE). */
  u: number
  v: number
  y: number
  lookU: number
  lookV: number
  lookY: number
}

export interface SectorDef {
  id: string
  tribuna: 'Occidente' | 'Oriente' | 'Popular'
  name: string
  closed?: boolean
  rows: number
  seats: number
  note: string
}

export const SPONSORS = ['1xBet', 'Alkofarma', 'GWM', 'Puma', 'Caja Piura', 'Sporting Cristal'] as const

export const SECTORS: SectorDef[] = [
  { id: 'experienscia-platino', tribuna: 'Occidente', name: 'ExperienSCia Platino', rows: 2, seats: 12, note: 'Experiencia premium en palcos de Occidente. Filas y asientos estimados.' },
  { id: 'palco-platino', tribuna: 'Occidente', name: 'Palco Platino', rows: 2, seats: 16, note: 'Palcos con frente de vidrio en la parte alta de Occidente, bajo el techo.' },
  { id: 'occidente-vip', tribuna: 'Occidente', name: 'Occidente VIP', rows: 4, seats: 22, note: 'Zona VIP cubierta de la tribuna Alfredo Quesada.' },
  { id: 'occidente-a', tribuna: 'Occidente', name: 'Occidente Butaca Zona A', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, lado norte.' },
  { id: 'occidente-b', tribuna: 'Occidente', name: 'Occidente Butaca Zona B', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, centro-norte.' },
  { id: 'occidente-c', tribuna: 'Occidente', name: 'Occidente Butaca Zona C', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, centro-sur.' },
  { id: 'occidente-d', tribuna: 'Occidente', name: 'Occidente Butaca Zona D', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, lado sur.' },
  { id: 'occidente-lateral', tribuna: 'Occidente', name: 'Occidente Lateral', rows: 8, seats: 18, note: 'Laterales de Occidente, numeración orientativa.' },
  { id: 'occidente-conadis', tribuna: 'Occidente', name: 'Occidente CONADIS', rows: 1, seats: 12, note: 'Espacios accesibles en la primera línea de Occidente.' },
  { id: 'oriente-1955', tribuna: 'Oriente', name: 'Oriente Central Butaca 1955', rows: 8, seats: 28, note: 'Tribuna Julio César Uribe, sector central descubierto con butaca.' },
  { id: 'oriente-central', tribuna: 'Oriente', name: 'Oriente Central', rows: 6, seats: 26, note: 'Oriente central, distinto de Oriente Central Butaca 1955 en la tabla Joinnus.' },
  { id: 'oriente-lateral', tribuna: 'Oriente', name: 'Oriente Lateral', rows: 10, seats: 20, note: 'Laterales de Oriente, con vomitorios de acceso.' },
  { id: 'popular-norte', tribuna: 'Popular', name: 'Popular Norte', rows: 12, seats: 32, note: 'Tribuna Roberto Palacios, detrás del arco norte. Barra local.' },
]

export const POIS: Poi[] = [
  { id: 'aerea', n: 1, name: 'Vista Aérea', category: 'Exterior', blurb: 'El Gallardo completo, con el eje del campo a 30° NNE–SSW y el Rímac al sur y al oeste.', u: -8, v: -168, y: 136, lookU: 4, lookV: 18, lookY: 2 },
  { id: 'fachada', n: 2, name: 'Fachada Principal', category: 'Exterior', blurb: 'Acceso por el lado de Occidente, frente a la explanada exterior.', u: 2, v: -108, y: 8.2, lookU: 0, lookV: -76, lookY: 4.4 },
  { id: 'rimac', n: 3, name: 'Río Rímac y Terraplén', category: 'Exterior', blurb: 'El cauce bordea el estadio por el oeste y el sur. La cabecera Sur está cerrada junto al terraplén.', u: -18, v: 8, y: 8, lookU: -10, lookV: 95, lookY: 0 },
  { id: 'puente', n: 4, name: 'Puente del Ejército', category: 'Exterior', blurb: 'Arcos amarillos del puente sobre el Rímac, visibles desde Oriente.', u: 40, v: 30, y: 18, lookU: 70, lookV: 150, lookY: 6 },
  { id: 'evitamiento', n: 5, name: 'Vía de Evitamiento', category: 'Exterior', blurb: 'La vía expresa corre al norte-noreste del recinto.', u: 10, v: -40, y: 22, lookU: 20, lookV: -190, lookY: 2 },
  { id: 'amarilla', n: 6, name: 'Línea Amarilla', category: 'Exterior', blurb: 'La Vía Expresa Línea Amarilla pasa al sur del estadio, más allá del río.', u: -8, v: 40, y: 16, lookU: 0, lookV: 130, lookY: 4 },
  { id: 'palco', n: 7, name: 'Palco Platino', category: 'Gradas', blurb: 'Palcos en la coronación de Occidente, protegidos por el techo en voladizo.', u: 0, v: -52, y: 13.2, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'prensa', n: 8, name: 'Cabinas de Prensa', category: 'Gradas', blurb: 'Cabinas en la parte posterior alta de Occidente.', u: 4, v: -28, y: 8.5, lookU: 0, lookV: -54, lookY: 12.2 },
  { id: 'techo', n: 9, name: 'Techo de Occidente', category: 'Gradas', blurb: 'Cubierta blanca curva de Occidente, con cerchas oscuras. Proyecta sombra real sobre las butacas.', u: -6, v: -62, y: 18, lookU: 0, lookV: -46, lookY: 12 },
  { id: 'occidente', n: 10, name: 'Occidente Butaca', category: 'Gradas', blurb: 'Tribuna principal cubierta, butacas celestes y blancas, mirando al campo.', u: -2, v: -44, y: 8.2, lookU: -18, lookV: 28, lookY: 3 },
  { id: 'oriente', n: 11, name: 'Oriente 1955', category: 'Gradas', blurb: 'Oriente Central Butaca 1955, tribuna descubierta frente a Occidente.', u: -2, v: 48, y: 8, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'norte', n: 12, name: 'Popular Norte', category: 'Gradas', blurb: 'Popular detrás del arco NNE. Tribuna de la barra, con acentos celestes.', u: 62, v: 0, y: 8, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'sur', n: 13, name: 'Cabecera Sur', category: 'Exterior', blurb: 'Cabecera Sur · No habilitada (Río Rímac). Talud celeste cerrado, sin butacas.', u: -28, v: 0, y: 7, lookU: -66, lookV: 0, lookY: 5 },
  { id: 'marcador', n: 14, name: 'Marcador', category: 'Gradas', blurb: 'Pantalla LED sobre el muro posterior de Oriente, con el gráfico SC · ALBERTO GALLARDO.', u: 0, v: 62, y: 16, lookU: 0, lookV: 52, lookY: 12 },
  { id: 'banquillo', n: 15, name: 'Banquillo Local', category: 'Césped', blurb: 'Área técnica y banquillo local sobre la banda de Occidente.', u: 6, v: -14, y: 3.8, lookU: -4, lookV: -50, lookY: 8.5 },
  { id: 'centro', n: 16, name: 'Centro del Campo', category: 'Césped', blurb: 'Círculo central. El campo mide 107,7 × 72,8 m según OpenStreetMap.', u: 0, v: -8, y: 2.4, lookU: 18, lookV: 0, lookY: 1 },
  { id: 'arco-norte', n: 17, name: 'Arco Norte', category: 'Césped', blurb: 'Arco del extremo NNE, frente a Popular Norte.', u: 42, v: 6, y: 2.6, lookU: 54, lookV: 0, lookY: 1.2 },
  { id: 'arco-sur', n: 18, name: 'Arco Sur', category: 'Césped', blurb: 'Arco del extremo SSW, hacia el río y la cabecera Sur cerrada.', u: -42, v: -6, y: 2.6, lookU: -54, lookV: 0, lookY: 1.2 },
  { id: 'tunel', n: 19, name: 'Túnel de Vestuarios', category: 'Dentro', blurb: 'Salida de jugadores desde Occidente hacia el centro del campo.', u: 0, v: -50, y: 2.1, lookU: 0, lookV: -20, lookY: 1.6 },
  { id: 'vestuario', n: 20, name: 'Vestuario Local', category: 'Dentro', blurb: 'Vestuario local celeste y blanco, con casilleros, banca y pizarra táctica.', u: 0, v: -70, y: 2.2, lookU: 0, lookV: -62, lookY: 1.8 },
  { id: 'acceso', n: 21, name: 'Sala / Acceso Jugadores', category: 'Dentro', blurb: 'Antesala entre el vestuario y el túnel de salida al campo.', u: 6, v: -62, y: 2.2, lookU: 0, lookV: -52, lookY: 1.6 },
]

export const TOUR_IDS = ['aerea', 'fachada', 'rimac', 'occidente', 'techo', 'tunel', 'vestuario', 'centro', 'oriente', 'norte', 'marcador', 'puente']

export const TRIBUNAS = ['Occidente', 'Oriente', 'Popular'] as const

export interface WalkSpot {
  id: string
  name: string
  u: number
  v: number
  lookU: number
  lookV: number
  lookY: number
}

export const WALK_SPOTS: WalkSpot[] = [
  { id: 'explanada', name: 'Explanada Exterior', u: 0, v: -94, lookU: 0, lookV: -74, lookY: 4.5 },
  { id: 'tunel', name: 'Túnel de Vestuarios', u: 0, v: -50, lookU: 0, lookV: -20, lookY: 1.6 },
  { id: 'vestuario', name: 'Vestuario Local', u: 0, v: -68.5, lookU: 0, lookV: -62, lookY: 1.8 },
  { id: 'borde', name: 'Borde de Cancha', u: 0, v: -34.2, lookU: 0, lookV: 0, lookY: 1.2 },
  { id: 'popular', name: 'Grada Popular Norte', u: 62.2, v: 0, lookU: 0, lookV: 0, lookY: 1.2 },
]
