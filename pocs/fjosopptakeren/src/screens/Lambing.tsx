import type { ReactNode } from 'react'
import type { Reading } from '../clock'
import { Frame } from '../Frame'
import { bellOff, chevronRight } from '../icon'
import { Limit } from '../Limit'
import { LineOfSteps, Marks, NoPicture, Num, Picture, Slip, type MarkKind } from '../parts'

type Props = {
  name: string
  /** The one the lamb was seen in, or else the newest from the barn. `old`: when it came, when that is long ago. */
  picture?: { src: string; alt: string; old?: string }
  lambs: number
  /** Who logged the last step: «Sett av Lammevakt». */
  by: string
  /** Missing when none runs, as for a lamb logged long after it came. */
  clock?: Reading
  /** The steps in a line. One without a time is not logged. */
  steps: { name: string; at?: string; missing?: string }[]
  /** Who has taken it, and when. */
  taken?: { by: string; at: string; mine: boolean }
  slip?: ReactNode
  onTake: () => void
  onGiveBack: () => void
  /** Only for what the camera saw. */
  onWrong?: () => void
  /** Its times and its name, and «Ferdig». */
  onOpen?: () => void
  onDone?: () => void
  onMark: (kind: MarkKind) => void
  /** Only while the water bag is the next step. */
  onWaterBag?: () => void
  /** What it has come to, when that isn't how many lambs there are. */
  say?: string
  /** An alert that is not ready, or not sent. */
  warning?: string
  /** What stands where the clock would, when none runs. */
  noClock?: string
}

const COUNTS = ['Ingen', 'Et', 'To', 'Tre', 'Fire', 'Fem', 'Seks']

/** A lambing under way: the picture first, then the clock, then who has taken it. */
export const Lambing = ({ name, picture, lambs, by, clock, steps, taken, slip, onTake, onGiveBack, onWrong, onOpen, onDone, onMark, onWaterBag, say, warning, noClock = 'Ingen klokke går.' }: Props) => (
  <Frame
    title={name}
    className="lv-lambing"
    back={{ to: '/', label: 'Fjøset' }}
    right={onDone && <button className="lv-word" onClick={onDone}>Ferdig</button>}
    behind={picture?.src}
    dim={!!picture?.old}
    light
    foot={<>
      {slip ?? (taken
        ? <Slip text={taken.mine ? 'Du tar den' : `${taken.by} tar den`} fact={`Svarte ${taken.at}`} onUndo={taken.mine ? onGiveBack : undefined} undoName="Angre, jeg tar den ikke" />
        : <button className="lv-btn lv-main" onClick={onTake}>Jeg tar den</button>)}
      <Marks lambs={lambs} onMark={onMark} onWaterBag={onWaterBag} />
    </>}
  >
    {picture ? <Picture {...picture} /> : <NoPicture />}
    <div className="lv-body">
      <h2 className="lv-say">{say ?? `${COUNTS[lambs] ?? lambs} lam er født.`}</h2>
      <div className="lv-who">
        {onOpen ? <button onClick={onOpen}><b>{name}{chevronRight}</b><small>{by}</small></button> : <p><b>{name}</b><small className="lv-muted">{by}</small></p>}
        {onWrong && <button className="lv-word" onClick={onWrong}>Stemmer ikke</button>}
      </div>
      <div className="lv-glass">
        {clock ? <>
          <Num minutes={clock.minutes} hours={clock.hours} words={clock.words} over={clock.past} />
          <p className="lv-pair"><span>{clock.came}</span><span className="lv-muted">{clock.limitText}</span></p>
          <Limit {...clock} />
          {clock.may && <p className="lv-small lv-may">{clock.may}</p>}
        </> : <p>{noClock}</p>}
      </div>
      {warning && <p className="lv-warning" role="status">{bellOff}{warning}</p>}
      <LineOfSteps steps={steps} missing="ikke logget" />
    </div>
  </Frame>
)
