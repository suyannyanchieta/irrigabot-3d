import * as THREE from 'three'

const DRY_ROUGHNESS = 0.92
const ROUGHNESS_RANGE = 0.47
const MAXIMUM_DARKENING = 0.80
const SOIL_SHADER_CACHE_KEY = 'soil-moisture-glsl-v1'
const soilShaderStates = new WeakMap()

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

function replaceShaderChunk(shaderSource, chunkName, replacement) {
  const chunk = `#include <${chunkName}>`

  if (!shaderSource.includes(chunk)) {
    throw new Error(`O shader do solo não contém o chunk ${chunk}.`)
  }

  return shaderSource.replace(chunk, replacement)
}

function initializeSoilMaterial(sector) {
  const { soilMaterial, soilBaseColor } = sector.userData
  const existingState = soilShaderStates.get(soilMaterial)

  if (existingState) {
    if (existingState.sector !== sector) {
      throw new TypeError('Cada setor deve usar um material de solo independente.')
    }

    return existingState
  }

  const state = {
    sector,
    uniforms: {
      uMoisture: { value: 0 },
    },
  }
  const previousOnBeforeCompile = soilMaterial.onBeforeCompile
  const previousProgramCacheKey = soilMaterial.customProgramCacheKey

  soilShaderStates.set(soilMaterial, state)
  soilMaterial.color.copy(soilBaseColor)
  soilMaterial.roughness = DRY_ROUGHNESS
  soilMaterial.metalness = 0
  soilMaterial.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    previousOnBeforeCompile.call(this, shader, renderer)
    shader.uniforms.uMoisture = state.uniforms.uMoisture

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'common',
      `#include <common>
uniform float uMoisture;`,
    )
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'map_fragment',
      `#include <map_fragment>
diffuseColor.rgb *= mix(vec3(1.0), vec3(${(1 - MAXIMUM_DARKENING).toFixed(2)}), uMoisture);`,
    )
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'roughnessmap_fragment',
      `#include <roughnessmap_fragment>
roughnessFactor = ${DRY_ROUGHNESS.toFixed(2)} - ${ROUGHNESS_RANGE.toFixed(2)} * uMoisture;`,
    )
  }
  soilMaterial.customProgramCacheKey = function customProgramCacheKey() {
    return `${previousProgramCacheKey.call(this)}|${SOIL_SHADER_CACHE_KEY}`
  }
  soilMaterial.needsUpdate = true

  return state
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

  for (let index = 0; index < sectors.length; index += 1) {
    const sector = sectors[index]
    validateSector(sector)

    const material = sector.userData.soilMaterial
    for (let previousIndex = 0; previousIndex < index; previousIndex += 1) {
      if (sectors[previousIndex].userData.soilMaterial === material) {
        throw new TypeError('Cada setor deve usar um material de solo independente.')
      }
    }

    const existingState = soilShaderStates.get(material)
    if (existingState && existingState.sector !== sector) {
      throw new TypeError('Cada setor deve usar um material de solo independente.')
    }
  }

  for (const sector of sectors) {
    const state = initializeSoilMaterial(sector)
    state.uniforms.uMoisture.value = THREE.MathUtils.clamp(
      sector.userData.moisture,
      0,
      100,
    ) / 100
  }
}
