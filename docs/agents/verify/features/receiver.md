# The receiver takes pictures and answers the app

## Sub-features

- A camera's account uploads by FTP, and can do nothing else.
- The newest picture of a camera and its time, or "nothing sent yet".
- The picture itself, at its own address, only under its own camera.
- A restart keeps every picture and account.
- An unknown camera gets its own answer.
- Nothing without the app's key.
- The receiver does not start with wrong settings.

## How to get to it

Launch it as [the guide](../README.md) says. The app's addresses are
`GET /cameras/<camera>/newest` and `GET /cameras/<camera>/pictures/<id>`.

## Driving it over FTP

```bash
ftp() { curl -sv --disable-epsv --user cam-1:qa-password "$@" 2>&1 | grep '^[<>]'; }
head -c 200000 /dev/urandom > "$QA_DIR/a.jpg"               # stored as it is: nothing checks it yet
ftp -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/"         # 227 with the settings' address and port, then 226
ftp --ftp-create-dirs -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/2026-12-22/a.jpg"   # 226, no such folder on disk
ftp "ftp://127.0.0.1:$FTP_PORT/"                            # 550, as for a download
for command in "DELE a.jpg" "RNFR a.jpg" "APPE a.jpg" STOU "REST 3"; do
  ftp -Q "$command" "ftp://127.0.0.1:$FTP_PORT/"            # 550, or 500 for the last three
done
```

After an upload `newest` gives `{"id": "...", "receivedAt": "...Z"}`, and
`curl -s -H "Authorization: Bearer $KEY"
"http://127.0.0.1:$PORT/cameras/cam-1/pictures/<id>" | cmp - "$QA_DIR/a.jpg"`
prints nothing. The same id under `cam-2` is `404 {"error": "unknown picture"}`.
Restart test: `pkill -9 -f "receiver ${QA_DIR:?}"` right after a `226`, then the
guide's last two lines again.

## Driving it over HTTP

```bash
ask() { curl -si "http://127.0.0.1:$PORT$1" "${@:2}"; }
ask /cameras/cam-1/newest -H "Authorization: Bearer $KEY"   # 200 {"camera": "cam-1", "picture": null} before any upload
ask /cameras/cam-9/newest -H "Authorization: Bearer $KEY"   # 404 {"error": "unknown camera"}
for path in / /cameras/cam-1/newest /cameras/cam-9/newest; do
  ask $path; ask $path -H "Authorization: Bearer wrong"     # the same 401 every time
done
```

Wrong settings: change one thing in a copy of the settings file and start the
receiver with it. It exits with code 1 and one line, `receiver not started:
<what is wrong>`, for a missing or empty `key`, an account with an empty
password, an account name such as `Cam_1`, `"cam/1"` or `anonymous`, a `passive_address`
that is not an IPv4 address, and `passive_ports` that are not `[first, last]`. The line never
holds the key or a password.

## Gotchas

- An account is named by its place under `[cameras]`, or by the line in the
  file, never by its name: that is the password when someone swaps the two.
- `Date` is the only header that differs between two `401` answers.
