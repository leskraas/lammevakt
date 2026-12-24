# The picture test scores a model's answers

## Sub-features

- Right answers per class for posture, pawing and lamb, and "cannot tell".
- False alarms in all, per kind of picture and per night.
- Passed, failed or not judged. Every wrong picture by name.
- A wrong answer file stops it before the first question.
- With a Claude model: a dry run with the price, unless `--real` is given.
- The lamb question turned round, and pictures in a row from the same clip.
- Saved runs side by side in one table, and how often the lamb answer flipped between two that differ only in wording.
- A real run: its cost, its limit, and answers that can't be used.
- A second command fetches the open pictures and writes their answer file.

## How to get to it

Two commands, no screen or key; only `fetch` uses the network. **Never run `--real`**: it spends
the owner's money. Needs `uv`. Make pictures and an answer
file; the stand-ins never open a picture, so any bytes will do:

```bash
export QA_DIR=$(mktemp -d); mkdir "$QA_DIR/pictures"
echo "picture,kind,clip,order,part,lamb,posture,pawing" > "$QA_DIR/answers.csv"
for i in $(seq 340); do
  printf '\xff\xd8\xff\xd9' > "$QA_DIR/pictures/$i.jpg"
  [ "$i" -le 30 ] && row="ewe with lamb,1,$i,judge,yes,lying,no" || row="calm ewe,2,$i,judge,no,upright,no"
  [ "$i" -gt 330 ] && row="calm ewe,3,$i,tune,no,upright,no"
  echo "$i.jpg,$row" >> "$QA_DIR/answers.csv"
done
score() { (cd pocs/nytt-lam/picture-test && uv run --frozen python -m picture_test "$QA_DIR/pictures" "${ANSWERS:-$QA_DIR/answers.csv}" "$@" --runs "$QA_DIR/runs"); }
```

## Driving it

```bash
score always-yes --part judge     # failed: 300 of 300 false alarms, about 480 a night
score always-no --part judge      # failed: 0 of 30 lambs
score always-right --part judge   # passed: "up to about 5" false alarms a night
score always-right --part tune    # not judged: the instructions are tuned on the part `tune`; 10 pictures used
sed 's/^7.jpg,\(.*\),yes,/7.jpg,\1,maybe,/' "$QA_DIR/answers.csv" > "$QA_DIR/wrong.csv"
ANSWERS="$QA_DIR/wrong.csv" score always-yes --part judge   # exit 1, names 7.jpg, lamb and 'maybe'
rm "$QA_DIR/pictures/9.jpg"; score always-yes --part judge  # exit 1, names 9.jpg
```

The open pictures come from the internet (491 pictures, about 220 MB, under a minute). Keep
them in `$QA_DIR`, and never put one in the evidence:

```bash
fetch() { (cd pocs/nytt-lam/picture-test && uv run --frozen python -m picture_test.fetch "$QA_DIR/open" "$@"); }
fetch                                     # prints the table in the README, then "491 pictures"
rm "$QA_DIR/open/0_204_000.jpg"; fetch    # fast: only that one is fetched
sed '0,/0_204_000 /s//0_204_000+ /' pocs/nytt-lam/picture-test/picture_test/marks.txt > "$QA_DIR/marks.txt"
fetch --marks "$QA_DIR/marks.txt"; grep ^0_204_000 "$QA_DIR/open/answers.csv"   # lamb is now yes, for its copy too
sed 's/0_204_000 /0_204_000+ /' pocs/nytt-lam/picture-test/picture_test/marks.txt > "$QA_DIR/marks.txt"
fetch --marks "$QA_DIR/marks.txt"         # exit 1: a sign on the copy too, change its original's
```

Bad downloads can't be provoked at the real sources: `tests/test_fetch.py` has a
web server that answers with text, says 429, stops halfway or stays silent.

Claude needs real pictures, since the price comes from their size:

```bash
(cd pocs/nytt-lam/picture-test && uv run --frozen python -c "
import sys; from pathlib import Path; from PIL import Image
for p in Path(sys.argv[1]).glob('*.jpg'): Image.new('RGB', (1000, 1000)).save(p)
Image.new('RGB', (1000, 1000)).save(sys.argv[1] + '/9.jpg')" "$QA_DIR/pictures")
score claude-haiku-5-5 --part judge    # dry run, nothing asked: 330 questions, tokens and price
score claude-sonnet-5-6 --part judge   # the same, about 20 times the price
score claude-opus-5-6 --part judge     # exit 2, has no price
```

The question turned round, pictures in a row, and runs side by side:

```bash
score claude-haiku-5-5 --part judge --in-a-row --wording turned   # dry run: 4 questions, two for each of 2 clips
side() { (cd pocs/nytt-lam/picture-test && uv run --frozen python -m picture_test.compare "$@"); }
last() { ls -d "$QA_DIR"/runs/*-"$1" | tail -1; }
score always-yes --part judge; Y1=$(last always-yes-judge)
score always-yes --part judge --wording turned; Y2=$(last always-yes-judge)
side "$Y1" "$Y2"          # two rows, and flipped on 330 of 330, 30 of 30 with a lamb, 300 of 300 without; names them
score always-right --part judge; R1=$(last always-right-judge)
score always-right --part judge --wording turned; R2=$(last always-right-judge)
side "$R1" "$R2"          # flipped on 0 of 330
score always-right --part judge --in-a-row; R3=$(last always-right-judge)
cat "$R3/report.md"       # "Pawing, with one picture and with several", on the same 2 clips
side "$Y1" "$R1" "$R3"    # three rows, pictures per question 1, 1 and 3, "No flips counted"; the numbers are in each report.md
side "$Y1"                # exit 2: give two or more runs
score always-right --part tune; T1=$(last always-right-tune)
side "$Y1" "$R1" "$T1"    # exit 1: names the run, another part, no table
side "$T1" "$T1"          # false alarms "none seen, but it could still be up to about 124 (0 of 10)", as in its report.md
printf x >> "$QA_DIR/pictures/1.jpg"; score always-right --part judge --wording turned
side "$R1" "$(last always-right-judge)"   # exit 1: another set of pictures
```

No Claude command above adds a folder under `$QA_DIR/runs`. `--real` is driven only
against the fake Claude in `picture-test/tests/test_claude.py`, one test per rule:

```bash
(cd pocs/nytt-lam/picture-test && uv run --frozen python -m unittest -v tests.test_claude)
```

Each run with a stand-in prints its outcome and the path of its `report.md`; the two that stop at a wrong answer file
add no folder under `$QA_DIR/runs`. Evidence: the output and the reports.
Clean up with `rm -r "${QA_DIR:?}"`.

## Gotchas

- `cannot tell` can't be seen with a stand-in unless the right answer is empty,
  and that is not counted. `test_2` in `picture-test/tests/` covers it.
