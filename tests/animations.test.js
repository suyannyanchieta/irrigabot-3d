import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { updateSprinklerRotation } from '../src/animations.js'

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
