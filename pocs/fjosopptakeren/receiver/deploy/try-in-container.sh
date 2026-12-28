#!/usr/bin/env bash
# Follows README.md on a clean Ubuntu machine in a container, and drives it from
# a second container. Needs Docker. The host name ends in .local, so Caddy signs
# the certificate itself instead of asking Let's Encrypt.
#
# KEEP=1 leaves the machine running. EXTRA_CA=<file> is for a network that
# re-signs HTTPS: the machine then trusts that file too.
set -euo pipefail
cd "$(dirname "$0")/.."
name=fjos-try-$$ host=fjos.local settings=/etc/fjosopptakeren/settings.toml
tmp=$(mktemp -d)
cleanup() {
  [ -n "${KEEP:-}" ] && { echo "left running: container and network $name"; return; }
  docker rm -fv "$name" >/dev/null 2>&1 || true
  docker network rm "$name" >/dev/null 2>&1 || true
  rm -r "$tmp"
}
trap cleanup EXIT

machine() { docker exec -i ${EXTRA_CA:+-e PIP_CERT=/ca.crt -e SSL_CERT_FILE=/ca.crt} "$name" "$@"; }
outside() { docker run --rm --network "$name" -v "$tmp:/t:ro" fjos-try "$@"; }
# As the camera does: passive, and to the address the receiver gives out.
upload() { outside curl -sS -m 10 --disable-epsv --no-ftp-skip-pasv-ip -T /t/a.jpg --user "$1:$2" "ftp://$host/"; }
ask() { outside curl -sS -m 10 --cacert /t/root.crt -H "Authorization: Bearer $key" "https://$host$1"; }
newest() { ask "/cameras/$1/newest"; }
ok() { echo "ok   $*"; }
fail() { echo "FAIL $*" >&2; exit 1; }
within_a_minute() {   # <what should happen> <command that succeeds when it has>
  local start=$SECONDS what=$1
  shift
  until "$@" 2>/dev/null; do
    [ $((SECONDS - start)) -lt 60 ] || fail "not within a minute: $what"
    sleep 1
  done
  took=$((SECONDS - start))
}
taken_within_a_minute() {   # <what happened> <camera> <password>
  within_a_minute "$1: a picture from $2 is taken" upload "$2" "$3"
  ok "$1: a picture from $2 is taken after $took s"
}
again() {
  taken_within_a_minute "$1" cam-1 "$password"
  ask "$first" | cmp - "$tmp/a.jpg" || fail "$1: the earlier picture is gone"
  ok "$1: the earlier picture is still there"
}

docker build -q -t fjos-try - >/dev/null <<'EOF'
FROM ubuntu:24.04
RUN apt-get update -q && apt-get install -y -q systemd systemd-sysv dbus curl ca-certificates openssh-server python3
CMD ["/sbin/init"]
EOF
docker network create "$name" >/dev/null
docker run -d --name "$name" --network "$name" --network-alias "$host" --privileged \
  --tmpfs /run --tmpfs /run/lock ${EXTRA_CA:+-v "$EXTRA_CA:/ca.crt:ro"} fjos-try >/dev/null
started() { [[ $(machine systemctl is-system-running) =~ running|degraded ]]; }
within_a_minute "the clean machine starts" started

# The steps in README.md.
machine mkdir receiver
git ls-files -z . | tar --null -cT - | machine tar x --no-same-owner -C receiver
install() {   # with the app's address, or without
  machine receiver/deploy/install.sh "$host" "$@" > "$tmp/install.log" 2>&1 || { tail -20 "$tmp/install.log" >&2; fail "install.sh"; }
  tail -1 "$tmp/install.log" | grep -q "^FERDIG: " || fail "install.sh does not say that it is finished"
}
app=https://lammevakt.invalid   # nothing answers there: the pictures must come all the same
install "$app"

setting() { machine sed -n "s/^$1 = \"\([^\"]*\)\".*/\1/p" "$settings"; }
key=$(setting key) password=$(setting cam-1)
certificate() { machine cat /var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt > "$tmp/root.crt"; }
within_a_minute "Caddy makes its own certificate" certificate
{ printf '\xff\xd8\xff\xda\x00\x02'; head -c 200000 /dev/zero; printf '\xff\xd9'; } > "$tmp/a.jpg"
chmod -R a+rX "$tmp"

upload cam-1 "$password" || fail "a picture from outside, by host name"
first=/cameras/cam-1/pictures/$(newest cam-1 | sed 's/.*"id": "\([0-9a-f]*\)".*/\1/')
ask "$first" | cmp - "$tmp/a.jpg" || fail "the picture over HTTPS"
ok "a picture sent by FTP from outside comes back over HTTPS"

