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

export const WATER_PARTICLE_CONFIG = Object.freeze({
  particleCount: 600,
  emissionRate: 360,
  initialSpeed: 5.5,
  dispersionAngle: 0.22,
  particleSize: 0.08,
  opacity: 0.9,
  launchElevationAngle: 0.38,
  metersPerSceneUnit: 1,
  surfaceY: 0.15,
})

const GRAVITY = 9.81
const TEMP_ORIGIN = new THREE.Vector3()
const TEMP_DIRECTION = new THREE.Vector3()
const TEMP_OUTWARD = new THREE.Vector3()
const TEMP_PERPENDICULAR = new THREE.Vector3()
const TEMP_RADIAL = new THREE.Vector3()
const TEMP_BASE_DIRECTION = new THREE.Vector3()
const TEMP_HEAD_QUATERNION = new THREE.Quaternion()

function validateParticleOptions(options) {
  const numericOptions = [
    'particleCount', 'emissionRate', 'initialSpeed', 'dispersionAngle',
    'particleSize', 'opacity', 'launchElevationAngle', 'metersPerSceneUnit', 'surfaceY',
  ]

  for (const name of numericOptions) {
    if (!Number.isFinite(options[name])) {
      throw new RangeError(`A configuração ${name} deve ser um número finito.`)
    }
  }

  if (!Number.isInteger(options.particleCount) || options.particleCount <= 0) {
    throw new RangeError('particleCount deve ser um inteiro positivo.')
  }
  if (options.emissionRate < 0 || options.initialSpeed < 0 || options.particleSize <= 0) {
    throw new RangeError('emissionRate e velocidades devem ser não negativas; particleSize deve ser positivo.')
  }
  if (options.dispersionAngle < 0 || options.metersPerSceneUnit <= 0) {
    throw new RangeError('dispersionAngle deve ser não negativo e metersPerSceneUnit deve ser positivo.')
  }
  if (options.opacity < 0 || options.opacity > 1) {
    throw new RangeError('opacity deve estar entre 0 e 1.')
  }
}

function findNozzleMeshes(sprinklerHead) {
  const nozzles = []

  sprinklerHead.traverse((object) => {
    if (!object.isMesh) return

    const isNamedNozzle = typeof object.name === 'string'
      && object.name.toLowerCase().includes('nozzle')
    const isOpposedHeadNozzle = Math.abs(object.position.x) >= 0.18

    if (isNamedNozzle || isOpposedHeadNozzle) nozzles.push(object)
  })

  return nozzles
}

function getNozzleOriginAndDirection(nozzle, head, launchElevationAngle, origin, direction) {
  nozzle.updateWorldMatrix(true, false)

  head.getWorldQuaternion(TEMP_HEAD_QUATERNION)
  const headWorldQuaternion = TEMP_HEAD_QUATERNION
  const outwardSign = Math.sign(nozzle.position.x)
  if (outwardSign !== 0) {
    TEMP_OUTWARD.set(outwardSign, 0, 0).applyQuaternion(headWorldQuaternion)
  } else {
    TEMP_OUTWARD.set(1, 0, 0).applyQuaternion(headWorldQuaternion)
  }

  TEMP_OUTWARD.normalize()

  nozzle.getWorldPosition(origin)
  const nozzleHeight = nozzle.geometry?.parameters?.height ?? 0.38
  origin.addScaledVector(TEMP_OUTWARD, nozzleHeight * 0.5)

  direction.copy(TEMP_OUTWARD)
  direction.y = Math.sin(Math.max(0, Math.min(Math.PI / 2, launchElevationAngle)))
  direction.normalize()
}

