import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useEffect, useOptimistic, useRef, useState } from 'react'
import { inTime, list, open } from '../api'
import { clockTime } from '../clock'
import { Icon } from '../Icon'
import { Lambings } from '../Lambings'
import { NoContact } from '../NoContact'

export const Route = createFileRoute('/')({
  loader: async () => {
    const opened = await list(inTime())
    return opened && { ...opened, arrivedAt: import.meta.env.SSR ? undefined : Date.now() }
  },
  headers: () => ({ 'cache-control': 'no-store' }),
  component: () => {
    const opened = Route.useLoaderData()
    return opened ? <Lambings first={opened} /> : <Code />
  },
})

function Code() {
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [state, setState] = useState<'ready' | 'wrong' | 'no contact' | { until: number }>('ready')
  const [busy, setBusy] = useOptimistic(false) // shows at once and ends with the action, where a plain state would wait for it
  const field = useRef<HTMLInputElement>(null)
  const wrong = state === 'wrong' && !busy
  const refused = typeof state === 'object' && !busy && state

  // When the list takes this screen's place, its heading takes the focus.
  useEffect(() => () => document.querySelector('h1')?.focus(), [])

  // A form action, not onSubmit: React keeps a submit made before the page has woken up.
  async function submit(form: FormData) {
    if (busy) return
    const code = String(form.get('code'))
    setBusy(true)
    setTyped(code)
    try {
      const said = await open({ data: code, ...inTime() })
      if (said.state === 'in') return await router.invalidate()
      if (said.state === 'refused') return setState(said)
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
        <p id="hint" role="status" className={wrong ? 'said' : refused ? 'said lv-small' : 'lv-small lv-muted'}>
          {wrong ? <><Icon d="M12 7v6M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />Feil kode. Prøv igjen.</>
            // Up to a whole minute, so it is never too early.
            : refused ? <><Icon d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18" />For mange forsøk. Prøv igjen etter {clockTime(Math.ceil(refused.until / 60_000) * 60_000)}.</>
            : 'Du skriver den bare én gang på denne telefonen.'}
        </p>
        <button className="lv-btn lv-main" aria-disabled={busy} aria-busy={busy}>Åpne</button>
      </form>
    </main>
  )
}
