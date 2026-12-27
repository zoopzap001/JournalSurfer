import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: {
      // jsPDF only uses vector text APIs in this app; exclude heavy optional deps.
      html2canvas: resolve(__dirname, 'src/shims/html2canvas.ts'),
      dompurify: resolve(__dirname, 'src/shims/dompurify.ts'),
    },
  },
})
