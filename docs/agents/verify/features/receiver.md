# The receiver takes pictures and answers the app

## Sub-features

- A camera's account uploads by FTP, and can do nothing else.
- The newest picture of a camera and its time, or "nothing sent yet".
- The last day of a camera: the first picture of each ten minutes, and each gap over 10 minutes.
- Ten minutes of a camera: every picture in them, in the order received, and the one before, when it is from the last 24 hours, and the one after.
- The last 8 days of a camera: the time and bytes of each picture ([numbers.md](numbers.md)).
- How far a camera has come: its last login, last wrong password and last file not stored, and what the camera needs to log in.
- The picture itself, at its own address, only under its own camera.
- Active mode (`PORT`) works too, and a login goes on when an older one ends.
- A restart keeps every picture and account.
- An upload that is cut off, not a JPEG, too big, one too many (in a
  minute or at once) or aimed outside its folder is not stored, and the log says why.
- An unknown camera gets its own answer.
- Counts wrong farm codes: the tenth within 10 minutes, and every try for 10 minutes after it, is refused. Only an app from before #201 asks.
- Keeps the app's list of who is in, as hashes, and answers for one of them ([access.md](access.md)).
- Notices that no picture has come for 10 minutes, and that they are back, and asks the app to tell the phones ([alerts.md](alerts.md)).
- Gives the app a pass for 15 minutes, which opens the upload account and its logins, and nothing else.
- Nothing without the app's key or a pass, but for the page that finds the camera ([camera-page.md](camera-page.md)).
- The receiver does not start with wrong settings.

## How to get to it

Launch it as [the guide](../README.md) says. The app's addresses are
`GET /cameras/<camera>/newest`, `GET /cameras/<camera>/day`, `GET /cameras/<camera>/week` ([numbers.md](numbers.md)),
`GET /cameras/<camera>/setup`, `GET /cameras/<camera>/ten-minutes/<YYYY-MM-DDTHH:M0Z>`, `GET /cameras/<camera>/pictures/<id>`, `POST /cameras/<camera>/pass`, `PUT /access`, `POST /access`, `GET /alerts`, `POST /code/right` and
`POST /code/wrong`. With a pass and not the key: `GET /kamera/pass`.

## Driving it over FTP

```bash
ftp() { curl -sv --disable-epsv --user cam-1:qa-password "$@" 2>&1 | grep '^[<>]'; }
jpeg() { printf '\xff\xd8\xff\xda\x00\x02'; head -c "$1" /dev/zero; printf '\xff\xd9'; }   # the parts of a JPEG
jpeg 200000 > "$QA_DIR/a.jpg"
ftp -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/"         # 227 with the settings' address and port, then 226
ftp --ftp-create-dirs -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/2026-12-22/a.jpg"   # 226, no such folder on disk
ftp "ftp://127.0.0.1:$FTP_PORT/"                            # 550, as for a download
for command in "DELE a.jpg" "RNFR a.jpg" "APPE a.jpg" STOU "REST 3"; do
  ftp -Q "$command" "ftp://127.0.0.1:$FTP_PORT/"            # 550, or 500 for the last three
done
```

After an upload `newest` gives `{"id": "...", "receivedAt": "...Z", "isFirst": true}` for the camera's first ever, and
`curl -s -H "Authorization: Bearer $KEY"
"http://127.0.0.1:$PORT/cameras/cam-1/pictures/<id>" | cmp - "$QA_DIR/a.jpg"`
prints nothing. The same id under `cam-2` is `404 {"error": "unknown picture"}`.
Restart test: `pkill -9 -f "receiver ${QA_DIR:?}"` right after a `226`, then the
guide's last two lines again.

Active mode, with logins that overlap: each line ends in `226`, within a second.

```bash
python3 - "$FTP_PORT" <<'EOF'
import ftplib, io, sys, time
def camera(name):
    ftp = ftplib.FTP(); ftp.connect("127.0.0.1", int(sys.argv[1]), timeout=8)
    ftp.login(name, "qa-password"); ftp.set_pasv(False); return ftp
def upload(ftp): return ftp.storbinary("STOR a.jpg", io.BytesIO(b"\xff\xd8\xff\xda\x00\x02\xff\xd9"))[:3]
for ending in ("close", "quit"):
    for name in ("cam-1", "cam-2"):
        old = camera("cam-1"); upload(old); new = camera(name)
        getattr(old, ending)(); time.sleep(0.2)
        print(ending, name, upload(new))
EOF
```

## What it does not store

`newest` stays as it was, `ls "$QA_DIR"/data/pictures/cam-1 | wc -l` too, and
`grep "not stored" "$QA_DIR/log"` has one more line, after each upload marked with
a `reason`:

```bash
jpeg 4999992 > "$QA_DIR/max.jpg"; jpeg 4999993 > "$QA_DIR/big.jpg"; echo test > "$QA_DIR/test.txt"
ftp -T "$QA_DIR/max.jpg" "ftp://127.0.0.1:$FTP_PORT/"       # 226 and stored: exactly 5,000,000 bytes
ftp -T "$QA_DIR/big.jpg" "ftp://127.0.0.1:$FTP_PORT/"       # 552, reason=over 5 MB
ftp -T "$QA_DIR/test.txt" "ftp://127.0.0.1:$FTP_PORT/"      # 226, reason=not a whole JPEG
head -c 100000 "$QA_DIR/a.jpg" | ftp -T - "ftp://127.0.0.1:$FTP_PORT/a.jpg"   # 226, reason=not a whole JPEG
ftp --ftp-method nocwd --path-as-is -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/../a.jpg"   # 550, reason=outside its own folder
for i in $(seq 61); do ftp -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/" | grep -E '< (226|450)'; done   # ends in 450
```

