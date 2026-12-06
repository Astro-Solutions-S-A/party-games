import { randomBytes } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// One id per client build. The server reports the id found in the dist it
// serves (build-id.json), so client and server always compare the same bundle.
const buildId = process.env.BUILD_ID ?? `${Date.now().toString(36)}-${randomBytes(4).toString('hex')}`

const emitBuildId = (): Plugin => ({
  name: 'emit-build-id',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'build-id.json',
      source: JSON.stringify({ buildId }),
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), emitBuildId()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  build: {
    target: ['chrome111', 'safari16'],
  },
})
