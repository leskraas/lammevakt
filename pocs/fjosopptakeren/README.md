# Fjøsopptakeren

- **Idea**: the camera the farmer already has sends a picture every 5–10
  seconds by FTP; the farmer sees the latest picture and a timeline, and
  marks «Lam født nå».
- **Job**: 3 (trust the silence), and data for POC 2.
- **Borrows from**: Corlan's FTP pictures.
- **Verdict**: open, 2026-12-22.

## The receiver

Our own program in `receiver/`, for a machine that is always on (ADR 0002,
0004). So far it answers the app over HTTP; taking the camera's pictures by
FTP comes next. It needs [uv](https://docs.astral.sh/uv/).

Start it:

```bash
cd pocs/fjosopptakeren/receiver
cp settings.example.toml settings.toml   # git ignores the copy
chmod 600 settings.toml
# Fill in the key (openssl rand -hex 32 makes one) and a password per camera.
uv run --frozen python -m receiver settings.toml
```

It is ready when it logs `receiver ready http=127.0.0.1:8080`. With a missing
key, a missing password or a wrong account name it says what to fix and stops.

Ask it, with the key from the settings file in `$KEY`:

```bash
curl -H "Authorization: Bearer $KEY" http://127.0.0.1:8080/cameras/cam-1/newest
```

| Answer | Means |
| --- | --- |
| `200 {"camera": "cam-1", "picture": null}` | the camera has sent nothing yet |
| `404 {"error": "unknown camera"}` | no account has that name |
| `401 {"error": "key missing or wrong"}` | the same on every address |

Check it, from the repo root: `scripts/check-pocs.sh fjosopptakeren`.
