import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createFarm } from './objects.js'
import { createEquipment } from './equipment.js'
import { createIrrigationNetwork } from './irrigation.js'
import {
  updateSprinklerRotation,
  createWaterParticleSystem,
  updateWaterParticles,
  disposeWaterParticleSystems,
  WATER_PARTICLE_CONFIG,
} from './animations.js'
import {
  DEFAULT_SECTOR_FSM_CONFIG,
  initializeSectorState,
  updateSectorStates,
} from './sector-fsm.js'
import { updateSoilMoistureEffects } from './shaders.js'
import './style.css'
import {
  findSectorAtPointer,
  registerSectorCardSelectionEvents,
  registerSectorControlEvents,
  updateAllSectorCards,
  updateOverview,
  updateSectorFrame,
  updateSectorSelection,
} from './controls.js'

const sectors = [1, 2, 3, 4]

const app = document.querySelector('#app')

if (app) app.innerHTML = `
  <a class="skip-link" href="#sectors-title">Ir para os setores</a>
  <div class="dashboard">
    <header class="topbar">
      <a class="brand" href="/" aria-label="IrrigaBot 3D, página inicial">
        <span class="brand-mark" aria-hidden="true">I</span>
        <span class="brand-name">IrrigaBot<span>3D</span></span>
      </a>
      <div class="topbar-status">
        <span class="status-dot" aria-hidden="true"></span>
        Ambiente 3D ativo
      </div>
    </header>

    <main class="workspace">
      <section class="scene-column" aria-labelledby="page-title">
        <div class="page-heading">
          <div>
            <p class="eyebrow">SIMULADOR DE IRRIGAÇÃO</p>
            <h1 id="page-title">Painel de controle</h1>
          </div>
          <span class="preview-tag">PRÉVIA</span>
        </div>

        <section class="scene-panel" aria-label="Visualização do ambiente 3D">
          <div id="scene-container" class="scene-container">
            <div class="scene-placeholder">
              <span class="scene-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M7 17.5 24 8l17 9.5v19L24 46 7 36.5v-19Z" />
                  <path d="m7.5 17.5 16.5 9 16.5-9M24 27v18M15.5 12.8 32 22" />
                </svg>
              </span>
              <h2>Ambiente 3D</h2>
              <p>A visualização da propriedade será exibida aqui.</p>
            </div>
            <span class="scene-label">VISUALIZAÇÃO DA PROPRIEDADE</span>
          </div>
        </section>

        <div class="overview-heading">
          <div>
            <p class="eyebrow">ACOMPANHAMENTO</p>
            <h2>Visão geral</h2>
          </div>
          <span class="overview-note">Indicadores disponíveis após integração</span>
        </div>

        <section class="metrics-grid" aria-label="Indicadores gerais">
          <article class="metric-card">
            <span class="metric-icon metric-icon-green" aria-hidden="true">▦</span>
            <div>
              <p class="metric-label">Setores</p>
              <p class="metric-value">04</p>
            </div>
          </article>
          <article class="metric-card">
            <span class="metric-icon metric-icon-blue" aria-hidden="true">◉</span>
            <div>
              <p class="metric-label">Irrigação ativa</p>
              <p class="metric-value metric-pending" data-active-count aria-live="polite">—</p>
            </div>
          </article>
          <article class="metric-card">
            <span class="metric-icon metric-icon-amber" aria-hidden="true">⌁</span>
            <div>
              <p class="metric-label">Umidade média</p>
              <p class="metric-value metric-pending" data-average-moisture aria-live="polite">—</p>
            </div>
          </article>
        </section>
      </section>

      <aside class="control-panel" aria-labelledby="sectors-title">
        <div class="panel-heading">
          <div>
            <p class="eyebrow">PROPRIEDADE</p>
            <h2 id="sectors-title" tabindex="-1">Setores de plantio</h2>
          </div>
          <span class="sector-count">04</span>
        </div>
        <p class="panel-description">Acompanhe os dados de cada área.</p>

        <div class="sector-list">
          ${sectors.map((sector) => `
            <article class="sector-card" data-sector-card="${sector}" role="group" aria-labelledby="sector-${sector}-title" aria-current="false" tabindex="0">

              <div class="sector-card-top">
                <div class="sector-title-wrap">
                  <span class="sector-number">${String(sector).padStart(2, '0')}</span>
                  <h3 id="sector-${sector}-title">Setor ${String(sector).padStart(2, '0')}</h3>
                </div>
                <span class="sector-state">
                  <span class="state-dot" aria-hidden="true"></span>
                  Aguardando dados
                </span>
              </div>
              <div class="sector-reading">
                <span>Umidade do solo</span>
                <strong aria-label="Umidade indisponível">—<small>%</small></strong>
              </div>
              <div class="reading-track" aria-hidden="true"><span></span></div>
              <button class="sector-action" type="button" data-sector-action="${sector}" disabled>
                Controle em integração
              </button>
              <button class="sector-action sector-stop-action" type="button" data-sector-stop="${sector}" disabled>
                Parar irrigação
              </button>
            </article>
          `).join('')}
        </div>

        <p class="panel-footnote">
          Os controles alteram o estado de irrigação dos setores e acionam os efeitos 3D correspondentes.
        </p>
      </aside>
    </main>
  </div>
`

