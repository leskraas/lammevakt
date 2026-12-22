import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

// Nitro makes the Vercel build; in dev the app runs in Vite alone.
export default defineConfig(({ command }) => ({
  plugins: [tanstackStart(), react(), command === 'build' && nitro()],
}))
