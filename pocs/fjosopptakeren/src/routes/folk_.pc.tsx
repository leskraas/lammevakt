import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import css from '../access.css?url'
import { Frame } from '../Frame'
import { useCopy } from '../useCopy'

export const Route = createFileRoute('/folk_/pc')({
  head: () => ({ meta: [{ title: 'PC eller ny telefon, Lammevakt' }], links: [{ rel: 'stylesheet', href: css }] }),
  component: AnotherDevice,
})

/** How a person's own PC or new phone gets in. It is told where to go, and the rest happens there. */
function AnotherDevice() {
  const [address, setAddress] = useState<string>()
  useEffect(() => setAddress(location.origin), [])
  const { isCopied, copy, byHand } = useCopy(address)
  return (
    <div className="lv-app">
      <Frame title="PC eller ny telefon" back={{ to: '/folk', label: 'Hvem er med' }} tab="/garden" foot={<>{byHand}<button className="lv-btn lv-main" onClick={copy}>{isCopied ? 'Adressen er kopiert' : 'Kopier adressen'}</button></>}>
        <div className="lv-body" style={{ paddingTop: 4 }}>
          <p className="lv-say" aria-hidden="true">PC eller ny telefon</p>
          <p className="lv-muted">Slik kommer du inn der, som deg selv.</p>
          <ol className="lv-glass lv-numbered">
            <li><i aria-hidden="true">1</i><span>Åpne Lammevakt der, på den samme adressen som her</span></li>
            <li><i aria-hidden="true">2</i><span>Trykk <b>Er du alt med?</b> Da kommer det en kode</span></li>
            <li><i aria-hidden="true">3</i><span>Pek på koden med kameraet på denne telefonen, og si ja</span></li>
          </ol>
          <p className="heard" role="status">{isCopied && 'Adressen er kopiert'}</p>
        </div>
      </Frame>
    </div>
  )
}
