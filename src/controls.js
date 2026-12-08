import * as THREE from 'three'
import {
  DEFAULT_SECTOR_FSM_CONFIG,
  SECTOR_STATES,
  getSectorActionLabel,
  transitionSectorState,
} from './sector-fsm.js'

const sectorCardCache = new Map()
const overviewCache = {}

function getSectorCardCache(sectorId) {
  if (sectorCardCache.has(sectorId)) return sectorCardCache.get(sectorId)

  const card = document.querySelector(`[data-sector-card="${sectorId}"]`)
  if (!card) return null

  const cache = {
    card,
    stateElement: card.querySelector('.sector-state'),
    moistureStrong: card.querySelector('.sector-reading strong'),
    moistureBar: card.querySelector('.reading-track span'),
    button: card.querySelector('.sector-action'),
    stopButton: card.querySelector('.sector-stop-action'),
    stateSignature: null,
    moistureSignature: null,
    selectedSignature: null,
  }
  sectorCardCache.set(sectorId, cache)
  return cache
}

function setAttributeIfChanged(element, name, value) {
  const nextValue = String(value)
  if (element?.getAttribute(name) !== nextValue) {
    element.setAttribute(name, nextValue)
  }
}

function setTextIfChanged(element, value) {
  const nextValue = String(value)
  if (element?.textContent !== nextValue) element.textContent = nextValue
}

export function resolveSectorById(sectors, sectorId) {
  if (!Array.isArray(sectors)) return null
  return sectors.find((sector) => sector?.userData?.sectorId === Number(sectorId)) ?? null
}

export function updateSectorCardState(sector) {
  if (!sector?.userData) return

  const sectorId = sector.userData.sectorId
  const cache = getSectorCardCache(sectorId)
  if (!cache) return

  const state = sector.userData.irrigationState ?? SECTOR_STATES.STOPPED
  const isIrrigating = state === SECTOR_STATES.IRRIGATING
  const actionLabel = getSectorActionLabel(state)

  if (cache.stateSignature !== state) {
    cache.card.classList.toggle('is-irrigating', isIrrigating)
    cache.card.classList.toggle('is-paused', state === SECTOR_STATES.PAUSED)
    cache.card.classList.toggle('is-completed', state === SECTOR_STATES.COMPLETED)

    if (cache.stateElement) {
      cache.stateElement.setAttribute('aria-live', 'polite')
      cache.stateElement.innerHTML = `
        <span class="state-dot" aria-hidden="true"></span>
        ${state.charAt(0)}${state.slice(1).toLowerCase()}
      `
    }

    if (cache.button) {
      cache.button.disabled = false
      setTextIfChanged(cache.button, actionLabel)
      setAttributeIfChanged(cache.button, 'aria-pressed', isIrrigating)
      setAttributeIfChanged(
        cache.button,
        'aria-label',
        `${actionLabel} no Setor ${String(sectorId).padStart(2, '0')}`,
      )
    }

    if (cache.stopButton) {
      const isStopped = state === SECTOR_STATES.STOPPED
      cache.stopButton.disabled = isStopped
      setAttributeIfChanged(cache.stopButton, 'aria-pressed', isStopped)
      setAttributeIfChanged(
        cache.stopButton,
        'aria-label',
        `Parar irrigação do Setor ${String(sectorId).padStart(2, '0')}`,
      )
    }

    cache.stateSignature = state
  }
}

export function updateSectorCardMoisture(sector) {
  if (!sector?.userData) return

  const cache = getSectorCardCache(sector.userData.sectorId)
  if (!cache) return

  const moisture = Number(sector.userData.moisture)
  const roundedMoisture = Number.isFinite(moisture) ? Math.round(moisture) : null
  const barWidth = Number.isFinite(moisture)
    ? `${Math.round(THREE.MathUtils.clamp(moisture, 0, 100))}%`
    : '0%'
  const signature = `${roundedMoisture}:${barWidth}`

  if (cache.moistureSignature === signature) return

  if (cache.moistureStrong) {
    cache.moistureStrong.innerHTML = roundedMoisture === null
      ? '—<small>%</small>'
      : `${roundedMoisture}<small>%</small>`
    setAttributeIfChanged(
      cache.moistureStrong,
      'aria-label',
      roundedMoisture === null
        ? 'Umidade indisponível'
        : `Umidade ${roundedMoisture} por cento`,
    )
  }

  if (cache.moistureBar?.style.width !== barWidth) {
    cache.moistureBar.style.width = barWidth
  }

  cache.moistureSignature = signature
}

export function updateSectorCard(sector) {
  updateSectorCardState(sector)
  updateSectorCardMoisture(sector)
}

export function updateSectorFrame(sectors) {
  if (!Array.isArray(sectors)) return
  for (const sector of sectors) {
    updateSectorCardState(sector)
    updateSectorCardMoisture(sector)
  }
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

  overviewCache.activeMetric ??= document.querySelector('[data-active-count]')
  overviewCache.averageMetric ??= document.querySelector('[data-average-moisture]')
  overviewCache.overviewNote ??= document.querySelector('.overview-note')

  const activeText = String(activeCount).padStart(2, '0')
  if (overviewCache.activeMetric && overviewCache.activeMetric.textContent !== activeText) {
    overviewCache.activeMetric.textContent = activeText
  }
  if (overviewCache.activeMetric?.classList.contains('metric-pending')) {
    overviewCache.activeMetric.classList.remove('metric-pending')
  }

  const averageText = averageMoisture === null ? '—' : `${Math.round(averageMoisture)}%`
  if (overviewCache.averageMetric && overviewCache.averageMetric.textContent !== averageText) {
    overviewCache.averageMetric.textContent = averageText
  }
  if (overviewCache.averageMetric) {
    const isPending = averageMoisture === null
    if (overviewCache.averageMetric.classList.contains('metric-pending') !== isPending) {
      overviewCache.averageMetric.classList.toggle('metric-pending', isPending)
    }
  }

  const overviewText = activeCount === 0
    ? 'Nenhum setor em irrigação'
    : `${activeCount} ${activeCount === 1 ? 'setor ativo' : 'setores ativos'}`
  setTextIfChanged(overviewCache.overviewNote, overviewText)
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
  for (const [sectorId, cache] of sectorCardCache) {
    const isSelected = sector?.userData?.sectorId === sectorId
    const signature = isSelected ? 'selected' : 'unselected'
    if (cache.selectedSignature === signature) continue

    cache.card.classList.toggle('is-selected', isSelected)
    cache.card.setAttribute('aria-current', isSelected ? 'true' : 'false')
    cache.selectedSignature = signature
  }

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
