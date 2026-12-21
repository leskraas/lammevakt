# The handoff

Every message the factory gives a human ends with a **handoff**: what runs
next on its own, what the human does, and what that sets off. A reader of the
handoff alone knows whether to act, how, and what follows.

```markdown
**Next**
- **Automatic:** <what runs next without anyone, and when>, or "nothing".
- **You:** <the one action that moves the work on>, or "nothing".
- **After that:** <what the human's action sets off>.
```

**Automatic** names the task, the item and when, by `schedule` in `$D config`:

- `hourly`: "at the next factory run, within the hour" (a scheduled task runs
  `/factory-dispatch`, which starts a session per item).
- `none`: "nothing"; the command to type goes under **You**.

**You** is an instruction carried out without reading anything else: the
link, the exact words ("answer `yes` in a comment on #207"), or the command
(`/factory 208`). One action; when the work needs two, number them in order.
"Nothing" is complete, and right whenever the factory carries on by itself.

**After that** follows every **You** that is not "nothing": the task the
action starts, where and when ("the factory writes the spec for #208, then
designs and builds it; it stops for you only at a one-way door"). Leave it out
when **You** is "nothing".

When a run returned `human_steps`, **You** also points to the issue that
collects them, and says they hold up nothing in the factory.

Write it in the human's language. `conductor.py` writes the same handoff, in
English, at the end of every run comment.
