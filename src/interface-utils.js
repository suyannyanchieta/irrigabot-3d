export function normalizeMoisture(moisture) {
  if (moisture === null || moisture === undefined || moisture === '') return null

  const numeric = typeof moisture === 'number' ? moisture : Number(moisture)
  if (!Number.isFinite(numeric)) return null

  return Math.min(Math.max(numeric, 0), 100)
}

export function formatMoisture(moisture) {
  const numeric = normalizeMoisture(moisture)
  if (numeric === null) return '—'

  return `${Math.round(numeric)}%`
}

export function calculateAverageMoisture(sectors) {
  if (!Array.isArray(sectors)) return null

  const moistureValues = sectors
    .map((sector) => normalizeMoisture(sector?.userData?.moisture))
    .filter((moisture) => moisture !== null)

  if (moistureValues.length === 0) return null

  return moistureValues.reduce((total, moisture) => total + moisture, 0) / moistureValues.length
}

export function countActiveSectors(sectors) {
  if (!Array.isArray(sectors)) return 0
  return sectors.filter((sector) => sector?.userData?.isIrrigating === true).length
}

export function resolveSectorById(sectors, sectorId) {
  if (!Array.isArray(sectors)) return null
  const numericSectorId = Number(sectorId)
  if (!Number.isFinite(numericSectorId)) return null
  return sectors.find((sector) => sector?.userData?.sectorId === numericSectorId) ?? null
}

export function mapSectorToCard(sectorId) {
  const numericSectorId = Number(sectorId)
  if (!Number.isFinite(numericSectorId)) return null

  return Object.freeze({
    sectorId: numericSectorId,
    cardSelector: `[data-sector-card="${numericSectorId}"]`,
    actionSelector: `[data-sector-action="${numericSectorId}"]`,
    stopSelector: `[data-sector-stop="${numericSectorId}"]`,
  })
}

export function mapSectorsToCards(sectors) {
  if (!Array.isArray(sectors)) return []

  return sectors
    .map((sector) => sector?.userData?.sectorId)
    .map(mapSectorToCard)
    .filter((card) => card !== null)
}
