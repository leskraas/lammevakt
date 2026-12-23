# POCs

One small app per idea (ADR 0001). `fjosopptakeren` and `fodselsuret` may be in
flight together; every other POC waits for a verdict. `nytt-lam` has only a
picture test so far, offline unless `--real` is given. The first round:

| POC | Idea | Job | Borrows from | Issue | Verdict |
| --- | --- | --- | --- | --- | --- |
| `fjosopptakeren` | The camera uploads a picture every 5–10 s by FTP; the farmer sees the latest picture, a timeline, and marks «Lam født nå». | 3, and data | Corlan's FTP pictures | #1 | open |
| `nytt-lam` | An alert with a picture when a newborn lamb appears in the pen. | 1 | Corlan | #3 | open |
| `fodselsuret` | A timer against Nortura's limits that nudges in time; no machine learning. | 2 | Contraction timer apps | #4 | open |

Each POC's README starts with:

- **Idea**: one sentence.
- **Job**: 1 (know a ewe is lambing), 2 (know when it goes wrong) or 3 (trust
  the silence).
- **Borrows from**: the product or pattern it starts from.
- **Verdict**: open, keep or drop, with a date.

A dropped POC is deleted from `main`; its row stays here with the last commit
that holds it.
