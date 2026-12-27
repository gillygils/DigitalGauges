import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative paths, so the build also works inside a phone app wrapper.
export default defineConfig({ base: './', plugins: [react()] })
