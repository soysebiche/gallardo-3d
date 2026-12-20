# Estadio Alberto Gallardo 3D

Maqueta 3D interactiva del estadio de Sporting Cristal en Lima. La interfaz está en español y replica el flujo de exploración, butaca y sol/sombra.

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
- Sponsors 2026: 1xBet, Alkofarma, GWM, Puma, Caja Piura, Sporting Cristal

Aproximado:

- Alturas de tribunas, techo de Occidente, interiores, butacas y numeración de filas/asientos
- Popular Sur se muestra cerrada junto al río
- El modo Noche usa torres estilizadas: el Gallardo no tiene iluminación artificial permanente documentada
- La asignación Occidente = lateral oeste con techo se infiere por orientación y uso habitual; conviene contrastarla con fotos de partido
