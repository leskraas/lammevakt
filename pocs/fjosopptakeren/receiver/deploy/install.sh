#!/usr/bin/env bash
# Puts the receiver online on this Ubuntu machine, as README.md beside it says.
# Run it again to update the receiver, or after the machine got a new address:
# the settings and the pictures are kept. It can be stopped at any moment and run
# again: until the new receiver is ready the old one goes on taking pictures.
#
#   sudo receiver/deploy/install.sh <host name> [<the app's address>]
#
# The app's address, https://..., is where alerts and invitations go through. It is
# kept in the settings, so it is only needed the first time.
set -euo pipefail
umask 022
cd "$(dirname "$0")/.."

stop() { why=$*; exit 1; }
why="" is_done="" log=""
# The last line says how it went, in the owner's language, whatever happened.
ended() {
  local status=$?
  trap '' INT TERM HUP
  [ -n "$is_done" ] && return
  exec >&4 2>&4
  if [ -n "$log" ] && [ -s "$log" ]; then tail -n 20 "$log" || true; fi
  [ -z "$why" ] || echo "not installed: $why" || true
  echo "IKKE FERDIG: Mottakeren er ikke oppdatert. Bildene og innstillingene er ikke slettet. Kjør den samme kommandoen en gang til." || true
  exit $((status ? status : 1))
}
exec 3>&1 4>&2
trap ended EXIT
trap 'why="it was stopped"; exit 130' INT TERM HUP

host=${1:-} alerts_app=${2:-}
[[ $host =~ ^[A-Za-z0-9.-]+\.[A-Za-z][A-Za-z0-9-]*$ ]] || stop "usage: sudo $0 <host name> [https://<the app's address>], a name and not an address"
alerts_app=${alerts_app%/}
[[ -z $alerts_app || $alerts_app =~ ^https://[A-Za-z0-9.-]+\.[A-Za-z][A-Za-z0-9-]*(:[0-9]+)?$ ]] || stop "the app's address must be https:// and its name, and nothing after it"
[ "$(id -u)" = 0 ] || stop "run it with sudo"
address=$(getent ahostsv4 "$host" | awk 'NR == 1 { print $1 }') || true
case $address in
  "") stop "$host has no IPv4 address yet: point it at this machine first" ;;
  127.*) stop "$host is this machine's own name in /etc/hosts: give the machine another name" ;;
esac

app=/opt/fjosopptakeren settings=/etc/fjosopptakeren/settings.toml
passive_first=50000 passive_last=50099 http_port=8080

export DEBIAN_FRONTEND=noninteractive PIP_DISABLE_PIP_VERSION_CHECK=1
dpkg --configure -a   # when the last run was stopped in the middle of a package
apt-get update -q
apt-get install -y -q caddy iptables-persistent openssl python3-venv

# The program, beside the one that runs. Its packages come in the versions uv.lock names.
id fjosopptakeren &>/dev/null || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin fjosopptakeren
mkdir -p "$app" "${settings%/*}"
before=$(readlink "$app/now" || true)
for left in "$app"/version.*; do   # from a run that was stopped
  [ "${left##*/}" = "$before" ] || rm -rf "$left"
done
new=$(mktemp -d "$app/version.XXXXXX")
chmod 755 "$new"
cp -r receiver deploy pyproject.toml uv.lock "$new/"
python3 -m venv --clear "$app/uv"
"$app/uv/bin/pip" install -q uv==0.11.32
"$app/uv/bin/uv" sync -q --frozen --project "$new" --python /usr/bin/python3
python=$new/.venv/bin/python

# The settings are written once, with a new key and a new password.
if [ ! -e "$settings" ]; then
  (
    umask 077
    cat > "$settings.first" <<EOF
key = "$(openssl rand -hex 32)"   # shared with the app
data = "/var/lib/fjosopptakeren/data"

[ftp]
host = "0.0.0.0"
port = 21
passive_address = "$address"   # install.sh fills it in from the host name
passive_ports = [$passive_first, $passive_last]   # install.sh opens these ports

# After this many minutes without a picture the app alerts the phones, and once more when they are back.
[alerts]
# app = "https://..."   # install.sh fills it in when it is given the app's address
minutes = 10

[http]
host = "127.0.0.1"   # only Caddy, on this machine, reaches it
port = $http_port

# One line per camera: its account name (small letters, digits, hyphens) and password.
[cameras]
cam-1 = "$(openssl rand -hex 8)"
EOF
    mv "$settings.first" "$settings"
  )
fi
alerts_app=$("$python" -B "$new/deploy/fill_in.py" "$settings" "$address" "$alerts_app") || stop "the line above says what to fix in $settings"

# From here it takes a few seconds, and is not stopped half done: neither by Ctrl-C nor by a connection that is lost.
log=$(mktemp)
trap '' INT TERM HUP
echo "Bytter til den nye mottakeren. Vent litt."
exec >"$log" 2>&1

# HTTPS for the app: Caddy gets the certificate, renews it, and sends port 80 to 443. Only the page that finds the
# camera is on plain HTTP, at the address and not the name, which a phone may turn into HTTPS (ADR 0007).
cat > /etc/caddy/Caddyfile <<EOF
{
	servers {
		protocols h1 h2
	}
}
(receiver) {
	reverse_proxy 127.0.0.1:$http_port {
		transport http {
			response_header_timeout 10s
		}
	}
}
$host {
	import receiver
}
http://$address {
	@kamera path /kamera /kamera.js /kamera.css /kamera/pass
	handle @kamera {
		import receiver
	}
	handle {
		redir https://$host{uri} 308
	}
}
EOF
# Ubuntu's own service does not start Caddy again when it dies.
mkdir -p /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/restart.conf <<EOF
[Unit]
StartLimitIntervalSec=0
[Service]
Restart=always
RestartSec=5
EOF

