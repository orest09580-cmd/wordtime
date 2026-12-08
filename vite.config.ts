import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves the app from /<repo>/; set VITE_BASE in CI (e.g. "/wordtime/").
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
})
