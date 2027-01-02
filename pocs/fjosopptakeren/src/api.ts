import { createServerFn } from '@tanstack/react-start'
import { lookAtPicture, mayLook } from './claude.server'
import { setResponseHeader } from '@tanstack/react-start/server'
import type { Who } from './door.server'
import { alertSettings, changeAlerts, type AlertSettings, type Switch } from './alertSettings.server'
import { dropMark, findMark, findRemoved, forgetPhones, listMarks, putBackMark, storeMark, storePhone } from './db.server'
import { accessOf } from './access.server'
import { answerNote, runAction, toTold } from './actions.server'
import { lambAlertsAreOn, sendTest } from './alerts.server'
import { keyPair } from './keyPair.server'
import { countSeason, findBorn, listBorn } from './births.server'
import { joined, seenBy, toldOf, type Born, type Copied, type Inputs, type Shown } from './lambing'
import { picturesAround, readNight } from './night.server'
import { numbers, type Day } from './numbers'
import { emergencyIsOn, ring } from './pushover.server'
import { askCamera, farmCamera, helperPageUrl, receiverHost, toTime } from './receiver.server'
import { countSilent } from './silentTest.server'
import { isTen } from './times'

export type { Sight } from './claude.server'
export type Picture = { id: string; receivedAt: number }
/** The last picture before more than 10 minutes without any, and the first after, or null while it goes on. */
export type Gap = { from: number; to: number | null }

type Told = { id: string; receivedAt: string }

const toGap = ({ from, to }: { from: string; to: string | null }): Gap => ({ from: toTime(from), to: to === null ? null : toTime(to) })
const toPicture = ({ id, receivedAt }: Told): Picture => ({ id, receivedAt: toTime(receivedAt) })

/** The camera's newest picture, or null before the first, and what the receiver's own clock says now. `isFirst`: the camera never sent one before it. `alertMinutes`: how many minutes without a picture give an alert, or null when the receiver sends none. */
export type Newest = { picture: (Picture & { isFirst: boolean }) | null; now: number; alertMinutes: number | null; underWay: UnderWay; looking: Looking | null }

/** How the looking for lambs goes, from the receiver. `lastAt`: when the last picture that could be judged came. `blind`: nobody can look now, since when and why, and when it is looked again when that is known. */
export type Looking = { lastAt?: number; blind?: { from: number; why: 'no answer' | 'unclear' | 'limit'; until?: number } }
type ToldLooking = { on: boolean; lastAt?: string | null; blind?: { from: string; why: 'no answer' | 'unclear' | 'limit'; until: string | null } | null }
/** Null when nobody looks, or the receiver is from before it could. */
const toLooking = (told?: ToldLooking): Looking | null =>
  told?.on ? { lastAt: told.lastAt ? toTime(told.lastAt) : undefined, blind: told.blind ? { from: toTime(told.blind.from), why: told.blind.why, until: told.blind.until ? toTime(told.blind.until) : undefined } : undefined } : null

/** The lambings under way, as this phone sees them. `number` rises with every change, so an older answer never undoes a newer one. `isReady`: false after a change the receiver could not be told of, so that the next alert may not come. */
export type UnderWay = { number: number; lambings: Shown[]; isReady?: boolean }

const askNewest = (who: Who | undefined) =>
  askCamera('newest', async (answer): Promise<Newest> => {
    const { picture, alertMinutes, underWay, looking } = await answer.json()
    return {
      picture: picture && { ...toPicture(picture), isFirst: picture.isFirst === true }, now: toTime(answer.headers.get('date')),
      alertMinutes: Number.isInteger(alertMinutes) ? alertMinutes : null, // missing from a receiver from before the alerts
      underWay: underWay ? { number: underWay.number, lambings: seenBy(accessIn(who), underWay.lambings as Copied[]) } : { number: -1, lambings: [] },
      looking: toLooking(looking),
    }
  })

export const newest = createServerFn().handler(({ context }) => askNewest(context.who))

