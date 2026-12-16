import { defineConfig } from 'vite'
export default defineConfig({
  base: '/pact-and-plunder/',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@dimforge/rapier')) return 'physics'
          if (id.includes('/three/build/')) return 'three'
        },
      },
    },
  },
})
