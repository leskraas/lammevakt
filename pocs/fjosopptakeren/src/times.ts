const inOslo = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', hourCycle: 'h23', ...options })
const minutes = inOslo({ hour: '2-digit', minute: '2-digit' })
const seconds = inOslo({ hour: '2-digit', minute: '2-digit', second: '2-digit' })

/** Norwegian time, whatever the phone is set to. */
export const clockTime = (at: number) => minutes.format(at)
export const clockTimeWithSeconds = (at: number) => seconds.format(at)
