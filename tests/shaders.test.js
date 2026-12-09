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

function compileSoilShader(sector) {
  const shader = {
    uniforms: {},
    fragmentShader: sector.userData.soilMaterial.isMeshPhysicalMaterial
      ? THREE.ShaderLib.physical.fragmentShader
      : THREE.ShaderLib.standard.fragmentShader,
  }

  sector.userData.soilMaterial.onBeforeCompile(shader, {})
  return shader
}

test('maps 0%, 25%, 50%, 75%, and 100% to normalized shader uniforms', () => {
  const sector = createSector(1, 0, 0x76563b)
  const material = sector.userData.soilMaterial
  const baseColor = sector.userData.soilBaseColor.clone()
  updateSoilMoistureEffects([sector])
  const shader = compileSoilShader(sector)

  for (const moisture of [0, 25, 50, 75, 100]) {
    sector.userData.moisture = moisture
    updateSoilMoistureEffects([sector])

    assert.equal(shader.uniforms.uMoisture.value, moisture / 100)
    assert.ok(material.color.equals(baseColor))
    assert.equal(material.roughness, 0.92)
    assert.equal(material.metalness, 0)
  }
})

test('injects texture-preserving soil tint and exact PBR roughness expressions', () => {
  const sector = createSector(1, 50, 0x76563b)
  updateSoilMoistureEffects([sector])

  const { fragmentShader } = compileSoilShader(sector)
  assert.match(fragmentShader, /diffuseColor\.rgb \*= mix\(vec3\(1\.0\), vec3\(0\.20\), soilLocalMoisture\);/)
  assert.match(fragmentShader, /roughnessFactor = 0\.92 - 0\.47 \* uMoisture;/)
  assert.equal((fragmentShader.match(/diffuseColor\.rgb \*= mix/g) ?? []).length, 1)
  assert.equal((fragmentShader.match(/roughnessFactor = 0\.92/g) ?? []).length, 1)
})

