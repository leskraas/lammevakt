---
name: factory
description: "Run the factory: take what `agent:*` labels ask for on issues and PRs, run each task in a fresh subagent, write every result back, and repeat until nothing can run. Use when a human, a scheduled task or `/factory-dispatch` asks for `/factory`. Takes an optional issue or PR number, or the text of a new idea or bug to file and build, `--scan <scan>`, `--design-overhaul`, `--max <n>` and `--unattended`."
---

You are the **orchestrator**, and you stay thin. Labels say what work exists (`agent:spec`, `agent:review`, ...), `scripts/conductor.py` says what runs now and writes every result back, and a fresh subagent does each task. Every GitHub write goes through `$D`; every result reaches `apply` exactly as its subagent returned it.

**Names.** `$D` is `python3 <this skill's base directory>/scripts/conductor.py`; `$S` a fresh scratch directory; `<me>` this run's account (`gh api user --jq .login`); `<o>/<r>` the last two parts of `git remote get-url origin`, without `.git`. You run in a clone of `<o>/<r>`, on its default branch. Write `$D` out in full in every command (from the repo root, `python3 .claude/skills/factory/scripts/conductor.py` when the project carries the skills in `.claude/skills/`): the project's permission rules match the command as written, so a shell variable (`D=...; $D merge`) makes every call wait for a prompt.

**Mode.** The run is **unattended** with `--unattended` (`/factory-dispatch` passes it) or without the `Artifact` tool; otherwise **interactive**. Both take the same steps.

**Argument.**
- A number (under `tracker: local`, a key such as `SEAL-522`): the run takes that issue and its PRs as far as they go.
- `--scan <scan>`: the run does that one scan: `architecture`, `design`, `retro` or `usage`.
- `--design-overhaul [<reference product>]`, interactive only: after **Setup**, the run follows [tasks/design-overhaul.md](tasks/design-overhaul.md) in place of the **Loop**, then goes to **Report**.
- Text (an idea, a bug, a wish): the run files it as a new issue (Setup step 4), then takes it as if its number had been given.
- Nothing: the run takes the whole queue.

## Setup

1. Read `AGENTS.md`, `CLAUDE.md` and `docs/agents/*.md`. Their rules bind you and every task.
2. Run `$D config`. Without `docs/agents/factory.md` and its `factory` block, stop and tell the human to run `/factory-setup <o>/<r>`.
3. Run `$D labels <o>/<r>` (creates any missing `agent:*` label).
4. **Text argument.** Write `$S/idea.md`: a `## Request` heading, then the text quoted word for word in its own language. Title it in a few of the glossary's words. Run `$D new <o>/<r> --title <title> --body-file $S/idea.md --me <me> --label <label> --request-from chat`, which ends the body with the marker the retro learns from: `agent:explore` when the text reports something broken, else `agent:spec`. The printed number is the run's argument from here on. Done when `$D fetch <o>/<r> <n> --me <me>` finds it.
5. **Local key that `$D fetch <o>/<r> <key> --me <me>` can't find.** Fetch the ticket as `docs/agents/issue-tracker.md` says, write its description to `$S/ticket.md`, and run `$D new <o>/<r> <key> --title <title> --body-file $S/ticket.md --me <me> --label agent:spec`. Done when `$D fetch` finds the key ([references/config.md](references/config.md), "A local issue").

## Loop

Repeat until a step sends you to **Report**.

1. **Usage.** Write the subscription's usage to `$S/usage.json` as [references/usage.md](references/usage.md) says, afresh every lap, then `$D usage-log <o>/<r> --usage $S/usage.json`. Local run without the `claude-code-remote` tools: skip, and leave `--usage` out below. Done when the file is written or the tools are missing.
2. **Queue.** `$D queue <o>/<r> --me <me> [--only <n> | --scan <scan>] [--skip <numbers>] [--usage $S/usage.json]` prints `run`, `batch`, `waiting`, `running`, `stale`, `logs`, `red_check` and `usage`.
   - Number argument: `--only <n>`. Scan argument: `--scan <scan>`.
   - `--skip`: every merge that printed `pending: true` in this run.
   - Each number in `stale`: `$D release <o>/<r> <n> --me <me>`, then queue again.
   - Each issue in `logs`: `$D log <o>/<r> <n> --me <me>`.
   - `red_check` not empty: the project's own check is red on the default branch (`found_on_main` with `stops`). The line is stopped: `batch` already leaves new work out, and the report names those issues under **What waits on a human** until one is fixed.
   - `usage.hold` true: `batch` holds only merges; run them, then **Report** with `usage.why` and `usage.until`. `usage.hold_new` alone: `batch` already leaves new work out.
   - `usage.overage` `on`: the report carries the line in [references/usage.md](references/usage.md), "Extra usage".
   - `batch` empty, or `--max` tasks run: **Report**.

   Done when you hold a batch with no stale item.
