import type { ReactNode } from 'react'
import type { Reading } from '../clock'
import { Frame } from '../Frame'
import { chevronRight, ringWithDot } from '../icon'
import { Limit } from '../Limit'
import { Marks, Num, Picture, type MarkKind } from '../parts'
import { Way } from '../way'

type Props = {
  picture: { src: string; alt: string }
  /** How old the newest picture is. */
  age: number
  /** The strip of the last eight hours. */
  hours: ReactNode
  /** The lambing under way. */
  lambing?: { name: string; lambs: number; clock: Reading }
  /** What was just stored. It stands where the lambing does, and goes by itself. */
  slip?: ReactNode
  onMark: (kind: MarkKind) => void
}

/** «Fjøset»: the newest picture, how old it is, and whether any were missing. */
export const Barn = ({ picture, age, hours, lambing, slip, onMark }: Props) => (
  <Frame
    title="Fjøset"
    right={<p className="lv-chip" role="status">{ringWithDot}Kameraet sender</p>}
    behind={picture.src}
    tab="/"
    foot={<>
      {slip ?? (lambing && <LambingRow {...lambing} />)}
      <Marks lambs={lambing?.lambs} onMark={onMark} />
    </>}
  >
    <Picture {...picture} />
    <div className="lv-body">
      <Num ms={age} words="siden siste bilde" />
      {hours}
    </div>
  </Frame>
)

const LambingRow = ({ name, clock }: { name: string; clock: Reading }) => (
  <Way className="lv-slip" to="/lamming">
    <span className={clock.past ? 'lv-over' : undefined}>{name}: {clock.minutes} min {clock.words}<Limit {...clock} thin /></span>
    {chevronRight}
  </Way>
)
