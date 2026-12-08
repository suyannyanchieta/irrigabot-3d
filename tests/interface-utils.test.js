import assert from 'node:assert/strict'
import test from 'node:test'

import { getSectorActionLabel, SECTOR_STATES } from '../src/sector-fsm.js'
import {
  calculateAverageMoisture,
  countActiveSectors,
  formatMoisture,
  mapSectorToCard,
  mapSectorsToCards,
  normalizeMoisture,
  resolveSectorById,
} from '../src/interface-utils.js'

function createSector(sectorId, { moisture = 50, isIrrigating = false } = {}) {
  return {
    userData: {
      sectorId,
      moisture,
      isIrrigating,
    },
  }
}

test('formata umidade arredondada e limitada entre 0 e 100', () => {
  assert.equal(formatMoisture(42.4), '42%')
  assert.equal(formatMoisture(42.5), '43%')
  assert.equal(formatMoisture(-10), '0%')
  assert.equal(formatMoisture(125), '100%')
})

test('retorna marcador indisponível para umidade inválida ou ausente', () => {
  assert.equal(formatMoisture(null), '—')
  assert.equal(formatMoisture(undefined), '—')
  assert.equal(formatMoisture(Number.NaN), '—')
  assert.equal(formatMoisture('não informado'), '—')
})

test('gera os rótulos das ações para todos os estados da FSM', () => {
  assert.equal(getSectorActionLabel(SECTOR_STATES.STOPPED), 'Iniciar irrigação')
  assert.equal(getSectorActionLabel(SECTOR_STATES.IRRIGATING), 'Pausar irrigação')
  assert.equal(getSectorActionLabel(SECTOR_STATES.PAUSED), 'Retomar irrigação')
  assert.equal(getSectorActionLabel(SECTOR_STATES.COMPLETED), 'Irrigar novamente')
  assert.equal(getSectorActionLabel('ESTADO_DESCONHECIDO'), 'Iniciar irrigação')
})

test('calcula a média aritmética da umidade dos setores válidos', () => {
  const sectors = [
    createSector(1, { moisture: 20 }),
    createSector(2, { moisture: 40 }),
    createSector(3, { moisture: 60 }),
    createSector(4, { moisture: 80 }),
  ]

  assert.equal(calculateAverageMoisture(sectors), 50)
})

test('ignora umidade inválida e retorna null sem dados válidos', () => {
  const sectors = [
    createSector(1, { moisture: 25 }),
    createSector(2, { moisture: Number.NaN }),
    createSector(3, { moisture: null }),
  ]

  assert.equal(calculateAverageMoisture(sectors), 25)
  assert.equal(calculateAverageMoisture([createSector(1, { moisture: Number.NaN })]), null)
  assert.equal(calculateAverageMoisture(null), null)
})

test('conta apenas setores explicitamente ativos', () => {
  const sectors = [
    createSector(1, { isIrrigating: true }),
    createSector(2, { isIrrigating: false }),
    createSector(3, { isIrrigating: true }),
    createSector(4, {}),
  ]

  assert.equal(countActiveSectors(sectors), 2)
  assert.equal(countActiveSectors([]), 0)
  assert.equal(countActiveSectors(null), 0)
})

test('resolve um setor pelo identificador numérico', () => {
  const sectors = [createSector(1), createSector(2), createSector(3), createSector(4)]

  assert.strictEqual(resolveSectorById(sectors, '3'), sectors[2])
  assert.equal(resolveSectorById(sectors, 9), null)
  assert.equal(resolveSectorById(sectors, 'inválido'), null)
  assert.equal(resolveSectorById(null, 1), null)
})

test('mapeia setor para seletores dos cartão, ação e parada', () => {
  assert.deepEqual(mapSectorToCard(2), {
    sectorId: 2,
    cardSelector: '[data-sector-card="2"]',
    actionSelector: '[data-sector-action="2"]',
    stopSelector: '[data-sector-stop="2"]',
  })
  assert.equal(mapSectorToCard('inválido'), null)
})

test('mapeia os setores simulados para seus cartões', () => {
  const sectors = [createSector(1), createSector(2), createSector(3), createSector(4)]

  assert.deepEqual(
    mapSectorsToCards(sectors).map((card) => card.sectorId),
    [1, 2, 3, 4],
  )
  assert.deepEqual(mapSectorsToCards(sectors).map((card) => card.cardSelector), [
    '[data-sector-card="1"]',
    '[data-sector-card="2"]',
    '[data-sector-card="3"]',
    '[data-sector-card="4"]',
  ])
  assert.deepEqual(mapSectorsToCards(null), [])
})

test('normaliza a umidade para o intervalo de 0 a 100', () => {
  assert.equal(normalizeMoisture(-10), 0)
  assert.equal(normalizeMoisture(42), 42)
  assert.equal(normalizeMoisture(125), 100)
  assert.equal(normalizeMoisture(null), null)
  assert.equal(normalizeMoisture(Number.NaN), null)
  assert.equal(normalizeMoisture('não informado'), null)
})

test('aplica clamp antes da média e ignora valores vazios', () => {
  const sectors = [
    createSector(1, { moisture: -20 }),
    createSector(2, { moisture: 120 }),
    createSector(3, { moisture: '' }),
  ]

  assert.equal(calculateAverageMoisture(sectors), 50)
})
