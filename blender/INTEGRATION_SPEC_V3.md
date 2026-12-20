# Estadio Alberto Gallardo v3.0 (Phase 2) — Integration Spec

Generated 2026-12-20. Files are in `/workspace/gallardo-3d/blender/`.

## 1. Files

| File | Bytes | Notes |
|---|---|---|
| `gallardo_v3.glb` | 4,919,212 (4.7 MiB) | **Use this one.** Quantized with `KHR_mesh_quantization` (listed in extensionsUsed **and** extensionsRequired). |
| `gallardo_v3_raw.glb` | 8,379,940 | Unquantized export straight from Blender (same geometry). Keep as fallback only. |
| `build_gallardo_v3.py` | — | Blender build script (`blender --background --python build_gallardo_v3.py`), writes the raw GLB to `gallardo_v3.glb`. |
| `quantize_glb_v3.py` | — | `python3 quantize_glb_v3.py gallardo_v3_raw.glb gallardo_v3.glb` |
| `rimac_satellite_2k.jpg` | 652,209 | 2048×2048 real Esri World Imagery ortho, true north-up |
| `rimac_satellite_meta.json` | 1,417 | Georeferencing metadata |
| `sat_alignment_check.png` | 7,353,314 | Debug overlay: 107.69 × 72.77 m pitch outline rotated 30.02° on the satellite image |
| `rimac_osm_buildings.json` | 50,942 | 305 real OSM building footprints |
| `preview_v3_01_aerial.png`, `preview_v3_02_occidente_facade.png`, `preview_v3_03_barranco_smooth.png` | — | Blender Workbench verification renders (flat shading, no textures) |

### gallardo_v3.glb metrics
- Triangles: **118,779** (< 130k)
- Meshes / nodes: **68 / 68** (flat scene, one mesh per node)
- Materials: **48**, no embedded textures (procedural/PBR textures are applied by the app, as in v2.1)
- UVs: **every primitive has TEXCOORD_0** (box-projected in Blender before export)
- Quantization: POSITION int16, NORMAL int8, TEXCOORD uint16. Each node carries the dequantization `scale` (and keeps any text-node translation/rotation). Max position error ≈ 0.010 m, max normal error ≈ 0.005.
- No `adidas` anywhere; `Occidente_Parking_Cars` removed.

## 2. Coordinate frame (unchanged from v2.0)

App world frame of `src/three/frame.ts`: +X = East, −Z = North, +Z = South, Y up, origin = pitch centre. The 30.02° azimuth is **baked into the vertices**, so add the GLB with an identity root transform (do not rotate it).

```
A = 30.02°
glTF X =  u·sin(A) + v·cos(A)
glTF Y =  y
glTF Z = -u·cos(A) + v·sin(A)
```
u = along pitch (+u → Popular Norte, −u → Cabecera Sur / Río Rímac); v = across pitch (+v → Oriente, −v → Occidente / parking).

## 3. What changed vs v2.0

New nodes:
- `Occidente_Facade_Detail_V3` — recessed bays, pilasters + capitals, cornice, plinth, entrance gate frames, perimeter railings on the Occidente exterior.
- `Occidente_Roof_Fascia_V3` — roof edge fascia, drainage trim, downpipes.
- `Occidente_Window_Mullions_V3` — mullions/frames/sills on palcos glass and press booths.
- `Occidente_Facade_SignBoards_V3` + `Occidente_Facade_Text_1` ("ESTADIO ALBERTO GALLARDO"), `Occidente_Facade_Text_2` ("CLUB SPORTING CRISTAL"), `Occidente_Facade_Text_3` ("FUERZA CRISTAL") — on the rear wall of Occidente facing the parking lot. Verified readable (not mirrored) from the parking side; celeste/blue panels with white border and white text.
- `Floodlight_Towers_V3` — 4 tapered lattice masts with catwalks and 6×3 LED lamp arrays, 12,000 tris.
- `Stand_Aisle_Rails_V3` — steel handrails along aisles/parapets of Oriente and Popular Norte plus vomitorio frames. (`Occidente_Parapet_Rails` kept from v2.)

Rebuilt nodes:
- `Sur_Barranco_Cliff` — smooth sculpted cliff, 18,860 tris, smooth-shaded, with horizontal sedimentary strata ledges and gullies; tucked under `Sur_Cliff_Top_Ground` at the top lip and extended as a toe under `Rio_Rimac_Bed` (Y ≈ −18.7 m). Bounds X −157.1..30.4, Z 24.7..166.9, Y −18.95..−0.28. It carries per-face earth vertex colours (strata banding).
- `Ground_Surround` — reduced to the immediate stadium apron/concourse + parking surround only: X −113.2..90.7, Z −102.2..84.4, Y −0.02 (9 tris). Everything outside it is left for the satellite terrain.

Removed: `Occidente_Parking_Cars` (app draws instanced cars).

Kept: all verified v2.0 architecture and 2026 sponsors (PUMA, 1XBET, ALKOFARMA, GWM, CAJA PIURA). Preview-only nodes are still `Pitch_Grass_Preview` and `Goals_Preview`.

