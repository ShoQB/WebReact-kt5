import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Все запросы к /auth и /protected проксируются на локальный mock-бэкенд
// (server/index.js), поэтому в коде клиента пути выглядят как /auth/login и т.д.
const apiProxy = {
  '/auth': { target: 'http://localhost:3001', changeOrigin: true },
  '/protected': { target: 'http://localhost:3001', changeOrigin: true },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
  },
})
