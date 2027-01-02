# Claude sees pictures from the barn only with a key and a separate yes

Status: Accepted · 2026-12-24 (the owner, @leskraas, answered «ja» to the spec of [#144](https://github.com/leskraas/lammevakt/issues/144)) · narrows ADR 0004 · ADR 0012 has the same two settings on the receiver, and ADR 0015 says what the key alone opens

ADR 0004 keeps the pictures on the receiver. To say «Jeg ser fire søyer» the
app must send one to Claude's API. It does that only with both settings:
`ANTHROPIC_API_KEY`, and `CLAUDE_SEES_BARN=yes`, which the owner sets when he
and the farmer have said yes to pictures from the farm. The key alone opens
only for photos of screens. Without both, nothing is sent, and all the rest
works.

## Considered options

- **The key alone**: would send the first barn picture the day the key is set.

## Consequences

- Everything that sends a picture from the barn to Claude checks both.
- The app keeps neither the answer nor what the farmer says about it.
