import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { night, pictureUrl, type Picture } from '../api'
import { drawable, fetchPicture, hold } from '../held'
import { answerNote, useLambingSlip } from '../lambings'
import { useMarkSlip } from '../MarkButtons'
import { nightOf, type Happened } from '../night'
import { Retry } from '../Retry'
import { Night } from '../screens/Night'
import { softCopy } from '../softCopy'
import { TEN, timeOf } from '../times'
import { useAsked } from '../useAsked'
import { useNightPages } from '../useNight'
import { toTitle } from '../usePassOn'

export const Route = createFileRoute('/natta/')({ component: Page })

/** «Natta». The pictures come from the receiver and what happened from the database, so each is there without the other. */
function Page() {
  const { seen, silent, ask } = useNightPages()
  const { answer: told, isSilent, again } = useAsked(useCallback(night, []))
  /** What was answered just now, until the night has been read again. */
  const [answers, setAnswers] = useState<Record<string, boolean | null>>({})
  useEffect(() => setAnswers({}), [told])
  const markSlip = useMarkSlip(), slip = useLambingSlip()

  const { from = 0, to = 0 } = seen ? nightOf(seen.now) : {}
  const ofNight = seen?.pictures.filter(({ receivedAt }) => receivedAt >= from && receivedAt < to) ?? []
  const lamb = told && [...told.happened.filter(({ what, picture }) => what === 'lamb' && picture), ...told.notes.filter(({ isRight, at }) => isRight !== false && at >= from)].sort((a, b) => b.at - a.at)[0]
  const top = lamb?.picture ? { id: lamb.picture, receivedAt: lamb.at } : ofNight[0] ?? seen?.pictures[0]
  const isWaiting = !seen || (!told && !isSilent)
  const notes = told?.notes.map((note) => (note.key in answers ? { ...note, isRight: answers[note.key] ?? undefined, isLogged: answers[note.key] === true } : note)) ?? []
  const isEmpty = seen && !seen.before && !seen.pictures.length
  return (
    <Night
      now={seen?.now ?? 0} gaps={seen?.gaps} told={told && { ...told, notes }} isEmpty={!!isEmpty}
      picture={useTop(isWaiting ? undefined : top ?? null)}
      hasFilm={ofNight.length > 1}
      silent={!seen && silent ? <><h2 className="lv-say" role="status">Får ikke kontakt med Lammevakt.</h2><Retry ask={async () => void (await Promise.all([ask(), again()]))} onGone={toTitle} /></> : undefined}
      untold={isSilent ? <><h2 className="lv-say" role="status">Får ikke hentet det som er logget.</h2><Retry ask={again} onGone={toTitle} /></> : undefined}
      thumb={(one) => <Thumb picture={one.picture ?? nearest(seen?.pictures, one)?.id} at={one.at} />}
      onSay={async ({ key }, isRight) => {
        const isStored = await answerNote(key, isRight)
        if (isStored) setAnswers((before) => ({ ...before, [key]: isRight }))
        return isStored
      }}
      slip={markSlip ?? slip}
    />
  )
}

/** The first picture of the ten minutes it happened in, which is on the phone when «Alle bildene» has been open. */
const nearest = (pictures: Picture[] | undefined, { at }: Happened) => pictures?.find(({ receivedAt }) => Math.floor(receivedAt / TEN) === Math.floor(at / TEN))

const Thumb = ({ picture, at }: { picture?: string; at: number }) =>
  picture ? <img className="lv-thumb lv-whole lv-little" src={pictureUrl(picture)} alt="" ref={hold} /> : <span className="lv-thumb lv-whole lv-little lv-missing" title={`Ingen bilder ${timeOf(at)}`} />

/** The picture on top when it can be drawn. Null: there is none, or it can't be fetched. */
function useTop(wanted: Picture | null | undefined) {
  const [shown, setShown] = useState<{ id: string; src: string; alt: string; copy: string; ratio: number } | { id: string; src?: undefined }>()
  const id = wanted?.id
  useEffect(() => {
    if (!wanted) return
    let isLeft = false
    fetchPicture(wanted.id).then(() => drawable(wanted.id)!).then((image) => {
      if (!isLeft) setShown({ id: wanted.id, src: pictureUrl(wanted.id), alt: `Bilde fra fjøset, ${timeOf(wanted.receivedAt)}`, copy: softCopy(image), ratio: image.naturalWidth / image.naturalHeight })
    }, () => { if (!isLeft) setShown({ id: wanted.id }) })
    return () => void (isLeft = true)
  }, [id])
  if (!wanted) return wanted
  return shown?.src ? shown : shown?.id === id ? null : undefined
}
