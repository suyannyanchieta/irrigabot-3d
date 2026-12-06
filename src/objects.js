
import * as THREE from 'three';

export function createFarm(scene) {

  // Material e geometria do terreno
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x9b7953,
    roughness: 1
  });

  const terrainGeometry = new THREE.BoxGeometry(26, 0.4, 20);

  const terrain = new THREE.Mesh(terrainGeometry, groundMaterial);

  terrain.position.y = -0.2;
  terrain.receiveShadow = true;

  scene.add(terrain);

  // Posições dos quatro setores
  const positions = [
    [-0.5, -4.5],
    [7.5, -4.5],
    [-0.5, 4.5],
    [7.5, 4.5]
  ];
  const sectors = [];

  // Construção dos setores
  positions.forEach(([x, z], index) => {

    // Cada setor será um grupo de objetos 3D
    const sector = new THREE.Group();

    sector.name = `sector_${index + 1}`;
    sector.position.set(x, 0, z);

    // Material individual para cada setor
    const soilMaterial = new THREE.MeshStandardMaterial({
      color: 0x65452f,
      roughness: 1
    });

    const geometry = new THREE.BoxGeometry(7, 0.15, 7);

    const soil = new THREE.Mesh(geometry, soilMaterial);

    soil.name = `soil_${index + 1}`;
    soil.position.y = 0.075;
    soil.receiveShadow = true;

    sector.add(soil);

    // Dados necessários para a integração
    sector.userData = {
      sectorId: index + 1,
      isIrrigating: false,
      moisture: 35,
      sprinklerHead: null,
      particleSystem: null,
      soilMaterial: soilMaterial
    };

    scene.add(sector);
    sectors.push(sector);

  });

  return {
    terrain,
    sectors
  };
}