- The 61st in 60 seconds is `reason=more than 60 files in a minute`; the
  uploads before the loop count too, so `450` may come sooner. `cam-2` still
  gets `226`.
- At once: log in as `cam-1` 50 times with `ftplib`, and in each send 4.9 MB
  with `transfercmd("STOR a.jpg")` without closing it. The first 5 are taken,
  the rest get `450`, `reason=more than 5 uploads at once`. `VmRSS` in
  `/proc/<pid>/status` of the receiver's Python stays under 100 MB. `cam-2` gets
  `226`, and so does `cam-1` once one of the 5 is closed.
- Quiet, reset or a lost login needs a client that stops half way: Python's
  `ftplib` with `transfercmd`, as `test_11` in `receiver/tests/` does. A quiet
  upload is given up after 1–2 minutes with `421`.
- `could not be saved`: `mv "$QA_DIR"/data/pictures/cam-1{,-away}`, upload,
  expect `452`, and move it back.
- `grep -E "$KEY|qa-password" "$QA_DIR/log"` finds nothing.

## Driving it over HTTP

```bash
ask() { curl -si "http://127.0.0.1:$PORT$1" "${@:2}"; }
ask /cameras/cam-1/newest -H "Authorization: Bearer $KEY"   # 200 {"camera": "cam-1", "picture": null} before any upload
ask /cameras/cam-1/day -H "Authorization: Bearer $KEY"      # 200, "before": false, "pictures": [] and "gaps": [] before any upload; "now" is its clock
ask /cameras/cam-1/ten-minutes/2027-04-07T00:20Z -H "Authorization: Bearer $KEY"   # 200, "pictures": [], "before": null and "after": null before any upload
ask /cameras/cam-1/ten-minutes/2027-04-07T00:25Z -H "Authorization: Bearer $KEY"   # 404 {"error": "unknown address"}: not ten minutes
ask /cameras/cam-9/newest -H "Authorization: Bearer $KEY"   # 404 {"error": "unknown camera"}
for path in / /cameras/cam-1/newest /cameras/cam-1/day /cameras/cam-1/week /cameras/cam-1/setup /cameras/cam-9/newest; do
  ask $path; ask $path -H "Authorization: Bearer wrong"     # the same 401 every time
done
```

How far the camera has come, on a receiver that has just started:

```bash
setup() { curl -s -H "Authorization: Bearer $KEY" "http://127.0.0.1:$PORT/cameras/${1:-cam-1}/setup"; echo; }
login() { curl -s --user "$1" "ftp://127.0.0.1:$FTP_PORT/" -Q PWD > "$QA_DIR/out"; sleep 0.2; }
setup                          # "ftp" with port 12121, user cam-1 and password qa-password; the other three null
login cam-9:tried-password     # refused after 3 seconds, as every wrong login is
setup                          # as before
login cam-1:tried-password; setup            # "wrongPasswordAt" is now, in UTC
login cam-1:qa-password; setup               # "loggedInAt" too
echo test > "$QA_DIR/test.txt"
ftp -T "$QA_DIR/test.txt" "ftp://127.0.0.1:$FTP_PORT/"; setup   # "notStored": {"at": now, "reason": "not a whole JPEG"}
setup cam-2                    # its own user, and three null
{ cat "$QA_DIR/log"; setup; } | grep -c tried-password; grep -rl tried-password "$QA_DIR/data"   # 0, and no file
```

A pass, with `$PASS` from the `curl` in [camera-page.md](camera-page.md): `/kamera/pass` gives 200 with it, and 401 with the key;
every other address gives 401 with it; and `grep -c "$PASS" "$QA_DIR/log"` prints 0.

The list of who is in, and the limit for the alerts:

```bash
hash=$(printf %s made-up | sha256sum | cut -c1-64)
ask /access -X PUT -H "Authorization: Bearer $KEY" -d "{\"number\": 1000, \"accesses\": {\"$hash\": 7}}"   # {"number": 1000}. An older number changes nothing, and the answer has the one it keeps
ask /access -X POST -H "Authorization: Bearer $KEY" -d "{\"hash\": \"$hash\"}"                          # {"access": 7}, and {"access": null} for a hash it doesn't know
ask /access -X PUT -H "Authorization: Bearer $KEY" -d '[]'                                             # 400 {"error": "not a list"}
ask /alerts -H "Authorization: Bearer $KEY"                                                              # {"minutes": 10}
```

Do this on a receiver without an app: the made-up list takes the place of the app's own.

The count of farm codes. It needs a receiver that has just started, since only a restart or 10 minutes forgets it:

```bash
code() { echo "$(curl -s -X POST -H "Authorization: Bearer $KEY" "http://127.0.0.1:$PORT/code/$1")"; }   # one write, so 20 at once don't mix their lines
ask /code/right -X POST                                     # 401
code right                                                  # {"answer": "in", "until": null}
export -f code; seq 20 | xargs -P 20 -I{} bash -c 'code wrong' | sort | uniq -c   # 9 × "wrong", 11 × "refused" with the same "until"
code right                                                  # "refused" too
```

Wrong settings: change one thing in a copy of the settings file and start the
receiver with it. It exits with code 1 and one line, `receiver not started:
<what is wrong>`, for a missing or empty `key`, an account with an empty
password, an account name such as `Cam_1`, `"cam/1"` or `anonymous`, a `passive_address`
that is not an IPv4 address, `passive_ports` that are not `[first, last]`, and an `app` under `[alerts]` that is no address. The line never
holds the key or a password.

## Gotchas

- An account is named by its place under `[cameras]`, or by the line in the
  file, never by its name: that is the password when someone swaps the two.
- `Date` is the only header that differs between two `401` answers.
