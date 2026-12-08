import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
  createWaterParticleSystem,
  disposeWaterParticleSystem,
  updateSprinklerRotation,
  updateWaterParticles,
  WATER_PARTICLE_CONFIG,
} from '../src/animations.js'

const angularVelocity = 2

function createSector({ isIrrigating = false, rotation = 0, sprinklerHead = new THREE.Group() } = {}) {
  const sector = new THREE.Group()
  sector.userData = { isIrrigating, sprinklerHead }
  if (sprinklerHead?.rotation) sprinklerHead.rotation.y = rotation
  return sector
}

test('rotates a sprinkler head when its sector is irrigating', () => {
  const sector = createSector({ isIrrigating: true })

  updateSprinklerRotation([sector], 0.5, angularVelocity)

  assert.equal(sector.userData.sprinklerHead.rotation.y, 1)
})

test('does not rotate a sprinkler head when its sector is not irrigating', () => {
  const sector = createSector({ rotation: 1.25 })

  updateSprinklerRotation([sector], 0.5, angularVelocity)

  assert.equal(sector.userData.sprinklerHead.rotation.y, 1.25)
})

test('updates each irrigating sector independently', () => {
  const rotatingSector = createSector({ isIrrigating: true, rotation: 0.25 })
  const stoppedSector = createSector({ rotation: 1.5 })

  updateSprinklerRotation([rotatingSector, stoppedSector], 0.5, angularVelocity)

  assert.equal(rotatingSector.userData.sprinklerHead.rotation.y, 1.25)
  assert.equal(stoppedSector.userData.sprinklerHead.rotation.y, 1.5)
})

test('produces the same rotation over one second at 30, 60, and 120 FPS', () => {
  const finalAngles = [30, 60, 120].map((frameRate) => {
    const sector = createSector({ isIrrigating: true })

    for (let frame = 0; frame < frameRate; frame += 1) {
      updateSprinklerRotation([sector], 1 / frameRate, angularVelocity)
    }

    return sector.userData.sprinklerHead.rotation.y
  })

  assert.ok(finalAngles.every((angle) => Math.abs(angle - angularVelocity) < 1e-10))
})

test('does not rotate when deltaTime is zero', () => {
  const sector = createSector({ isIrrigating: true, rotation: 1.25 })

  updateSprinklerRotation([sector], 0, angularVelocity)

  assert.equal(sector.userData.sprinklerHead.rotation.y, 1.25)
})

test('skips sectors without a valid sprinkler head', () => {
  const missingHeadSector = createSector({ isIrrigating: true, sprinklerHead: null })
  const invalidHeadSector = createSector({ isIrrigating: true, sprinklerHead: {} })

  assert.doesNotThrow(() =>
    updateSprinklerRotation([missingHeadSector, invalidHeadSector], 0.5, angularVelocity),
  )
})

test('normalizes the resulting angle to one full turn', () => {
  const sector = createSector({ isIrrigating: true, rotation: Math.PI * 2 - 0.25 })

  updateSprinklerRotation([sector], 0.5, angularVelocity)

  assert.equal(sector.userData.sprinklerHead.rotation.y, 0.75)
})

function createParticleSector({ sectorId = 1, isIrrigating = true } = {}) {
  const sector = new THREE.Group()
  sector.name = `sector_${sectorId}`
  sector.userData = {
    sectorId,
    isIrrigating,
    sprinklerHead: new THREE.Group(),
    particleSystem: null,
  }

  const head = sector.userData.sprinklerHead
  head.position.y = 1.22
  sector.add(head)

  for (const sign of [-1, 1]) {
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.38, 12),
      new THREE.MeshBasicMaterial(),
    )
    nozzle.position.x = sign * 0.24
    nozzle.rotation.z = Math.PI / 2
    nozzle.name = sign < 0 ? 'nozzle_left' : 'nozzle_right'
    head.add(nozzle)
  }

  return sector
}

const particleOptions = {
  particleCount: 20,
  emissionRate: 100,
  initialSpeed: 5,
  dispersionAngle: 0,
  particleSize: 0.05,
  launchElevationAngle: 0,
  metersPerSceneUnit: 1,
  surfaceY: 0,
  random: () => 0.5,
}

function countActive(particleSystem) {
  return particleSystem.userData.particleActive.reduce(
    (total, isActive) => total + (isActive ? 1 : 0),
    0,
  )
}

test('emits water particles while irrigation is active', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  createWaterParticleSystem(sector, scene, particleOptions)

  updateWaterParticles([sector], 0.1)

  assert.ok(countActive(sector.userData.particleSystem) > 0)
})

test('balances particles between nozzles when one particle is emitted per frame', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, {
    ...particleOptions,
    particleCount: 100,
    emissionRate: 30,
    surfaceY: -1000,
  })

  for (let frame = 0; frame < 60; frame += 1) {
    updateWaterParticles([sector], 1 / 30)
  }

  const emittedVelocities = particleSystem.userData.particleVelocities.slice(0, 60 * 3)
  const leftEmissions = Array.from({ length: 60 }, (_, index) => emittedVelocities[index * 3])
    .filter((velocityX) => velocityX < 0).length
  const rightEmissions = 60 - leftEmissions

  assert.equal(leftEmissions, 30)
  assert.equal(rightEmissions, 30)
})

