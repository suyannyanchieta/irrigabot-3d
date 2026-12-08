import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const SOIL_TEXTURE_URL = new URL('./assets/agricultural-soil.svg', import.meta.url).href
const LETTUCE_PLANT_TARGET_SIZE = 0.58

export const LETTUCE_LAYOUT = Object.freeze([
  Object.freeze([-2.1, -1.95, 0.92]),
  Object.freeze([0, -2.2, 1.04]),
  Object.freeze([2.1, -1.95, 0.96]),
  Object.freeze([-2.2, 0, 1.08]),
  Object.freeze([2.2, 0, 0.94]),
  Object.freeze([-2.1, 1.95, 1]),
  Object.freeze([0, 2.2, 0.96]),
  Object.freeze([2.1, 1.95, 1.06]),
])

export function normalizeModel(root, options = {}) {
  if (!(root instanceof THREE.Object3D)) {
    throw new TypeError('O modelo deve ser um THREE.Object3D.')
  }

  const targetSize = options.targetSize ?? LETTUCE_PLANT_TARGET_SIZE
  const groundHeight = options.groundHeight ?? 0.15
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const largestDimension = Math.max(size.x, size.y, size.z)

  if (largestDimension > 0) {
    root.scale.setScalar(targetSize / largestDimension)
  }

  root.updateMatrixWorld(true)
  const normalizedBounds = new THREE.Box3().setFromObject(root)
  root.position.x -= normalizedBounds.getCenter(new THREE.Vector3()).x
  root.position.z -= normalizedBounds.getCenter(new THREE.Vector3()).z
  root.position.y -= normalizedBounds.min.y
  root.position.y += groundHeight
}

function loadSoilTexture() {
  const texture = new THREE.TextureLoader().load(
    SOIL_TEXTURE_URL,
    undefined,
    undefined,
    (error) => console.error('Não foi possível carregar a textura de solo agrícola.', error),
  )

  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(3, 3)
  texture.anisotropy = 4
  texture.name = 'agricultural_soil_tileable'

  return texture
}

function configurePlantForPerformance(root) {
  root.traverse((object) => {
    if (!object.isMesh) return

    object.castShadow = false
    object.receiveShadow = true
    object.frustumCulled = true

    if (object.geometry?.attributes?.position) {
      object.geometry.computeBoundingBox()
      object.geometry.computeBoundingSphere()
    }

    if (object.material) {
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material]

      for (const material of materials) {
        material.side = THREE.DoubleSide
      }
    }
  })
}

export function getPlantPerformanceStats(root) {
  if (!(root instanceof THREE.Object3D)) {
    throw new TypeError('A planta deve ser um THREE.Object3D.')
  }

  const geometries = new Set()
  let meshCount = 0

  root.traverse((object) => {
    if (!object.isMesh) return

    meshCount += 1
    geometries.add(object.geometry)
  })

  let triangleCount = 0
  for (const geometry of geometries) {
    if (geometry.index) {
      triangleCount += geometry.index.count / 3
    } else if (geometry.attributes.position) {
      triangleCount += geometry.attributes.position.count / 3
    }
  }

  return {
    meshCount,
    geometryCount: geometries.size,
    triangleCount: Math.round(triangleCount),
  }
}

