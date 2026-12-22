# The feature file's flows on the PR head. usage: bash guide-flows.sh <checkout>
E=$(cd "$(dirname "$0")" && pwd); . $E/launch.sh "$1" 18080 12121 21000
echo "checkout at $(git -C "$1" rev-parse HEAD)"
ftp() { curl -sv --disable-epsv --user cam-1:$CAMPW "$@" 2>&1 | grep -E '^< (226|227|421|450|452|550|500|552)' | sed 's/^/    /'; }
jpeg() { printf '\xff\xd8\xff\xda\x00\x02'; head -c "$1" /dev/zero; printf '\xff\xd9'; }
ask() { curl -s "http://127.0.0.1:$PORT$1" -H "Authorization: Bearer <redacted>"; }
state() { echo "    stored on disk: $(ls "$QA_DIR"/data/pictures/cam-1 | wc -l); log: $(grep 'not stored' "$QA_DIR/log" | tail -1 | cut -d' ' -f3-)"; }
jpeg 200000 > "$QA_DIR/a.jpg"
echo "good upload"; ftp -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/"
N=$(ask /cameras/cam-1/newest); echo "    newest: $N"
ID=$(echo "$N" | python3 -c 'import json,sys;print(json.load(sys.stdin)["picture"]["id"])')
ask /cameras/cam-1/pictures/$ID | cmp - "$QA_DIR/a.jpg" && echo "    picture bytes equal"
echo "upload into a folder"; ftp --ftp-create-dirs -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/2026-12-22/a.jpg"
echo "list"; ftp "ftp://127.0.0.1:$FTP_PORT/"
for c in "DELE a.jpg" "RNFR a.jpg" "APPE a.jpg" STOU "REST 3"; do echo "$c"; ftp -Q "$c" "ftp://127.0.0.1:$FTP_PORT/" | head -1; done
jpeg 4999992 > "$QA_DIR/max.jpg"; jpeg 4999993 > "$QA_DIR/big.jpg"; echo test > "$QA_DIR/test.txt"
for f in max.jpg big.jpg test.txt; do echo "$f"; ftp -T "$QA_DIR/$f" "ftp://127.0.0.1:$FTP_PORT/"; state; done
echo "cut off"; head -c 100000 "$QA_DIR/a.jpg" | ftp -T - "ftp://127.0.0.1:$FTP_PORT/a.jpg"; state
echo "above the top"; ftp --ftp-method nocwd --path-as-is -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/../a.jpg"; state
echo "61 in a minute (answers counted)"; for i in $(seq 61); do ftp -T "$QA_DIR/a.jpg" "ftp://127.0.0.1:$FTP_PORT/" | grep -E '< (226|450)'; done | sort | uniq -c; state
echo "STOR with no PASV first, 5 logins, then one ordinary upload from cam-1 and cam-2 (restart first, for a fresh minute)"
kill $RPID; wait; (cd $1/pocs/fjosopptakeren/receiver && exec uv run --frozen python -m receiver "$QA_DIR/settings.toml") 2>> "$QA_DIR/log" &
sleep 2; export RPID=$(pgrep -f "python.* -m receiver $QA_DIR" | tail -1)
python3 - <<'P'
import ftplib, io, os
def login(u="cam-1"):
    f=ftplib.FTP(); f.connect("127.0.0.1",int(os.environ["FTP_PORT"]),timeout=20); f.login(u,os.environ["CAMPW"]); return f
held=[login() for _ in range(5)]
print("   ",[f.sendcmd("STOR a.jpg")[:3] for f in held])
for u in ("cam-1","cam-2"):
    try: print("   ",u,login(u).storbinary("STOR a.jpg",io.BytesIO(b"\xff\xd8\xff\xda\x00\x02\xff\xd9")))
    except ftplib.all_errors as e: print("   ",u,e)
for f in held: f.close()
import time; time.sleep(0.5)
print("    after those logins close, cam-1", login().storbinary("STOR a.jpg",io.BytesIO(b"\xff\xd8\xff\xda\x00\x02\xff\xd9")))
P
echo "secrets in the log: $(grep -cE "$KEY|$CAMPW" "$QA_DIR/log")"; grep -c Traceback "$QA_DIR/log" | sed 's/^/tracebacks in the log: /'
kill $RPID; wait; rm -r "$QA_DIR"