const sceneContainer = document.getElementById('scene-container') ?? document.createElement('div')
sceneContainer.classList.add('scene-container')

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xeaf1e9)

const CAMERA_TARGET = new THREE.Vector3(3, 0, 0)

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 150)
camera.position.set(22, 18, 24)
camera.lookAt(CAMERA_TARGET)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.domElement.className = 'scene-canvas'
renderer.domElement.tabIndex = 0
renderer.domElement.setAttribute('aria-label', 'Visualização 3D da propriedade agrícola')
renderer.domElement.setAttribute('aria-description', 'Use os controles do mouse ou arraste para girar e aproximar a visualização.')

sceneContainer.prepend(renderer.domElement)

const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x6a573f, 2)
scene.add(hemisphereLight)

const directionalLight = new THREE.DirectionalLight(0xffffff, 2)
directionalLight.position.set(12, 20, 10)
directionalLight.castShadow = true
scene.add(directionalLight)

const { sectors: farmSectors } = createFarm(scene)
const { pump, tank } = createEquipment(scene)
createIrrigationNetwork(scene, farmSectors, pump, tank)

for (const sector of farmSectors) {
  createWaterParticleSystem(sector, scene, WATER_PARTICLE_CONFIG)
}

const SPRINKLER_ANGULAR_VELOCITY = Math.PI / 2
const clock = new THREE.Clock()

for (const sector of farmSectors) {
  initializeSectorState(sector, DEFAULT_SECTOR_FSM_CONFIG)
}

updateSoilMoistureEffects(farmSectors)

updateAllSectorCards(farmSectors)
updateOverview(farmSectors)
registerSectorControlEvents(farmSectors, DEFAULT_SECTOR_FSM_CONFIG)

sceneContainer.querySelector('.scene-placeholder')?.remove()

const resizeScene = () => {
  const width = sceneContainer.clientWidth
  const height = sceneContainer.clientHeight

  if (width === 0 || height === 0) return

  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(width, height, false)
}

new ResizeObserver(resizeScene).observe(sceneContainer)
resizeScene()

const controls = new OrbitControls(camera, renderer.domElement)
controls.target.copy(CAMERA_TARGET)
controls.enableDamping = true
controls.dampingFactor = 0.08
controls.enablePan = false
controls.screenSpacePanning = false
controls.minDistance = 16
controls.maxDistance = 52
controls.minPolarAngle = THREE.MathUtils.degToRad(25)
controls.maxPolarAngle = THREE.MathUtils.degToRad(82)
controls.rotateSpeed = 0.7
controls.zoomSpeed = 0.8
controls.update()

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const selectionHelper = new THREE.BoxHelper(new THREE.Group(), 0x237b4b)
selectionHelper.visible = false
selectionHelper.name = 'sector_selection_helper'
scene.add(selectionHelper)

let selectedSector = null

function selectSector(sector) {
  selectedSector = sector
  updateSectorSelection(sector, selectionHelper)
}

let pointerStart = null

renderer.domElement.addEventListener('pointerdown', (event) => {
  pointerStart = { x: event.clientX, y: event.clientY }
})

renderer.domElement.addEventListener('pointerup', (event) => {
  if (!pointerStart) return

  const movement = Math.hypot(
    event.clientX - pointerStart.x,
    event.clientY - pointerStart.y,
  )
  pointerStart = null

  if (movement > 6) return
  selectSector(findSectorAtPointer(event, {
    renderer,
    camera,
    raycaster,
    pointer,
    sectors: farmSectors,
  }))
})

renderer.domElement.addEventListener('pointerleave', () => {
  pointerStart = null
})

registerSectorCardSelectionEvents(farmSectors, selectSector)

let renderFrameId = null

const renderFrame = () => {
  const deltaTime = Math.min(clock.getDelta(), 0.1)
  updateSectorStates(farmSectors, deltaTime, DEFAULT_SECTOR_FSM_CONFIG)
  updateSoilMoistureEffects(farmSectors)
  updateSprinklerRotation(farmSectors, deltaTime, SPRINKLER_ANGULAR_VELOCITY)
  updateWaterParticles(farmSectors, deltaTime)

  updateSectorFrame(farmSectors)
  updateOverview(farmSectors)

  if (selectedSector) selectionHelper.setFromObject(selectedSector)
  controls.update()
  renderer.render(scene, camera)
  renderFrameId = requestAnimationFrame(renderFrame)
}

renderFrameId = requestAnimationFrame(renderFrame)

window.addEventListener('pagehide', () => {
  if (renderFrameId !== null) cancelAnimationFrame(renderFrameId)
  disposeWaterParticleSystems(farmSectors)
  renderer.dispose()
}, { once: true })
