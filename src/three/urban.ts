import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { pitchToWorld } from './frame'
import {
  applyPbrMaps,
  buildingFacadeMaps,
  contactShadowTexture,
  dryEarthMaps,
  foliageMaps,
  gravelMaps,
  urbanGroundMaps,
} from './pbrMaterials'

function pointInRing(x: number, z: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const zi = ring[i][1]
    const xj = ring[j][0]
    const zj = ring[j][1]
    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi
    if (intersects) inside = !inside
  }
  return inside
}

function groundWithHoles(): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  shape.absarc(0, 0, 520, 0, Math.PI * 2, false)
  const hole = (x0: number, z0: number, x1: number, z1: number) => {
    const path = new THREE.Path()
    path.moveTo(x0, -z0)
    path.lineTo(x1, -z0)
    path.lineTo(x1, -z1)
    path.lineTo(x0, -z1)
    path.closePath()
    shape.holes.push(path)
  }
  hole(-175, 18, 48, 205)
  hole(150, 42, 230, 175)
  return new THREE.ShapeGeometry(shape, 48)
}

function blocked(x: number, z: number): boolean {
  if (pointInRing(x, z, geometry.rioWater) || pointInRing(x, z, geometry.leisure)) return true
  if (Math.hypot(x, z) < 118) return true
  if (x < -20 && x > -120 && z < 30 && z > -110) return true
  if (z > 20 && z < 190 && x > -170 && x < 55) return true
  return false
}

