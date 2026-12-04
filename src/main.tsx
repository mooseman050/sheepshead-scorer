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
    return createMemoryBackend()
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
