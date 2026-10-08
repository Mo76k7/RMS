import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
  ],
  esbuild: {
    // Keep console and debugger available for production diagnostics
    drop: [],
  },
  resolve: {
    dedupe: ['react', 'react-dom', 'react-router-dom'],
  },
}))