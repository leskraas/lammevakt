# Tall for 7 dager: the numbers the POC must answer

`pocs/fjosopptakeren/src/routes/tall.tsx`, at `/tall`, from the end of «Natta» and from «Kameraet». The rules are in issue
#21, M14–M20, and in `src/numbers.ts`. Launch as [newest-picture.md](newest-picture.md) says.

- One table, `.lv-table`, today first: «Dag», «Bilder» and «Største hull». At 195 px each day is a block with the headings inside, and still a table for a screen reader.
- The largest gap that touches the day, whole: «37 min, 23:40». From 10 minutes it has its start, with the date when that is before the day. A day without a picture in it
  or a gap to measure says «hele dagen», and one from before the camera's first picture ever «–» and «før første bilde».
- Amber only for a gap going on now, from 10 minutes. It ends in «–nå», so the colour is never alone.
- «Henter tallene» over the seven days with empty places, «Ingen bilder ennå. Kameraet har ikke sendt noe.», and «Får ikke kontakt med Lammevakt.» with «Prøv igjen» after
  10 seconds with the receiver stopped. Old numbers never stay as new. How often it asks: the [budgets](../README.md#budgets).
- Read a row as its `th` and `td`s.

**A known set.** Upload one picture per time (the `jpeg` helper in [receiver.md](receiver.md); its argument plus 8 is the
size), then set the times in upload order, relative to now, and work the numbers out by hand:

```bash
python3 - "$QA_DIR/data/pictures.db" 2900 1500 65 <<'EOF'   # minutes ago, oldest first
import datetime, sqlite3, sys
now = datetime.datetime.now(datetime.timezone.utc)
with sqlite3.connect(sys.argv[1]) as db:
    for number, ago in enumerate(sys.argv[2:], 1):
        at = now - datetime.timedelta(minutes=int(ago))
        db.execute("UPDATE pictures SET received_at = ? WHERE number = ?", (at.strftime("%Y-%m-%dT%H:%M:%S.000Z"), number))
EOF
```

`e2e/tall.spec.ts` uploads the set from the issue at its own times, by setting the receiver's clock (`e2e/barn.ts`).
