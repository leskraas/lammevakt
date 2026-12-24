# «Koble til kamera»: the phone finds the camera and shows its picture

`pocs/fjosopptakeren/receiver/receiver/`: `kamera.html`, `kamera.js`, `kamera.css`, and `OPEN` in `web.py`. Why: ADR 0007.

## Sub-features

- `/kamera` opens without the key, over plain HTTP. Its script and style too, and nothing else.
- «Let etter kameraet» tries port 88 on seven common networks, 192.168.1 first. When something answers, it finishes that network
  and stops. «Fant kameraet» has the address and the seconds. With more than one, «Flere svarte», and he picks.
- «Fant ikke noe kamera» within 60 seconds. He types the router's number (its whole network is searched), or the camera's address,
  with a port (only that one is asked) or without. An empty field searches the seven networks again. An address that can't be a
  barn's own (not 10, 172.16–31 or 192.168) is refused and asks nothing.
- «Vis bilde» asks the camera once for a picture. A wrong password, or 15 seconds without one, says «Ingen bilde. …».
  «Annet kamera» goes back to what the search found.
- «Nytt bilde» asks once more. When none comes, the last picture stays, with «Får ikke hentet nytt bilde.».
- The password goes only to the address on the page. «Annet brukernavn» opens a field for another name than `admin`.

## Driving it with Playwright

Launch the receiver as [the guide](../README.md) says, and a stand-in camera, which has the user `admin`:

```bash
node --experimental-strip-types pocs/fjosopptakeren/e2e/camera.ts 18088 'qa-camera' & CAMERA=$!
```

Let Chromium lead made-up addresses to them, and every other address to nothing. The first rule that fits wins:

```js
chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP 203.0.113.5:80 127.0.0.1:18080,MAP 192.168.8.50:88 127.0.0.1:18088,MAP * 127.0.0.1:1'] })
```

- Open `http://203.0.113.5/kamera`, never `127.0.0.1`: there a browser allows a page more than on the farmer's phone.
- Addresses nobody has: lead `*` to a server that takes the call and says nothing. The whole search then takes about 40 seconds.
- `e2e/kamera.spec.ts` does all of this. Evidence: each step at 390 px, and every request's address with the password taken out.

## Gotchas

- Safari's leave to search the network, and a real camera, are only met in the barn.
- Chrome on Android may stop the search: it guards the local network. The page is for the iPhone.
