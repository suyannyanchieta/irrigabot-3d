import * as THREE from 'three'

/**
 * Cria os aspersores centralizados nos setores e a rede entre bomba e setores.
 * Responsabilidade: ambiente/modelagem 3D.
 */
export function createIrrigationNetwork(scene, sectors, pump, tank) {
  const network = new THREE.Group()
  network.name = 'irrigation_network'

  const pipeMaterial = new THREE.MeshStandardMaterial({
    color: 0x697a82,
    roughness: 0.38,
    metalness: 0.7,
  })

  const jointMaterial = new THREE.MeshStandardMaterial({
    color: 0x26343a,
    roughness: 0.5,
    metalness: 0.65,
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
    const startVector = start.clone()
    const endVector = end.clone()
    const direction = endVector.clone().sub(startVector)
    const length = direction.length()

    if (length === 0) return null

    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(pipeRadius, pipeRadius, length, 24),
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

  function createJoint(position, name, radius = pipeRadius * 1.18) {
    const joint = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 24, 16),
      jointMaterial,
    )
    joint.name = name
    joint.position.copy(position)
    joint.scale.y = 0.72
    joint.castShadow = true
    joint.receiveShadow = true
    network.add(joint)
    return joint
  }

  function createTankSupplyPipe() {
    if (!(tank instanceof THREE.Group) || !(pump instanceof THREE.Group)) return

    scene.updateMatrixWorld(true)

    const tankOutlet = tank.userData.outletCenter
    if (!(tankOutlet instanceof THREE.Object3D)) return

    const tankOutletWorld = tankOutlet.getWorldPosition(new THREE.Vector3())
    const pumpInletWorld = pump.localToWorld(new THREE.Vector3(-2, 0.85, 0))
    const elbow = new THREE.Vector3(pumpInletWorld.x, tankOutletWorld.y, tankOutletWorld.z)

    createPipeBetween(tankOutletWorld, elbow, 'tank_supply_horizontal')
    createPipeBetween(elbow, pumpInletWorld, 'tank_supply_pump_connection')
    createJoint(tankOutletWorld, 'tank_supply_outlet_joint')
    createJoint(elbow, 'tank_supply_elbow')
    createJoint(pumpInletWorld, 'tank_supply_pump_joint')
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
    nozzleLeft.name = 'nozzle_left'
    nozzleLeft.rotation.z = Math.PI / 2
    nozzleLeft.position.x = -0.24
    nozzleLeft.castShadow = true
    head.add(nozzleLeft)

    const nozzleRight = nozzleLeft.clone()
    nozzleRight.name = 'nozzle_right'
    nozzleRight.position.x = 0.24
    head.add(nozzleRight)

    head.position.y = 1.22
    sprinkler.add(head)

    sector.userData.sprinklerHead = head
    sector.add(sprinkler)
  }

  createTankSupplyPipe()

  pump.updateWorldMatrix(true, true)
  const outletCenter = pump.localToWorld(new THREE.Vector3(0.85, 2.25, 0))
  const outletHorizontalEnd = new THREE.Vector3(outletCenter.x + 1, outletCenter.y, outletCenter.z)

  createPipeBetween(outletCenter, outletHorizontalEnd, 'pump_outlet_horizontal')
  createPipeBetween(
    outletHorizontalEnd,
    new THREE.Vector3(outletHorizontalEnd.x, networkHeight, outletHorizontalEnd.z),
    'pump_outlet_drop',
  )
  createJoint(outletCenter, 'pump_outlet_joint')
  createJoint(outletHorizontalEnd, 'pump_outlet_elbow')

  const sectorCenters = sectors.map((sector) =>
    sector.getWorldPosition(new THREE.Vector3()),
  )
  const sectorZValues = sectorCenters.map((center) => center.z)
  const mainZ = (Math.min(...sectorZValues) + Math.max(...sectorZValues)) / 2
  const mainStartX = outletHorizontalEnd.x
  const mainEndX = Math.max(...sectorCenters.map((center) => center.x))

  createPipeBetween(
    new THREE.Vector3(outletHorizontalEnd.x, networkHeight, outletHorizontalEnd.z),
    new THREE.Vector3(mainStartX, networkHeight, mainZ),
    'feed_pipe_to_main',
  )
  createPipeBetween(
    new THREE.Vector3(mainStartX, networkHeight, mainZ),
    new THREE.Vector3(mainEndX, networkHeight, mainZ),
    'main_pipe',
  )
  createJoint(
    new THREE.Vector3(mainStartX, networkHeight, mainZ),
    'main_pipe_joint',
  )

  sectors.forEach((sector, index) => {
    const center = sectorCenters[index]

    createSprinkler(sector)

    createPipeBetween(
      new THREE.Vector3(center.x, networkHeight, mainZ),
      new THREE.Vector3(center.x, networkHeight, center.z),
      `branch_pipe_sector_${sector.userData.sectorId}`,
    )

    createPipeBetween(
      new THREE.Vector3(center.x, networkHeight, center.z),
      new THREE.Vector3(center.x, 0.12, center.z),
      `sprinkler_riser_sector_${sector.userData.sectorId}`,
    )

    createJoint(
      new THREE.Vector3(center.x, networkHeight, mainZ),
      `branch_joint_sector_${sector.userData.sectorId}`,
    )
  })

  scene.add(network)

  return network
}
