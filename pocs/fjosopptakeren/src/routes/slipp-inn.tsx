import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { answer, asking, type Asking } from '../access'
import { Frame } from '../Frame'

/** A yes or a no to a device that waits. Its id stands after the `#`. */
export const Route = createFileRoute('/slipp-inn')({ ssr: false, component: () => <div className="lv-app"><LetIn /></div>, head: () => ({ meta: [{ title: 'Slipp inn' }] }) })

const WORDS = {
  pc: { say: 'Slippe inn denne PC-en?', where: 'Det samme tallet skal stå på PC-en. Den ser bildene som deg.', yes: 'Slipp inn', done: 'PC-en er inne.' },
  phone: { say: 'Slippe inn denne telefonen?', where: 'Det samme tallet skal stå på den andre telefonen. Den ser bildene som deg.', yes: 'Slipp inn', done: 'Telefonen er inne.' },
  home: { say: '', where: 'Da slipper du inn appen på din egen telefon.', yes: 'Ja, slipp inn', done: 'Appen på Hjem-skjermen er inne.' },
}

function LetIn() {
  const [asked, setAsked] = useState<Asking | null>()
  const [state, setState] = useState<'asking' | 'busy' | 'in' | 'out' | 'gone' | 'silent'>('asking')
  const [given, setGiven] = useState<boolean>() // the yes or no that was tapped, which may have got through though no answer came
  const signal = () => AbortSignal.timeout(10_000)

  async function look() {
    setState('asking')
    setGiven(undefined)
    const id = location.hash.slice(1)
    try {
      const found = /^[\w-]{22}$/.test(id) ? await asking({ data: id, signal: signal() }) : null
      setAsked(found)
      if (!found) setState('gone')
    } catch {
      setState('silent')
    }
  }
  useEffect(() => {
    look()
    addEventListener('hashchange', look) // the next code read in the same tab
    return () => removeEventListener('hashchange', look)
  }, [])

  async function say(yes: boolean) {
    if (state === 'busy') return
    setState('busy')
    setGiven(yes)
    try {
      const isAnswered = await answer({ data: { id: asked!.id, yes }, signal: signal() })
      setState(isAnswered ? (yes ? 'in' : 'out') : 'gone')
    } catch {
      setState('silent')
    }
  }

  const words = asked && WORDS[asked.kind]
  const toBarn = <a className="lv-btn lv-main" href="/">Til Fjøset</a>
  const page = (title: string, foot?: React.ReactNode, why?: string) => (
    <Frame title="Lammevakt" className="lv-middle" foot={foot}><div className="lv-body" role="status"><h2 className="lv-say">{title}</h2>{why && <p className="lv-muted">{why}</p>}</div></Frame>
  )
  if (state === 'gone') return page('Koden virker ikke lenger.', toBarn, 'Den virker i ti minutter. Lag en ny der du vil inn.')
  if (state === 'silent') return page('Får ikke kontakt med Lammevakt.', <button className="lv-btn lv-main" onClick={() => (given === undefined ? look() : say(given))}>Prøv igjen</button>)
  if (state === 'out') return page('Ikke sluppet inn.', toBarn)
  if (!asked || !words) return <Frame title="Lammevakt" className="lv-middle"><p className="heard" role="status">Et øyeblikk</p></Frame>
  if (state === 'in') return page(words.done, toBarn)
  return (
    <Frame title="Lammevakt" className="lv-middle" foot={<>
      <button className="lv-btn lv-main" aria-disabled={state === 'busy'} onClick={() => say(true)}>{words.yes}</button>
      <button className="lv-btn lv-bare" aria-disabled={state === 'busy'} onClick={() => say(false)}>Nei</button>
    </>}>
      <div className="lv-body">
        <h2 className="lv-say">{asked.kind === 'home' ? `Står det ${asked.number} på Hjem-skjermen?` : words.say}</h2>
        {asked.kind !== 'home' && <p className="ac-number">{asked.number}</p>}
        <p className="lv-muted">{words.where}</p>
      </div>
    </Frame>
  )
}
