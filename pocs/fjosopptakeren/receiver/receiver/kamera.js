// The page at /kamera (ADR 0007). A page can't read what a camera answers, only whether something does, and whether a picture loads.
{
  const NETWORKS = ['192.168.1', '192.168.0', '192.168.8', '192.168.10', '192.168.100', '192.168.2', '10.0.0'] // home and 4G routers, the most common first
  const HOSTS = 254 // in one network
  const AT_ONCE = 96
  const PATIENCE = 2_000 // for an address nobody has
  const LIMIT = 60_000
  const PICTURE_PATIENCE = 15_000
  const COMMAND_PATIENCE = 20_000 // the camera may try our server before it answers
  const LOGIN_PATIENCE = 60_000
  const ASK_EVERY = 3_000
  const PASS_LASTS = 15 * 60_000 // at the most: it was given before the page was opened

  const $ = (id) => document.getElementById(id)
  const form = (step) => $(step).querySelector('form')
  let camera // address and port, the one the farmer sees
  /** For «Kopier svaret». Never the password. */
  const known = { took: '', answered: [], picture: 'ikke prøvd', login: 'ikke prøvd' }

  // From the app, after the `#`, which no server is sent. Out of the address before anyone sees it.
  let pass = location.hash.slice(1)
  if (pass) history.replaceState(null, '', location.pathname)
  try { // in this tab only: a phone drops a page it is away from, and the way back from «Bruk en PC» loads it again
    if (pass) sessionStorage.setItem('pass', pass)
    else pass = sessionStorage.getItem('pass')
  } catch {} // the farmer has turned it off

  function show(step) {
    for (const section of document.querySelectorAll('section')) section.hidden = section.id !== step
    $('answer').hidden = step === 'start' || step === 'searching'
    $('text').hidden = $('no-copy').hidden = true
    $('copy').textContent = 'Kopier svaret'
    $(step).querySelector('h1').focus({ preventScroll: true })
    scrollTo(0, 0) // else a phone on its side starts at the heading, past the top of the picture
  }

  const network = (start) => Array.from({ length: HOSTS }, (_, i) => `${start}.${i + 1}:88`)
  function ask(url, patience, options) {
    const stop = new AbortController() // AbortSignal.timeout is not on an iPhone that stops at iOS 15
    const timer = setTimeout(() => stop.abort(), patience)
    return fetch(url, { cache: 'no-store', credentials: 'omit', signal: stop.signal, ...options }).finally(() => clearTimeout(timer))
  }
  /** Whether something answers. What it says can't be read. */
  const answers = (url, patience) => ask(url, patience, { mode: 'no-cors' }).then(() => true, () => false)

  async function search(addresses) {
    show('searching')
    const from = performance.now()
    const found = []
    let next = 0
    let end = addresses.length
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < end && performance.now() - from < LIMIT - PATIENCE) {
        const at = next++
        if (!(await answers(`http://${addresses[at]}/`, PATIENCE))) continue
        found.push(at)
        end = Math.min(end, Math.ceil((at + 1) / HOSTS) * HOSTS) // the rest of its network, since more may answer
      }
    }))
    const took = `${Math.max(1, Math.round((performance.now() - from) / 1000))} sek`
    known.took = took
    known.answered = found.map((at) => addresses[at])
    camera = undefined
    if (!found.length) return askAddress('Fant ikke noe kamera', true)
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

  function askAddress(title, stopped) {
    $('address').querySelector('h1').textContent = title
    $('hint').classList.toggle('lv-unsaved', stopped) // the dashed frame is only for a stop
    show('address')
  }

  /**
   * The addresses to try for what was typed: all when nothing was, one with a port, and its whole network without. None but a
   * barn's own networks, or a slip would send the password to a stranger.
   */
  function toTry(typed) {
    if (!typed) return NETWORKS.flatMap(network)
    const match = /^(?:https?:\/\/)?(\d+)\.(\d+)\.(\d+)\.(\d+)(?::(\d+))?\/?$/.exec(typed)
    if (!match) return null
    const [a, b, c, d, port] = match.slice(1).map((part) => part && Number(part)) // a browser reads 020 as 16, and would ask another than the farmer sees
    if (!(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) return null
    if ([b, c, d].some((part) => part > 255) || port === 0 || port > 65_535) return null
    return port ? [`${a}.${b}.${c}.${d}:${port}`] : network(`${a}.${b}.${c}`)
  }

  function askPassword(address) {
    camera = address
    known.picture = 'ikke prøvd'
    form('password').reset()
    $('none').hidden = true
    for (const at of document.querySelectorAll('.at')) at.textContent = ` på ${camera}`
    show('password')
    setupAsked = askSetup() // now, so that the picture need not wait for it
  }

  const command = (cmd, values = {}) => `http://${camera}/cgi-bin/CGIProxy.fcgi?${Object.entries({ cmd, usr: $('usr').value.trim() || 'admin', pwd: $('pwd').value, ...values })
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&')}`

  let asking = false
  let setupAsked // the answer that comes with the picture
  let giveUp = () => {} // the picture that is asked for
  async function askPicture(button) {
    if (asking) return
    asking = true
    const words = button.textContent
    button.textContent = 'Henter'
    button.setAttribute('aria-disabled', true)
    $('none').hidden = $('no-new').hidden = true
    const img = Object.assign(new Image(), { alt: 'Bilde fra kameraet' })
    // Going back ends all of it, our server's answer too, or this picture would come under the next camera's address.
    let setup
    const came = await new Promise((done) => {
      giveUp = done
      img.onload = async () => {
        setup = button === $('again') ? null : await setupAsked
        done(true)
      }
      img.onerror = () => done(false)
      setTimeout(done, PICTURE_PATIENCE, false)
      // `t` makes each tap a new question: the browser would show the same address again without asking.
      img.src = command('snapPicture2', { t: Date.now() })
    })
    if (!came) img.removeAttribute('src') // stops one that is still on its way
    asking = false
    button.textContent = words
    button.removeAttribute('aria-disabled')
    if (came === undefined) return // he went back
    if (known.picture !== 'ja') known.picture = came ? 'ja' : 'nei'
    if (came) {
      $('picture').querySelector('.lv-shot').replaceChildren(img)
      $('when').textContent = new Date().toLocaleTimeString('nb', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      if (setup !== null) offer(setup)
      show('picture')
    } else if (button === $('again')) $('no-new').hidden = false // the last picture stays
    else {
      show('password') // takes the keyboard away from the words
      $('none').hidden = false
    }
  }

  /** What the pass opens: our account, and when the camera last logged in. Null when the pass is missing or out of time, undefined without an answer. */
  async function askSetup() {
    if (!pass || performance.now() > PASS_LASTS) return null
    try {
      const answer = await ask('/kamera/pass', 5_000, { headers: { Authorization: `Bearer ${pass}` } })
      if (answer.ok) return await answer.json()
      if (answer.status === 401) return null
    } catch {} // no answer
  }

  function offer(setup) {
    $('again').hidden = true // one light button
    $('offer').hidden = $('reached').hidden = false
    $('pc').classList.toggle('gone', !setup) // it keeps its room, so the button above stands still when an answer comes
    if (setup) $('pc').href = `${setup.app}/kamera/pc`
  }

  function say(words, stopped) {
    if ($('says').textContent !== words) $('says').textContent = words // a screen reader says it once
    $('says').classList.toggle('lv-unsaved', stopped)
  }
  const OUT_OF_TIME = 'Tiden er ute. Åpne siden på nytt fra «Koble til kamera» i appen.'

  /** Before the button goes away, or the focus would be nowhere. */
  function moveFocus() {
    if (document.activeElement === $('send')) $('picture').querySelector('h1').focus({ preventScroll: true })
  }
  function sendButton(words, busy) {
    $('send').textContent = words
    if (busy) $('send').setAttribute('aria-disabled', true)
    else $('send').removeAttribute('aria-disabled')
  }

  let round = 0
  let over = false // it has logged in, or the pass is out of time
  /** Then the page is as without a pass. */
  function outOfTime() {
    over = true
    say(OUT_OF_TIME, true)
    moveFocus()
    $('again').hidden = false
    $('send').replaceWith($('again')) // in its room, so nothing moves
  }

  /** Sends the camera our account. Only the receiver can tell whether it took it, by seeing it log in. */
  async function sendHere() {
    if ($('send').getAttribute('aria-disabled')) return
    sendButton('Sender', true)
    const before = await askSetup()
    if (over) return
    if (before === null) return outOfTime()
    if (!before) { // the last tap goes on listening for its login
      say(`Får ikke kontakt med Lammevakt. Ingenting ${round ? 'nytt ' : ''}er sendt til kameraet.`, true)
      return sendButton('Send bilder hit', false)
    }
    const mine = ++round
    offer(before)
    say('Venter på at kameraet logger inn.', false)
    sendButton('Venter', true)
    learnLogin('ikke ennå')
    const from = performance.now()
    const sent = [] // each command, and how long after the tap
    sendCommands(before.ftp, (cmd) => sent.push([cmd, performance.now() - from]))

    let said
    while (true) {
      const left = from + LOGIN_PATIENCE - performance.now()
      await new Promise((done) => setTimeout(done, left > 0 ? Math.min(ASK_EVERY, left) : ASK_EVERY))
      const now = await askSetup()
      if (over || mine !== round) return
      if (now && now.loggedInAt !== before.loggedInAt) {
        const after = Date.parse(now.loggedInAt) - Date.parse(before.now)
        const [cmd] = sent.filter(([, at]) => at <= after).pop() ?? sent[0]
        learnLogin(`ja, ${Math.round(after / 1000)} sek etter trykket, etter ${cmd}`)
        $('logged-in').classList.add('done')
        $('logged-in').querySelector('.ring').setAttribute('aria-label', 'Ferdig')
        $('logged-in').querySelector('.row-time').textContent = new Date(now.loggedInAt).toLocaleTimeString('nb', { hour: '2-digit', minute: '2-digit' })
        over = true
        moveFocus()
        $('send').classList.add('gone')
        return say('Kameraet har logget inn', false)
      }
      if (now !== null && performance.now() - from < LOGIN_PATIENCE) continue
      const refused = now && now.wrongPasswordAt !== before.wrongPasswordAt
      learnLogin(!now ? 'vet ikke' : refused ? 'nei, feil passord' : 'nei')
      if (now === null) return outOfTime()
      const words = !now ? 'Får ikke kontakt med Lammevakt, så vi vet ikke om kameraet har logget inn.'
        : refused ? 'Kameraet har ikke logget inn. Feil passord: Lammevakt godtok ikke det kameraet brukte.'
        : 'Kameraet har ikke logget inn.'
      if (words !== said) say(words, true) // else what a new tap has said stays
      said = words
      if ($('send').textContent === 'Venter') sendButton('Send bilder hit', false) // not while a new tap is on its way
    }
  }

  /** From Foscam's guide of 2013, one at a time. «Sendt» says that one has gone out, not that the camera took it. */
  async function sendCommands({ host, port, user, password }, note) {
    const to = { ftpAddr: `ftp://${host}/`, ftpPort: port, mode: 0 } // PASV
    const word = $('sent').querySelector('.row-time')
    word.textContent = ''
    let out = false
    for (const [cmd, account] of [
      ['setFtpConfig', { userName: user, password }],
      ['testFtpServer', { fptuserName: user, ftppassword: password }], // spelled so in one copy of the guide
    ]) {
      note(cmd)
      word.textContent = 'Sendt'
      const failed = await ask(command(cmd, { ...to, ...account }), COMMAND_PATIENCE, { mode: 'no-cors' }).then(() => false, ({ name }) => name !== 'AbortError')
      out ||= !failed // one the camera never answered went out too
      if (!out) word.textContent = ''
    }
  }

  const answerText = () => [
    'Koble til kamera',
    `Nettleser: ${navigator.userAgent}`,
    `Letingen tok: ${known.took}`,
    `Kamera: ${camera ?? (known.answered.join(', ') || 'ikke funnet')}`,
    `Bilde: ${known.picture}`,
    `Innlogging: ${known.login}`,
  ].join('\n')

  /** The answer copied before this is an old one, and must not look like the last. */
  function learnLogin(words) {
    if (known.login === words) return
    known.login = words
    $('copy').textContent = 'Kopier svaret'
    if (!$('text').hidden) $('text').value = answerText()
  }

  /** On plain HTTP there is no navigator.clipboard. */
  function copyAnswer() {
    const text = $('text')
    text.value = answerText()
    text.hidden = false // else it can't be selected
    text.style.height = `${text.scrollHeight + 2}px` // and its border: all of it shows
    text.focus()
    text.setSelectionRange(0, text.value.length)
    const copied = document.execCommand('copy')
    $('no-copy').hidden = copied
    if (!copied) return
    text.hidden = true
    $('copy').textContent = 'Kopiert'
    $('copy').focus()
  }

  const onSubmit = (step, act) => form(step).addEventListener('submit', (event) => {
    event.preventDefault()
    act()
  })
  $('search').addEventListener('click', () => search(toTry('')))
  $('go-on').addEventListener('click', () => askPassword(camera))
  $('write').addEventListener('click', () => askAddress('Skriv adressen', false))
  onSubmit('address', () => {
    const addresses = toTry($('typed').value.trim().replaceAll(',', '.')) // a comma is easily typed for a full stop
    $('typed').setAttribute('aria-invalid', !addresses)
    $('example').textContent = addresses ? 'For eksempel 192.168.50.1 eller 192.168.50.20:88' : 'Skriv fire tall med punktum mellom, som 192.168.50.1. På nettet i fjøset begynner de med 192.168, 172 eller 10.'
    if (addresses) search(addresses)
    else $('typed').focus()
  })
  onSubmit('password', () => askPicture(form('password').querySelector('button')))
  $('back').addEventListener('click', () => {
    giveUp()
    show('found')
  })
  $('again').addEventListener('click', () => askPicture($('again')))
  $('send').addEventListener('click', sendHere)
  $('copy').addEventListener('click', copyAnswer)
}
