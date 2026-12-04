// Facts about the phone the app is running on (SPEC 5.13).

/** True when the app was opened from the home screen (not in Safari or Chrome). */
export function isInstalledApp(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

/** True on an iPhone or iPad (iPads can pretend to be Macs, so check for a touch screen). */
export function isApple(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

/** The app's own address, e.g. https://mooseman050.github.io/sheepshead-scorer/ */
export function appAddress(): string {
  if (typeof location === 'undefined') return 'https://mooseman050.github.io/sheepshead-scorer/' // tests
  return new URL(import.meta.env.BASE_URL, location.origin).href
}

/** Copies text so it can be pasted elsewhere. False if the phone wouldn't allow it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Whether this browser lets the app read what was copied (with a tap on Paste). */
export function canPaste(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function'
}
