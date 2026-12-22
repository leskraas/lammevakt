set -u
R=/tmp/claude-0/s/677312586247/scratchpad/run
E=$R/evidence/38-qa; WT=$R/wt/38-qa
export QA_DIR=$(mktemp -d) PORT=$2 FTP_PORT=$3 KEY=qa-key
cat > "$QA_DIR/settings.toml" <<S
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
S
cd $WT/pocs/fjosopptakeren/receiver
.venv/bin/python -m receiver "$QA_DIR/settings.toml" 2> "$QA_DIR/log" &
export RPID=$!
until grep -q "receiver ready" "$QA_DIR/log"; do sleep 0.2; kill -0 $RPID || { cat "$QA_DIR/log"; exit 1; }; done
{
echo "head $(git -C $WT rev-parse HEAD)"
echo "doctor: HTTP without key -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/)"
python3 $R/qa38-drive/drive.py $1 $E
echo "exit $?"
echo "--- receiver log"; cat "$QA_DIR/log"
echo "--- grep for key or password in log (expect 0):  $(grep -cE "$KEY|qa-password" "$QA_DIR/log")"
} > $E/$4.txt 2>&1
kill $RPID; wait $RPID 2>/dev/null
rm -r "$QA_DIR"
cat $E/$4.txt
