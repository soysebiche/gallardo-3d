import * as THREE from 'three'

export const PITCH_LENGTH = 107.69
export const PITCH_WIDTH = 72.77
export const HALF_L = PITCH_LENGTH / 2
export const HALF_W = PITCH_WIDTH / 2
export const AZIMUTH = (30.02 * Math.PI) / 180

/** Unit vector toward the NNE goal. */
export const LONG = new THREE.Vector2(Math.sin(AZIMUTH), -Math.cos(AZIMUTH))
/** Unit vector toward Oriente (ESE). */
export const ESE = new THREE.Vector2(Math.cos(AZIMUTH), Math.sin(AZIMUTH))

export function pitchToWorld(u: number, v: number, y = 0): THREE.Vector3 {
  return new THREE.Vector3(u * LONG.x + v * ESE.x, y, u * LONG.y + v * ESE.y)
}

export function worldToPitch(x: number, z: number): { u: number; v: number } {
  return {
    u: x * LONG.x + z * LONG.y,
    v: x * ESE.x + z * ESE.y,
  }
}

export function yawFromPitch(): number {
  // Rotation around Y so local +Z of a mesh aligns with NNE.
  return Math.atan2(LONG.x, LONG.y)
}