/** The gaps of the last 24 hours, newest first. `first`: when the camera's first picture ever came, if that was in them. */
export type Hours = { first?: number; gaps: Gap[] }

/** The newest picture and the gaps in one question. `hours` is null when only they could not be read. */
export const newestAndHours = createServerFn().handler(async ({ context }): Promise<Newest & { hours: Hours | null }> => {
  const hours = askCamera('day', async (answer): Promise<Hours> => {
    const { before, pictures, gaps } = await answer.json()
    return { first: before || !pictures.length ? undefined : toPicture(pictures[pictures.length - 1]).receivedAt, gaps: gaps.map(toGap) }
  }).catch(() => null) // the log has it
  const [seen, day] = await Promise.all([askNewest(context.who), hours])
  return { ...seen, hours: day }
})

/** How far the camera has come: the last time of each, or null when it has not happened since the receiver started. `reason` is the word in the receiver's log. `mayLook`: Claude may be asked about the farm's pictures. */
export type Reached = Newest & { loggedInAt: number | null; wrongPasswordAt: number | null; notStored: { at: number; reason: string } | null; mayLook: boolean }

/** The receiver's answer also holds the account's password, which goes no further than here: only `account` gives it. */
export const reached = createServerFn().handler(async ({ context }): Promise<Reached> => {
  const [seen, setup] = await Promise.all([askNewest(context.who), askCamera('setup', async (answer) => {
    const { loggedInAt, wrongPasswordAt, notStored } = await answer.json()
    return {
      loggedInAt: loggedInAt && toTime(loggedInAt),
      wrongPasswordAt: wrongPasswordAt && toTime(wrongPasswordAt),
      notStored: notStored && { at: toTime(notStored.at), reason: String(notStored.reason) },
    }
  })])
  return { ...seen, ...setup, mayLook: mayLook() }
})

/** Asks Claude about one picture. A POST, since each costs the owner money. */
export const look = createServerFn({ method: 'POST' })
  .validator((id: string) => {
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Not a picture')
    return id
  })
  .handler(({ data }) => lookAtPicture(data))

/** The address of the page that finds the camera and sets it up. Each has a pass of its own, for 15 minutes. */
export const helperPage = createServerFn({ method: 'POST' }).handler(helperPageUrl)

export type Account = { server: string; port: number; user: string; password: string }

/** What the camera needs to send its pictures to us. The account can only upload. */
export const account = createServerFn().handler((): Promise<Account> => {
  setResponseHeader('cache-control', 'no-store')
  return askCamera('setup', async (answer) => {
    const { ftp: { port, user, password } } = await answer.json()
    return { server: `ftp://${receiverHost()}`, port, user, password }
  })
})

/** The first picture in each ten minutes of the 24 hours up to `now`, by the receiver's clock, newest first. `before`: a picture came earlier than that. `gaps`: newest first, and the oldest can have begun earlier. */
export const day = createServerFn().handler((): Promise<{ now: number; before: boolean; pictures: Picture[]; gaps: Gap[] }> =>
  askCamera('day', async (answer) => {
    const { now, before, pictures, gaps } = await answer.json()
    return { now: toTime(now), before, pictures: pictures.map(toPicture), gaps: gaps.map(toGap) }
  }),
)

export type Ten = { now: number; pictures: Picture[]; before: Picture | null; after: Picture | null }

/** Every picture in ten minutes, such as 2027-04-07T00:20Z, in the order received. `before` and `after`: the pictures on each side, also across a gap, but none before the last 24 hours. */
export const tenMinutes = createServerFn()
  .validator((ten: string) => {
    if (!isTen(ten)) throw new Error('Not ten minutes')
    return ten
  })
  .handler(({ data }): Promise<Ten> =>
    askCamera(`ten-minutes/${data}`, async (answer) => {
      const { now, pictures, before, after } = await answer.json()
      return { now: toTime(now), pictures: pictures.map(toPicture), before: before ? toPicture(before) : null, after: after ? toPicture(after) : null }
    }),
  )

