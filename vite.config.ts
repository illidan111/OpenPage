import { designStudio } from './studio/vite.mjs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react(), designStudio()],
  test: { css: { include: /site\.css/ } },
})
