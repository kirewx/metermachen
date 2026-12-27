import { useEffect, useState } from 'react'
import type { WrapCardData } from './cards'
import WrapCard from './WrapCard'

type Props = { cards: WrapCardData[]; name: string; onClose: () => void }

// Full-screen story: tap the right side to go on, the left to go back.
export default function WrapViewer({ cards, name, onClose }: Props) {
  const [index, setIndex] = useState(0)
  const letzte = index === cards.length - 1
  const weiter = () => setIndex((i) => Math.min(i + 1, cards.length - 1))
  const zurueck = () => setIndex((i) => Math.max(i - 1, 0))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, cards.length - 1))
      else if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0))
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [cards.length, onClose])

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-black">
      <div className="relative h-dvh w-full max-w-[430px] overflow-hidden sm:my-auto sm:h-[min(100dvh,860px)] sm:rounded-[34px]">
        <WrapCard card={cards[index]} name={name}>
          {letzte ? (
            <button
              type="button"
              onClick={onClose}
              className="relative z-20 w-full rounded-2xl bg-[var(--wa)] py-3.5 text-[15px] font-bold text-[#001014]"
            >
              Fertig
            </button>
          ) : (
            <p className="text-right font-mono text-[10.5px] font-bold uppercase tracking-[0.1em] text-white/40">
              Tippen für weiter
            </p>
          )}
        </WrapCard>
        {/* Tap zones lie over the card, below the header and the "Fertig" button. */}
        <button
          type="button"
          aria-label="Zurück"
          onClick={zurueck}
          className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-default"
        />
        <button
          type="button"
          aria-label="Weiter"
          onClick={weiter}
          className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-default"
        />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center gap-3 px-6 pt-5">
          <div
            role="progressbar"
            aria-label="Karte"
            aria-valuemin={1}
            aria-valuenow={index + 1}
            aria-valuemax={cards.length}
            className="flex flex-1 gap-1.5"
          >
            {cards.map((c, i) => (
              <span
                key={c.kind}
                className={`h-[3px] flex-1 rounded-full bg-white ${i <= index ? '' : 'opacity-25'}`}
              />
            ))}
          </div>
          <button
            type="button"
            aria-label="Schließen"
            onClick={onClose}
            className="pointer-events-auto -mr-2 flex h-8 w-8 items-center justify-center rounded-full text-lg text-white/70 hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  )
}
