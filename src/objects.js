import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const SECTOR_WIDTH = 7
const SECTOR_HEIGHT = 0.15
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

function createSoilPBRTextures(options = {}) {
  const size = SOIL_TEXTURE_SIZE
  const seed = options.seed ?? 0x5a17a1
  const baseColor = options.baseColor ?? [158, 128, 91]
  const textureSuffix = options.nameSuffix ?? 'primary'
  const textureRepeat = options.repeat ?? 4
  const random = createSeededRandom(seed)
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
      let n = (px * 374761393 + py * 668265263) ^ seed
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
      image.data[pixel] = Math.max(0, Math.min(255, baseColor[0] + mottling + particle))
      image.data[pixel + 1] = Math.max(0, Math.min(255, baseColor[1] + mottling * 0.78 + particle * 0.45))
      image.data[pixel + 2] = Math.max(0, Math.min(255, baseColor[2] + mottling * 0.48 + particle * 0.25))
      image.data[pixel + 3] = 255
    }
  }

  context.putImageData(image, 0, 0)
  const map = configureRepeatableTexture(new THREE.CanvasTexture(canvas), `agricultural_soil_albedo_${textureSuffix}`, textureRepeat)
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
  const normalMap = configureRepeatableTexture(new THREE.CanvasTexture(normalCanvas), `agricultural_soil_normal_${textureSuffix}`, textureRepeat)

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
  const roughnessMap = configureRepeatableTexture(new THREE.CanvasTexture(roughnessCanvas), `agricultural_soil_roughness_${textureSuffix}`, textureRepeat)

  return { map, normalMap, roughnessMap }
}

function loadSoilTexture(options = {}) {
  const textures = createSoilPBRTextures(options)

  textures.normalMap.wrapS = THREE.RepeatWrapping
  textures.normalMap.wrapT = THREE.RepeatWrapping
  textures.normalMap.repeat.copy(textures.map.repeat)

  textures.roughnessMap.wrapS = THREE.RepeatWrapping
  textures.roughnessMap.wrapT = THREE.RepeatWrapping
  textures.roughnessMap.repeat.copy(textures.map.repeat)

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

  const primarySoilTextures = loadSoilTexture({
    seed: 0x5a17a1,
    baseColor: [158, 128, 91],
    nameSuffix: 'primary',
    repeat: 5,
  })

  const sideMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x69533f,
    map: primarySoilTextures.map,
    normalMap: primarySoilTextures.normalMap,
    roughnessMap: primarySoilTextures.roughnessMap,
    roughness: 1,
    metalness: 0,
    normalScale: new THREE.Vector2(0.22, 0.22),
  })

  const groundMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x806b55,
    map: primarySoilTextures.map,
    normalMap: primarySoilTextures.normalMap,
    roughnessMap: primarySoilTextures.roughnessMap,
    roughness: 0.98,
    metalness: 0,
    normalScale: new THREE.Vector2(0.32, 0.32),
  })

  const terrainShape = new THREE.Shape()
  const perimeter = [
    [-13.0, -9.72], [-10.8, -9.92], [-8.1, -9.78], [-5.3, -9.94],
    [-2.1, -9.82], [1.0, -9.96], [4.2, -9.81], [7.0, -9.93],
    [10.2, -9.76], [12.82, -9.58], [13.0, -6.8], [12.88, -3.7],
    [13.05, -0.4], [12.82, 2.7], [12.96, 5.9], [12.72, 9.62],
    [9.9, 9.82], [7.0, 9.68], [4.0, 9.88], [1.2, 9.74],
    [-1.8, 9.92], [-4.8, 9.76], [-7.7, 9.88], [-10.5, 9.70],
    [-12.86, 9.48], [-13.04, 6.7], [-12.88, 3.6], [-13.0, 0.2],
    [-12.82, -3.2], [-13.08, -6.2],
  ]
  perimeter.forEach(([x, z], index) => {
    if (index === 0) terrainShape.moveTo(x, z)
    else terrainShape.lineTo(x, z)
  })
  terrainShape.closePath()

  const terrainGeometry = new THREE.ExtrudeGeometry(terrainShape, {
    depth: 0.42,
    bevelEnabled: false,
    curveSegments: 1,
  })
  terrainGeometry.rotateX(Math.PI / 2)
  const terrain = new THREE.Mesh(terrainGeometry, [groundMaterial, sideMaterial])

  terrain.name = 'agricultural_terrain'
  terrain.position.y = 0.0
  terrain.receiveShadow = true
  terrain.castShadow = true
  terrainGroup.add(terrain)
  farm.add(terrainGroup)

  const sectorsGroup = new THREE.Group()
  sectorsGroup.name = 'planting_sectors'
  farm.add(sectorsGroup)
  scene.add(farm)

  const soilTextures = primarySoilTextures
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
      createSectorSoilGeometry(),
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

  const vegetationPatchMaterial = new THREE.MeshStandardMaterial({
    color: 0x557b3d,
    roughness: 0.9,
    metalness: 0,
  })
  const vegetationPatchAccentMaterial = new THREE.MeshStandardMaterial({
    color: 0x6f9049,
    roughness: 0.88,
    metalness: 0,
  })

  const groundVegetation = new THREE.Group()
  groundVegetation.name = 'natural_ground_vegetation'
  const patchPositions = [
    [-11.2, -7.7], [-8.8, -7.9], [-11.5, -4.2], [-9.7, 6.9],
    [-11.4, 7.8], [-6.8, 7.9], [-6.4, -8.0], [10.8, -7.9],
    [11.3, -4.8], [10.9, 4.9], [11.5, 7.7], [8.8, 8.8],
    [12.0, 0.8], [-12.0, 0.4], [5.8, 9.1], [3.8, -9.1],
  ]

  patchPositions.forEach(([x, z], patchIndex) => {
    const patch = new THREE.Group()
    patch.name = `ground_vegetation_patch_${patchIndex + 1}`

    for (let bladeIndex = 0; bladeIndex < 4; bladeIndex += 1) {
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.09, 0.28 + (bladeIndex % 2) * 0.08, 5),
        bladeIndex % 2 === 0 ? vegetationPatchMaterial : vegetationPatchAccentMaterial,
      )
      blade.position.set(
        (bladeIndex - 1.5) * 0.09,
        0.14,
        ((bladeIndex % 3) - 1) * 0.08,
      )
      blade.rotation.z = (bladeIndex - 1.5) * 0.11
      blade.castShadow = true
      blade.receiveShadow = true
      patch.add(blade)
    }

    patch.position.set(x, 0.04, z)
    patch.rotation.y = patchIndex * 0.73
    groundVegetation.add(patch)
  })

  terrainGroup.add(groundVegetation)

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

