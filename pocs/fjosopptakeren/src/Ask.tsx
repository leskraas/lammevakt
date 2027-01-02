import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import './help.css'
import { LONGEST_QUESTION, nextAfter, placeOf, shownFrom, stepOf, type Deed, type Other, type PlaceId, type StepId } from './help'
import { askHelp } from './helpApi'
import { icon } from './icon'
import { Sheet } from './Sheet'
import { helped, lookAgain, useHelp } from './useHelp'
import { toTitle } from './usePassOn'

const bubble = icon(24, 2, <><path d="M4 5h16v11.5h-8.5L7 20.5v-4H4z" /><path d="M8 9.3h8M8 12.4h5" /></>)

export type Deeds = Partial<Record<Deed, () => void>>
type Props = {
  place: PlaceId
  /** What a button does here, when that isn't what it does everywhere. */
  deeds?: Deeds
}

/** «Spør», last in the header of each step. Not there without the owner's key. */
export function Ask(props: Props) {
  const isOn = useHelp()
  const [isOpen, setIsOpen] = useState(false)
  if (!isOn && !isOpen) return null
  return (
    <>
      <button className="lv-word he-ask" type="button" onClick={() => setIsOpen(true)}>{bubble}Spør</button>
      {isOpen && <AskSheet {...props} onClosed={() => { setIsOpen(false); lookAgain(); setTimeout(() => { if (document.activeElement === document.body) toTitle() }) }} />}
    </>
  )
}

const SAYS: Record<Other | 'silent' | 'full' | 'off', string> = {
  unsure: 'Det skjønte jeg ikke. Skriv det på en annen måte.',
  animal: 'Lammevakt gir ikke råd om dyret. Det gjør veterinæren.',
  silent: 'Får ikke svar nå. Alt annet i appen virker som før.',
  full: 'Ikke flere spørsmål i dag. Alt annet i appen virker som før.',
  off: 'Ingen å spørre nå. Alt annet i appen virker som før.',
}

/** One thing in, and one thing out: what the farmer is stuck on, and one next step in the app's own words. Nothing he writes is kept when the sheet closes. */
export function AskSheet({ place, deeds, onClosed }: Props & { onClosed: () => void }) {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [asked, setAsked] = useState('')
  const [said, setSaid] = useState<StepId | keyof typeof SAYS | 'reading'>()
  const heading = useRef<HTMLHeadingElement>(null)
  const question = useRef(0) // a late answer to one that is left says nothing

  useEffect(() => { if (said || asked) heading.current?.focus({ preventScroll: true }) }, [said]) // the button that had it is gone
  useEffect(() => () => { question.current = -1 }, [])

  async function send(words: string) {
    if (!words) return
    const mine = ++question.current
    setTyped(words)
    setAsked(words)
    setSaid('reading')
    const answer = await helped((options) => askHelp({ data: { place, words }, ...options }))
    if (mine === question.current) setSaid(answer.state === 'answered' ? answer.answer : answer.state)
  }

  const everywhere: Deeds = {
    pc: () => navigate({ to: '/kamera/pc' }),
    people: () => navigate({ to: '/folk' }),
    screen: () => navigate({ to: '/skjermen', hash: shownFrom(place) }),
  }
  const { examples } = placeOf(place)
  return (
    <Sheet label="Hva står du fast på?" onClosed={onClosed}>
      {(close) => {
        if (!said) return (
          <form className="lv-form he-sheet" onSubmit={(event) => { event.preventDefault(); send(typed.trim()) }}>
            <h2 className="lv-say" ref={heading} tabIndex={-1} id="he-what">Hva står du fast på?</h2>
            <div>
              <input className="lv-field" aria-labelledby="he-what" aria-describedby="he-sent" value={typed} maxLength={LONGEST_QUESTION} autoComplete="off" enterKeyHint="send" placeholder="Skriv eller snakk" onChange={(event) => setTyped(event.target.value)} />
              <p className="lv-small lv-muted he-under">Mikrofonen på tastaturet skriver det du sier.</p>
            </div>
            <ul className="he-examples">{examples.map((words) => <li key={words}><button type="button" onClick={() => send(words)}>«{words}»</button></li>)}</ul>
            <button className="lv-btn lv-main">Send</button>
            <p className="lv-small lv-muted" id="he-sent">Ikke skriv passord her. Det du skriver, sendes til Claude. Bilder blir ikke sendt.</p>
          </form>
        )
        const words = said === 'reading' ? 'Leser' : said in SAYS ? SAYS[said as keyof typeof SAYS] : stepOf(said as StepId).says
        return (
          <div className="lv-form he-sheet">
            <p className="lv-muted he-asked">«{asked}»</p>
            <h2 className="lv-say" ref={heading} tabIndex={-1} role="status">{words}</h2>
            {said !== 'reading' && <div className="lv-two lv-equal">{buttons(said, close)}</div>}
          </div>
        )
      }}
    </Sheet>
  )

  function buttons(said: StepId | keyof typeof SAYS, close: () => void) {
    const shut = (isMain = false) => <button key="close" className={isMain ? 'lv-btn lv-main he-alone' : 'lv-btn'} type="button" onClick={close}>Lukk</button>
    if (said === 'unsure') return <><button className="lv-btn lv-main" type="button" onClick={() => setSaid(undefined)}>Skriv på nytt</button>{shut()}</>
    if (said === 'silent') return <><button className="lv-btn lv-main" type="button" onClick={() => send(asked)}>Prøv igjen</button>{shut()}</>
    if (said in SAYS) return shut(true)
    const { button, does } = stepOf(said as StepId), next = nextAfter(place, said as StepId)
    if (does === 'close' && !next) return shut(true)
    return (
      <>
        <button key={said} className="lv-btn lv-main" type="button" onClick={() => { close(); (deeds?.[does] ?? everywhere[does])?.() }}>{button}</button>
        {next ? <button key="next" className="lv-btn" type="button" onClick={() => setSaid(next)}>Fortsatt ikke</button> : shut()}
      </>
    )
  }
}