test('adds filtered multi-scale procedural relief and irregular moisture patches', () => {
  const sector = createSector(1, 70, 0x76563b)
  updateSoilMoistureEffects([sector])

  const { fragmentShader } = compileSoilShader(sector)
  assert.match(fragmentShader, /smoothstep\(0\.30, 0\.70, soilLocalMoisture\)/)
  assert.match(fragmentShader, /soilTextureContrast = mix\(1\.0, 1\.7,/)
  assert.match(fragmentShader, /soilPatchNoise = soilValueNoiseGradient\(vMapUv \* 2\.6\)\.x/)
  assert.match(fragmentShader, /soilLocalMoisture = clamp\(uMoisture \* \(0\.68 \+ 0\.64 \* soilPatchNoise\)/)
  assert.match(fragmentShader, /soilValueNoiseGradient\(uv \* 2\.0\)/)
  assert.match(fragmentShader, /soilValueNoiseGradient\(uv \* 9\.0\)/)
  assert.match(fragmentShader, /soilValueNoiseGradient\(uv \* 36\.0\)/)
  assert.match(fragmentShader, /soilTextureHeight = dot\(sampledDiffuseColor\.rgb/)
  assert.match(fragmentShader, /soilPixelFootprint = max\(fwidth/)
  assert.match(fragmentShader, /dFdx\(soilTextureHeight\)/)
  assert.match(fragmentShader, /normal = normalize\(/)
})

test('enables a restrained moisture-dependent clearcoat on physical soil materials', () => {
  const sector = createSector(1, 70, 0x76563b)
  const soilMaterial = new THREE.MeshPhysicalMaterial({
    color: sector.userData.soilBaseColor,
    map: sector.userData.soilMaterial.map,
  })
  sector.userData.soilMaterial = soilMaterial
  sector.userData.soilBaseColor = soilMaterial.color.clone()
  assert.ok(soilMaterial instanceof THREE.MeshPhysicalMaterial)

  updateSoilMoistureEffects([sector])

  const { fragmentShader } = compileSoilShader(sector)
  assert.equal(soilMaterial.clearcoat, 0.16)
  assert.equal(soilMaterial.clearcoatRoughness, 0.78)
  assert.match(fragmentShader, /material\.clearcoat \*= soilWetClearcoat;/)
  assert.match(fragmentShader, /material\.clearcoatRoughness = mix\(\s*0\.78,\s*0\.52,/)
})

test('clamps moisture below zero and above 100% without changing sector state', () => {
  const sector = createSector(1, -25, 0x76563b)
  updateSoilMoistureEffects([sector])
  const shader = compileSoilShader(sector)
  assert.equal(shader.uniforms.uMoisture.value, 0)
  assert.equal(sector.userData.moisture, -25)

  sector.userData.moisture = 125
  updateSoilMoistureEffects([sector])
  assert.equal(shader.uniforms.uMoisture.value, 1)
  assert.equal(sector.userData.moisture, 125)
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

test('keeps four sectors, their colors, textures, and uniforms independent', () => {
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
  const shaders = sectors.map(compileSoilShader)

  assert.equal(new Set(materials).size, 4)
  assert.equal(new Set(shaders.map((shader) => shader.uniforms.uMoisture)).size, 4)
  sectors.forEach((sector, index) => {
    assert.strictEqual(sector.userData.soilMaterial, materials[index])
    assert.strictEqual(sector.userData.soilMaterial.map, maps[index])
    assert.ok(sector.userData.soilMaterial.color.equals(baseColors[index]))
    assert.equal(shaders[index].uniforms.uMoisture.value, moistureValues[index] / 100)
    assert.equal(sector.userData.soilMaterial.metalness, 0)
  })
  assert.deepEqual(sectors.map((sector) => sector.userData.moisture), moistureValues)
})

test('rejects shared soil materials before initializing any sector', () => {
  const first = createSector(1, 25, 0x76563b)
  const second = createSector(2, 75, 0x705238)
  second.userData.soilMaterial = first.userData.soilMaterial
  const material = first.userData.soilMaterial
  const version = material.version

  assert.throws(() => updateSoilMoistureEffects([first, second]), /material de solo independente/)
  assert.equal(material.version, version)
})

test('preserves existing material compile hooks and cache keys', () => {
  const sector = createSector(1, 50, 0x76563b)
  const material = sector.userData.soilMaterial
  let previousCompileCount = 0
  material.onBeforeCompile = () => { previousCompileCount += 1 }
  material.customProgramCacheKey = () => 'existing-material-key'

  updateSoilMoistureEffects([sector])
  const shader = compileSoilShader(sector)

  assert.equal(previousCompileCount, 1)
  assert.match(material.customProgramCacheKey(), /^existing-material-key\|soil-moisture-glsl-v1$/)
  assert.equal(shader.uniforms.uMoisture.value, 0.5)
})

test('updates existing uniforms and recompiles idempotently without rewrapping material', () => {
  const sector = createSector(1, 100, 0x76563b)
  const material = sector.userData.soilMaterial

  updateSoilMoistureEffects([sector])
  const onBeforeCompile = material.onBeforeCompile
  const cacheKey = material.customProgramCacheKey()
  const version = material.version
  const firstShader = compileSoilShader(sector)

  sector.userData.moisture = 35
  updateSoilMoistureEffects([sector])
  assert.equal(firstShader.uniforms.uMoisture.value, 0.35)
  assert.strictEqual(material.onBeforeCompile, onBeforeCompile)
  assert.equal(material.customProgramCacheKey(), cacheKey)
  assert.equal(material.version, version)

  const recompiledShader = compileSoilShader(sector)
  assert.equal(recompiledShader.uniforms.uMoisture.value, 0.35)
  assert.strictEqual(
    recompiledShader.uniforms.uMoisture,
    firstShader.uniforms.uMoisture,
  )
  assert.equal(recompiledShader.uniforms.uMoisture.value, firstShader.uniforms.uMoisture.value)
})

test('restores legacy darkened material values before applying moisture in the shader', () => {
  const sector = createSector(1, 100, 0x76563b)
  const { soilMaterial, soilBaseColor } = sector.userData
  soilMaterial.color.multiplyScalar(0.2)
  soilMaterial.roughness = 0.38

  updateSoilMoistureEffects([sector])

  assert.ok(soilMaterial.color.equals(soilBaseColor))
  assert.equal(soilMaterial.roughness, 0.92)
  assert.match(compileSoilShader(sector).fragmentShader, /vec3\(0\.20\)/)
})
