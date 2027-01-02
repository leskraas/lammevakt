import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Answered, bubble, SAYS, SENT, Write } from './Ask'
import { tellWhat } from './helpApi'
import { isCalled } from './lambing'
import { logSaid, notLogged, useLambings } from './lambings'
import { Sheet } from './Sheet'
import { helped, lookAgain, useHelp } from './useHelp'
import { toTitle } from './usePassOn'
import type { Log, Said } from './words'

const EXAMPLES = ['lam født i binge 3 for ti minutter siden', 'hun er i gang', 'avslutt lamminga']
/** What the sheet shows after «Send». `when`: what is to be logged, and the farmer must say when. `going`: that one has begun already. */
type Shown = { is: 'reading' | 'silent' | 'full' | 'off' } | Said | { is: 'when'; log: Log; now: number } | { is: 'going'; id: number; name: string }

/** «Skriv eller si det», last in the header of «Fjøset»: one thing that has happened, in the farmer's own words, and it is logged. Not there without the owner's key. */
export function Tell() {
  const isOn = useHelp(), lambings = useLambings(), navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState('')
  const [shown, setShown] = useState<Shown>()
  const heading = useRef<HTMLHeadingElement>(null)
  const closeSheet = useRef(() => {})
  const isThere = useRef(false), isMounted = useRef(true)
  const question = useRef(0) // a late answer to one that is left says nothing

  useEffect(() => { if (isOpen && (shown || asked)) heading.current?.focus({ preventScroll: true }) }, [shown]) // the button that had it is gone
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false } }, [])
  if (!isOn && !isOpen) return null

  function open(words = '') {
    question.current++
    setTyped(words)
    setAsked('')
    setShown(undefined)
    isThere.current = true
    setIsOpen(true)
  }
  async function send(words: string) {
    const mine = ++question.current
    setTyped(words)
    setAsked(words)
    setShown({ is: 'reading' })
    const answer = await helped((options) => tellWhat({ data: words, ...options }))
    if (mine !== question.current) return
    const next: Shown = answer.state === 'answered' ? answer.answer : { is: answer.state }
    if (next.is === 'log') log(next.log, next.now, words)
    else if (isThere.current) setShown(next)
    else if (isMounted.current) notLogged(() => open(words)) // closed while it read
  }
  /** Logs it, and the strip on the page says so. Asks first when nobody knows when it was, or when it would begin what has begun. */
  function log(what: Log, now: number, words = asked) {
    const { at, action, name } = what
    const going = action === 'start' && name ? lambings.find((one) => isCalled(one.name, name)) : undefined
    const ask: Shown | undefined = going ? { is: 'going', id: going.id, name: going.name } : at === null ? { is: 'when', log: what, now } : undefined
    if (ask && isThere.current) return setShown(ask)
    if (ask) return isMounted.current ? notLogged(() => open(words)) : undefined
    closeSheet.current()
    logSaid({ ...what, at: at! })
  }

  return (
    <>
      <button className="he-tell" type="button" aria-label="Skriv eller si det" onClick={() => open()}>{bubble}</button>
      {isOpen && (
        <Sheet label="Hva har skjedd?" onClosing={() => { isThere.current = false }} onClosed={() => { setIsOpen(false); lookAgain(); setTimeout(() => { if (document.activeElement === document.body) toTitle() }) }}>
          {(close) => {
            closeSheet.current = close
            if (!shown) return <Write title="Hva har skjedd?" examples={EXAMPLES} note={SENT} typed={typed} heading={heading} onType={setTyped} onSend={send} />
            const [says, buttons, isStacked] = answerTo(shown, close)
            return <Answered asked={asked} says={says} heading={heading} isStacked={isStacked}>{buttons}</Answered>
          }}
        </Sheet>
      )}
    </>
  )

  function answerTo(now: Shown, close: () => void): [string, ReactNode?, boolean?] {
    const button = (word: string, onTap: () => void, isMain = false) => <button key={word} className={isMain ? 'lv-btn lv-main' : 'lv-btn'} type="button" onClick={onTap}>{word}</button>
    const shut = button('Lukk', close), alone = <button key="alone" className="lv-btn lv-main he-alone" type="button" onClick={close}>Lukk</button>
    const write = () => setShown(undefined)
    const go = (to: string) => () => { close(); navigate({ to }) }
    switch (now.is) {
      case 'reading': case 'log': return ['Leser']
      case 'silent': return [SAYS.silent, <>{button('Prøv igjen', () => send(asked), true)}{shut}</>]
      case 'unsure': return [SAYS.unsure, <>{button('Skriv på nytt', write, true)}{shut}</>]
      case 'several': return ['Skriv én ting om gangen, så blir det riktig.', <>{button('Skriv på nytt', write, true)}{shut}</>]
      case 'app': return ['Det gjør du selv i appen. Her kan du bare logge det som har skjedd.', alone]
      case 'animal': case 'full': case 'off': return [SAYS[now.is], alone]
      case 'begun': return ['Hva har du sett?', <>
        {button('Pressveer', () => log({ action: 'start', at: now.at, name: now.name, lambs: 1 }, now.now))}
        {button('Vannblære', () => log({ action: 'water_bag', at: now.at, name: now.name, lambs: 1 }, now.now))}
        {button('Noe annet', close)}
      </>, true]
      case 'when': return ['Når var det?', <>{button('Nå nettopp', () => log({ ...now.log, at: now.now }, now.now))}{button('Skriv klokkeslettet', write)}</>]
      case 'going': return [`${now.name} er i gang fra før.`, <>{button('Åpne lamminga', go(`/lamming/${now.id}`), true)}{shut}</>]
      case 'finish': {
        const named = now.name ? lambings.filter(({ name }) => isCalled(name, now.name!)) : lambings
        return ['En lamming avslutter du selv, med «Ferdig» på lamminga.', <>{named.length === 1 ? button('Åpne lamminga', go(`/lamming/${named[0].id}`), true) : button('Åpne Fødsler', go('/fodsler'), true)}{shut}</>]
      }
    }
  }
}
