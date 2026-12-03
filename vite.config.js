import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: { rollupOptions: { output: { manualChunks: { genlayer: ['genlayer-js'], viem: ['viem'] } } } },
})
