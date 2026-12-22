/** Loads the page again, unless the page it stands on can go on by itself. */
export function NoContact({ onRetry = () => location.reload() }: { onRetry?: () => void }) {
  return (
    <main className="code">
      <p role="alert">Ingen kontakt.</p>
      <button className="lv-btn lv-main" onClick={onRetry}>Prøv igjen</button>
    </main>
  )
}
