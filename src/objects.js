import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const SOIL_TEXTURE_URL = new URL('./assets/agricultural-soil.svg', import.meta.url).href

function configureShadows(root) {
  root.traverse((object) => {
    if (!object.isMesh) return

    object.castShadow = true
    object.receiveShadow = true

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

function normalizeModel(root) {
  const bounds = new THREE.Box3().setFromObject(root)
  const size = bounds.getSize(new THREE.Vector3())
  const largestDimension = Math.max(size.x, size.y, size.z)

  if (largestDimension > 0) {
    root.scale.setScalar(0.58 / largestDimension)
  }

  root.updateMatrixWorld(true)
  const normalizedBounds = new THREE.Box3().setFromObject(root)
  root.position.x -= normalizedBounds.getCenter(new THREE.Vector3()).x
  root.position.z -= normalizedBounds.getCenter(new THREE.Vector3()).z
  root.position.y -= normalizedBounds.min.y
  root.position.y += 0.15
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

export function createFarm(scene) {
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x7a5a3c,
    roughness: 0.92,
  })

  const terrainGeometry = new THREE.BoxGeometry(26, 0.4, 20)
  const terrain = new THREE.Mesh(terrainGeometry, groundMaterial)

  terrain.name = 'agricultural_terrain'
  terrain.position.y = -0.2
  terrain.receiveShadow = true
  scene.add(terrain)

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

    const soilMaterial = new THREE.MeshStandardMaterial({
      color: sectorTints[index],
      map: soilTexture,
      roughness: 0.96,
      metalness: 0,
    })

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.15, 7),
      soilMaterial,
    )

    soil.name = `soil_${index + 1}`
    soil.position.y = 0.075
    soil.receiveShadow = true
    sector.add(soil)

    sector.userData = {
      sectorId: index + 1,
      isIrrigating: false,
      moisture: 35,
      sprinklerHead: null,
      particleSystem: null,
      soilMaterial,
      soilBaseColor: soilMaterial.color.clone(),
      lettucePlants: [],
    }

    scene.add(sector)
    sectors.push(sector)
  })

  const loader = new GLTFLoader()
  loader.load(
    '/models/lettuce-plant.glb',
    (gltf) => {
      const template = gltf.scene
      configureShadows(template)

      sectors.forEach((sector) => {
        const plants = new THREE.Group()
        plants.name = `lettuce_plants_sector_${sector.userData.sectorId}`

        const localPositions = [
          [-2.05, -2.05],
          [2.05, -2.05],
          [-2.05, 2.05],
          [2.05, 2.05],
          [-2.05, 0],
          [2.05, 0],
          [0, -2.05],
          [0, 2.05],
        ]

        localPositions.forEach(([localX, localZ], plantIndex) => {
          const lettuce = template.clone(true)
          normalizeModel(lettuce)
          lettuce.name = `lettuce_${sector.userData.sectorId}_${plantIndex + 1}`
          lettuce.position.x += localX
          lettuce.position.z += localZ
          lettuce.rotation.y = (plantIndex % 4) * (Math.PI / 2)
            + (plantIndex % 2) * 0.18
          plants.add(lettuce)
        })

        sector.add(plants)
        sector.userData.lettucePlants = plants
        configureShadows(plants)
      })
    },
    undefined,
    (error) => {
      console.error('Não foi possível carregar public/models/lettuce-plant.glb.', error)
    },
  )

  return { terrain, sectors }
}
