import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import osm from '../data/rimac_osm_buildings.json'
import geometry from '../data/geometry.json'
import { applyPbrMaps, buildingFacadeMaps, concreteDetailMaps } from './pbrMaterials'
import { inCanyonCutout } from './satellite'

interface OsmBuilding {
  id: string
  footprint: number[][]
  height: number
}

interface OsmFile {
  buildings: OsmBuilding[]
}

const PALETTES: Array<[number, number, number]> = [
  [168, 132, 108],
  [150, 142, 132],
  [142, 108, 92],
  [160, 148, 126],
  [128, 124, 118],
]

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

function ringArea(ring: number[][]): number {
  let area = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]
  }
  return area / 2
}

function cleanRing(footprint: number[][]): number[][] {
  const ring: number[][] = []
  for (const pt of footprint) {
    if (ring.length && Math.hypot(pt[0] - ring[ring.length - 1][0], pt[1] - ring[ring.length - 1][1]) < 0.05) continue
    ring.push(pt)
  }
  if (ring.length > 2 && Math.hypot(ring[0][0] - ring[ring.length - 1][0], ring[0][1] - ring[ring.length - 1][1]) < 0.05) {
    ring.pop()
  }
  return ring
}

function centroid(ring: number[][]): { x: number; z: number } {
  let x = 0
  let z = 0
  ring.forEach((p) => {
    x += p[0]
    z += p[1]
  })
  return { x: x / ring.length, z: z / ring.length }
}

function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

function applyWorldUVs(geo: THREE.BufferGeometry, metersPerTileU: number, metersPerTileV: number): void {
  const pos = geo.getAttribute('position')
  const nrm = geo.getAttribute('normal')
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const nx = Math.abs(nrm.getX(i))
    const ny = Math.abs(nrm.getY(i))
    const nz = Math.abs(nrm.getZ(i))
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x / metersPerTileU
      uv[i * 2 + 1] = z / metersPerTileV
    } else if (nx >= nz) {
      uv[i * 2] = z / metersPerTileU
      uv[i * 2 + 1] = y / metersPerTileV
    } else {
      uv[i * 2] = x / metersPerTileU
      uv[i * 2 + 1] = y / metersPerTileV
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

function extractGroup(geo: THREE.BufferGeometry, groupIndex: number): THREE.BufferGeometry | null {
  const group = geo.groups[groupIndex]
  if (!group) return null
  const index = geo.getIndex()
  const pos = geo.getAttribute('position')
  const nrm = geo.getAttribute('normal')
  const positions: number[] = []
  const normals: number[] = []
  const start = group.start
  const end = group.start + group.count
  for (let i = start; i < end; i++) {
    const vi = index ? index.getX(i) : i
    positions.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi))
    if (nrm) normals.push(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi))
  }
  if (!positions.length) return null
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  if (normals.length) out.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  else out.computeVertexNormals()
  return out
}

function extrudeFootprint(ring: number[][], height: number): { walls: THREE.BufferGeometry; roof: THREE.BufferGeometry } | null {
  if (ring.length < 3) return null
  // Shape uses (x, -z). After rotateX(-90°), world Z equals the original footprint z (no mirroring).
  const shapeRing = ringArea(ring) < 0 ? [...ring].reverse() : ring
  const shape = new THREE.Shape()
  shape.moveTo(shapeRing[0][0], -shapeRing[0][1])
  for (let i = 1; i < shapeRing.length; i++) shape.lineTo(shapeRing[i][0], -shapeRing[i][1])
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(3.2, height),
    bevelEnabled: false,
    steps: 1,
  })
  geo.rotateX(-Math.PI / 2)
  geo.computeVertexNormals()

  const walls = extractGroup(geo, 1) ?? geo
  const roof = extractGroup(geo, 0)
  applyWorldUVs(walls, 7.5, 3.4)
  if (roof) applyWorldUVs(roof, 8, 8)
  geo.dispose()
  return { walls, roof: roof ?? walls }
}

export function buildOsmBuildings(root: THREE.Group): void {
  const data = osm as OsmFile
  const wallBuckets: THREE.BufferGeometry[][] = PALETTES.map(() => [])
  const roofs: THREE.BufferGeometry[] = []

  data.buildings.forEach((building) => {
    const ring = cleanRing(building.footprint)
    if (ring.length < 3) return
    const c = centroid(ring)
    if (inCanyonCutout(c.x, c.z) || pointInRing(c.x, c.z, geometry.rioWater)) return
    if (pointInRing(c.x, c.z, geometry.leisure) || pointInRing(c.x, c.z, geometry.standsOuter)) return
    const extruded = extrudeFootprint(ring, building.height)
    if (!extruded) return
    const bucket = hashId(building.id) % PALETTES.length
    wallBuckets[bucket].push(extruded.walls)
    roofs.push(extruded.roof)
  })

  wallBuckets.forEach((geos, index) => {
    if (!geos.length) return
    const merged = mergeGeometries(geos, false)
    geos.forEach((g) => g.dispose())
    if (!merged) return
    const maps = buildingFacadeMaps(PALETTES[index])
    maps.map.wrapS = THREE.RepeatWrapping
    maps.map.wrapT = THREE.RepeatWrapping
    const mesh = new THREE.Mesh(merged, applyPbrMaps(maps, { roughness: 0.78, bumpScale: 0.035 }))
    mesh.name = `OSM_Buildings_${index}`
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.position.y = -0.04
    root.add(mesh)
  })

  if (roofs.length) {
    const merged = mergeGeometries(roofs, false)
    roofs.forEach((g) => g.dispose())
    if (merged) {
      const roof = new THREE.Mesh(
        merged,
        applyPbrMaps(concreteDetailMaps('weathered'), {
          roughness: 0.92,
          metalness: 0.02,
          bumpScale: 0.05,
          color: 0x8f8476,
        }),
      )
      roof.name = 'OSM_Building_Roofs'
      roof.castShadow = true
      roof.receiveShadow = true
      roof.position.y = -0.04
      root.add(roof)
    }
  }
}
