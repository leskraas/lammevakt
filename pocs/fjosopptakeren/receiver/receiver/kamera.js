// The page at /kamera (ADR 0007). A page can't read what a camera answers, only whether something does, and whether a picture loads.
{
  const NETWORKS = ['192.168.1', '192.168.0', '192.168.8', '192.168.10', '192.168.100', '192.168.2', '10.0.0'] // home and 4G routers, the most common first
  const HOSTS = 254 // in one network
  const AT_ONCE = 96
  const PATIENCE = 2_000 // for an address nobody has
  const LIMIT = 60_000
  const PICTURE_PATIENCE = 15_000

  const $ = (id) => document.getElementById(id)
  const form = (step) => $(step).querySelector('form')
  let camera // address and port, the one the farmer sees

  function show(step) {
    for (const section of document.querySelectorAll('section')) section.hidden = section.id !== step
    $(step).querySelector('h1').focus()
  }

  const network = (start) => Array.from({ length: HOSTS }, (_, i) => `${start}.${i + 1}:88`)
  const answers = (address) =>
    fetch(`http://${address}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(PATIENCE) }).then(() => true, () => false)

  async function search(addresses) {
    show('searching')
    const from = performance.now()
    const found = []
    let next = 0
    let end = addresses.length
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < end && performance.now() - from < LIMIT - PATIENCE) {
        const at = next++
        if (!(await answers(addresses[at]))) continue
        found.push(at)
        end = Math.min(end, Math.ceil((at + 1) / HOSTS) * HOSTS) // the rest of its network, since more may answer
      }
    }))
    const took = `${Math.max(1, Math.round((performance.now() - from) / 1000))} sek`
    if (!found.length) return askAddress('Fant ikke noe kamera')
    const those = found.sort((a, b) => a - b).map((at) => addresses[at])
    const one = those.length === 1
    if (one) camera = those[0]
    $('found').querySelector('h1').textContent = one ? 'Fant kameraet' : 'Flere svarte'
    $('found').querySelector('p').textContent = `${one ? camera : 'Velg kameraet ditt'}. Letingen tok ${took}.`
    $('found').querySelector('svg').toggleAttribute('hidden', !one)
    $('go-on').hidden = !one
    $('several').replaceChildren(...(one ? [] : those).map((address) => {
      const button = Object.assign(document.createElement('button'), { className: 'lv-btn', textContent: address })
      button.addEventListener('click', () => askPassword(address))
      return button
    }))
    show('found')
  }

  function askAddress(title) {
    $('address').querySelector('h1').textContent = title
    show('address')
  }

  /** The addresses to try for what was typed: all when nothing was, one with a port, and its whole network without. */
  function toTry(typed) {
    if (!typed) return NETWORKS.flatMap(network)
    const [, start, host, port] = /^(?:http:\/\/)?(\d+\.\d+\.\d+)\.(\d+)(?::(\d+))?\/?$/.exec(typed) ?? []
    if (!start || `${start}.${host}`.split('.').some((part) => part > 255) || port > 65_535) return null
    return port ? [`${start}.${host}:${port}`] : network(start)
  }

  function askPassword(address) {
    camera = address
    form('password').reset()
    $('none').hidden = true
    for (const at of document.querySelectorAll('.at')) at.textContent = ` på ${camera}`
    show('password')
  }

  let asking = false
  async function askPicture(button) {
    if (asking) return
    if (!$('pwd').value) return $('pwd').focus()
    asking = true
    const words = button.textContent
    button.textContent = 'Henter'
    button.setAttribute('aria-disabled', true)
    $('none').hidden = true
    const user = $('usr').closest('details').open ? $('usr').value.trim() : 'admin'
    const img = Object.assign(new Image(), { alt: 'Bilde fra kameraet' })
    const came = await new Promise((done) => {
      img.onload = () => done(true)
      img.onerror = () => done(false)
      setTimeout(done, PICTURE_PATIENCE, false)
      // `t` makes each tap a new question: the browser would show the same address again without asking.
      img.src = `http://${camera}/cgi-bin/CGIProxy.fcgi?cmd=snapPicture2&usr=${encodeURIComponent(user)}&pwd=${encodeURIComponent($('pwd').value)}&t=${Date.now()}`
    })
    if (!came) img.removeAttribute('src') // stops one that is still on its way
    asking = false
    button.textContent = words
    button.removeAttribute('aria-disabled')
    $('picture').querySelector('.lv-shot').replaceChildren(...(came ? [img] : []))
    show(came ? 'picture' : 'password')
    $('none').hidden = came
  }

  const onSubmit = (step, act) => form(step).addEventListener('submit', (event) => {
    event.preventDefault()
    act()
  })
  $('search').addEventListener('click', () => search(toTry('')))
  $('go-on').addEventListener('click', () => askPassword(camera))
  $('write').addEventListener('click', () => askAddress('Skriv adressen'))
  onSubmit('address', () => {
    const addresses = toTry($('typed').value.trim().replaceAll(',', '.')) // the comma is where the full stop is on a Norwegian number pad
    $('example').textContent = addresses ? 'For eksempel 192.168.50.1 eller 192.168.50.20:88' : 'Skriv fire tall med punktum mellom, som 192.168.50.1'
    if (addresses) search(addresses)
    else $('typed').focus()
  })
  onSubmit('password', () => askPicture(form('password').querySelector('button')))
  $('again').addEventListener('click', () => askPicture($('again')))
}
