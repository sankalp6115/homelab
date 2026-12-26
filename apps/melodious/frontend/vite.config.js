import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@aura3d': path.resolve(__dirname, '../music_to_3d_8d_upgrade'),
    },
  },
  server: {
    fs: {
      allow: ['..'],
    },
  },
})
