import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  server: {
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/*.sqlite*', '**/server/**'],
    },
  },
  build: { rollupOptions: { output: { inlineDynamicImports: true } }, chunkSizeWarningLimit: 720 },
})
