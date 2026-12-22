# usage: bash run.sh <checkout> <http port> <ftp port> <first passive port> <phase>...
E=$(cd "$(dirname "$0")" && pwd); . $E/launch.sh "$1" $2 $3 $4
echo "checkout at $(git -C "$1" rev-parse HEAD)"
echo "doctor: GET / without key -> $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:$PORT/)"
python3 "$E/drive.py" "${@:5}"
echo "--- receiver log (counted by line, times removed)"; cut -d' ' -f3- "$QA_DIR/log" | sed 's/127.0.0.1:[0-9]*/127.0.0.1:N/g' | sort | uniq -c
echo "--- secrets in the log: $(grep -cE "$KEY|$CAMPW" "$QA_DIR/log")"
kill $RPID; wait; rm -r "$QA_DIR"
