import { createFileRoute, Link } from '@tanstack/react-router'
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { clockTime, clockTimeWithSeconds, duration, MINUTE } from '../times'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/')({ component: Barn })

function Barn() {
  const { picture, age, state, silentFor, ask } = useNewest()
  const title = useRef<HTMLHeadingElement>(null)
  const blind = state === 'blind'
  const old = blind || (picture !== null && state !== 'seeing' && age >= MINUTE)
  const at = picture && clockTime(picture.receivedAt, age)
  const atSecond = picture && clockTimeWithSeconds(picture.receivedAt, age)

  let chip: ReactNode, row: ReactNode, fact: ReactNode, side: ReactNode
  if (state === 'silent') {
    chip = <>{dashedRing}Vet ikke</>
    row = <Num ms={silentFor} words="uten svar" />
    fact = 'Får ikke kontakt med Lammevakt'
    side = picture && `Bilde ${atSecond}, ${duration(age).flat().join('\u00a0')} gammelt`
  } else if (state === 'fetching') {
    row = <h2 className="lv-h2">Henter siste bilde</h2>
  } else if (state === 'waiting') {
    chip = <>{dashedRing}Venter</>
    row = <h2 className="lv-h2">Venter på det første bildet</h2>
    fact = 'Kameraet har ikke sendt noe ennå.'
  } else if (blind) {
    chip = <>{ringWithSlash}Ser ikke fjøset</>
    row = <Num ms={age} words="uten bilder" over />
    fact = `Ingen bilder siden ${at}`
    side = 'Grense 10 min'
  } else {
    chip = age < MINUTE ? <>{ringWithDot}Kameraet sender</> : <>{dashedRing}Venter</>
    row = <Num ms={age} words="siden siste bilde" />
    fact = `Kom ${atSecond}`
    side = 'Grense 10 min'
  }

  return (
    <main>
      <header className="lv-top">
        <h1 className="lv-h1" ref={title} tabIndex={-1}>Fjøset</h1>
        <p className={blind ? 'lv-chip lv-over' : 'lv-chip'} role="status">{chip}</p>
      </header>
      <div className="lv-shot">
        {picture ? (
          <img className={old ? 'lv-img lv-old' : 'lv-img'} decoding="sync" src={picture.src} alt={`${old ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`} />
        ) : (
          <div className="no-picture">{barnIcon}</div>
        )}
        {old && <span className="lv-tag">Gammelt bilde, {at}</span>}
      </div>
      <div className="say">
        <div className="number-row">{row}</div>
        <p className="lv-facts"><span>{fact}</span><span className="lv-muted">{side}</span></p>
        <Link className="lv-btn" to="/natta">Se natta</Link>
        {state === 'silent' && <Retry ask={ask} onGone={() => title.current?.focus()} />}
      </div>
    </main>
  )
}

const Num = ({ ms, words, over }: { ms: number; words: string; over?: boolean }) => (
  <p className={over ? 'lv-num lv-over' : 'lv-num'}>
    <span className="lv-big">
      {duration(ms).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>{words}</span>
  </p>
)

function Retry({ ask, onGone }: { ask: () => Promise<void>; onGone: () => void }) {
  const [busy, setBusy] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  // Cleaned up while the button is still on the page, so the focus can move on instead of being lost.
  useLayoutEffect(() => {
    const mine = button.current
    return () => {
      if (document.activeElement === mine) onGone()
    }
  }, [])

  async function retry() {
    if (busy) return
    setBusy(true)
    await Promise.all([ask(), new Promise((done) => setTimeout(done, 600))]) // long enough to be read
    setBusy(false)
  }
  return <button className="lv-btn" ref={button} type="button" aria-disabled={busy} onClick={retry}>{busy ? 'Prøver' : 'Prøv igjen'}</button>
}

const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)
const ringWithDot = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /></>)
const ringWithSlash = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M6 18L18 6" /></>)
const dashedRing = icon(20, 2, <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />)
const barnIcon = icon(56, 1.3, <><path d="M3 20V9.5L12 4l9 5.5V20" /><path d="M8 20v-7h8v7" /><path d="M8 13l8 7M16 13l-8 7" /></>)
