// The page at /kamera (ADR 0007). A page can't read what a camera answers, only whether something does, and whether a picture loads.
{
  const NETWORKS = ['192.168.1', '192.168.0', '192.168.8', '192.168.10', '192.168.100', '192.168.2', '10.0.0'] // home and 4G routers, the most common first
  const HOSTS = 254 // in one network
  const AT_ONCE = 96
  const PATIENCE = 2_000 // for an address nobody has
  const LIMIT = 60_000
  const LIGHT_AFTER = 1_000 // the light stays on this long after the camera is found
  const PICTURE_PATIENCE = 15_000
  const COMMAND_PATIENCE = 20_000 // the camera may try our server before it answers
  const LOGIN_PATIENCE = 60_000
  const NEWER_AFTER = 20_000 // without a login, the commands of a newer guide
  const PICTURES_PATIENCE = 120_000 // from its login
  const MOVE_PATIENCE = 5_000
  const LONGEST_MOVE = 2_000
  const SHORT_MOVE = 400 // for a tap with a keyboard or a screen reader
  const SETTLES = 500 // after a stop, before a new picture
  const TURNS_BACK = 3_000 // our guess: nobody knows how long the camera takes
  const ASK_EVERY = 3_000
  const PASS_LASTS = 15 * 60_000 // at the most: it was given before the page was opened

  const ALWAYS = '281474976710655' // one bit for each half hour of the day
  const EVERY_DAY = Object.fromEntries(Array.from({ length: 7 }, (_, day) => [`schedule${day}`, ALWAYS]))
  const WHOLE_PICTURE = Object.fromEntries(Array.from({ length: 10 }, (_, row) => [`area${row}`, 1023]))

  const $ = (id) => document.getElementById(id)
  const form = (step) => $(step).querySelector('form')
  const wait = (ms) => new Promise((done) => setTimeout(done, ms))
  let camera // address and port, the one the farmer sees
  let several = [] // what answered, when it was more than one
  /** For «Kopier svaret». Never the password. */
  const known = { took: '', answered: [], picture: 'ikke prøvd', login: 'ikke prøvd', pictures: 'nei', every: 'nei', motion: 'ikke sendt' }

  // From the app, after the `#`, which no server is sent. Out of the address before anyone sees it.
  let pass = location.hash.slice(1)
  if (pass) history.replaceState(null, '', location.pathname)
  try { // in this tab only: a phone drops a page it is away from, and the way back from «Gjør det på en PC» loads it again
    if (pass) sessionStorage.setItem('pass', pass)
    else pass = sessionStorage.getItem('pass')
  } catch {} // the farmer has turned it off
  let hasHelp // the app has somebody to ask, and has said so after the pass
  ;[pass, hasHelp] = (pass ?? '').split('.')
  let app // the app's address, once our server has said it

  function show(step) {
    for (const section of document.querySelectorAll('section')) section.hidden = section.id !== step
    $('up').hidden = step === 'fixed'
    $('to-framing').hidden = step !== 'fixed'
    leadToHelp()
    offerAnswer(step, ['not-found', 'sending', 'fixed'].includes(step))
    $(step).querySelector('h1').focus({ preventScroll: true })
    scrollTo(0, 0) // else a phone on its side starts at the heading, past the top of the picture
  }

  /**
   * «Spør» and «Vis meg skjermen» are the app's own pages, each in a tab of its own, so this page is as it was when the farmer is back. This page is open
   * to anybody and without encryption: nothing he asks is written here, and only the name of the step goes along, after the `#`.
   */
  function leadToHelp() {
    const isOffered = !!(hasHelp && app)
    $('ask').hidden = !isOffered
    for (const link of document.querySelectorAll('.screen')) link.hidden = !isOffered
    $('fixed-pc').classList.toggle('lv-bare', isOffered)
    if (!isOffered) return
    const step = [...document.querySelectorAll('section')].find(({ hidden }) => !hidden).id
    $('ask').href = `${app}/spor#${step}`
    for (const name of ['address', 'fixed']) $(`${name}-screen`).href = `${app}/skjermen#${name}`
  }
  /** What a button under an answer in «Spør» does here. Only the app may ask, and only for these, none of which sends the camera anything. */
  const ERRANDS = new Map([['search', () => search(toTry(''))], ['address', askAddress], ['fixed', () => show('fixed')]])
  addEventListener('message', ({ origin, data }) => {
    if (origin === app) ERRANDS.get(data)?.()
  })

  function offerAnswer(step, isOffered) {
    $(step).querySelector('.dock').before($('answer'))
    $('answer').hidden = !isOffered
    $('text').hidden = $('no-copy').hidden = true
    $('copy').textContent = 'Kopier svaret'
  }

  /** The light along the edge, while it searches. */
  let light
  function shine(isOn) {
    clearTimeout(light)
    $('edge').hidden = !isOn
    $('edge').classList.remove('goes')
  }
  function fade() {
    light = setTimeout(() => {
      $('edge').classList.add('goes')
      light = setTimeout(shine, 900, false)
    }, LIGHT_AFTER)
  }

  /** The whole sentence is there at once, for a screen reader. Only what is seen comes word by word. */
  function byWord(heading) {
    heading.replaceChildren(...heading.textContent.split(' ').flatMap((word, i) => {
      const span = Object.assign(document.createElement('span'), { textContent: word })
      span.style.animationDelay = `${i * 55}ms`
      return i ? [' ', span] : [span]
    }))
  }

  const network = (start) => Array.from({ length: HOSTS }, (_, i) => `${start}.${i + 1}:88`)
  function ask(url, patience, options) {
    const stop = new AbortController() // AbortSignal.timeout is not on an iPhone that stops at iOS 15
    const timer = setTimeout(() => stop.abort(), patience)
    return fetch(url, { cache: 'no-store', credentials: 'omit', signal: stop.signal, ...options }).finally(() => clearTimeout(timer))
  }
  /** Whether something answers. What it says can't be read. */
  const answers = (url, patience) => ask(url, patience, { mode: 'no-cors' }).then(() => true, () => false)

  let hunt = 0
  async function search(addresses) {
    const mine = ++hunt
    show('searching')
    shine(true)
    const from = performance.now()
    const found = []
    let next = 0
    let end = addresses.length
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (mine === hunt && next < end && performance.now() - from < LIMIT - PATIENCE) {
        const at = next++
        if (!(await answers(`http://${addresses[at]}/`, PATIENCE))) continue
        found.push(at)
        end = Math.min(end, Math.ceil((at + 1) / HOSTS) * HOSTS) // the rest of its network, since more may answer
      }
    }))
    if (mine !== hunt) return // the farmer types the address instead
    known.took = `${Math.max(1, Math.round((performance.now() - from) / 1000))} sek`
    const those = found.sort((a, b) => a - b).map((at) => addresses[at])
    known.answered = those
    camera = undefined
    several = those.length > 1 ? those : []
    if (!those.length) {
      shine(false)
      return show('not-found')
    }
    fade()
    if (those.length === 1) return askPassword(those[0])
    $('those').replaceChildren(...those.map((address) => {
      const button = Object.assign(document.createElement('button'), { className: 'lv-btn', textContent: address })
      button.addEventListener('click', () => askPassword(address))
      return button
    }))
    show('several')
  }

  function askAddress() {
    hunt++
    shine(false)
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

  const command = (cmd, values = {}) => `http://${camera}/cgi-bin/CGIProxy.fcgi?${Object.entries({ cmd, usr: $('usr').value.trim() || 'admin', pwd: $('pwd').value, ...values })
    .map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join('&')}`
  /** Whether it went out. What the camera says to it can't be read; one it never answered went out too. */
  const tell = (cmd, values, patience = COMMAND_PATIENCE) => ask(command(cmd, values), patience, { mode: 'no-cors' }).then(() => true, ({ name }) => name === 'AbortError')

  let stopPicture = () => {}
  /** A new picture from the camera, undefined when it gives none, and null when nobody waits for it any more. */
  function takePicture() {
    stopPicture()
    return new Promise((done) => {
      const img = Object.assign(new Image(), { alt: 'Bilde fra kameraet' })
      const end = (answer) => {
        stopPicture = () => {} // one that has come is on the page, and must stay there
        clearTimeout(timer)
        img.onload = img.onerror = null
        if (!answer) img.removeAttribute('src') // stops one that is still on its way
        done(answer)
      }
      const timer = setTimeout(end, PICTURE_PATIENCE)
      stopPicture = () => end(null)
      img.onload = () => end(img)
      img.onerror = () => end()
      // `t` makes each a new question: the browser would show the same address again without asking.
      img.src = command('snapPicture2', { t: Date.now() })
    })
  }

  /** What the pass opens: our account, and how far the camera has come. Null when the pass is missing or out of time, undefined without an answer. */
  async function askSetup() {
    if (!pass || performance.now() > PASS_LASTS) return null
    try {
      const answer = await ask('/kamera/pass', 5_000, { headers: { Authorization: `Bearer ${pass}` } })
      if (answer.status === 401) return null
      if (!answer.ok) return
      const setup = await answer.json()
      app = setup.app
      leadToHelp()
      // Only our server knows the app's address. Until then its links keep their room.
      for (const [links, path] of [['#up', '/kameraet'], ['.pc', '/kamera/pc'], ['.app-camera', '/kamera']]) {
        for (const link of document.querySelectorAll(links)) {
          link.href = setup.app + path
          link.classList.remove('gone')
        }
      }
      return setup
    } catch {} // no answer
  }

  /* The password */

  async function askPassword(address) {
    camera = address
    known.picture = 'ikke prøvd'
    round++ // a camera we were setting up is another one now
    form('password').reset()
    $('at').textContent = camera
    refuse('')
    offerSending(!!pass)
    $('only-frame').hidden = true
    show('password')
    byWord($('password').querySelector('h1'))
    const setup = await askSetup()
    if (camera !== address || $('password').hidden) return
    if (setup === null) offerSending(false)
    // When its pictures come already, the farmer may only be here to turn it.
    else if (setup?.picturesAt[0] && Date.parse(setup.now) - Date.parse(setup.picturesAt[0]) < 600_000) $('only-frame').hidden = false
  }

  let canSend = false
  function offerSending(isOffered) {
    canSend = isOffered
    $('changes').hidden = !isOffered
    if ($('use').getAttribute('aria-disabled')) return // the tap under way sets the word when it is done
    $('use').textContent = isOffered ? 'Send bilder hit' : 'Vis bilde'
  }

  function refuse(words) {
    $('none').textContent = words
    $('none').hidden = !words
    if (words) offerAnswer('password', true)
  }

  const OUT_OF_TIME = 'Tiden er ute. Åpne siden på nytt fra «Koble til kamera» i appen.'

  /** A picture first: it shows that the password is right, before anything in the camera is changed. */
  async function usePassword(toFraming) {
    if ($('use').getAttribute('aria-disabled')) return
    const busy = (words) => {
      $('use').textContent = words
      $('use').setAttribute('aria-disabled', true)
    }
    const end = (words) => {
      $('use').removeAttribute('aria-disabled')
      offerSending(canSend)
      if (words) refuse(words)
    }
    refuse('')
    busy('Henter')
    const img = await takePicture()
    if (img === null) return end()
    if (known.picture !== 'ja') known.picture = img ? 'ja' : 'nei'
    if (!img) {
      $('password').querySelector('h1').focus({ preventScroll: true }) // takes the keyboard away from the words
      return end('Ingen bilde. Feil passord, eller kameraet svarer ikke på dette.')
    }
    if (toFraming || !canSend) {
      end()
      return openFraming(img)
    }
    busy('Sender')
    const from = camera
    const setup = await askSetup()
    if (camera !== from || $('password').hidden) return end()
    if (setup === null) canSend = false
    end(setup ? '' : setup === null ? OUT_OF_TIME : 'Får ikke kontakt med Lammevakt. Ingenting er sendt til kameraet.')
    if (!setup) return
    $('sending').querySelector('.lv-shot').replaceChildren(img)
    show('sending')
    setUp(setup)
  }

  /* The settings */

  function say(words, isStopped = false) {
    if ($('says').textContent !== words) $('says').textContent = words // a screen reader says it once
    $('says').classList.toggle('stopped', isStopped)
  }
  /** Before a button goes away, or the focus would be nowhere. */
  function moveFocus(...buttons) {
    if (buttons.includes(document.activeElement)) $('how-far').focus({ preventScroll: true })
  }
  function sendButton(words, isBusy) {
    $('send').textContent = words
    if (isBusy) $('send').setAttribute('aria-disabled', true)
    else $('send').removeAttribute('aria-disabled')
  }
  const clock = (at) => new Date(at).toLocaleTimeString('nb', { hour: '2-digit', minute: '2-digit' })
  function check(row, at) {
    $(row).classList.toggle('done', !!at)
    $(row).querySelector('.ring').setAttribute('aria-label', at ? 'Ferdig' : 'Ikke ennå')
    $(row).querySelector('.row-time').textContent = at ? clock(at) : ''
  }
  function firstPicture(hasCome) {
    if (hasCome) moveFocus($('send'), $('pc'))
    $('how-far').textContent = hasCome ? 'Første bilde er kommet' : 'Stiller inn kameraet'
    if (hasCome) byWord($('how-far'))
    $('how-far').classList.toggle('by-word', hasCome)
    $('send').hidden = $('pc').hidden = hasCome
    $('see').hidden = $('frame').hidden = !hasCome
  }

  let round = 0
  async function sendAgain() {
    if ($('send').getAttribute('aria-disabled')) return
    const before = round
    sendButton('Sender', true)
    const setup = await askSetup()
    if (before !== round || !$('see').hidden) return // the first tap got there meanwhile
    if (setup) return setUp(setup)
    if (setup === null) return outOfTime()
    say('Får ikke kontakt med Lammevakt. Ingenting nytt er sendt til kameraet.', true) // and the last tap goes on listening
    sendButton('Send bilder hit', false)
  }
  function outOfTime() {
    round++
    say(OUT_OF_TIME, true)
    moveFocus($('send'))
    $('send').hidden = true
    $('frame').hidden = false
  }

  /** Sends the camera our account, and then how often and when. Only the receiver can tell what came of it, by what reaches it. */
  async function setUp(before) {
    const mine = ++round
    const isMine = () => mine === round
    const from = performance.now()
    const after = (at) => Math.round((Date.parse(at) - Date.parse(before.now)) / 1000)
    const isNew = (at) => !!at && at > before.now // both by the receiver's clock, and as long as each other
    for (const row of ['logged-in', 'sends', 'every']) check(row)
    $('motion').querySelector('.row-time').textContent = ''
    firstPicture(false)
    say('Venter på at kameraet logger inn.')
    sendButton('Venter', true)
    learn({ login: 'ikke ennå', pictures: 'ikke ennå', every: 'ikke ennå', motion: 'ikke sendt' })

    const sent = [] // each command, and how long after the tap
    let hasLoggedIn
    const login = new Promise((done) => (hasLoggedIn = done))
    const sentAt = (cmd) => sent.find(([one]) => one === cmd)?.[1]
    sendCommands(before.ftp, login, isMine, (cmd) => sent.push([cmd, performance.now() - from])).then((wentOut) => {
      if (!wentOut || !isMine()) return
      $('motion').querySelector('.row-time').textContent = 'Sendt' // it has gone out: nobody can tell us that the camera took it
      learn({ motion: `sendt, ${Math.round(sentAt('setMotionDetectConfig') / 1000)} sek etter trykket` })
    })

    let loggedInAt, firstAt
    let since // when the page learned of the login
    let said
    while (true) {
      const left = from + LOGIN_PATIENCE - performance.now()
      await wait(left > 0 ? Math.min(ASK_EVERY, left) : ASK_EVERY)
      const now = await askSetup()
      if (!isMine()) return
      if (now === null) {
        if (!loggedInAt) learn({ login: 'vet ikke' })
        return firstAt ? undefined : outOfTime()
      }
      const [last, earlier] = (now?.picturesAt ?? []).filter(isNew)
      if (!loggedInAt && now && (last || (now.loggedInAt && now.loggedInAt !== before.loggedInAt))) { // a picture says so too, when the receiver has forgotten
        loggedInAt = now.loggedInAt ?? last
        since = performance.now()
        const [cmd] = sent.filter(([, at]) => at <= after(loggedInAt) * 1000 + 500).pop() ?? sent[0]
        learn({ login: `ja, ${after(loggedInAt)} sek etter trykket, etter ${cmd}` })
        check('logged-in', loggedInAt)
        say('Venter på første bilde.')
        sendButton('Venter', true)
        hasLoggedIn()
      }
      if (!firstAt && last) {
        firstAt = earlier ?? last
        learn({ pictures: `ja, ${after(firstAt)} sek etter trykket` })
        check('sends', firstAt)
        firstPicture(true)
        say('Du kan lukke denne siden. Bildet står under «Koble til kamera» i appen.')
      }
      const apart = earlier && (Date.parse(last) - Date.parse(earlier)) / 1000
      // Only after it was told how often: the picture from its test may by chance come as long before the next.
      if (apart >= 10 && apart <= 20 && Date.parse(earlier) - Date.parse(before.now) > sentAt('setScheduleSnapConfig')) {
        learn({ every: `ja, ${after(last)} sek etter trykket` })
        return check('every', last)
      }
      if (firstAt) continue

      let words
      if (loggedInAt) {
        if (performance.now() - since < PICTURES_PATIENCE) continue
        words = now ? 'Ingen bilder på 2 minutter. Se i Foscam-appen at «Motion detection» er valgt, ikke «Device-side Human Detection».'
          : 'Får ikke kontakt med Lammevakt, så vi vet ikke om bildene kommer.'
      } else {
        if (performance.now() - from < LOGIN_PATIENCE) continue
        const isRefused = now && now.wrongPasswordAt && now.wrongPasswordAt !== before.wrongPasswordAt
        learn({ login: !now ? 'vet ikke' : isRefused ? 'nei, feil passord' : 'nei' })
        words = !now ? 'Får ikke kontakt med Lammevakt, så vi vet ikke om kameraet har logget inn.'
          : isRefused ? 'Kameraet har ikke logget inn. Feil passord: Lammevakt godtok ikke det kameraet brukte.'
          : 'Kameraet har ikke logget inn.'
      }
      if (words === said) continue // else what a new tap has said stays
      said = words
      say(words, true)
      if ($('send').textContent === 'Venter') sendButton('Send bilder hit', false) // not while a new tap is on its way
    }
  }

  /** From Foscam's guide of 2013, one at a time. Whether the last one went out. */
  async function sendCommands({ host, port, user, password }, login, isMine, note) {
    const to = { ftpAddr: `ftp://${host}/`, ftpPort: port, mode: 0 } // PASV
    const account = [{ ...to, userName: user, password }, { ...to, fptuserName: user, ftppassword: password }] // spelled so in one copy of the guide
    const send = (cmd, values) => {
      if (!isMine()) return false
      note(cmd)
      return tell(cmd, values)
    }
    await send('setFtpConfig', account[0])
    await send('testFtpServer', account[1])
    if (!(await Promise.race([login.then(() => true), wait(NEWER_AFTER)]))) {
      await send('setFtpConfigNew', account[0])
      await send('testFtpServerNew', account[1])
    }
    await login // no point in more changes to a camera that can't reach us
    await send('setSnapConfig', { snapQuality: 1, saveLocation: 2 }) // medium, and by FTP
    await send('setScheduleSnapConfig', { isEnable: 1, snapInterval: 15, ...EVERY_DAY })
    // With no linkage: no sound, recording, e-mail or alert.
    return send('setMotionDetectConfig', { isEnable: 1, linkage: 0, sensitivity: 2, triggerInterval: 5, snapInterval: 5, ...EVERY_DAY, ...WHOLE_PICTURE })
  }

  /* The framing */

  /** The name of the point the camera was last asked to keep. Two take turns, since it may refuse to replace the one it starts at. */
  const NAMES = ['lammevakt-1', 'lammevakt-2']
  let framing
  try { framing = localStorage.getItem('framing') } catch {}

  const HOLD = 'Hold inne for å dreie. Bildet kommer etterpå.'
  const tellMove = (words) => { $('moves').textContent = words }
  const canReturn = () => $('return').setAttribute('aria-disabled', !framing)

  function openFraming(img) {
    $('framing').querySelector('.lv-shot').replaceChildren(img)
    tellMove(HOLD)
    canReturn()
    show('framing')
  }

  let move = 0 // each move, save and return: what an earlier one has left to say, it keeps to itself
  async function newPicture(mine, settles) {
    await wait(settles)
    if (mine !== move) return
    const img = await takePicture()
    if (mine !== move || img === null) return
    if (!img) return tellMove('Får ikke hentet nytt bilde.')
    $('framing').querySelector('.lv-shot').replaceChildren(img)
    tellMove(`Nytt bilde ${new Date().toLocaleTimeString('nb')}`)
  }

  let held // the button, and how to let go of it
  function hold(button) {
    held?.stop()
    stopPicture()
    const mine = ++move
    const cmd = button.dataset.move
    const isZoom = cmd.startsWith('zoom')
    const stopCmd = isZoom ? 'zoomStop' : 'ptzStopRun'
    button.classList.add('held')
    tellMove(isZoom ? 'Zoomer' : 'Dreier')
    let hasAnswered = false
    const moved = tell(cmd, {}, MOVE_PATIENCE).then(() => { hasAnswered = true })
    const halt = () => ask(command(stopCmd), MOVE_PATIENCE, { mode: 'no-cors', keepalive: true }).catch(() => {}) // it goes out also when the page is left
    const timer = setTimeout(() => self.stop(), LONGEST_MOVE)
    const self = {
      button, stopCmd,
      async stop() {
        if (held !== self) return
        held = undefined
        clearTimeout(timer)
        button.classList.remove('held')
        const isEarly = !hasAnswered
        const halted = halt()
        if (mine === move) tellMove('Venter på nytt bilde')
        await halted
        if (isEarly) { // the stop may have come before the move: once more, unless a new move has a stop of its own
          await moved
          if (held?.stopCmd !== stopCmd) await halt()
        }
        newPicture(mine, SETTLES)
      },
    }
    held = self
  }
  const letGo = () => held?.stop()

  let touchedAt = -Infinity
  for (const button of document.querySelectorAll('[data-move]')) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button) return
      touchedAt = performance.now()
      button.setPointerCapture(event.pointerId)
      hold(button)
    })
    button.addEventListener('pointermove', ({ clientX: x, clientY: y }) => { // the finger has left the button
      const { left, right, top, bottom } = button.getBoundingClientRect()
      if (held?.button === button && (x < left || x > right || y < top || y > bottom)) letGo()
    })
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(end, () => {
        touchedAt = performance.now()
        if (held?.button === button) letGo()
      })
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      if (performance.now() - touchedAt < 500) return
      hold(button)
      setTimeout(letGo, SHORT_MOVE)
    })
  }
  addEventListener('pagehide', letGo)
  addEventListener('blur', letGo)
  document.addEventListener('visibilitychange', () => { if (document.hidden) letGo() })

  /** The camera may say no, and the page can't hear it. So the farmer is told how to see for himself. */
  async function saveFraming() {
    if ($('save').getAttribute('aria-disabled')) return
    letGo()
    stopPicture()
    const mine = ++move
    const name = NAMES[framing === NAMES[0] ? 1 : 0]
    $('save').setAttribute('aria-disabled', true)
    $('save').textContent = 'Sender'
    await tell('ptzDeletePresetPoint', { name }) // a name that is taken is refused
    const wentOut = await tell('ptzAddPresetPoint', { name })
    if (wentOut) {
      framing = name
      try { localStorage.setItem('framing', name) } catch {}
      await tell('setPTZPrePointForSelfTest', { name }) // where it turns after a power cut, on those that can
      await tell('setPTZSelfTestMode', { mode: 2 })
    }
    $('save').removeAttribute('aria-disabled')
    $('save').textContent = 'Lagre utsnittet'
    canReturn()
    if (mine === move) tellMove(wentOut ? 'Sendt til kameraet. Drei litt bort, og prøv «Tilbake til utsnittet».' : 'Får ikke kontakt med kameraet. Utsnittet er ikke lagret.')
  }

  async function returnToFraming() {
    if (!framing) return
    letGo()
    stopPicture()
    const mine = ++move
    tellMove('Dreier tilbake')
    await tell('ptzGotoPresetPoint', { name: framing }, MOVE_PATIENCE)
    newPicture(mine, TURNS_BACK)
  }

  const answerText = () => [
    'Koble til kamera',
    `Nettleser: ${navigator.userAgent}`,
    `Letingen tok: ${known.took}`,
    `Kamera: ${camera ?? (known.answered.join(', ') || 'ikke funnet')}`,
    `Bilde: ${known.picture}`,
    `Innlogging: ${known.login}`,
    `Sender bilder: ${known.pictures}`,
    `Hvert 15. sekund: ${known.every}`,
    `Bevegelse: ${known.motion}`,
  ].join('\n')

  /** The answer copied before this is an old one, and must not look like the last. */
  function learn(news) {
    const before = answerText()
    Object.assign(known, news)
    if (answerText() === before) return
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
  for (const id of ['search', 'once-more']) $(id).addEventListener('click', () => search(toTry('')))
  for (const button of document.querySelectorAll('.write')) button.addEventListener('click', askAddress)
  onSubmit('address', () => {
    const addresses = toTry($('typed').value.trim().replaceAll(',', '.')) // a comma is easily typed for a full stop
    $('typed').setAttribute('aria-invalid', !addresses)
    $('example').textContent = addresses ? 'For eksempel 192.168.50.1 eller 192.168.50.20:88' : 'Skriv fire tall med punktum mellom, som 192.168.50.1. På nettet i fjøset begynner de med 192.168, 172 eller 10.'
    if (addresses) search(addresses)
    else $('typed').focus()
  })
  onSubmit('password', () => usePassword(false))
  $('only-frame').addEventListener('click', () => usePassword(true))
  $('not-mine').addEventListener('click', () => {
    stopPicture()
    camera = undefined
    show(several.length ? 'several' : 'not-found')
  })
  $('send').addEventListener('click', sendAgain)
  $('frame').addEventListener('click', () => openFraming($('sending').querySelector('img')))
  $('save').addEventListener('click', saveFraming)
  $('return').addEventListener('click', returnToFraming)
  $('stuck').addEventListener('click', () => show('fixed'))
  $('to-framing').addEventListener('click', () => show('framing'))
  $('copy').addEventListener('click', copyAnswer)
  if (pass) askSetup() // for the ways back to the app
}
