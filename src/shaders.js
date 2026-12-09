import * as THREE from 'three'

const DRY_ROUGHNESS = 0.92
const ROUGHNESS_RANGE = 0.47
const MAXIMUM_DARKENING = 0.80
const MAXIMUM_TEXTURE_CONTRAST = 1.7
const DRY_BUMP_STRENGTH = 0.75
const WET_BUMP_STRENGTH = 0.55
const WET_CLEARCOAT = 0.16
const DRY_CLEARCOAT_ROUGHNESS = 0.78
const WET_CLEARCOAT_ROUGHNESS = 0.52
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
  if (soilMaterial.isMeshPhysicalMaterial) {
    soilMaterial.clearcoat = WET_CLEARCOAT
    soilMaterial.clearcoatRoughness = DRY_CLEARCOAT_ROUGHNESS
  }
  soilMaterial.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    previousOnBeforeCompile.call(this, shader, renderer)
    shader.uniforms.uMoisture = state.uniforms.uMoisture

    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'common',
      `#include <common>
uniform float uMoisture;
float soilHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
vec3 soilValueNoiseGradient(vec2 p) {
  vec2 cell = floor(p);
  vec2 blend = fract(p);
  vec2 smoothBlend = blend * blend * (3.0 - 2.0 * blend);
  vec2 blendGradient = 6.0 * blend * (1.0 - blend);
  float lowerLeft = soilHash(cell);
  float lowerRight = soilHash(cell + vec2(1.0, 0.0));
  float upperLeft = soilHash(cell + vec2(0.0, 1.0));
  float upperRight = soilHash(cell + vec2(1.0, 1.0));
  float lower = mix(lowerLeft, lowerRight, smoothBlend.x);
  float upper = mix(upperLeft, upperRight, smoothBlend.x);
  float noise = mix(lower, upper, smoothBlend.y);
  float derivativeX = mix(lowerRight - lowerLeft, upperRight - upperLeft, smoothBlend.y)
    * blendGradient.x;
  float derivativeY = (upper - lower) * blendGradient.y;
  return vec3(noise, derivativeX, derivativeY);
}
vec3 soilProceduralRelief(vec2 uv, float pixelFootprint) {
  vec3 coarse = soilValueNoiseGradient(uv * 2.0);
  vec3 grain = soilValueNoiseGradient(uv * 9.0);
  vec3 fine = soilValueNoiseGradient(uv * 36.0);
  float coarseVisibility = 1.0 - smoothstep(0.30, 0.85, pixelFootprint * 2.0);
  float grainVisibility = 1.0 - smoothstep(0.30, 0.85, pixelFootprint * 9.0);
  float fineVisibility = 1.0 - smoothstep(0.30, 0.85, pixelFootprint * 36.0);
  float coarseWeight = 0.65 * coarseVisibility;
  float grainWeight = 0.38 * grainVisibility;
  float fineWeight = 0.20 * fineVisibility;
  return vec3(
    (coarse.x - 0.5) * coarseWeight
      + (grain.x - 0.5) * grainWeight
      + (fine.x - 0.5) * fineWeight,
    coarse.y * 2.0 * coarseWeight
      + grain.y * 9.0 * grainWeight
      + fine.y * 36.0 * fineWeight,
    coarse.z * 2.0 * coarseWeight
      + grain.z * 9.0 * grainWeight
      + fine.z * 36.0 * fineWeight
  );
}`,
    )
    const wetDetail = 'smoothstep(0.30, 0.70, soilLocalMoisture)'
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'map_fragment',
      `float soilLocalMoisture = uMoisture;
#ifdef USE_MAP
float soilPatchNoise = soilValueNoiseGradient(vMapUv * 2.6).x;
soilLocalMoisture = clamp(uMoisture * (0.68 + 0.64 * soilPatchNoise), 0.0, 1.0);
#include <map_fragment>
float soilTextureContrast = mix(1.0, ${MAXIMUM_TEXTURE_CONTRAST.toFixed(1)}, ${wetDetail});
vec3 soilContrastedTexture = clamp(
  (sampledDiffuseColor.rgb - vec3(0.5)) * soilTextureContrast + vec3(0.5),
  vec3(0.0),
  vec3(1.0)
);
diffuseColor.rgb *= soilContrastedTexture / max(sampledDiffuseColor.rgb, vec3(0.0001));
#endif
float soilWetness = ${wetDetail};
diffuseColor.rgb *= mix(vec3(1.0), vec3(${(1 - MAXIMUM_DARKENING).toFixed(2)}), soilLocalMoisture);`,
    )
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'roughnessmap_fragment',
      `#include <roughnessmap_fragment>
roughnessFactor = ${DRY_ROUGHNESS.toFixed(2)} - ${ROUGHNESS_RANGE.toFixed(2)} * uMoisture;`,
    )
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'normal_fragment_maps',
      `#include <normal_fragment_maps>
#ifdef USE_MAP
float soilTextureHeight = dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
vec2 soilUvDx = dFdx(vMapUv);
vec2 soilUvDy = dFdy(vMapUv);
float soilPixelFootprint = max(fwidth(vMapUv.x), fwidth(vMapUv.y));
vec3 soilRelief = soilProceduralRelief(vMapUv, soilPixelFootprint);
vec2 soilHeightGradient = vec2(
  dFdx(soilTextureHeight) * 0.35 + dot(soilRelief.yz, soilUvDx),
  dFdy(soilTextureHeight) * 0.35 + dot(soilRelief.yz, soilUvDy)
);
vec3 soilPosition = -vViewPosition;
vec3 soilPositionDx = normalize(dFdx(soilPosition));
vec3 soilPositionDy = normalize(dFdy(soilPosition));
vec3 soilBumpR1 = cross(soilPositionDy, normal);
vec3 soilBumpR2 = cross(normal, soilPositionDx);
float soilBumpDeterminant = dot(soilPositionDx, soilBumpR1);
vec3 soilBumpGradient = sign(soilBumpDeterminant)
  * (soilHeightGradient.x * soilBumpR1 + soilHeightGradient.y * soilBumpR2);
float soilBumpStrength = mix(${DRY_BUMP_STRENGTH.toFixed(2)}, ${WET_BUMP_STRENGTH.toFixed(2)}, soilLocalMoisture);
normal = normalize(
  max(abs(soilBumpDeterminant), 0.0001) * normal - soilBumpGradient * soilBumpStrength
);
#endif`,
    )
    shader.fragmentShader = replaceShaderChunk(
      shader.fragmentShader,
      'lights_physical_fragment',
      `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
float soilWetClearcoat = soilWetness;
material.clearcoat *= soilWetClearcoat;
material.clearcoatRoughness = mix(
  ${DRY_CLEARCOAT_ROUGHNESS.toFixed(2)},
  ${WET_CLEARCOAT_ROUGHNESS.toFixed(2)},
  soilWetClearcoat
);
#endif`,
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
