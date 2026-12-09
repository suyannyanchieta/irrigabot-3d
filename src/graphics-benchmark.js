export const GRAPHICS_BENCHMARK_CONFIG = Object.freeze({
  width: 1920,
  height: 1080,
  pixelRatio: 1,
  warmupMs: 10_000,
  durationMs: 60_000,
  repetitions: 3,
  cameraOrbitPeriodMs: 60_000,
})

export const GRAPHICS_BENCHMARK_SCENARIOS = Object.freeze([
  Object.freeze({ id: 'A', name: 'Repouso', activeSprinklers: 0 }),
  Object.freeze({ id: 'B', name: 'Carga máxima', activeSprinklers: 4 }),
  Object.freeze({ id: 'C', name: 'Um aspersor', activeSprinklers: 1 }),
  Object.freeze({ id: 'D', name: 'Dois aspersores', activeSprinklers: 2 }),
])

function average(values) {
  return values.reduce((total, value) => total + value, 0) / values.length
}

function percentile(values, percentileValue) {
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.max(0, Math.ceil(percentileValue * sorted.length) - 1)]
}

export function summarizeBenchmarkRun({ scenario, repetition, samples, elapsedMs, metadata }) {
  if (!scenario || !Array.isArray(samples) || samples.length === 0) {
    throw new TypeError('Um cenário e ao menos um quadro medido são necessários.')
  }
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) {
    throw new RangeError('A duração medida deve ser um número finito positivo.')
  }

  for (const sample of samples) {
    if (!Number.isFinite(sample.frameTimeMs) || sample.frameTimeMs <= 0) {
      throw new RangeError('O intervalo entre quadros deve ser finito e positivo.')
    }

    for (const metric of ['renderCpuMs', 'drawCalls', 'triangles', 'activeParticles']) {
      if (!Number.isFinite(sample[metric]) || sample[metric] < 0) {
        throw new RangeError(`A métrica ${metric} deve ser finita e não negativa.`)
      }
    }
  }

  const frameTimes = samples.map((sample) => sample.frameTimeMs)
  const fpsValues = frameTimes.map((frameTimeMs) => 1000 / frameTimeMs)

  return {
    scenario,
    repetition,
    samples,
    elapsedMs,
    frameCount: samples.length,
    fpsAverage: samples.length * 1000 / elapsedMs,
    fpsMinimum: Math.min(...fpsValues),
    fpsMaximum: Math.max(...fpsValues),
    frameTimeAverageMs: average(frameTimes),
    frameTimeP95Ms: percentile(frameTimes, 0.95),
    frameTimeP99Ms: percentile(frameTimes, 0.99),
    renderCpuAverageMs: average(samples.map((sample) => sample.renderCpuMs)),
    drawCallsAverage: average(samples.map((sample) => sample.drawCalls)),
    trianglesAverage: average(samples.map((sample) => sample.triangles)),
    activeParticlesAverage: average(samples.map((sample) => sample.activeParticles)),
    activeParticlesMaximum: Math.max(...samples.map((sample) => sample.activeParticles)),
    metadata,
  }
}

