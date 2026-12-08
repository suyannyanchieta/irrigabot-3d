import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { updateSoilMoistureEffects } from '../src/shaders.js'

function createSector(sectorId, moisture, color) {
  const soilMaterial = new THREE.MeshStandardMaterial({
    color,
    map: new THREE.Texture(),
    roughness: 0.96,
    metalness: 0.35,
  })
  const soilBaseColor = soilMaterial.color.clone()
  const sector = new THREE.Group()
  sector.userData = { sectorId, moisture, soilMaterial, soilBaseColor }

  return sector
}

test('maps 0%, 25%, 50%, 75%, and 100% moisture to gradual soil effects', () => {
  const sector = createSector(1, 0, 0x76563b)
  const baseColor = sector.userData.soilBaseColor.clone()

  for (const moisture of [0, 25, 50, 75, 100]) {
    sector.userData.moisture = moisture
    updateSoilMoistureEffects([sector])

    const fraction = moisture / 100
    assert.ok(Math.abs(
      sector.userData.soilMaterial.roughness - THREE.MathUtils.lerp(0.92, 0.38, fraction),
    ) < 1e-12)
    assert.ok(Math.abs(
      sector.userData.soilMaterial.color.r - baseColor.r * (1 - 0.55 * fraction),
    ) < 1e-12)
    assert.ok(Math.abs(
      sector.userData.soilMaterial.color.g - baseColor.g * (1 - 0.55 * fraction),
    ) < 1e-12)
    assert.ok(Math.abs(
      sector.userData.soilMaterial.color.b - baseColor.b * (1 - 0.55 * fraction),
    ) < 1e-12)
  }
})

test('clamps moisture below zero and above 100%', () => {
  const sector = createSector(1, -25, 0x76563b)

  updateSoilMoistureEffects([sector])
  assert.equal(sector.userData.soilMaterial.roughness, 0.92)
  assert.ok(sector.userData.soilMaterial.color.equals(sector.userData.soilBaseColor))

  sector.userData.moisture = 125
  updateSoilMoistureEffects([sector])
  assert.equal(sector.userData.soilMaterial.roughness, 0.38)
})

test('rejects invalid moisture without partially updating earlier sectors', () => {
  const first = createSector(1, 100, 0x76563b)
  const invalid = createSector(2, Number.NaN, 0x705238)
  const initialColor = first.userData.soilMaterial.color.clone()
  const initialRoughness = first.userData.soilMaterial.roughness

  assert.throws(() => updateSoilMoistureEffects([first, invalid]), RangeError)
  assert.ok(first.userData.soilMaterial.color.equals(initialColor))
  assert.equal(first.userData.soilMaterial.roughness, initialRoughness)

  for (const moisture of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    invalid.userData.moisture = moisture
    assert.throws(() => updateSoilMoistureEffects([invalid]), RangeError)
  }

  for (const moisture of ['50', null]) {
    invalid.userData.moisture = moisture
    assert.throws(() => updateSoilMoistureEffects([invalid]), TypeError)
  }
})

test('keeps all four sectors colors, textures, state, and materials independent', () => {
  const sectors = [
    createSector(1, 0, 0x76563b),
    createSector(2, 25, 0x705238),
    createSector(3, 50, 0x78583c),
    createSector(4, 100, 0x72543a),
  ]
  const materials = sectors.map((sector) => sector.userData.soilMaterial)
  const maps = sectors.map((sector) => sector.userData.soilMaterial.map)
  const baseColors = sectors.map((sector) => sector.userData.soilBaseColor.clone())
  const moistureValues = sectors.map((sector) => sector.userData.moisture)

  updateSoilMoistureEffects(sectors)

  assert.equal(new Set(materials).size, 4)
  sectors.forEach((sector, index) => {
    assert.strictEqual(sector.userData.soilMaterial, materials[index])
    assert.strictEqual(sector.userData.soilMaterial.map, maps[index])
    assert.ok(sector.userData.soilMaterial.color.equals(
      baseColors[index].multiplyScalar(1 - 0.55 * moistureValues[index] / 100),
    ))
    assert.equal(sector.userData.soilMaterial.metalness, 0)
  })
  assert.deepEqual(sectors.map((sector) => sector.userData.moisture), moistureValues)
})

test('reuses material colors and restores the original tint when moisture falls', () => {
  const sector = createSector(1, 100, 0x76563b)
  const materialColor = sector.userData.soilMaterial.color
  const baseColor = sector.userData.soilBaseColor

  updateSoilMoistureEffects([sector])
  sector.userData.moisture = 0
  updateSoilMoistureEffects([sector])

  assert.strictEqual(sector.userData.soilMaterial.color, materialColor)
  assert.strictEqual(sector.userData.soilBaseColor, baseColor)
  assert.ok(materialColor.equals(baseColor))
})
