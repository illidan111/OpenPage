import { designStudio } from './studio/vite.mjs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { index: 'index.html', 'studio-storage': 'src/studioStorage.tsx' },
    output: { entryFileNames: chunk => chunk.name === 'studio-storage' ? 'assets/studio-storage.js' : 'assets/[name]-[hash].js' } } },
  plugins: [react(), designStudio()],
  test: { include: ['tests/**/*.test.ts'], css: { include: /site\.css/ } },
})
