import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { people } from '../access'
import { newest, type Newest } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { Farm, whoIsIn } from '../screens/Farm'
import { clockTime, MINUTE, PATIENCE } from '../times'
import { useAlerts } from '../useAlerts'

export const Route = createFileRoute('/garden')({ component: Page, head: () => ({ meta: [{ title: 'Gården, Lammevakt' }] }) })

/** Asks once when it is opened, and each time the phone is taken up again. */
function Page() {
  const [said, setSaid] = useState<Newest | 'asking' | 'silent'>('asking')
  const [who, setWho] = useState('\u00a0')
  const alerts = useAlerts()
  useEffect(() => {
    let question: AbortController | undefined
    async function ask() {
      question?.abort()
      if (document.hidden) return
      const mine = (question = new AbortController())
      const limit = setTimeout(() => mine.abort(), PATIENCE)
      people({ signal: AbortSignal.timeout(15_000) }) // the database may have to wake, and the camera's row doesn't wait for it
        .then((all) => whoIsIn(all.filter(({ me, state }) => !me && state === 'in').map(({ name }) => name)), () => 'Alle som ser bildene')
        .then((words) => { if (question === mine) setWho(words) })
      const answer = await newest({ signal: mine.signal }).catch(() => 'silent' as const)
      clearTimeout(limit)
      if (question === mine) setSaid(answer)
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => {
      question?.abort()
      question = undefined
      document.removeEventListener('visibilitychange', ask)
    }
  }, [])
  const isSet = typeof said === 'string' || said.alertMinutes !== null
  return (
    <Farm
      camera={cameraNow(said)}
      alerts={alerts.on === undefined ? '\u00a0' : alerts.on && !isSet ? 'Kommer ikke ennå' : `${alerts.on ? 'På' : 'Av'} for denne ${alerts.device}`}
      noAlerts={alerts.on === false || (alerts.on && !isSet)}
      who={who}
      slip={useMarkSlip()}
    />
  )
}

function cameraNow(said: Newest | 'asking' | 'silent') {
  if (said === 'asking') return '\u00a0'
  if (said === 'silent') return 'Får ikke kontakt med Lammevakt'
  if (!said.picture) return 'Ikke koblet til'
  const age = said.now - said.picture.receivedAt
  return age < MINUTE ? 'Sender' : `Ingen bilder siden ${clockTime(said.picture.receivedAt, age)}`
}
