# Tall for 7 dager: the numbers the POC must answer

`pocs/fjosopptakeren/src/routes/tall.tsx`, at `/tall`, from the link under «Se natta» on «Fjøset». The rules are in issue
#21, M14–M20, and in `src/numbers.ts`. Launch as [newest-picture.md](newest-picture.md) says.

- The largest gap at night (22–06) is the big number, `.lv-num`, with the night and start in `.lv-facts`.
- «Dag for dag» and «Natt for natt» are the two `.lv-list`, each row a `.lv-day`. Read `h3`, `p` and the `dd`s: `innerText`
  also has the hidden `dt`s.
- Amber only for a gap going on now, from 10 minutes, and for «Ingen bilder siden …» on today.
- «Koble til kamera» at the bottom, once there is an answer, opens [its page](connect-camera.md).
- «Henter tallene», «Venter på det første bildet», «Ingen natt er målt ennå», and «Får ikke kontakt med Lammevakt» after
  5 seconds with the receiver stopped. How often it asks: the [budgets](../README.md#budgets).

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
