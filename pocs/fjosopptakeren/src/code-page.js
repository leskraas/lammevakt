// Stands at the end of the code page. Without it the form still works, but then what was typed is gone after a try.
{
  const form = document.querySelector('form')
  const field = form.querySelector('input')
  const message = form.querySelector('.message')
  const button = form.querySelector('button')
  let busy = false

  const show = (words, wrong) => {
    message.innerHTML = words
    field.setAttribute('aria-invalid', wrong)
  }
  const work = (on) => {
    busy = field.readOnly = on
    button.setAttribute('aria-disabled', on)
    button.textContent = on ? 'Prøver' : 'Åpne'
  }

  /** What the page that answers says, or null when it lets the phone in. The receiver has 5 seconds, and the page must say something within 7. */
  async function send(body) {
    const answer = await fetch(location.href, { method: 'POST', body, headers: { accept: 'text/html' }, redirect: 'manual', signal: AbortSignal.timeout(6_500) })
    if (answer.type === 'opaqueredirect') return null
    if (!answer.ok) throw new Error('No answer')
    const page = new DOMParser().parseFromString(await answer.text(), 'text/html')
    return { words: page.querySelector('.message').innerHTML, wrong: page.querySelector('input').getAttribute('aria-invalid') === 'true' }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (busy) return
    if (!field.value.trim()) return field.focus()
    const body = new URLSearchParams(new FormData(form))
    work(true)
    show(document.getElementById('opened').innerHTML, false)
    const silent = { words: document.getElementById('silent').innerHTML, wrong: false }
    // Long enough to be seen, also when the same answer comes again.
    const [said] = await Promise.all([send(body).catch(() => silent), new Promise((done) => setTimeout(done, 600))])
    if (!said) {
      try {
        sessionStorage.setItem('opened', 'yes') // for `__root.tsx`
      } catch {} // a browser that stores nothing gets in too, without the focus
      return location.replace(location.href.split('#')[0]) // with a # it would stay on this page
    }
    work(false)
    show(said.words, said.wrong)
    if (said.wrong) field.focus()
  })

  document.querySelector('[data-focus]')?.focus() // the page that stood here is gone, and what had the focus with it
}
