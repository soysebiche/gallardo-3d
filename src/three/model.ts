import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { upgradeStadiumMaterials } from './pbrMaterials'
import { scoreboardTexture } from './textures'

export const GALLARDO_MODEL_URL = '/models/gallardo_v2.glb'
export const GALLARDO_MODEL_BYTES = 3_813_620

const HIDDEN_PREVIEW = ['Pitch_Grass_Preview', 'Goals_Preview', 'Apron_Grass'] as const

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
] as const

const SHADOW_CASTERS = [
  'Occidente_Roof_Main',
  'Occidente_Roof_SouthWing',
  'Occidente_Roof_Trusses',
  'Occidente_Bowl',
  'Occidente_Seats_Celeste',
  'Occidente_Seats_White',
  'Occidente_Exterior_Wall',
  'Occidente_Palcos_Glass',
  'Occidente_PressBooth',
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

export interface StadiumModel {
  root: THREE.Group
  occluders: THREE.Object3D[]
  interiorBlockers: THREE.Object3D[]
  scoreboard: THREE.MeshStandardMaterial | null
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

export function prepareStadiumModel(root: THREE.Group): StadiumModel {
  root.name = 'gallardo_v2'
  root.position.set(0, 0, 0)
  root.rotation.set(0, 0, 0)
  root.scale.set(1, 1, 1)

  for (const name of HIDDEN_PREVIEW) {
    const node = root.getObjectByName(name)
    if (node) node.visible = false
  }
  const cars = root.getObjectByName('Occidente_Parking_Cars')
  if (cars) cars.visible = false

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
      if (material.name === 'Rio_Water') obj.visible = false
    })
    if (obj.name === 'Occidente_Parking_Cars' || obj.parent?.name === 'Occidente_Parking_Cars') {
      obj.visible = false
    }
    const receive = obj.name !== 'Lima_Hills_Silhouette'
    obj.castShadow = casterSet.has(obj.name) || obj.name.startsWith('Occidente_') || obj.name.startsWith('Oriente_') || obj.name.startsWith('PopularNorte_')
    obj.receiveShadow = receive
    if (obj.name === 'Lima_Hills_Silhouette' || obj.name === 'Sur_Barranco_Cliff') {
      obj.castShadow = obj.name === 'Sur_Barranco_Cliff'
      obj.receiveShadow = false
    }
    if (occluderSet.has(obj.name)) occluders.push(obj)
    if (blockerSet.has(obj.name)) interiorBlockers.push(obj)
  })

  const scoreboard = upgradeScoreboard(root)
  return { root, occluders, interiorBlockers, scoreboard }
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