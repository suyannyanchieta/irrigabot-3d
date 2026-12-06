import * as THREE from 'three'

/**
 * Cria os aspersores centralizados nos setores e a rede entre bomba e setores.
 * Responsabilidade: ambiente/modelagem 3D.
 */
export function createIrrigationNetwork(scene, sectors, pump) {
  const network = new THREE.Group()
  network.name = 'irrigation_network'

  const pipeMaterial = new THREE.MeshStandardMaterial({
    color: 0x697a82,
    roughness: 0.38,
    metalness: 0.7,
  })

  const sprinklerMaterial = new THREE.MeshStandardMaterial({
    color: 0x4f626b,
    roughness: 0.45,
    metalness: 0.75,
  })

  const sprinklerAccentMaterial = new THREE.MeshStandardMaterial({
    color: 0x26343a,
    roughness: 0.5,
    metalness: 0.65,
  })

  const pipeRadius = 0.16
  const networkHeight = 0.55

  function createPipeBetween(start, end, name) {
    const startVector = new THREE.Vector3(...start)
    const endVector = new THREE.Vector3(...end)
    const direction = endVector.clone().sub(startVector)
    const length = direction.length()

    if (length === 0) return null

    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeRadius, pipeRadius, length, 16),
      pipeMaterial,
    )

    pipe.name = name
    pipe.position.copy(startVector).add(endVector).multiplyScalar(0.5)
    pipe.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    )
    pipe.castShadow = true
    pipe.receiveShadow = true

    network.add(pipe)
    return pipe
  }

  function createSprinkler(sector) {
    const sprinkler = new THREE.Group()
    sprinkler.name = `sprinkler_${sector.userData.sectorId}`

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.16, 24),
      sprinklerAccentMaterial,
    )
    base.position.y = 0.08
    base.castShadow = true
    sprinkler.add(base)

    const riser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.09, 1.05, 16),
      pipeMaterial,
    )
    riser.position.y = 0.68
    riser.castShadow = true
    sprinkler.add(riser)

    const head = new THREE.Group()
    head.name = 'sprinkler_head'

    const headBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.22, 16),
      sprinklerMaterial,
    )
    headBody.rotation.z = Math.PI / 2
    headBody.castShadow = true
    head.add(headBody)

    const nozzleLeft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.055, 0.38, 12),
      sprinklerAccentMaterial,
    )
    nozzleLeft.rotation.z = Math.PI / 2
    nozzleLeft.position.x = -0.24
    nozzleLeft.castShadow = true
    head.add(nozzleLeft)

    const nozzleRight = nozzleLeft.clone()
    nozzleRight.position.x = 0.24
    head.add(nozzleRight)

    head.position.y = 1.22
    sprinkler.add(head)

    sector.userData.sprinklerHead = head
    sector.add(sprinkler)
  }

  // Usa o centro da flange de saída no espaço local da bomba e converte para mundo.
  const outletCenter = pump.localToWorld(new THREE.Vector3(0.85, 2.25, 0))
  const outletHorizontalEnd = outletCenter.clone().add(new THREE.Vector3(1, 0, 0))

  // A conexão sai horizontalmente da flange; um trecho vertical curto a leva à altura da rede.
  createPipeBetween(
    outletCenter.toArray(),
    outletHorizontalEnd.toArray(),
    'pump_outlet_horizontal',
  )
  createPipeBetween(
    outletHorizontalEnd.toArray(),
    [outletHorizontalEnd.x, networkHeight, outletHorizontalEnd.z],
    'pump_outlet_drop',
  )

  const sectorCenters = sectors.map((sector) =>
    sector.getWorldPosition(new THREE.Vector3()),
  )
  const sectorZValues = sectorCenters.map((center) => center.z)
  const mainZ = (Math.min(...sectorZValues) + Math.max(...sectorZValues)) / 2
  const mainStartX = outletHorizontalEnd.x
  const mainEndX = Math.max(...sectorCenters.map((center) => center.x))

  // Alimentador curto até o corredor central e uma única linha principal entre os setores.
  createPipeBetween(
    [outletHorizontalEnd.x, networkHeight, outletHorizontalEnd.z],
    [mainStartX, networkHeight, mainZ],
    'feed_pipe_to_main',
  )
  createPipeBetween(
    [mainStartX, networkHeight, mainZ],
    [mainEndX, networkHeight, mainZ],
    'main_pipe',
  )

  sectors.forEach((sector, index) => {
    const center = sectorCenters[index]

    createSprinkler(sector)

    // Cada setor recebe um ramal direto do corredor central até o aspersor central.
    createPipeBetween(
      [center.x, networkHeight, mainZ],
      [center.x, networkHeight, center.z],
      `branch_pipe_sector_${sector.userData.sectorId}`,
    )

    // Conecta o ramal ao pé do aspersor, preservando a altura da rede.
    createPipeBetween(
      [center.x, networkHeight, center.z],
      [center.x, 0.12, center.z],
      `sprinkler_riser_sector_${sector.userData.sectorId}`,
    )
  })

  scene.add(network)

  return network
}
