import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { newest, type Newest } from '../api'
import { useMarkSlip } from '../MarkButtons'
import { Farm } from '../screens/Farm'
import { clockTime, MINUTE, PATIENCE } from '../times'
import { useAlerts } from '../useAlerts'

export const Route = createFileRoute('/garden')({ component: Page, head: () => ({ meta: [{ title: 'Gården, Lammevakt' }] }) })

/** Asks once when it is opened, and each time the phone is taken up again. */
function Page() {
  const [said, setSaid] = useState<Newest | 'asking' | 'silent'>('asking')
  const alerts = useAlerts()
  useEffect(() => {
    let question: AbortController | undefined
    async function ask() {
      question?.abort()
      if (document.hidden) return
      const mine = (question = new AbortController())
      const limit = setTimeout(() => mine.abort(), PATIENCE)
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
  // Debt: the names come with access (piece A), which hands `whoIsIn` those who are in.
  return (
    <Farm
      camera={cameraNow(said)}
      alerts={alerts.on === undefined ? '\u00a0' : `${alerts.on ? 'På' : 'Av'} for denne ${alerts.device}`}
      noAlerts={alerts.on === false}
      who="Alle som ser bildene"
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