# The firewall. Our rules come first, since Oracle's own end by refusing the rest.
# SSH listens where sshd's settings say, or where systemd's socket for it says.
mkdir -p /run/sshd   # sshd -T wants it
ssh=$({
  /usr/sbin/sshd -T | awk '$1 == "port" { print $2 }'
  systemctl show ssh.socket -p Listen | sed -nE 's/.*:([0-9]+) \(Stream\).*/\1/p'
} 2>/dev/null | sort -u | paste -sd,) || true
for tables in iptables ip6tables; do
  $tables -N FJOSOPPTAKEREN 2>/dev/null || $tables -F FJOSOPPTAKEREN
  allow() { $tables -A FJOSOPPTAKEREN "$@" -j ACCEPT; }
  allow -m conntrack --ctstate ESTABLISHED,RELATED
  allow -i lo
  if [ $tables = iptables ]; then allow -p icmp; else
    allow -p ipv6-icmp
    # The machine's own IPv6 address comes from its local network (DHCPv6), never from the internet.
    allow -p udp -s fe80::/10 --sport 547 -d fe80::/10 --dport 546
  fi
  allow -p tcp -m multiport --dports "${ssh:-22},21,80,443,$passive_first:$passive_last"
  $tables -A FJOSOPPTAKEREN -j DROP
  $tables -D INPUT -j FJOSOPPTAKEREN 2>/dev/null || true
  $tables -I INPUT -j FJOSOPPTAKEREN
done
netfilter-persistent save

# The owner's way in when every phone is lost: sudo lammevakt-inviter
cat > /usr/local/sbin/lammevakt-inviter <<EOF
#!/bin/sh
cd $app/now && exec .venv/bin/python -B -m receiver.invite $settings "\$@"
EOF
chmod 755 /usr/local/sbin/lammevakt-inviter

# Copies the lambings from Fødselsuret, as often as wanted: sudo lammevakt-hent-fodsler
cat > /usr/local/sbin/lammevakt-hent-fodsler <<EOF
#!/bin/sh
cd $app/now && exec .venv/bin/python -B -m receiver.births $settings "\$@"
EOF
chmod 755 /usr/local/sbin/lammevakt-hent-fodsler

# Turns the looking for lambs on or off, with the model's key: sudo lammevakt-modell
cat > /usr/local/sbin/lammevakt-modell <<EOF
#!/bin/sh
cd $app/now && .venv/bin/python -B -m receiver.model $settings && systemctl restart fjosopptakeren
EOF
chmod 755 /usr/local/sbin/lammevakt-modell

# The new receiver takes the old one's place in one step, and gives it back when it does not take pictures.
unit=/etc/systemd/system/fjosopptakeren.service
[ ! -e "$unit" ] || cp "$unit" "$log.unit"
point() { ln -sfn "$1" "$app/now.new" && mv -T "$app/now.new" "$app/now"; }
restart() {
  systemctl daemon-reload
  systemctl restart fjosopptakeren
  for _ in $(seq 40); do
    if (exec 5<>/dev/tcp/127.0.0.1/21) 2>/dev/null && (exec 5<>"/dev/tcp/127.0.0.1/$http_port") 2>/dev/null; then return 0; fi
    sleep 0.5
  done
  return 1
}
cp deploy/fjosopptakeren.service "$unit"
point "${new##*/}"
systemctl enable fjosopptakeren caddy
if ! restart; then
  journalctl -u fjosopptakeren -n 5 --no-pager || true
  if [ -e "$log.unit" ]; then
    cp "$log.unit" "$unit"
    if [ -n "$before" ]; then point "$before"; fi
    restart && stop "the new receiver does not answer; its log is above. The one from before runs again"
  fi
  stop "the receiver does not answer; its log is above"
fi
systemctl restart caddy

# What earlier versions left. Never the settings, and never /var/lib, where the pictures are.
for left in "$app"/version.*; do
  [ "$left" = "$new" ] || rm -rf "$left"
done
rm -rf "$app/receiver" "$app/.venv" "$app/pyproject.toml" "$app/uv.lock"

# Whether an alert would get through. It sends none.
faulty=""
if [ -n "$alerts_app" ]; then faulty=$(cd "$new" && "$python" -B -m receiver.app "$settings" 2>&1) || faulty=${faulty:-it gave no answer}; fi

is_done=yes
exec >&3 2>&4
rm -f "$log" "$log.unit"
{
  echo "The key and the passwords are in $settings"
  echo "The camera is told to send its pictures to $address, the address of $host."
  echo "The page that finds the camera from the farmer's phone is http://$address/kamera"
  echo "Is that not this machine's public address? Wait until the name gives it, and run this again."
  if [ -z "$alerts_app" ]; then
    echo "FERDIG: Mottakeren er oppdatert og tar imot bilder. Varsler er IKKE slått på: Kjør kommandoen igjen med adressen til Lammevakt til slutt."
  elif [ -n "$faulty" ]; then
    echo "FERDIG: Mottakeren er oppdatert og tar imot bilder. Men Lammevakt på $alerts_app tar IKKE imot varsler nå ($faulty). Mottakeren prøver igjen selv."
  else
    echo "FERDIG: Mottakeren er oppdatert, tar imot bilder og varsler gjennom $alerts_app."
  fi
} || true
exit 0
