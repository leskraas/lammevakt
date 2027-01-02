import { createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Around } from '../Around'
import type { About, Picture } from '../api'
import { letGo } from '../held'
import { allowedTimes, isAllowed, minuteOf } from '../lambing'
import { setTime, useLambingSlip } from '../lambings'
import { useMarkSlip } from '../MarkButtons'

const isNumber = (text: string) => /^[1-9]\d{0,8}$/.test(text)
export const Route = createFileRoute('/fodsel_/$id/$step')({
  beforeLoad: ({ params }) => {
    if (!isNumber(params.id) || !isNumber(params.step)) throw notFound()
  },
  head: () => ({ meta: [{ title: 'Bildene av steget, Lammevakt' }] }),
  component: Page,
})

/** The pictures around a step of a lambing, and the way to give it the time of the one that is shown. */
function Page() {
  const { id, step } = Route.useParams(), lambing = Number(id)
  const { history } = useRouter()
  const markSlip = useMarkSlip(), slip = useLambingSlip()
  const [isBusy, setBusy] = useState(false)
  useEffect(() => letGo, [])

  /** Where it can't be moved: to where it is, past the steps beside it, or to a picture that isn't there. */
  function isOff({ born, i }: About, picture: Picture | undefined) {
    if (!picture) return true
    const mine = born!.steps[i!], all = born!.end ? [...born!.steps, { id: Infinity, at: born!.end.at }] : born!.steps
    return minuteOf(picture.receivedAt) === minuteOf(mine.at) || !isAllowed(picture.receivedAt, allowedTimes(all, mine.id, Date.now()))
  }
  async function move({ born, i }: About, { receivedAt }: Picture) {
    if (isBusy) return
    setBusy(true)
    const isDone = await setTime(born!, i!, receivedAt)
    setBusy(false)
    if (isDone) history.back() // the strip there says what was moved, with «Angre»
  }
  const isFromHere = history.location.state.__TSR_index > 0
  return (
    <Around
      key={step} asked={{ lambing, step: Number(step) }} tab="/fodsler" name={({ name, of, born }) => [name, of ?? (born?.isNamed ? born.name : undefined)].filter(Boolean).join(', ')} gone="Steget er fjernet."
      back={{ to: `/fodsel/${lambing}`, label: isFromHere ? 'Tilbake' : 'Lamminga', onGo: (event) => { if (isFromHere && !event.metaKey && !event.ctrlKey && !event.shiftKey) { event.preventDefault(); history.back() } } }}
      foot={(about, picture) => <>
        {markSlip ?? slip}
        {about?.born && <button className="lv-btn" type="button" aria-disabled={isBusy || isOff(about, picture)} onClick={() => isOff(about, picture) || move(about, picture!)}>{isBusy ? 'Flytter' : 'Flytt tida hit'}</button>}
      </>}
    />
  )
}
