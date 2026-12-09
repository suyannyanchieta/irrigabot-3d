import * as THREE from 'three'
import {
  createEquipment,
} from './equipment.js'
import {
  createWaterParticleSystem,
  disposeWaterParticleSystems,
  updateSprinklerRotation,
  updateWaterParticles,
  WATER_PARTICLE_CONFIG,
} from './animations.js'
import { createIrrigationNetwork } from './irrigation.js'
import { createFarm } from './objects.js'
import { configureLighting } from './scene.js'
import { updateSoilMoistureEffects } from './shaders.js'
import {
  benchmarkRunsToCsv,
  GRAPHICS_BENCHMARK_CONFIG,
  GRAPHICS_BENCHMARK_SCENARIOS,
  summarizeBenchmarkRun,
  summarizeScenarioRepetitions,
} from './graphics-benchmark.js'
import './graphics-benchmark.css'

function getElement(selector) {
  const element = document.querySelector(selector)
  if (!element) throw new Error(`Elemento obrigatório não encontrado: ${selector}`)
  return element
}

const viewport = getElement('#benchmark-viewport')
const startButton = getElement('#start-benchmark')
const cancelButton = getElement('#cancel-benchmark')
const allButton = getElement('#run-all')
const exportButton = getElement('#export-csv')
const scenarioSelect = getElement('#scenario')
const repetitionsInput = getElement('#repetitions')
const widthInput = getElement('#resolution-width')
const heightInput = getElement('#resolution-height')
const statusMessage = getElement('#status-message')
const progressBar = getElement('#progress')
const progressMessage = getElement('#progress-message')
const resultsBody = getElement('#run-results')
const aggregateBody = getElement('#aggregate-results')

const scene = new THREE.Scene()
scene.background = new THREE.Color(0xeaf1e9)

const cameraTarget = new THREE.Vector3(3, 0, 0)
const camera = new THREE.PerspectiveCamera(45, 1920 / 1080, 0.1, 500)
const cameraOrbitRadius = Math.hypot(22 - cameraTarget.x, 24 - cameraTarget.z)
const cameraStartAngle = Math.atan2(24 - cameraTarget.z, 22 - cameraTarget.x)
const cameraHeight = 18
camera.position.set(22, cameraHeight, 24)
camera.lookAt(cameraTarget)

const renderer = new THREE.WebGLRenderer({ antialias: true })
renderer.setPixelRatio(GRAPHICS_BENCHMARK_CONFIG.pixelRatio)
renderer.shadowMap.enabled = true
renderer.outputColorSpace = THREE.SRGBColorSpace
viewport.appendChild(renderer.domElement)

const { sectors } = createFarm(scene)
const { pump, tank } = createEquipment(scene)
createIrrigationNetwork(scene, sectors, pump, tank)
configureLighting(scene, renderer)

for (const sector of sectors) {
  createWaterParticleSystem(sector, scene, WATER_PARTICLE_CONFIG)
}

const initialMoisture = sectors.map((sector) => sector.userData.moisture)
updateSoilMoistureEffects(sectors)
scene.updateMatrixWorld(true)

let renderConfig = {
  width: GRAPHICS_BENCHMARK_CONFIG.width,
  height: GRAPHICS_BENCHMARK_CONFIG.height,
}
let completedRuns = []
let plannedJobs = []
let currentJob = null
let currentJobIndex = 0
let jobFrameRequest = null
let experimentId = null
let isRunning = false
let configurationReady = false
let sceneReady = false

function waitForDefaultResources() {
  return new Promise((resolve, reject) => {
    const manager = THREE.DefaultLoadingManager
    const timeout = window.setTimeout(() => {
      restoreHandlers()
      reject(new Error('Os modelos e as texturas não terminaram de carregar em 60 segundos.'))
    }, 60_000)

    function restoreHandlers() {
      window.clearTimeout(timeout)
      manager.onLoad = previousOnLoad
      manager.onError = previousOnError
    }

    const previousOnLoad = manager.onLoad
    const previousOnError = manager.onError
    manager.onLoad = () => {
      restoreHandlers()
      resolve()
    }
    manager.onError = (url) => {
      restoreHandlers()
      reject(new Error(`Falha ao carregar um recurso gráfico: ${url}`))
    }
  })
}

