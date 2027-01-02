import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { around, type About, type Around as Asked, type Picture } from './api'
import { Frame } from './Frame'
import { NoPicture } from './parts'
import { Retry } from './Retry'
import { Through } from './Through'
import { dateOf, PATIENCE, TEN, timeOf } from './times'
import { toTitle } from './usePassOn'

type Answer = Awaited<ReturnType<typeof around>>
type Props = Pick<ComponentProps<typeof Frame>, 'back' | 'tab'> & {
  asked: Asked
  /** What the moment is called, in the header: «Lam født 02:24». */
  name: (about: About) => string
  /** What to say when it is gone. */
  gone: string
  /** What to say under the frame when there are no pictures of it. */
  none?: (about: About) => string
  /** What stays at the bottom, told of the picture shown. */
  foot?: (about: About | undefined, picture: Picture | undefined) => ReactNode
}

/** The pictures from ten minutes before a moment to ten minutes after, opened on the nearest. They are asked for once, and no others can be reached. */
export function Around({ asked, name, gone, none, back, tab, foot }: Props) {
  const [answer, setAnswer] = useState<Answer>()
  const [isSilent, setSilent] = useState(false)
  const [shown, setShown] = useState<number>()
  const question = useRef<AbortController>(null)
  const about = JSON.stringify(asked)

  const ask = useCallback(async () => {
    question.current?.abort()
    const mine = (question.current = new AbortController())
    const limit = setTimeout(() => mine.abort(), PATIENCE)
    const said = await around({ data: JSON.parse(about) as Asked, signal: mine.signal }).catch(() => undefined)
    clearTimeout(limit)
    if (mine !== question.current) return
    if (said) setAnswer(said)
    setSilent(!said || (!!said.about && !said.pictures))
  }, [about])
  useEffect(() => {
    ask()
    return () => {
      question.current?.abort()
      question.current = null
    }
  }, [ask])

  const moment = answer?.about ?? undefined, pictures = answer?.pictures ?? []
  const nearest = moment && pictures.length ? pictures.reduce((best, { receivedAt }, i) => (Math.abs(receivedAt - moment.at) < Math.abs(pictures[best].receivedAt - moment.at) ? i : best), 0) : -1
  const at = shown ?? nearest, picture = pictures[at]
  const from = moment && moment.at - TEN, to = moment && Math.min(moment.at + TEN, answer!.now)
  const right = moment && <span className="lv-small lv-right"><b>{name(moment)}</b></span>
  const frame = { back, tab, right, foot: foot?.(moment, picture) }

  if (answer && !moment) {
    return <Frame back={back} tab={tab} foot={frame.foot}><div className="lv-body"><h1 className="lv-say" role="status" tabIndex={-1}>{gone}</h1></div></Frame>
  }
  if (moment && answer?.pictures && !pictures.length) {
    return (
      <Frame {...frame}>
        <NoPicture><h1 className="lv-none-said" role="status" tabIndex={-1}>Ingen bilder fra {timeOf(from!)} til {timeOf(to!)}</h1><p>{dateOf(from!)}</p></NoPicture>
        {none && <div className="lv-body"><p className="lv-muted">{none(moment)}</p></div>}
      </Frame>
    )
  }
  const step = (by: number) => ({ off: !isSilent && !answer ? true : !pictures[at + by], press: () => { if (pictures[at + by]) setShown(at + by) } })
  return (
    <Through
      {...frame} picture={picture} pictures={pictures} at={at} marked={nearest < 0 ? undefined : nearest} silent={isSilent} askAgain={ask}
      near={[1, 2, -1].flatMap((by) => pictures[at + by] ?? [])}
      range={moment ? `${dateOf(from!)}, ${timeOf(from!)}–${timeOf(to!)}` : '\u00a0'}
      show={(picture) => setShown(pictures.indexOf(picture))} previous={step(-1)} next={step(1)}
    />
  )
}
