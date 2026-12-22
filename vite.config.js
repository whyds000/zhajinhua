import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: {fs: {deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tmp/**']}},
  build: {rollupOptions:{output:{manualChunks: {three:['three']}}},chunkSizeWarningLimit:620}
})
