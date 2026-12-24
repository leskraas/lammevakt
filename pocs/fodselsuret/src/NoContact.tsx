import { useRouter, useRouterState } from '@tanstack/react-router'

/** Asks the server again without leaving the page, unless the caller has a better way on. */
export function NoContact({ onRetry }: { onRetry?: () => void }) {
  const router = useRouter()
  const busy = useRouterState({ select: (state) => state.isLoading })
  return (
    <main className="code">
      <p role="alert">Ingen kontakt.</p>
      <button className="lv-btn lv-main" aria-disabled={busy} aria-busy={busy} onClick={() => busy || (onRetry ?? router.invalidate)()}>Prøv igjen</button>
    </main>
  )
}
