import { createFileRoute, useRouter } from '@tanstack/react-router'
import { pictureUrl } from '../api'
import { Frame } from '../Frame'
import type { Shown } from '../lambing'
import { clockOf, giveBack, lambBorn, notSo, take, useLambingSlip, useUnderWay } from '../lambings'
import { useMarkSlip } from '../MarkButtons'
import { mark } from '../marks'
import { PictureWaits } from '../parts'
import { Lambing } from '../screens/Lambing'
import { timeOf } from '../times'

export const Route = createFileRoute('/lamming/$id')({ component: Page, head: () => ({ meta: [{ title: 'Lamming, Lammevakt' }] }) })

const back = { to: '/', label: 'Fjøset' } as const

/** The steps in a line: the two before a lamb whether they are logged or not, and each lamb. */
function lineOf({ steps }: Shown) {
  const at = (kind: string) => { const step = steps.find((one) => one.kind === kind); return step && timeOf(step.at) }
  return [
    { name: 'Pressveer', at: at('started') }, { name: 'Vannblære', at: at('water_bag') },
    ...steps.filter(({ kind }) => kind === 'lamb').map((step, i) => ({ name: `Lam ${i + 1}`, at: timeOf(step.at) })),
  ]
}

function Page() {
  const id = Number(Route.useParams().id)
  const router = useRouter()
  const { lambings, isHeard, isSilent, now } = useUnderWay()
  const markSlip = useMarkSlip(), lambingSlip = useLambingSlip()
  const lambing = lambings.find((one) => one.id === id)
  if (!lambing) {
    const words = isSilent ? 'Får ikke kontakt med Lammevakt.' : isHeard ? 'Lamminga er ikke i gang.' : undefined
    return (
      <Frame back={back} foot={lambingSlip}>
        {!words && <PictureWaits>Henter lamminga</PictureWaits>}
        <div className="lv-body">{words && <h1 className="lv-say" role="status" tabIndex={-1}>{words}</h1>}</div>
      </Frame>
    )
  }
  const { name, lambs, by, seen, picture, taken } = lambing
  return (
    <Lambing
      name={name}
      picture={picture ? { src: pictureUrl(picture), alt: 'Bildet lammet ble sett i' } : undefined}
      lambs={lambs}
      by={by === null ? 'Sett av Lammevakt' : by ? `Logget av ${by}` : ''}
      clock={clockOf(lambing, now)}
      steps={lineOf(lambing)}
      taken={taken && { by: taken.by, at: timeOf(taken.at), mine: taken.mine }}
      slip={markSlip ?? lambingSlip}
      onTake={() => take(lambing)}
      onGiveBack={() => giveBack(lambing)}
      onWrong={seen ? () => { notSo(lambing).then(() => router.navigate({ to: '/' })) } : undefined}
      onMark={(kind) => (kind === 'lamb' ? lambBorn(lambing, now) : mark(kind, now))}
    />
  )
}
