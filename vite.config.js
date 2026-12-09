import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
  encoding: 'utf8',
}).trim()

export default defineConfig({
  define: {
    __IRRIGABOT_COMMIT__: JSON.stringify(commit),
  },
  build: {
    rolldownOptions: {
      input: {
        app: resolve(import.meta.dirname, 'index.html'),
        benchmark: resolve(import.meta.dirname, 'benchmark.html'),
      },
    },
  },
})
