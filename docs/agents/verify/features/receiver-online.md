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
comes back over HTTPS, port 80 that only points to HTTPS, the ports that are open
and closed, `install.sh` run again, the receiver killed, Caddy killed, the
receiver hanging, the machine restarted, an account added and its password changed. The first `FAIL` stops it.

`KEEP=1` leaves the machine running to look around in: `docker exec -it <name>
bash`. Where HTTPS is re-signed (a cloud session's proxy), add
`EXTRA_CA=/root/.ccr/ca-bundle.crt`. If Docker is not running, `dockerd &` starts it.

## Reading the guide

It covers FTP, motion area and snapshot, marks each step `[manual]` (from the
FI9926P manual) or `[oss]` (our advice), says none is tried on this camera, and
never asks for the camera's own password. It asks for no memory card and no
video: **Recording** stays off.

## Gotchas

- `.local` makes Caddy sign the certificate itself. Let's Encrypt, Oracle's own
  firewall and the real camera are only met on the real machine.
- The firewall for IPv6 is only tried where the Docker host has IPv6.
- After a restart, names no longer resolve inside the container; only
  Docker's name server is affected.
