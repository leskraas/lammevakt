/**
 * «Spør»: what the app can say to somebody who is stuck. Every sentence stands here. Claude only picks one of them, or names a button in a photo
 * (ADR 0015), and nothing it says goes further than the checks below.
 */

/** What a button under a step does. `screen`: «Vis meg skjermen». `close`: the farmer does it himself. */
export type Deed = 'search' | 'address' | 'fixed' | 'pc' | 'people' | 'screen' | 'turnOn' | 'test' | 'close'
export type HelpStep = {
  /** One thing to do, in our words. */
  says: string
  /** For Claude: when it fits. */
  when: string
  button: string
  does: Deed
}

const DOES: Record<Exclude<Deed, 'close'>, string> = {
  search: 'Let en gang til', address: 'Skriv inn adressen', fixed: 'Flytt på en PC', pc: 'Gjør det på en PC', people: 'Åpne Hvem er med', screen: 'Vis meg skjermen', turnOn: 'Slå på varsler', test: 'Prøv varselet',
}
const step = (when: string, says: string, does: Deed = 'close', button = does === 'close' ? 'Jeg prøver' : DOES[does]): HelpStep => ({ when, says, does, button })

const STEPS = {
  /* Finding it */
  open: step('they ask how to begin, or how the camera is connected', 'Stå i fjøset med kameraet på, og la mobilen lete etter det.', 'search', 'Let etter kameraet'),
  light: step('the camera may be without power, off, or not plugged in', 'Se på kameraet. Lyser det, og lyser 4G-ruteren?', 'search'),
  network: step('the search does not find the camera, or the phone may be on mobile data or another network', 'Se på mobilen først. Er den på nettet i fjøset, og ikke på 4G?', 'search'),
  app: step('the network is right, and the camera is still not found', 'Da ser vi på kameraets egen app sammen. Åpne den, og ta et bilde av nettverkssida.', 'screen'),
  which: step('several answered, and they do not know which one is the camera', 'Velg den øverste. Er det feil, trykk «Det er ikke mitt kamera», og ta den neste.'),
  usePc: step('they want to do it on a computer instead', 'Da gjør du det på en PC, ett steg om gangen.', 'pc'),
  /* The address */
  router: step('they can not find the address and have an iPhone, or the address in the camera’s app did not work', 'På iPhone: åpne Wi-Fi-innstillingene, og trykk på nettet i fjøset. Skriv tallet ved «Ruter».', 'address'),
  where: step('they ask where the address is, or what it is', 'Åpne kameraets egen app, og finn nettverk. Adressen er fire tall med punktum.', 'screen'),
  form: step('what they typed as the address is refused', 'Skriv fire tall med punktum mellom, som 192.168.50.1. Ikke noe annet.', 'address'),
  /* The password */
  password: step('they wonder which password it is, or it is refused', 'Skriv passordet til kameraet, det som står i kameraets egen app. Det er ikke passordet til Wi-Fi.'),
  user: step('they have another user name than admin, or a password they are sure of is refused', 'Trykk «Annet brukernavn», og skriv navnet du bruker i kameraets egen app.'),
  lost: step('they have lost or never had the camera’s password', 'Uten passordet kommer vi ikke inn på kameraet. Si fra til oss, så ser vi på det sammen.'),
  safe: step('they wonder who sees the password, or whether it is safe to type it', 'Passordet går bare til kameraet, og aldri til oss. Det går uten kryptering, på nettet i fjøset.'),
  /* Sending */
  wait: step('they wonder how long it takes, or whether something is happening', 'Vent til siden sier fra. Den venter ett minutt på innloggingen, og to minutter på det første bildet.'),
  again: step('the camera has not logged in', 'Trykk «Send bilder hit» en gang til.'),
  motion: step('the camera has logged in, and no pictures come', 'Se i Foscam-appen at «Motion detection» er valgt, og ikke «Device-side Human Detection».', 'screen'),
  /* Turning it */
  hold: step('they do not know how to turn the camera', 'Hold inne en pil, og slipp. Det nye bildet kommer etterpå.'),
  zoom: step('they want the picture nearer or wider', 'Hold inne pluss eller minus ved «Zoom». Det nye bildet kommer etterpå.'),
  save: step('they wonder how the framing is kept, or how to get back to it', 'Trykk «Lagre utsnittet» når hele bingen er med. «Tilbake til utsnittet» dreier kameraet dit igjen.'),
  still: step('the camera does not move when they press', 'Noen kameraer kan ikke dreies herfra. Da gjør du det på en PC.', 'fixed'),
  /* On the PC */
  openPc: step('they wonder what to do on the computer, or where the address is', 'Skriv adressen på denne siden i nettleseren på PC-en. Stegene kommer der.'),
  letIn: step('the computer is asked to be let in, or shows a number', 'Slipp PC-en inn fra «Hvem er med».', 'people'),
  program: step('they do not have the program FoscamVMS, or can not find the camera in it', 'Last ned FoscamVMS fra foscam.com/vms, og åpne kameraet der.'),
  preset: step('they can not save the position', 'Trykk + ved «Preset», og skriv binge som navn.'),
  setup: step('they can not find the settings', 'Trykk ikonet med tre streker under kameraet i «Device List», så «Setup».'),
  starts: step('they wonder where the camera is told to start at the position', 'Åpne «PTZ», så «PTZ parameters». Sett «Start-up option» til «Go to preset position».'),
  ftp: step('they can not find the FTP page', 'Åpne «Device Settings», så «Network», så «FTP».'),
  test: step('the test fails', 'Se etter skrivefeil i «FTP server» og «Username». «Mode» skal være PASV, og «Port» 21.'),
  ours: step('they wonder which user name or password to write on the FTP page', 'Bruk verdiene på denne siden, med «Kopier». Det er ikke kameraets eget passord.'),
  server: step('the camera does not accept the name of the server', 'Stopp her, og si fra til oss. Da trenger kameraet et annet servernavn.'),
  detection: step('they can not find the page for motion', 'Åpne «Device Settings», så «Detector», så «Motion Detection».'),
  human: step('they wonder what to choose in the app on the phone', 'Velg «Motion detection» under «More Function» i Foscam-appen, og ikke «Device-side Human Detection».'),
  area: step('they wonder which area to set', 'Trykk «Set detection area», og merk hele bingen, men ikke porten.'),
  snapshot: step('they can not find the page for snapshots', 'Åpne «Device Settings», så «Video», så «Snapshot».'),
  timing: step('the camera does not send as often as chosen', 'Slå på «Enable timing to capture», og trykk «All» under «Schedule». Så «Save».'),
  interval: step('they wonder how often, or how much data it uses', 'Velg 15 sek. Det er rundt 2 GB i døgnet.'),
  lit: step('the camera may be off or without network', 'Se på kameraet. Lyser det, og lyser 4G-ruteren?'),
  reboot: step('no picture has come yet', 'Start kameraet på nytt: «Device Settings», så «System», så «Reboot». Gå så gjennom bingen.'),
  /* «Varsler» */
  tryIt: step('they get no alerts, or wonder whether alerts work', 'Prøv varselet først, så ser du om det kommer hit.', 'test'),
  quiet: step('the alert comes without a sound, or they do not hear it', 'Se om det er lydløst eller Ikke forstyrr. På iPhone slipper du Lammevakt gjennom under Fokus.'),
  allowed: step('the test does not come, or they wonder about the settings of the phone', 'Åpne innstillingene for varslinger, og velg Lammevakt. Alt skal være på der.'),
  chosen: step('some alerts come and others do not, or they want to choose which', 'Se på valgene øverst på siden. Et varsel som er av der, kommer ikke hit.'),
  newLamb: step('they wonder why no alert comes for a new lamb', 'Se på «Et nytt lam» øverst. Der står det om Lammevakt varsler om lam ennå.'),
  others: step('somebody else gets no alerts, or they want more people to get them', 'Hver telefon slår på varsler for seg. Se at den andre er med.', 'people'),
  untilAwake: step('they want an alert that rings until they wake', 'Nødvarselet gjentas til noen svarer. Se på «Nødvarsel» lenger ned.'),
  turnOn: step('they get no alerts, or want to have them', 'Varsler er av her. Slå dem på, og si ja når du blir spurt.', 'turnOn'),
  steps: step('they get no alerts, or can not turn them on', 'Gå gjennom det som står på denne siden, ovenfra og ned. Åpne så Lammevakt på nytt.'),
  another: step('they have done all of it, or this phone can not get alerts', 'Slå på varsler på en annen telefon også. Slipp den inn fra «Hvem er med».', 'people'),
  show: step('none of the others fits, and they can not find something on the screen', 'Ta et bilde av skjermen, så ser vi hva du skal trykke på.', 'screen'),
} satisfies Record<string, HelpStep>

