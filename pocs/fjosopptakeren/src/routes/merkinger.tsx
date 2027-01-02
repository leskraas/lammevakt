import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { allMarks, removeMark, returnMark, type Mark } from '../api'
import { Frame } from '../Frame'
import { SAID, useMarkSlip } from '../MarkButtons'
import { listChanged, marksAnswered } from '../marks'
import { Retry, unhurried } from '../Retry'
import { dateOf, groupBy, inNorway, MINUTE, PATIENCE, TEN, timeOf, timeWithSecondsOf } from '../times'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/merkinger')({ component: Marks, head: () => ({ meta: [{ title: 'Merkinger, Lammevakt' }] }) })

/** Asks when it is opened and never again by itself, since a new row would move the others. A mark on its way is waited for, or it would be missing, and so is «Angre», or its mark would look as if it stays. */
function Marks() {
  const [said, setSaid] = useState<Mark[] | 'asking' | 'silent'>('asking')
  const question = useRef<AbortController>(null)

  async function ask() {
    question.current?.abort() // so they never pile up on a slow line
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    const answer = await marksAnswered(mine.signal).then(() => allMarks({ signal: mine.signal })).catch(() => 'silent' as const)
    clearTimeout(limit)
    if (mine === question.current) setSaid(answer)
  }
  useEffect(() => {
    ask()
    return () => {
      question.current?.abort()
      question.current = null
    }
  }, [])

  const marks = typeof said === 'string' ? [] : said
  const removals = useRemovals()
  const nameOf = namesOf(marks)
  return (
    <Frame back={{ to: '/natta', label: 'Natta' }} tab="/natta" foot={useMarkSlip()}>
      <div className="lv-body">
        <h1 className="lv-say" tabIndex={-1}>Merkinger</h1>
        <div className={said === 'asking' ? 'lv-group' : marks.length ? 'heard' : undefined} role="status">
          {marks.length > 0 && 'Merkingene er hentet'}
          {said === 'asking' && <><p className="lv-muted">Henter merkingene</p><div className="lv-glass lv-row-waits" /></>}
          {said === 'silent' && <p className="lv-muted">Får ikke kontakt med Lammevakt.</p>}
          {typeof said !== 'string' && !said.length && <p className="lv-muted">Trykk «Lam født nå» på Fjøset, så kommer merket her.</p>}
        </div>
        {said === 'silent' && <Retry ask={ask} onGone={toTitle} />}
        {groupBy(marks, dateInNorway).map((ofDate) => (
          <section className="lv-group" key={ofDate[0].id}>
            <h2 className="lv-h3">{dateOf(ofDate[0].at)}</h2>
            <ol className="lv-glass lv-rows">
              {ofDate.map((mark) => <Row key={mark.id} mark={mark} name={nameOf(mark)} how={removals.of(mark)} onTap={() => removals.tap(mark)} />)}
            </ol>
          </section>
        ))}
        <p className="heard" role="status">{removals.last && `${nameOf(removals.last)}: ${SAYS[removals.of(removals.last)!]}`}</p>
      </div>
    </Frame>
  )
}

/** How it goes with taking one mark away or putting it back. */
type How = 'removing' | 'removed' | 'not removed' | 'returning' | 'returned' | 'not returned'
const SAYS: Record<How, string> = { removing: 'Fjerner', removed: 'Fjernet', 'not removed': 'Ikke fjernet', returning: 'Angrer', returned: 'Satt tilbake', 'not returned': 'Fjernet. Ikke angret' }
/** How long the app may take, as for a mark. */
const REMOVE_PATIENCE = 10_000

/** «Fjern» and «Angre» for each row by itself, for as long as the page is open. */
function useRemovals() {
  const [all, setAll] = useState<Record<number, How>>({})
  const [last, setLast] = useState<Mark>()
  const going = useRef(new Set<number>())
  const of = ({ id }: Mark): How | undefined => all[id]

  async function tap(mark: Mark) {
    const { id } = mark, how = all[id]
    if (going.current.has(id)) return
    going.current.add(id)
    const isBack = how === 'removed' || how === 'not returned'
    const say = (now: How) => { setAll((before) => ({ ...before, [id]: now })); setLast(mark) }
    say(isBack ? 'returning' : 'removing')
    try {
      await unhurried((isBack ? returnMark : removeMark)({ data: id, signal: AbortSignal.timeout(REMOVE_PATIENCE) }))
      listChanged(mark, isBack)
      say(isBack ? 'returned' : 'removed')
    } catch {
      say(isBack ? 'not returned' : 'not removed')
    }
    going.current.delete(id)
  }
  return { of, last, tap }
}

/** One mark: the way to its pictures, and «Fjern», which has «Angre» in its place afterwards. The row stands still whatever becomes of it. */
function Row({ mark: { id, at, by }, name, how, onTap }: { mark: Mark; name: string; how?: How; onTap: () => void }) {
  const isGone = how === 'removed' || how === 'returning' || how === 'not returned', isBusy = how === 'removing' || how === 'returning'
  const from = timeOf(at - TEN), to = timeOf(Math.min(at + TEN, Date.now()))
  const word = how === 'not removed' || how === 'not returned' ? 'Prøv igjen' : isGone ? 'Angre' : 'Fjern'
  const inside = <><b>{name}</b><small>{how && how !== 'returned' ? SAYS[how] : <>{by && `${by}. `}Se {from}–{to}</>}</small></>
  return (
    <li className={isGone ? 'lv-row lv-removed' : 'lv-row'}>
      {isGone ? <span>{inside}</span> : <Link className="lv-to" to="/merkinger/$id" params={{ id: `${id}` }}>{inside}</Link>}
      <button className="lv-word" type="button" aria-label={`${word}: ${name}`} aria-disabled={isBusy} onClick={onTap}>{word}</button>
    </li>
  )
}

/** What each mark is called. Two of the same kind in the same minute have their seconds. */
function namesOf(marks: Mark[]) {
  const minute = ({ kind, at }: Mark) => `${kind} ${Math.floor(at / MINUTE)}`, count = new Map<string, number>()
  for (const mark of marks) count.set(minute(mark), (count.get(minute(mark)) ?? 0) + 1)
  return (mark: Mark) => `${SAID[mark.kind]} ${(count.get(minute(mark))! > 1 ? timeWithSecondsOf : timeOf)(mark.at)}`
}

/** The same date in another year is another one. */
function dateInNorway(at: number) {
  const { year, month, day } = inNorway(at)
  return `${year} ${month} ${day}`
}
