# The verify guide's commands, run without network and without a key.
S=/tmp/claude-0/s/792851071792/scratchpad; Q=$S/qa79; W=$S/wt/79-qa
export QA_DIR=$Q/data; rm -rf "$QA_DIR"; mkdir -p "$QA_DIR/pictures"
echo "picture,kind,clip,order,part,lamb,posture,pawing" > "$QA_DIR/answers.csv"
for i in $(seq 340); do
  printf '\377\330\377\331' > "$QA_DIR/pictures/$i.jpg"
  [ "$i" -le 30 ] && row="ewe with lamb,1,$i,judge,yes,lying,no" || row="calm ewe,2,$i,judge,no,upright,no"
  [ "$i" -gt 330 ] && row="calm ewe,3,$i,tune,no,upright,no"
  echo "$i.jpg,$row" >> "$QA_DIR/answers.csv"
done
PY="$W/pocs/nytt-lam/picture-test/.venv/bin/python"
score() { (cd $W/pocs/nytt-lam/picture-test && $PY -m picture_test "$QA_DIR/pictures" "${ANSWERS:-$QA_DIR/answers.csv}" "$@" --runs "$QA_DIR/runs"); }
side() { echo; echo "\$ python -m picture_test.compare $(echo "$@" | sed "s#$QA_DIR/runs/##g")"; (cd $W/pocs/nytt-lam/picture-test && $PY -m picture_test.compare "$@" 2>&1); echo "[exit $?]"; }
last() { ls -d "$QA_DIR"/runs/*-"$1" | tail -1; }
echo "no key in env: ${ANTHROPIC_API_KEY-unset}; network:"; python3 -c 'import socket
try: socket.create_connection(("1.1.1.1",443),3)
except OSError as e: print(" ",e)'
score always-yes --part judge >/dev/null; Y1=$(last always-yes-judge)
score always-yes --part judge --wording turned >/dev/null; Y2=$(last always-yes-judge)
score always-right --part judge >/dev/null; R1=$(last always-right-judge)
score always-right --part judge --wording turned >/dev/null; R2=$(last always-right-judge)
score always-right --part judge --in-a-row >/dev/null; R3=$(last always-right-judge)
score always-right --part tune >/dev/null; T1=$(last always-right-tune)
score always-no --part judge >/dev/null; N1=$(last always-no-judge)
for v in Y1 Y2 R1 R2 R3 T1 N1; do eval echo "$v=\$$v"; done > $Q/names
# another answer file (same part, same pictures)
sed 's/^7.jpg,\(.*\),lying,/7.jpg,\1,upright,/' "$QA_DIR/answers.csv" > "$QA_DIR/other.csv"
ANSWERS="$QA_DIR/other.csv" score always-yes --part judge >/dev/null; A1=$(last always-yes-judge)
# saved before runs could be compared: by the code of 0748f8d
(cd $Q/old/pocs/nytt-lam/picture-test && $PY -m picture_test "$QA_DIR/pictures" "$QA_DIR/answers.csv" always-yes --part judge --runs "$QA_DIR/oldruns" >/dev/null); O1=$(ls -d "$QA_DIR"/oldruns/*)
echo "=== criterion 1: three, then six runs in one table"
side "$Y1" "$R1" "$R3"
side "$Y1" "$Y2" "$R1" "$N1" "$R3" "$R2" > $Q/six.txt; cat $Q/six.txt
side "$T1" "$T1"
side "$Y1"
echo; echo "=== criterion 2: refusals"
side "$Y1" "$R1" "$T1"
side "$Y1" "$A1"
side "$R1" "$Y1" "$O1"
side "$O1" "$Y1"
mkdir -p "$QA_DIR/empty" "$QA_DIR/broken"; echo '{"model":' > "$QA_DIR/broken/answers.json"
side "$Y1" "$QA_DIR/empty"
side "$Y1" "$QA_DIR/broken"
side "$Y1" "$QA_DIR/runs/nope"
printf x >> "$QA_DIR/pictures/1.jpg"; score always-right --part judge --wording turned >/dev/null; P1=$(last always-right-judge)
side "$R1" "$P1"
side "$Y1" "$R3" "$P1"
score always-right --part judge --in-a-row >/dev/null; P2=$(last always-right-judge)
side "$Y1" "$R3" "$P2"
printf '\377\330\377\331' > "$QA_DIR/pictures/1.jpg"
echo "=== criterion 3: flips, this branch"
side "$Y1" "$Y2"
side "$R1" "$R2"
