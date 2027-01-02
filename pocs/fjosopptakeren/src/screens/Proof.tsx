import type { ReactNode } from 'react'
import { Frame } from '../Frame'
import { tick } from '../parts'
import { ENOUGH, perNight, type SilentTest } from '../silentTest'
import { duration } from '../times'
import { Way } from '../way'

type Props = {
  /** Missing until the numbers come. `on`: somebody looks for lambs now. `lambAlerts`: the owner has turned them on. */
  test?: SilentTest & { on: boolean; lambAlerts: boolean; noteAt?: number }
  silent?: ReactNode
  slip?: ReactNode
}

function wordsOf({ on, isEnough, isPassed, found, lambs, lambAlerts }: NonNullable<Props['test']>) {
  if (lambAlerts) return 'Lammevarsler er på.'
  if (isPassed) return 'Kravene er nådd. Lammevarsler er fortsatt av til de slås på for gården.'
  const next = isEnough ? `Kravene er ikke nådd.${found < 0.9 * lambs ? ' Minst 9 av 10 lam må være funnet.' : ''}` : 'Prøven er ikke ferdig.'
  return `${next} Lammevarsler er av.${on ? '' : ' Lammevakt leter ikke etter lam nå.'}`
}

/** «Lam den fant»: what the app found of the lambs people marked, the false alarms, and how much that rests on. */
export function Proof({ test, silent, slip }: Props) {
  return (
    <Frame back={{ to: '/varsler', label: 'Varsler' }} tab="/garden" foot={<>{slip}{test?.noteAt && <Way className="lv-btn" to="/natta">Se notatet i natt</Way>}</>}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Lam den fant</h1>
        {silent ?? (!test ? <p className="lv-num-waits" role="status">Henter tallene</p> : <>
          {test.lambs > 0 ? <p className="lv-num"><span className="lv-big"><span>{test.found}<span className="lv-unit"> av {test.lambs}</span></span></span>{' '}<span>lam, som dere merket</span></p>
            : <p className="lv-muted">Ingen lam er merket mens den lette. Trykk «Lam født nå» når det kommer et lam, så telles det her.</p>}
          <ul className="lv-glass lv-rows">
            <li className="lv-row"><span><b>{test.falseANight === undefined ? 'Falske varsler per natt' : `${perNight(test.falseANight)} falske varsler per natt`}</b><small>Høyst 1 er kravet</small></span>{test.falseANight !== undefined && test.falseANight <= 1 && tick}</li>
            <li className="lv-row"><span><b>{test.nights} {test.nights === 1 ? 'natt' : 'netter'} og {test.lambs} lam</b><small>Minst {ENOUGH.nights} og {ENOUGH.lambs} er kravet</small></span>{test.isEnough && tick}</li>
            {test.blindFor > 0 && <li className="lv-row"><span><b>Kunne ikke lete i {duration(test.blindFor).flat().join('\u00a0')}</b><small>Er ikke regnet med</small></span></li>}
          </ul>
          <p className="lv-muted lv-small">{wordsOf(test)}</p>
        </>)}
      </div>
    </Frame>
  )
}
