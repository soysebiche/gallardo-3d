import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { upgradeStadiumMaterials } from './pbrMaterials'
import { scoreboardTexture } from './textures'

export const GALLARDO_MODEL_URL = '/models/gallardo_v3.glb'
export const GALLARDO_MODEL_BYTES = 4_919_212

const HIDDEN_PREVIEW = ['Pitch_Grass_Preview', 'Goals_Preview', 'Apron_Grass', 'Lima_Hills_Silhouette'] as const

const INTERIOR_BLOCKERS = [
  'Occidente_Bowl',
  'Occidente_Seats_Celeste',
  'Occidente_Seats_White',
  'Occidente_Stairs',
  'Occidente_Vomitorios',
  'Occidente_Parapet_Rails',
  'Occidente_Exterior_Wall',
  'Occidente_Palcos_Glass',
  'Occidente_PressBooth',
  'Occidente_Facade_Detail_V3',
] as const

const SHADOW_CASTERS = [
  'Occidente_Roof_Main',
  'Occidente_Roof_SouthWing',
  'Occidente_Roof_Trusses',
  'Occidente_Roof_Fascia_V3',
  'Occidente_Bowl',
  'Occidente_Seats_Celeste',
  'Occidente_Seats_White',
  'Occidente_Exterior_Wall',
  'Occidente_Palcos_Glass',
  'Occidente_PressBooth',
  'Occidente_Facade_Detail_V3',
  'Occidente_Window_Mullions_V3',
  'Oriente_Bowl',
  'Oriente_Seats',
  'Oriente_BackWall_Sponsors',
  'PopularNorte_Bowl',
  'PopularNorte_Curve_NE',
  'PopularNorte_Curve_NW',
  'PopularNorte_Seats',
  'PopularNorte_BackWall',
  'Corner_BackWalls',
  'CabeceraSur_Talud',
  'CabeceraSur_SignFrame',
  'NE_Scoreboard_Structure',
  'Dugouts_Arched',
  'PuenteEjercito_Arches',
  'Evitamiento_Viaduct',
  'Sur_Retaining_Wall',
  'Sur_Barranco_Cliff',
  'Floodlight_Towers_V3',
  'Stand_Aisle_Rails_V3',
] as const

const OCCLUDER_NAMES = [
  'Occidente_Roof_Main',
  'Occidente_Roof_SouthWing',
  'Occidente_Roof_Trusses',
  'Occidente_Bowl',
  'Occidente_Palcos_Glass',
  'Occidente_PressBooth',
  'Occidente_Exterior_Wall',
  'Oriente_Bowl',
  'Oriente_BackWall_Sponsors',
  'PopularNorte_Bowl',
  'PopularNorte_BackWall',
  'CabeceraSur_Talud',
  'NE_Scoreboard_Structure',
] as const

export const FLOODLIGHT_HEADS: Array<[number, number, number]> = [
  [-83.971, 37.6, 23.926],
  [18.617, 37.6, 83.196],
  [-16.363, 37.6, -91.12],
  [86.89, 37.6, -34.914],
]

export interface StadiumModel {
  root: THREE.Group
  occluders: THREE.Object3D[]
  interiorBlockers: THREE.Object3D[]
  scoreboard: THREE.MeshStandardMaterial | null
  floodLamps: THREE.MeshStandardMaterial[]
}

function materialsOf(mesh: THREE.Mesh): THREE.Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function prepareMaterial(material: THREE.Material): void {
  material.side = THREE.DoubleSide
  if (material instanceof THREE.MeshStandardMaterial) {
    const transparent = material.transparent || material.opacity < 0.999
    if (transparent) {
      material.transparent = true
      material.depthWrite = false
    }
    material.needsUpdate = true
  }
}

function upgradeScoreboard(root: THREE.Object3D): THREE.MeshStandardMaterial | null {
  const texture = scoreboardTexture()
  const led = new THREE.MeshStandardMaterial({
    name: 'LED_Scoreboard_Screen',
    map: texture,
    emissive: new THREE.Color('#9fe7ff'),
    emissiveMap: texture,
    emissiveIntensity: 0.95,
    roughness: 0.22,
    metalness: 0.05,
    side: THREE.DoubleSide,
  })

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const mats = materialsOf(obj)
    mats.forEach((material, index) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return
      if (material.name !== 'LED_Scoreboard_Screen') return
      if (Array.isArray(obj.material)) obj.material[index] = led
      else obj.material = led
    })
  })

  const anchor = root.getObjectByName('NE_Scoreboard_Text_Screen')
  if (anchor) anchor.visible = false
  const structure = root.getObjectByName('NE_Scoreboard_Structure')
  if (structure) {
    const box = new THREE.Box3().setFromObject(structure)
    const center = box.getCenter(new THREE.Vector3())
    const overlay = new THREE.Mesh(new THREE.PlaneGeometry(14.2, 7.3), led)
    overlay.name = 'LED_Scoreboard_Overlay'
    overlay.position.copy(center)
    overlay.lookAt(0, center.y, 0)
    overlay.translateZ(0.42)
    overlay.castShadow = false
    overlay.receiveShadow = false
    root.add(overlay)
  }
  return led
}

