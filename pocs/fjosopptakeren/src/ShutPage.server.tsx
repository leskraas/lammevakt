import { renderToStaticMarkup } from 'react-dom/server'
import { head } from './head'

/** The invitation page. It leads to «Fjøset», and to the steps when a PC asked for them: «Bruk en PC» promises them once it is let in. Never to an address that was sent in. */
export const wayIn = (pathname: string) => (pathname === '/kamera/pc' ? '/inn?til=stegene' : '/inn')

/** What a stranger gets at any page's address: nothing but the way to the invitation page. */
export const onwardsPage = (pathname: string) => `<!doctype html><html lang="nb"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lammevakt</title>
<meta http-equiv="refresh" content="0;url=${wayIn(pathname)}"><style>html{background:#0b0e10}a{color:#f4f7f5}</style></head><body><a href="${wayIn(pathname)}">Lammevakt</a></body></html>`

/** When nobody can say who is in. As text: nothing of the app runs before the device is let in. */
export const noAnswerPage = () =>
  '<!doctype html>' +
  renderToStaticMarkup(
    <html lang="nb">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>Lammevakt</title>
        {head.links.map((link) => <link key={link.href} {...link} />)}
      </head>
      <body>
        <div className="lv-app">
          <div className="lv-page lv-middle">
            <header className="lv-head"><p className="lv-h1">Lammevakt</p></header>
            <main className="lv-main-part"><div className="lv-body"><h1 className="lv-say">Får ikke kontakt med Lammevakt.</h1></div></main>
            <div className="lv-foot"><a className="lv-btn lv-main" href="">Prøv igjen</a></div>
          </div>
        </div>
      </body>
    </html>,
  )
