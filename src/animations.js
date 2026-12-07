import * as THREE from 'three'

const FULL_ROTATION = Math.PI * 2

/**
 * Advances each irrigating sector's sprinkler head around its local Y axis.
 *
 * @param {THREE.Group[]} sectors Sectors whose userData contains irrigation state and sprinklerHead.
 * @param {number} deltaTime Elapsed time in seconds.
 * @param {number} angularVelocity Sprinkler rotation speed in radians per second.
 */
export function updateSprinklerRotation(sectors, deltaTime, angularVelocity) {
  if (!Number.isFinite(deltaTime) || deltaTime < 0) {
    throw new RangeError('deltaTime deve ser um número finito não negativo em segundos.')
  }

  if (!Number.isFinite(angularVelocity)) {
    throw new RangeError('A velocidade angular deve ser um número finito em radianos por segundo.')
  }

  for (const sector of sectors) {
    if (sector?.userData?.isIrrigating !== true) continue

    const sprinklerHead = sector.userData.sprinklerHead
    if (!(sprinklerHead instanceof THREE.Object3D)) continue

    sprinklerHead.rotation.y = THREE.MathUtils.euclideanModulo(
      sprinklerHead.rotation.y + angularVelocity * deltaTime,
      FULL_ROTATION,
    )
  }
}
