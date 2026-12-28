import { useRef, useState } from 'react'

/** Copies a text, and says so for a while. A browser that won't copy leaves the text on the page, to be marked by hand. */
export function useCopy(text: string | undefined) {
  const [state, setState] = useState<'copied' | 'refused'>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  async function copy() {
    if (!text) return
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
      timer.current = setTimeout(() => setState(undefined), 3_000)
    } catch {
      setState('refused')
    }
  }
  const byHand = state === 'refused' && <input className="lv-field lv-copy" readOnly value={text} aria-label="Merk og kopier" onFocus={(event) => event.target.select()} />
  return { isCopied: state === 'copied', copy, byHand }
}
