import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import type { LimaSky } from '../lib/weather'
import { floodHaloTexture } from './pbrMaterials'

export type AtmospherePreset = 'dia' | 'tarde' | 'atardecer' | 'noche'

export interface AtmosphereHandles {
  sky: Sky
  fog: THREE.FogExp2
  halos: THREE.Sprite[]
  update: (preset: AtmospherePreset, sunDir: THREE.Vector3, night: boolean, weather?: LimaSky) => void
  applyWeatherMix: (cloudMix: number, garuaMix: number, night: boolean, preset: AtmospherePreset) => void
  settleWeather: (sunDir: THREE.Vector3, preset: AtmospherePreset, night: boolean, weather: LimaSky) => void
  setNightMix: (mix: number) => void
  setHaloMixes: (mixes: number[]) => void
  setDayNightBlend: (mix: number, dayPreset: AtmospherePreset, sunDir: THREE.Vector3, weather?: LimaSky) => void
  dispose: () => void
}

const FOG: Record<AtmospherePreset, { color: number; density: number }> = {
  dia: { color: 0xd5ddd8, density: 0.00122 },
  tarde: { color: 0xd8d4cc, density: 0.00138 },
  atardecer: { color: 0xe4b894, density: 0.00162 },
  noche: { color: 0x101820, density: 0.00195 },
}

const WEATHER_FOG = {
  nublado: { color: 0xb7c2c8, density: 0.00215 },
  garua: { color: 0x93a1a8, density: 0.00335 },
  nubladoNoche: { color: 0x101c28, density: 0.00225 },
  garuaNoche: { color: 0x0c1822, density: 0.00285 },
}

function skyParams(preset: AtmospherePreset, night: boolean, weather: LimaSky) {
  if (night) {
    return {
      turbidity: weather === 'garua' ? 6 : weather === 'nublado' ? 4.5 : 3,
      rayleigh: weather === 'despejado' ? 0.15 : 0.08,
      mieCoefficient: weather === 'garua' ? 0.018 : 0.012,
      mieDirectionalG: 0.72,
    }
  }
  if (weather === 'garua') {
    return { turbidity: 22, rayleigh: 0.22, mieCoefficient: 0.055, mieDirectionalG: 0.62 }
  }
  if (weather === 'nublado') {
    return { turbidity: 18, rayleigh: 0.38, mieCoefficient: 0.038, mieDirectionalG: 0.68 }
  }
  return {
    turbidity: preset === 'atardecer' ? 14 : 9,
    rayleigh: preset === 'atardecer' ? 2.2 : 1.15,
    mieCoefficient: preset === 'dia' ? 0.006 : 0.01,
    mieDirectionalG: 0.8,
  }
}

