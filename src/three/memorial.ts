import * as THREE from 'three'
import { pitchToWorld, yawFromPitch } from './frame'
import { canvasTexture, concreteMaps, applyPbr } from './textures'

/** Occidente sidewalk plaza, south of the Street View gates and clear of the avenue. */
export const MEMORIAL_U = -47.2
export const MEMORIAL_V = -77.35
export const MEMORIAL_GROUND_Y = -0.016
export const MEMORIAL_WALK_RADIUS = 4.7

const CELESTE = 0x00a8e8
const GOLD = 0xd4b15a
const STONE = 0xb7c0c6

export interface MemorialHandles {
  root: THREE.Group
  hit: THREE.Mesh
  setTributeLights: (active: boolean) => void
  setNightMix: (mix: number) => void
  update: (dt: number, time: number) => void
  heroPose: (mobile: boolean) => { position: THREE.Vector3; target: THREE.Vector3 }
  contains: (object: THREE.Object3D) => boolean
  dispose: () => void
}

function brushedGold(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 0.86,
    roughness: 0.28,
    envMapIntensity: 1.15,
  })
}

function stoneMaterial(): THREE.MeshStandardMaterial {
  return applyPbr(concreteMaps([168, 176, 182], false), {
    roughness: 0.78,
    metalness: 0.04,
    bumpScale: 0.04,
    color: STONE,
  })
}

function plaqueTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    const gradient = ctx.createLinearGradient(0, 0, w, h)
    gradient.addColorStop(0, '#c9a24a')
    gradient.addColorStop(0.45, '#f0d78a')
    gradient.addColorStop(1, '#b8893a')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = '#7a5a22'
    ctx.lineWidth = 18
    ctx.strokeRect(16, 16, w - 32, h - 32)
    ctx.fillStyle = '#1a1408'
    ctx.textAlign = 'center'
    ctx.font = '800 70px "Segoe UI", Arial, sans-serif'
    ctx.fillText('ALBERTO GALLARDO', w / 2, 108)
    ctx.font = '700 52px "Segoe UI", Arial, sans-serif'
    ctx.fillText('"EL JET"  ·  1940–2001', w / 2, 188)
    ctx.fillStyle = '#0b4f6c'
    ctx.fillRect(w * 0.18, 228, w * 0.64, 8)
  }, 1024, 320)
}

function emblemTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    ctx.fillStyle = '#00A8E8'
    ctx.beginPath()
    ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#f0d78a'
    ctx.lineWidth = 22
    ctx.stroke()
    ctx.fillStyle = '#f7fcff'
    ctx.font = '800 210px "Segoe UI", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('11', w / 2, h / 2 + 8)
  }, 512, 512)
}

function bannerTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#00A8E8'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f7fcff'
    ctx.fillRect(0, h * 0.42, w, h * 0.16)
    ctx.fillStyle = '#043044'
    ctx.font = '700 64px "Segoe UI", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('SC', w / 2, h * 0.28)
    ctx.fillStyle = '#f0d78a'
    ctx.font = '700 52px "Segoe UI", Arial, sans-serif'
    ctx.fillText('#11', w / 2, h * 0.78)
  }, 256, 512)
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = cast
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function makeSpot(
  color: number,
  intensity: number,
  distance: number,
  angle: number,
): THREE.SpotLight {
  const light = new THREE.SpotLight(color, intensity, distance, angle, 0.42, 1.1)
  light.castShadow = false
  return light
}

export function memorialWorldPosition(y = MEMORIAL_GROUND_Y): THREE.Vector3 {
  return pitchToWorld(MEMORIAL_U, MEMORIAL_V, y)
}

