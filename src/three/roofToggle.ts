import * as THREE from 'three'

const ROOF_NAMES = new Set([
  'Occidente_Roof_Main',
  'Occidente_Roof_SouthWing',
  'Occidente_Roof_Trusses',
  'Occidente_Roof_Fascia_V3',
  'Occidente_Roof_White_Ribs',
])

export function isOccidenteRoofObject(obj: THREE.Object3D): boolean {
  if (ROOF_NAMES.has(obj.name)) return true
  return obj.name.startsWith('Occidente_Fascia_')
}

export function collectOccidenteRoof(root: THREE.Object3D): THREE.Object3D[] {
  const found: THREE.Object3D[] = []
  root.traverse((obj) => {
    if (isOccidenteRoofObject(obj)) found.push(obj)
  })
  return found
}

export function applyOccidenteRoofVisible(root: THREE.Object3D, visible: boolean): void {
  collectOccidenteRoof(root).forEach((obj) => {
    obj.visible = visible
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      if (child.userData.roofCastShadow == null) child.userData.roofCastShadow = child.castShadow
      child.castShadow = visible ? Boolean(child.userData.roofCastShadow) : false
    })
  })
}
