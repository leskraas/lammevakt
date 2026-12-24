import { createFileRoute, Link } from '@tanstack/react-router'
import { useRef, type ReactNode } from 'react'
import { barnIcon, chevronRight, dashedRing, icon } from '../icon'
import { MarkButtons } from '../MarkButtons'
import { Num } from '../parts'
import { Retry } from '../Retry'
import { ageAfterTime, clockTime, clockTimeWithSeconds, duration, MINUTE } from '../times'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/')({ component: Barn })

function Barn() {
  const { picture, age, state, silentFor, ask, now } = useNewest()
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
    side = picture && `Bilde ${atSecond}, ${duration(ageAfterTime(age)).flat().join('\u00a0')} gammelt`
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
    <main className="barn">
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
        <div className="words">
          <div className="number-row">{row}</div>
          <p className="lv-facts"><span>{fact}</span><span className="lv-muted">{side}</span></p>
        </div>
        <nav className="lv-ways">
          <Link className="lv-btn" to="/natta">Se natta</Link>
          <Link className="lv-btn" to="/merkinger">Merkinger</Link>
        </nav>
        {state === 'silent' && <Retry ask={ask} onGone={() => title.current?.focus()} />}
      </div>
      <Link to="/tall" className="lv-btn lv-bare lv-way">Tall for 7 dager{chevronRight}</Link>
      <MarkButtons now={now} onUndone={() => title.current?.focus({ preventScroll: true })} />
    </main>
  )
}

const ringWithDot = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /></>)
const ringWithSlash = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M6 18L18 6" /></>)
