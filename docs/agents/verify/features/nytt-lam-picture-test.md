# The picture test scores a model's answers

## Sub-features

- Right answers per class for posture, pawing and lamb, and "cannot tell".
- False alarms in all, per kind of picture and per night.
- Passed, failed or not judged. Every wrong picture by name.
- A wrong answer file stops it before the first question.
- With a Claude model: a dry run with the price, unless `--real` is given.
- A real run: its cost, its limit, and answers that can't be used.

## How to get to it

A command, no screen, network or key. **Never run `--real` with a key**: it
spends the owner's money. Needs `uv`. Make pictures and an answer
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

Claude needs real pictures, since the price comes from their size:

```bash
(cd pocs/nytt-lam/picture-test && uv run --frozen python -c "
import sys; from pathlib import Path; from PIL import Image
for p in Path(sys.argv[1]).glob('*.jpg'): Image.new('RGB', (1000, 1000)).save(p)
Image.new('RGB', (1000, 1000)).save(sys.argv[1] + '/9.jpg')" "$QA_DIR/pictures")
unset ANTHROPIC_API_KEY
score claude-haiku-5-5 --part judge    # dry run, nothing asked: 330 questions, tokens and price
score claude-sonnet-5-6 --part judge   # the same, about 20 times the price
score claude-opus-5-6 --part judge     # exit 2, has no price
score claude-haiku-5-5 --part judge --real                # exit 1, nothing asked: ANTHROPIC_API_KEY is not set
score claude-sonnet-5-6 --part judge --real --limit 0.01  # exit 1, nothing asked: over the limit of $0.01
```

None of these adds a folder under `$QA_DIR/runs`. A real run is driven only
against the fake Claude in `picture-test/tests/test_claude.py`, one test per rule:

```bash
(cd pocs/nytt-lam/picture-test && uv run --frozen python -m unittest -v tests.test_claude)
```

Each run with a stand-in prints its outcome and the path of its `report.md`; the two that stop
add no folder under `$QA_DIR/runs`. Evidence: the output and the reports.
Clean up with `rm -r "${QA_DIR:?}"`.

## Gotchas

- `cannot tell` can't be seen with a stand-in unless the right answer is empty,
  and that is not counted. `test_2` in `picture-test/tests/` covers it.
