import { createFileRoute } from '@tanstack/react-router'
import { newest, type Newest } from '../api'
import { useThisPhone } from '../parts'
import { Farm } from '../screens/Farm'
import { clockTime, LIMIT, MINUTE } from '../times'
import { useAlertsOn } from '../useAlertsOn'
import { useAnswer } from '../useAnswer'

export const Route = createFileRoute('/garden')({ component: Page, head: () => ({ meta: [{ title: 'Gården, Lammevakt' }] }) })

function howItSends({ picture, now }: Newest) {
  if (!picture) return 'Ikke koblet til'
  const age = now - picture.receivedAt
  if (age < MINUTE) return 'Sender'
  const at = clockTime(picture.receivedAt, age)
  return age < LIMIT ? `Siste bilde ${at}` : `Ingen bilder siden ${at}`
}

function Page() {
  const { answer, silent } = useAnswer((signal) => newest({ signal }), { onWake: true, every: 30_000 })
  const alertsOn = useAlertsOn()
  const phone = useThisPhone()
  return (
    <Farm
      camera={answer ? howItSends(answer) : silent ? 'Får ikke kontakt med Lammevakt' : ''}
      alerts={alertsOn === undefined ? '' : `${alertsOn ? 'På' : 'Av'} for ${phone}`}
      isDeaf={alertsOn === false}
    />
  )
}