function updateRenderConfiguration() {
  const width = Number(widthInput.value)
  const height = Number(heightInput.value)
  const gl = renderer.getContext()
  const maxRenderbufferSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  const maxViewportDimensions = gl.getParameter(gl.MAX_VIEWPORT_DIMS)

  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    throw new RangeError('Largura e altura devem ser inteiros positivos.')
  }

  if (
    width > maxRenderbufferSize
    || height > maxRenderbufferSize
    || width > maxViewportDimensions[0]
    || height > maxViewportDimensions[1]
  ) {
    throw new RangeError(
      `A GPU não suporta a resolução solicitada. Máximo informado: `
      + `${Math.min(maxRenderbufferSize, maxViewportDimensions[0])}×`
      + `${Math.min(maxRenderbufferSize, maxViewportDimensions[1])}.`,
    )
  }

  renderer.setPixelRatio(GRAPHICS_BENCHMARK_CONFIG.pixelRatio)
  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.updateProjectionMatrix()
  renderConfig = { width, height }
  renderer.render(scene, camera)
  configurationReady = true
  startButton.disabled = !sceneReady
  allButton.disabled = !sceneReady
  statusMessage.textContent = `Cena pronta · ${width}×${height} · pixel ratio 1`
}

function isRenderConfigurationStable() {
  return renderer.domElement.width === renderConfig.width
    && renderer.domElement.height === renderConfig.height
    && renderer.getPixelRatio() === GRAPHICS_BENCHMARK_CONFIG.pixelRatio
}

function setScenarioState(scenario) {
  for (const sector of sectors) {
    sector.userData.isIrrigating = sector.userData.sectorId <= scenario.activeSprinklers
    sector.userData.moisture = initialMoisture[sector.userData.sectorId - 1]
  }
}

function countActiveParticles() {
  let count = 0
  for (const sector of sectors) {
    const activeParticles = sector.userData.particleSystem?.userData?.particleActive ?? []
    for (const isActive of activeParticles) {
      if (isActive) count += 1
    }
  }
  return count
}

function getGpuName() {
  const gl = renderer.getContext()
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  if (!debugInfo) return 'Indisponível (extensão de identificação não exposta)'
  return gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)
}

function createMetadata(repetitionsPlanned) {
  return {
    experimentId,
    repetitionsPlanned,
    startedAt: new Date().toISOString(),
    browser: navigator.userAgent,
    gpu: getGpuName(),
    width: renderer.domElement.width,
    height: renderer.domElement.height,
    pixelRatio: renderer.getPixelRatio(),
    initialMoisture: [...initialMoisture],
    commit: __IRRIGABOT_COMMIT__,
  }
}

function setControlsDisabled(disabled) {
  startButton.disabled = disabled || !configurationReady
  allButton.disabled = disabled || !configurationReady
  scenarioSelect.disabled = disabled
  repetitionsInput.disabled = disabled
  widthInput.disabled = disabled
  heightInput.disabled = disabled
  cancelButton.disabled = !disabled
}

function updateRunProgress() {
  if (!currentJob) return

  const jobCount = plannedJobs.length
  const phaseProgress = currentJob.phase === 'warmup'
    ? Math.min((performance.now() - currentJob.warmupStartedAt) / GRAPHICS_BENCHMARK_CONFIG.warmupMs, 1)
    : Math.min(
      (performance.now() - currentJob.measurementStartedAt) / GRAPHICS_BENCHMARK_CONFIG.durationMs,
      1,
    )
  const overallProgress = (currentJobIndex + phaseProgress) / jobCount

  progressBar.value = overallProgress * 100
  progressMessage.textContent = currentJob.phase === 'warmup'
    ? `Cenário ${currentJob.scenario.id} · repetição ${currentJob.repetition}/${currentJob.repetitionsPlanned} · aquecimento`
    : `Cenário ${currentJob.scenario.id} · repetição ${currentJob.repetition}/${currentJob.repetitionsPlanned} · medição`
}

