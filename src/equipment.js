
import * as THREE from 'three';

export function createEquipment(scene) {

  // Grupo que reúne os equipamentos
  const equipment = new THREE.Group();
  equipment.name = 'equipment';

  // CAIXA-D'ÁGUA

  const tank = new THREE.Group();
  tank.name = 'water_tank';

  // Material principal da caixa
  const tankMaterial = new THREE.MeshStandardMaterial({
    color: 0x287eaf,
    roughness: 0.7,
    metalness: 0.05
  });

  // Corpo principal com leve inclinação nas laterais
  const tankBody = new THREE.Mesh(
    new THREE.CylinderGeometry(
      1.85, 2, 3.5, 48, 4
    ),
    tankMaterial
  );

  tankBody.position.y = 1.75;
  tankBody.castShadow = true;
  tankBody.receiveShadow = true;

  tank.add(tankBody);

  // Material dos detalhes estruturais
  const detailMaterial = new THREE.MeshStandardMaterial({
    color: 0x1d638b,
    roughness: 0.65
  });

  // Anéis horizontais de reforço
  const ringPositions = [
    [0.55, 1.97],
    [1.2, 1.94],
    [1.85, 1.91],
    [2.5, 1.88]
  ];

  ringPositions.forEach(([height, radius]) => {

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.045, 12, 48),
      detailMaterial
    );

    ring.rotation.x = Math.PI / 2;
    ring.position.y = height;
    ring.castShadow = true;

    tank.add(ring);

  });

  // Borda superior da caixa
  const topRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.84, 0.06, 12, 48),
    detailMaterial
  );

  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 3.47;

  tank.add(topRim);

  // Tampa superior
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.65, 0.65, 0.16, 32),
    tankMaterial
  );

  lid.position.y = 3.56;
  lid.castShadow = true;

  tank.add(lid);

  // Pequeno detalhe central da tampa
  const lidHandle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.08, 24),
    detailMaterial
  );

  lidHandle.position.y = 3.68;

  tank.add(lidHandle);

  // Posição inicial da caixa
  tank.position.set(-10, 0, -7.5);
  tank.rotation.y = -Math.PI / 2;

  // Saída de água do reservatório
  const tankOutletMaterial = new THREE.MeshStandardMaterial({
    color: 0x777d83,
    roughness: 0.4,
    metalness: 0.7
  });

  const tankOutlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.4, 24),
    tankOutletMaterial
  );

  tankOutlet.rotation.z = Math.PI / 2;
  tankOutlet.position.set(2, 0.85, 0);
  tankOutlet.castShadow = true;
  tank.add(tankOutlet);

  tank.userData.outletCenter = tankOutlet;

  equipment.add(tank);


  // Bomba hidráulica
  const pump = new THREE.Group();
  pump.name = 'water_pump';

  // Materiais
  const baseMaterial = new THREE.MeshStandardMaterial({
    color: 0x34383d,
    roughness: 0.8
  });

  const motorMaterial = new THREE.MeshStandardMaterial({
    color: 0xb83d32,
    roughness: 0.55,
    metalness: 0.35
  });

  const metalMaterial = new THREE.MeshStandardMaterial({
    color: 0x777d83,
    roughness: 0.4,
    metalness: 0.7
  });

  const darkMaterial = new THREE.MeshStandardMaterial({
    color: 0x292d32,
    roughness: 0.65,
    metalness: 0.3
  });

  // Base de sustentação
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(3, 0.25, 1.7),
    baseMaterial
  );
  base.position.y = 0.125;
  base.castShadow = true;
  base.receiveShadow = true;
  pump.add(base);

  // Pés de fixação do motor e da carcaça
  function addFoot(x) {
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.18, 0.9),
      metalMaterial
    );
    foot.position.set(x, 0.34, 0);
    foot.castShadow = true;
    pump.add(foot);
  }

  addFoot(-0.55);
  addFoot(0.7);

  // MOTOR ELÉTRICO
  const motor = new THREE.Group();
  motor.name = 'electric_motor';

  // Corpo cilíndrico do motor
  const motorBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.48, 0.48, 1.35, 32),
    motorMaterial
  );
  motorBody.rotation.z = Math.PI / 2;
  motorBody.position.y = 0.85;
  motorBody.castShadow = true;
  motor.add(motorBody);

  // Tampa traseira do motor
  const rearCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 0.18, 32),
    darkMaterial
  );
  rearCover.rotation.z = Math.PI / 2;
  rearCover.position.set(-0.76, 0.85, 0);
  rearCover.castShadow = true;
  motor.add(rearCover);

  // Aletas de ventilação do motor
  for (let i = 0; i < 7; i++) {
    const fin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.49, 0.49, 0.045, 32),
      darkMaterial
    );
    fin.rotation.z = Math.PI / 2;
    fin.position.set(-0.48 + i * 0.15, 0.85, 0);
    motor.add(fin);
  }

  // Caixa de ligação elétrica
  const terminalBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.32, 0.52),
    darkMaterial
  );
  terminalBox.position.set(-0.15, 1.4, 0);
  terminalBox.castShadow = true;
  motor.add(terminalBox);

  // Tampa da caixa elétrica
  const terminalLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.07, 0.55),
    metalMaterial
  );
  terminalLid.position.set(-0.15, 1.59, 0);
  motor.add(terminalLid);

  motor.position.x = -0.55;
  pump.add(motor);

  // ACOPLAMENTO ENTRE MOTOR E BOMBA
  const coupling = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.28, 24),
    metalMaterial
  );
  coupling.rotation.z = Math.PI / 2;
  coupling.position.set(0.35, 0.85, 0);
  pump.add(coupling);

  // CARCAÇA HIDRÁULICA
  const casing = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 32, 24),
    metalMaterial
  );
  casing.scale.set(0.85, 1, 1);
  casing.position.set(0.85, 0.85, 0);
  casing.castShadow = true;
  casing.receiveShadow = true;
  pump.add(casing);

  // Tampa circular frontal da carcaça
  const casingCover = new THREE.Mesh(
    new THREE.CylinderGeometry(0.47, 0.47, 0.12, 32),
    darkMaterial
  );
  casingCover.rotation.z = Math.PI / 2;
  casingCover.position.set(1.35, 0.85, 0);
  casingCover.castShadow = true;
  pump.add(casingCover);

  // CONEXÃO DE ENTRADA DE ÁGUA

  const inletPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.65, 24),
    metalMaterial
  );

  inletPipe.rotation.z = Math.PI / 2;
  inletPipe.position.set(-1.65, 0.85, 0);
  inletPipe.castShadow = true;
  pump.add(inletPipe);

  // Flange da entrada
  const inletFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.12, 32),
    darkMaterial
  );

  inletFlange.rotation.z = Math.PI / 2;
  inletFlange.position.set(-2, 0.85, 0);
  inletFlange.castShadow = true;
  pump.add(inletFlange);

  // CONEXÃO DE SAÍDA DE ÁGUA
  // Base da saída vertical
  const outletBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.16, 24),
    darkMaterial
  );
  outletBase.position.set(0.85, 1.4, 0);
  pump.add(outletBase);

  // Tubo vertical de saída
  const outletPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.17, 0.75, 24),
    metalMaterial
  );
  outletPipe.position.set(0.85, 1.82, 0);
  outletPipe.castShadow = true;
  pump.add(outletPipe);

  // Flange superior da saída
  const outletFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.12, 0.12, 32),
    darkMaterial
  );
  outletFlange.position.set(0.85, 2.25, 0);
  pump.add(outletFlange);

  // Posicionamento da bomba na fazenda
  pump.position.set(-10, 0, -2);
  pump.rotation.y = -Math.PI / 2;
  equipment.add(pump);

  // Adicionar equipamentos à cena
  scene.add(equipment);

  pump.updateWorldMatrix(true, true)
  equipment.updateWorldMatrix(true, true)

  return {
    equipment,
    tank,
    pump
  };
}