function fogFor(preset: AtmospherePreset, night: boolean, weather: LimaSky) {
  if (night) {
    if (weather === 'garua') return WEATHER_FOG.garuaNoche
    if (weather === 'nublado') return WEATHER_FOG.nubladoNoche
    return FOG.noche
  }
  if (weather === 'garua') return WEATHER_FOG.garua
  if (weather === 'nublado') return WEATHER_FOG.nublado
  return FOG[preset]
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
        color: 0xe0f2fe,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0,
      }),
    )
    sprite.position.copy(pos)
    sprite.scale.set(14, 9, 1)
    scene.add(sprite)
    return sprite
  })

  const applySkyUniforms = (sunDir: THREE.Vector3, preset: AtmospherePreset, night: boolean, weather: LimaSky) => {
    const params = skyParams(preset, night, weather)
    const uniforms = sky.material.uniforms
    uniforms.turbidity.value = params.turbidity
    uniforms.rayleigh.value = params.rayleigh
    uniforms.mieCoefficient.value = params.mieCoefficient
    uniforms.mieDirectionalG.value = params.mieDirectionalG
    const elevation = night ? -0.08 : Math.max(0.02, sunDir.y)
    const azimuth = Math.atan2(sunDir.x, sunDir.z)
    const phi = THREE.MathUtils.degToRad(90 - elevation * 90)
    const theta = azimuth
    const sun = new THREE.Vector3().setFromSphericalCoords(1, phi, theta)
    uniforms.sunPosition.value.copy(sun)
    return sun
  }

  const rebuildEnv = (sunDir: THREE.Vector3, preset: AtmospherePreset, night: boolean, weather: LimaSky) => {
    const sun = applySkyUniforms(sunDir, preset, night, weather)
    const uniforms = sky.material.uniforms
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
    const weatherDim = weather === 'garua' ? 0.72 : weather === 'nublado' ? 0.84 : 1
    scene.environmentIntensity = (night ? 0.22 : preset === 'atardecer' ? 0.85 : 1) * (night ? 1 : weatherDim)
    envSky.material.dispose()
    envSky.geometry.dispose()
  }

  const applyFog = (preset: AtmospherePreset, night: boolean, weather: LimaSky) => {
    const next = fogFor(preset, night, weather)
    fog.color.set(next.color)
    fog.density = next.density
  }

  return {
    sky,
    fog,
    halos,
    update: (preset, sunDir, night, weather = 'despejado') => {
      applyFog(preset, night, weather)
      rebuildEnv(sunDir, preset, night, weather)
    },
    applyWeatherMix: (cloudMix, garuaMix, night, preset) => {
      const clear = fogFor(preset, night, 'despejado')
      const cloudy = fogFor(preset, night, 'nublado')
      const drizzle = fogFor(preset, night, 'garua')
      const cloud = THREE.MathUtils.clamp(cloudMix, 0, 1)
      const rain = THREE.MathUtils.clamp(garuaMix, 0, 1)
      const color = new THREE.Color(clear.color).lerp(new THREE.Color(cloudy.color), cloud).lerp(new THREE.Color(drizzle.color), rain)
      const density = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(clear.density, cloudy.density, cloud),
        drizzle.density,
        rain,
      )
      fog.color.copy(color)
      fog.density = density

      const weather: LimaSky = rain > 0.5 ? 'garua' : cloud > 0.5 ? 'nublado' : 'despejado'
      const mixed = skyParams(preset, night, weather)
      const clearSky = skyParams(preset, night, 'despejado')
      sky.material.uniforms.turbidity.value = THREE.MathUtils.lerp(clearSky.turbidity, mixed.turbidity, Math.max(cloud, rain))
      sky.material.uniforms.rayleigh.value = THREE.MathUtils.lerp(clearSky.rayleigh, mixed.rayleigh, Math.max(cloud, rain))
      sky.material.uniforms.mieCoefficient.value = THREE.MathUtils.lerp(clearSky.mieCoefficient, mixed.mieCoefficient, Math.max(cloud, rain))
    },
    settleWeather: (sunDir, preset, night, weather) => {
      applyFog(preset, night, weather)
      rebuildEnv(sunDir, preset, night, weather)
    },
    setNightMix: (mix) => {
      halos.forEach((halo) => {
        const mat = halo.material as THREE.SpriteMaterial
        mat.opacity = mix * 0.48
      })
    },
    setHaloMixes: (mixes) => {
      halos.forEach((halo, index) => {
        const mat = halo.material as THREE.SpriteMaterial
        mat.opacity = (mixes[index] ?? 0) * 0.52
      })
    },
    setDayNightBlend: (mix, dayPreset, sunDir, weather = 'despejado') => {
      const t = THREE.MathUtils.clamp(mix, 0, 1)
      const dayFog = fogFor(dayPreset, false, weather)
      const nightFog = fogFor('noche', true, weather)
      fog.color.copy(new THREE.Color(dayFog.color).lerp(new THREE.Color(nightFog.color), t))
      fog.density = THREE.MathUtils.lerp(dayFog.density, nightFog.density, t)

      const daySky = skyParams(dayPreset, false, weather)
      const nightSky = skyParams('noche', true, weather)
      sky.material.uniforms.turbidity.value = THREE.MathUtils.lerp(daySky.turbidity, nightSky.turbidity, t)
      sky.material.uniforms.rayleigh.value = THREE.MathUtils.lerp(daySky.rayleigh, nightSky.rayleigh, t)
      sky.material.uniforms.mieCoefficient.value = THREE.MathUtils.lerp(daySky.mieCoefficient, nightSky.mieCoefficient, t)
      sky.material.uniforms.mieDirectionalG.value = THREE.MathUtils.lerp(daySky.mieDirectionalG, nightSky.mieDirectionalG, t)
      const elevation = THREE.MathUtils.lerp(Math.max(0.02, sunDir.y), -0.08, t)
      const azimuth = Math.atan2(sunDir.x, sunDir.z)
      const phi = THREE.MathUtils.degToRad(90 - elevation * 90)
      sky.material.uniforms.sunPosition.value.setFromSphericalCoords(1, phi, azimuth)
      const weatherDim = weather === 'garua' ? 0.72 : weather === 'nublado' ? 0.84 : 1
      const dayEnv = (dayPreset === 'atardecer' ? 0.85 : 1) * weatherDim
      scene.environmentIntensity = THREE.MathUtils.lerp(dayEnv, 0.22, t)
    },
    dispose: () => {
      envTarget?.dispose()
      pmrem.dispose()
    },
  }
}
