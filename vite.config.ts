import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative asset paths: the built folder works at a domain root *and* inside
  // a subdirectory, so it can be uploaded anywhere as-is.
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
  },
})
