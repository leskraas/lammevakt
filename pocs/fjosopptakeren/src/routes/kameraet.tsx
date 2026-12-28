import { createFileRoute } from '@tanstack/react-router'
import { newest } from '../api'
import { toTitle } from '../Frame'
import { Retry } from '../Retry'
import { Camera } from '../screens/Camera'
import { useNewest } from '../useNewest'

export const Route = createFileRoute('/kameraet')({ component: Page, head: () => ({ meta: [{ title: 'Kameraet, Lammevakt' }] }) })

function Page() {
  const { picture, age, state, ask } = useNewest(newest)
  return <Camera picture={picture} age={age} state={state} retry={state === 'silent' && <Retry ask={ask} onGone={toTitle} />} />
}