export type StepId = keyof typeof STEPS
export const stepOf = (id: StepId): HelpStep => STEPS[id]

type Place = {
  /** What the farmer is doing. Connecting a camera, when it is missing. */
  doing?: string
  /** For Claude: where the farmer is. */
  is: string
  /** In the farmer's own words, to tap. */
  examples: string[]
  /** What can be said here. «Fortsatt ikke» goes on along the row. */
  rows: StepId[][]
  /** For «Vis meg skjermen»: which screen, and what to look for. Missing where there is none to show. */
  screen?: {
    of: 'PC-skjermen' | 'skjermen'
    /** For Claude: the way, with the names of the menus and fields. */
    looksFor: string
    /** Our own words for it, for when the photo doesn't say. */
    says: string
  }
}

const ADDRESS = { of: 'skjermen', looksFor: 'The camera’s own app on a phone, such as Foscam. They look for the page that shows the camera’s IP address: settings, then network, such as «Network Settings», «Network» or «Device Info».', says: 'Finn nettverk i kameraets egen app. Adressen er fire tall med punktum.' } as const
const MOVE = { of: 'PC-skjermen', looksFor: 'The program FoscamVMS on a computer. First they turn the camera with the arrows and press + at «Preset» to save the position. Then: the icon with three lines under the camera in «Device List», «Setup», «PTZ», «PTZ parameters», «Start-up option», «Save».', says: 'Trykk ikonet med tre streker under kameraet i «Device List», så «Setup», «PTZ» og «PTZ parameters».' } as const

