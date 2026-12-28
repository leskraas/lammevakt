# The receiver goes online by the written steps

The owner's steps are `pocs/fjosopptakeren/receiver/deploy/README.md`. The
farmer's guide is `pocs/fjosopptakeren/kameraoppsett.md`, in Norwegian.

## Driving it

Needs Docker, and network for Ubuntu's packages and PyPI. About three minutes:

```bash
pocs/fjosopptakeren/receiver/deploy/try-in-container.sh
```

It installs on a clean Ubuntu 24.04 with systemd and prints one `ok` line for
each thing it saw from a second container: a picture by FTP and host name that
comes back over HTTPS, port 80 that only points to HTTPS, but for `/kamera` at the machine's address, the ports that are open
and closed, `install.sh` run again, stopped on the way and with a version that does not start, each time with the old
pictures there and new ones taken, the receiver killed, Caddy killed, the
receiver hanging, the machine restarted, an account added and its password changed. The first `FAIL` stops it.

`KEEP=1` leaves the machine running to look around in: `docker exec -it <name>
bash`. Where HTTPS is re-signed (a cloud session's proxy), add
`EXTRA_CA=/root/.ccr/ca-bundle.crt`. If Docker is not running, `dockerd &` starts it.

## Reading the guide

It is for the Foscam SD4 and goes: camera position, FTP, motion detection,
snapshot, a check, and the data estimate. It marks each step `[manual]` (from
Foscam's manual for a group of models that names SD4) or `[oss]` (our advice),
says none is tried on a real SD4, and never asks the farmer to send us the
camera's own password; that one is only typed into FoscamVMS.
Human detection goes off, in the phone app, before the snapshot step. It asks
for no memory card and no video: **Record** stays off. Sound detection goes off
too, or at least its **Record** and **Take snapshot**.

The manuals behind `[manual]`: [the long one, V1.2](https://asset.conrad.com/media10/add/160267/c1/-/en/002575645ML01/navodila-za-uporabo-2575645-foscam-sd4-fscsd4-wlan-ip-nadzorna-kamera-2304-x-1536-piksel.pdf),
which the guide's menu names come from, and [the short one for SD2/HT2/SD4](https://asset.conrad.com/media10/add/160267/c1/-/en/002575645ML00/navodila-za-uporabo-2575645-foscam-sd4-fscsd4-wlan-ip-nadzorna-kamera-2304-x-1536-piksel.pdf).

## Gotchas

- `.local` makes Caddy sign the certificate itself. Let's Encrypt, Oracle's own
  firewall and the real camera are only met on the real machine.
- The firewall for IPv6 is only tried where the Docker host has IPv6.
- After a restart, names no longer resolve inside the container; only
  Docker's name server is affected.
