import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { head } from './head'
import { dashedRing, icon } from './icon'

export type Says = { state: 'new' | 'wrong' | 'silent' }

const exclamation = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.3v.2" /></>)

function message(says: Says): ReactNode {
  switch (says.state) {
    case 'new': return <span className="lv-muted">Du skriver den bare én gang her.</span>
    case 'wrong': return <>{exclamation}<span>Feil kode. Prøv igjen.</span></>
    case 'silent': return <>{dashedRing}<span>Får ikke kontakt. Prøv igjen.</span></>
  }
}

/**
 * The whole page as text with no script: nothing of the app runs before the phone is let in.
 */
export const codePage = (says: Says) =>
  '<!doctype html>' +
  renderToStaticMarkup(
    <html lang="nb">
      <head>
        {head.meta.map((tag, i) => ('title' in tag ? <title key={i}>{tag.title}</title> : <meta key={i} {...tag} />))}
        {head.links.map((link) => <link key={link.href} {...link} />)}
      </head>
      <body>
        <main className="code">
          <img src="/icon.svg" width="56" height="56" alt="" />
          <h1>Fjøset</h1>
          <form method="post" noValidate>
            <label htmlFor="code">Gårdskode</label>
            <input
              className="lv-field" id="code" name="code" type="text" required maxLength={200} autoCapitalize="none" autoCorrect="off" autoComplete="off"
              spellCheck={false} enterKeyHint="go" aria-invalid={says.state === 'wrong'} aria-describedby="message"
            />
            <p className="message" id="message" role="status">{message(says)}</p>
            <button className="lv-btn lv-main">Åpne</button>
          </form>
        </main>
      </body>
    </html>,
  )
