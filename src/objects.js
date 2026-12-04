
import * as THREE from 'three';

export function createFarm(scene) {

  // Material do terreno
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x9b7953,
    roughness: 1
  });

  // Geometria do terreno
  const terrainGeometry = new THREE.BoxGeometry(
    20, 0.4, 20
  );

  const terrain = new THREE.Mesh(
    terrainGeometry,
    groundMaterial
  );

  terrain.position.y = -0.2;
  terrain.receiveShadow = true;

  scene.add(terrain);

  // Material dos setores
  const soilMaterial = new THREE.MeshStandardMaterial({
    color: 0x65452f,
    roughness: 1
  });

  // Posições dos quatro setores
  const positions = [
    [-5, -5],
    [5, -5],
    [-5, 5],
    [5, 5]
  ];

  const sectors = [];

  // Construção dos setores
  positions.forEach(([x, z], index) => {

    const geometry = new THREE.BoxGeometry(
      7, 0.15, 7
    );

    const sector = new THREE.Mesh(
      geometry,
      soilMaterial.clone()
    );

    sector.position.set(x, 0.075, z);

    sector.receiveShadow = true;

    sector.userData = {
      sectorId: index + 1,
      name: `Setor ${index + 1}`,
      isIrrigating: false,
      moisture: 35
    };

    scene.add(sector);

    sectors.push(sector);

  });

  return {
    terrain,
    sectors
  };
}