code=$(outside curl -s -m 10 -o /dev/null -w '%{http_code} %{redirect_url}' "http://$host/cameras/cam-1/newest")
[ "$code" = "308 https://$host/cameras/cam-1/newest" ] || fail "port 80 answered $code"
address=$(outside getent ahostsv4 "$host" | awk 'NR == 1 { print $1 }')
for file in kamera.html kamera.js kamera.css; do
  outside curl -sS -m 10 "http://$address/${file%.html}" | cmp - "receiver/$file" || fail "/${file%.html} at the address"
done
code=$(outside curl -s -m 10 -o /dev/null -w '%{http_code}' "http://$address/kamera/pass")
[ "$code" = 401 ] || fail "/kamera/pass at the address answered $code without a pass"
for path in /cameras/cam-1/newest /kamera/x; do
  code=$(outside curl -s -m 10 -o /dev/null -w '%{http_code} %{redirect_url}' "http://$address$path")
  [ "$code" = "308 https://$host$path" ] || fail "port 80 at the address answered $code for $path"
done
ok "port 80 only points to HTTPS, but for /kamera at the machine's address"
ports() {
  docker exec -d "$name" python3 -m http.server 9999   # something the owner never meant to show
  sleep 1
  for port in 22 21 443 50000; do   # 50000 answers "refused", as nothing listens there now
    outside bash -c "timeout 3 bash -c '</dev/tcp/$host/$port'; [ \$? != 124 ]" 2>/dev/null || fail "$1: port $port is closed"
  done
  for port in 8080 2019 9999 49999 50100; do
    outside bash -c "timeout 3 bash -c '</dev/tcp/$host/$port'; [ \$? = 124 ]" 2>/dev/null || fail "$1: port $port is open"
  done
  ok "$1: only SSH, FTP with its passive range, and 80 and 443 are open"
}
ports "installed"

# Before the restart: after it, Docker's own name server is gone from the container.
install
[ "$(setting key)" = "$key" ] || fail "a second install changed the key"
[ "$(setting app)" = "$app" ] || fail "a second install without the app's address lost it"
again "install.sh ran again"
machine sed -i '/^\[alerts\]/,/^minutes/d' "$settings"   # as from before the alerts
install
tail -1 "$tmp/install.log" | grep -q "IKKE slått på" || fail "install.sh is silent about the app's address"
install "$app"
newest cam-1 | grep -q '"alertMinutes": 10' || fail "the receiver does not say its limit"
again "an old settings file got the app's address"
machine timeout -s TERM 3 receiver/deploy/install.sh "$host" >/dev/null 2>&1 || true
again "install.sh was stopped on the way"
machine sh -c 'cp -r receiver broken; echo "raise SystemExit(1)" >> broken/receiver/ftp.py'
if machine broken/deploy/install.sh "$host" > "$tmp/install.log" 2>&1; then fail "install.sh says that a receiver that does not start is installed"; fi
tail -1 "$tmp/install.log" | grep -q "^IKKE FERDIG: " || fail "install.sh does not say that it is not finished"
again "a new version did not start"
{ machine lammevakt-inviter 2>&1 || true; } | grep -q "no invitation" || fail "lammevakt-inviter"
ok "lammevakt-inviter says that the app does not answer"

machine systemctl kill -s KILL fjosopptakeren
again "the receiver was killed"

machine systemctl kill -s KILL caddy
within_a_minute "Caddy was killed: the app gets an answer" newest cam-1 >/dev/null
ok "Caddy was killed: the app gets an answer after $took s"

machine systemctl kill -s STOP fjosopptakeren
code=$(outside curl -s -m 20 --cacert /t/root.crt -o /dev/null -w '%{http_code}' "https://$host/") || true
[ "$code" = 504 ] || fail "the receiver hangs: the app got $code"
machine systemctl kill -s CONT fjosopptakeren
ok "the receiver hangs: the app is told so, and does not wait for ever"

docker restart "$name" >/dev/null
again "the machine restarted"
ports "the machine restarted"

machine sh -c "sed -i '/^\[cameras\]/a cam-2 = \"first-password\"' $settings; systemctl restart fjosopptakeren"
taken_within_a_minute "an account was added" cam-2 first-password
machine sh -c "sed -i 's/^cam-2 = .*/cam-2 = \"second-password\"/' $settings; systemctl restart fjosopptakeren"
taken_within_a_minute "its password was changed" cam-2 second-password
status=0; upload cam-2 first-password 2>/dev/null || status=$?
[ $status = 67 ] || fail "the old password was not refused (curl $status)"   # 67: login denied
ok "the old password is refused"