const ALERTS = 'wants alerts on a phone or a computer when something happens in the barn'
const LOOKING: StepId[][] = [['light', 'network', 'app'], ['where'], ['usePc']]
const FIND = ['den finner ikke kameraet', 'hvor står adressen']
const NOT_FOUND = 'The farmer’s phone looks for the camera on the network in the barn. '

/** Where somebody can be stuck, by the name it has in an address. */
export const PLACES = {
  varsler: { doing: ALERTS, is: 'The page about alerts. They are turned on here. It has a button that sends a test, and choices of which alerts come.', examples: ['jeg får ingen varsler', 'jeg hører ikke varselet'], rows: [['tryIt', 'allowed', 'quiet'], ['quiet', 'allowed'], ['chosen'], ['newLamb'], ['others'], ['untilAwake']] },
  'varsler-av': { doing: ALERTS, is: 'The page about alerts. They are turned off here, and can be turned on with a button.', examples: ['jeg får ingen varsler', 'hvordan slår jeg dem på'], rows: [['turnOn', 'allowed', 'another'], ['others'], ['untilAwake']] },
  'varsler-sperret': { doing: ALERTS, is: 'The page about alerts. They can not be turned on here yet: the browser or the phone stops them, and the page says why, and what to do when something can be done.', examples: ['jeg får ingen varsler', 'det går ikke å slå dem på'], rows: [['steps', 'another'], ['others']] },
  app: { is: 'The page in the app that leads to the search for the camera, and shows whether pictures come.', examples: ['hvordan kobler jeg til', 'det kommer ikke noe bilde'], rows: [['open', 'usePc'], ['light', 'open']] },
  start: { is: `${NOT_FOUND}The search has not begun.`, examples: FIND, rows: LOOKING },
  searching: { is: `${NOT_FOUND}It is searching now, for up to a minute.`, examples: FIND, rows: LOOKING },
  several: { is: `${NOT_FOUND}Several things answered, and the farmer must choose one.`, examples: ['hvilken er kameraet', 'hvor står adressen'], rows: [['which'], ...LOOKING] },
  'not-found': { is: `${NOT_FOUND}It was not found.`, examples: FIND, rows: LOOKING },
  address: { is: 'The farmer types the camera’s address on the network in the barn.', examples: ['hvor står adressen', 'den godtar ikke adressen'], rows: [['router', 'where'], ['form', 'network', 'app'], ['usePc']], screen: ADDRESS },
  password: { is: 'The camera is found. The farmer types the camera’s own password.', examples: ['hvilket passord er det', 'passordet virker ikke'], rows: [['password', 'user', 'lost'], ['safe'], ['usePc']] },
  sending: { is: 'The camera has been told where to send its pictures. The page waits for it to log in, and then for the first picture.', examples: ['det skjer ingenting', 'det kommer ikke noe bilde'], rows: [['wait', 'again', 'usePc'], ['motion', 'usePc']], screen: { of: 'skjermen', looksFor: 'The Foscam app on a phone. They look for «More Function», then «Motion Detection», and there «Motion detection» and not «Device-side Human Detection».', says: 'Åpne «More Function» i Foscam-appen, så «Motion Detection».' } },
  framing: { is: 'The farmer turns and zooms the camera from the phone.', examples: ['kameraet rører seg ikke', 'hvordan lagrer jeg'], rows: [['hold', 'still'], ['zoom'], ['save']] },
  fixed: { is: 'This camera does not turn from the phone. The farmer turns it in the program on a computer.', examples: ['hvilket program er det', 'hvor lagrer jeg stedet'], rows: [['program', 'show'], ['preset', 'setup', 'show'], ['starts', 'show'], ['usePc']], screen: MOVE },
  pc: { is: 'The phone shows the address to open on a computer.', examples: ['hva gjør jeg på PC-en', 'PC-en slipper ikke inn'], rows: [['openPc', 'letIn']] },
  'pc-1': { is: 'On the computer, step 1 of 5: the position, so that the whole pen is in the picture.', examples: ['jeg finner ikke innstillingene', 'hvordan lagrer jeg stedet'], rows: [['program', 'show'], ['preset', 'setup', 'show'], ['starts', 'show']], screen: MOVE },
  'pc-2': { is: 'On the computer, step 2 of 5: FTP, where the camera sends its pictures.', examples: ['jeg finner ikke FTP', 'testen feiler'], rows: [['setup', 'ftp', 'show'], ['test', 'show'], ['ours'], ['server']], screen: { of: 'PC-skjermen', looksFor: 'The camera’s settings on a computer. The way: «Device Settings», «Network», «FTP», or «FTP Settings» in some programs. The fields there are «FTP server», «Port», «Mode», «Username» and «Password», then «Save» and «Test».', says: 'Åpne «Device Settings», så «Network», så «FTP». Trykk «Save» når alt er fylt ut, så «Test».' } },
  'pc-3': { is: 'On the computer, step 3 of 5: the camera sends when something moves, and not only for people.', examples: ['jeg finner ikke bevegelse', 'hvilket område skal jeg velge'], rows: [['setup', 'detection', 'show'], ['human'], ['area', 'show']], screen: { of: 'PC-skjermen', looksFor: 'The camera’s settings on a computer. The way: «Device Settings», «Detector», «Motion Detection». There: «Detection switch», «Set detection area», «Sensitivity», «Action», «Schedule», «All», «Save». Or the app on the phone: «More Function», «Motion Detection».', says: 'Åpne «Device Settings», så «Detector», så «Motion Detection».' } },
  'pc-4': { is: 'On the computer, step 4 of 5: how often the camera takes a picture.', examples: ['jeg finner ikke Snapshot', 'hvor mye data bruker det'], rows: [['setup', 'snapshot', 'show'], ['timing', 'show'], ['interval']], screen: { of: 'PC-skjermen', looksFor: 'The camera’s settings on a computer. The way: «Device Settings», «Video», «Snapshot». There: «Enable timing to capture», «Manual snap quality», «Pictures save to», «Capture interval», «Schedule», «All», «Save».', says: 'Åpne «Device Settings», så «Video», så «Snapshot».' } },
  'pc-5': { is: 'On the computer, step 5 of 5: the camera is started again, and the page waits for the first picture.', examples: ['det kommer ikke noe bilde', 'hvor starter jeg det på nytt'], rows: [['reboot', 'lit', 'test', 'show']], screen: { of: 'PC-skjermen', looksFor: 'The camera’s settings on a computer. The way: «Device Settings», «System», «Reboot».', says: 'Åpne «Device Settings», så «System», så «Reboot».' } },
} satisfies Record<string, Place>

