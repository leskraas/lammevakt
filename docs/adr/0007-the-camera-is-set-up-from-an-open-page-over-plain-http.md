# The camera is set up from an open page over plain HTTP, on the receiver

Status: Accepted · 2026-12-24 (the owner, @leskraas, answered «ja» to the spec of [#144](https://github.com/leskraas/lammevakt/issues/144))

The phone in the barn can reach the camera, but a page on HTTPS may not call
`http://192.168.x.x`. So the receiver serves one page over plain HTTP, `/kamera`,
at its own IP address: Safari may turn a host name into HTTPS, while WebKit
leaves IP addresses alone. The page is open to anyone and has nothing of the
farm's in it. The camera's password goes only to the camera, never to us.

ADR 0003 holds: it is the phone in the barn that calls the camera, with
Foscam's own documented commands. ADR 0006 goes on holding for the app, and
every other address on the receiver still wants its key.

## Considered options

- **A page in the app**: it is on HTTPS, so the browser stops it.
- **A second host name or a port of its own**: a step more for the owner, and
  Safari may still turn it into HTTPS.

## Consequences

- Somebody on the same network can change the page on its way and catch the
  camera's password. The page says that it and the camera are without encryption.
- A page can't read what a camera answers, only whether something does and
  whether a picture loads.
- Not tried on an iPhone or a real camera yet.
