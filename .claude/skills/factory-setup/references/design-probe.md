# The `/design` probe

Tells the designer whether `/design` can make and update a canvas with no
human approving each step, and whether the factory can read a human's edits
back. Run it only in an interactive session. A headless or cloud run sets
the `design` fact to `null`, which keeps the verdict recorded in the repo, or
the default in [runtime.md](runtime.md).

1. Run `/design` with the brief "factory-setup probe: one artboard with a
   single button labelled BEFORE". Note the canvas URL.
2. Republish the same canvas with the label AFTER. Check the URL is the same.
3. Ask the human to open the canvas, change the label to HUMAN, and say when
   done; also ask whether steps 1–2 asked them to approve anything.
4. Read the canvas by its URL, and open the full source Claude Code saved
   locally.

`holds` when steps 1–2 created and updated the canvas at one URL with no
approval, and the source from step 4 contains HUMAN. Anything else, and a
session where `/design` doesn't exist, `fails`.
