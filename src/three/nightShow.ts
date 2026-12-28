import * as THREE from 'three'
import { pitchToWorld } from './frame'
import { contactShadowTexture } from './pbrMaterials'

export interface NightShowHandles {
  group: THREE.Group
  roofBounce: THREE.PointLight
  setSkyMix: (mix: number) => void
  setFloodMixes: (mixes: number[]) => void
  setRoofVisible: (visible: boolean) => void
  dispose: () => void
}

function addContact(
  parent: THREE.Object3D,
  x: number,
  y: number,
  z: number,
  sx: number,
  sz: number,
  opacity: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(sx, sz),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity,
      toneMapped: false,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, y, z)
  mesh.renderOrder = 1
  mesh.name = 'Contact_Shadow'
  parent.add(mesh)
  return mesh
}

export function createNightShow(floodPositions: THREE.Vector3[]): NightShowHandles {
  const group = new THREE.Group()
  group.name = 'Night_Show'

  const roofBounce = new THREE.PointLight(0xffc48a, 0, 52, 1.55)
  roofBounce.position.copy(pitchToWorld(0, -46.5, 9.4))
  roofBounce.castShadow = false
  group.add(roofBounce)

  const fasciaGlow = new THREE.PointLight(0xffd7a8, 0, 28, 1.8)
  fasciaGlow.position.copy(pitchToWorld(0, -38.4, 10.6))
  group.add(fasciaGlow)

  const uplights: THREE.PointLight[] = []
  const uplightPools: THREE.Mesh[] = []
  const poolMap = contactShadowTexture()
  for (const u of [-42, -28, -14, 0, 14, 28, 42]) {
    const light = new THREE.PointLight(0xffc27a, 0, 11, 1.7)
    light.position.copy(pitchToWorld(u, -74.4, 0.42))
    group.add(light)
    uplights.push(light)

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(2.4, 20),
      new THREE.MeshBasicMaterial({
        map: poolMap,
        color: 0xffc27a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    )
    pool.rotation.x = -Math.PI / 2
    pool.position.copy(pitchToWorld(u, -73.9, 0.05))
    pool.renderOrder = 2
    group.add(pool)
    uplightPools.push(pool)
  }

  for (const u of [-36, -18, 18, 36]) {
    const column = new THREE.PointLight(0xffd2a0, 0, 9, 1.85)
    column.position.copy(pitchToWorld(u, -71.6, 1.15))
    group.add(column)
    uplights.push(column)
  }

  const contacts: THREE.Mesh[] = []
  for (const goalU of [-53.845, 53.845]) {
    const pos = pitchToWorld(goalU, 0, 0.035)
    contacts.push(addContact(group, pos.x, pos.y, pos.z, 9.4, 3.2, 0.42))
  }
  floodPositions.forEach((pos) => {
    contacts.push(addContact(group, pos.x, 0.04, pos.z, 5.6, 5.6, 0.5))
  })

  let roofVisible = true
  let skyMix = 0
  let floodAvg = 0

  const apply = () => {
    const bounce = roofVisible ? floodAvg : floodAvg * 0.18
    roofBounce.intensity = bounce * 7.4
    fasciaGlow.intensity = bounce * 4.2
    const up = skyMix
    uplights.forEach((light) => {
      light.intensity = up * 5.6
    })
    uplightPools.forEach((pool) => {
      const mat = pool.material as THREE.MeshBasicMaterial
      mat.opacity = up * 0.22
    })
    contacts.forEach((mesh) => {
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = 0.28 + skyMix * 0.22
    })
  }

  return {
    group,
    roofBounce,
    setSkyMix: (mix: number) => {
      skyMix = THREE.MathUtils.clamp(mix, 0, 1)
      apply()
    },
    setFloodMixes: (mixes: number[]) => {
      floodAvg = mixes.length ? mixes.reduce((sum, value) => sum + value, 0) / mixes.length : 0
      apply()
    },
    setRoofVisible: (visible: boolean) => {
      roofVisible = visible
      apply()
    },
    dispose: () => {
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) && !(obj instanceof THREE.Light)) return
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          const mat = obj.material
          const disposeMat = (item: THREE.Material) => {
            if (item instanceof THREE.MeshBasicMaterial) item.map = null
            item.dispose()
          }
          if (Array.isArray(mat)) mat.forEach(disposeMat)
          else disposeMat(mat)
        }
      })
    },
  }
}

export function staggeredTowerMix(seq: number, index: number, goingNight: boolean): number {
  const t = THREE.MathUtils.clamp(seq, 0, 1)
  if (goingNight) {
    const start = 0.26 + index * 0.18
    return THREE.MathUtils.smoothstep(t, start, start + 0.34)
  }
  const start = 0.08 + (3 - index) * 0.12
  return 1 - THREE.MathUtils.smoothstep(1 - t, start, start + 0.28)
}