function collectFloodLamps(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const lamps: THREE.MeshStandardMaterial[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    materialsOf(obj).forEach((material) => {
      if (!(material instanceof THREE.MeshStandardMaterial)) return
      if (material.name !== 'Floodlight_LED_Lamp') return
      material.emissive = new THREE.Color('#fff4cc')
      material.emissiveIntensity = 0
      material.roughness = 0.22
      material.metalness = 0.08
      material.needsUpdate = true
      lamps.push(material)
    })
  })
  return lamps
}

export function prepareStadiumModel(root: THREE.Group): StadiumModel {
  root.name = 'gallardo_v3'
  // Identity root only. Quantized child nodes keep their dequantization scale.
  root.position.set(0, 0, 0)
  root.rotation.set(0, 0, 0)
  root.scale.set(1, 1, 1)

  for (const name of HIDDEN_PREVIEW) {
    const node = root.getObjectByName(name)
    if (node) node.visible = false
  }

  const occluders: THREE.Object3D[] = []
  const interiorBlockers: THREE.Object3D[] = []
  const casterSet = new Set<string>(SHADOW_CASTERS)
  const occluderSet = new Set<string>(OCCLUDER_NAMES)
  const blockerSet = new Set<string>(INTERIOR_BLOCKERS)

  upgradeStadiumMaterials(root)

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    materialsOf(obj).forEach((material) => {
      prepareMaterial(material)
    })
    const receive = obj.name !== 'Lima_Hills_Silhouette'
    obj.castShadow =
      casterSet.has(obj.name) ||
      obj.name.startsWith('Occidente_') ||
      obj.name.startsWith('Oriente_') ||
      obj.name.startsWith('PopularNorte_')
    obj.receiveShadow = receive
    if (obj.name === 'Lima_Hills_Silhouette') {
      obj.visible = false
      obj.castShadow = false
      obj.receiveShadow = false
    }
    if (obj.name === 'Sur_Barranco_Cliff') {
      obj.castShadow = true
      obj.receiveShadow = true
      materialsOf(obj).forEach((material) => {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.vertexColors = true
          material.needsUpdate = true
        }
      })
    }
    if (obj.name.startsWith('Occidente_Facade_Text_') || obj.name === 'Occidente_Facade_SignBoards_V3') {
      obj.castShadow = true
      obj.receiveShadow = true
    }
    if (obj.name === 'Floodlight_Towers_V3') {
      obj.castShadow = true
      obj.receiveShadow = true
    }
    if (obj.name === 'Ground_Surround') {
      // Keep quantized node.scale untouched; only drop the plane below the pitch.
      obj.position.y -= 0.08
      materialsOf(obj).forEach((material) => {
        material.polygonOffset = true
        material.polygonOffsetFactor = 2
        material.polygonOffsetUnits = 2
        material.needsUpdate = true
      })
    }
    if (obj.name === 'Pitch_Grass_Preview' || obj.name === 'Goals_Preview') {
      obj.visible = false
    }
    if (occluderSet.has(obj.name)) occluders.push(obj)
    if (blockerSet.has(obj.name)) interiorBlockers.push(obj)
  })

  const scoreboard = upgradeScoreboard(root)
  const floodLamps = collectFloodLamps(root)
  return { root, occluders, interiorBlockers, scoreboard, floodLamps }
}

export function loadStadiumModel(onProgress?: (ratio: number) => void): Promise<StadiumModel> {
  const loader = new GLTFLoader()
  return new Promise((resolve, reject) => {
    loader.load(
      GALLARDO_MODEL_URL,
      (gltf) => {
        onProgress?.(1)
        resolve(prepareStadiumModel(gltf.scene))
      },
      (event) => {
        const total = event.total > 0 ? event.total : GALLARDO_MODEL_BYTES
        onProgress?.(Math.min(0.96, event.loaded / total))
      },
      (error) => reject(error),
    )
  })
}
