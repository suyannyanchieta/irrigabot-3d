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

  // Conecta a saída superior da bomba à rede principal em z = 0.
  const pumpWorldPosition = pump.getWorldPosition(new THREE.Vector3())
  const pumpOutlet = pumpWorldPosition.clone()
  pumpOutlet.x += pump.rotation.y === -Math.PI / 2 ? 0 : 0
  pumpOutlet.y = 2.25
  pumpOutlet.z = pumpWorldPosition.z

  const mainStart = [pumpOutlet.x, 0.55, pumpOutlet.z]
  const mainCenter = [-1.5, 0.55, pumpOutlet.z]
  createPipeBetween(mainStart, mainCenter, 'main_pipe_pump_to_network')

  // Rede horizontal principal, atravessando os setores inferiores e superiores.
  const mainWest = [-1.5, 0.55, -9]
  const mainEast = [-1.5, 0.55, 9]
  createPipeBetween(mainWest, mainEast, 'main_pipe_vertical')

  sectors.forEach((sector) => {
    const sectorPosition = sector.position

    createSprinkler(sector)

    const sectorCenter = [
      sectorPosition.x,
      0.55,
      sectorPosition.z,
    ]

    // Ramificação horizontal a partir da rede principal até o centro do setor.
    createPipeBetween(
      [-1.5, 0.55, sectorPosition.z],
      sectorCenter,
      `branch_pipe_sector_${sector.userData.sectorId}`,
    )

    // Tubo vertical curto ligando a ramificação ao aspersor central.
    createPipeBetween(
      [sectorPosition.x, 0.55, sectorPosition.z],
      [sectorPosition.x, 0.12, sectorPosition.z],
      `sprinkler_riser_sector_${sector.userData.sectorId}`,
    )
  })

  scene.add(network)

  return network
}
