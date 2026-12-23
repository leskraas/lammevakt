# Spec review: PR #67 against issue #59

Head `50eb317`, range `origin/main...HEAD`, whole PR. Judged cold: PR body and factory comments not read.

**Verdict: PASS.** All four criteria hold when driven against a real local receiver. One medium finding with a
small fix, no high or critical. Under the `poc` bar nothing here goes back to implement.

## Findings

### SP1. The page drops «Henter siste bilde» before the picture is there (medium)

- **Where:** `pocs/fjosopptakeren/src/routes/index.tsx:10` and `:20`. `newest().then(setPicture)` switches the page to
  the "A picture" state on the metadata answer; the bytes are a second request to `/bilde/<id>`.
- **Spec:** M2, "A picture | empty | «Kom 03:12:08» | clear"; "When the receiver does not answer, the page goes on
  saying «Henter siste bilde»."
- **Scenario A, slow picture:** with `/bilde/` held for 3 s, 500 ms after the answer the page is header, an empty dark
  box, an empty number row and «Kom 07:44:35». The dashed frame and the sentence are gone (`img.complete` false).
- **Scenario B, the picture fails:** with `/bilde/` answering the app's own 502, the page shows the browser's
  broken-picture icon and the alt text, with «Kom 07:44:35» under it (`naturalWidth` 0). It does not go on saying
  «Henter siste bilde».
- **Limits of the claim:** criterion 2 promises "not blank, not broken" only before the first picture and while the
  answer is on its way, and both of those hold. "No answer" as a state of its own is the third ticket.
- **Shown by:** `tmp-spec/shots/slow.png`, `tmp-spec/shots/p502.png` (requests delayed or redirected with
  `page.route`). A stand-in receiver answering 500 for the bytes also left «Kom 03:12:08» standing.
- **Fix:** keep the asking state until the picture is decoded. In the effect, for a non-null answer, make an `Image`,
  set `src = pictureAt(id)`, `await image.decode()`, then `setPicture`; a rejection leaves «Henter siste bilde». The
  approved sketch does this (`ready()`, "Nothing is shown before both are here"). Add a test that answers `/bilde/**`
  with 502 and expects «Henter siste bilde». If not fixed: a `Debt:` line for the third ticket.

No other finding. No criterion is missing or partial, and nothing in the diff is scope creep.

## Acceptance criteria

| Criterion | Result | Shown by |
| --- | --- | --- |
| Newest picture by FTP, whole, «Kom …» in Norwegian time | holds | Receiver said `06:44:34.893Z`; a phone in Los Angeles time showed «Kom 07:44:34». 4:3 and 16:9 pictures with a white border show all four sides. Summer time and midnight: `22:00:05Z` on 1 July gives «Kom 00:00:05» |
| Before the first picture, and while asking | holds | Both texts exact, dashed frame in both; the first HTML already has header, frame and «Henter siste bilde». Receiver down, hanging, or key missing: stays on «Henter siste bilde» |
| Access at 390 px | holds | `scrollWidth` equals the width at 195, 320, 390, 844 and 1440 in all three states; axe reports no violations of any impact |
| Key nowhere in the browser or the log | holds | Not in `.output/public`; not in server-function answers or the app log with the receiver down, hanging or answering 500, or with a key that has trailing whitespace or an illegal character. The browser gets only "No answer" |

## Match points

| Point | Result |
| --- | --- |
| M1 | Holds: header 52 px, picture full column, 16 px, row, 6 px, facts; 600 px centred at 1440 |
| M2 | Holds in the three states; SP1 is the gap between them |
| M3 | Holds: `h2` 19/600, Norwegian time with seconds |
| M4 | Holds: 16:9 box, `contain`, `bg` around, no fade, no corners, zoom not blocked |
| M6 | Holds: row 50 px and at the same place in all states; frame 16 px at each side, 1 px dashed `edge`, 18 px, icon 56 px in `muted` |
| M13 | Holds at 320 px, at 195 px (a 390 px phone at 200 % zoom), and with every font size doubled at 390 and 320 |
| M14 | Holds |
| M15 | Holds: «Siste bilde fra fjøset, 07:44» |

The 390 px screens match the reference pictures, less the parts the issue gives to the next ticket.

## Scope

- Receiver unchanged; exact package versions; the two new parts are classes; no new tokens; no CI workflow added.
- About 400 added lines without the lockfile, against "about 360" in the spec. Fine.
- `docs/agents/verify/features/newest-picture.md`: its launch commands work as written (I changed only the ports).
- `scripts/check-pocs.sh fjosopptakeren` passes in a clean copy: 22 receiver tests and 1 Playwright test.

**Does the test go red?** I broke the code nine ways and each turned it red: phone's time zone, `cover`, no seconds,
first-picture text, broken bytes, key in an answer header, key in the log, a 400 px row, low contrast. Two breaks stay
green: `user-scalable=no` (M4) and a number row without its 50 px (M6). No criterion names either, so under `poc` this
is a debt, not a finding.

## Not verified

- That the PR refers to #6, that implement returned "close #6", and implement's own red run: those are in the PR body
  and factory comments, which this reader must not read.
- Real iOS or Android; only Chromium with phone emulation.
- In my break-the-code loop, "key in answer" and "key in log" first failed with "both are ours, not left from an
  earlier run". Both failed for the right reason, twice each, when rerun. I could not reproduce or explain that first
  failure.

## Follow-ups

- A picture that is days old shows only «Kom 03:12:08», with no date (shown with a 3-day-old one). The issue asks for
  exactly that text, and the age is the next ticket; the sketch adds the date after 20 hours. Make sure the next ticket
  carries it.
- With the phone on its side (844 × 390) «Kom …» is below the screen. No match point in #59 covers it; the sketch has
  a rule for it.
