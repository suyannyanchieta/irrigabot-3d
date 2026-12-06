import * as THREE from 'three'

const DEFAULT_HEMISPHERE_POSITION = new THREE.Vector3(0, 1, 0)
const DEFAULT_DIRECTIONAL_POSITION = new THREE.Vector3(12, 20, 10)

function findLight(scene, isLightType) {
  let light

  scene.traverse((object) => {
    if (!light && isLightType(object)) {
      light = object
    }
  })

  return light
}

function getShadowBounds(scene, bounds) {
  if (bounds) {
    if (!bounds.isBox3 || bounds.isEmpty()) {
      throw new Error('Os limites de sombra devem ser uma THREE.Box3 não vazia.')
    }

    return bounds.clone()
  }

  const receiverBounds = new THREE.Box3()

  scene.traverse((object) => {
    if (object.isMesh && object.receiveShadow) {
      receiverBounds.expandByObject(object)
    }
  })

  if (receiverBounds.isEmpty()) {
    throw new Error(
      'Não foi possível determinar os limites de sombra: a cena não contém malhas com receiveShadow.',
    )
  }

  return receiverBounds
}

function getBoxCorners(bounds) {
  const corners = []

  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        corners.push(new THREE.Vector3(x, y, z))
      }
    }
  }

  return corners
}

function configureShadowCamera(scene, light, bounds) {
  const center = bounds.getCenter(new THREE.Vector3())

  if (!light.target.parent) {
    scene.add(light.target)
  }

  light.target.position.copy(light.target.parent.worldToLocal(center.clone()))
  scene.updateMatrixWorld(true)

  const shadowCamera = light.shadow.camera
  shadowCamera.position.copy(light.getWorldPosition(new THREE.Vector3()))
  shadowCamera.lookAt(light.target.getWorldPosition(new THREE.Vector3()))
  shadowCamera.updateMatrixWorld(true)

  const cameraBounds = new THREE.Box3()
  const depthBounds = new THREE.Box3()

  for (const corner of getBoxCorners(bounds)) {
    const cameraCorner = shadowCamera.worldToLocal(corner)
    cameraBounds.expandByPoint(cameraCorner)
    depthBounds.expandByPoint(cameraCorner)
  }

  const padding = Math.max(bounds.getSize(new THREE.Vector3()).length() * 0.02, 0.1)

  scene.traverse((object) => {
    if (object.isMesh && (object.castShadow || object.receiveShadow)) {
      const objectBounds = new THREE.Box3().setFromObject(object)

      for (const corner of getBoxCorners(objectBounds)) {
        const depth = shadowCamera.worldToLocal(corner).z
        depthBounds.min.z = Math.min(depthBounds.min.z, depth)
        depthBounds.max.z = Math.max(depthBounds.max.z, depth)
      }
    }
  })

  shadowCamera.left = cameraBounds.min.x - padding
  shadowCamera.right = cameraBounds.max.x + padding
  shadowCamera.top = cameraBounds.max.y + padding
  shadowCamera.bottom = cameraBounds.min.y - padding
  shadowCamera.near = Math.max(0.1, -depthBounds.max.z - padding)
  shadowCamera.far = Math.max(shadowCamera.near + 1, -depthBounds.min.z + padding)
  shadowCamera.updateProjectionMatrix()
}

/**
 * Configures the existing scene's ambient and directional lighting and shadow map.
 * Call this after adding the terrain and other shadow-receiving meshes to the scene.
 *
 * @param {THREE.Scene} scene Existing scene to configure; this function does not create one.
 * @param {THREE.WebGLRenderer} renderer Existing WebGL renderer to configure.
 * @param {object} [options] Optional light settings and explicit shadow bounds.
 * @param {THREE.ColorRepresentation} [options.hemisphereSkyColor=0xffffff] Hemisphere sky color.
 * @param {THREE.ColorRepresentation} [options.hemisphereGroundColor=0x6a573f] Hemisphere ground color.
 * @param {number} [options.hemisphereIntensity=2] Hemisphere light intensity.
 * @param {THREE.Vector3} [options.hemispherePosition=(0,1,0)] Hemisphere light local position.
 * @param {THREE.ColorRepresentation} [options.directionalColor=0xffffff] Directional light color.
 * @param {number} [options.directionalIntensity=2] Directional light intensity.
 * @param {THREE.Vector3} [options.directionalPosition=(12,20,10)] Directional light local position.
 * @param {THREE.Box3} [options.shadowBounds] Explicit world-space shadow bounds; by default the
 * union of the scene's shadow-receiving mesh bounds is used.
 * @param {number} [options.shadowBias=-0.0001] Depth bias used to reduce shadow acne.
 * @param {number} [options.shadowNormalBias=0.02] Normal bias used to reduce shadow acne.
 * @returns {{hemisphereLight: THREE.HemisphereLight, directionalLight: THREE.DirectionalLight}}
 * The configured lights, including any matching lights that were already in the scene.
 */
export function configureLighting(scene, renderer, options = {}) {
  const hemisphereLight = findLight(scene, (object) => object.isHemisphereLight)
    ?? new THREE.HemisphereLight()
  const directionalLight = findLight(scene, (object) => object.isDirectionalLight)
    ?? new THREE.DirectionalLight()

  if (!hemisphereLight.parent) {
    scene.add(hemisphereLight)
  }

  if (!directionalLight.parent) {
    scene.add(directionalLight)
  }

  hemisphereLight.color.set(options.hemisphereSkyColor ?? 0xffffff)
  hemisphereLight.groundColor.set(options.hemisphereGroundColor ?? 0x6a573f)
  hemisphereLight.intensity = options.hemisphereIntensity ?? 2
  hemisphereLight.position.copy(options.hemispherePosition ?? DEFAULT_HEMISPHERE_POSITION)

  directionalLight.color.set(options.directionalColor ?? 0xffffff)
  directionalLight.intensity = options.directionalIntensity ?? 2
  directionalLight.position.copy(options.directionalPosition ?? DEFAULT_DIRECTIONAL_POSITION)
  directionalLight.castShadow = true
  directionalLight.shadow.mapSize.set(2048, 2048)
  directionalLight.shadow.bias = options.shadowBias ?? -0.0001
  directionalLight.shadow.normalBias = options.shadowNormalBias ?? 0.02

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  scene.updateMatrixWorld(true)
  const shadowBounds = getShadowBounds(scene, options.shadowBounds)
  configureShadowCamera(scene, directionalLight, shadowBounds)

  return { hemisphereLight, directionalLight }
}
