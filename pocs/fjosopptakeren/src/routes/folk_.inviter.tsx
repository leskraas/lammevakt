import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { invite } from '../access'
import css from '../access.css?url'
import { Code } from '../Code'
import { Frame } from '../Frame'
import { useCopy } from '../useCopy'
import { Heading, TryAgain } from '../WayIn'

export const Route = createFileRoute('/folk_/inviter')({
  head: () => ({ meta: [{ title: 'Inviter noen, Lammevakt' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: Invite,
})

const MESSAGE = 'Hei! Her er Lammevakt til fjøset ditt. Lenka er bare til deg.'

/** One new invitation each time the page is opened, the same in the code and in the link. */
function Invite() {
  const [link, setLink] = useState<string>()
  const [isSilent, setSilent] = useState(false)
  const { isCopied, copy, byHand } = useCopy(link)

  const make = () => invite({ signal: AbortSignal.timeout(10_000) }).then((made) => { setLink(made); setSilent(false) }, () => setSilent(true))
  useEffect(() => void make(), [])

  async function send() {
    if (!link) return
    if (!navigator.share) return copy()
    try {
      await navigator.share({ text: MESSAGE, url: link })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') copy() // the farmer changed their mind, or the phone won't
    }
  }

  const foot = isSilent ? <TryAgain ask={make} /> : <>{byHand}<button className="lv-btn lv-main" aria-disabled={!link} onClick={send}>{isCopied ? 'Lenka er kopiert' : 'Send lenke i stedet'}</button></>
  return (
    <div className="lv-app">
      <Frame title="Inviter noen" back={{ to: '/folk', label: 'Hvem er med' }} foot={foot}>
        <div className="lv-body lv-mid lv-close">
          {isSilent ? <Heading>Får ikke kontakt med Lammevakt.</Heading> : (
            <>
              <h2 className="lv-say">Ta med noen i fjøset</h2>
              <p className="lv-muted">Den andre peker telefonkameraet hit.</p>
              <Code carries={link} label="Kode med invitasjonen" />
              <p className="lv-muted lv-small">Virker én gang, i ett døgn.</p>
            </>
          )}
          <p className="heard" role="status">{isCopied && 'Lenka er kopiert'}</p>
        </div>
      </Frame>
    </div>
  )
}
