# Put the receiver online

For the owner, once per machine. It takes a small Ubuntu 24.04 machine that is
always on, from any provider: Oracle Cloud Always Free first (ADR 0002).
`fjos.example.no` stands for your host name. The camera only knows that name, so
the machine can be swapped without a visit to the farm.

## 1. Make the machine and its name

1. **The machine**: Ubuntu 24.04 with your SSH key. On Oracle: `VM.Standard.E2.1.Micro`
   or `VM.Standard.A1.Flex`, in your home region, with the boot volume set to
   200 GB, all that is free: 30 days of pictures are about 60 GB for each camera
   at one every 15 seconds (an estimate; [the camera guide](../../kameraoppsett.md#hvor-mye-data)
   has other intervals).
2. **Its address**: give it a public IPv4 address that stays (Oracle: a
   *reserved* public IP).
3. **The provider's firewall** (Oracle: the subnet's security list), open to
   everyone (`0.0.0.0/0`), and nothing more:

   | TCP port | For |
   | --- | --- |
   | 21 and 50000–50099 | the camera's FTP, and its passive range |
   | 443 | the app, over HTTPS |
   | 80 | the certificate, and `/kamera` at the machine's own address; everything else there is sent on to 443 |

   Port 22 (SSH) is yours: open it only to your own address if that is fixed.
4. **The name**: an A record from `fjos.example.no` to the address, with a short
   lifetime (300 seconds).

Oracle may take back a free machine it finds idle: processor, network and (on
A1) memory all under 20 % for 7 days
([its page](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm),
read 2026-12-22). This receiver is that small. If it happens, swap the machine (5).

## 2. Install the receiver

From the repo root on your own computer (the user is `ubuntu` on Oracle):

```bash
HOST=fjos.example.no APP=https://app.example.no   # APP: Lammevakt's own address, for the alerts
git archive HEAD:pocs/fjosopptakeren/receiver | ssh ubuntu@$HOST 'rm -rf receiver && mkdir receiver && tar x -C receiver'
ssh -t ubuntu@$HOST sudo receiver/deploy/install.sh $HOST $APP
```

It installs the receiver as a service, Caddy for HTTPS and a firewall with the
ports above. It makes the app's key and the password for `cam-1`, and keeps them
in a file only you and the receiver can read:

```bash
ssh -t ubuntu@$HOST sudo cat /etc/fjosopptakeren/settings.toml
```

The same three lines update the receiver later. Settings and pictures are kept, and
`$APP` can be left out once it is there. Without it no alerts are sent, and the
script says so. The app must answer there without a login to Vercel.

## 3. Check it from your own computer

```bash
# It asks for the password. --no-ftp-skip-pasv-ip: send to the address the receiver gives, as the camera does.
curl --disable-epsv --no-ftp-skip-pasv-ip -T test.jpg --user cam-1 ftp://$HOST/
curl -H "Authorization: Bearer $KEY" https://$HOST/cameras/cam-1/newest
```

The second gives the picture's `id` and time; `$KEY` is the key from the settings.
What the answers and the log's reasons mean is in [the POC's README](../../README.md).
Then the camera: [kameraoppsett.md](../../kameraoppsett.md).

## 4. Camera accounts and passwords

```bash
ssh -t ubuntu@$HOST sudo nano /etc/fjosopptakeren/settings.toml
ssh ubuntu@$HOST 'sudo systemctl restart fjosopptakeren; sleep 5; systemctl is-active fjosopptakeren'
```

- **Add a camera**: one line under `[cameras]`, `cam-2 = "<password>"`.
  `openssl rand -hex 8` makes a password.
- **Change a password**: change it in the camera's line. The old one is refused
  from the restart on, so change it in the camera too.
- **Change when the alert comes**: `minutes` under `[alerts]`, 10 from the start.

The last line must say `active`. If it does not, no camera's pictures are taken,
and the log (5) says which line to fix.

## 5. When something is wrong

- **The log**: `ssh ubuntu@$HOST sudo journalctl -u fjosopptakeren -n 50`.
- **The receiver or Caddy stops, or the machine restarts**: they start again by
  themselves.
- **The machine got a new address**: point the name at it, and wait until
  `getent ahostsv4 $HOST`, run on the machine, gives the new address. Then run
  `install.sh` again, and check it (3).
- **Swap the machine**: make the new one (1), but leave the name for now. Copy
  the settings and the pictures, and point the name at the new machine. Wait as
  above, install (2) and check it (3):

  ```bash
  ssh ubuntu@$OLD sudo systemctl stop fjosopptakeren
  ssh ubuntu@$OLD sudo tar c -C / etc/fjosopptakeren var/lib/fjosopptakeren | ssh ubuntu@$NEW sudo tar x -C /
  ssh-keygen -R $HOST   # once the name is moved, or ssh refuses the new machine
  ```

  The camera keeps its settings. What it sends in between is lost.

`try-in-container.sh` follows steps 2 to 4 on a clean Ubuntu in Docker. The swap
is not tried there.