function appendResultRow(body, values) {
  const row = document.createElement('tr')
  for (const value of values) {
    const cell = document.createElement('td')
    cell.textContent = String(value)
    row.appendChild(cell)
  }
  body.appendChild(row)
}

function renderResults() {
  resultsBody.replaceChildren()
  for (const run of completedRuns) {
    appendResultRow(resultsBody, [
      run.scenario.id,
      run.scenario.name,
      `${run.repetition}/${run.metadata.repetitionsPlanned}`,
      run.fpsAverage.toFixed(2),
      run.fpsMinimum.toFixed(2),
      run.fpsMaximum.toFixed(2),
      run.frameTimeAverageMs.toFixed(2),
      run.frameTimeP95Ms.toFixed(2),
      run.frameTimeP99Ms.toFixed(2),
      run.drawCallsAverage.toFixed(1),
      run.trianglesAverage.toFixed(0),
      run.activeParticlesAverage.toFixed(1),
    ])
  }

  aggregateBody.replaceChildren()
  const summaries = summarizeScenarioRepetitions(completedRuns)
  for (const summary of summaries) {
    appendResultRow(aggregateBody, [
      summary.scenario.id,
      summary.scenario.name,
      `${summary.repetitionsCompleted}/${summary.repetitionsPlanned}`,
      summary.fpsAverage.toFixed(2),
      summary.fpsMinimum.toFixed(2),
      summary.fpsMaximum.toFixed(2),
      summary.frameTimeAverageMs.toFixed(2),
      summary.frameTimeP95Ms.toFixed(2),
      summary.frameTimeP99Ms.toFixed(2),
      summary.drawCallsAverage.toFixed(1),
      summary.trianglesAverage.toFixed(0),
      summary.activeParticlesAverage.toFixed(1),
    ])
  }
  exportButton.disabled = completedRuns.length === 0
}

function finishJob(now) {
  if (!currentJob) return

  const run = summarizeBenchmarkRun({
    scenario: currentJob.scenario,
    repetition: currentJob.repetition,
    samples: currentJob.samples,
    elapsedMs: now - currentJob.measurementStartedAt,
    metadata: currentJob.metadata,
  })

  completedRuns.push(run)
  renderResults()
  currentJobIndex += 1

  if (currentJobIndex >= plannedJobs.length) {
    currentJob = null
    isRunning = false
    for (const sector of sectors) sector.userData.isIrrigating = false
    setControlsDisabled(false)
    progressBar.value = 100
    progressMessage.textContent = 'Execução concluída.'
    statusMessage.textContent = 'Execução concluída. Dados coletados e disponíveis para exportação.'
    renderer.render(scene, camera)
    return
  }

  beginNextJob()
}

function beginNextJob() {
  const job = plannedJobs[currentJobIndex]
  if (!job) return

  setScenarioState(job.scenario)
  updateSoilMoistureEffects(sectors)
  currentJob = {
    ...job,
    phase: 'warmup',
    warmupStartedAt: performance.now(),
    metadata: createMetadata(job.repetitionsPlanned),
    lastFrameAt: null,
    measurementStartedAt: null,
    lastSampleAt: null,
    samples: [],
  }
  updateRunProgress()
}

function stopRun(message, wasInvalidated = false) {
  if (!isRunning) return

  if (jobFrameRequest !== null) cancelAnimationFrame(jobFrameRequest)
  jobFrameRequest = null
  currentJob = null
  plannedJobs = []
  isRunning = false
  for (const sector of sectors) sector.userData.isIrrigating = false
  setControlsDisabled(false)
  progressMessage.textContent = wasInvalidated
    ? 'Execução invalidada; repetição em andamento descartada.'
    : 'Execução cancelada; repetição em andamento descartada.'
  statusMessage.textContent = message
  if (!renderer.getContext().isContextLost()) renderer.render(scene, camera)
}

