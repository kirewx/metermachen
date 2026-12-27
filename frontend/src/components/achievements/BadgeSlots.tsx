import type { Achievement } from '../../api/client'
import { MAX_ABZEICHEN } from '../ui/AuszeichnungsBadges'

type Props = { achievements: Achievement[]; onToggle: (a: Achievement) => void }

/**
 * Unlocked achievements that can be worn next to a name, oldest first. Without
 * a stored unlock (`showcased` is null) there is nothing to put on or take off
 * yet, however far the numbers have come.
 */
function tragbare(achievements: Achievement[]): Achievement[] {
  return achievements
    .filter((a) => a.achieved && a.emoji && a.showcased != null)
    .sort((a, b) => (a.unlocked_at ?? '').localeCompare(b.unlocked_at ?? ''))
}

// The three badge slots on the own profile: tap a filled slot to take the badge
// off, tap one from the grid below to put it on.
export default function BadgeSlots({ achievements, onToggle }: Props) {
  const alle = tragbare(achievements)
  if (alle.length === 0) return null
  const getragen = alle.filter((a) => a.showcased).slice(0, MAX_ABZEICHEN)
  const voll = getragen.length >= MAX_ABZEICHEN
  const plaetze = Array.from({ length: MAX_ABZEICHEN }, (_, i) => getragen[i] ?? null)

  return (
    <div className="mb-4">
      <p className="text-xs text-ink-mute">
        Bis zu drei ausrüsten. Sie erscheinen überall neben deinem Namen.
      </p>
      <ul aria-label="Ausgerüstete Abzeichen" className="mt-3 grid grid-cols-3 gap-2">
        {plaetze.map((a, i) => (
          <li key={a?.key ?? `frei-${i}`}>
            {a ? (
              <button
                type="button"
                aria-label={`${a.title} ablegen`}
                onClick={() => onToggle(a)}
                className="flex h-full w-full flex-col items-center gap-1.5 rounded-2xl bg-surface px-1 py-3 text-center transition hover:opacity-80"
              >
                <span className="text-2xl leading-none">{a.emoji}</span>
                <span className="w-full truncate text-[11px] font-bold text-ink-soft">
                  {a.title}
                </span>
              </button>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-ink-mute/40 px-1 py-3 text-center">
                <span className="text-2xl leading-none text-ink-mute">+</span>
                <span className="text-[11px] font-bold text-ink-mute">Frei</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-4 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-ink-mute">
        Freigeschaltet · {alle.length}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {alle.map((a) => {
          const an = getragen.includes(a)
          return (
            <button
              key={a.key}
              type="button"
              aria-label={an ? `${a.title} ablegen` : `${a.title} ausrüsten`}
              aria-pressed={an}
              title={a.title}
              disabled={!an && voll}
              onClick={() => onToggle(a)}
              className={`flex h-10 w-10 items-center justify-center rounded-full text-lg transition disabled:opacity-30 ${
                an ? 'bg-accent/15 ring-2 ring-accent' : 'bg-surface hover:opacity-80'
              }`}
            >
              {a.emoji}
            </button>
          )
        })}
      </div>
      {voll && alle.length > MAX_ABZEICHEN && (
        <p className="mt-2 text-[11px] text-ink-mute">Lege eins ab, um zu tauschen.</p>
      )}
    </div>
  )
}
