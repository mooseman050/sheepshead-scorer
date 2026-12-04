// "New version available — tap to update" (SPEC 5.10).
import { applyUpdate, useUpdateAvailable } from '../pwa'

export function UpdateBanner() {
  const available = useUpdateAvailable()
  if (!available) return null
  return (
    <button type="button" className="update-banner" onClick={applyUpdate}>
      New version available — tap to update
    </button>
  )
}
