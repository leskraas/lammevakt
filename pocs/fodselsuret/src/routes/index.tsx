import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useOptimistic, useRef, useState } from 'react'
import { list, open } from '../api'
import { NoContact } from '../NoContact'

const inTime = () => ({ signal: AbortSignal.timeout(12_000) })

export const Route = createFileRoute('/')({
  loader: () => list(inTime()),
  headers: () => ({ 'cache-control': 'no-store' }),
  component: () => (Route.useLoaderData() ? <Lambings /> : <Code />),
})

const Lambings = () => <main><h1 className="lv-top">Ingen fødsler i gang</h1></main>

function Code() {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [state, setState] = useState<'ready' | 'wrong' | 'no contact'>('ready')
  const [busy, setBusy] = useOptimistic(false) // shows at once and ends with the action, where a plain state would wait for it
  const field = useRef<HTMLInputElement>(null)
  const wrong = state === 'wrong' && !busy

  // A form action, not onSubmit: React keeps a submit made before the page has woken up.
  async function submit(form: FormData) {
    if (busy) return
    const code = String(form.get('code'))
    setBusy(true)
    setTyped(code)
    try {
      if (await open({ data: code, ...inTime() })) return await router.invalidate()
      setState('wrong')
      field.current?.focus()
    } catch {
      setState('no contact')
    }
  }

  if (state === 'no contact') return <NoContact onRetry={() => setState('ready')} />
  return (
    <main className="code">
      <h1>Fødselsuret</h1>
      <form action={submit}>
        <label htmlFor="code">Gårdskode</label>
        <input
          ref={field} id="code" name="code" className="lv-field" defaultValue={typed} required autoFocus readOnly={busy} maxLength={200}
          autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} aria-invalid={wrong} aria-describedby="hint"
        />
        <p id="hint" role="status" className={wrong ? 'wrong' : 'lv-small lv-muted'}>
          {wrong ? <><Alert />Feil kode. Prøv igjen.</> : 'Du skriver den bare én gang på denne telefonen.'}
        </p>
        <button className="lv-btn lv-main" aria-disabled={busy}>Åpne</button>
      </form>
    </main>
  )
}

const Alert = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 7v6M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />
  </svg>
)
