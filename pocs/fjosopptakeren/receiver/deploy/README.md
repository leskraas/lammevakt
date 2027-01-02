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
HOST=fjos.example.no
APP=https://lammevakt.example.no   # where the farmer opens Lammevakt, without a login to Vercel
git archive HEAD:pocs/fjosopptakeren/receiver | ssh ubuntu@$HOST 'rm -rf receiver && mkdir receiver && tar x -C receiver'
ssh -t ubuntu@$HOST sudo receiver/deploy/install.sh $HOST $APP
```

It installs the receiver as a service, Caddy for HTTPS and a firewall with the
ports above. It makes the app's key and the password for `cam-1`, and keeps them
in a file only you and the receiver can read:

```bash
ssh -t ubuntu@$HOST sudo cat /etc/fjosopptakeren/settings.toml
```

**The last line says how it went.** «FERDIG: …» is finished, and says whether alerts
are on. «IKKE FERDIG: …» is not: nothing is lost, and the same command can be run again.
It can be stopped at any moment, and the receiver that was there goes on taking
pictures until the new one is ready. If the new one does not answer, the old one
gets its place back.

The same lines update the receiver later. Settings and pictures are kept, and so
is `$APP`: leave it out, or give another to change it.

Then make the farm's first invitation. It prints a link that lets one person in, once:

```bash
ssh -t ubuntu@$HOST sudo lammevakt-inviter
```

### The lambings from Fødselsuret

Once Fødselsuret is shut (`MOVED_TO`, in [its README](../../../fodselsuret/README.md)), set `FODSELSURET_DATABASE_URL` in
Lammevakt's project in Vercel to the address of its database, put the app online again, and run:

```bash
ssh -t ubuntu@$HOST sudo lammevakt-hent-fodsler
```

It copies every lambing with its steps, and says how many there are on each side. Run it as often as you like: a
lambing somebody has changed in Lammevakt since is left as it is, and named. Nothing is changed in Fødselsuret.

### Looking for lambs

Only when both you and the farmer have said yes to sending pictures from the barn to Claude. Make a key in a workspace of its own with a spending
limit ([Claude Console](https://platform.claude.com/settings/keys)), and run:

```bash
ssh -t ubuntu@$HOST sudo lammevakt-modell
```

It asks for both yeses and for the key, which it doesn't show, and starts the receiver again. Run it once more to turn the looking off or change the key.
It costs at most `dollars_a_day` under `[look]`, 1 unless you change it. A lamb it finds is only noted until `LAMB_ALERTS` is `yes` in Vercel.

## 3. Check it from your own computer

```bash
# It asks for the password. --no-ftp-skip-pasv-ip: send to the address the receiver gives, as the camera does.
curl --disable-epsv --no-ftp-skip-pasv-ip -T test.jpg --user cam-1 ftp://$HOST/
curl -H "Authorization: Bearer $KEY" https://$HOST/cameras/cam-1/newest
```

The second gives the picture's `id` and time; `$KEY` is the key from the settings.
What the answers and the log's reasons mean is in [the POC's README](../../README.md).
Then the camera: [kameraoppsett.md](../../kameraoppsett.md).

### Alerts

When `cam-1` has sent no picture for `minutes`, 10 unless you change it, the
receiver has the app alert every phone with alerts on, and tells them again when
the pictures are back. It asks again until the app says that every phone knows:
every 30 seconds for an hour, then every 15 minutes. Both stand in the settings:

```toml
[alerts]
app = "https://lammevakt.example.no"
minutes = 10
```

The log says `alert asked for`, then `alert taken` or `alert not taken` and why.
To see whether the app takes alerts from this receiver, without alerting anyone, run
`install.sh` again and read its last line. The app then looks at its key pair and its database too.

| The last line, or the log | What to do |
| --- | --- |
| «Varsler er IKKE slått på», or `no alerts are sent` | Run `install.sh` with `$APP` |
| `another key than this receiver, or is older than its alerts` | `RECEIVER_KEY` in the app must be `key` in the settings. If it is, put the new app online |
| `can't send alerts now`, or `the app answered 503` | The app's own log says why: the key pair, the database, or a phone's push service |
| `no answer` | The app is down, or `app` is the wrong address |
| `the app shows another camera` | `CAMERA` in the app is another account. It is asked again every 15 minutes |

## 4. Camera accounts and passwords

```bash
ssh -t ubuntu@$HOST sudo nano /etc/fjosopptakeren/settings.toml
ssh ubuntu@$HOST 'sudo systemctl restart fjosopptakeren; sleep 5; systemctl is-active fjosopptakeren'
```

- **Add a camera**: one line under `[cameras]`, `cam-2 = "<password>"`.
  `openssl rand -hex 8` makes a password.
- **Change a password**: change it in the camera's line. The old one is refused
  from the restart on, so change it in the camera too.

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
