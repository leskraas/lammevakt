import { createFileRoute, useRouter } from '@tanstack/react-router'
import { pictureUrl } from '../api'
import { Frame } from '../Frame'
import { lateWords, type Shown } from '../lambing'
import { clockOf, finish, giveBack, lambBorn, notSo, take, useLambingSlip, useUnderWay, waterBag } from '../lambings'
import { useMarkSlip } from '../MarkButtons'
import { mark } from '../marks'
import { PictureWaits } from '../parts'
import { Lambing } from '../screens/Lambing'
import { clockTime, LIMIT, timeOf } from '../times'
import { Way } from '../way'

export const Route = createFileRoute('/lamming/$id')({ component: Page, head: () => ({ meta: [{ title: 'Lamming, Lammevakt' }] }) })

const back = { to: '/', label: 'Fjøset' } as const

/** The steps in a line: the two before a lamb whether they are logged or not, and the last two lambs. */
function lineOf({ steps }: Shown) {
  const at = (kind: string) => { const step = steps.find((one) => one.kind === kind); return step && timeOf(step.at) }
  const lambs = steps.filter(({ kind }) => kind === 'lamb').map((step, i) => ({ name: `Lam ${i + 1}`, at: timeOf(step.at) }))
  return [
    { name: 'Pressveer', at: at('started') }, { name: 'Vannblære', at: at('water_bag') },
    ...(lambs.length ? lambs.slice(-2) : [{ name: 'Lam 1', missing: 'ikke født' }]),
  ]
}

function Page() {
  const id = Number(Route.useParams().id)
  const router = useRouter()
  const { lambings, isHeard, isSilent, isReady, now, picture: newest } = useUnderWay()
  const markSlip = useMarkSlip(), lambingSlip = useLambingSlip()
  const lambing = lambings.find((one) => one.id === id)
  if (!lambing) {
    const words = isSilent ? 'Får ikke kontakt med Lammevakt.' : isHeard ? 'Lamminga er ikke i gang.' : undefined
    return (
      <Frame back={back} foot={lambingSlip}>
        {!words && <PictureWaits>Henter lamminga</PictureWaits>}
        <div className="lv-body">{words && <h1 className="lv-say" role="status" tabIndex={-1}>{words}</h1>}{words && !isSilent && <Way className="lv-btn" to={`/fodsel/${id}`}>Se den på Fødsler</Way>}</div>
      </Frame>
    )
  }
  const { name, lambs, by, seen, picture, taken, asks, unsent } = lambing, last = lambing.steps.at(-1)!
  return (
    <Lambing
      name={name}
      picture={picture ? { src: pictureUrl(picture), alt: 'Bildet lammet ble sett i' } : newest && { src: pictureUrl(newest.id), alt: 'Siste bilde fra fjøset', old: now - newest.receivedAt >= LIMIT ? clockTime(newest.receivedAt, now - newest.receivedAt) : undefined }}
      lambs={lambs}
      by={by === null ? 'Sett av Lammevakt' : by ? `Logget av ${by}` : 'Fra Fødselsuret'}
      say={last.kind === 'started' ? 'Lamminga er i gang.' : last.kind === 'water_bag' ? 'Vannblæra er kommet.' : undefined}
      clock={clockOf(lambing, now)}
      noClock={last.late ? lateWords(last.madeAt) : undefined}
      steps={lineOf(lambing)}
      taken={taken && !asks ? { by: taken.by, at: timeOf(taken.at), mine: taken.mine } : undefined}
      warning={!isReady ? 'Varselet er ikke klart' : unsent ? `Varsel ${timeOf(unsent)} er ikke sendt` : undefined}
      slip={markSlip ?? lambingSlip}
      onTake={() => take(lambing)}
      onGiveBack={() => giveBack(lambing)}
      onWrong={seen ? () => { notSo(lambing).then(() => router.navigate({ to: '/' })) } : undefined}
      onOpen={() => router.navigate({ to: '/fodsel/$id', params: { id: `${id}` } })}
      onDone={() => { finish(lambing, now).then((done) => done && router.navigate({ to: '/fodsel/$id', params: { id: `${id}` }, replace: true })) }}
      onWaterBag={last.kind === 'started' ? () => waterBag(lambing, now) : undefined}
      onMark={(kind) => (kind === 'lamb' ? lambBorn(lambing, now) : mark(kind, now))}
    />
  )
}