export function summarizeScenarioRepetitions(runs) {
  const groups = new Map()

  for (const run of runs) {
    const key = `${run.metadata.experimentId}:${run.scenario.id}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(run)
  }

  const summaries = []

  for (const repetitions of groups.values()) {
    const firstRun = repetitions[0]
    const repetitionsPlanned = firstRun.metadata.repetitionsPlanned
    if (repetitions.length < repetitionsPlanned) continue

    const samples = repetitions.flatMap((run) => run.samples)
    const elapsedMs = repetitions.reduce((total, run) => total + run.elapsedMs, 0)
    summaries.push({
      ...summarizeBenchmarkRun({
        scenario: firstRun.scenario,
        repetition: 'agregado',
        samples,
        elapsedMs,
        metadata: firstRun.metadata,
      }),
      repetitionsCompleted: repetitions.length,
      repetitionsPlanned,
    })
  }

  return summaries
}

const CSV_COLUMNS = [
  'tipo_registro',
  'experimento',
  'cenario',
  'descricao_cenario',
  'aspersores_ativos',
  'repeticao',
  'repeticoes_concluidas',
  'repeticoes_planejadas',
  'quadro',
  'tempo_decorrido_ms',
  'intervalo_quadro_ms',
  'fps_instantaneo',
  'tempo_cpu_render_ms',
  'draw_calls',
  'triangulos',
  'particulas_ativas',
  'quadros',
  'tempo_total_ms',
  'fps_medio',
  'fps_minimo',
  'fps_maximo',
  'frame_time_medio_ms',
  'frame_time_p95_ms',
  'frame_time_p99_ms',
  'tempo_cpu_render_medio_ms',
  'draw_calls_medio',
  'triangulos_medio',
  'particulas_ativas_media',
  'particulas_ativas_maximo',
  'validade',
  'data_inicio',
  'navegador',
  'gpu',
  'resolucao',
  'pixel_ratio',
  'umidade_inicial_por_setor',
  'commit',
]

function csvCell(value) {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function runCsvRow(run, recordType) {
  const repetitionsCompleted = recordType === 'scenario_summary'
    ? run.repetitionsCompleted
    : ''
  const repetitionsPlanned = run.metadata.repetitionsPlanned

  return {
    tipo_registro: recordType,
    experimento: run.metadata.experimentId,
    cenario: run.scenario.id,
    descricao_cenario: run.scenario.name,
    aspersores_ativos: run.scenario.activeSprinklers,
    repeticao: recordType === 'scenario_summary' ? 'agregado' : run.repetition,
    repeticoes_concluidas: repetitionsCompleted,
    repeticoes_planejadas: repetitionsPlanned,
    quadros: run.frameCount,
    tempo_total_ms: run.elapsedMs,
    fps_medio: run.fpsAverage,
    fps_minimo: run.fpsMinimum,
    fps_maximo: run.fpsMaximum,
    frame_time_medio_ms: run.frameTimeAverageMs,
    frame_time_p95_ms: run.frameTimeP95Ms,
    frame_time_p99_ms: run.frameTimeP99Ms,
    tempo_cpu_render_medio_ms: run.renderCpuAverageMs,
    draw_calls_medio: run.drawCallsAverage,
    triangulos_medio: run.trianglesAverage,
    particulas_ativas_media: run.activeParticlesAverage,
    particulas_ativas_maximo: run.activeParticlesMaximum,
    validade: 'valido',
    data_inicio: run.metadata.startedAt,
    navegador: run.metadata.browser,
    gpu: run.metadata.gpu,
    resolucao: `${run.metadata.width}x${run.metadata.height}`,
    pixel_ratio: run.metadata.pixelRatio,
    umidade_inicial_por_setor: run.metadata.initialMoisture.join('|'),
    commit: run.metadata.commit,
  }
}

export function benchmarkRunsToCsv(runs) {
  const rows = []

  for (const run of runs) {
    rows.push(runCsvRow(run, 'repeticao'))

    run.samples.forEach((sample, index) => {
      rows.push({
        tipo_registro: 'quadro',
        experimento: run.metadata.experimentId,
        cenario: run.scenario.id,
        descricao_cenario: run.scenario.name,
        aspersores_ativos: run.scenario.activeSprinklers,
        repeticao: run.repetition,
        quadro: index + 1,
        tempo_decorrido_ms: sample.elapsedMs,
        intervalo_quadro_ms: sample.frameTimeMs,
        fps_instantaneo: 1000 / sample.frameTimeMs,
        tempo_cpu_render_ms: sample.renderCpuMs,
        draw_calls: sample.drawCalls,
        triangulos: sample.triangles,
        particulas_ativas: sample.activeParticles,
        validade: 'valido',
        data_inicio: run.metadata.startedAt,
        navegador: run.metadata.browser,
        gpu: run.metadata.gpu,
        resolucao: `${run.metadata.width}x${run.metadata.height}`,
        pixel_ratio: run.metadata.pixelRatio,
        umidade_inicial_por_setor: run.metadata.initialMoisture.join('|'),
        commit: run.metadata.commit,
      })
    })
  }

  for (const summary of summarizeScenarioRepetitions(runs)) {
    rows.push(runCsvRow(summary, 'scenario_summary'))
  }

  return [
    CSV_COLUMNS.join(','),
    ...rows.map((row) => CSV_COLUMNS.map((column) => csvCell(row[column])).join(',')),
  ].join('\r\n')
}
