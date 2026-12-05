
import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createFarm } from './objects.js';
import { createEquipment } from './equipment.js';

// Criar a cena
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfd1e5);

// Criar a câmera
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);

camera.position.set(22, 20, 22);
camera.lookAt(0, 0, 0);

// Criar o renderizador
const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

document.querySelector('#app').appendChild(renderer.domElement);

// Iluminação ambiente
const ambientLight = new THREE.HemisphereLight(
  0xffffff,
  0x665544,
  2
);

scene.add(ambientLight);

// Luz direcional
const sunlight = new THREE.DirectionalLight(0xffffff, 2);
sunlight.position.set(10, 20, 10);
sunlight.castShadow = true;

sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -15;
sunlight.shadow.camera.right = 15;
sunlight.shadow.camera.top = 15;
sunlight.shadow.camera.bottom = -15;

scene.add(sunlight);

// Criar o terreno e os setores
const { terrain, sectors } = createFarm(scene);
const { equipment, tank, pump } = createEquipment(scene);

// Navegação com mouse
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI / 2.1;
controls.minDistance = 12;
controls.maxDistance = 45;
controls.update();

// Redimensionar a tela
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animação
function animate() {
  requestAnimationFrame(animate);

  controls.update();
  renderer.render(scene, camera);
}

animate();
