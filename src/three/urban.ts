import * as THREE from 'three'
import geometry from '../data/geometry.json'
import { pitchToWorld } from './frame'
import { buildOsmBuildings } from './osmBuildings'
import {
  applyPbrMaps,
  contactShadowTexture,
  foliageMaps,
  gravelMaps,
} from './pbrMaterials'
import { buildSatelliteTerrain, type SatelliteHandles } from './satellite'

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

function distToSegment(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz || 1
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

function nearPolyline(x: number, z: number, pts: number[][], radius: number): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    if (distToSegment(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < radius) return true
  }
  return false
}

function inRiverBed(x: number, z: number, margin = 8): boolean {
  if (pointInRing(x, z, geometry.rioWater)) return true
  return x > -175 - margin && x < 58 + margin && z > 22 - margin && z < 192 + margin
}

function inParkingLot(x: number, z: number, margin = 2): boolean {
  return x > -107.3 - margin && x < -31.2 + margin && z > -97.8 - margin && z < 17.8 + margin
}

function onBridgeOrRoad(x: number, z: number, margin = 10): boolean {
  if (x > 148 - margin && x < 230 + margin && z > 36 - margin && z < 172 + margin) return true
  if (x > -40 - margin && x < 185 + margin && z < -118 + margin && z > -235 - margin) return true
  const roads = [
    ...geometry.viaEvitamiento.map((way) => way.pts),
    ...geometry.lineaAmarilla.map((way) => way.pts),
    ...geometry.moralesDuarez.map((way) => way.pts),
    ...geometry.puenteEjercito.map((way) => way.pts),
  ]
  return roads.some((pts) => nearPolyline(x, z, pts, margin))
}

function treeBlocked(x: number, z: number): boolean {
  if (Math.hypot(x, z) < 98) return true
  if (pointInRing(x, z, geometry.standsOuter)) return true
  if (inParkingLot(x, z, 1.5)) return true
  if (inRiverBed(x, z, 10)) return true
  if (onBridgeOrRoad(x, z, 8)) return true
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

export function buildUrbanContext(root: THREE.Group): SatelliteHandles {
  const satellite = buildSatelliteTerrain()
  root.add(satellite.group)
  buildOsmBuildings(root)

  const valley = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 280),
    applyPbrMaps(gravelMaps(), { roughness: 0.96, bumpScale: 0.1, color: 0x5c5648 }),
  )
  valley.rotation.x = -Math.PI / 2
  valley.position.set(-40, -19.28, 108)
  valley.receiveShadow = true
  root.add(valley)

  const dummy = new THREE.Object3D()

  const foliage = applyPbrMaps(foliageMaps(), { roughness: 0.88, bumpScale: 0.1, color: 0x93a06e })
  const foliageB = applyPbrMaps(foliageMaps(), { roughness: 0.9, bumpScale: 0.1, color: 0x6d7850 })
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 0.92 })
  const treeSpots: Array<{ x: number; z: number; s: number; palm: boolean }> = []

  const tryTree = (x: number, z: number, s: number, palm: boolean) => {
    if (treeBlocked(x, z)) return
    treeSpots.push({ x, z, s, palm })
  }

  for (let i = 0; i < 16; i++) {
    const t = i / 15
    tryTree(-114.5, -94 + t * 104, 0.92 + (i % 4) * 0.1, i % 5 === 0)
  }
  for (let i = 0; i < 8; i++) {
    tryTree(-104 + i * 8.2, -102.5, 0.88 + (i % 3) * 0.08, false)
  }
  for (let i = 0; i < 18; i++) {
    const ang = -0.9 + (i / 17) * 1.7
    const r = 132 + (i % 3) * 7
    tryTree(Math.cos(ang) * r - 18, Math.sin(ang) * r - 8, 0.9 + (i % 4) * 0.11, i % 4 === 0)
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13
    tryTree(-150 + t * 90, 208 + Math.sin(t * 5) * 4, 0.86 + (i % 3) * 0.1, i % 3 === 0)
  }

  const ficus = treeSpots.filter((t) => !t.palm)
  const palms = treeSpots.filter((t) => t.palm)
  if (ficus.length) {
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 2.3, 6), trunkMat, ficus.length)
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.85, 1), foliage, ficus.length)
    const crownsB = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.28, 0), foliageB, ficus.length)
    const crownsC = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.98, 0), foliage, ficus.length)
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
      dummy.position.set(tree.x + 0.55 * tree.s, 2.15 * tree.s, tree.z - 0.28 * tree.s)
      dummy.rotation.set(0.2, i * 0.4, 0.1)
      dummy.scale.set(tree.s * 1.05, tree.s * 0.78, tree.s * 0.92)
      dummy.updateMatrix()
      crownsB.setMatrixAt(i, dummy.matrix)
      dummy.position.set(tree.x - 0.42 * tree.s, 2.35 * tree.s, tree.z + 0.34 * tree.s)
      dummy.rotation.set(-0.15, i * 0.7, 0.2)
      dummy.scale.setScalar(tree.s * 0.86)
      dummy.updateMatrix()
      crownsC.setMatrixAt(i, dummy.matrix)
    })
    trunks.instanceMatrix.needsUpdate = true
    crowns.instanceMatrix.needsUpdate = true
    crownsB.instanceMatrix.needsUpdate = true
    crownsC.instanceMatrix.needsUpdate = true
    root.add(trunks, crowns, crownsB, crownsC)
  }
  if (palms.length) {
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.2, 4.4, 6), trunkMat, palms.length)
    const frondMat = applyPbrMaps(foliageMaps(), { roughness: 0.86, color: 0x7d8a58, side: THREE.DoubleSide })
    const fronds = new THREE.InstancedMesh(new THREE.ConeGeometry(2.15, 0.7, 7), frondMat, palms.length)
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
  const lot = { x0: -103.2, x1: -36.4, z0: -93.4, z1: 13.2 }
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 8; col++) {
      const x = -96.5 + row * 18.5
      const z = -86.5 + col * 12.2
      if (x < lot.x0 || x > lot.x1 || z < lot.z0 || z > lot.z1) continue
      carSpots.push({
        x,
        z,
        rot: parkingYaw + (row % 2 === 0 ? 0 : Math.PI),
        color: carColors[(row * 8 + col) % carColors.length],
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

  return satellite
}
