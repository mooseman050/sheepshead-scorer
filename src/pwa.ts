// Offline copy and updates (SPEC 5.10). Talks to the service worker (pwa/sw.js).
import { useSyncExternalStore } from 'react'

let waiting: ServiceWorker | null = null
/** True once "tap to update" was tapped; only then does the page reload. */
let updateRequested = false
const listeners = new Set<() => void>()

function setWaiting(worker: ServiceWorker | null) {
  waiting = worker
  listeners.forEach((l) => l())
}

/** Starts the offline copy. Only in the built app, never while developing. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return

  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // The new version took over after "tap to update": load it. (On the very
    // first visit the offline copy also takes over; no reload is needed then.)
    if (!updateRequested || reloading) return
    reloading = true
    location.reload()
  })

  window.addEventListener('load', async () => {
    try {
      // updateViaCache 'none': always ask the server for a fresh sw.js, so updates are never missed.
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, {
        updateViaCache: 'none',
      })
      // A new version is waiting only if an old one is running (not on the very first visit).
      const check = () => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting)
      }
      check()
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') check()
        })
      })
      // Look for a new version whenever the app comes back on screen, and every hour.
      const lookForUpdate = () => void reg.update().catch(() => {})
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') lookForUpdate()
      })
      setInterval(lookForUpdate, 60 * 60 * 1000)
    } catch {
      // No offline copy (e.g. private browsing). The app still works online.
    }
  })
}

/** Switches to the new version (the page reloads once it has taken over). */
export function applyUpdate(): void {
  updateRequested = true
  waiting?.postMessage({ type: 'SKIP_WAITING' })
}

/** True when a new version is downloaded and waiting. */
export function useUpdateAvailable(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => waiting !== null,
    () => false,
  )
}
