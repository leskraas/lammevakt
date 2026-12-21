# Proposals

How a scan (architecture, design, retro, usage) files what it found. A scan
proposes; the factory or a human chooses.

## Earlier proposals

The scan's step 0. List the open proposals:
`python3 <base>/scripts/conductor.py list 'repos/<o>/<r>/issues?state=open&labels=agent:proposal'`,
and keep those whose body holds `<!-- agent:proposal-from <scan> -->` with
your scan's name (`architecture-scan`, `design-scan`, `retro`, `usage-scan`). Check each at
the default branch's head:

- made true by merged work, or no longer holding: put it in `resolved` with
  the reason; the conductor closes it.
- still holding: name it in your comment with how long it has waited, and
  leave it out of your new proposals.

Done when every open proposal of your scan is resolved or named.

## Each proposal

`{title, body, door, size, paths}`: the title is the change in a few words,
the body follows your scan's template, `door` is `one-way` or `two-way`,
`size` `S`, `M` or `L`, and `paths` the files or folders the change would
touch.

The three fields decide its fate. Under `doors` or `full`, a two-way door of
size S or M whose paths miss every `human-paths` and `human-edits` glob is
filed as `agent:spec`, and the factory builds it without a human. Anything
else, or a proposal missing one of the three, is filed as `agent:proposal`
and waits for a human. Rate the three honestly: they decide whether a human
sees it first.
