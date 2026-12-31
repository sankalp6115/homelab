import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import homelabConfig from './src/config/homelab.json'

const backend = homelabConfig.backend || {}
const devTarget = `http://${backend.ip || '127.0.0.1'}:${backend.port || 3008}`

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: devTarget,
        changeOrigin: true,
      },
    },
  },
})