function spawnParticle(particleSystem, nozzle, sector, random) {
  const positions = particleSystem.userData.particlePositions
  const velocities = particleSystem.userData.particleVelocities
  const active = particleSystem.userData.particleActive
  let index = particleSystem.userData.nextParticleIndex

  for (let checked = 0; checked < positions.length / 3; checked += 1) {
    if (!active[index]) break
    index = (index + 1) % (positions.length / 3)
  }

  const isAlreadyActive = active[index]
  if (isAlreadyActive) index = (index + 1) % (positions.length / 3)

  particleSystem.userData.nextParticleIndex = (index + 1) % (positions.length / 3)

  const options = particleSystem.userData.options
  const sprinklerHead = sector.userData.sprinklerHead
  getNozzleOriginAndDirection(
    nozzle,
    sprinklerHead,
    options.launchElevationAngle,
    TEMP_ORIGIN,
    TEMP_DIRECTION,
  )

  const dispersionAngle = options.dispersionAngle
  const coneAngle = (random() * 2 - 1) * dispersionAngle
  const azimuth = random() * FULL_ROTATION

  TEMP_BASE_DIRECTION.copy(TEMP_DIRECTION)
  TEMP_PERPENDICULAR.set(-TEMP_DIRECTION.z, 0, TEMP_DIRECTION.x)
  if (TEMP_PERPENDICULAR.lengthSq() < 1e-8) TEMP_PERPENDICULAR.set(1, 0, 0)
  TEMP_PERPENDICULAR.normalize()
  TEMP_RADIAL.crossVectors(TEMP_BASE_DIRECTION, TEMP_PERPENDICULAR).normalize()

  const cosineCone = Math.cos(coneAngle)
  const sineCone = Math.sin(coneAngle)
  const cosineAzimuth = Math.cos(azimuth)
  const sineAzimuth = Math.sin(azimuth)

  TEMP_DIRECTION.set(
    TEMP_BASE_DIRECTION.x * cosineCone
      + TEMP_PERPENDICULAR.x * sineCone * cosineAzimuth
      + TEMP_RADIAL.x * sineCone * sineAzimuth,
    TEMP_BASE_DIRECTION.y * cosineCone
      + TEMP_PERPENDICULAR.y * sineCone * cosineAzimuth
      + TEMP_RADIAL.y * sineCone * sineAzimuth,
    TEMP_BASE_DIRECTION.z * cosineCone
      + TEMP_PERPENDICULAR.z * sineCone * cosineAzimuth
      + TEMP_RADIAL.z * sineCone * sineAzimuth,
  ).normalize()

  const speedVariation = 0.9 + random() * 0.2
  const speed = particleSystem.userData.options.initialSpeed * speedVariation

  const offset = index * 3
  positions[offset] = TEMP_ORIGIN.x
  positions[offset + 1] = TEMP_ORIGIN.y
  positions[offset + 2] = TEMP_ORIGIN.z
  velocities[offset] = TEMP_DIRECTION.x * speed
  velocities[offset + 1] = TEMP_DIRECTION.y * speed
  velocities[offset + 2] = TEMP_DIRECTION.z * speed
  active[index] = true
}

/**
 * Creates one independently recyclable ballistic particle system for a sector.
 *
 * All physical and visual parameters are supplied explicitly through options.
 * The caller should pass the agreed team configuration; exported defaults are not
 * silently mixed with missing values.
 */
export function createWaterParticleSystem(sector, scene, options) {
  if (!(sector instanceof THREE.Group)) throw new TypeError('sector deve ser um THREE.Group.')
  if (!(scene instanceof THREE.Scene)) throw new TypeError('scene deve ser uma THREE.Scene.')
  if (!options || typeof options !== 'object') throw new TypeError('options é obrigatório.')

  const resolvedOptions = { ...options }
  for (const name of Object.keys(WATER_PARTICLE_CONFIG)) {
    if (resolvedOptions[name] === undefined) resolvedOptions[name] = WATER_PARTICLE_CONFIG[name]
  }
  validateParticleOptions(resolvedOptions)

  const sprinklerHead = sector.userData?.sprinklerHead
  if (!(sprinklerHead instanceof THREE.Object3D)) {
    throw new Error('O setor precisa expor userData.sprinklerHead antes da criação das partículas.')
  }

  const nozzles = findNozzleMeshes(sprinklerHead)
  if (nozzles.length === 0) {
    throw new Error('O cabeçote precisa expor bocais identificáveis para criar partículas.')
  }

  const positions = new Float32Array(resolvedOptions.particleCount * 3)
  const velocities = new Float32Array(resolvedOptions.particleCount * 3)
  const active = new Array(resolvedOptions.particleCount).fill(false)

  positions.fill(-1000)

  const geometry = new THREE.BufferGeometry()
  const positionAttribute = new THREE.BufferAttribute(positions, 3)
  positionAttribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positionAttribute)

  const material = new THREE.PointsMaterial({
    color: 0x69b7df,
    size: resolvedOptions.particleSize,
    sizeAttenuation: true,
    transparent: true,
    opacity: resolvedOptions.opacity,
  })

  const particleSystem = new THREE.Points(geometry, material)
  particleSystem.name = `water_particles_sector_${sector.userData.sectorId ?? 'unknown'}`
  particleSystem.frustumCulled = false
  particleSystem.userData.particlePositions = positions
  particleSystem.userData.particleVelocities = velocities
  particleSystem.userData.particleActive = active
  particleSystem.userData.nextParticleIndex = 0
  particleSystem.userData.nextNozzleIndex = 0
  particleSystem.userData.spawnAccumulator = 0
  particleSystem.userData.nozzles = nozzles
  particleSystem.userData.options = resolvedOptions
  particleSystem.userData.random = options.random ?? Math.random

  scene.add(particleSystem)
  sector.userData.particleSystem = particleSystem
  return particleSystem
}

