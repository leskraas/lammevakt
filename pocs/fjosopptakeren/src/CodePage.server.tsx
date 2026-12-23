import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import script from './code-page.js?raw'
import { head } from './head'
import { dashedRing, icon } from './icon'
import { MINUTE, timeOf } from './times'

export type Says = { state: 'new' | 'changed' | 'wrong' | 'silent' } | { state: 'refused'; until: number }

const exclamation = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.3v.2" /></>)
const clock = icon(20, 2, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>)

function message(says: Says): ReactNode {
  switch (says.state) {
    case 'new': return <span className="lv-muted">Du skriver den bare én gang her.</span>
    case 'changed': return <span>Koden er byttet. Skriv den nye.</span>
    case 'wrong': return <>{exclamation}<span>Feil kode. Prøv igjen.</span></>
    // Up to a whole minute, so it is never too early.
    case 'refused': return <>{clock}<span>For mange forsøk. Prøv igjen etter {timeOf(Math.ceil(says.until / MINUTE) * MINUTE)}.</span></>
    case 'silent': return <>{dashedRing}<span>Får ikke kontakt. Prøv igjen.</span></>
  }
}

/**
 * The whole page as text, with its own small script: nothing of the app runs before the phone is let in.
 * `opened` is what it says when it is opened, and while a try is checked.
 */
export const codePage = (says: Says, opened: Says) =>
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
          <h1 tabIndex={-1} data-focus={says.state === 'changed' || undefined}>Fjøset</h1>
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
        <template id="opened">{message(opened)}</template>
        <template id="silent">{message({ state: 'silent' })}</template>
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </body>
    </html>,
  )
