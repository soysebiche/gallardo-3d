import * as THREE from 'three'
import { PITCH_LENGTH, PITCH_WIDTH } from './frame'

export interface TurfShaderHandles {
  material: THREE.MeshStandardMaterial
  setWet: (wet: number) => void
}

const TURF_PARS = /* glsl */ `
uniform float uTurfWet;
varying vec3 vTurfWorld;
varying vec2 vTurfUv;

float turfHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float turfNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = turfHash(i);
  float b = turfHash(i + vec2(1.0, 0.0));
  float c = turfHash(i + vec2(0.0, 1.0));
  float d = turfHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float turfFbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    value += turfNoise(p) * amp;
    p = p * 2.03 + vec2(17.1, 9.4);
    amp *= 0.5;
  }
  return value;
}

vec3 gallardoTurfAlbedo(vec2 uv, vec3 worldPos) {
  vec2 pitch = vec2((uv.x - 0.5) * ${PITCH_LENGTH.toFixed(2)}, (uv.y - 0.5) * ${PITCH_WIDTH.toFixed(2)});
  float stripeCoord = uv.x * 14.0;
  float stripe = smoothstep(0.46, 0.54, abs(fract(stripeCoord) - 0.5) * 2.0);
  vec3 lightTurf = vec3(0.180, 0.518, 0.227);
  vec3 darkTurf = vec3(0.133, 0.439, 0.188);
  vec3 albedo = mix(lightTurf, darkTurf, stripe);

  float medium = turfFbm(pitch * 0.085);
  float mediumFine = turfFbm(pitch * 0.27 + 11.0);
  albedo *= 0.90 + medium * 0.18;
  albedo += (mediumFine - 0.5) * 0.035;

  float halfL = ${(PITCH_LENGTH / 2).toFixed(3)};
  float boxWear = 0.0;
  boxWear = max(boxWear, (1.0 - smoothstep(8.4, 11.6, abs(pitch.y))) * smoothstep(halfL - 18.2, halfL - 15.4, abs(pitch.x)));
  boxWear = max(boxWear, (1.0 - smoothstep(3.6, 5.8, abs(pitch.y))) * smoothstep(halfL - 6.4, halfL - 4.6, abs(pitch.x)));
  float spotWear = 1.0 - smoothstep(1.15, 2.35, length(vec2(abs(pitch.x) - (halfL - 11.0), pitch.y)));
  float circleWear = 1.0 - smoothstep(8.55, 10.15, length(pitch));
  float wear = clamp(boxWear * 0.72 + spotWear * 0.55 + circleWear * 0.42, 0.0, 1.0);
  wear *= 0.55 + medium * 0.45;
  vec3 worn = vec3(0.30, 0.34, 0.16);
  albedo = mix(albedo, worn, wear * 0.28);

  float dist = length(worldPos - cameraPosition);
  float micro = 1.0 - smoothstep(3.0, 34.0, dist);
  float blades = turfNoise(vec2(pitch.x * 38.0, pitch.y * 46.0));
  float bladeStrands = turfNoise(vec2(pitch.x * 92.0 + blades * 4.0, pitch.y * 18.0));
  float bladeMix = (blades - 0.5) * 0.16 + (bladeStrands - 0.5) * 0.10;
  albedo += vec3(bladeMix * 0.55, bladeMix, bladeMix * 0.35) * micro;
  albedo *= 1.0 - micro * (1.0 - bladeStrands) * 0.08;

  albedo = mix(albedo, albedo * vec3(0.72, 0.78, 0.70), clamp(uTurfWet, 0.0, 1.0));
  albedo = clamp(albedo, 0.02, 0.92);
  return mix(pow(albedo * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), albedo * 0.0773993808, vec3(lessThanEqual(albedo, vec3(0.04045))));
}
`

export function applyTurfShader(material: THREE.MeshStandardMaterial): TurfShaderHandles {
  const uniforms = {
    uTurfWet: { value: 0 },
  }

  material.map = null
  material.color.set('#ffffff')
  material.roughness = 0.9
  material.metalness = 0
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTurfWet = uniforms.uTurfWet
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vTurfWorld;
varying vec2 vTurfUv;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vTurfWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTurfUv = uv;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${TURF_PARS}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb = gallardoTurfAlbedo(vTurfUv, vTurfWorld);`,
      )
  }
  material.customProgramCacheKey = () => 'gallardo-turf-v2'
  material.needsUpdate = true

  return {
    material,
    setWet: (wet: number) => {
      uniforms.uTurfWet.value = THREE.MathUtils.clamp(wet, 0, 1)
    },
  }
}
