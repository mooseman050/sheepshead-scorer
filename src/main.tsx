import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { UpdateBanner } from './components/UpdateBanner'
import { createFirebaseBackend } from './group/firebaseBackend'
import type { GroupBackend } from './group/types'
import { registerServiceWorker } from './pwa'
import { Root } from './Root.tsx'

registerServiceWorker()

/**
 * The shared database. While developing on a computer, add ?fake to the
 * address to use a pretend one instead (it forgets everything on reload).
 */
async function chooseBackend(): Promise<GroupBackend> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('fake')) {
    const { createMemoryBackend } = await import('./group/memoryBackend')
    const backend = createMemoryBackend()
    // For trying the scorer role on a computer: in the browser console,
    // fakeBackend.otherPhone('x').takeOver(...) pretends another phone took over,
    // and fakeBackend.offline = true / false pretends this phone lost signal.
    ;(window as unknown as { fakeBackend: unknown }).fakeBackend = backend
    return backend
  }
  return createFirebaseBackend()
}

void chooseBackend().then((backend) =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root backend={backend} />
      <UpdateBanner />
    </StrictMode>,
  ),
)
