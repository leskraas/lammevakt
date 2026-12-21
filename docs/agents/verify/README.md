# Verifying lammevakt

No POC exists yet. The first POC writes here how QA launches it, drives it on
a phone viewport with Playwright, and what counts as evidence.

POC 1 receives pictures by FTP: QA uploads generated sample images to a
local receiver (never the farm's camera, never production) and checks that
they appear in the app with the right camera and time.
