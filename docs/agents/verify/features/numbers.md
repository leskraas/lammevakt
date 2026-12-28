# Tall for 7 dager: the numbers the POC must answer

`pocs/fjosopptakeren/src/routes/tall.tsx`, at `/tall`, from «Natta» and «Kameraet». The rules are in `src/numbers.ts`. Launch as
[newest-picture.md](newest-picture.md) says.

- One table, today and the six days before it: «Dag», «Bilder» and «Største hull», the time between two pictures. A gap counts whole on each day it touches. Over 10 minutes it has its start, with the date when
  that was another day: «85 t 39 min, 2. april 10:00».
- A day without pictures says «hele dagen», one before the camera's first picture «–» and «før første bilde».
- Amber only for a gap going on now, from 10 minutes.
- «Henter tallene» with the seven days in their places, «Ingen bilder ennå. Kameraet har ikke sendt noe.», and «Får ikke kontakt med Lammevakt.» with «Prøv igjen», 10 seconds after a question without an answer. Old
  numbers never stand as new. How often it asks: the [budgets](../README.md#budgets).
- The rows are `.lv-table tbody tr`.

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

`e2e/tall.spec.ts` uploads sets at their own times, by setting the receiver's clock (`e2e/barn.ts`).
