import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { newInvitation } from '../access'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'
import { Qr } from '../Qr'

export const Route = createFileRoute('/folk_/inviter')({ ssr: false, component: () => <div className="lv-app"><Invite /></div>, head: () => ({ meta: [{ title: 'Inviter noen' }] }) })

const WORDS = 'Hei! Her er Lammevakt til fjøset. Lenka er bare til deg.'

function Invite() {
  const slip = useMarkSlip()
  const [link, setLink] = useState<string>()
  const [state, setState] = useState<'idle' | 'copied' | 'silent' | 'not copied'>('idle')

  async function make() {
    setState('idle')
    try {
      setLink(await newInvitation({ signal: AbortSignal.timeout(12_000) }))
    } catch {
      setState('silent')
    }
  }
  useEffect(() => void make(), [])

  async function send() {
    const message = { text: WORDS, url: link }
    try {
      if (navigator.canShare?.(message)) return await navigator.share(message)
      await navigator.clipboard.writeText(`${WORDS} ${link}`)
      setState('copied')
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setState('not copied') // else the farmer closed the phone's own sheet
    }
  }

  return (
    <Frame title="Inviter noen" className="lv-middle" back={{ to: '/folk', label: 'Hvem er med' }} foot={<>{slip}{state === 'silent'
      ? <button className="lv-btn lv-main" onClick={make}>Prøv igjen</button>
      : <button className="lv-btn lv-main" aria-disabled={!link} onClick={link ? send : undefined}>Send lenke i stedet</button>}</>}>
      <div className="lv-body">
        <h2 className="lv-say">Ta med noen i fjøset</h2>
        <p className="lv-muted">Den andre peker telefonkameraet hit.</p>
        {link ? <Qr text={link} label="QR-kode med invitasjonen" /> : <div className="ac-qr ac-empty" aria-hidden="true" />}
        <p className="lv-small lv-muted" role="status">{{ idle: 'Virker én gang, i ett døgn.', copied: 'Lenka er kopiert. Lim den inn i en melding.', silent: 'Får ikke kontakt med Lammevakt.', 'not copied': 'Lenka ble ikke kopiert.' }[state]}</p>
      </div>
    </Frame>
  )
}
