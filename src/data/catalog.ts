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
  { id: 'palco-platino', tribuna: 'Occidente', name: 'Palco Platino', rows: 2, seats: 16, note: 'Palcos en la parte alta de Occidente, bajo el techo.' },
  { id: 'occidente-vip', tribuna: 'Occidente', name: 'Occidente VIP', rows: 4, seats: 22, note: 'Zona VIP cubierta de la tribuna Alfredo Quesada.' },
  { id: 'occidente-a', tribuna: 'Occidente', name: 'Occidente Butaca Zona A', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, lado norte.' },
  { id: 'occidente-b', tribuna: 'Occidente', name: 'Occidente Butaca Zona B', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, centro-norte.' },
  { id: 'occidente-c', tribuna: 'Occidente', name: 'Occidente Butaca Zona C', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, centro-sur.' },
  { id: 'occidente-d', tribuna: 'Occidente', name: 'Occidente Butaca Zona D', rows: 8, seats: 24, note: 'Butacas centrales cubiertas, lado sur.' },
  { id: 'occidente-lateral', tribuna: 'Occidente', name: 'Occidente Lateral', rows: 8, seats: 18, note: 'Laterales de Occidente, numeración orientativa.' },
  { id: 'occidente-conadis', tribuna: 'Occidente', name: 'Occidente CONADIS', rows: 1, seats: 12, note: 'Espacios accesibles en la primera línea de Occidente.' },
  { id: 'oriente-1955', tribuna: 'Oriente', name: 'Oriente Central Butaca 1955', rows: 12, seats: 28, note: 'Tribuna Julio César Uribe, sector central descubierto.' },
  { id: 'oriente-lateral', tribuna: 'Oriente', name: 'Oriente Lateral', rows: 10, seats: 20, note: 'Laterales de Oriente, con vomitorios de acceso.' },
  { id: 'popular-norte', tribuna: 'Popular', name: 'Popular Norte', rows: 12, seats: 32, note: 'Tribuna Roberto Palacios, detrás del arco norte. Barra local.' },
  { id: 'popular-sur', tribuna: 'Popular', name: 'Popular Sur (Cerrada)', closed: true, rows: 0, seats: 0, note: 'Cerrada por seguridad: colinda con el terraplén del Río Rímac.' },
]

export const POIS: Poi[] = [
  { id: 'aerea', n: 1, name: 'Vista Aérea', category: 'Exterior', blurb: 'El Gallardo completo, con el eje del campo a 30° NNE–SSW y el Rímac al sur y al oeste.', u: -20, v: -150, y: 118, lookU: 0, lookV: 0, lookY: 2 },
  { id: 'fachada', n: 2, name: 'Fachada Principal', category: 'Exterior', blurb: 'Acceso por el lado de Occidente, frente a la explanada exterior.', u: 0, v: -78, y: 6, lookU: 0, lookV: -48, lookY: 8 },
  { id: 'rimac', n: 3, name: 'Río Rímac y Terraplén', category: 'Exterior', blurb: 'El cauce bordea el estadio por el oeste y el sur. La tribuna Sur queda junto al terraplén.', u: -18, v: 8, y: 8, lookU: -10, lookV: 95, lookY: 0 },
  { id: 'puente', n: 4, name: 'Puente del Ejército', category: 'Exterior', blurb: 'Silueta del puente sobre el Rímac, al este-sureste del campo.', u: 40, v: 30, y: 18, lookU: 70, lookV: 150, lookY: 6 },
  { id: 'evitamiento', n: 5, name: 'Vía de Evitamiento', category: 'Exterior', blurb: 'La vía expresa corre al norte-noreste del recinto.', u: 10, v: -40, y: 22, lookU: 20, lookV: -190, lookY: 2 },
  { id: 'amarilla', n: 6, name: 'Línea Amarilla', category: 'Exterior', blurb: 'La Vía Expresa Línea Amarilla pasa al sur del estadio, más allá del río.', u: -8, v: 40, y: 16, lookU: 0, lookV: 130, lookY: 4 },
  { id: 'palco', n: 7, name: 'Palco Platino', category: 'Gradas', blurb: 'Palcos en la coronación de Occidente, protegidos por el techo en voladizo.', u: 0, v: -52, y: 13.2, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'prensa', n: 8, name: 'Cabinas de Prensa', category: 'Gradas', blurb: 'Cabinas en la parte posterior alta de Occidente.', u: 8, v: -56, y: 14.4, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'techo', n: 9, name: 'Techo de Occidente', category: 'Gradas', blurb: 'Cubierta en voladizo de la tribuna principal. Proyecta sombra real sobre las butacas.', u: -6, v: -62, y: 18, lookU: 0, lookV: -46, lookY: 12 },
  { id: 'occidente', n: 10, name: 'Occidente Butaca', category: 'Gradas', blurb: 'Tribuna principal cubierta, butacas celestes y blancas, mirando al campo.', u: 4, v: -46, y: 7.5, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'oriente', n: 11, name: 'Oriente 1955', category: 'Gradas', blurb: 'Oriente Central Butaca 1955, tribuna descubierta frente a Occidente.', u: -2, v: 48, y: 8, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'norte', n: 12, name: 'Popular Norte', category: 'Gradas', blurb: 'Popular detrás del arco NNE. Tribuna de la barra, con acentos celestes.', u: 62, v: 0, y: 8, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'sur', n: 13, name: 'Popular Sur', category: 'Gradas', blurb: 'Tribuna más baja, junto al río. Históricamente restringida o cerrada.', u: -60, v: 2, y: 6, lookU: -20, lookV: 0, lookY: 1 },
  { id: 'marcador', n: 14, name: 'Marcador', category: 'Gradas', blurb: 'Marcador LED de 12 × 6 m sobre el lado de Oriente.', u: 18, v: 58, y: 12, lookU: 0, lookV: 52, lookY: 10 },
  { id: 'banquillo', n: 15, name: 'Banquillo Local', category: 'Césped', blurb: 'Área técnica y banquillo local sobre la banda de Occidente.', u: -8, v: -38.2, y: 2.2, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'centro', n: 16, name: 'Centro del Campo', category: 'Césped', blurb: 'Círculo central. El campo mide 107,7 × 72,8 m según OpenStreetMap.', u: 0, v: -8, y: 2.4, lookU: 18, lookV: 0, lookY: 1 },
  { id: 'arco-norte', n: 17, name: 'Arco Norte', category: 'Césped', blurb: 'Arco del extremo NNE, frente a Popular Norte.', u: 42, v: 6, y: 2.6, lookU: 54, lookV: 0, lookY: 1.2 },
  { id: 'arco-sur', n: 18, name: 'Arco Sur', category: 'Césped', blurb: 'Arco del extremo SSW, hacia el río y la tribuna Sur.', u: -42, v: -6, y: 2.6, lookU: -54, lookV: 0, lookY: 1.2 },
  { id: 'tunel', n: 19, name: 'Túnel de Vestuarios', category: 'Dentro', blurb: 'Salida de jugadores desde Occidente hacia el centro del campo.', u: 0, v: -50, y: 2.1, lookU: 0, lookV: -20, lookY: 1.6 },
  { id: 'vestuario', n: 20, name: 'Vestuario Local', category: 'Dentro', blurb: 'Vestuario local celeste y blanco, con casilleros. Interior aproximado.', u: 0, v: -70, y: 2.2, lookU: 0, lookV: -62, lookY: 1.8 },
  { id: 'acceso', n: 21, name: 'Sala / Acceso Jugadores', category: 'Dentro', blurb: 'Antesala entre el vestuario y el túnel de salida al campo.', u: 6, v: -62, y: 2.2, lookU: 0, lookV: -52, lookY: 1.6 },
]

export const TOUR_IDS = ['aerea', 'fachada', 'rimac', 'occidente', 'techo', 'tunel', 'vestuario', 'centro', 'oriente', 'norte', 'marcador', 'puente']

export const TRIBUNAS = ['Occidente', 'Oriente', 'Popular'] as const