test('uses the requested initial water intensity and appearance', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, WATER_PARTICLE_CONFIG)

  assert.equal(WATER_PARTICLE_CONFIG.particleCount, 600)
  assert.equal(WATER_PARTICLE_CONFIG.emissionRate, 360)
  assert.equal(WATER_PARTICLE_CONFIG.initialSpeed, 5.5)
  assert.equal(WATER_PARTICLE_CONFIG.dispersionAngle, 0.22)
  assert.equal(WATER_PARTICLE_CONFIG.particleSize, 0.08)
  assert.equal(particleSystem.material.opacity, 0.9)
})

test('stops emission when irrigation is disabled', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  createWaterParticleSystem(sector, scene, particleOptions)

  sector.userData.isIrrigating = true
  updateWaterParticles([sector], 0.1)
  const activeBefore = countActive(sector.userData.particleSystem)

  sector.userData.isIrrigating = false
  updateWaterParticles([sector], 0)

  assert.equal(countActive(sector.userData.particleSystem), activeBefore)
})

test('keeps particle systems independent per sector', () => {
  const scene = new THREE.Scene()
  const first = createParticleSector({ sectorId: 1, isIrrigating: true })
  const second = createParticleSector({ sectorId: 2, isIrrigating: false })
  scene.add(first, second)

  const firstParticles = createWaterParticleSystem(first, scene, particleOptions)
  const secondParticles = createWaterParticleSystem(second, scene, particleOptions)

  updateWaterParticles([first, second], 0.1)

  assert.notEqual(firstParticles, secondParticles)
  assert.ok(countActive(firstParticles) > 0)
  assert.equal(countActive(secondParticles), 0)
})

test('applies ballistic gravity with semi-implicit Euler integration', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, {
    ...particleOptions,
    initialSpeed: 0,
  })

  updateWaterParticles([sector], 0.1)

  const activeIndex = particleSystem.userData.particleActive.indexOf(true)
  assert.notEqual(activeIndex, -1)
  const velocityOffset = activeIndex * 3
  const positionOffset = velocityOffset

  assert.ok(Math.abs(particleSystem.userData.particleVelocities[velocityOffset + 1] - -9.81 * 0.1) < 1e-6)
  assert.ok(Math.abs(particleSystem.userData.particlePositions[positionOffset + 1] - 1.1219) < 1e-4)
})

test('launched droplets do not follow subsequent sprinkler-head rotation', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, particleOptions)

  updateWaterParticles([sector], 0.1)
  const activeIndex = particleSystem.userData.particleActive.indexOf(true)
  assert.notEqual(activeIndex, -1)
  const positionOffset = activeIndex * 3
  const launchedPosition = particleSystem.userData.particlePositions.slice(positionOffset, positionOffset + 3)

  sector.userData.sprinklerHead.rotation.y = Math.PI
  updateWaterParticles([sector], 0.1)

  assert.notDeepEqual(
    particleSystem.userData.particlePositions.slice(positionOffset, positionOffset + 3),
    launchedPosition,
  )
})

test('recycles particles and reuses the same Float32 buffers', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, {
    ...particleOptions,
    particleCount: 4,
  })
  const positions = particleSystem.userData.particlePositions
  const velocities = particleSystem.userData.particleVelocities

  updateWaterParticles([sector], 1)
  const recycledIndex = particleSystem.userData.particleActive.findIndex((active) => !active)
  assert.ok(recycledIndex >= 0)

  sector.userData.isIrrigating = true
  updateWaterParticles([sector], 0.1)

  assert.strictEqual(particleSystem.userData.particlePositions, positions)
  assert.strictEqual(particleSystem.userData.particleVelocities, velocities)
  assert.ok(countActive(particleSystem) > 0)
})

test('balances configured emission across 30, 60, and 120 FPS', () => {
  const nozzleCountsByFrameRate = [30, 60, 120].map((frameRate) => {
    const scene = new THREE.Scene()
    const sector = createParticleSector()
    scene.add(sector)
    const particleSystem = createWaterParticleSystem(sector, scene, {
      ...WATER_PARTICLE_CONFIG,
      launchElevationAngle: 0,
      dispersionAngle: 0,
      surfaceY: -1000,
      random: () => 0.5,
    })

    for (let frame = 0; frame < frameRate; frame += 1) {
      updateWaterParticles([sector], 1 / frameRate)
    }

    const velocities = particleSystem.userData.particleVelocities
    return Array.from({ length: 360 }, (_, index) => velocities[index * 3])
      .reduce((counts, velocityX) => {
        counts[velocityX < 0 ? 0 : 1] += 1
        return counts
      }, [0, 0])
  })

  assert.deepEqual(nozzleCountsByFrameRate, [[180, 180], [180, 180], [180, 180]])
})

test('disposes the particle geometry and material', () => {
  const scene = new THREE.Scene()
  const sector = createParticleSector()
  scene.add(sector)
  const particleSystem = createWaterParticleSystem(sector, scene, particleOptions)

  disposeWaterParticleSystem(particleSystem)

  assert.equal(particleSystem.parent, null)
  assert.equal(particleSystem.userData.particlePositions, null)
  assert.equal(particleSystem.userData.particleVelocities, null)
})
