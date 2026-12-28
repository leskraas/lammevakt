#!/usr/bin/env bash
# Puts the receiver online on this Ubuntu machine, as README.md beside it says.
# Run it again to update the receiver, or after the machine got a new address:
# the settings and the pictures are kept. The app's address is needed once: without
# it here or in the settings, no alerts are sent.
set -euo pipefail
umask 022
cd "$(dirname "$0")/.."

stop() { echo "not installed: $*" >&2; exit 1; }
host=${1:-} farm_app=${2:-}
[[ $host =~ ^[A-Za-z0-9.-]+\.[A-Za-z][A-Za-z0-9-]*$ ]] || stop "usage: sudo $0 <host name> [the app's address], a name and not an address"
[[ -z $farm_app || $farm_app =~ ^https://[A-Za-z0-9.-]+/?$ ]] || stop "the app's address must be like https://app.example.no"
[ "$(id -u)" = 0 ] || stop "run it with sudo"
address=$(getent ahostsv4 "$host" | awk 'NR == 1 { print $1 }') || true
case $address in
  "") stop "$host has no IPv4 address yet: point it at this machine first" ;;
  127.*) stop "$host is this machine's own name in /etc/hosts: give the machine another name" ;;
esac

app=/opt/fjosopptakeren settings=/etc/fjosopptakeren/settings.toml
passive_first=50000 passive_last=50099 http_port=8080

export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q caddy iptables-persistent openssl python3-venv

# The program. Its packages come in the versions uv.lock names.
id fjosopptakeren &>/dev/null || useradd --system --home-dir /nonexistent --shell /usr/sbin/nologin fjosopptakeren
mkdir -p "$app" "${settings%/*}"
rm -rf "$app/receiver"
cp -r receiver pyproject.toml uv.lock "$app/"
python3 -m venv "$app/uv"
"$app/uv/bin/pip" install -q uv==0.11.32
"$app/uv/bin/uv" sync -q --frozen --project "$app" --python /usr/bin/python3

# The settings are written once, with a new key and a new password.
if [ ! -e "$settings" ]; then
  (
    umask 077
    cat > "$settings" <<EOF
key = "$(openssl rand -hex 32)"   # shared with the app
data = "/var/lib/fjosopptakeren/data"

[ftp]
host = "0.0.0.0"
port = 21
passive_address = ""   # install.sh fills it in from the host name
passive_ports = [$passive_first, $passive_last]   # install.sh opens these ports

[http]
host = "127.0.0.1"   # only Caddy, on this machine, reaches it
port = $http_port

# After this many minutes without a picture the app alerts the phones, and once more when they are back.
[alerts]
app = ""   # install.sh fills it in when it is given the app's address
minutes = 10

# One line per camera: its account name (small letters, digits, hyphens) and password.
[cameras]
cam-1 = "$(openssl rand -hex 8)"
EOF
  )
fi
sed -i "s/^passive_address = \"[^\"]*\"/passive_address = \"$address\"/" "$settings"
grep -q "^passive_address = \"$address\"" "$settings" || stop "write passive_address = \"$address\" under [ftp] in $settings, and run this again"
# Settings from before the alerts get their section. An address given here takes the place of the one there.
if ! grep -q '^\[alerts\]' "$settings"; then
  printf '\n# After this many minutes without a picture the app alerts the phones, and once more when they are back.\n[alerts]\napp = ""\nminutes = 10\n' >> "$settings"
fi
alerts='/^\[alerts\]/,/^\[[^a]/'
[ -z "$farm_app" ] || sed -i "$alerts s|^app = .*|app = \"${farm_app%/}\"|" "$settings"
farm_app=$(sed -n "$alerts s/^app = \"\([^\"][^\"]*\)\".*/\1/p" "$settings")
chown root:fjosopptakeren "$settings"
chmod 640 "$settings"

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
cd $app && exec $app/.venv/bin/python -B -m receiver.invite $settings "\$@"
EOF
chmod 755 /usr/local/sbin/lammevakt-inviter

cp deploy/fjosopptakeren.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable fjosopptakeren caddy
systemctl restart fjosopptakeren caddy
for _ in $(seq 40); do
  if (exec 3<>/dev/tcp/127.0.0.1/21) 2>/dev/null; then
    echo "The receiver is running. The key and the passwords are in $settings"
    echo "The camera is told to send its pictures to $address, the address of $host."
    echo "The page that finds the camera from the farmer's phone is http://$address/kamera"
    if [ -n "$farm_app" ]; then echo "Alerts go out through the app at $farm_app"; else
      echo "NO ALERTS ARE SENT: the app's address is missing. Run: sudo $0 $host https://<the app>"; fi
    echo "Is that not this machine's public address? Wait until the name gives it, and run this again."
    exit 0
  fi
  sleep 0.5
done
journalctl -u fjosopptakeren -n 5 --no-pager >&2
stop "the receiver does not answer; its log is above"
