import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import '../help.css'
import { Frame } from '../Frame'
import { canShow, isPlace, placeOf, sentenceFor, type PlaceId } from '../help'
import { askScreen } from '../helpApi'
import { backToCamera } from '../otherTab'
import { smaller } from '../smaller'
import { helped, useHelp } from '../useHelp'
import { toTitle } from '../usePassOn'

/** «Vis meg skjermen»: one photo of the screen the farmer is stuck on, and what to press. The step is after the `#`. */
export const Route = createFileRoute('/skjermen')({
  ssr: false, // the step is in the browser alone
  head: () => ({ meta: [{ title: 'Vis meg skjermen, Lammevakt' }] }),
  component: Page,
})

/** `bad`: the phone can't open the photo. */
type Said = 'bad' | 'chosen' | 'looking' | 'unsure' | 'silent' | 'full' | 'off' | { press: string }

const CARE = 'Pass på at ingen passord vises. Bildet sendes til Claude og lagres ikke hos oss.'

function Page() {
  const router = useRouter()
  const isOn = useHelp()
  const [place] = useState<PlaceId>(() => { const name = location.hash.slice(1); return isPlace(name) && canShow(name) ? name : 'pc-1' })
  const { of, says } = placeOf(place).screen!
  const [photo, setPhoto] = useState<{ blob: Blob; src: string }>()
  const [said, setSaid] = useState<Said>()
  const question = useRef(0) // a late answer about a photo that is gone says nothing

  useEffect(() => () => { question.current = -1 }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.src) }, [photo]) // the phone lets go of it
  useEffect(() => { if (said) toTitle() }, [said]) // the button that had the focus is gone

  async function choose({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0]
    target.value = '' // the same photo again is a new choice
    if (!file) return
    const mine = ++question.current
    const blob = await smaller(file).catch(() => null)
    if (mine !== question.current) return
    setPhoto(blob ? { blob, src: URL.createObjectURL(blob) } : undefined)
    setSaid(blob ? 'chosen' : 'bad')
  }

  async function send() {
    if (!photo) return
    const mine = ++question.current
    setSaid('looking')
    const form = new FormData()
    form.set('place', place)
    form.set('photo', photo.blob)
    const answer = await helped((options) => askScreen({ data: form, ...options }))
    if (mine !== question.current) return
    setSaid(answer.state !== 'answered' ? answer.state : answer.answer === 'unsure' ? 'unsure' : { press: sentenceFor(answer.answer) })
  }

  function goBack() {
    if (router.history.canGoBack()) return router.history.back()
    const step = /^pc-(\d)$/.exec(place)
    const go = () => router.navigate(step ? { to: '/kamera/pc', search: { steg: Number(step[1]) }, replace: true } : { to: '/spor', hash: place, replace: true })
    if (window.opener || !step) backToCamera(undefined, go)
    else go()
  }

  const take = (words: string, look: string) => (
    <div>
      <input className="he-file" id="he-file" type="file" accept="image/*" capture="environment" onChange={choose} />
      <label className={`lv-btn ${look}`} htmlFor="he-file">{words}</label>
    </div>
  )
  const bare = <button className="lv-btn lv-bare" type="button" onClick={goBack}>Tilbake</button>
  const main = (words: string, onClick: () => void) => <button className="lv-btn lv-main" type="button" onClick={onClick}>{words}</button>

  let words: string, more: ReactNode, foot: ReactNode
  if (!said || said === 'bad') {
    words = said ? 'Får ikke åpnet bildet. Ta et nytt.' : `Ta bilde av ${of}`
    more = CARE
    foot = isOn === false ? null : take('Ta bilde', 'lv-main')
    if (isOn === false) [words, more] = ['Ingen å vise det til nå.', says]
  } else if (said === 'chosen') {
    words = 'Vises det et passord?'
    more = 'Da tar du et nytt bilde. Bildet sendes til Claude og lagres ikke hos oss.'
    foot = <>{main('Send', send)}{take('Nytt bilde', '')}</>
  } else if (said === 'looking') words = 'Ser på bildet'
  else if (typeof said === 'object') {
    words = said.press
    foot = <>{take('Nytt bilde', 'lv-main')}{bare}</>
  } else {
    more = says
    words = said === 'unsure' ? 'Jeg kjenner ikke igjen skjermen' : said === 'silent' ? 'Får ikke svar. Prøv igjen.' : 'Ikke flere bilder i dag'
    foot = said === 'silent' ? <>{main('Prøv igjen', send)}{take('Nytt bilde', '')}</> : said === 'unsure' ? <>{take('Nytt bilde', 'lv-main')}{bare}</> : main('Tilbake', goBack)
  }

  return (
    <Frame className="he-page" back={{ to: '/kamera', label: 'Steget', onGo: (event) => { event.preventDefault(); goBack() } }} foot={foot}>
      <div className="lv-body">
        {photo && <img className="he-photo" src={photo.src} alt="Bildet du tok" />}
        {photo
          ? <div className="he-answer" role="status"><h1 tabIndex={-1}>{words}</h1>{more && <p className="lv-muted">{more}</p>}</div>
          : <><h1 className="lv-say" tabIndex={-1}>{words}</h1><p className="lv-muted">{more}</p></>}
      </div>
    </Frame>
  )
}