/** The numbers for the last 7 days, or null before the first picture. The pictures they are worked out from stay on the server. */
export const week = createServerFn().handler((): Promise<Day[] | null> =>
  askCamera('week', async (answer) => {
    const { now, first, pictures } = await answer.json()
    return first && numbers(pictures.map(([at]: [string]) => toTime(at)), toTime(first), toTime(now))
  }),
)

export const KINDS = ['helped', 'lamb'] as const
export type Kind = (typeof KINDS)[number]
/** As the database holds it. `at` is the moment it is about. `by`: the name of the one who made it, when the list is read. */
export type Mark = { id: number; camera: string; kind: Kind; at: number; madeAt: number; by?: string }

/** Missing for a phone with only the farm's code. */
const accessIn = (who: Who | undefined) => (who && 'access' in who ? who.access : undefined)

const isId = (id: number) => Number.isInteger(id) && id >= 1 && id < 2 ** 31

/** Takes back a mark, and with it the lamb it logged. */
async function takeBack(id: number, access: number | undefined) {
  const mark = await findMark(farmCamera(), { id })
  if (mark?.key && mark.kind === 'lamb') await runAction('take_back', { access: accessOf(access === undefined ? undefined : { access }) }, { key: mark.key })
  await dropMark(farmCamera(), id) // one without a lamb
}

/**
 * Stores a mark on the farm's camera, and gives it as the database holds it. A mark for a lamb logs the lamb too, when the phone has a name to log it in, and
 * `joined` then says where: «Lam 2 på Binge 3». The same kind and moment again is the same mark. `key`: this tap's own. An open page from before sends
 * none, and its mark is a mark only. `insteadOf`: the id of one that «Angre» is taking back, which goes first. Safe to send twice.
 */
export const saveMark = createServerFn({ method: 'POST' })
  .validator(({ kind, at, key, insteadOf }: { kind: Kind; at: number; key?: string; insteadOf?: number }) => {
    if (!KINDS.includes(kind) || !Number.isInteger(at) || at <= 0 || at >= Date.UTC(10_000, 0) || (insteadOf !== undefined && !isId(insteadOf))) throw new Error('Not a mark')
    return { kind, at, key, insteadOf }
  })
  .handler(async ({ data: { kind, at, key, insteadOf }, context }): Promise<Mark & { joined?: string }> => {
    const access = accessIn(context.who)
    if (insteadOf) await takeBack(insteadOf, access)
    if (kind !== 'lamb' || !key || access === undefined) return storeMark(farmCamera(), kind, at, access)
    const state = await runAction('lamb', { access }, { key, at })
    const { key: _, ...mark } = (await findMark(farmCamera(), { kind, at, key }))!
    return { ...mark, joined: joined(state, key) }
  })

/** Every mark on the farm's camera, the newest moment first. */
export const allMarks = createServerFn().handler((): Promise<Mark[]> => listMarks(farmCamera()))

/** Takes back one mark on the farm's camera, and the lamb it logged. One that is already gone counts as taken back. */
export const removeMark = createServerFn({ method: 'POST' })
  .validator((id: number) => {
    if (!isId(id)) throw new Error('Not a mark')
    return id
  })
  .handler(({ data, context }) => takeBack(data, accessIn(context.who)))

/** «Angre» for a mark that was removed, and for the lamb it had logged. Safe to send twice. */
export const returnMark = createServerFn({ method: 'POST' })
  .validator((id: number) => {
    if (!isId(id)) throw new Error('Not a mark')
    return id
  })
  .handler(async ({ data: id, context }) => {
    const mark = await findRemoved(farmCamera(), id)
    if (mark?.key && mark.kind === 'lamb') await runAction('put_back', { access: accessOf(context.who) }, { key: mark.key })
    await putBackMark(farmCamera(), id) // one without a lamb
  })

