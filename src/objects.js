import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const SOIL_TEXTURE_SIZE = 384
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

function createSeededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function configureRepeatableTexture(texture, name, repeat = 4) {
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat, repeat)
  texture.anisotropy = 8
  texture.name = name
  return texture
}

function createSoilPBRTextures() {
  const size = SOIL_TEXTURE_SIZE
  const random = createSeededRandom(0x5a17a1)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', { alpha: false })
  const image = context.createImageData(size, size)
  const height = new Float32Array(size * size)

  const valueNoise = (x, y, scale) => {
    const gx = x / scale
    const gy = y / scale
    const ix = Math.floor(gx)
    const iy = Math.floor(gy)
    const fx = gx - ix
    const fy = gy - iy
    const smoothX = fx * fx * (3 - 2 * fx)
    const smoothY = fy * fy * (3 - 2 * fy)

    const hash = (px, py) => {
      let n = (px * 374761393 + py * 668265263) ^ 0x5a17a1
      n = (n ^ (n >> 13)) * 1274126177
      return ((n ^ (n >> 16)) >>> 0) / 4294967295
    }

    const a = hash(ix, iy)
    const b = hash(ix + 1, iy)
    const c = hash(ix, iy + 1)
    const d = hash(ix + 1, iy + 1)
    const top = a + (b - a) * smoothX
    const bottom = c + (d - c) * smoothX
    return top + (bottom - top) * smoothY
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x
      const coarse = valueNoise(x, y, 46)
      const medium = valueNoise(x + 31, y - 17, 13)
      const fine = valueNoise(x - 57, y + 29, 3.5)
      const grain = random() * 0.16
      const h = coarse * 0.48 + medium * 0.34 + fine * 0.18 + grain * 0.12
      height[index] = h

      const pixel = index * 4
      const mottling = (coarse - 0.5) * 24 + (medium - 0.5) * 12
      const particle = random() > 0.985 ? random() * 55 : 0
      image.data[pixel] = Math.max(0, Math.min(255, 158 + mottling + particle))
      image.data[pixel + 1] = Math.max(0, Math.min(255, 128 + mottling * 0.78 + particle * 0.45))
      image.data[pixel + 2] = Math.max(0, Math.min(255, 91 + mottling * 0.48 + particle * 0.25))
      image.data[pixel + 3] = 255
    }
  }

  context.putImageData(image, 0, 0)
  const map = configureRepeatableTexture(new THREE.CanvasTexture(canvas), 'agricultural_soil_albedo', 4)
  map.colorSpace = THREE.SRGBColorSpace

  const normalCanvas = document.createElement('canvas')
  normalCanvas.width = size
  normalCanvas.height = size
  const normalContext = normalCanvas.getContext('2d', { alpha: false })
  const normalImage = normalContext.createImageData(size, size)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const left = height[y * size + Math.max(0, x - 1)]
      const right = height[y * size + Math.min(size - 1, x + 1)]
      const up = height[Math.max(0, y - 1) * size + x]
      const down = height[Math.min(size - 1, y + 1) * size + x]
      const dx = (left - right) * 4.5
      const dy = (up - down) * 4.5
      const normal = new THREE.Vector3(dx, dy, 1).normalize()
      const pixel = (y * size + x) * 4
      normalImage.data[pixel] = Math.round((normal.x * 0.5 + 0.5) * 255)
      normalImage.data[pixel + 1] = Math.round((normal.y * 0.5 + 0.5) * 255)
      normalImage.data[pixel + 2] = Math.round((normal.z * 0.5 + 0.5) * 255)
      normalImage.data[pixel + 3] = 255
    }
  }

  normalContext.putImageData(normalImage, 0, 0)
  const normalMap = configureRepeatableTexture(new THREE.CanvasTexture(normalCanvas), 'agricultural_soil_normal', 4)

  const roughnessCanvas = document.createElement('canvas')
  roughnessCanvas.width = size
  roughnessCanvas.height = size
  const roughnessContext = roughnessCanvas.getContext('2d', { alpha: false })
  const roughnessImage = roughnessContext.createImageData(size, size)

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x
      const variation = height[index] * 32 + random() * 10
      const roughness = Math.max(150, Math.min(245, 215 + variation))
      const pixel = index * 4
      roughnessImage.data[pixel] = roughness
      roughnessImage.data[pixel + 1] = roughness
      roughnessImage.data[pixel + 2] = roughness
      roughnessImage.data[pixel + 3] = 255
    }
  }

  roughnessContext.putImageData(roughnessImage, 0, 0)
  const roughnessMap = configureRepeatableTexture(new THREE.CanvasTexture(roughnessCanvas), 'agricultural_soil_roughness', 4)

  return { map, normalMap, roughnessMap }
}

function loadSoilTexture() {
  const textures = createSoilPBRTextures()

  textures.normalMap.wrapS = THREE.RepeatWrapping
  textures.normalMap.wrapT = THREE.RepeatWrapping
  textures.normalMap.repeat.set(4, 4)

  return textures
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

  const groundMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x806b55,
    map: null,
    normalMap: null,
    roughnessMap: null,
    roughness: 0.94,
    metalness: 0,
    normalScale: new THREE.Vector2(0.28, 0.28),
    bumpScale: 0.08,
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

  const soilTextures = loadSoilTexture()
  groundMaterial.map = soilTextures.map
  groundMaterial.normalMap = soilTextures.normalMap
  groundMaterial.roughnessMap = soilTextures.roughnessMap
  groundMaterial.needsUpdate = true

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
      map: soilTextures.map,
      normalMap: soilTextures.normalMap,
      roughnessMap: soilTextures.roughnessMap,
      bumpMap: soilTextures.normalMap,
      bumpScale: 0.06,
      roughness: 0.96,
      metalness: 0,
      clearcoat: 0,
      clearcoatRoughness: 1,
      normalScale: new THREE.Vector2(0.38, 0.38),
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
