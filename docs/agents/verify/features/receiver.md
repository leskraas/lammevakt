# The receiver answers the app

## Sub-features

- The newest picture of a camera; today always "nothing sent yet".
- An unknown camera gets its own answer.
- Nothing without the app's key.
- The receiver does not start with wrong settings.

## How to get to it

Launch it as [the guide](../README.md) says. The app's only address so far is
`GET /cameras/<camera>/newest`.

## Driving it over HTTP

```bash
ask() { curl -si "http://127.0.0.1:$PORT$1" "${@:2}"; }
ask /cameras/cam-1/newest -H "Authorization: Bearer $KEY"   # 200 {"camera": "cam-1", "picture": null}
ask /cameras/cam-9/newest -H "Authorization: Bearer $KEY"   # 404 {"error": "unknown camera"}
for path in / /cameras/cam-1/newest /cameras/cam-9/newest; do
  ask $path; ask $path -H "Authorization: Bearer wrong"     # the same 401 every time
done
```

Wrong settings: change one thing in a copy of the settings file and start the
receiver with it. It exits with code 1 and one line, `receiver not started:
<what is wrong>`, for a missing or empty `key`, an account with an empty
password, and an account name such as `Cam_1` or `"cam/1"`. The line never
holds the key or a password.

## Gotchas

- An account is named by its place under `[cameras]`, or by the line in the
  file, never by its name: that is the password when someone swaps the two.
- `Date` is the only header that differs between two `401` answers.
