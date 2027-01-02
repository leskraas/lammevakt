# One action registry that every caller uses

Status: Accepted · 2026-12-22 (the owner, on a small `runAction` without chat or MCP: «kjør») · narrowed by ADR 0010 (the actor is a person, not the farm) and ADR 0015 (what a person says to the app is that person's action)

## Context

Today only the farmer changes a lambing, by tapping. Later the camera's
detection should be able to start the clock by itself, and a chat may log a
step the farmer says aloud. If each gets its own way in, the rules drift, and
nobody can tell whether a person or the detection started a clock, or undo it
when the detection was wrong. Saldert (its ADR 0004) and M8 already solve this
with one registry and one `runAction`; the principles and the research are in
the wiki, [docs/agent-native/](https://github.com/leskraas/personal-wiki/blob/main/docs/agent-native/README.md),
and the smallest working core is `pocs/linsen/src/server/core/` in leskraas/M8.

## Decision

- **One registry.** Everything that changes a lambing is a named action with
  checked input, and `runAction` is the only way to run one. The screen's
  server functions call it; detection and a chat will call the same one.
- **Every change says who made it.** The actor is `farm` (a phone with the
  farm's code) or, later, `camera` or `agent`. The server decides the actor
  from how the caller got in, never from the input. The farm's code is
  shared, so the log can't say which person tapped.
- **The change and its log row are saved together**, or neither is: action,
  actor, lambing and time.
- **What can be undone is undone by an action too**, and that is logged as
  well. The log is never rewritten.
- **Each action lists the actors that may run it.** Detection may alert,
  propose a step, or start a lambing that the screen marks as started by the
  camera. **Only a person ends a lambing**: a wrong «Ferdig» from a machine
  would stop a clock the farmer needs. A machine never undoes a person's step.
- **Grown by need.** Each POC defines only the actions it uses. No chat, no
  MCP, no agent and no shared package now.

## Consequences

- Rules that must hold whoever acts live in the action, not on the screen.
- Adding detection as a caller means a new actor and its own way in, not a
  second set of rules.
- Fødselsuret's two changes, start and «Ferdig», move into the registry
  with #12, and keep being safe to send twice.
- Rejected: plain server functions until detection exists. It is less code
  now, but the steps logged in the meantime would have no actor.
