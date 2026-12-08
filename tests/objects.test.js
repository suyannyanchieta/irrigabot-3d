import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'

import {
  LETTUCE_LAYOUT,
  configurePBRMaterials,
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
