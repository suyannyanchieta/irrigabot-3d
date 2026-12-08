import * as THREE from 'three'
import {
  DEFAULT_SECTOR_FSM_CONFIG,
  SECTOR_STATES,
  getSectorActionLabel,
  transitionSectorState,
} from './sector-fsm.js'

export function resolveSectorById(sectors, sectorId) {
  if (!Array.isArray(sectors)) return null
  return sectors.find((sector) => sector?.userData?.sectorId === Number(sectorId)) ?? null
}

export function updateSectorCard(sector) {
  if (!sector?.userData) return

  const sectorId = sector.userData.sectorId
  const card = document.querySelector(`[data-sector-card="${sectorId}"]`)
  if (!card) return

  const state = sector.userData.irrigationState ?? SECTOR_STATES.STOPPED
  const isIrrigating = state === SECTOR_STATES.IRRIGATING
  const moisture = Number(sector.userData.moisture)

  card.classList.toggle('is-irrigating', isIrrigating)
  card.classList.toggle('is-paused', state === SECTOR_STATES.PAUSED)
  card.classList.toggle('is-completed', state === SECTOR_STATES.COMPLETED)
  card.querySelector('.sector-state').setAttribute('aria-live', 'polite')
  card.querySelector('.sector-state').innerHTML = `
    <span class="state-dot" aria-hidden="true"></span>
    ${state.charAt(0)}${state.slice(1).toLowerCase()}
  `

  const moistureStrong = card.querySelector('.sector-reading strong')
  moistureStrong.innerHTML = `${Number.isFinite(moisture) ? Math.round(moisture) : '—'}<small>%</small>`
  moistureStrong.setAttribute(
    'aria-label',
    Number.isFinite(moisture) ? `Umidade ${Math.round(moisture)} por cento` : 'Umidade indisponível',
  )

  const moistureBar = card.querySelector('.reading-track span')
  moistureBar.style.width = Number.isFinite(moisture)
    ? `${THREE.MathUtils.clamp(moisture, 0, 100)}%`
    : '0%'

  const button = card.querySelector('.sector-action')
  button.disabled = false
  button.textContent = getSectorActionLabel(state)
  button.setAttribute('aria-pressed', String(isIrrigating))
  button.setAttribute('aria-label', `${getSectorActionLabel(state)} no Setor ${String(sectorId).padStart(2, '0')}`)

  const stopButton = card.querySelector('.sector-stop-action')
  stopButton.disabled = state === SECTOR_STATES.STOPPED
  stopButton.setAttribute('aria-pressed', String(state === SECTOR_STATES.STOPPED))
  stopButton.setAttribute('aria-label', `Parar irrigação do Setor ${String(sectorId).padStart(2, '0')}`)
}

export function updateAllSectorCards(sectors) {
  if (!Array.isArray(sectors)) return
  for (const sector of sectors) updateSectorCard(sector)
}

export function updateOverview(sectors) {
  if (!Array.isArray(sectors)) return

  const activeCount = sectors.filter((sector) => sector?.userData?.isIrrigating).length
  const moistureValues = sectors
    .map((sector) => Number(sector?.userData?.moisture))
    .filter(Number.isFinite)
  const averageMoisture = moistureValues.length
    ? moistureValues.reduce((total, moisture) => total + moisture, 0) / moistureValues.length
    : null

  const activeMetric = document.querySelector('[data-active-count]')
  const averageMetric = document.querySelector('[data-average-moisture]')

  if (activeMetric) {
    activeMetric.textContent = String(activeCount).padStart(2, '0')
    activeMetric.classList.remove('metric-pending')
  }

  if (averageMetric) {
    averageMetric.textContent = averageMoisture === null ? '—' : `${Math.round(averageMoisture)}%`
    averageMetric.classList.toggle('metric-pending', averageMoisture === null)
  }

  const overviewNote = document.querySelector('.overview-note')
  if (overviewNote) {
    overviewNote.textContent = activeCount === 0
      ? 'Nenhum setor em irrigação'
      : `${activeCount} ${activeCount === 1 ? 'setor ativo' : 'setores ativos'}`
  }
}

export function registerSectorControlEvents(sectors, config = DEFAULT_SECTOR_FSM_CONFIG) {
  document.querySelectorAll('[data-sector-action]').forEach((button) => {
    button.addEventListener('click', () => {
      const sector = resolveSectorById(sectors, button.dataset.sectorAction)
      if (!sector) return

      const state = sector.userData.irrigationState
      if (state === SECTOR_STATES.IRRIGATING) {
        transitionSectorState(sector, 'PAUSE', config)
      } else {
        transitionSectorState(sector, 'START', config)
      }

      updateSectorCard(sector)
      updateOverview(sectors)
    })
  })

  document.querySelectorAll('[data-sector-stop]').forEach((button) => {
    button.addEventListener('click', () => {
      const sector = resolveSectorById(sectors, button.dataset.sectorStop)
      if (!sector) return

      transitionSectorState(sector, 'STOP', config)
      updateSectorCard(sector)
      updateOverview(sectors)
    })
  })
}

export function updateSectorSelection(sector, selectionHelper) {
  document.querySelectorAll('[data-sector-card]').forEach((card) => {
    const sectorId = Number(card.dataset.sectorCard)
    const isSelected = sector?.userData?.sectorId === sectorId
    card.classList.toggle('is-selected', isSelected)
    card.setAttribute('aria-current', isSelected ? 'true' : 'false')
  })

  if (!selectionHelper) return
  if (!(sector instanceof THREE.Group)) {
    selectionHelper.visible = false
    return
  }

  selectionHelper.setFromObject(sector)
  selectionHelper.visible = true
}

export function findSectorAtPointer(event, { renderer, camera, raycaster, pointer, sectors }) {
  if (!renderer?.domElement || !camera || !raycaster || !pointer || !Array.isArray(sectors)) return null

  const bounds = renderer.domElement.getBoundingClientRect()
  if (bounds.width === 0 || bounds.height === 0) return null

  pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1
  pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1

  raycaster.setFromCamera(pointer, camera)
  const intersections = raycaster.intersectObjects(sectors, true)

  for (const intersection of intersections) {
    let object = intersection.object
    while (object) {
      if (sectors.includes(object)) return object
      object = object.parent
    }
  }

  return null
}

export function registerSectorCardSelectionEvents(sectors, onSelect) {
  document.querySelectorAll('[data-sector-card]').forEach((card) => {
    const sectorId = Number(card.dataset.sectorCard)

    card.addEventListener('click', () => {
      const sector = resolveSectorById(sectors, sectorId)
      if (sector) onSelect(sector)
    })

    card.addEventListener('keydown', (event) => {
      if (event.target !== card) return
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      const sector = resolveSectorById(sectors, sectorId)
      if (sector) onSelect(sector)
    })
  })
}
