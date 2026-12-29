import { createFileRoute, useRouter } from '@tanstack/react-router'
import { Example } from '../example/Example'

/** The example night for those who are in. A stranger sees the same one inside `/inn`. */
export const Route = createFileRoute('/se-en-natt')({
  ssr: false, // the pictures are drawn on the phone
  component: Page,
  head: () => ({ meta: [{ title: 'Se en natt, Lammevakt' }] }),
})

function Page() {
  const router = useRouter()
  const leave = () => (router.history.canGoBack() ? router.history.back() : void router.navigate({ to: '/garden', replace: true }))
  return <div className="lv-app"><Example done="Tilbake" onLeave={leave} /></div>
}
