import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The popup. scanner.config.js builds the script that runs on the page.
export default defineConfig({
  root: import.meta.dirname,
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true, modulePreload: false },
})
