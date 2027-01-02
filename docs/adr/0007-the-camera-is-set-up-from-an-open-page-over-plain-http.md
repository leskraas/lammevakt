# The camera is set up from an open page over plain HTTP, on the receiver

Status: Accepted · 2026-12-24 (the owner, @leskraas, answered «ja» to the spec of [#144](https://github.com/leskraas/lammevakt/issues/144)) · widened with [#160](https://github.com/leskraas/lammevakt/issues/160): the pass also tells when the last two pictures came, never what is in them

The phone in the barn can reach the camera, but a page on HTTPS may not call
`http://192.168.x.x`. So the receiver serves one page over plain HTTP, `/kamera`,
at its own IP address: Safari may turn a host name into HTTPS, while WebKit
leaves IP addresses alone. The page is open to anyone and has nothing of the
farm's in it. The camera's password goes only to the camera, never to us.

ADR 0003 holds: it is the phone in the barn that calls the camera, with
Foscam's own documented commands. ADR 0006 goes on holding for the app, and
every other address on the receiver but the one for the pass, below, still wants
its key.

To set the camera up the page needs our account for it. The app, behind the farm's
code, asks the receiver for a pass and opens the page with it after `#`, which no
server is sent. The page takes it out of the address, keeps it in its own tab for
when the phone loads the page again, and sends it back in a header. It is random,
kept in the receiver's memory, lasts 15 minutes, and opens only the account that
can upload and whether it has logged in, never a picture. It crosses the
network in the clear, as that account does each time the camera logs in
(ADR 0002). It gives less than the farm's code, so ADR 0006 is not weakened.

## Considered options

- **A page in the app**: it is on HTTPS, so the browser stops it.
- **A second host name or a port of its own**: a step more for the owner, and
  Safari may still turn it into HTTPS.

## Consequences

- Somebody on the same network can change the page on its way and catch the
  camera's password, or the pass. The page says that it and the camera are without encryption.
- A page can't read what a camera answers, only whether something does and
  whether a picture loads. So only the receiver can tell that the camera took our
  settings, by seeing it log in.
- Not tried on an iPhone or a real camera yet.
