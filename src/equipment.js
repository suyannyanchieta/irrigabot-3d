import * as THREE from 'three';

export function createEquipment(scene) {

  // Grupo que reúne os equipamentos
  const equipment = new THREE.Group();
  equipment.name = 'equipment';

  // CAIXA-D'ÁGUA

  const tank = new THREE.Group();
  tank.name = 'water_tank';

  const tankMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x287eaf,
    roughness: 0.58,
    metalness: 0.08,
    clearcoat: 0.18,
    clearcoatRoughness: 0.72
  });

  const tankHighlightMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x3b96c2,
    roughness: 0.62,
    metalness: 0.06,
    clearcoat: 0.12,
    clearcoatRoughness: 0.78
  });

  const detailMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x175879,
    roughness: 0.48,
    metalness: 0.18,
    clearcoat: 0.08
  });

  const sealMaterial = new THREE.MeshStandardMaterial({
    color: 0x26363d,
    roughness: 0.8,
    metalness: 0
  });

  // Corpo cilíndrico com fundo em levemente cônico e borda superior moldada
  const tankBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.78, 1.98, 3.28, 64, 8),
    tankMaterial
  );
  tankBody.position.y = 1.82;
  tankBody.castShadow = true;
  tankBody.receiveShadow = true;
  tank.add(tankBody);

  // Fundo reforçado
  const tankBottom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.98, 1.72, 0.22, 64),
    detailMaterial
  );
  tankBottom.position.y = 0.29;
  tankBottom.castShadow = true;
  tankBottom.receiveShadow = true;
  tank.add(tankBottom);

  // Base/pés discretos que sustentam o reservatório
  const basePlate = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.12, 0.12, 64),
    sealMaterial
  );
  basePlate.position.y = 0.12;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  tank.add(basePlate);

  for (const angle of [Math.PI / 4, 3 * Math.PI / 4, 5 * Math.PI / 4, 7 * Math.PI / 4]) {
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.16, 0.72),
      detailMaterial
    );
    foot.position.set(Math.cos(angle) * 1.48, 0.08, Math.sin(angle) * 1.48);
    foot.rotation.y = -angle;
    foot.castShadow = true;
    tank.add(foot);
  }

  // Anéis horizontais de reforço
  [0.72, 1.42, 2.12, 2.82].forEach((height, index) => {
    const radius = 1.98 - index * 0.06;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.055, 12, 64),
      index === 1 || index === 3 ? tankHighlightMaterial : detailMaterial
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = height;
    ring.castShadow = true;
    tank.add(ring);
  });

  // Costuras verticais discretas na lateral
  [-1.2, 0, 1.2].forEach((x) => {
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.025, 2.48, 0.018),
      detailMaterial
    );
    seam.position.set(x, 1.82, 1.78 - Math.abs(x) * 0.08);
    seam.castShadow = true;
    tank.add(seam);
  });

  // Borda superior e tampa com acabamento moldado
  const topRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.78, 0.09, 16, 64),
    detailMaterial
  );
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 3.48;
  topRim.castShadow = true;
  tank.add(topRim);

  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(1.58, 1.78, 0.18, 64),
    tankHighlightMaterial
  );
  lid.position.y = 3.52;
  lid.castShadow = true;
  lid.receiveShadow = true;
  tank.add(lid);

  const lidCenter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.12, 32),
    detailMaterial
  );
  lidCenter.position.y = 3.66;
  lidCenter.castShadow = true;
  tank.add(lidCenter);

  const lidHandle = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.035, 10, 24, Math.PI * 1.65),
    detailMaterial
  );
  lidHandle.rotation.x = Math.PI / 2;
  lidHandle.position.set(0, 3.72, 0);
  lidHandle.castShadow = true;
  tank.add(lidHandle);

  // Tampa de inspeção lateral
  const inspectionDoor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.055, 32),
    tankHighlightMaterial
  );
  inspectionDoor.rotation.x = Math.PI / 2;
  inspectionDoor.position.set(-0.72, 2.45, 1.56);
  inspectionDoor.castShadow = true;
  tank.add(inspectionDoor);

  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const bolt = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 8),
      detailMaterial
    );
    bolt.position.set(
      -0.72 + Math.cos(angle) * 0.34,
      2.45 + Math.sin(angle) * 0.34,
      1.61
    );
    tank.add(bolt);
  }

  // Escada leve de acesso à tampa
  for (const y of [0.85, 1.35, 1.85, 2.35, 2.85]) {
    const rung = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.58, 12),
      detailMaterial
    );
    rung.rotation.z = Math.PI / 2;
    rung.position.set(-1.65, y, 0.18);
    rung.castShadow = true;
    tank.add(rung);
  }

  [-1.92, -1.34].forEach((x) => {
    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 2.35, 12),
      detailMaterial
    );
    rail.position.set(x, 1.82, 0.18);
    rail.castShadow = true;
    tank.add(rail);
  });

  // Posição e orientação existentes preservadas
  tank.position.set(-10, 0, -7.5);
  tank.rotation.y = -Math.PI / 2;

  // Saída de água existente, agora com bocal, flange e vedação
  const tankOutletMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x777d83,
    roughness: 0.32,
    metalness: 0.78,
    clearcoat: 0.12,
    clearcoatRoughness: 0.55
  });

  const tankOutlet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.42, 32),
    tankOutletMaterial
  );
  tankOutlet.rotation.z = Math.PI / 2;
  tankOutlet.position.set(2, 0.85, 0);
  tankOutlet.castShadow = true;
  tank.add(tankOutlet);

  const tankOutletFlange = new THREE.Mesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.08, 32),
    detailMaterial
  );
  tankOutletFlange.rotation.z = Math.PI / 2;
  tankOutletFlange.position.set(1.82, 0.85, 0);
  tankOutletFlange.castShadow = true;
  tank.add(tankOutletFlange);

  const outletSeal = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.025, 10, 32),
    sealMaterial
  );
  outletSeal.rotation.y = Math.PI / 2;
  outletSeal.position.set(2.23, 0.85, 0);
  tank.add(outletSeal);

  // Entrada inferior complementar, sem alterar a conexão da bomba
  const inletCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.12, 32),
    tankOutletMaterial
  );
  inletCollar.rotation.z = Math.PI / 2;
  inletCollar.position.set(-1.92, 0.62, 0);
  inletCollar.castShadow = true;
  tank.add(inletCollar);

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
