import { toStatements } from './actions.server'
import { lambAlertsAreOn, sendAlerts } from './alerts.server'
import { transact } from './db.server'
import { comeDue, hasWork, nextCall, nextNoon, type Rules } from './due'
import { underWay } from './lambing'
import { isBehind, nextNumber, readState, type Read } from './lambings.server'
import { emergencyIsOn } from './pushover.server'
import { giveLambings } from './receiver.server'
import { ENOUGH } from './silentTest'
import { isToBeJudged, tellWhenPassed } from './silentTest.server'

// The receiver is the app's clock (ADR 0013): it calls at the one time it was given, and the app does all that is due. So does every action
// afterwards. A call too many does no harm.

const rulesOf = ({ farm }: Read): Rules => ({ again: farm.again, emergency: emergencyIsOn() })

/** How long one server may have the sending to itself. Another one that comes meanwhile leaves it, so that no alert is sent twice. */
const BUSY = '30 seconds'
const SOON = 5_000, LATER = 30_000

/** Does all that is due. True when nothing is left to do, and the receiver knows when to call next. */
export const runClock = async () => { const { isDone, isTold } = await run(); return isDone && isTold }

/** What comes of a change to the lambings: alerts that are due or called off, and a new time for the receiver. True when it has that, so that the next alert comes. */
export const settle = async (state: Read) => {
  try {
    return hasWork(state, rulesOf(state), Date.now()) ? (await run()).isTold : await tellReceiver(state)
  } catch {
    return false // the log has why
  }
}

async function run(): Promise<{ isDone: boolean; isTold: boolean }> {
  const [[mine]] = await transact([[`update farm set busy_until = now() + interval '${BUSY}' where busy_until is null or busy_until < now() returning 1 as mine`]])
  if (!mine) return { isDone: false, isTold: await tellReceiver(await readState(), SOON) }
  let isDone = false
  try {
    const state = await writeDue()
    isDone = await sendAlerts(state, rulesOf(state))
    if (isToBeJudged(state, Date.now()) && !(await tellWhenPassed())) isDone = false
  } catch (error) {
    console.error('The clock’s work is not done:', (error as Error).message)
  } finally {
    await transact([['update farm set busy_until = null']]).catch(() => {}) // it runs out by itself
  }
  return { isDone, isTold: await tellReceiver(await readState(), isDone ? undefined : LATER) }
}

/** Writes the alerts that have come due, and gives the lambings with them. */
async function writeDue(): Promise<Read> {
  for (let tries = 1; ; tries++) {
    const state = await readState(), due = comeDue(state, Date.now())
    if (!due.length) return state
    try {
      await transact([nextNumber(state.number), ...due.flatMap((write) => toStatements(write, 'person', null, null))])
    } catch (error) {
      if (!isBehind(error) || tries >= 5) throw error
    }
  }
}

/** Gives the receiver the lambings under way, and when it is to call: at the next time something is due, or `within` so long. */
async function tellReceiver(state: Read, within?: number): Promise<boolean> {
  const now = Date.now(), isInTest = !lambAlertsAreOn() && state.farm.reported === undefined && state.farm.toFind >= ENOUGH.lambs
  const next = nextCall(state, rulesOf(state), now, [within && now + within, isInTest ? nextNoon(now) : undefined])
  try {
    await giveLambings({ number: state.number, next: next === undefined ? null : new Date(next).toISOString(), lambings: underWay(state, now) })
  } catch {
    return false // the log has why, and the next change or the next look at the lambings tries again
  }
  if (state.number > state.farm.told) await transact([['update farm set told = greatest(told, $1::bigint)', [state.number]]]).catch(() => {})
  return true
}
