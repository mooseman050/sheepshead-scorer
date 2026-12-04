// Players in seat order. Reorder by dragging the ☰ handle, or with ▲ ▼.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Player } from '../engine'

interface Props {
  players: Player[]
  /** Move the player at seat position `from` to `to` (0-based). */
  onMove: (from: number, to: number) => void
  /** Extra buttons at the end of a row (Remove, Edit…). */
  actions?: (player: Player, index: number) => ReactNode
  /** Shown under the row, e.g. an edit form. */
  below?: (player: Player, index: number) => ReactNode
}

export function SeatList({ players, onMove, actions, below }: Props) {
  const rowRefs = useRef(new Map<string, HTMLLIElement>())
  const [dragId, setDragId] = useState<string | null>(null)
  // Refs so the window listeners always see the latest values.
  const latest = useRef({ players, onMove })
  latest.current = { players, onMove }

  useEffect(() => {
    if (!dragId) return

    function onPointerMove(e: PointerEvent) {
      e.preventDefault()
      const { players: list, onMove: move } = latest.current
      const from = list.findIndex((p) => p.id === dragId)
      const rects = list.map((p) => rowRefs.current.get(p.id)?.getBoundingClientRect())
      let to = rects.findIndex((r) => r && e.clientY >= r.top && e.clientY < r.bottom)
      if (to === -1) {
        const first = rects[0]
        to = first && e.clientY < first.top ? 0 : list.length - 1
      }
      if (from !== -1 && to !== from) move(from, to)
    }
    function stop() {
      setDragId(null)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', stop)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
    }
  }, [dragId])

  return (
    <ol className="seat-list">
      {players.map((p, i) => (
        <li
          key={p.id}
          ref={(el) => {
            if (el) rowRefs.current.set(p.id, el)
            else rowRefs.current.delete(p.id)
          }}
          className={`seat-row${dragId === p.id ? ' dragging' : ''}${p.active ? '' : ' left-game'}`}
        >
          <div className="seat-main">
            <button
              type="button"
              className="drag-handle"
              aria-label={`Drag to move ${p.name}`}
              onPointerDown={(e) => {
                e.preventDefault()
                setDragId(p.id)
              }}
            >
              ☰
            </button>
            <span className="seat-number">{i + 1}</span>
            <span className="seat-who">
              <span className="seat-name">{p.name}</span>
              <span className="nick small">{p.nickname}</span>
            </span>
            <span className="seat-buttons">
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${p.name} up`}
                disabled={i === 0}
                onClick={() => onMove(i, i - 1)}
              >
                ▲
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Move ${p.name} down`}
                disabled={i === players.length - 1}
                onClick={() => onMove(i, i + 1)}
              >
                ▼
              </button>
              {actions?.(p, i)}
            </span>
          </div>
          {below?.(p, i)}
        </li>
      ))}
    </ol>
  )
}
