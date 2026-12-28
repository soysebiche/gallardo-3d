# Estadio Alberto Gallardo 3D

Maqueta 3D interactiva del estadio de Sporting Cristal en Lima. La interfaz está en español y replica el flujo de exploración, butaca y sol/sombra.

Versión 3.0: `gallardo_v3.glb` cuantizado, ortofoto satelital Esri del Rímac, 305 huellas OSM extruidas y las mejoras PBR de v2.1.

## Desarrollo

```bash
npm install
npm run dev
```

## Producción

```bash
npm run build
npm run preview
```

El build estático queda en `dist/` y puede publicarse en Vercel.

## Qué es verificado y qué es aproximado

Verificado con OpenStreetMap y fuentes del blueprint:

- Centro del campo: `-12.037951, -77.045184`
- Campo `107.69 × 72.77 m`
- Eje largo a `30.02°` desde el norte verdadero
- Huella de tribunas, Río Rímac, Vía de Evitamiento, Línea Amarilla y Puente del Ejército
- Sol con `suncalc` en `America/Lima`
- Sectores de venta citados desde Joinnus
- Sponsors 2026: PUMA, 1XBET, Caja Piura, GWM, PagoEfectivo, Alkofarma, ALTOS, Sporade, Cristal y JetSMART

Aproximado:

- Alturas de tribunas, interiores, butacas y numeración de filas/asientos
- El modo Noche usa las 4 torres LED blancas documentadas en las fotos de noviembre 2026

Calibrado en v1.1 con fotos aéreas, satélite y vistas de tribuna:

- Solo tres tribunas operativas: Occidente, Oriente y Popular Norte
- Cabecera Sur cerrada: lona gigante 2026 con 1XBET, escudo y mural de Alberto Gallardo
- Techo de Occidente con fascia azul marino Caja Piura, banquillos Gatorade y arcos amarillos del Puente del Ejército

Novedades v1.2:

- Césped, concreto, techo, asfalto y agua generados en canvas, sin imágenes externas
- Río Rímac, árboles, edificios de Lima/SMP y vías con demarcación
- Sectores Joinnus: ExperienSCia Platino, Palco Platino, Occidente VIP/A–D/Lateral/CONADIS, Oriente Central Butaca 1955, Oriente Central, Oriente Lateral y Popular Norte
- Filas y asientos siguen estimados hasta calibrar el mapa en vivo de Joinnus
- Interruptor Día de partido / Hinchada, apagado por defecto

Novedades v1.3:

- Fachada con vanos celeste/blanco, accesos Occidente, Oriente y Popular Norte, toldos y escudos
- Banquillos arqueados celeste/naranja, área técnica, mesa del cuarto árbitro y banderines
- Cabinas de prensa, Palco Platino y ExperienSCia Platino con frentes de vidrio
- Vallas LED perimetrales con logos oficiales 2026, marcos de aluminio, inclinación de cámara y huecos en banquillos, banderines y túnel
- Compartir abre un panel con enlace, foto HD sin interfaz y video de cámara, con butaca opcional en el deep link
- Ambiente procedural: brisa de Lima o hinchada según Día de partido

Novedades v2.0:

- Casco del estadio, techo parcial de Occidente, Cabecera Sur, barranco, marcador NE, estacionamiento, Puente del Ejército, Vía de Evitamiento y banquillos vienen del GLB
- El césped PBR, las líneas, los arcos y los banderines siguen siendo procedurales
- Túnel y vestuario siguen aproximados: el GLB no incluye interiores
- El script reproducible está en `blender/build_gallardo_v2.py`

Novedades v2.1:

- UVs por proyección de caja en mundo y texturas PBR procedurales sobre el GLB
- Cielo físico con mapa de entorno PMREM, sombras suaves y niebla exponencial de Lima
- Río Rímac con reflejo, barranco texturizado, barrio urbano, árboles y autos instanciados en el estacionamiento

Novedades v3.0:

- Casco v3 con fachada Occidente, letreros legibles, barandas y 4 torres de iluminación
- Fidelidad visual 2026 calibrada con fotos reales: fascia Occidente Caja Piura, friso Oriente, lona de Cabecera Sur, muro Popular Norte, banquillos Gatorade y torres LED
- Terreno satelital 720×720 m con recorte del barranco y del cauce del Rímac
- 305 edificios reales de OpenStreetMap alineados 1:1 con la ortofoto
- Atribución: Satélite: Esri World Imagery · Edificios: © OpenStreetMap contributors
- Compartir exporta PNG y clips UI-free desde el canvas WebGL, con presets de cámara y marca de agua opcional
- Goles 3D es una biblioteca de cuatro partidos históricos verificados en el Gallardo (1995, 2012, 2024 y 2026), reproducible desde cualquier butaca o ángulo aéreo. Los marcadores, fechas y goleadores son oficiales; las trayectorias 3D son ilustrativas
- Homenaje 3D a Alberto "El Jet" Gallardo (#11) en la explanada de Occidente, con placa, línea de tiempo e iluminación conmemorativa. Los datos históricos son oficiales; el memorial es una recreación 3D
- Recibimiento nocturno: modo Noche con hinchada en Occidente, Oriente y Popular Norte, humo y bengalas celestes, papel picado, cánticos de barra y exportación HD desde Compartir
- Mi butaca muestra los precios verificados del Abono Socio PaSCión 2027 en Joinnus (24 dic 2026) y un enlace directo a la venta. Palco Platino, ExperienSCia Platino, CONADIS y Oriente Central no figuran en esa venta pública
- ¿Me da el sol? incluye cielo de Lima: Despejado, Nublado (panza de burro) y Garúa, con clima real opcional vía Open-Meteo. La sombra del techo sigue siendo geométrica; el cielo cambia el confort, la luz 3D y la llovizna
- Visibilidad desde la grada: aforo Vacío / Medio / Lleno, filas de adelante sentadas o de pie, y un indicador geométrico de sightline en Mi butaca. La butaca propia queda libre para que la cabeza 3D no tape la cámara
- Comparar: vista 3D partida con dos cámaras en el mismo canvas WebGL, sol/sombra sincronizados y precios verificados del Abono Socio PaSCión 2027. En escritorio el corte es lado a lado; en el teléfono, arriba y abajo
- Foto real: fotografías verificadas del Estadio Alberto Gallardo junto a la vista 3D de Mi butaca, incluidas tomas 2026 del techo de Occidente, el friso de Oriente y la iluminación nocturna de noviembre 2026
- Césped procedural multi-escala: franjas de corte nítidas, variación FBM, desgaste suave en áreas y círculo central, y detalle de briznas que aparece al acercar la cámara
- Noche coreografiada (~1,5 s): el cielo cruza a noche limeña y las 4 torres LED se encienden en barrido, con rebote cálido bajo el techo de Occidente y uplights en la fachada
- Tone mapping ACES Filmic con exposición por preset, hemisferio cálido/frío y niebla atmosférica, sin alterar el azimut/elevación solar de `suncalc`
- Interruptor Techo Occidente en Ambiente para inspeccionar la tribuna desde arriba
- Navegación canvas-first: barra superior mínima, dock de 4 pilares (Explorar, Butacas, Experiencias, Ambiente) y pines 3D apagados al abrir, para dejar el estadio despejado
- Césped / Bajar al césped: primera persona a 1,72 m sobre el campo real, con balón, regate, disparo y detección de gol en los arcos Norte y Sur. Atajo `G`
- Modo partido: simulación continua y liviana (celestes vs. rival) visible desde cualquier butaca; se oculta en Goles 3D y en el modo Césped
