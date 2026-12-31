import { copyFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const here = import.meta.dirname
export default defineConfig({
  root: here,
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: { entry: 'src/scanner.js', formats: ['iife'], name: 'unmaskScanner', fileName: () => 'scanner.js' },
  },
  // The demo shop uses the same scanner, so it can be shown without the extension.
  plugins: [{ name: 'copy-to-demo', closeBundle: () => copyFileSync(here + '/dist/scanner.js', here + '/../demo-shop/scanner.js') }],
})
