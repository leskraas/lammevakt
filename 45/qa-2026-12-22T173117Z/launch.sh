# Launch as docs/agents/verify/README.md says (made-up secrets). usage: . launch.sh <checkout> <http port> <ftp port> <first passive port>
export QA_DIR=$(mktemp -d) PORT=$2 FTP_PORT=$3 KEY=qa-key CAMPW=qa-pass""word PYTHONDONTWRITEBYTECODE=1
cat > "$QA_DIR/settings.toml" <<T
key = "$KEY"
data = "$QA_DIR/data"
[http]
port = $PORT
[ftp]
port = $FTP_PORT
passive_address = "127.0.0.1"
passive_ports = [$4, $(($4+99))]
[cameras]
cam-1 = "$CAMPW"
cam-2 = "$CAMPW"
T
(cd $1/pocs/fjosopptakeren/receiver && exec uv run --frozen python -m receiver "$QA_DIR/settings.toml") 2> "$QA_DIR/log" &
until grep -q "receiver ready" "$QA_DIR/log"; do sleep 0.2; done
export RPID=$(pgrep -f "python.* -m receiver $QA_DIR" | tail -1)
