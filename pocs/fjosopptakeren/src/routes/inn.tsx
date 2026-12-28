import { createFileRoute } from '@tanstack/react-router'
import { Example } from '../example/Example'

/** The way in. Until access is built it is the first version, on drawn pictures: it asks the server for nothing, and is open to anybody. */
export const Route = createFileRoute('/inn')({
  ssr: false, // the pictures are drawn in the browser
  head: () => ({ meta: [{ title: 'Lammevakt' }] }),
  component: Example,
})
