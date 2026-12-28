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

export const SPONSORS = [
  'PUMA',
  '1XBET',
  'CAJA PIURA',
  'GWM',
  'PagoEfectivo',
  'Alkofarma',
  'ALTOS',
  'SPORADE',
  'CRISTAL',
  'JetSMART',
] as const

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
  { id: 'fachada', n: 2, name: 'Fachada Principal', category: 'Exterior', blurb: 'Entrada de Occidente sobre la avenida: fascia celeste SPORTING CRISTAL / ESTADIO ALBERTO GALLARDO, mayólica, puertas 6–10 y viaducto de Evitamiento.', u: 20, v: -97.2, y: 5.6, lookU: 6, lookV: -73.8, lookY: 3.8 },
  { id: 'rimac', n: 3, name: 'Río Rímac y Barranco', category: 'Exterior', blurb: 'El barranco baja hacia el Rímac detrás de la cabecera Sur cerrada.', u: -48, v: 42, y: 16, lookU: -110, lookV: 10, lookY: -10 },
  { id: 'puente', n: 4, name: 'Puente del Ejército', category: 'Exterior', blurb: 'Arcos amarillos del puente sobre el Rímac, al oriente del estadio.', u: 48, v: 118, y: 22, lookU: 8, lookV: 210, lookY: 4 },
  { id: 'evitamiento', n: 5, name: 'Vía de Evitamiento', category: 'Exterior', blurb: 'Viaducto de la vía expresa al norte-noreste, con pilares apoyados en el terreno.', u: 92, v: -28, y: 18, lookU: 168, lookV: -42, lookY: 3 },
  { id: 'amarilla', n: 6, name: 'Línea Amarilla', category: 'Exterior', blurb: 'La Vía Expresa Línea Amarilla pasa al sur del estadio, más allá del río.', u: -8, v: 40, y: 16, lookU: 0, lookV: 130, lookY: 4 },
  { id: 'palco', n: 7, name: 'Palco Platino', category: 'Gradas', blurb: 'Palcos con frente de vidrio bajo el techo parcial de Occidente.', u: 0, v: -49.4, y: 9.5, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'prensa', n: 8, name: 'Cabinas de Prensa', category: 'Gradas', blurb: 'Cabinas en la parte posterior alta de Occidente, bajo la cubierta.', u: 2, v: -36, y: 9.2, lookU: 0, lookV: -56.5, lookY: 12.1 },
  { id: 'techo', n: 9, name: 'Techo de Occidente', category: 'Gradas', blurb: 'Cubierta de Occidente con fascia azul marino, logo Caja Piura, escudos de Sporting Cristal y cerchas blancas. El techo proyecta sombra real.', u: 2, v: -16, y: 7.5, lookU: 0, lookV: -50, lookY: 12.8 },
  { id: 'occidente', n: 10, name: 'Occidente Butaca', category: 'Gradas', blurb: 'Tribuna principal, butacas celestes abajo y blancas en el bloque central.', u: -2, v: -44.2, y: 3.4, lookU: 8, lookV: 18, lookY: 1.4 },
  { id: 'oriente', n: 11, name: 'Oriente 1955', category: 'Gradas', blurb: 'Oriente Central Butaca 1955, tribuna descubierta con friso 2026 celeste, Caja Piura, GWM y graderío celeste.', u: -2, v: 46.8, y: 4.2, lookU: 0, lookV: 0, lookY: 1 },
  { id: 'norte', n: 12, name: 'Popular Norte', category: 'Gradas', blurb: 'Popular detrás del arco NNE, con muro 2026 PUMA, Tribuna Celeste y 1XBET, malla de seguridad y banderolas Extremo Celeste.', u: 34, v: 0, y: 4.8, lookU: 66, lookV: 0, lookY: 5.2 },
  { id: 'sur', n: 13, name: 'Cabecera Sur', category: 'Exterior', blurb: 'Cabecera Sur · No habilitada (Río Rímac). Lona gigante 2026 con 1XBET y el mural de Alberto Gallardo, sin butacas.', u: -24, v: 0, y: 5.2, lookU: -64, lookV: 0, lookY: 6.4 },
  { id: 'marcador', n: 14, name: 'Marcador', category: 'Gradas', blurb: 'Pantalla LED en la esquina nororiente, entre Popular Norte y Oriente.', u: 44, v: 24, y: 15.2, lookU: 65, lookV: 42, lookY: 13.3 },
  { id: 'banquillo', n: 15, name: 'Banquillo Local', category: 'Césped', blurb: 'Área técnica y banquillos Gatorade naranja sobre la banda de Occidente.', u: 6, v: -14, y: 3.8, lookU: -4, lookV: -42, lookY: 2.2 },
  { id: 'centro', n: 16, name: 'Centro del Campo', category: 'Césped', blurb: 'Círculo central. El campo mide 107,7 × 72,8 m según OpenStreetMap.', u: 0, v: -8, y: 2.4, lookU: 18, lookV: 0, lookY: 1 },
  { id: 'arco-norte', n: 17, name: 'Arco Norte', category: 'Césped', blurb: 'Arco del extremo NNE, frente a Popular Norte.', u: 42, v: 6, y: 2.6, lookU: 54, lookV: 0, lookY: 1.2 },
  { id: 'arco-sur', n: 18, name: 'Arco Sur', category: 'Césped', blurb: 'Arco del extremo SSW, hacia el río y la cabecera Sur cerrada.', u: -42, v: -6, y: 2.6, lookU: -54, lookV: 0, lookY: 1.2 },
  { id: 'tunel', n: 19, name: 'Túnel de Vestuarios', category: 'Dentro', blurb: 'Aproximado: el GLB v2.0 no modela interiores. Desde el césped se mira la boca del túnel; Caminar entra al volumen estimado.', u: 0, v: -33.5, y: 2.4, lookU: 0, lookV: -42, lookY: 1.6 },
  { id: 'vestuario', n: 20, name: 'Vestuario Local', category: 'Dentro', blurb: 'Aproximado: el vestuario no está en el GLB. La vista orbital queda en el concourse detrás de Occidente; Caminar entra al volumen estimado.', u: 10, v: -62.5, y: 3.4, lookU: 0, lookV: -56, lookY: 3.2 },
  { id: 'acceso', n: 21, name: 'Sala / Acceso Jugadores', category: 'Dentro', blurb: 'Aproximado: antesala entre el vestuario y el túnel. El volumen interior solo se recorre en primera persona.', u: 8, v: -60.5, y: 3.2, lookU: 0, lookV: -64, lookY: 1.8 },
  { id: 'homenaje', n: 22, name: 'Homenaje a Alberto Gallardo · #11', category: 'Exterior', blurb: 'Memorial 3D en la plaza de vereda de Occidente dedicado a Alberto "El Jet" Gallardo, ídolo celeste y nombre del estadio.', u: -43.4, v: -88.8, y: 5.2, lookU: -47.2, lookV: -77.0, lookY: 3.2 },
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
  { id: 'explanada', name: 'Explanada Exterior', u: 0, v: -76.6, lookU: 0, lookV: -73.4, lookY: 4.2 },
  { id: 'tunel', name: 'Túnel (aprox.)', u: 0, v: -42.5, lookU: 0, lookV: -18, lookY: 1.6 },
  { id: 'vestuario', name: 'Vestuario (aprox.)', u: 0, v: -64.2, lookU: 0, lookV: -58, lookY: 1.8 },
  { id: 'borde', name: 'Borde de Cancha', u: 0, v: -34.2, lookU: 0, lookV: 0, lookY: 1.2 },
  { id: 'popular', name: 'Grada Popular Norte', u: 61.6, v: 0, lookU: 0, lookV: 0, lookY: 1.2 },
]
