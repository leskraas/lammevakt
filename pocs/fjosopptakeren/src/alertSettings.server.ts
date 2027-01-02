import { lambAlertsAreOn } from './alerts.server'
import { settle } from './alarm.server'
import { read, transact, WANTS } from './db.server'
import { nextPerson } from './due'
import { readState } from './lambings.server'
import { emergencyIsOn } from './pushover.server'

export type Switch = 'lambs' | 'limits' | 'blind' | 'again'
/**
 * `phone`: what this phone wants, or null when the app doesn't have it. `again`: an alert nobody answers goes to the next person, for the whole farm. `next`: who that
 * is, or nothing when nobody has alerts on. `lambAlerts` and `emergency`: what only the owner turns on.
 */
export type AlertSettings = { phone: Record<'lambs' | 'limits' | 'blind', boolean> | null; again: boolean; next?: { name: string; me: boolean }; lambAlerts: boolean; emergency: boolean }

export async function alertSettings(endpoint: string | undefined, access: number | undefined): Promise<AlertSettings> {
  const [state, [phone]] = await Promise.all([
    readState(access),
    read('The phone is not read', 'select wants_lambs as lambs, wants_limits as limits, wants_blind as blind from phone where endpoint = $1 and access_id is not distinct from $2', [endpoint ?? null, access ?? null]),
  ])
  const next = nextPerson({ people: state.people }, { moment: 'limit', again: [] as number[] })
  return {
    phone: (phone as AlertSettings['phone'] | undefined) ?? null, again: state.farm.again, next: next && { name: next.name, me: next.id === state.person },
    lambAlerts: lambAlertsAreOn(), emergency: emergencyIsOn(),
  }
}

export async function changeAlerts(endpoint: string, what: Switch, on: boolean, access: number | undefined): Promise<AlertSettings> {
  await transact([what === 'again' ? ['update farm set again_next = $1', [on]] : [`update phone set ${WANTS[what]} = $1 where endpoint = $2 and access_id is not distinct from $3`, [on, endpoint, access ?? null]]])
  if (what === 'again') await settle(await readState()) // the receiver may have another time to call
  return alertSettings(endpoint, access)
}
