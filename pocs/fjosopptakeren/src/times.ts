export const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** Whole units, rounded down: 8 s → [[8, 'sek']], 4 min → [[4, 'min']], 52 h 8 min → [[52, 't'], [8, 'min']]. */
export function duration(ms: number): [number, string][] {
  if (ms < MINUTE) return [[Math.max(0, Math.floor(ms / 1000)), 'sek']]
  const hours = Math.floor(ms / HOUR)
  const minutes = Math.floor(ms / MINUTE) % 60
  if (!hours) return [[minutes, 'min']]
  return minutes ? [[hours, 't'], [minutes, 'min']] : [[hours, 't']]
}

const inOslo = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', ...options })
const minutes = inOslo({ hour: '2-digit', minute: '2-digit' })
const seconds = inOslo({ hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Norwegian time, whatever the phone is set to. */
export const clockTime = (at: number) => minutes.format(at)
export const clockTimeWithSeconds = (at: number) => seconds.format(at)
