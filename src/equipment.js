
import * as THREE from 'three';

export function createEquipment(scene) {

  // Grupo que reúne os equipamentos
  const equipment = new THREE.Group();
  equipment.name = 'equipment';

  // CAIXA-D'ÁGUA

  const tank = new THREE.Group();
  tank.name = 'water_tank';

  // Corpo cilíndrico da caixa
  const tankMaterial = new THREE.MeshStandardMaterial({
    color: 0x287eaf,
    roughness: 0.65,
    metalness: 0.1
  });

  const tankBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 2.8, 32),
    tankMaterial
  );

  tankBody.position.y = 1.4;
  tankBody.castShadow = true;
  tankBody.receiveShadow = true;

  tank.add(tankBody);

  // Tampa superior
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.12, 32),
    tankMaterial
  );

  lid.position.y = 2.86;
  lid.castShadow = true;

  tank.add(lid);

  // Posição inicial da caixa
  tank.position.set(-10, 0, 0);

  equipment.add(tank);

  // BOMBA D'ÁGUA

  const pump = new THREE.Group();
  pump.name = 'water_pump';

  // Base da bomba
  const baseMaterial = new THREE.MeshStandardMaterial({
    color: 0x454545,
    roughness: 0.8
  });

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.25, 1.4),
    baseMaterial
  );

  base.position.y = 0.125;
  base.castShadow = true;

  pump.add(base);

  // Motor da bomba
  const motorMaterial = new THREE.MeshStandardMaterial({
    color: 0xb83d32,
    roughness: 0.55,
    metalness: 0.35
  });

  const motor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 1.3, 24),
    motorMaterial
  );

  motor.rotation.z = Math.PI / 2;
  motor.position.set(0, 0.75, 0);
  motor.castShadow = true;

  pump.add(motor);

  // Corpo da bomba
  const pumpBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.8, 0.8),
    new THREE.MeshStandardMaterial({
      color: 0x777777,
      metalness: 0.5,
      roughness: 0.4
    })
  );

  pumpBody.position.set(0.9, 0.55, 0);
  pumpBody.castShadow = true;

  pump.add(pumpBody);

  // Posição inicial da bomba
  pump.position.set(-6.5, 0, 0);

  equipment.add(pump);

  // Adicionar equipamentos à cena
  scene.add(equipment);

  return {
    equipment,
    tank,
    pump
  };
}
