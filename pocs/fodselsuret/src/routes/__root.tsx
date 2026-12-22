import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import css from '../styles.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
      { name: 'theme-color', content: '#111412' },
      { title: 'Fødselsuret' },
    ],
    links: [{ rel: 'stylesheet', href: css }, { rel: 'icon', href: 'data:,' }],
  }),
  component: () => (
    <html lang="nb">
      <head><HeadContent /></head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  ),
})
