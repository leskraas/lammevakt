import { reading, type Step } from '../clock'
import { MINUTE } from '../times'
import { eweOutlined, ewe, eweTurned, eweWithLamb, eweWithRing } from './pictures'

// The night the owner's sketch shows: to 7 April 2027.
const at = (clock: string) => Date.parse(`2027-04-07T${clock}:00+02:00`)

/** The signs, and when each is seen. Only the example sees the first three: Lammevakt itself never claims them. */
export const SIGNS = [
  { name: 'Urolig', at: at('01:52') },
  { name: 'Pressveer', at: at('02:24'), kind: 'started' },
  { name: 'Vannblære', at: at('02:57'), kind: 'water_bag' },
  { name: 'Lam', at: at('03:14'), kind: 'lamb' },
] as const satisfies { name: string; at: number; kind?: Step['kind'] }[]

/** One of the eight moments the night is told in. The time stands still in it. */
export type Moment = { at: number } & (
  | { alert: { title: string; body: string } }
  | {
    picture: () => { src: string; alt: string }
    /** Northern light: the lambing is under way. */
    light?: boolean
    say: string
    under?: string
    /** The words beside the running clock's number and under it, where they are not the clock's own. */
    clock?: { came: string; words?: string; limit?: string }
    /** The signs in a line. */
    signs?: boolean
    /** What takes back what the app claims to have seen. */
    no?: string
    /** «Jeg tar den» has to be tapped before the night goes on. */
    take?: boolean
    /** Two buttons that both go on, the second one light. Without them it is «La natta gå». */
    on?: [string, string]
  }
)

export const NIGHT: Moment[] = [
  { at: at('01:52'), picture: eweOutlined, say: 'Hun er urolig.', under: 'Har lagt seg og reist seg 4 ganger på 20 min.', signs: true },
  { at: at('02:31'), picture: ewe, light: true, say: 'Lamminga er i gang.', clock: { came: 'Siden 02:24', words: 'med pressveer' }, signs: true, no: 'Stemmer ikke' },
  { at: at('03:09'), picture: eweTurned, light: true, say: 'Vannblæra er kommet.', clock: { came: 'Sett 02:57' }, signs: true, no: 'Stemmer ikke' },
  { at: at('03:15'), alert: { title: 'Nytt lam i fjøset', body: 'Kom mellom 03:13 og 03:14.' } },
  { at: at('03:16'), picture: eweWithRing, say: 'Et lam er født.', clock: { came: 'Sett 03:14' }, signs: true, no: 'Ikke lam', take: true },
  { at: at('04:04'), alert: { title: '10 min igjen til 1 time', body: 'Lam 1 kom 03:14. Grense 1 time mellom lam.' } },
  { at: at('04:18'), picture: eweWithLamb, say: 'Ett lam så langt.', under: 'Du tar den. Svarte 03:16.', clock: { came: 'Lam 1 sett 03:14', limit: 'Grense 1 time' }, on: ['Ferdig', 'Lam 2 født nå'] },
  { at: at('06:40'), picture: eweWithLamb, say: 'God morgen. Slik kan ei natt bli.', under: 'Lammevakt leter ikke etter lam ennå. Nå ser du fjøset, og får beskjed når bildene stopper.' },
]

/** What the clock of the last sign shows at a moment. With words of its own the number is the time since the sign, not to the limit. */
export function clockAt(now: number, words?: string) {
  const steps = SIGNS.flatMap((sign) => ('kind' in sign && sign.at <= now ? [{ kind: sign.kind, at: sign.at }] : []))
  const clock = reading(steps, now)
  return words ? { ...clock, words, minutes: (now - steps[steps.length - 1].at) / MINUTE } : clock
}
