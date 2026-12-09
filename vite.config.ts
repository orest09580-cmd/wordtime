import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Every build gets its own id: the app compares it with version.json on the server to know a new version is out.
const BUILD_ID = String(Date.now())

const versionFile = (): Plugin => ({
  name: 'wt-version',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v: BUILD_ID }) })
  },
})

// GitHub Pages serves the app from /<repo>/; set VITE_BASE in CI (e.g. "/wordtime/").
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  define: { __APP_VERSION__: JSON.stringify(BUILD_ID) },
  plugins: [react(), versionFile()],
})
