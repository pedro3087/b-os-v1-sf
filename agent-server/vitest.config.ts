import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // The default forks pool intermittently fails to spawn workers on Windows
    // (tinypool `spawn UNKNOWN`); threads is stable everywhere we run.
    pool: 'threads',
  },
})