export type PlaceId = keyof typeof PLACES
export const isPlace = (name: unknown): name is PlaceId => typeof name === 'string' && Object.hasOwn(PLACES, name)
export const placeOf = (id: PlaceId): Place => PLACES[id]
export const stepsAt = (id: PlaceId) => [...new Set(placeOf(id).rows.flat())]
export const canShow = (id: PlaceId) => !!placeOf(id).screen
/** The place whose screen «Vis meg skjermen» is about. Before the camera is found, that is the page with its address. */
export const shownFrom = (id: PlaceId): PlaceId => (canShow(id) ? id : 'address')

/** What «Fortsatt ikke» leads to, or nothing after the last in the row. */
export function nextAfter(place: PlaceId, id: StepId): StepId | undefined {
  const row = placeOf(place).rows.find((ids) => ids.includes(id))
  return row?.[row.indexOf(id) + 1]
}

/** What can be answered besides a step. `unsure`: it was not understood. `animal`: they ask about the sheep. */
export const OTHER = ['unsure', 'animal'] as const
export type Other = (typeof OTHER)[number]

/** As long as a farmer's question may be. */
export const LONGEST_QUESTION = 300
/** A photo is made smaller than this on the phone, and a larger one is refused. */
export const LARGEST_PHOTO = 1_500_000

