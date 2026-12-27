import type { CSSProperties, ReactNode } from 'react'
import { formatDauer, formatTag, type WrapCardData } from './cards'

// The recap cards keep their own fixed colours, whatever theme the app is in:
// cyan like the app, gold only for a challenge win.
const CYAN = { '--wa': '#00e5ff', '--wh': '#0b3b46', '--wm': '#06141a' } as CSSProperties
const GOLD = { '--wa': '#ffd84a', '--wh': '#51430c', '--wm': '#161306' } as CSSProperties

const zahl = (n: number) => Math.round(n).toLocaleString('de-DE')

function Kicker({ children }: { children: ReactNode }) {
  return (
    <p className="mt-6 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--wa)] opacity-80">
      {children}
    </p>
  )
}

function Satz({ children }: { children: ReactNode }) {
  return <p className="mt-10 max-w-[18rem] text-lg font-semibold leading-snug">{children}</p>
}

function Gross({ children, klein }: { children: ReactNode; klein?: boolean }) {
  return (
    <p
      className={`mt-3 font-display font-bold leading-[0.9] tabular-nums text-[var(--wa)] ${
        klein ? 'text-6xl' : 'text-[7.5rem]'
      }`}
    >
      {children}
    </p>
  )
}

function Zeile({ children }: { children: ReactNode }) {
  return <p className="mt-2 font-display text-2xl font-bold tracking-wide">{children}</p>
}

function Text({ children }: { children: ReactNode }) {
  return <p className="mt-4 max-w-[19rem] text-[15px] leading-relaxed text-white/60">{children}</p>
}

function Chip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.07] px-3.5 py-3">
      <p className="font-mono text-[9.5px] font-bold uppercase tracking-[0.1em] text-white/50">
        {label}
      </p>
      <p className="mt-1.5 font-display text-[22px] font-bold leading-none">{value}</p>
    </div>
  )
}

