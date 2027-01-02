import { createFileRoute } from '@tanstack/react-router'
import { lambsNow } from '../lambing'
import { clockOf, useLambings, useLambingSlip } from '../lambings'
import { MarkButtons, useMarkSlip } from '../MarkButtons'
import { sendWaiting, useMarks } from '../marks'
import { Retry } from '../Retry'
import { Barn } from '../screens/Barn'
import { shownOf, statusOf } from '../status'
import { Strip, StripWaits } from '../Strip'
import { Tell } from '../Tell'
import { clockTime, MINUTE, timeOf } from '../times'
import { useAlerts } from '../useAlerts'
import { useBarn } from '../useBarn'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/')({ component: Page })

function Page() {
  const { hours, ...seen } = useBarn()
  const { ask, now } = seen
  const { stored } = useMarks()
  const alerts = useAlerts()
  const slip = useMarkSlip(ask)
  const lambingSlip = useLambingSlip()
  const lambings = useLambings(seen.said?.underWay)
  const [lambing] = lambings
  const looking = seen.said?.looking, blind = looking?.blind
  const lastLamb = lambing?.seen && !looking ? undefined : lambing?.steps.findLast(({ kind }) => kind === 'lamb')
  const born = lambings.flatMap(({ steps }) => steps.filter(({ kind }) => kind === 'lamb').map(({ at }) => at))
  const status = statusOf(seen)
  const isSet = seen.said?.alertMinutes !== null // the receiver's word, once it has given it
  // The alert's id is when the gap began. It is known from the phone itself, so «Fjøset» asks nobody for it.
  const told = alerts.gap && alerts.gap.id === `${seen.picture?.receivedAt}` ? clockTime(alerts.gap.at, now() - alerts.gap.at) : undefined
  const words = status.state !== 'gone' ? undefined
    : told ? `Varsel sendt ${told}`
    : status.past && (alerts.on === false || !isSet) ? `Ikke varslet på denne ${alerts.device}`
    : status.past && alerts.on === undefined ? undefined // not read yet
    : 'Ingen varsel ennå'
  const seenWords = words === undefined && lastLamb ? { words: `${lambing.seen ? 'Siste lam sett' : 'Lam logget'} ${timeOf(lastLamb.at)}`, fact: looking?.lastAt === undefined ? undefined : `så sist ${timeOf(looking.lastAt)}` } : { words }
  return (
    <Barn
      status={status}
      picture={shownOf(seen)}
      // Debt: the strip has only the lambs of the lambings under way, and the marks made here since the app was opened. The rest are in the database, which «Fjøset» may not wake.
      hours={hours ? <Strip now={Math.floor(now() / MINUTE) * MINUTE} {...hours} marks={[...stored, ...born]} {...seenWords} /> : <StripWaits />}
      notLooking={blind && { why: blind.why, for: now() - blind.from, since: clockTime(blind.from, now() - blind.from), until: blind.until === undefined ? undefined : timeOf(blind.until) }}
      slip={slip ?? lambingSlip}
      lambing={lambing && { id: lambing.id, name: lambing.name, clock: clockOf(lambing, now()) }}
      again={<Retry ask={() => { sendWaiting(); return ask() }} onGone={toTitle} />}
      noAlertsOn={alerts.on === false || (alerts.on && !isSet) ? alerts.device : undefined}
      isOn={alerts.on}
      tell={<Tell />}
      marks={<MarkButtons now={now} lambs={lambsNow(lambings, now())} />}
    />
  )
}
