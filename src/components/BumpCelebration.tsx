// The bump celebration's flash and shake (SPEC 5.8): a full-screen red and
// gold flash with a shaking "BUMPED!" and the phrase (or clip name). It goes
// away by itself after a few seconds, or with a tap. The flashing stays
// under 3 times a second (a safety limit for flashing screens), and people
// whose phones ask for less motion get a steady screen instead.
import { useEffect } from 'react'

/** How long the flash stays on screen. */
export const CELEBRATION_MS = 3_000

interface Props {
  caption: string
  onDone: () => void
}

export function BumpCelebration({ caption, onDone }: Props) {
  useEffect(() => {
    const t = window.setTimeout(onDone, CELEBRATION_MS)
    return () => window.clearTimeout(t)
  }, [onDone])

  return (
    <div className="bump-celebration" role="alert" onClick={onDone}>
      <div className="bump-celebration-inner">
        <p className="bump-celebration-title">BUMPED!</p>
        <p className="bump-celebration-caption">{caption}</p>
      </div>
    </div>
  )
}