function animateBenchmarkFrame() {
  if (!isRunning || !currentJob) return

  if (document.visibilityState !== 'visible') {
    stopRun('Medição invalidada porque a aba ficou em segundo plano.', true)
    return
  }
  if (!isRenderConfigurationStable()) {
    stopRun('Medição invalidada porque a resolução do buffer mudou.', true)
    return
  }
  if (renderer.getContext().isContextLost()) {
    stopRun('Medição invalidada porque o contexto WebGL foi perdido.', true)
    return
  }

  const now = performance.now()
  const elapsedSincePreviousFrame = currentJob.lastFrameAt === null
    ? 0
    : Math.max(0, now - currentJob.lastFrameAt)
  currentJob.lastFrameAt = now

  if (
    currentJob.phase === 'warmup'
    && now - currentJob.warmupStartedAt >= GRAPHICS_BENCHMARK_CONFIG.warmupMs
  ) {
    currentJob.phase = 'measurement'
    currentJob.measurementStartedAt = now
    currentJob.lastSampleAt = now
    currentJob.samples = []
  }

  const cameraElapsedMs = now - currentJob.warmupStartedAt
  const orbitAngle = cameraStartAngle
    + cameraElapsedMs / GRAPHICS_BENCHMARK_CONFIG.cameraOrbitPeriodMs * Math.PI * 2
  camera.position.set(
    cameraTarget.x + cameraOrbitRadius * Math.cos(orbitAngle),
    cameraTarget.y + cameraHeight,
    cameraTarget.z + cameraOrbitRadius * Math.sin(orbitAngle),
  )
  camera.lookAt(cameraTarget)

  setScenarioState(currentJob.scenario)
  updateSoilMoistureEffects(sectors)
  const animationDelta = Math.min(elapsedSincePreviousFrame / 1000, 0.1)
  updateSprinklerRotation(sectors, animationDelta, Math.PI / 2)
  updateWaterParticles(sectors, animationDelta)

  const renderStartedAt = performance.now()
  renderer.render(scene, camera)
  const renderCpuMs = performance.now() - renderStartedAt

  if (currentJob.phase === 'measurement' && now > currentJob.measurementStartedAt) {
    const frameTimeMs = now - currentJob.lastSampleAt
    currentJob.lastSampleAt = now
    currentJob.samples.push({
      elapsedMs: now - currentJob.measurementStartedAt,
      frameTimeMs,
      renderCpuMs,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      activeParticles: countActiveParticles(),
    })

    if (now - currentJob.measurementStartedAt >= GRAPHICS_BENCHMARK_CONFIG.durationMs) {
      finishJob(now)
      jobFrameRequest = isRunning ? requestAnimationFrame(animateBenchmarkFrame) : null
      return
    }
  }

  updateRunProgress()
  jobFrameRequest = requestAnimationFrame(animateBenchmarkFrame)
}

function startPlan(scenarios) {
  if (!configurationReady || !sceneReady) {
    statusMessage.textContent = 'A configuração gráfica ainda não está pronta.'
    return
  }
  if (document.visibilityState !== 'visible') {
    statusMessage.textContent = 'Traga esta aba para primeiro plano antes de iniciar.'
    return
  }

  const repetitions = Number(repetitionsInput.value)
  if (!Number.isInteger(repetitions) || repetitions < GRAPHICS_BENCHMARK_CONFIG.repetitions) {
    statusMessage.textContent = 'São necessárias pelo menos três repetições por cenário.'
    return
  }
  if (!isRenderConfigurationStable()) {
    statusMessage.textContent = 'A resolução do buffer não corresponde à configuração escolhida.'
    return
  }

  experimentId = new Date().toISOString()
  plannedJobs = scenarios.flatMap((scenario) =>
    Array.from({ length: repetitions }, (_, index) => ({
      scenario,
      repetition: index + 1,
      repetitionsPlanned: repetitions,
    })),
  )
  currentJobIndex = 0
  isRunning = true
  setControlsDisabled(true)
  statusMessage.textContent = 'Execução iniciada. Não altere a aba nem a configuração de resolução.'
  beginNextJob()
  jobFrameRequest = requestAnimationFrame(animateBenchmarkFrame)
}

