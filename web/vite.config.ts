import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5180',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
    // Heavy imports (mermaid, katex, sql.js) plus a loaded machine need more than the 5 s default.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