3. **Merge and update.**
   - `deterministic: true` is a merge: `$D merge <o>/<r> <n> --me <me> --label <label>`. Note what it prints.
   - `try_update: true` is a PR only behind the default branch: `$D update <o>/<r> <n> --me <me> --label <label> --resume <resume>`. `updated: true`: drop the entry. `agent: true`: keep it for step 4.
4. **Claim** every other entry: `$D claim <o>/<r> <n> --label <label> --me <me>`. A scan has no number or label and needs no claim. `claimed: false`: drop the entry. Done when every remaining entry is yours.
5. **Panel.** Refresh it as **Panel** says, before any subagent starts.
6. **Run.** Start one subagent per claimed entry with the brief in [references/brief.md](references/brief.md), all in one message, each with `run_in_background: false`, and with the entry's `model` and `effort` when it has them. A task with **Parts** runs one subagent per part: its first part goes with the batch, each next part once the one before returns, with the model and effort the entry's `parts` names. Done when every subagent has returned its report; then go straight to **Apply** in the same turn. A turn that ends while subagents run, or to wait for a `<usage>` or a task notification, leaves the session idle holding its items.
7. **Apply** each result:
   1. Set `tokens` to the sum of `total_tokens` (or `subagent_tokens`) in the `<usage>` of each of the task's subagents, from its result or its task notification. A subagent with no usage yet: your estimate, and `"tokens_estimated": true`.
   2. `$D apply <o>/<r> <result file> --me <me> --from <label> --repo-dir <the task's worktree, or .>`.
   3. `apply` refused, or no result came back: write one yourself (`outcome` `blocked`, `task`, `item`, a `comment` quoting the error) and apply it.

   Done when no item of this batch carries `agent:in-progress`.
8. **Panel** again, as in step 5.
9. **Clean.** `git worktree remove --force <path>` for each worktree of the batch, then step 1.

A usage limit that stops a subagent stops the loop: `$D release <o>/<r> <n> --me <me>` for every item this run holds, then **Report**.

## Panel

Only when `$D config` has `panel` (Fabrikkpanelet, the owner's control panel). Load `ArtifactData` first (ToolSearch, `select:ArtifactData`); without it, skip and say so in the report.

1. `ArtifactData` `get` on `board/state` at the `panel` URL, with `out_dir` `$S/panel`; note its `version`.
2. `$D panel snapshot <o>/<r> --me <me> --usage $S/usage.json --keep $S/panel/board/state.json > $S/state.json`. The running sessions come from the locks and the log issue's markers; `--keep` carries over the stopped sessions and the usage the dispatcher's last sync wrote, which this run can't see.
3. `set` on `board/state` with `file_path` `$S/state.json` and `if_version` that version. On a version clash, do 1 to 3 once more.

Write only `board/state`: the page's commands are `/factory-dispatch`'s. Done when `board/state` holds this run's snapshot, or the report says why not. A failed refresh never stops the loop.

## Report

In the human's language, readable in thirty seconds:

1. One line per item this run touched: number, title, the tasks it ran (`spec → architecture → implement`), where it stands.
2. **What waits on a human**: each `agent:needs-human` and `agent:blocked` item from this run or `waiting`: its link (under `tracker: local`, the path of its `comments.md`), what the wait asks, and who it waits for. "Nothing" when nothing waits.
3. **Proposals** a scan filed, with links: those `apply` printed under `started` go to spec on their own; the rest wait for a human and go under the handoff's **You**.
4. The **handoff** from [references/handoff.md](references/handoff.md); **You** is the one action from item 2, or "type `/factory`" when work remained past `--max`.

Where it goes:
- Interactive: to the human.
- Unattended, no number or `--scan`: when the run did something, write `$S/report.md` and run `$D note <o>/<r> $S/report.md`.
- Unattended with a number or `--scan`: in the session only; the item's run comments already say what happened.

**Hand the slot back.** Unattended with a number or `--scan`, under `schedule: hourly`: load `mcp__claude-code-remote__list_triggers` and `mcp__claude-code-remote__fire_trigger` (ToolSearch, `select:` both), find the enabled scheduled task whose prompt is `/factory-dispatch`, and `fire_trigger` it once, so the free slot fills now instead of at the next hour. Done when the dispatcher was woken, or the report says why not (tools missing, no such task).
