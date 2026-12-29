import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { Frame } from '../Frame'
import { useMarkSlip } from '../MarkButtons'

export const Route = createFileRoute('/folk_/pc')({ ssr: false, component: () => <div className="lv-app"><OtherDevice /></div>, head: () => ({ meta: [{ title: 'PC eller ny telefon' }] }) })

/** How the farmer's own PC or new phone gets in, as the same person. */
function OtherDevice() {
  const [said, setSaid] = useState('')
  const copy = () => navigator.clipboard.writeText(location.origin).then(() => setSaid('Adressen er kopiert.'), () => setSaid(`Adressen er ${location.host}`))
  return (
    <Frame title="PC eller ny telefon" back={{ to: '/folk', label: 'Hvem er med' }} tab="/garden" foot={<>{useMarkSlip()}<button className="lv-btn lv-main" onClick={copy}>Kopier adressen</button></>}>
      <div className="lv-body">
        <h2 className="lv-say">PC eller ny telefon</h2>
        <p className="lv-muted">Slik kommer du inn der, som deg selv.</p>
        <ol className="lv-glass lv-rows ac-steps">
          <li className="lv-row"><span>Åpne Lammevakt der, på den samme adressen som her</span></li>
          <li className="lv-row"><span>Trykk <strong>Er du alt med?</strong> Da kommer det en kode</span></li>
          <li className="lv-row"><span>Pek på koden med kameraet på denne telefonen, og si ja</span></li>
        </ol>
        <p className="lv-below" role="status">{said}</p>
      </div>
    </Frame>
  )
}