export function createFarm(scene) {
  if (!(scene instanceof THREE.Scene)) {
    throw new TypeError('A fazenda deve ser criada em uma THREE.Scene.')
  }

  const farm = new THREE.Group()
  farm.name = 'farm_model'

  const terrainGroup = new THREE.Group()
  terrainGroup.name = 'terrain'

  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x7a5a3c,
    roughness: 0.92,
    metalness: 0,
  })

  const terrainGeometry = new THREE.BoxGeometry(26, 0.4, 20)
  const terrain = new THREE.Mesh(terrainGeometry, groundMaterial)

  terrain.name = 'agricultural_terrain'
  terrain.position.y = -0.2
  terrain.receiveShadow = true
  terrainGroup.add(terrain)
  farm.add(terrainGroup)

  const sectorsGroup = new THREE.Group()
  sectorsGroup.name = 'planting_sectors'
  farm.add(sectorsGroup)
  scene.add(farm)

  const soilTexture = loadSoilTexture()
  const positions = [
    [-0.5, -4.5],
    [7.5, -4.5],
    [-0.5, 4.5],
    [7.5, 4.5],
  ]
  const sectorTints = [0x76563b, 0x705238, 0x78583c, 0x72543a]
  const sectors = []

  positions.forEach(([x, z], index) => {
    const sector = new THREE.Group()
    sector.name = `sector_${index + 1}`
    sector.position.set(x, 0, z)

    const soilGroup = new THREE.Group()
    soilGroup.name = `soil_sector_${index + 1}`

    const vegetationGroup = new THREE.Group()
    vegetationGroup.name = `vegetation_sector_${index + 1}`

    const soilMaterial = new THREE.MeshPhysicalMaterial({
      color: sectorTints[index],
      map: soilTexture,
      roughness: 0.96,
      metalness: 0,
      clearcoat: 0,
      clearcoatRoughness: 1,
    })

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.15, 7),
      soilMaterial,
    )

    soil.name = `soil_${index + 1}`
    soil.position.y = 0.075
    soil.receiveShadow = true
    soil.castShadow = false
    soilGroup.add(soil)

    sector.add(soilGroup)
    sector.add(vegetationGroup)

    sector.userData = {
      sectorId: index + 1,
      isIrrigating: false,
      moisture: 35,
      sprinklerHead: null,
      particleSystem: null,
      soilMaterial,
      soilBaseColor: soilMaterial.color.clone(),
      lettucePlants: [],
      soilGroup,
      vegetationGroup,
    }

    sectorsGroup.add(sector)
    sectors.push(sector)
  })

  const loader = new GLTFLoader()
  loader.load(
    '/models/lettuce-plant.glb',
    (gltf) => {
      const template = gltf.scene
      template.name = 'lettuce_plant_template'
      normalizeModel(template)
      configurePBRMaterials(template)
      configurePlantForPerformance(template)

      sectors.forEach((sector) => {
        const plants = new THREE.Group()
        plants.name = `lettuce_plants_sector_${sector.userData.sectorId}`

        LETTUCE_LAYOUT.forEach(([localX, localZ, scaleVariation], plantIndex) => {
          const lettuce = template.clone(true)
          lettuce.name = `lettuce_${sector.userData.sectorId}_${plantIndex + 1}`
          lettuce.position.x += localX
          lettuce.position.z += localZ
          lettuce.scale.multiplyScalar(scaleVariation)
          lettuce.rotation.y = (plantIndex % 4) * (Math.PI / 2)
            + (plantIndex % 2) * 0.18
            + sector.userData.sectorId * 0.07
          plants.add(lettuce)
        })

        sector.userData.vegetationGroup.add(plants)
        sector.userData.lettucePlants = plants
        sector.userData.lettucePlantStats = getPlantPerformanceStats(template)
      })
    },
    undefined,
    (error) => {
      console.error('Não foi possível carregar public/models/lettuce-plant.glb.', error)
    },
  )

  return { farm, terrainGroup, sectorsGroup, terrain, sectors }
}

export function configurePBRMaterials(root) {
  if (!(root instanceof THREE.Object3D)) {
    throw new TypeError('Os materiais PBR devem pertencer a um THREE.Object3D.')
  }

  root.traverse((object) => {
    if (!object.isMesh) return

    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material]

    for (const material of materials) {
      if (!material) continue

      if (material.isMeshStandardMaterial || material.isMeshPhysicalMaterial) {
        material.roughness = Number.isFinite(material.roughness) ? material.roughness : 0.8
        material.metalness = Number.isFinite(material.metalness) ? material.metalness : 0
        material.envMapIntensity = Number.isFinite(material.envMapIntensity)
          ? material.envMapIntensity
          : 1
      }

      if (material.map) {
        material.map.colorSpace = THREE.SRGBColorSpace
        material.map.anisotropy = 4
      }

      material.needsUpdate = true
    }
  })
}