function Inhalt({ card, name }: { card: WrapCardData; name: string }) {
  switch (card.kind) {
    case 'saison':
      return (
        <>
          <Kicker>Deine Saison {card.label}</Kicker>
          <Satz>Du hast diese Saison ordentlich Meter gemacht.</Satz>
          <Gross>{zahl(card.totalMm)}</Gross>
          <Zeile>METERMACHER-METER</Zeile>
          <Text>
            <b className="text-white">
              {zahl(card.activities)} {card.activities === 1 ? 'Aktivität' : 'Aktivitäten'}
            </b>{' '}
            an{' '}
            <b className="text-white">
              {zahl(card.days)} {card.days === 1 ? 'Tag' : 'Tagen'}
            </b>
            .
            {card.bestWeekMm !== null && (
              <>
                {' '}
                Deine stärkste Woche brachte <b className="text-white">{zahl(card.bestWeekMm)} MM</b>.
              </>
            )}
          </Text>
        </>
      )
    case 'laengste':
      return (
        <>
          <Kicker>Deine längste Einheit</Kicker>
          <Satz>An diesem Tag wolltest du gar nicht mehr aufhören.</Satz>
          <Gross>
            {zahl(card.km)}
            <span className="ml-2 text-4xl">km</span>
          </Gross>
          <Zeile>
            {card.category.toUpperCase()} · {formatTag(card.date).toUpperCase()}
          </Zeile>
          {card.andereZeit && (
            <Text>
              Am längsten unterwegs warst du bei{' '}
              <b className="text-white">{card.andereZeit.category}</b> am{' '}
              {formatTag(card.andereZeit.date)}.
            </Text>
          )}
          <div className="mt-auto grid grid-cols-2 gap-2">
            <Chip label="Längste Strecke" value={`${zahl(card.km)} km`} />
            {card.minutes !== null && <Chip label="Längste Zeit" value={formatDauer(card.minutes)} />}
          </div>
        </>
      )
    case 'sportmix': {
      const summe = card.rows.reduce((s, r) => s + r.mm, 0) || 1
      return (
        <>
          <Kicker>Dein Sport-Mix</Kicker>
          <Satz>Dein Herz schlägt für</Satz>
          <Gross klein>{card.top.toUpperCase()}</Gross>
          <div className="mt-6 flex h-3.5 gap-[3px] overflow-hidden rounded-full">
            {card.rows.map((r) => (
              <span
                key={r.name}
                className="h-full rounded"
                style={{ width: `${(r.mm / summe) * 100}%`, background: r.color }}
              />
            ))}
          </div>
          <ul className="mt-4 space-y-2 text-[15px] text-white/70">
            {card.rows.map((r) => (
              <li key={r.name} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: r.color }} />
                  <span className="truncate">{r.name}</span>
                </span>
                <b className="shrink-0 font-display text-lg text-white">{zahl(r.mm)} MM</b>
              </li>
            ))}
          </ul>
          <div className="mt-auto grid grid-cols-2 gap-2">
            <Chip label="Sportarten" value={String(card.count)} />
            {card.typ && <Chip label="Dein Typ" value={card.typ} />}
          </div>
        </>
      )
    }
    case 'abzeichen':
      return (
        <>
          <Kicker>Abzeichen &amp; Meilensteine</Kicker>
          <Satz>Gesammelt hast du auch.</Satz>
          {card.count > 0 && (
            <>
              <Gross>{zahl(card.count)}</Gross>
              <Zeile>ABZEICHEN FREIGESCHALTET</Zeile>
              <div className="mt-5 flex flex-wrap gap-2.5">
                {card.emojis.map((e, i) => (
                  <span
                    key={`${e}-${i}`}
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.07] text-2xl"
                  >
                    {e}
                  </span>
                ))}
              </div>
            </>
          )}
          <ul className="mt-6 space-y-2.5 text-[15px] text-white/75">
            {card.milestones.map((m) => (
              <li key={m} className="flex items-center gap-2.5">
                <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--wa)] text-[11px] font-bold text-black">
                  ✓
                </span>
                Meilenstein „{m}“ erreicht
              </li>
            ))}
          </ul>
        </>
      )
    case 'challenge':
      return (
        <>
          <Kicker>{card.won ? 'Challenge gewonnen' : 'Challenge geschafft'}</Kicker>
          <Satz>
            {card.won ? 'Und einmal standest du ganz oben.' : 'Und ein Ziel hast du auch geknackt.'}
          </Satz>
          <p className="mt-6 text-[5.5rem] leading-none">{card.won ? '🏆' : '✅'}</p>
          <Gross klein>{card.won ? 'SIEGER' : 'GESCHAFFT'}</Gross>
          <Zeile>{card.title.toUpperCase()}</Zeile>
          <Text>
            Beendet am {formatTag(card.periodEnd)}.
            {card.more > 0 && (
              <>
                {' '}
                Dazu {card.more === 1 ? 'kommt' : 'kommen'}{' '}
                <b className="text-white">
                  {card.more === 1 ? 'eine weitere Challenge' : `${card.more} weitere Challenges`}
                </b>
                , die du geschafft hast.
              </>
            )}
          </Text>
        </>
      )
    case 'ueberblick':
      return (
        <>
          <Kicker>Deine Saison {card.label} auf einen Blick</Kicker>
          <Satz>Stark, {name}. Auf die nächste Runde.</Satz>
          <dl className="mt-6">
            {card.rows.map((r) => (
              <div
                key={r.label}
                className="flex items-baseline justify-between gap-3 border-b border-white/10 py-3"
              >
                <dt className="text-[15px] text-white/65">{r.label}</dt>
                <dd className="text-right font-display text-xl font-bold">{r.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )
  }
}

type Props = { card: WrapCardData; name: string; children?: ReactNode }

/** One story card. `children` is the footer the viewer adds (e.g. the "Fertig" button). */
export default function WrapCard({ card, name, children }: Props) {
  const gold = card.kind === 'challenge' && card.won
  return (
    <div
      style={{
        ...(gold ? GOLD : CYAN),
        background: 'radial-gradient(120% 70% at 85% 0%, var(--wh) 0%, var(--wm) 45%, #04080a 100%)',
      }}
      className="flex h-full flex-col px-6 pb-6 pt-11 text-[#f2fbfd]"
    >
      {/* Own column, so a card's chips (mt-auto) sit right above the footer. */}
      <div className="flex min-h-0 flex-1 flex-col">
        <Inhalt card={card} name={name} />
      </div>
      {children && <div className="pt-4">{children}</div>}
    </div>
  )
}
