# Fjøsopptakeren

- **Idea**: the camera the farmer already has sends a picture every 5–10
  seconds by FTP; the farmer sees the latest picture and a timeline, and
  marks «Lam født nå».
- **Job**: 3 (trust the silence), and data for POC 2.
- **Borrows from**: Corlan's FTP pictures.
- **Verdict**: open, 2026-12-22.

## The receiver

Our own program in `receiver/`, for a machine that is always on (ADR 0002,
0004). It takes the camera's pictures by FTP, keeps them on its own disk and
answers the app over HTTP. **Not for the internet yet**: it still stores
whatever an account uploads, of any size. It needs [uv](https://docs.astral.sh/uv/).

Start it:

```bash
cd pocs/fjosopptakeren/receiver
cp settings.example.toml settings.toml   # git ignores the copy
chmod 600 settings.toml
# Fill in the key (openssl rand -hex 32 makes one) and a password per camera.
uv run --frozen python -m receiver settings.toml
```

It is ready when it logs `receiver ready ftp=127.0.0.1:2121
http=127.0.0.1:8080`. With a missing key, a missing password or a wrong account
name it says what to fix and stops.

Add a camera: one line under `[cameras]` in `settings.toml`, `cam-2 =
"<password>"`, and a restart. The account can only upload. The pictures and
their times are in the `data` folder, and stay there through a restart.

Send a test picture, with the camera's password in `$PASSWORD`:

```bash
curl -T test.jpg --user "cam-1:$PASSWORD" ftp://127.0.0.1:2121/
```

Ask it, with the key from the settings file in `$KEY`:

```bash
curl -H "Authorization: Bearer $KEY" http://127.0.0.1:8080/cameras/cam-1/newest
```

| Answer | Means |
| --- | --- |
| `200 {"camera": "cam-1", "picture": null}` | the camera has sent nothing yet |
| `200 {"camera": "cam-1", "picture": {"id": "…", "receivedAt": "2026-12-22T09:46:20.303Z"}}` | the picture received last; its bytes are at `/cameras/cam-1/pictures/<id>` |
| `404 {"error": "unknown picture"}` | this camera has no picture with that id |
| `404 {"error": "unknown camera"}` | no account has that name |
| `401 {"error": "key missing or wrong"}` | the same on every address |
| `500 {"error": "the pictures can't be read"}` | the disk or the index failed; the log says how |

Check it, from the repo root: `scripts/check-pocs.sh fjosopptakeren`.
