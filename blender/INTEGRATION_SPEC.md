# Estadio Alberto Gallardo v2.0 — GLB Integration Spec

File: `/workspace/gallardo-3d/blender/gallardo_v2.glb`
Source script: `/workspace/gallardo-3d/blender/build_gallardo_v2.py` (Blender 4.3, pure bmesh; build ~2 s)

Revision: 3 visual fixes (2026 sponsors instead of adidas, distant low horizon ridge instead of blocky hills, viaduct pillars embedded in the ground). Mesh/node names unchanged.

| Item | Value |
|---|---|
| Format | glTF 2.0 binary (.glb), Y-up |
| Size | 3,813,620 bytes (3.6 MB) ≤ 5 MB |
| Triangles | 72,906 |
| Meshes / nodes | 60 / 60 (flat scene, one mesh per node) |
| Materials | 47, PBR metallic-roughness, base colours only (no textures) |
| Node transforms | identity (no rotation/scale on generated nodes); sponsor/sign **text** nodes carry a translation (their mesh is local) |

## Coordinate frame (critical)

The GLB is authored in the **app world frame** of `src/three/frame.ts`, with the 30.02° pitch azimuth **baked into the vertices**. Add it to the scene root with an identity transform; do **not** rotate it by `yawFromPitch()`.

```
A = 30.02°
glTF X =  u·sin(A) + v·cos(A)
glTF Y =  y                       (0 = turf level)
glTF Z = -u·cos(A) + v·sin(A)
```
u = along pitch length (+u → NNE / Popular Norte, −u → SSW / Cabecera Sur + Río Rímac)
v = across pitch width (+v → ESE / Oriente, −v → WNW / Occidente)

Checked on export: `Pitch_Grass_Preview` is centred at the origin at Y=0; `Occidente_*` lies on −v (negative X/Z); `CabeceraSur_*`, `Sur_Barranco_Cliff` and `Rio_Rimac_Bed` lie on −u (+Z); cliff bottom and river bed at Y ≈ −18.7 m.

## Nodes

- **Preview only (hide if the app draws its own):** `Pitch_Grass_Preview`, `Goals_Preview`. `Apron_Grass` and `Ground_Surround` are context ground.
- **Occidente:** `Occidente_Bowl`, `Occidente_Seats_Celeste`, `Occidente_Seats_White`, `Occidente_Stairs`, `Occidente_Vomitorios`, `Occidente_Parapet_Rails`, `Occidente_Roof_Main`, `Occidente_Roof_SouthWing` (the two adjoining dark-grey sections of the partial roof; side wings of the stand are open), `Occidente_Roof_Trusses`, `Occidente_Palcos_Glass`, `Occidente_PressBooth`, `Occidente_Exterior_Wall`, `Occidente_Parking_Lot`, `Occidente_Parking_Cars`.
- **Oriente:** `Oriente_Bowl`, `Oriente_Seats`, `Oriente_YellowStairs`, `Oriente_Vomitorios`, `Oriente_BackWall_Sponsors`, `Oriente_SponsorText_0..5`.
- **Popular Norte:** `PopularNorte_Bowl`, `PopularNorte_Curve_NE`, `PopularNorte_Curve_NW`, `PopularNorte_YellowStairs`, `PopularNorte_Seats`, `PopularNorte_BackWall`, `Norte_BannerText_0..3`, `Corner_BackWalls`.
- **NE scoreboard:** `NE_Scoreboard_Structure`, `NE_Scoreboard_Text_Screen`, `NE_Scoreboard_Text_SideA/SideB/Bottom`.
- **Cabecera Sur (closed end):** `CabeceraSur_Talud`, `CabeceraSur_SignFrame`, `CabeceraSur_SignText_1/2` ("ESTADIO" / "ALBERTO GALLARDO"), `CabeceraSur_BannerText` ("CRISTAL"), `CabeceraSur_NetPylons`, `CabeceraSur_CornerWalls`.
- **Barranco / river:** `Sur_Barranco_Cliff`, `Sur_Cliff_Top_Ground`, `Sur_Retaining_Wall`, `Rio_Rimac_Bed`.
- **Other:** `Dugouts_Arched`, `PuenteEjercito_Arches`, `Evitamiento_Viaduct` (now includes a ground strip under the deck; all 6 pillars run from the deck underside down to Y = −1.5, i.e. 1.5 m below the terrain plane at Y ≈ −0.02, each with a footing), `Lima_Hills_Silhouette` (now a distant low horizon ridge, ~420–650 m from the pitch centre, max Y ≈ 25 m, muted dusty haze grey-terracotta `#a89a90`).

## Materials relevant to the app

- Transparent (`alphaMode: BLEND`): `Glass_Palco`, `Safety_Net`, `Dugout_Celeste_Canopy`, `Dugout_Orange_Canopy`.
- All materials were exported `doubleSided: true` so thin sheets (seats, roof panels, nets, canopies) render from both sides. The app may set `side = THREE.DoubleSide` explicitly if it overrides materials.
- `LED_Scoreboard_Screen` is a plain dark material; the app can swap it for an emissive/video texture if wanted.
- For the **sun/shadow simulator**, make `Occidente_Roof_Main`, `Occidente_Roof_SouthWing` and `Occidente_Roof_Trusses` `castShadow = true` (and keep the other stands as shadow casters). Their geometry already sits in the world frame, so the existing directional-light math needs no change.

## Loading example (Three.js)

```ts
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const gltf = await new GLTFLoader().loadAsync('/models/gallardo_v2.glb')
const root = gltf.scene              // identity transform; already in world frame
for (const n of ['Pitch_Grass_Preview', 'Goals_Preview']) {
  const o = root.getObjectByName(n); if (o) o.visible = false
}
root.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true } })
scene.add(root)
```

## Verification previews (Blender Workbench, 960×540)

- `preview_v2_01_aerial_sur_occidente.png` — aerial from SSW/Occidente: partial 2-section roof, open wings, parking, Puente del Ejército, hills.
- `preview_v2_02_occidente_techo.png` — Occidente from the pitch: celeste lower seats, white central upper blocks, red stairs, palcos band, two dugouts.
- `preview_v2_03_cabecera_sur_barranco.png` — closed Cabecera Sur, ribbed retaining wall, rocky barranco down to the river.
- `preview_v2_04_norte_marcador.png` — Popular Norte curves, NE LED scoreboard, sponsor boards, Vía de Evitamiento viaduct.
- Extra check `/tmp/sur_in.png` — from the pitch toward Cabecera Sur: "CRISTAL" and "ESTADIO ALBERTO GALLARDO" read correctly (not mirrored).

## Known approximations / follow-ups

- Sponsor boards / banners use 2026 sponsors: Oriente back wall = CAJA PIURA, CRISTAL, PUMA, LA RAZA CELESTE, 1XBET, GWM; Popular Norte back wall = CRISTAL, PUMA, ALKOFARMA, CRISTAL; NE scoreboard keeps 1XBET / FUERZA CRISTAL / SPORTING CRISTAL. All `adidas` panels/text were removed (no "adidas" remains in the GLB). Sponsor list as given for 2026; placement per board is an arrangement, not verified board-by-board against photos.
- Interior spaces (vestuario, túnel) are not modelled in this GLB.
- Seat row/seat numbering for the Joinnus "Mi butaca" selector is not encoded in the GLB; seat positions must be derived procedurally or from a sidecar JSON.
- `Lima_Hills_Silhouette` is a single smooth distant ridge; it can be hidden if the app prefers its own sky dome / horizon.
- Preview renders were Workbench (flat shading); in-app lighting/shadows will look different.
