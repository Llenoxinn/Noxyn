import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The default CSS minifier folds font-stretch: 75% into the font shorthand, which only takes keywords, so the
  // browser drops the whole declaration and the condensed headings are lost. The app is served locally.
  build: { cssMinify: false },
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
