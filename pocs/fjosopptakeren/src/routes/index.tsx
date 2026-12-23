import { createFileRoute } from '@tanstack/react-router'
import { Fragment, type ReactNode } from 'react'
import { pictureUrl } from '../api'
import { clockTime, clockTimeWithSeconds, duration, MINUTE } from '../times'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/')({ component: Barn })

function Barn() {
  const { picture, age, recent } = useNewest()

  let chip: ReactNode, row: ReactNode, fact: ReactNode, limit: ReactNode
  if (!recent) {
    row = <h2 className="lv-h2">Henter siste bilde</h2>
  } else if (!picture) {
    chip = <>{dashedRing}Venter</>
    row = <h2 className="lv-h2">Venter på det første bildet</h2>
    fact = 'Kameraet har ikke sendt noe ennå.'
  } else {
    chip = age < MINUTE ? <>{ringWithDot}Kameraet sender</> : <>{dashedRing}Venter</>
    row = <Age ms={age} />
    fact = `Kom ${clockTimeWithSeconds(picture.receivedAt)}`
    limit = 'Grense 10 min'
  }

  return (
    <main>
      <header className="lv-top">
        <h1 className="lv-h1">Fjøset</h1>
        <p className="lv-chip" role="status">{chip}</p>
      </header>
      <div className="lv-shot">
        {picture ? (
          <img className="lv-img" decoding="sync" src={pictureUrl(picture.id)} alt={`Siste bilde fra fjøset, ${clockTime(picture.receivedAt)}`} />
        ) : (
          <div className="no-picture">{barnIcon}</div>
        )}
      </div>
      <div className="say">
        <div className="number-row">{row}</div>
        <p className="lv-facts"><span>{fact}</span><span className="lv-muted">{limit}</span></p>
      </div>
    </main>
  )
}

const Age = ({ ms }: { ms: number }) => (
  <p className="lv-num">
    <span className="lv-big">
      {duration(ms).map(([n, unit], i) => <Fragment key={unit}>{i > 0 && ' '}<span>{n}<span className="lv-unit"> {unit}</span></span></Fragment>)}
    </span>{' '}
    <span>siden siste bilde</span>
  </p>
)

const icon = (size: number, strokeWidth: number, shape: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>
)
const ringWithDot = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" /></>)
const dashedRing = icon(20, 2, <circle cx="12" cy="12" r="8.5" strokeDasharray="3.4 3.3" />)
const barnIcon = icon(56, 1.3, <><path d="M3 20V9.5L12 4l9 5.5V20" /><path d="M8 20v-7h8v7" /><path d="M8 13l8 7M16 13l-8 7" /></>)
