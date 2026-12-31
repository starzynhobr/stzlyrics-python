import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: 'frontend',
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: { port: 1427, strictPort: true },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'chrome120',
    rollupOptions: { input: ['index.html', 'overlay.html', 'plugin.html', 'menu.html'].map((page) => fileURLToPath(new URL(`frontend/${page}`, import.meta.url))) },
  },
})
