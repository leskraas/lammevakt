import css from './styles.css?url'

/** The head of every page, the page a stranger gets too: whichever is added to the home screen gets the name and the icon. */
export const head = {
  meta: [
    { charSet: 'utf-8' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
    { name: 'theme-color', content: '#0b0e10' },
    { name: 'apple-mobile-web-app-title', content: 'Lammevakt' }, // else «Natta» would be added under its own title
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' }, // the page's own ground goes on behind the status bar
    { title: 'Lammevakt' },
  ],
  links: [
    { rel: 'stylesheet', href: css },
    { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
    { rel: 'apple-touch-icon', href: '/icon-180.png' },
    { rel: 'manifest', href: '/manifest.webmanifest' },
  ],
}
