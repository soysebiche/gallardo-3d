import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { floodHaloTexture } from './pbrMaterials'

export type AtmospherePreset = 'dia' | 'tarde' | 'atardecer' | 'noche'

export interface AtmosphereHandles {
  sky: Sky
  fog: THREE.FogExp2
  halos: THREE.Sprite[]
  update: (preset: AtmospherePreset, sunDir: THREE.Vector3, night: boolean) => void
  setNightMix: (mix: number) => void
  dispose: () => void
}

const FOG: Record<AtmospherePreset, { color: number; density: number }> = {
  dia: { color: 0xc9dbe4, density: 0.00115 },
  tarde: { color: 0xd3d8d4, density: 0.00128 },
  atardecer: { color: 0xe0b08c, density: 0.00155 },
  noche: { color: 0x0b1a28, density: 0.00185 },
}

export function createAtmosphere(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  floodPositions: THREE.Vector3[],
): AtmosphereHandles {
  const sky = new Sky()
  sky.scale.setScalar(1800)
  sky.frustumCulled = false
  scene.add(sky)

  const fog = new THREE.FogExp2(FOG.tarde.color, FOG.tarde.density)
  scene.fog = fog

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  let envTarget: THREE.WebGLRenderTarget | null = null

  const haloMap = floodHaloTexture()
  const halos = floodPositions.map((pos) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloMap,
        color: 0xfff1c8,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    )
    sprite.position.copy(pos)
    sprite.scale.set(18, 18, 1)
    scene.add(sprite)
    return sprite
  })

  const rebuildEnv = (sunDir: THREE.Vector3, preset: AtmospherePreset, night: boolean) => {
    const uniforms = sky.material.uniforms
    uniforms.turbidity.value = preset === 'atardecer' ? 14 : night ? 3 : 9
    uniforms.rayleigh.value = night ? 0.15 : preset === 'atardecer' ? 2.2 : 1.15
    uniforms.mieCoefficient.value = preset === 'dia' ? 0.006 : 0.01
    uniforms.mieDirectionalG.value = 0.8
    const elevation = night ? -0.08 : Math.max(0.02, sunDir.y)
    const azimuth = Math.atan2(sunDir.x, sunDir.z)
    const phi = THREE.MathUtils.degToRad(90 - elevation * 90)
    const theta = azimuth
    const sun = new THREE.Vector3().setFromSphericalCoords(1, phi, theta)
    uniforms.sunPosition.value.copy(sun)

    const envScene = new THREE.Scene()
    const envSky = new Sky()
    envSky.scale.setScalar(100)
    envSky.material.uniforms.turbidity.value = uniforms.turbidity.value
    envSky.material.uniforms.rayleigh.value = uniforms.rayleigh.value
    envSky.material.uniforms.mieCoefficient.value = uniforms.mieCoefficient.value
    envSky.material.uniforms.mieDirectionalG.value = uniforms.mieDirectionalG.value
    envSky.material.uniforms.sunPosition.value.copy(sun)
    envScene.add(envSky)
    envTarget?.dispose()
    envTarget = pmrem.fromScene(envScene, 0.04)
    scene.environment = envTarget.texture
    scene.environmentIntensity = night ? 0.22 : preset === 'atardecer' ? 0.85 : 1
    envSky.material.dispose()
    envSky.geometry.dispose()
  }

  return {
    sky,
    fog,
    halos,
    update: (preset, sunDir, night) => {
      const next = FOG[night ? 'noche' : preset]
      fog.color.set(next.color)
      fog.density = next.density
      rebuildEnv(sunDir, preset, night)
    },
    setNightMix: (mix) => {
      halos.forEach((halo) => {
        const mat = halo.material as THREE.SpriteMaterial
        mat.opacity = mix * 0.9
      })
    },
    dispose: () => {
      envTarget?.dispose()
      pmrem.dispose()
    },
  }
}
