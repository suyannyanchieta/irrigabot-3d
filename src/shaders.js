import * as THREE from 'three'

const DRY_ROUGHNESS = 0.92
const WET_ROUGHNESS = 0.45
const MAXIMUM_DARKENING = 0.32

function validateSector(sector) {
  if (!(sector instanceof THREE.Group)) {
    throw new TypeError('Cada setor deve ser um THREE.Group.')
  }

  const { moisture, soilMaterial, soilBaseColor } = sector.userData ?? {}

  if (typeof moisture !== 'number') {
    throw new TypeError('userData.moisture deve ser um número.')
  }

  if (!Number.isFinite(moisture)) {
    throw new RangeError('userData.moisture deve ser um número finito entre 0 e 100.')
  }

  if (!(soilMaterial instanceof THREE.MeshStandardMaterial)) {
    throw new TypeError('userData.soilMaterial deve ser um THREE.MeshStandardMaterial.')
  }

  if (!(soilBaseColor instanceof THREE.Color)) {
    throw new TypeError('userData.soilBaseColor deve ser uma THREE.Color.')
  }
}

function applySoilMoisture(sector) {
  const { moisture, soilMaterial, soilBaseColor } = sector.userData
  const normalizedMoisture = THREE.MathUtils.clamp(moisture, 0, 100) / 100

  soilMaterial.color
    .copy(soilBaseColor)
    .multiplyScalar(1 - MAXIMUM_DARKENING * normalizedMoisture)
  soilMaterial.roughness = THREE.MathUtils.lerp(
    DRY_ROUGHNESS,
    WET_ROUGHNESS,
    normalizedMoisture,
  )
  soilMaterial.metalness = 0
}

/**
 * Updates each sector's existing soil material from its moisture value.
 * The soil texture and each sector's original base color are preserved.
 *
 * @param {THREE.Group[]} sectors Sectors exposing moisture, soilMaterial, and soilBaseColor.
 */
export function updateSoilMoistureEffects(sectors) {
  if (!Array.isArray(sectors)) {
    throw new TypeError('sectors deve ser um array de THREE.Group.')
  }

  for (const sector of sectors) validateSector(sector)
  for (const sector of sectors) applySoilMoisture(sector)
}
