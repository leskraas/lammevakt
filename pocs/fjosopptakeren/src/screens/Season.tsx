import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import type { Season as Numbers } from '../season'
import { dateOf, inNorway } from '../times'

type Props = {
  year: number
  /** Missing until they come. */
  numbers?: Numbers
  back: { to: '/fodsler' | '/garden'; label: string }
  silent?: ReactNode
  slip?: ReactNode
}

/** How many days can each have their date under them. */
const DATED = 10

/** «Sesongen»: how many lambings were alerted about, what was missed and what was wrong, and the lambs of each day. */
export function Season({ year, numbers, back, silent, slip }: Props) {
  return (
    <Frame back={back} tab="/garden" foot={slip}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Sesongen {year}</h1>
        {silent ?? (!numbers ? <p className="lv-num-waits" role="status">Henter tallene</p>
          : !numbers.lambings && !numbers.falseAlerts ? <p className="lv-muted">Ingen lamminger ennå. Her kommer antall lam, det Lammevakt så, og det den ikke så.</p>
          : <>
            <div>
              <p className="lv-num"><span className="lv-big">{numbers.alerted}</span>{' '}<span>av {numbers.lambings} lamming{numbers.lambings === 1 ? '' : 'er'} varslet</span></p>
              <p className="lv-facts"><span>{numbers.unseen !== undefined && `${numbers.unseen} ikke sett`}</span><span className="lv-muted">{numbers.falseAlerts === 1 ? '1 falskt varsel' : `${numbers.falseAlerts} falske varsler`}</span></p>
            </div>
            {numbers.days.length > 0 && <Days days={numbers.days} />}
          </>)}
      </div>
    </Frame>
  )
}

/** One bar for each day, on a common scale. */
function Days({ days }: Pick<Numbers, 'days'>) {
  const most = Math.max(...days.map(({ lambs }) => lambs)), every = Math.ceil(days.length / DATED)
  const words = days.filter(({ lambs }) => lambs).map(({ at, lambs }) => `${dateOf(at)}: ${lambs}`).join(', ')
  return (
    <div className="lv-glass">
      <h2 className="lv-h3">Lam per dag</h2>
      <div className={every > 1 ? 'lv-bars lv-many' : 'lv-bars'} role="img" aria-label={`Lam per dag. ${words}`}>
        {days.map(({ at, lambs }, i) => (
          <span key={at}>
            <i style={{ height: `${(lambs / most) * 100}%` }} />
            <small>{i % every === 0 && `${inNorway(at).day}.`}</small>
          </span>
        ))}
      </div>
    </div>
  )
}
