# «Koble til kamera»: the phone finds the camera, shows its picture and sends it our account

`pocs/fjosopptakeren/receiver/receiver/`: `kamera.html`, `kamera.js`, `kamera.css`, and `OPEN` in `web.py`. Why: ADR 0007.

## Sub-features

- `/kamera` opens without the key, over plain HTTP. Its script and style too. `/kamera/pass` opens only with a pass; nothing else is open.
- «Let etter kameraet» tries port 88 on seven common networks, 192.168.1 first. When something answers, it finishes that network
  and stops. «Fant kameraet» has the address and the seconds. With more than one, «Flere svarte», and he picks.
- «Fant ikke noe kamera» within 60 seconds. He types the router's number (its whole network is searched), or the camera's address,
  with a port (only that one is asked) or without. An empty field searches the seven networks again. An address that can't be a
  barn's own (not 10, 172.16–31 or 192.168) is refused and asks nothing.
- «Vis bilde» asks the camera once for a picture. A wrong password, or 15 seconds without one, says «Ingen bilde. …».
  «Annet kamera» goes back to what the search found.
- «Nytt bilde» asks once more. When none comes, the last picture stays, with «Får ikke hentet nytt bilde.».
- From «Let etter kameraet» on «Koble til kamera» in the app the page has a pass for 15 minutes. Once the picture shows, the pass
  gives «Send bilder hit» in place of «Nytt bilde», with what it replaces above it, and «Bruk en PC» under it, to `/kamera/pc` in the app (#158).
  The tab keeps the pass, so a new load of the page still has it. Our server is asked when the password step opens; without an answer
  «Send bilder hit» shows and «Bruk en PC» comes at the tap.
- The tap sends `setFtpConfig`, then `testFtpServer`. «Sendt», when one has gone out, has a dashed ring: the page never says that the camera took them. The
  receiver is asked every 3 seconds, and a login makes it «Kameraet har logget inn», with its time.
- 60 seconds without one: «Kameraet har ikke logget inn.», with «Feil passord» only when the receiver saw one since the tap. The
  button works again, and a late login still counts. Without an answer: «Får ikke kontakt med Lammevakt, …». A new tap then sends
  nothing, and the first one still listens.
- When the pass has run out: «Tiden er ute. …», «Nytt bilde» in the place of «Send bilder hit», nothing is sent, and the page asks no more. Without a valid pass the page is as before.
- «Kopier svaret», from the end of the first search: browser, search time, the camera's address, whether a picture came, and whether a
  login came, how long after the tap and after which command. «Kopiert» goes back when the login line changes. When it can't copy: «Fikk ikke kopiert. …»,
  with the text under it.
- The password goes only to the address on the page. «Annet brukernavn» opens a field for another name than `admin`.

## Driving it with Playwright

Launch the receiver as [the guide](../README.md) says, and a stand-in camera, which has the user `admin`:

```bash
node --experimental-strip-types pocs/fjosopptakeren/e2e/camera.ts 18088 'qa-camera' & CAMERA=$!
```

It takes both commands, and uploads a small grey picture at `testFtpServer`. With `refuses` as a third argument it does neither.

Let Chromium lead made-up addresses to them, and every other address to nothing. The first rule that fits wins:

```js
chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP 203.0.113.5:80 127.0.0.1:18080,MAP 192.168.8.50:88 127.0.0.1:18088,MAP * 127.0.0.1:1'] })
```

- Open `http://203.0.113.5/kamera`, never `127.0.0.1`: there a browser allows a page more than on the farmer's phone.
- Addresses nobody has: lead `*` to a server that takes the call and says nothing. The whole search then takes about 40 seconds.
- With a pass: either from the app (its host must be in the rules too, and `passive_address` be `203.0.113.5`), or by hand:
  `curl -s -X POST -H "Authorization: Bearer $KEY" -d '{"host": "127.0.0.1", "app": "http://127.0.0.1:4110"}' "http://127.0.0.1:$PORT/cameras/cam-1/pass"`,
  then `http://203.0.113.5/kamera#<pass>`. `host` is what the camera is told to send to. The address bar must lose the pass at once.
- `e2e/kamera.spec.ts` does all of this. Evidence: each step at 390 px, and every request's address with the password and the pass taken out.

## Gotchas

- Safari's leave to search the network, and a real camera, are only met in the barn.
- Chrome on Android may stop the search: it guards the local network. The page is for the iPhone.
