import css from './styles.css?url'

/** The head of every page, the code page too. */
export const head = {
  meta: [
    { charSet: 'utf-8' },
    { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
    { name: 'theme-color', content: '#111412' },
    { title: 'Fjøset' },
  ],
  links: [
    { rel: 'stylesheet', href: css },
    { rel: 'icon', href: '/icon.svg', type: 'image/svg+xml' },
  ],
}