/** What has happened since the night began, for «Natta». */
export const night = createServerFn().handler(readNight)

/** What the pictures are around: a mark, a step of a lambing, or what the camera saw. */
export type Around = { mark: number } | { lambing: number; step: number } | { sighting: string }
/** `kind`: of a mark. `born` and `i`: the lambing, and which of its steps, when its time can be changed. */
export type About = { at: number; kind?: Kind; name?: string; of?: string; born?: Born; i?: number }
/** A moment with every picture from ten minutes before it to ten minutes after, in the order received. `about` is null when it is gone, and `pictures` when they could not be fetched. */
export const around = createServerFn()
  .validator((asked: Around) => {
    if (!('mark' in asked ? isId(asked.mark) : 'step' in asked ? isId(asked.step) && isId(asked.lambing) : /^[\da-f-]{36}$/.test(asked.sighting))) throw new Error('Not a moment')
    return asked
  })
  .handler(({ data }): Promise<{ about: About | null; now: number; pictures: Picture[] | null }> => picturesAround(data))

/** What a person may do with a lambing from the page. */
export type Act = { [Name in keyof Inputs]: { action: Name; input: Inputs[Name] } }[keyof Inputs]

/** Every lambing, the last one to begin first, for «Fødsler». */
export const births = createServerFn().handler(listBorn)
/** One lambing with its alerts, or null. */
export const birth = createServerFn().validator((id: number) => {
  if (!isId(id)) throw new Error('Not a lambing')
  return id
}).handler(({ data }) => findBorn(data))
/** The numbers of the season. */
export const season = createServerFn().handler(countSeason)

/** Runs one action on the lambings as the person who asks (ADR 0005), and gives them as they are then. `lambing`: the one that now has the action's key, and `told` what the strip says of that. Safe to send twice. */
export const act = createServerFn({ method: 'POST' })
  .validator((asked: Act) => asked) // `runAction` checks it
  .handler(async ({ data: { action, input }, context }): Promise<UnderWay & { lambing?: number; told?: { text: string; fact: string } }> => {
    const access = accessOf(context.who), state = await runAction(action, { access }, input)
    const lambing = 'key' in input ? state.lambings.find(({ steps }) => steps.some(({ key }) => key === input.key))?.id : undefined
    return { ...toTold(state, access), lambing, told: 'key' in input ? toldOf(state, input.key) : undefined }
  })

/** What a person says of a silent note, by its key: «Stemmer» (true) logs the lamb, «Stemmer ikke» (false) doesn't, and null takes the answer back. Safe to send twice. */
export const sayOfNote = createServerFn({ method: 'POST' })
  .validator(({ key, isRight }: { key: string; isRight: boolean | null }) => {
    if (typeof key !== 'string' || ![true, false, null].includes(isRight)) throw new Error('Not an answer')
    return { key, isRight }
  })
  .handler(async ({ data: { key, isRight }, context }): Promise<UnderWay> => {
    const access = accessOf(context.who)
    return toTold(await answerNote(key, isRight, access), access)
  })

/** «Lam den fant»: the silent test as it stands. `lambAlerts`: the owner has turned them on. */
export const silentNumbers = createServerFn().handler(async () => ({ ...(await countSilent()), lambAlerts: lambAlertsAreOn() }))

export type { AlertSettings, Switch }
/** What «Varsler» shows beside whether this phone has them on. `endpoint`: this phone's address, when it has. */
export const alertChoices = createServerFn({ method: 'POST' })
  .validator(({ endpoint }: { endpoint?: string }) => ({ endpoint: endpoint === undefined ? undefined : toPushAddress(endpoint) }))
  .handler(({ data, context }): Promise<AlertSettings> => alertSettings(data.endpoint, accessIn(context.who)))
