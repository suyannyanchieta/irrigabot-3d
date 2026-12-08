import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_SECTOR_FSM_CONFIG,
  SECTOR_STATES,
  initializeSectorState,
  transitionSectorState,
  updateSectorStates,
} from '../src/sector-fsm.js'

function createSector(moisture = 35) {
  return { userData: { sectorId: 1, moisture, isIrrigating: false } }
}

test('initializes a sector in stopped state', () => {
  const sector = createSector()
  initializeSectorState(sector, DEFAULT_SECTOR_FSM_CONFIG)

  assert.equal(sector.userData.irrigationState, SECTOR_STATES.STOPPED)
  assert.equal(sector.userData.isIrrigating, false)
})

test('transitions stopped to irrigating and irrigating to paused', () => {
  const sector = createSector()
  initializeSectorState(sector, DEFAULT_SECTOR_FSM_CONFIG)

  transitionSectorState(sector, 'START', DEFAULT_SECTOR_FSM_CONFIG)
  assert.equal(sector.userData.irrigationState, SECTOR_STATES.IRRIGATING)
  assert.equal(sector.userData.isIrrigating, true)

  transitionSectorState(sector, 'PAUSE', DEFAULT_SECTOR_FSM_CONFIG)
  assert.equal(sector.userData.irrigationState, SECTOR_STATES.PAUSED)
  assert.equal(sector.userData.isIrrigating, false)
})

test('irrigation reaches target and completes', () => {
  const sector = createSector(69)
  initializeSectorState(sector, DEFAULT_SECTOR_FSM_CONFIG)
  transitionSectorState(sector, 'START', DEFAULT_SECTOR_FSM_CONFIG)

  updateSectorStates([sector], 1, DEFAULT_SECTOR_FSM_CONFIG)

  assert.equal(sector.userData.moisture, 70)
  assert.equal(sector.userData.irrigationState, SECTOR_STATES.COMPLETED)
  assert.equal(sector.userData.isIrrigating, false)
})

test('stopped and paused sectors lose moisture through evaporation', () => {
  const stopped = createSector(50)
  initializeSectorState(stopped, DEFAULT_SECTOR_FSM_CONFIG)
  updateSectorStates([stopped], 10, DEFAULT_SECTOR_FSM_CONFIG)
  assert.equal(stopped.userData.moisture, 49.5)

  const paused = createSector(50)
  initializeSectorState(paused, DEFAULT_SECTOR_FSM_CONFIG)
  transitionSectorState(paused, 'START', DEFAULT_SECTOR_FSM_CONFIG)
  transitionSectorState(paused, 'PAUSE', DEFAULT_SECTOR_FSM_CONFIG)
  updateSectorStates([paused], 10, DEFAULT_SECTOR_FSM_CONFIG)
  assert.equal(paused.userData.moisture, 49.5)
})

test('stop returns the sector to stopped state', () => {
  const sector = createSector()
  initializeSectorState(sector, DEFAULT_SECTOR_FSM_CONFIG)
  transitionSectorState(sector, 'START', DEFAULT_SECTOR_FSM_CONFIG)
  transitionSectorState(sector, 'STOP', DEFAULT_SECTOR_FSM_CONFIG)

  assert.equal(sector.userData.irrigationState, SECTOR_STATES.STOPPED)
  assert.equal(sector.userData.isIrrigating, false)
})

