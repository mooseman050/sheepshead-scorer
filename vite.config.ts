/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/** Every file in a folder and its subfolders, as paths relative to it. */
function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory()
      ? listFiles(full).map((f) => relative(dir, join(full, f)))
      : [name]
  })
}

/**
 * Builds sw.js (the offline copy of the app, SPEC 5.10) from pwa/sw.js,
 * filling in the list of the app's files and a version that changes whenever
 * any file changes. No extra library needed.
 */
function serviceWorker(): Plugin {
  let publicDir = ''
  return {
    name: 'sheepshead-service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle(_options, bundle) {
      const hash = createHash('sha256')
      const files: string[] = []
      for (const [fileName, item] of Object.entries(bundle).sort(([a], [b]) => a.localeCompare(b))) {
        if (fileName.endsWith('.map')) continue
        files.push(fileName)
        hash.update(fileName).update(item.type === 'chunk' ? item.code : item.source)
      }
      for (const fileName of listFiles(publicDir).sort()) {
        files.push(fileName.split('\\').join('/'))
        hash.update(fileName).update(readFileSync(join(publicDir, fileName)))
      }
      const version = hash.digest('hex').slice(0, 12)
      const source = readFileSync(new URL('./pwa/sw.js', import.meta.url), 'utf8')
        .replace('__VERSION__', JSON.stringify(version))
        .replace('__FILES__', JSON.stringify(files, null, 2))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), serviceWorker()],
  // The app is served from https://<user>.github.io/sheepshead-scorer/,
  // so every asset URL needs this prefix.
  base: '/sheepshead-scorer/',
  build: {
    // Firebase (the shared database) makes the app about 900 kB (275 kB
    // zipped). It's downloaded once and kept on the phone for offline use.
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: 'node',
  },
})