/** Turns one of them on or off: three are the phone's own, and `again` is the farm's. Gives them as they are then. */
export const chooseAlerts = createServerFn({ method: 'POST' })
  .validator(({ endpoint, what, on }: { endpoint: string; what: Switch; on: boolean }) => {
    if (!['lambs', 'limits', 'blind', 'again'].includes(what) || typeof on !== 'boolean') throw new Error('Not a switch')
    return { endpoint: toPushAddress(endpoint), what, on }
  })
  .handler(({ data: { endpoint, what, on }, context }): Promise<AlertSettings> => changeAlerts(endpoint, what, on, accessIn(context.who)))
/** Has the emergency alert ring as a test, for at most 5 minutes. */
export const testEmergency = createServerFn({ method: 'POST' }).handler(async ({ context }): Promise<{ sent: boolean }> => {
  accessOf(context.who)
  if (!emergencyIsOn()) return { sent: false }
  return ring({ title: 'Prøve fra Lammevakt', body: 'Et nødvarsel kommer slik, hvert minutt til noen bekrefter det.' }, true).then(() => ({ sent: true }), () => ({ sent: false })) // the log has why
})

/** What a phone needs to turn alerts on. */
export const alertKey = createServerFn().handler(() => keyPair().publicKey)

/** A phone's push subscription: the address an alert to it goes to, and the phone's own keys for what is in it. */
export type Phone = { endpoint: string; p256dh: string; auth: string }

/** The push services are all on https:, by name. A phone chooses the address and the app calls it, so none may lead to a machine of ours. Only a test sets PUSH_STAND_IN. */
function isPushAddress(address: unknown): address is string {
  if (typeof address !== 'string' || address.length > 2_000 || !URL.canParse(address)) return false
  const { origin, protocol, hostname, port, username } = new URL(address)
  if (process.env.PUSH_STAND_IN && origin === process.env.PUSH_STAND_IN) return true
  return protocol === 'https:' && !port && !username && /\.[a-z][a-z\d-]*$/.test(hostname) && !/\.(localhost|local|internal)$/.test(hostname)
}
function toPushAddress(address: string) {
  if (!isPushAddress(address)) throw new Error('Not a phone')
  return address
}

/** Stores a phone that alerts go to. The same phone again is the same row. `key`: the public key it subscribed with, when it knows. False when no alert from this app can reach it: the app has another key pair now, or none. */
export const savePhone = createServerFn({ method: 'POST' })
  .validator(({ endpoint, p256dh, auth, key }: Phone & { key?: string }) => {
    // A list with one text in it passes the checks below.
    if ([p256dh, auth].some((part) => typeof part !== 'string') || !/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth)) throw new Error('Not a phone')
    return { endpoint: toPushAddress(endpoint), p256dh, auth, key }
  })
  .handler(async ({ data: { key, ...phone }, context }): Promise<{ stored: boolean }> => {
    try {
      const { publicKey } = keyPair()
      if (key !== undefined && key !== publicKey) return { stored: false }
    } catch {
      return { stored: false } // the log has why
    }
    await storePhone(phone, accessIn(context.who))
    return { stored: true }
  })

/** Forgets a phone that has turned alerts off. Safe to send twice. */
export const dropPhone = createServerFn({ method: 'POST' }).validator(toPushAddress).handler(async ({ data }) => void (await forgetPhones([data])))

/** «Prøv varselet»: one alert to the phone that asks, and no other. `id` is the phone's own, so it knows which one came. False when the push service did not take it. */
export const testAlert = createServerFn({ method: 'POST' })
  .validator(({ endpoint, id, device }: { endpoint: string; id: string; device: Device }) => {
    if (typeof id !== 'string' || !/^[\w-]{8,40}$/.test(id)) throw new Error('Not a test')
    return { endpoint: toPushAddress(endpoint), id, device: device === 'PC-en' ? device : 'telefonen' as const }
  })
  .handler(({ data, context }) => sendTest(data, accessIn(context.who)))

/** What it is called on its own screen, after «denne». */
export type Device = 'telefonen' | 'PC-en'

export const pictureUrl = (id: string) => `/bilde/${id}`
