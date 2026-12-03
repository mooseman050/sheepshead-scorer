/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The app is served from https://<user>.github.io/sheepshead-scorer/,
  // so every asset URL needs this prefix.
  base: '/sheepshead-scorer/',
  test: {
    environment: 'node',
  },
})