## 4. Floodlight head positions (world metres, app frame)

Head = centre of the LED lamp array (lamp geometry spans Y 35.8..39.4; mast top Y = 36.0). Attach night halos / spotlights here.

| Tower | pitch (u, v) | world (x, y, z) |
|---|---|---|
| SW_Occidente_Sur | (−63.0, −61.0) | (−83.971, 37.6, 23.926) |
| SE_Oriente_Sur | (−63.0, 58.0) | (18.617, 37.6, 83.196) |
| NW_Occidente_Norte | (71.0, −60.0) | (−16.363, 37.6, −91.120) |
| NE_Oriente_Norte | (74.0, 58.0) | (86.890, 37.6, −34.914) |

Tower corner positions are laid out from night photos, not surveyed. Lamp material: `Floodlight_LED_Lamp` (emissive white); housing: `Floodlight_Lamp_Housing`. All 4 towers are one mesh, so halos must be separate app objects at these coordinates.

## 5. Satellite ortho-texture

- Source: Esri World Imagery, zoom 19 tiles, stitched and resampled. Attribution: "Esri, Maxar, Earthstar Geographics, and the GIS User Community".
- 2048×2048, **720.0 m × 720.0 m**, 0.3516 m/px, centred on (−12.037951, −77.045184).
- Bounds: X **[−360, 360]**, Z **[−360, 360]**. Image top = north (−Z), right = east (+X).
- UV: `u = (x + 360) / 720`, `v = 1 − (z + 360) / 720` with the default `flipY = true`.
- Placement: `PlaneGeometry(720, 720)` rotated `rotation.x = −Math.PI/2`, at Y ≈ −0.05 (just under `Ground_Surround` at −0.02). With that rotation, plane +X → world +X and plane +Y → world −Z, so default UVs already put north at the top.
- Alignment check (`sat_alignment_check.png`): the rotated pitch outline sits on the satellite pitch; visually aligned.
- JPEG is 652 KB. It was encoded with ffmpeg mjpeg q:v 10 because libjpeg quality 86–88 gave ~1.5 MB on this detailed imagery.

## 6. OSM buildings

- Source: OpenStreetMap via Overpass (`lz4.overpass-api.de` mirror; `overpass-api.de` returned HTTP 502 and `overpass.kumi.systems` returned non-JSON). **Real OSM footprints.** License ODbL, © OpenStreetMap contributors (show attribution).
- 305 buildings within 360 m of the pitch centre. Excluded: 154 outside radius, 12 on Puente del Ejército / Vía de Evitamiento, 2 stadium structures, 2 inside stadium grounds, 30 smaller than 8 m².
- Each entry: `{ id, footprint: [[x, z], ...] (open ring, world metres), height, heightSource }`.
- Heights: 4 from OSM `building:levels` (×3 m + 0.5); 301 estimated as a deterministic 6–14 m variation seeded by OSM id (range in file 3.5–14.0 m). Heights are approximate.
- Suggested rendering: extrude footprints (`THREE.ExtrudeGeometry` on Shape in X/−Z or X/Z with care for winding), flat roofs, muted Lima concrete/brick colours; skip any footprint overlapping the satellite river/roads if artifacts appear.

## 7. Loading notes (Three.js)

```ts
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
// KHR_mesh_quantization is supported natively by three's GLTFLoader; no extra decoder needed.
const gltf = await new GLTFLoader().loadAsync('/models/gallardo_v3.glb')
const root = gltf.scene            // identity transform, already in world frame
for (const n of ['Pitch_Grass_Preview', 'Goals_Preview']) {
  const o = root.getObjectByName(n); if (o) o.visible = false
}
scene.add(root)
```

- Quantized accessors are normalized integers; three dequantizes via the node scale. Do not overwrite node `scale` when instancing or cloning without keeping it.
- `Sur_Barranco_Cliff` has `COLOR_0` vertex colours; enable `vertexColors` if the cliff material should show the strata banding.
- Transparent materials (alphaMode BLEND): `Glass_Palco`, `Safety_Net`, `Dugout_Celeste_Canopy`, `Dugout_Orange_Canopy`. All materials are double sided.
- Sun/shadow: keep `Occidente_Roof_Main`, `Occidente_Roof_SouthWing`, `Occidente_Roof_Trusses` as shadow casters (unchanged from v2).
- If the app drew v2.1 procedural cars, trees or grey ground beyond the apron, keep cars inside `Occidente_Parking_Lot` (X −107.2..−31.3, Z −97.7..17.7) and let the satellite plane show the surroundings.
- `Lima_Hills_Silhouette` extends far out (scene bounds X −693..648, Z −609..705); hide it if the satellite terrain + fog replaces the horizon.

## 8. Known approximations
- Floodlight tower positions, facade detailing and signage layout are interpreted from photos, not surveyed.
- OSM heights mostly estimated.
- Cliff still shows some faceting in flat Workbench previews; smooth shading is enabled, and in-app lighting will look softer.
- Interiors (túnel, vestuario) are not in this GLB.