function exportCsv() {
  if (completedRuns.length === 0) return
  const csv = benchmarkRunsToCsv(completedRuns)
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `irrigabot-graphics-benchmark-${new Date().toISOString().replaceAll(':', '-')}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}

async function initialize() {
  const resourcesReady = waitForDefaultResources()
  for (const sector of sectors) sector.userData.isIrrigating = false

  widthInput.value = String(GRAPHICS_BENCHMARK_CONFIG.width)
  heightInput.value = String(GRAPHICS_BENCHMARK_CONFIG.height)
  repetitionsInput.value = String(GRAPHICS_BENCHMARK_CONFIG.repetitions)
  scenarioSelect.replaceChildren(...GRAPHICS_BENCHMARK_SCENARIOS.map((scenario) => {
    const option = document.createElement('option')
    option.value = scenario.id
    option.textContent = `${scenario.id} · ${scenario.name} (${scenario.activeSprinklers} ativos)`
    return option
  }))

  getElement('#warmup-duration').textContent =
    `${GRAPHICS_BENCHMARK_CONFIG.warmupMs / 1000} s`
  getElement('#measurement-duration').textContent =
    `${GRAPHICS_BENCHMARK_CONFIG.durationMs / 1000} s`
  getElement('#shadow-map-size').textContent = '2048 × 2048 · PCF'

  updateRenderConfiguration()
  statusMessage.textContent = 'Aguardando modelos, texturas e compilação dos shaders…'
  await resourcesReady
  await renderer.compileAsync(scene, camera)
  updateSoilMoistureEffects(sectors)
  renderer.render(scene, camera)
  sceneReady = true
  startButton.disabled = false
  allButton.disabled = false
  configurationReady = true
  statusMessage.textContent = `Cena pronta · ${renderConfig.width}×${renderConfig.height} · pixel ratio 1`
}

startButton.addEventListener('click', () => {
  const scenario = GRAPHICS_BENCHMARK_SCENARIOS.find(
    (item) => item.id === scenarioSelect.value,
  )
  if (!scenario) {
    statusMessage.textContent = 'Selecione um cenário válido.'
    return
  }
  startPlan([scenario])
})

allButton.addEventListener('click', () => startPlan(GRAPHICS_BENCHMARK_SCENARIOS))
cancelButton.addEventListener('click', () => {
  stopRun('Execução cancelada pelo usuário.')
})
exportButton.addEventListener('click', exportCsv)

for (const input of [widthInput, heightInput]) {
  input.addEventListener('change', () => {
    try {
      updateRenderConfiguration()
    } catch (error) {
      configurationReady = false
      startButton.disabled = true
      allButton.disabled = true
      statusMessage.textContent = error.message
    }
  })
}

document.addEventListener('visibilitychange', () => {
  if (isRunning && document.visibilityState !== 'visible') {
    stopRun('Medição invalidada porque a aba ficou em segundo plano.', true)
  }
})

renderer.domElement.addEventListener('webglcontextlost', () => {
  stopRun('Medição invalidada porque o contexto WebGL foi perdido.', true)
})

window.addEventListener('pagehide', () => {
  if (jobFrameRequest !== null) cancelAnimationFrame(jobFrameRequest)
  disposeWaterParticleSystems(sectors)
  renderer.dispose()
}, { once: true })

initialize().catch((error) => {
  console.error('Falha ao inicializar o benchmark gráfico.', error)
  configurationReady = false
  startButton.disabled = true
  allButton.disabled = true
  statusMessage.textContent = `Falha ao preparar a cena: ${error.message}`
})
