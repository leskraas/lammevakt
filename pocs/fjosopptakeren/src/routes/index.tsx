import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { newest, pictureUrl, type Picture } from '../api'
import { clockTime, clockTimeWithSeconds } from '../times'

export const Route = createFileRoute('/')({ component: Barn })

function Barn() {
  const [picture, setPicture] = useState<Picture | null>() // undefined until there is an answer to show
  useEffect(() => {
    newest().then(drawable).then(setPicture, () => {}) // no answer: the page goes on saying that it is fetching
  }, [])

  return (
    <main>
      <header className="lv-top">
        <h1 className="lv-h1">Fjøset</h1>
      </header>
      <div className="lv-shot">
        {picture ? (
          <img className="lv-img" src={pictureUrl(picture.id)} alt={`Siste bilde fra fjøset, ${clockTime(picture.receivedAt)}`} />
        ) : (
          <div className="no-picture">{barnIcon}</div>
        )}
      </div>
      <div className="say">
        <div className="number-row">
          {!picture && <h2 className="lv-h2">{picture === null ? 'Venter på det første bildet' : 'Henter siste bilde'}</h2>}
        </div>
        <p className="lv-facts">
          {picture ? `Kom ${clockTimeWithSeconds(picture.receivedAt)}` : picture === null && 'Kameraet har ikke sendt noe ennå.'}
        </p>
      </div>
    </main>
  )
}

/** The picture once it can be drawn, so its time never stands under an empty box or a broken picture. */
async function drawable(picture: Picture | null) {
  if (picture) await Object.assign(new Image(), { src: pictureUrl(picture.id) }).decode()
  return picture
}

const barnIcon = (
  <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 20V9.5L12 4l9 5.5V20" /><path d="M8 20v-7h8v7" /><path d="M8 13l8 7M16 13l-8 7" />
  </svg>
)