function addContact(root: THREE.Object3D, x: number, y: number, z: number, sx: number, sz: number): void {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(sx, sz),
    new THREE.MeshBasicMaterial({
      map: contactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  )
  mesh.rotation.x = -Math.PI / 2
  mesh.position.set(x, y, z)
  mesh.renderOrder = 1
  root.add(mesh)
}

export function buildUrbanContext(root: THREE.Group): void {
  const urban = applyPbrMaps(urbanGroundMaps(), { roughness: 0.94, bumpScale: 0.05 })
  urban.map!.repeat.set(10, 10)
  urban.roughnessMap!.repeat.set(10, 10)
  urban.bumpMap!.repeat.set(10, 10)

  const ground = new THREE.Mesh(groundWithHoles(), urban)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.62
  ground.receiveShadow = true
  ground.name = 'Urban_Ground'
  root.add(ground)

  const valley = new THREE.Mesh(
    new THREE.PlaneGeometry(280, 240),
    applyPbrMaps(gravelMaps(), { roughness: 0.95, bumpScale: 0.1 }),
  )
  valley.rotation.x = -Math.PI / 2
  valley.position.set(-58, -19.35, 112)
  valley.receiveShadow = true
  root.add(valley)

  const cliffTop = new THREE.Mesh(
    new THREE.RingGeometry(118, 168, 40, 1, 0.4, 1.6),
    applyPbrMaps(dryEarthMaps(), { roughness: 0.96, bumpScale: 0.08 }),
  )
  cliffTop.rotation.x = -Math.PI / 2
  cliffTop.position.set(-20, -0.42, 70)
  cliffTop.receiveShadow = true
  root.add(cliffTop)

  const palettes: Array<[number, number, number]> = [
    [196, 122, 86],
    [214, 196, 164],
    [168, 174, 180],
    [186, 154, 128],
    [154, 168, 176],
    [206, 186, 150],
  ]
  const dummy = new THREE.Object3D()
  palettes.forEach((tint, paletteIndex) => {
    const spots: Array<{ x: number; z: number; h: number; w: number; d: number; rot: number }> = []
    for (let i = 0; i < 70; i++) {
      const ang = (i / 70) * Math.PI * 2 + paletteIndex * 0.21
      const r = 148 + ((i * 7 + paletteIndex * 3) % 9) * 14
      const x = Math.cos(ang) * r
      const z = Math.sin(ang) * r
      if (blocked(x, z)) continue
      spots.push({
        x,
        z,
        h: 8 + ((i + paletteIndex) % 5) * 3.1,
        w: 10 + (i % 4) * 2.1,
        d: 8.5 + (i % 3) * 1.8,
        rot: ang * 0.4,
      })
    }
    if (!spots.length) return
    const mat = applyPbrMaps(buildingFacadeMaps(tint), { roughness: 0.76, bumpScale: 0.04 })
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, spots.length)
    mesh.castShadow = true
    mesh.receiveShadow = true
    spots.forEach((spot, i) => {
      dummy.position.set(spot.x, spot.h / 2 - 0.25, spot.z)
      dummy.rotation.set(0, spot.rot, 0)
      dummy.scale.set(spot.w, spot.h, spot.d)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    root.add(mesh)
  })

  const foliage = applyPbrMaps(foliageMaps(), { roughness: 0.84, bumpScale: 0.08, color: 0xffffff })
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 })
  const treeSpots: Array<{ x: number; z: number; s: number; palm: boolean }> = []

  for (let i = 0; i < 28; i++) {
    const t = i / 27
    const x = -118 + (i % 2) * 8
    const z = -96 + t * 120
    treeSpots.push({ x, z, s: 0.9 + (i % 4) * 0.12, palm: i % 5 === 0 })
  }
  for (let i = 0; i < 22; i++) {
    const t = i / 21
    treeSpots.push({
      x: -140 + t * 170,
      z: 48 + Math.sin(t * 7) * 6,
      s: 0.85 + (i % 3) * 0.14,
      palm: i % 4 === 0,
    })
  }
  for (let i = 0; i < 36; i++) {
    const t = i / 35
    const x = -80 + t * 200
    const z = 92 + Math.sin(t * 9) * 10
    if (!pointInRing(x, z, geometry.rioWater)) {
      treeSpots.push({ x, z, s: 0.9 + (i % 4) * 0.1, palm: i % 3 === 0 })
    }
  }

  const ficus = treeSpots.filter((t) => !t.palm)
  const palms = treeSpots.filter((t) => t.palm)
  if (ficus.length) {
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 2.3, 6), trunkMat, ficus.length)
    const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(1.45, 8, 6), foliage, ficus.length)
    const crownsB = new THREE.InstancedMesh(new THREE.SphereGeometry(1.05, 7, 5), foliage, ficus.length)
    trunks.castShadow = true
    crowns.castShadow = true
    ficus.forEach((tree, i) => {
      dummy.position.set(tree.x, 1.05 * tree.s - 0.15, tree.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(tree.s)
      dummy.updateMatrix()
      trunks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(tree.x, 2.55 * tree.s, tree.z)
      dummy.updateMatrix()
      crowns.setMatrixAt(i, dummy.matrix)
      dummy.position.set(tree.x + 0.4 * tree.s, 2.25 * tree.s, tree.z - 0.2 * tree.s)
      dummy.scale.setScalar(tree.s * 0.92)
      dummy.updateMatrix()
      crownsB.setMatrixAt(i, dummy.matrix)
    })
    trunks.instanceMatrix.needsUpdate = true
    crowns.instanceMatrix.needsUpdate = true
    crownsB.instanceMatrix.needsUpdate = true
    root.add(trunks, crowns, crownsB)
  }
  if (palms.length) {
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.2, 4.4, 6), trunkMat, palms.length)
    const frondMat = applyPbrMaps(foliageMaps(), { roughness: 0.8, color: 0xd8f0c8, side: THREE.DoubleSide })
    const fronds = new THREE.InstancedMesh(new THREE.ConeGeometry(1.7, 0.55, 7), frondMat, palms.length)
    trunks.castShadow = true
    palms.forEach((tree, i) => {
      dummy.position.set(tree.x, 2.1 * tree.s, tree.z)
      dummy.rotation.set(0.08, i, 0.04)
      dummy.scale.setScalar(tree.s)
      dummy.updateMatrix()
      trunks.setMatrixAt(i, dummy.matrix)
      dummy.position.set(tree.x, 4.3 * tree.s, tree.z)
      dummy.rotation.set(0, i * 0.7, 0)
      dummy.updateMatrix()
      fronds.setMatrixAt(i, dummy.matrix)
    })
    trunks.instanceMatrix.needsUpdate = true
    fronds.instanceMatrix.needsUpdate = true
    root.add(trunks, fronds)
  }

  const carColors = [0x1f2933, 0xe8eef2, 0x9b1c1c, 0x1d4e89, 0xb8c0c6, 0x0f766e, 0xf4f1ea]
  const carSpots: Array<{ x: number; z: number; rot: number; color: number }> = []
  const parkingYaw = Math.atan2(-0.5, -0.86)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 9; col++) {
      const x = -98 + row * 14.5
      const z = -86 + col * 10.4
      if (x > -40 && z > -20) continue
      carSpots.push({
        x,
        z,
        rot: parkingYaw + (row % 2 === 0 ? 0 : Math.PI),
        color: carColors[(row * 9 + col) % carColors.length],
      })
    }
  }
  const body = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.7, 0.55, 4.1),
    new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.32, envMapIntensity: 1.2 }),
    carSpots.length,
  )
  const cabin = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.48, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x1b2833, metalness: 0.2, roughness: 0.18, envMapIntensity: 1.4 }),
    carSpots.length,
  )
  const glass = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.42, 0.36, 0.08),
    new THREE.MeshPhysicalMaterial({ color: 0x89b4c8, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.55, envMapIntensity: 1.6 }),
    carSpots.length,
  )
  const wheels = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.7, metalness: 0.2 }),
    carSpots.length * 4,
  )
  const color = new THREE.Color()
  body.castShadow = true
  carSpots.forEach((car, i) => {
    dummy.position.set(car.x, 0.42, car.z)
    dummy.rotation.set(0, car.rot, 0)
    dummy.scale.set(1, 1, 1)
    dummy.updateMatrix()
    body.setMatrixAt(i, dummy.matrix)
    color.set(car.color)
    body.setColorAt(i, color)
    dummy.position.set(car.x, 0.86, car.z)
    dummy.updateMatrix()
    cabin.setMatrixAt(i, dummy.matrix)
    dummy.position.set(car.x + Math.sin(car.rot) * 1.05, 0.9, car.z + Math.cos(car.rot) * 1.05)
    dummy.updateMatrix()
    glass.setMatrixAt(i, dummy.matrix)
    addContact(root, car.x, 0.03, car.z, 3.4, 5.2)
    const offsets = [
      [0.78, 1.25],
      [-0.78, 1.25],
      [0.78, -1.25],
      [-0.78, -1.25],
    ]
    offsets.forEach((off, w) => {
      const lx = off[0] * Math.cos(car.rot) + off[1] * Math.sin(car.rot)
      const lz = -off[0] * Math.sin(car.rot) + off[1] * Math.cos(car.rot)
      dummy.position.set(car.x + lx, 0.28, car.z + lz)
      dummy.rotation.set(0, car.rot, Math.PI / 2)
      dummy.updateMatrix()
      wheels.setMatrixAt(i * 4 + w, dummy.matrix)
    })
  })
  body.instanceMatrix.needsUpdate = true
  if (body.instanceColor) body.instanceColor.needsUpdate = true
  cabin.instanceMatrix.needsUpdate = true
  glass.instanceMatrix.needsUpdate = true
  wheels.instanceMatrix.needsUpdate = true
  root.add(body, cabin, glass, wheels)

  const roofCenter = pitchToWorld(0, -50, 0)
  addContact(root, roofCenter.x, 0.04, roofCenter.z, 48, 22)
  const dugA = pitchToWorld(-12.2, -39, 0)
  const dugB = pitchToWorld(12.2, -39, 0)
  addContact(root, dugA.x, 0.04, dugA.z, 10, 4)
  addContact(root, dugB.x, 0.04, dugB.z, 10, 4)
  addContact(root, -40, -16.6, 70, 90, 10)

}
