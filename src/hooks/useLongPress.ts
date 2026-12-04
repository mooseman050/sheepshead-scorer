// "Press and hold": calls `onLongPress` after the finger stays down for a moment.
// A normal tap calls `onTap` instead. Moving the finger (scrolling) cancels it.
import { useEffect, useRef, type MouseEvent, type PointerEvent, type TouchEvent } from 'react'

/** How long to hold, in milliseconds. */
const HOLD_MS = 450
/** How far the finger may move (in pixels) and still count as holding. */
const MOVE_LIMIT = 10

export function useLongPress(onLongPress: () => void, onTap?: () => void) {
  const timer = useRef<number | undefined>(undefined)
  const start = useRef<{ x: number; y: number } | null>(null)
  const held = useRef(false)
  // Always call the latest callbacks.
  const latest = useRef({ onLongPress, onTap })
  latest.current = { onLongPress, onTap }

  function cancel() {
    window.clearTimeout(timer.current)
    timer.current = undefined
    start.current = null
  }
  useEffect(() => cancel, [])

  return {
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0) return
      cancel()
      held.current = false
      start.current = { x: e.clientX, y: e.clientY }
      timer.current = window.setTimeout(() => {
        held.current = true
        start.current = null
        navigator.vibrate?.(25) // a little buzz on Android; iPhones ignore it
        latest.current.onLongPress()
      }, HOLD_MS)
    },
    onPointerMove(e: PointerEvent) {
      const s = start.current
      if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_LIMIT) cancel()
    },
    onPointerUp: cancel,
    // After a long press, lifting the finger must not "tap" whatever just
    // opened under it (like a menu button). Cancelling touchend stops that tap.
    onTouchEnd(e: TouchEvent) {
      if (held.current) {
        e.preventDefault()
        held.current = false
      }
    },
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    // Stop the phone's own long-press menu (copy / share) from appearing.
    onContextMenu(e: MouseEvent) {
      e.preventDefault()
    },
    onClick() {
      // The click that follows a long press is not a tap.
      if (held.current) {
        held.current = false
        return
      }
      latest.current.onTap?.()
    },
  }
}
