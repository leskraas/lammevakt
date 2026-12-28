import { createFileRoute, useHydrated } from '@tanstack/react-router'
import { newest } from '../api'
import { toTitle } from '../Frame'
import { tap, useKnownMarks, useStrip } from '../marks'
import { MarkStrip } from '../MarkStrip'
import { isOld, useThisPhone } from '../parts'
import { Retry } from '../Retry'
import { Barn } from '../screens/Barn'
import { Strip } from '../Strip'
import { clockTime } from '../times'
import { useAlertsOn } from '../useAlertsOn'
import { useHours } from '../useHours'
import { useNewest } from '../useNewest'
import { Way } from '../way'

export const Route = createFileRoute('/')({ component: Page })

function Page() {
  const { picture, age, state, said, ask, now } = useNewest(newest)
  const { gaps, first, now: shownNow } = useHours({ state, picture, age, now: now() })
  const strip = useStrip()
  const marks = useKnownMarks()
  const alertsOn = useAlertsOn()
  const phone = useThisPhone()
  const isReady = useHydrated() // before the script has loaded a tap is lost

  // Debt: whether an alert went out is not known here yet, so a gap says «Ingen varsel ennå» for as long as it goes on (#173).
  const title = state !== 'blind' ? undefined : alertsOn === false ? `Ikke varslet på ${phone}` : 'Ingen varsel ennå'
  const at = picture && clockTime(picture.receivedAt, age)
  return (
    <Barn
      picture={picture ? { src: picture.src, alt: `${isOld({ age, state }) ? 'Gammelt' : 'Siste'} bilde fra fjøset, ${at}`, receivedAt: picture.receivedAt } : undefined}
      age={age}
      state={state}
      lastContact={said ? clockTime(said.now, now() - said.now) : undefined}
      hours={isReady && <Strip now={shownNow} gaps={gaps} first={first} marks={marks} title={title} />}
      slip={strip && <MarkStrip onRetry={state === 'silent' ? ask : undefined} />}
      action={state === 'silent' ? <Retry ask={ask} onGone={toTitle} />
        : state === 'waiting' ? <Way className="lv-btn lv-main" to="/kamera">Koble til kameraet</Way>
          : state === 'blind' ? <Way className="lv-btn" to="/kameraet">Sjekk kameraet</Way> : undefined}
      isDeaf={alertsOn === false}
      off={!isReady}
      onMark={(kind) => tap(kind, { at: now(), ofPicture: false })}
    />
  )
}
