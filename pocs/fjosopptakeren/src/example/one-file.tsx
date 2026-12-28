import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Frame } from '../Frame'
import '../styles.css'
import { Example } from './Example'

/** The example night alone, with a page to begin at and come back to. */
function OneFile() {
  const [isOpen, setOpen] = useState(false)
  if (isOpen) return <Example done="Ferdig" onLeave={() => setOpen(false)} />
  return (
    <Frame title="Lammevakt" className="lv-middle" foot={<button className="lv-btn lv-main" onClick={() => setOpen(true)}>Se en natt</button>}>
      <div className="lv-body"><h2 className="lv-say">Slik kan ei natt bli.</h2><p className="lv-muted">Et tegnet eksempel</p></div>
    </Frame>
  )
}

createRoot(document.getElementById('app')!).render(<div className="lv-app"><OneFile /></div>)
