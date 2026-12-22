# Verifying lammevakt

What runs today is the receiver of `pocs/fjosopptakeren`, with no screen.
Drive it over FTP and HTTP: [features/receiver.md](features/receiver.md). The first
page adds how to drive it on a phone viewport with Playwright.

## Launch

Needs `uv`. From the repo root, with made-up secrets and a free port:

```bash
export QA_DIR=$(mktemp -d) PORT=18080 FTP_PORT=12121 KEY=qa-key
cat > "$QA_DIR/settings.toml" <<EOF
key = "$KEY"
data = "$QA_DIR/data"
[http]
port = $PORT
[ftp]
port = $FTP_PORT
passive_address = "127.0.0.1"
passive_ports = [21000, 21099]
[cameras]
cam-1 = "qa-password"
cam-2 = "qa-password"
EOF
(cd pocs/fjosopptakeren/receiver && exec uv run --frozen python -m receiver "$QA_DIR/settings.toml") 2> "$QA_DIR/log" &
until grep -q "receiver ready" "$QA_DIR/log"; do sleep 0.2; done
```

If the loop does not end, `$QA_DIR/log` says why the receiver did not start.

## Doctor

`git status --short --branch` shows the branch under test, and
`curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$PORT/"` prints
`401`.

## Evidence

The `curl -i` answers and `$QA_DIR/log`, copied to the evidence folder.
Never use the farm's camera, a real key or production: upload generated
sample images to a local receiver.

## Budgets

None yet: there is no page to measure.

## Cleanup

`kill $!` in the shell that launched it, then `rm -r "$QA_DIR"`.