/** Where in the photo it is. Claude answers with the name, and the words are ours. */
const WHERE = {
  'top of a list': 'øverst i lista', 'middle of a list': 'midt i lista', 'bottom of a list': 'nederst i lista',
  'top left': 'øverst til venstre', top: 'øverst på skjermen', 'top right': 'øverst til høyre', left: 'til venstre', middle: 'midt på skjermen', right: 'til høyre',
  'bottom left': 'nederst til venstre', bottom: 'nederst på skjermen', 'bottom right': 'nederst til høyre',
}
export type Where = keyof typeof WHERE
export const PARTS = Object.keys(WHERE) as Where[]
export const isPart = (name: unknown): name is Where => typeof name === 'string' && Object.hasOwn(WHERE, name)

/** What to press. */
export type Press = { name: string; where: Where }
export const sentenceFor = ({ name, where }: Press) => `Trykk «${name}», ${WHERE[where]}.`

/**
 * Whether what Claude read in the photo can be the name of a button. It comes from a photo, which can hold a password, a user name, a server or
 * anything else: so letters and few of them, and nothing that is in an address. Three dots at the end are often in the name of a button.
 */
export const isButtonName = (name: unknown): name is string =>
  typeof name === 'string' && name.length <= 30 && /^\p{L}[\p{L}\p{M} &,'’()+-]*(?:…|\.\.\.)?$/u.test(name) && !/^(?:admin|administrator|root|guest|user)$/i.test(name)
