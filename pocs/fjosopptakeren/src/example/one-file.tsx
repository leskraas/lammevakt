import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Frame } from '../Frame'
import '../styles.css'
import { Example } from './Example'
import { Journey } from './Journey'

/** The journey with a lamb and the example night, with a page to begin at and come back to. */
function OneFile() {
  const [open, setOpen] = useState<'journey' | 'night'>()
  const leave = () => setOpen(undefined)
  if (open === 'journey') return <Journey onLeave={leave} />
  if (open === 'night') return <Example done="Ferdig" onLeave={leave} />
  return (
    <Frame title="Lammevakt" className="lv-middle" foot={<>
      <button className="lv-btn lv-main" onClick={() => setOpen('journey')}>Prøv med et lam</button>
      <button className="lv-btn lv-bare" onClick={() => setOpen('night')}>Se en natt</button>
    </>}>
      <div className="lv-body"><h2 className="lv-say">Et lam kommer, og telefonen sier fra.</h2><p className="lv-muted">Tegnede bilder. Lammet spilles av, og ingen får varsel.</p></div>
    </Frame>
  )
}

createRoot(document.getElementById('app')!).render(<div className="lv-app"><OneFile /></div>)