export function buildMemorial(): MemorialHandles {
  const root = new THREE.Group()
  root.name = 'Gallardo_Memorial'
  root.position.copy(memorialWorldPosition())
  // Local +Z faces the parking / plaza approach (WNW).
  root.rotation.y = yawFromPitch() + Math.PI / 2

  const stone = stoneMaterial()
  const gold = brushedGold()
  const celeste = new THREE.MeshStandardMaterial({
    color: CELESTE,
    roughness: 0.38,
    metalness: 0.12,
    emissive: 0x00344a,
    emissiveIntensity: 0.18,
  })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1b242c, roughness: 0.55, metalness: 0.2 })

  addMesh(root, new THREE.BoxGeometry(7.1, 0.18, 5.1), stone, 0, 0.09, 0)
  addMesh(root, new THREE.BoxGeometry(5.9, 0.2, 4.1), stone, 0, 0.28, 0)
  addMesh(root, new THREE.BoxGeometry(4.7, 0.22, 3.2), stone, 0, 0.49, 0)
  addMesh(root, new THREE.BoxGeometry(2.7, 1.72, 1.28), stone, 0, 1.46, -0.08)
  addMesh(root, new THREE.BoxGeometry(2.92, 0.12, 1.42), gold, 0, 2.36, -0.08, false)

  const plaque = addMesh(
    root,
    new THREE.PlaneGeometry(2.48, 0.78),
    new THREE.MeshStandardMaterial({
      map: plaqueTexture(),
      metalness: 0.55,
      roughness: 0.28,
      emissive: 0x5a4314,
      emissiveIntensity: 0.28,
    }),
    0,
    1.52,
    0.58,
    false,
  )
  plaque.name = 'Gallardo_Memorial_Plaque'

  const emblem = addMesh(
    root,
    new THREE.CylinderGeometry(0.78, 0.78, 0.12, 48),
    celeste,
    0,
    3.08,
    0.02,
  )
  emblem.rotation.x = Math.PI / 2
  addMesh(root, new THREE.TorusGeometry(0.78, 0.045, 10, 48), gold, 0, 3.08, 0.08, false)
  const emblemFace = addMesh(
    root,
    new THREE.CircleGeometry(0.72, 48),
    new THREE.MeshStandardMaterial({
      map: emblemTexture(),
      transparent: true,
      roughness: 0.3,
      metalness: 0.12,
      emissive: 0x004466,
      emissiveIntensity: 0.32,
    }),
    0,
    3.08,
    0.1,
    false,
  )
  emblemFace.name = 'Gallardo_Memorial_Emblem'

  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTexture(),
    side: THREE.DoubleSide,
    roughness: 0.48,
    metalness: 0.04,
    emissive: 0x00384f,
    emissiveIntensity: 0.16,
  })
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xe8eef2, metalness: 0.45, roughness: 0.32 })
  for (const side of [-1, 1]) {
    addMesh(root, new THREE.CylinderGeometry(0.06, 0.075, 5.1, 10), poleMat, side * 3.45, 2.55, 0.15)
    addMesh(root, new THREE.SphereGeometry(0.1, 10, 8), gold, side * 3.45, 5.12, 0.15, false)
    const cloth = addMesh(
      root,
      new THREE.PlaneGeometry(1.18, 2.45, 6, 8),
      bannerMat,
      side * 3.45 + side * 0.58,
      3.55,
      0.15,
      false,
    )
    cloth.name = 'Gallardo_Memorial_Banner'
  }

  const uplightMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d2,
    emissive: 0xffe6a8,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  })
  for (const x of [-0.72, 0.72]) {
    addMesh(root, new THREE.CylinderGeometry(0.08, 0.1, 0.08, 10), dark, x, 0.58, 0.72, false)
    addMesh(root, new THREE.SphereGeometry(0.055, 10, 8), uplightMat, x, 0.64, 0.72, false)
  }

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 5.6, 4.0),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  hit.position.set(0, 2.6, 0.1)
  hit.name = 'Gallardo_Memorial_Hit'
  root.add(hit)

  const subtleL = makeSpot(0xffe7b0, 1.4, 8, Math.PI / 7)
  const subtleR = makeSpot(0xb8ecff, 1.15, 8, Math.PI / 7)
  subtleL.position.set(-0.72, 0.7, 0.85)
  subtleR.position.set(0.72, 0.7, 0.85)
  subtleL.target.position.set(0, 2.4, 0)
  subtleR.target.position.set(0, 2.6, 0)
  root.add(subtleL, subtleL.target, subtleR, subtleR.target)

  const goldKey = makeSpot(0xffd27a, 0, 36, Math.PI / 5.6)
  const celesteFill = makeSpot(0x4fd2ff, 0, 34, Math.PI / 5.2)
  goldKey.position.set(-5.2, 7.2, 6.4)
  celesteFill.position.set(5.4, 6.4, 5.8)
  goldKey.target.position.set(0, 2.3, 0)
  celesteFill.target.position.set(0, 2.8, 0)
  root.add(goldKey, goldKey.target, celesteFill, celesteFill.target)

  const glowGold = new THREE.PointLight(0xffd27a, 0, 16, 1.6)
  const glowCeleste = new THREE.PointLight(0x4fd2ff, 0, 18, 1.6)
  glowGold.position.set(-1.4, 2.6, 1.8)
  glowCeleste.position.set(1.5, 3.1, 1.6)
  root.add(glowGold, glowCeleste)

  const facadeL = makeSpot(0x7ad8ff, 0, 52, Math.PI / 4.6)
  const facadeR = makeSpot(0xffe0a0, 0, 52, Math.PI / 4.6)
  facadeL.position.set(-8.2, 0.5, -7.4)
  facadeR.position.set(8.2, 0.5, -7.4)
  facadeL.target.position.set(-5.0, 9.2, -18)
  facadeR.target.position.set(5.0, 9.2, -18)
  root.add(facadeL, facadeL.target, facadeR, facadeR.target)

  const particleMap = canvasTexture((ctx, w, h) => {
    const gradient = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2)
    gradient.addColorStop(0, 'rgba(255,255,255,1)')
    gradient.addColorStop(0.35, 'rgba(255,236,180,0.85)')
    gradient.addColorStop(1, 'rgba(255,236,180,0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
  }, 64, 64)
  const particleCount = 90
  const positions = new Float32Array(particleCount * 3)
  const seeds = new Float32Array(particleCount)
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 6.4
    positions[i * 3 + 1] = 0.6 + Math.random() * 4.2
    positions[i * 3 + 2] = (Math.random() - 0.5) * 4.4
    seeds[i] = Math.random() * Math.PI * 2
  }
  const particleGeo = new THREE.BufferGeometry()
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const particles = new THREE.Points(
    particleGeo,
    new THREE.PointsMaterial({
      map: particleMap,
      color: 0xfff1c4,
      size: 0.22,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  )
  particles.name = 'Gallardo_Memorial_Particles'
  particles.visible = false
  root.add(particles)

  let lightsOn = false
  let nightMix = 0
  const plaqueMat = plaque.material as THREE.MeshStandardMaterial
  const emblemMat = emblemFace.material as THREE.MeshStandardMaterial

  const applyGlow = () => {
    const tribute = lightsOn ? 1 : 0
    const night = nightMix
    subtleL.intensity = 1.15 + night * 0.7 + tribute * 0.8
    subtleR.intensity = 0.95 + night * 0.65 + tribute * 0.7
    goldKey.intensity = tribute * (18 + night * 28)
    celesteFill.intensity = tribute * (16 + night * 26)
    facadeL.intensity = tribute * (14 + night * 22)
    facadeR.intensity = tribute * (12 + night * 20)
    glowGold.intensity = tribute * (2.4 + night * 3.2)
    glowCeleste.intensity = tribute * (2.1 + night * 3.0)
    plaqueMat.emissiveIntensity = 0.28 + night * 0.22 + tribute * 0.55
    emblemMat.emissiveIntensity = 0.32 + night * 0.34 + tribute * 0.7
    celeste.emissiveIntensity = 0.22 + night * 0.24 + tribute * 0.5
    bannerMat.emissiveIntensity = 0.2 + night * 0.26 + tribute * 0.48
    uplightMat.emissiveIntensity = 0.55 + night * 0.65 + tribute * 0.9
    const particleMat = particles.material as THREE.PointsMaterial
    particleMat.opacity = tribute * (0.62 + night * 0.32)
    particles.visible = lightsOn
  }
  applyGlow()

  return {
    root,
    hit,
    setTributeLights: (active: boolean) => {
      lightsOn = active
      applyGlow()
    },
    setNightMix: (mix: number) => {
      nightMix = mix
      applyGlow()
    },
    update: (_dt: number, time: number) => {
      if (!lightsOn) return
      const attr = particleGeo.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < particleCount; i++) {
        const seed = seeds[i]
        attr.setY(i, 0.7 + ((time * 0.28 + seed) % 4.1))
        attr.setX(i, Math.sin(time * 0.55 + seed) * 2.6 + Math.cos(seed * 1.7) * 0.6)
        attr.setZ(i, Math.cos(time * 0.42 + seed * 1.3) * 1.8)
      }
      attr.needsUpdate = true
      root.traverse((obj) => {
        if (obj.name !== 'Gallardo_Memorial_Banner' || !(obj instanceof THREE.Mesh)) return
        obj.rotation.y = Math.sin(time * 1.3 + obj.position.x) * 0.08
      })
    },
    heroPose: (mobile: boolean) => {
      if (mobile) {
        return {
          position: pitchToWorld(-47.0, -90.4, 10.4),
          target: pitchToWorld(-47.2, -76.8, 2.15),
        }
      }
      return {
        position: pitchToWorld(-43.6, -89.2, 4.55),
        target: pitchToWorld(-47.0, -76.8, 2.35),
      }
    },
    contains: (object: THREE.Object3D) => {
      let current: THREE.Object3D | null = object
      while (current) {
        if (current === root) return true
        current = current.parent
      }
      return false
    },
    dispose: () => {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose()
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          mats.forEach((material) => {
            const mapped = material as THREE.MeshStandardMaterial
            mapped.map?.dispose()
            material.dispose()
          })
        }
      })
    },
  }
}
