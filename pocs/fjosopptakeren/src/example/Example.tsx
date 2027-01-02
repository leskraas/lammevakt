import { useState, type ReactNode } from 'react'
import { EdgeLight, LIGHT } from '../EdgeLight'
import { FootNote, Frame } from '../Frame'
import { barn } from '../icon'
import { Limit } from '../Limit'
import { LineOfSteps, Num, Picture, Slip } from '../parts'
import { Stage, type Move } from '../Stage'
import { clockTime, dateOf } from '../times'
import { clockAt, NIGHT, SIGNS, type Moment } from './night'

const weekday = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', timeZone: 'Europe/Oslo' })
const dayOf = (at: number) => { const day = weekday.format(at); return `${day[0].toUpperCase()}${day.slice(1)} ${dateOf(at)}` }
const minute = (at: number) => clockTime(at, 0)

/** What was tapped in the moment that is shown. */
type Answer = 'taken' | 'not so'

type Props = {
  onLeave: () => void
  /** What the way out is called when the night is over. */
  done: 'Tilbake' | 'Ferdig'
}

/** «Se en natt»: the example night in eight moments, on drawn pictures (M44). It knows no server, stores nothing and alerts no phone. */
export function Example({ onLeave, done }: Props) {
  const [{ step, move }, setShown] = useState<{ step: number; move: Move }>({ step: 0, move: 'fade' })
  const [answer, setAnswer] = useState<Answer>()
  const moment = NIGHT[step]

  function go(to: number) {
    setAnswer(undefined)
    setShown({ step: to, move: 'alert' in NIGHT[to] ? 'lock' : 'alert' in moment ? 'open' : 'fade' })
  }

  const isLast = step === NIGHT.length - 1
  const head = (
    <>
      <ol className="ex-strokes" aria-hidden="true">{NIGHT.map((_, i) => <li key={i} className={i <= step ? 'ex-gone' : undefined} />)}</ol>
      <b>Tegnet eksempel</b>
      {'say' in moment && <time className="lv-muted">{minute(moment.at)}</time>}
      <button className="lv-word" onClick={onLeave}>Avslutt</button>
    </>
  )
  return (
    <FootNote.Provider value={isLast ? undefined : 'Lammevakt ser etter lam. Pressveer og vannblære logger dere selv.'}>
      <div className="lv-fill ex-night">
        <Stage id={`${step}`} move={move}>
          {'alert' in moment
            ? <Locked at={moment.at} alert={moment.alert} head={head} onOpen={() => go(step + 1)} />
            : <Seen moment={moment} head={head} answer={answer} onAnswer={setAnswer} onNext={() => go(step + 1)} end={isLast && (
              <>
                <button className="lv-btn lv-main" onClick={onLeave}>{done}</button>
                <button className="lv-btn lv-bare" onClick={() => go(0)}>Se den igjen</button>
              </>
            )} />}
        </Stage>
        {'take' in moment && <EdgeLight ms={LIGHT.lamb} />}
        <p className="heard" role="status">{`Steg ${step + 1} av ${NIGHT.length}. ${'say' in moment ? moment.say : `Varsel: ${moment.alert.title}. ${moment.alert.body}`}`}</p>
      </div>
    </FootNote.Provider>
  )
}

type SeenProps = {
  moment: Extract<Moment, { say: string }>
  head: ReactNode
  answer?: Answer
  onAnswer: (answer?: Answer) => void
  onNext: () => void
  /** The buttons when the night is over. */
  end: ReactNode
}

/** A moment in the barn: the picture, what is seen in it, and how long it has gone on. */
function Seen({ moment, head, answer, onAnswer, onNext, end }: SeenProps) {
  const { at, light, say, under, signs, no, take, on } = moment
  const picture = moment.picture()
  const clock = moment.clock && clockAt(at, moment.clock.words)
  const line = signs && <LineOfSteps missing="ikke sett" steps={SIGNS.map((sign) => ({ name: sign.name, at: sign.at <= at ? minute(sign.at) : undefined }))} />
  const words = under && <p className="lv-muted">{under}</p>
  const next = take && answer !== 'taken'
    ? <button className="lv-btn lv-main" onClick={() => onAnswer('taken')}>Jeg tar den</button>
    : <button className="lv-btn lv-main" onClick={onNext}>{on?.[1] ?? 'La natta gå'}</button>
  return (
    <Frame behind={picture.src} light={light} right={head} foot={end || (
      <>
        {answer === 'taken' && <Slip text="Du tar den" fact={`Svarte ${minute(at)}`} onUndo={() => onAnswer()} undoName="Angre, jeg tar den ikke" />}
        {answer === 'not so' && <Slip text="Tatt tilbake i eksempelet" onUndo={() => onAnswer()} />}
        {no || on
          ? <div className="lv-two">{on ? <button className="lv-btn" onClick={onNext}>{on[0]}</button> : <button className="lv-btn" onClick={() => onAnswer('not so')}>{no}</button>}{next}</div>
          : next}
      </>
    )}>
      <Picture {...picture} />
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>{say}</h1>
        {!clock && words}
        {clock ? (
          <>
            <div className="lv-glass">
              <Num minutes={clock.minutes} words={clock.words} over={clock.past} />
              <p className="lv-pair"><span>{moment.clock!.came}</span><span className="lv-muted">{moment.clock!.limit ?? clock.limitText}</span></p>
              <Limit {...clock} />
            </div>
            {line}
            {words}
          </>
        ) : line && <div className="lv-glass">{line}</div>}
      </div>
    </Frame>
  )
}

type Alert = { title: string; body: string }
const AlertOn = ({ title, body, onOpen }: Alert & { onOpen: () => void }) => <button className="lv-alert" onClick={onOpen}>{barn}<span><b>{title}</b>{body}</span><small>nå</small></button>
/** The farmer's locked phone, drawn, with an alert on it, and the one before it. No phone gets them. */
export const Locked = ({ at, alert, before, head, onOpen }: { at: number; alert: Alert; before?: Alert; head: ReactNode; onOpen: () => void }) => (
  <Frame className="lv-lock" right={head} foot={<><AlertOn {...alert} onOpen={onOpen} />{before && <AlertOn {...before} onOpen={onOpen} />}</>}>
    <h1 tabIndex={-1}><span>{dayOf(at)}</span>{' '}<time>{minute(at)}</time></h1>
  </Frame>
)
