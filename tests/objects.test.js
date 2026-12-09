import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'

import {
  LETTUCE_LAYOUT,
  configurePBRMaterials,
  createSectorSoilGeometry,
  getPlantPerformanceStats,
  normalizeModel,
} from '../src/objects.js'

test('normalizes a plant to the target size and ground height', () => {
  const plant = new THREE.Group()
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(2, 4, 1),
    new THREE.MeshStandardMaterial(),
  )
  plant.add(mesh)

  normalizeModel(plant)

  plant.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(plant)
  const size = bounds.getSize(new THREE.Vector3())

  assert.ok(Math.abs(Math.max(size.x, size.y, size.z) - 0.58) < 1e-10)
  assert.ok(Math.abs(bounds.min.y - 0.15) < 1e-10)
})

test('keeps every lettuce layout point inside a 7x7 sector', () => {
  assert.equal(LETTUCE_LAYOUT.length, 8)

  for (const [localX, localZ, scaleVariation] of LETTUCE_LAYOUT) {
    assert.ok(Math.abs(localX) <= 3.5)
    assert.ok(Math.abs(localZ) <= 3.5)
    assert.ok(scaleVariation >= 0.92)
    assert.ok(scaleVariation <= 1.08)
  }
})

test('configures PBR material maps and defaults', () => {
  const texture = new THREE.Texture()
  texture.name = 'pbr-albedo'

  const material = new THREE.MeshPhysicalMaterial({ map: texture })
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material))

  configurePBRMaterials(root)

  assert.equal(texture.colorSpace, THREE.SRGBColorSpace)
  assert.equal(texture.anisotropy, 4)
  assert.equal(material.envMapIntensity, 1)
  assert.equal(material.metalness, 0)
})

test('normalizes a model with custom target size and ground height', () => {
  const model = new THREE.Mesh(
    new THREE.BoxGeometry(10, 2, 4),
    new THREE.MeshStandardMaterial(),
  )

  normalizeModel(model, { targetSize: 2, groundHeight: 0.5 })

  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const size = bounds.getSize(new THREE.Vector3())
  assert.ok(Math.abs(Math.max(size.x, size.y, size.z) - 2) < 1e-10)
  assert.ok(Math.abs(bounds.min.y - 0.5) < 1e-10)
})

test('reports unique geometry and triangle counts for performance diagnostics', () => {
  const plant = new THREE.Group()
  const sharedGeometry = new THREE.BoxGeometry(1, 1, 1)
  plant.add(
    new THREE.Mesh(sharedGeometry, new THREE.MeshStandardMaterial()),
    new THREE.Mesh(sharedGeometry, new THREE.MeshStandardMaterial()),
  )

  const stats = getPlantPerformanceStats(plant)

  assert.equal(stats.meshCount, 2)
  assert.equal(stats.geometryCount, 1)
  assert.equal(stats.triangleCount, 12)
})

test('creates sector soil geometry with correct dimensions and UV coordinates', () => {
  const geometry = createSectorSoilGeometry()

  assert.equal(geometry.type, 'BufferGeometry')
  assert.ok(geometry.attributes.position.array.every((value) => Math.abs(value) <= 3.5))
  assert.ok(geometry.attributes.uv.array.every((value) => value >= 0 && value <= 1))
})

test('creates a 7x7 rounded sector with exact 0.15 height and tapered sides', () => {
  const geometry = createSectorSoilGeometry()
  geometry.computeBoundingBox()

  const bounds = geometry.boundingBox
  const size = bounds.getSize(new THREE.Vector3())

  assert.ok(Math.abs(size.x - 7) < 1e-6)
  assert.ok(Math.abs(size.y - 0.15) < 1e-6)
  assert.ok(Math.abs(size.z - 7) < 1e-6)
  assert.ok(Math.abs(bounds.min.y) < 1e-6)
  assert.ok(Math.abs(bounds.max.y - 0.15) < 1e-6)

  const position = geometry.getAttribute('position')
  let topMaxHalfSize = 0
  let bottomMaxHalfSize = 0
  let hasRoundedTopCorner = false

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i)
    const z = position.getZ(i)
    const y = position.getY(i)

    if (Math.abs(y - 0.15) < 1e-6) {
      topMaxHalfSize = Math.max(topMaxHalfSize, Math.abs(x), Math.abs(z))
      if (Math.abs(Math.abs(x) - 3.5) < 1e-6
        && Math.abs(Math.abs(z) - 3.5) < 1e-6) {
        hasRoundedTopCorner = true
      }
    }

    if (Math.abs(y) < 1e-6) {
      bottomMaxHalfSize = Math.max(bottomMaxHalfSize, Math.abs(x), Math.abs(z))
    }
  }

  assert.equal(hasRoundedTopCorner, false)
  assert.ok(topMaxHalfSize < bottomMaxHalfSize)
  assert.ok(Math.abs(bottomMaxHalfSize - 3.5) < 1e-6)
  assert.ok(Math.abs(topMaxHalfSize - 3.38) < 1e-6)
})

test('maps the rounded sector top with planar UV coordinates', () => {
  const geometry = createSectorSoilGeometry()
  const position = geometry.getAttribute('position')
  const uv = geometry.getAttribute('uv')

  for (let i = 0; i < position.count; i += 1) {
    if (Math.abs(position.getY(i) - 0.15) < 1e-6) {
      const expectedU = (position.getX(i) + 3.38) / 6.76
      const expectedV = (position.getZ(i) + 3.38) / 6.76
      assert.ok(Math.abs(uv.getX(i) - expectedU) < 1e-6)
      assert.ok(Math.abs(uv.getY(i) - expectedV) < 1e-6)
    }
  }
})
