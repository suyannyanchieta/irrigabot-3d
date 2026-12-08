import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'

import {
  LETTUCE_LAYOUT,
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
