import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { askDoor, type Knock } from '../access'
import css from '../access.css?url'
import { Frame } from '../Frame'
import { unhurried } from '../Retry'
import { Heading, TheNumber, TryAgain } from '../WayIn'

/** On a phone that is in: whether a PC, a new phone or its own Home Screen may come in. What it is about stands after the `#`, from the QR code. */
export const Route = createFileRoute('/slipp-inn')({
  ssr: false, // the server can't see what stands after the `#`
  head: () => ({ meta: [{ title: 'Slipp inn, Lammevakt' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: LetIn,
})

const WORDS = {
  pc: { title: () => 'Slippe inn denne PC-en?', about: 'Det samme tallet skal stå på PC-en. Den ser bildene som deg.', yes: 'Slipp inn' },
  phone: { title: () => 'Slippe inn denne telefonen?', about: 'Det samme tallet skal stå på den nye telefonen. Den ser bildene som deg.', yes: 'Slipp inn' },
  home: { title: (number: number) => `Står det ${number} på Hjem-skjermen?`, about: 'Da slipper du inn appen på din egen telefon.', yes: 'Ja, slipp inn' },
}

function LetIn() {
  const [knock, setKnock] = useState<Knock | 'asking' | 'gone' | 'silent'>('asking')
  const [busy, setBusy] = useState<'yes' | 'no'>()
  const [isFailed, setFailed] = useState(false)
  const navigate = useNavigate()

  async function ask() {
    try {
      const said = await askDoor('svar', { id: location.hash.slice(1) || undefined })
      setKnock(('knock' in said && said.knock) || 'gone')
    } catch {
      setKnock('silent')
    }
  }
  useEffect(() => {
    ask()
    addEventListener('hashchange', ask) // the next code, opened in the same tab
    return () => removeEventListener('hashchange', ask)
  }, [])

  async function say(answer: 'yes' | 'no') {
    if (busy || typeof knock === 'string') return
    setBusy(answer)
    setFailed(false)
    try {
      const said = await unhurried(askDoor('svar', { id: knock.id, answer }))
      if (answer === 'yes' && !('stored' in said && said.stored)) return setKnock('gone')
      navigate({ to: answer === 'yes' || knock.device === 'home' ? '/' : '/folk', replace: true })
    } catch {
      setFailed(true)
    } finally {
      setBusy(undefined)
    }
  }

  if (typeof knock === 'string') {
    const title = { asking: 'Henter tallet', gone: 'Koden virker ikke lenger.', silent: 'Får ikke kontakt med Lammevakt.' }[knock]
    return (
      <div className="lv-app">
        <Frame title="Lammevakt" key={knock} foot={knock === 'silent' ? <TryAgain ask={ask} /> : knock === 'gone' && <a className="lv-btn" href="/">Til Fjøset</a>}>
          <div className="lv-body lv-mid"><Heading>{title}</Heading>{knock === 'gone' && <p className="lv-muted">Den virker i ti minutter. Vis en ny der du vil inn.</p>}</div>
        </Frame>
      </div>
    )
  }
  const { title, about, yes } = WORDS[knock.device]
  const foot = (
    <>
      <button className="lv-btn lv-main" aria-disabled={!!busy} onClick={() => say('yes')}>{busy === 'yes' ? 'Slipper inn' : yes}</button>
      <button className="lv-btn lv-bare" aria-disabled={!!busy} onClick={() => say('no')}>Nei</button>
    </>
  )
  return (
    <div className="lv-app">
      <Frame title="Lammevakt" key={knock.id} foot={foot}>
        <div className="lv-body lv-mid">
          <Heading>{title(knock.number)}</Heading>
          {knock.device !== 'home' && <TheNumber>{knock.number}</TheNumber>}
          <p className="lv-muted">{about}</p>
          <p className="lv-small" role="status">{isFailed && 'Svaret er ikke sendt. Får ikke kontakt med Lammevakt.'}</p>
        </div>
      </Frame>
    </div>
  )
}
