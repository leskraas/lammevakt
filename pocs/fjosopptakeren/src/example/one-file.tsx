import { createRoot } from 'react-dom/client'
import '../styles.css'
import { Example } from './Example'

createRoot(document.getElementById('app')!).render(<Example />)