export function createSectorSoilGeometry(options = {}) {
  const width = options.width ?? SECTOR_WIDTH
  const height = options.height ?? SECTOR_HEIGHT
  const cornerRadius = options.cornerRadius ?? 0.7
  const segmentsPerCorner = options.segmentsPerCorner ?? 12

  if (width <= 0 || height <= 0 || cornerRadius <= 0 || cornerRadius > width / 2) {
    throw new RangeError('Dimensões do setor ou raio dos cantos inválidos.')
  }
  if (!Number.isInteger(segmentsPerCorner) || segmentsPerCorner < 3) {
    throw new RangeError('O número de segmentos dos cantos deve ser um inteiro maior ou igual a 3.')
  }

  const geometry = new THREE.BufferGeometry()
  const positions = []
  const uvs = []
  const indices = []

  const addVertex = (x, y, z, u, v) => {
    const index = positions.length / 3
    positions.push(x, y, z)
    uvs.push(u, v)
    return index
  }

  const createRoundedRing = (halfSize, radius, y, uvV) => {
    const ring = []
    const corners = [
      { cx: halfSize - radius, cz: halfSize - radius, start: 0, end: Math.PI / 2 },
      { cx: -halfSize + radius, cz: halfSize - radius, start: Math.PI / 2, end: Math.PI },
      { cx: -halfSize + radius, cz: -halfSize + radius, start: Math.PI, end: Math.PI * 1.5 },
      { cx: halfSize - radius, cz: -halfSize + radius, start: Math.PI * 1.5, end: Math.PI * 2 },
    ]

    let sideIndex = 0
    for (const corner of corners) {
      for (let segment = 0; segment < segmentsPerCorner; segment += 1) {
        const t = segment / segmentsPerCorner
        const angle = THREE.MathUtils.lerp(corner.start, corner.end, t)
        const x = corner.cx + radius * Math.cos(angle)
        const z = corner.cz + radius * Math.sin(angle)
        const u = sideIndex / (segmentsPerCorner * 4)
        ring.push(addVertex(x, y, z, u, uvV))
        sideIndex += 1
      }
    }

    return ring
  }

  const baseHalfSize = width / 2
  const topHalfSize = baseHalfSize - 0.12
  const topRadius = cornerRadius * 0.86

  const bottomRing = createRoundedRing(baseHalfSize, cornerRadius, 0, 0)
  const lowerRing = createRoundedRing(baseHalfSize - 0.02, cornerRadius * 0.94, height * 0.22, 0.22)
  const midLowerRing = createRoundedRing(baseHalfSize - 0.04, cornerRadius * 0.91, height * 0.48, 0.48)
  const midUpperRing = createRoundedRing(baseHalfSize - 0.07, cornerRadius * 0.88, height * 0.72, 0.72)
  const shoulderRing = createRoundedRing(baseHalfSize - 0.10, cornerRadius * 0.86, height * 0.88, 0.88)
  const topRing = createRoundedRing(topHalfSize, topRadius, height, 1)

  for (const vertexIndex of topRing) {
    const positionIndex = vertexIndex * 3
    const uvIndex = vertexIndex * 2
    const x = positions[positionIndex]
    const z = positions[positionIndex + 2]
    uvs[uvIndex] = (x + topHalfSize) / (topHalfSize * 2)
    uvs[uvIndex + 1] = (z + topHalfSize) / (topHalfSize * 2)
  }

  const topCenter = addVertex(0, height, 0, 0.5, 0.5)
  const ringCount = topRing.length
  for (let i = 0; i < ringCount; i += 1) {
    const next = (i + 1) % ringCount
    indices.push(topCenter, topRing[next], topRing[i])
  }

  const addSide = (upperRing, lowerRing) => {
    const count = upperRing.length
    for (let i = 0; i < count; i += 1) {
      const next = (i + 1) % count
      indices.push(upperRing[i], upperRing[next], lowerRing[i])
      indices.push(upperRing[next], lowerRing[next], lowerRing[i])
    }
  }

  addSide(topRing, shoulderRing)
  addSide(shoulderRing, midUpperRing)
  addSide(midUpperRing, midLowerRing)
  addSide(midLowerRing, lowerRing)
  addSide(lowerRing, bottomRing)

  const bottomCenter = addVertex(0, 0, 0, 0.5, 0.5)
  for (let i = 0; i < ringCount; i += 1) {
    const next = (i + 1) % ringCount
    indices.push(bottomCenter, bottomRing[i], bottomRing[next])
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  return geometry
}
