import { useState } from 'react'
import type { Auszeichnung } from '../../api/client'

/** Nobody wears more than three badges; the server enforces it, this guards old data. */
export const MAX_ABZEICHEN = 3

type Props = {
  liste: Auszeichnung[]
  /**
   * Where the popover hangs: 'selbst' (default) next to the emoji, 'eltern' spans
   * the nearest positioned ancestor — for narrow rows, where a fixed-width popover
   * would stick out of the screen.
   */
  anker?: 'selbst' | 'eltern'
}

/**
 * The one place that renders badges next to a name — emoji for now; swap the
 * rendering here once there are real badge designs.
 * Popover on hover and tap: "Hattrick — Drei Aktivitäten…"
 */
export default function AuszeichnungsBadges({ liste, anker = 'selbst' }: Props) {
  const [offen, setOffen] = useState<number | null>(null)
  if (liste.length === 0) return null
  const eltern = anker === 'eltern'
  return (
    <span className={`shrink-0 text-xs ${eltern ? '' : 'relative ml-1.5'}`}>
      {liste.slice(0, MAX_ABZEICHEN).map((a, i) => (
        <span
          key={`${a.emoji}-${i}`}
          role="button"
          tabIndex={0}
          className="cursor-help"
          onMouseEnter={() => setOffen(i)}
          onMouseLeave={() => setOffen((o) => (o === i ? null : o))}
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
            setOffen((o) => (o === i ? null : i))
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setOffen((o) => (o === i ? null : i))
          }}
        >
          {a.emoji}
          {offen === i && (
            <span
              className={`absolute bottom-full left-0 z-40 mb-1.5 rounded-xl border border-line bg-card p-2 text-left shadow-lg ${
                eltern ? 'right-0' : 'w-56'
              }`}
            >
              <span className="block text-xs font-bold text-ink">{a.title}</span>
              <span className="block text-[11px] font-normal text-ink-mute">
                {a.description}
              </span>
            </span>
          )}
        </span>
      ))}
    </span>
  )
}
