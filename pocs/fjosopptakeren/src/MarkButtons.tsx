import { useHydrated } from '@tanstack/react-router'
import { mark, sendWaiting, undo, useMarks, type Told } from './marks'
import { Marks, Slip } from './parts'
import { timeOf, timeWithSecondsOf } from './times'

/** What each kind of mark is called once it is made. */
export const SAID = { helped: 'Måtte hjelpe', lamb: 'Lam født' }

/** «Lam født 22:06 og Måtte hjelpe 22:08». A mark made from a picture has its seconds too. */
function wordsOf(marks: Told['marks']) {
  const each = marks.map(({ kind, at, exact }) => `${SAID[kind]} ${(exact ? timeWithSecondsOf : timeOf)(at)}`)
  return each.length > 1 ? `${each.slice(0, -1).join(', ')} og ${each[each.length - 1]}` : each[0]
}

/** What to tell about the marks, in the strip at the bottom of any page, or nothing. `also`: what else «Prøv igjen» does there. */
export function useMarkSlip(also?: () => void) {
  const { told } = useMarks()
  if (!told) return
  const words = wordsOf(told.marks)
  const last = wordsOf(told.marks.slice(-1))
  switch (told.state) {
    case 'saving': return <Slip text={words} saving />
    case 'waiting': return <Slip text={`${words} er ikke lagret.`} onAgain={() => { sendWaiting(); also?.() }} />
    case 'kept': return <Slip text={`${words} er ikke angret.`} busy={told.busy} onAgain={undo} />
    case 'stored': return <Slip text={words} fact={told.marks.at(-1)!.joined} busy={told.busy} onUndo={undo} undoName={`Angre ${last}`} />
  }
}

/** Says for a screen reader what became of a tap. It stays on the page, so the words are heard when they change. */
export function MarksSaid() {
  const { told } = useMarks()
  const became = told && { saving: 'Lagrer', stored: 'Lagret', waiting: 'Ikke lagret', kept: 'Ikke angret' }[told.state]
  return <p className="heard" role="status">{told && `${became}: ${wordsOf(told.marks)}`}</p>
}

/** The two marks. `now` gives the time of a tap, and `lambs` how many the lambing under way has; with `picture` they mark its moment, when there is one. */
export function MarkButtons(moment: { now: () => number; lambs?: number } | { picture: { receivedAt: number } | undefined }) {
  const isReady = useHydrated() // before the script has loaded a tap is lost, so the buttons must not look ready
  if ('now' in moment) return <Marks ready={isReady} lambs={moment.lambs} onMark={(kind) => mark(kind, moment.now(), false, kind === 'lamb' ? moment.lambs : 0)} />
  const at = moment.picture?.receivedAt
  return <Marks ready={isReady && at !== undefined} at={at === undefined ? '\u00a0' : timeWithSecondsOf(at)} onMark={(kind) => at !== undefined && mark(kind, at, true)} />
}
