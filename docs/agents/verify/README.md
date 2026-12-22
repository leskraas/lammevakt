# Verifying lammevakt

Each POC has its own file in `features/`: how QA launches it, drives it on a
phone viewport with Playwright, and what counts as evidence.

POC 1 receives pictures by FTP: QA uploads generated sample images to a
local receiver (never the farm's camera, never production) and checks that
they appear in the app with the right camera and time.