/**
 * Updates every particle system associated with the supplied sectors.
 */
export function updateWaterParticles(sectors, deltaTime) {
  if (!Number.isFinite(deltaTime) || deltaTime < 0) {
    throw new RangeError('deltaTime deve ser um número finito não negativo em segundos.')
  }

  for (const sector of sectors) {
    if (!(sector instanceof THREE.Group)) continue

    const particleSystem = sector.userData?.particleSystem
    if (!(particleSystem instanceof THREE.Points)) continue

    const options = particleSystem.userData.options
    const positions = particleSystem.userData.particlePositions
    const velocities = particleSystem.userData.particleVelocities
    const active = particleSystem.userData.particleActive

    if (sector.userData.isIrrigating === true) {
      particleSystem.userData.spawnAccumulator += deltaTime * options.emissionRate
      const spawnCount = Math.floor(particleSystem.userData.spawnAccumulator)
      particleSystem.userData.spawnAccumulator -= spawnCount

      const sprinklerHead = sector.userData.sprinklerHead
      const nozzles = particleSystem.userData.nozzles
      sprinklerHead.updateWorldMatrix(true, false)
      sector.updateWorldMatrix(true, false)

      for (let spawn = 0; spawn < spawnCount && nozzles.length > 0; spawn += 1) {
        const nozzleIndex = particleSystem.userData.nextNozzleIndex
        const nozzle = nozzles[nozzleIndex]
        spawnParticle(particleSystem, nozzle, sector, particleSystem.userData.random)
        particleSystem.userData.nextNozzleIndex = (nozzleIndex + 1) % nozzles.length
      }
    }

    const gravity = GRAVITY / options.metersPerSceneUnit

    for (let index = 0, offset = 0; index < active.length; index += 1, offset += 3) {
      if (!active[index]) continue

      velocities[offset + 1] -= gravity * deltaTime
      positions[offset] += velocities[offset] * deltaTime
      positions[offset + 1] += velocities[offset + 1] * deltaTime
      positions[offset + 2] += velocities[offset + 2] * deltaTime

      if (positions[offset + 1] <= options.surfaceY) {
        positions[offset] = -1000
        positions[offset + 1] = -1000
        positions[offset + 2] = -1000
        velocities[offset] = 0
        velocities[offset + 1] = 0
        velocities[offset + 2] = 0
        active[index] = false
      }
    }

    particleSystem.geometry.attributes.position.needsUpdate = true
  }
}

export function disposeWaterParticleSystem(particleSystem) {
  if (!(particleSystem instanceof THREE.Points)) return

  particleSystem.removeFromParent()
  particleSystem.geometry.dispose()
  particleSystem.material.dispose()

  particleSystem.userData.particlePositions = null
  particleSystem.userData.particleVelocities = null
  particleSystem.userData.particleActive = null
  particleSystem.userData.nozzles = null
  particleSystem.userData.options = null
}

export function disposeWaterParticleSystems(sectors) {
  for (const sector of sectors) {
    const particleSystem = sector?.userData?.particleSystem
    disposeWaterParticleSystem(particleSystem)
    if (sector?.userData) sector.userData.particleSystem = null
  }
}
