import assert from 'node:assert/strict'
import test from 'node:test'

import {
  benchmarkRunsToCsv,
  GRAPHICS_BENCHMARK_SCENARIOS,
  summarizeBenchmarkRun,
  summarizeScenarioRepetitions,
} from '../src/graphics-benchmark.js'

const metadata = {
  experimentId: 'experiment-1',
  repetitionsPlanned: 3,
  startedAt: '2026-12-09T00:00:00.000Z',
  browser: 'test browser',
  gpu: 'test "gpu"',
  width: 1920,
  height: 1080,
  pixelRatio: 1,
  initialMoisture: [35, 35, 35, 35],
  commit: 'abc1234',
}

const samples = [
  { elapsedMs: 10, frameTimeMs: 10, renderCpuMs: 2, drawCalls: 20, triangles: 500, activeParticles: 6 },
  { elapsedMs: 30, frameTimeMs: 20, renderCpuMs: 4, drawCalls: 22, triangles: 550, activeParticles: 10 },
  { elapsedMs: 60, frameTimeMs: 30, renderCpuMs: 6, drawCalls: 24, triangles: 600, activeParticles: 14 },
]

test('exposes required and complementary active-sprinkler scenarios', () => {
  assert.deepEqual(
    GRAPHICS_BENCHMARK_SCENARIOS.map(({ id, activeSprinklers }) => [id, activeSprinklers]),
    [['A', 0], ['B', 4], ['C', 1], ['D', 2]],
  )
})

test('computes average FPS from frames over measured elapsed time and nearest-rank frame percentiles', () => {
  const summary = summarizeBenchmarkRun({
    scenario: GRAPHICS_BENCHMARK_SCENARIOS[0],
    repetition: 1,
    samples,
    elapsedMs: 60,
    metadata,
  })

  assert.equal(summary.fpsAverage, 50)
  assert.ok(Math.abs(summary.fpsMinimum - (1000 / 30)) < 1e-10)
  assert.equal(summary.fpsMaximum, 100)
  assert.equal(summary.frameTimeAverageMs, 20)
  assert.equal(summary.frameTimeP95Ms, 30)
  assert.equal(summary.frameTimeP99Ms, 30)
  assert.equal(summary.renderCpuAverageMs, 4)
  assert.equal(summary.drawCallsAverage, 22)
  assert.equal(summary.trianglesAverage, 550)
  assert.equal(summary.activeParticlesMaximum, 14)
})

test('does not publish a scenario aggregate until the planned repetitions are complete', () => {
  const runs = [1, 2, 3].map((repetition) =>
    summarizeBenchmarkRun({
      scenario: GRAPHICS_BENCHMARK_SCENARIOS[1],
      repetition,
      samples,
      elapsedMs: 60,
      metadata,
    }),
  )

  assert.equal(summarizeScenarioRepetitions(runs.slice(0, 2)).length, 0)
  const [summary] = summarizeScenarioRepetitions(runs)
  assert.equal(summary.repetitionsCompleted, 3)
  assert.equal(summary.frameCount, 9)
  assert.equal(summary.fpsAverage, 50)
})

test('exports raw frame records and both per-run and repeated-scenario summaries as CSV', () => {
  const runs = [1, 2, 3].map((repetition) =>
    summarizeBenchmarkRun({
      scenario: GRAPHICS_BENCHMARK_SCENARIOS[0],
      repetition,
      samples,
      elapsedMs: 60,
      metadata,
    }),
  )
  const csv = benchmarkRunsToCsv(runs)

  assert.match(csv, /tipo_registro,experimento,cenario/)
  assert.match(csv, /repeticao,experiment-1,A/)
  assert.match(csv, /quadro,experiment-1,A/)
  assert.match(csv, /scenario_summary|agregado/)
  assert.match(csv, /"test ""gpu"""/)
})

test('rejects empty or invalid timing samples instead of producing success-shaped metrics', () => {
  assert.throws(
    () => summarizeBenchmarkRun({
      scenario: GRAPHICS_BENCHMARK_SCENARIOS[0],
      repetition: 1,
      samples: [],
      elapsedMs: 60,
      metadata,
    }),
    /ao menos um quadro/,
  )
  assert.throws(
    () => summarizeBenchmarkRun({
      scenario: GRAPHICS_BENCHMARK_SCENARIOS[0],
      repetition: 1,
      samples: [{ ...samples[0], frameTimeMs: 0 }],
      elapsedMs: 60,
      metadata,
    }),
    /intervalo entre quadros/,
  )
})
