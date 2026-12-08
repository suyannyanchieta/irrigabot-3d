export const SECTOR_STATES = Object.freeze({
  STOPPED: 'PARADO',
  IRRIGATING: 'IRRIGANDO',
  PAUSED: 'PAUSADO',
  COMPLETED: 'CONCLUIDO',
})

export const DEFAULT_SECTOR_FSM_CONFIG = Object.freeze({
  targetMoisture: 70,
  irrigationRate: 2,
  evaporationRate: 0.05,
  completionHysteresis: 5,
})

export function initializeSectorState(sector, config = DEFAULT_SECTOR_FSM_CONFIG) {
  if (!sector?.userData) throw new TypeError('sector deve expor userData.')

  validateFsmConfig(config)
  sector.userData.irrigationState = SECTOR_STATES.STOPPED
  sector.userData.isIrrigating = false
  sector.userData.targetMoisture = config.targetMoisture

  return sector.userData.irrigationState
}

export function transitionSectorState(sector, action, config = DEFAULT_SECTOR_FSM_CONFIG) {
  if (!sector?.userData) throw new TypeError('sector deve expor userData.')
  validateFsmConfig(config)

  const current = sector.userData.irrigationState ?? SECTOR_STATES.STOPPED

  if (action === 'START') {
    const moisture = clampMoisture(sector.userData.moisture)
    sector.userData.irrigationState = moisture >= config.targetMoisture
      ? SECTOR_STATES.COMPLETED
      : SECTOR_STATES.IRRIGATING
  } else if (action === 'PAUSE') {
    if (current === SECTOR_STATES.IRRIGATING) {
      sector.userData.irrigationState = SECTOR_STATES.PAUSED
    }
  } else if (action === 'STOP') {
    sector.userData.irrigationState = SECTOR_STATES.STOPPED
  } else {
    throw new RangeError(`Ação FSM desconhecida: ${action}`)
  }

  sector.userData.isIrrigating = sector.userData.irrigationState === SECTOR_STATES.IRRIGATING
  return sector.userData.irrigationState
}

export function updateSectorStates(sectors, deltaTime, config = DEFAULT_SECTOR_FSM_CONFIG) {
  if (!Array.isArray(sectors)) throw new TypeError('sectors deve ser um array.')
  if (!Number.isFinite(deltaTime) || deltaTime < 0) {
    throw new RangeError('deltaTime deve ser um número finito não negativo em segundos.')
  }
  validateFsmConfig(config)

  for (const sector of sectors) {
    if (!sector?.userData) continue

    const state = sector.userData.irrigationState ?? SECTOR_STATES.STOPPED
    let moisture = clampMoisture(sector.userData.moisture)

    if (state === SECTOR_STATES.IRRIGATING) {
      moisture += config.irrigationRate * deltaTime

      if (moisture >= config.targetMoisture) {
        moisture = config.targetMoisture
        sector.userData.irrigationState = SECTOR_STATES.COMPLETED
        sector.userData.isIrrigating = false
      }
    } else if (
      state === SECTOR_STATES.STOPPED
      || state === SECTOR_STATES.PAUSED
    ) {
      moisture -= config.evaporationRate * deltaTime
    } else if (state === SECTOR_STATES.COMPLETED) {
      const hysteresisLimit = config.targetMoisture - config.completionHysteresis
      if (moisture < hysteresisLimit) {
        sector.userData.irrigationState = SECTOR_STATES.STOPPED
        sector.userData.isIrrigating = false
      }
    }

    sector.userData.moisture = clampMoisture(moisture)
  }
}

export function getSectorActionLabel(state) {
  if (state === SECTOR_STATES.IRRIGATING) return 'Pausar irrigação'
  if (state === SECTOR_STATES.PAUSED) return 'Retomar irrigação'
  if (state === SECTOR_STATES.COMPLETED) return 'Irrigar novamente'
  return 'Iniciar irrigação'
}

function clampMoisture(moisture) {
  const numeric = Number(moisture)
  if (!Number.isFinite(numeric)) return 0
  return THREE_MATH_CLAMP(numeric, 0, 100)
}

function THREE_MATH_CLAMP(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum)
}

function validateFsmConfig(config) {
  const names = ['targetMoisture', 'irrigationRate', 'evaporationRate', 'completionHysteresis']
  for (const name of names) {
    if (!Number.isFinite(config?.[name]) || config[name] < 0) {
      throw new RangeError(`A configuração ${name} deve ser um número finito não negativo.`)
    }
  }
  if (config.targetMoisture > 100) {
    throw new RangeError('targetMoisture não pode exceder 100%.')
  }
}

