#!/usr/bin/env python3
"""The factory's deterministic half (ADR-0011).

Agents do the work of a task and return a JSON result. This script does
everything else: it reads GitHub, says what can run, claims a task by
deleting its label, writes each result back (push, PR, comment, decisions,
labels, proposals, evidence), merges, and logs. All state lives on the
tracker: `agent:*` labels, one comment per run carrying an `agent:run`
marker, and `## Decisions` in the issue body.

The tracker is GitHub Issues (`tracker: github`, the default), or folders
in the repo's scratch directory (`tracker: local`): issues then live in
`<tracker-dir>/<key>-<slug>/factory/`, keyed `seal-522`, while PRs, CI and
merges stay on GitHub. A number is a GitHub issue or PR, a key a local issue.

Every GitHub call is `gh api` on the REST API: a cloud session blocks
GraphQL, and the cloud proxy refuses the next links `gh api --paginate`
follows, so listings page themselves.

Usage:
  conductor.py labels <o>/<r>                      # create the labels the factory uses
  conductor.py queue <o>/<r> --me <login> [--max N] [--skip 3,5] [--only N | --scan <scan>]
                     [--usage <file>]
  conductor.py dispatch <o>/<r> --me <login> [--live 208,design-scan] [--usage <file>]
                                                   # what each new session takes
  conductor.py usage <file>                        # whether the subscription's limits allow new work
  conductor.py sessions <o>/<r>                    # the sessions /factory-dispatch started
  conductor.py claim <o>/<r> <n> --label <label> --me <login>
  conductor.py fetch <o>/<r> <n> --me <login> [--for <task>]  # an issue or PR, as a task reads it
  conductor.py apply <o>/<r> <result.json> --me <login> --from <label> [--repo-dir .]
  conductor.py merge <o>/<r> <pr> --me <login> [--label <label>]
  conductor.py update <o>/<r> <pr> --me <login> --label <label> --resume qa|merge
                                                   # bring a PR up to date without a run, when it can
  conductor.py release <o>/<r> <n> --me <login>    # give a stale run's task back
  conductor.py log <o>/<r> <issue> --me <login>    # the close log, for an issue merged by hand
  conductor.py note <o>/<r> <file> [--session <for>=<id> ...]  # post a report on the log issue
  conductor.py migrate <o>/<r> [--dry-run]         # factory:* labels to agent:*
  conductor.py new <o>/<r> [<key>] --title <t> --body-file <f> --me <login> [--label <label>]
                 [--evidence <folder>] [--repo-dir .] [--request-from chat|intake|panel|app]
                                                   # a new issue; under tracker: local keyed, or local-<n>
  conductor.py relay <o>/<r> <issue> --file <f> --name <n> --me <login>
                                                   # an intake page answer, only to a wait that is the sender's
  conductor.py panel snapshot <o>/<r> --me <login> [--sessions <list_sessions.json>]
  conductor.py panel apply <o>/<r> --me <login> --commands <commands.json> [--sessions <list_sessions.json>]
                                                   # Fabrikkpanelet: what it shows, and the owner's commands
  conductor.py list <repos/<o>/<r>/...>            # every page of a REST listing
  conductor.py config [--for <task>]               # the parsed factory block, or a task's part

Every command reads the project's settings from `--config`
(docs/agents/factory.md by default).
"""

import argparse
import base64
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import unicodedata
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit

# ── Vocabulary ──────────────────────────────────────────────────────────────

ISSUE_TASKS = ["explore", "spec", "design", "architecture", "implement"]
PR_TASKS = ["implement", "update-branch", "review", "qa", "merge"]
SCANS = ["architecture-scan", "design-scan", "retro", "usage-scan"]
DEFAULT_SCANS = ["architecture-scan", "design-scan", "retro"]  # usage-scan runs only when listed
AGENT_TASKS = ["explore", "spec", "design", "architecture", "implement",
               "review", "qa", "update-branch"] + SCANS  # run by a subagent
TASKS = AGENT_TASKS + ["merge"]
CHAIN = ["explore", "spec", "design", "architecture", "implement", "update-branch",
         "review", "qa", "merge"]  # furthest along first, when choosing

PREFIX = "agent:"
IN_PROGRESS = "agent:in-progress"
NEEDS_HUMAN = "agent:needs-human"
BLOCKED = "agent:blocked"
PROPOSAL = "agent:proposal"
LOG = "agent:log"
PR_LABEL = "agent"
PAUSED = "agent:paused"
QUEUE = "agent:queue"
ORDER_MARKER = re.compile(r"<!--\s*agent:order\b([^>]*?)-->")
# The triage role "fully specified, ready for an agent". `main` sets the
# repo's own string for it from `docs/agents/triage-labels.md`.
ENTRY = "ready-for-agent"
# Bot accounts whose `agent:*` labels count (`trusted-bots`). Any other bot, such as an
# app that files issues for an app's users, may start a spec and nothing more.
TRUSTED_BOTS = set()

# A local issue's key: the tracker's id (SEAL-522) or the factory's own
# (local-7), lowercased. A GitHub issue or PR is a number.
KEY = r"[a-z][a-z0-9]*-\d+"
REF = rf"(\d+|{KEY})"  # what follows the `#` of a reference


def item_id(text):
    """A GitHub number as an int, a local key as lowercase text."""
    text = str(text).strip().removeprefix("#")
    if text.isdigit():
        return int(text)
    if re.fullmatch(KEY, text, re.I):
        return text.lower()
    raise ValueError(f"not an issue number or a key like SEAL-522: {text!r}")


def is_local(n):
    return isinstance(n, str)


def order(n):
    """Sorts GitHub numbers and local keys together: numbers first, then keys
    by prefix and number."""
    if isinstance(n, int):
        return (0, "", n)
    prefix, _, number = n.rpartition("-")
    return (1, prefix, int(number))

LABELS = {
    **{PREFIX + t: ("5319E7", f"Ask the factory to run {t}") for t in
       ["explore", "spec", "design", "architecture", "implement", "review", "qa",
        "update-branch", "merge"]},
    IN_PROGRESS: ("FBCA04", "A factory run is working on this now"),
    NEEDS_HUMAN: ("D93F0B", "The factory waits for a human: see its last comment"),
    BLOCKED: ("B60205", "A factory run cannot go on: see its last comment"),
    PROPOSAL: ("0E8A16", "A scan proposes this; set agent:spec to build it"),
    LOG: ("C5DEF5", "The factory's log: what unattended runs and scans did"),
    PR_LABEL: ("5319E7", "Opened by the factory"),
    PAUSED: ("BFD4F2", "The factory leaves this alone until the label goes"),
    QUEUE: ("C5DEF5", "The order the factory takes work in (the control panel)"),
}

# Labels only an issue carries. Under `tracker: local` they live in the
# issue's files, so GitHub, which holds only the PRs, never gets them.


def github_labels(kind):
    """The labels the tracker `kind` needs on GitHub: none under a local
    tracker, which keeps a PR's labels in the tracker directory too."""
    return list(LABELS) if kind == "github" else []


# Per issue, counted since a human last lifted a limit.
MAX_RUNS = 25
MAX_RETURNS = 3          # back to implement
MAX_QA_FAILURES = 3      # on one acceptance criterion
DEFAULT_BUDGET = 6_000_000
LOCK_LIFETIME = timedelta(hours=6)
CHECKS_GRACE = timedelta(minutes=10)  # a fresh head with no checks yet may still get them
LOG_WINDOW = timedelta(days=30)
SESSION_WINDOW = timedelta(days=7)  # how far back /factory-dispatch looks for its sessions

AUTONOMY = ("supervised", "doors", "full")


def doors_wait(level):
    """Whether a one-way door waits for a human at this autonomy level."""
    return level in ("doors", "supervised")
AUTONOMY_ALIASES = {"gated": "supervised"}
MERGE = ("human", "agent")
MERGE_METHODS = ("merge", "squash", "rebase")

WRITE_ACCESS = {"OWNER", "MEMBER", "COLLABORATOR"}

TITLE = {
    "explore": "Explore", "spec": "Spec", "design": "Design", "architecture": "Architecture",
    "implement": "Implement", "update-branch": "Update branch", "review": "Review", "qa": "QA",
    "merge": "Merge", "architecture-scan": "Architecture scan", "design-scan": "Design scan",
    "retro": "Retro", "usage-scan": "Usage scan",
}

# ── Config ──────────────────────────────────────────────────────────────────

CONFIG_BLOCK = re.compile(r"```factory\n(.*?)```", re.S)


def read_config(text):
    """The `factory` block of the project's `docs/agents/factory.md`, as a
    dict of strings. A `# comment` after a value and a leading `@` on a login
    are dropped. Old keys are read under their new names."""
    match = CONFIG_BLOCK.search(text or "")
    if not match:
        return {}
    config = {}
    for line in match.group(1).splitlines():
        if ":" not in line or line.lstrip().startswith("#"):
            continue
        key, value = line.split(":", 1)
        value = value.split(" #", 1)[0].strip()
        config[key.strip()] = value.removeprefix("@")
    if "token-budget" in config and "budget" not in config:
        config["budget"] = config.pop("token-budget")
    return config


def autonomy(config):
    value = config.get("autonomy", "doors")
    value = AUTONOMY_ALIASES.get(value, value)
    if value not in AUTONOMY:
        raise ValueError(f"autonomy must be one of {', '.join(AUTONOMY)}, not {value!r}")
    return value


PHASES = ("poc", "build", "live", "maintain")


def phase(config):
    """Where the project is in its life, which sets the bar every task
    builds to (questions.md, "The bar")."""
    value = config.get("phase", "build")
    if value not in PHASES:
        raise ValueError(f"phase must be one of {', '.join(PHASES)}, not {value!r}")
    return value


SCHEDULES = ("hourly", "none")


def schedule(config):
    """`hourly` when a scheduled task runs `/factory-dispatch` every hour, else `none`:
    then nothing runs until someone types `/factory`."""
    value = config.get("schedule", "none")
    if value not in SCHEDULES:
        raise ValueError(f"schedule must be one of {', '.join(SCHEDULES)}, not {value!r}")
    return value


def web_guidance(config):
    """The pinned web-guidance package, `<name>@<exact version>`, or None.
    An agent runs it with `npx`, so a range, a tag or `latest` is refused:
    a project's rules allow only an exact version."""
    value = config.get("web-guidance")
    if not value:
        return None
    if not re.fullmatch(r"(@[\w.-]+/)?[\w.-]+@\d+\.\d+\.\d+", value):
        raise ValueError(f"web-guidance must be <package>@<exact version>, not {value!r}")
    return value


def merge_policy(config):
    value = config.get("merge") or ("human" if autonomy(config) == "supervised" else "agent")
    if value not in MERGE:
        raise ValueError(f"merge must be one of {', '.join(MERGE)}, not {value!r}")
    return value


def merge_method(config):
    value = config.get("merge-method", "merge")
    if value not in MERGE_METHODS:
        raise ValueError(f"merge-method must be one of {', '.join(MERGE_METHODS)}, not {value!r}")
    return value


MODELS = ("haiku", "sonnet", "opus", "fable")
EFFORTS = ("low", "medium", "high", "xhigh", "max")
# Parts of a task that can take their own model or effort, beside the tasks.
PARTS = ("review-read", "review-fix")


def per_task(config, key, allowed):
    """`models` or `effort`: `task=value` pairs, `*` for every task not named.
    Returns the dict as written, checked."""
    pairs = {}
    for part in config.get(key, "").split(","):
        if not part.strip():
            continue
        if "=" not in part:
            raise ValueError(f"{key} takes task=value pairs, not {part.strip()!r}")
        name, value = (s.strip() for s in part.split("=", 1))
        if name != "*" and name not in TASKS and name not in PARTS:
            name = name if name in TASKS else f"{name}-scan"
            if name not in TASKS:
                raise ValueError(f"{key} names an unknown task: {part.split('=')[0].strip()}")
        if value not in allowed:
            raise ValueError(f"{key} values are {', '.join(allowed)}, not {value!r}")
        pairs[name] = value
    return pairs


def run_settings(config, task):
    """The model and effort the orchestrator gives a task's subagent: the
    task's own, else `*`, else nothing (the subagent inherits the session's).
    Review's parts fall back to review's."""
    picked = {}
    for key, allowed, out in (("models", MODELS, "model"), ("effort", EFFORTS, "effort")):
        pairs = per_task(config, key, allowed)
        base = "review" if task in PARTS else task
        value = pairs.get(task) or pairs.get(base) or pairs.get("*")
        if value:
            picked[out] = value
    return picked


def number_setting(config, key, default):
    try:
        return int(str(config.get(key, default)).replace("_", "").replace(",", ""))
    except ValueError:
        raise ValueError(f"{key} must be a whole number, not {config.get(key)!r}")


def fraction_setting(config, key, default):
    """A share between 0 and 1, written as `0.1` or `10%`."""
    raw = str(config.get(key, default)).strip()
    try:
        value = float(raw[:-1]) / 100 if raw.endswith("%") else float(raw)
    except ValueError:
        raise ValueError(f"{key} must be a share such as 0.1 or 10%, not {raw!r}")
    if not 0 <= value < 1:
        raise ValueError(f"{key} must be at least 0 and below 1, not {raw!r}")
    return value


# ── Usage limits ────────────────────────────────────────────────────────────
#
# A subscription has a five-hour and a seven-day limit, shared with everything
# else its owner does. Claude Code reports how much of each is used in the
# `rate_limit_event`s of a session's transcript (`list_events` of the
# claude-code-remote MCP server), under `rate_limit_info.unifiedWindows`. That
# shape is not a public API: when it is missing, the gate stays open.

DEFAULT_USAGE_RESERVE = 0.1
WEEK = timedelta(days=7)
PACES = ("week", "off")


def usage_pace(config):
    """`week` when new work waits while the weekly window runs ahead of an
    even pace through the week, `off` when the week may be spent at any
    pace, down to the reserve (to use up a limit that resets early)."""
    value = config.get("usage-pace", "week")
    if value not in PACES:
        raise ValueError(f"usage-pace must be one of {', '.join(PACES)}, not {value!r}")
    return value


def rate_limit_info(data):
    """The newest `rate_limit_info` anywhere in `data`, as `list_events` or
    `get_session` returns it (oldest first), or None. When the newest carries
    no windows, it takes the windows of the newest one that does, so a bare
    `rejected` or overage still counts alongside the numbers."""
    found = []

    def walk(node):
        if isinstance(node, dict):
            if "unifiedWindows" in node or ("status" in node and "resetsAt" in node):
                found.append(node)
                return
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(data)
    if not found:
        return None
    newest = dict(found[-1])
    if not newest.get("unifiedWindows"):
        with_windows = [n for n in found if n.get("unifiedWindows")]
        if with_windows:
            newest["unifiedWindows"] = with_windows[-1]["unifiedWindows"]
    return newest


def reset_time(node):
    """When a window resets: `resetsAt` in epoch seconds or ISO 8601, or None."""
    value = node.get("resetsAt")
    if value is None or value == "":
        return None
    if isinstance(value, str) and not value.replace(".", "", 1).isdigit():
        return parse_time(value)
    return datetime.fromtimestamp(float(value), timezone.utc)


def usage_gate(info, config, now):
    """Whether the factory may run, given the subscription's usage. Finishing
    comes before starting, so the gate has two levels. `hold` stops all work
    but merges: the five-hour window used past `1 - usage-reserve`, the
    seven-day window used that far, a refused window, or extra usage.
    `hold_new` also stops new work (an issue no run has touched yet, and the
    scans) while the seven-day window is used faster than the week passes:
    its share of the week so far, at least one day's, less the reserve. A
    window past its reset counts for nothing. `until` says when every hold
    lifts on its own. With `usage-pace: off` the seven-day window holds only
    at the reserve, never for its pace."""
    reserve = fraction_setting(config, "usage-reserve", DEFAULT_USAGE_RESERVE)
    paced = usage_pace(config) == "week"
    if not info:
        return {"known": False, "hold": False, "hold_new": False}
    gate = {"known": True, "hold": False, "hold_new": False, "reserve": reserve,
            "why": [], "until": None}

    def hold(why, until, everything=True):
        gate["hold"] = gate["hold"] or everything
        gate["hold_new"] = True
        gate["why"].append(why)
        if until and (gate["until"] is None or until > gate["until"]):
            gate["until"] = until

    def live(node):
        resets = reset_time(node)
        return resets is None or resets > now

    windows = {name: w for name, w in (info.get("unifiedWindows") or {}).items()
               if isinstance(w, dict) and live(w)}
    for name, window in windows.items():
        if window.get("status") == "rejected":
            hold(f"the {name} limit is spent", reset_time(window))
    five = windows.get("five_hour")
    if five and five.get("utilization") is not None:
        used = float(five["utilization"])
        gate["five_hour"] = used
        if reset_time(five):
            gate["five_hour_resets"] = stamp(reset_time(five))
        if used >= 1 - reserve:
            hold(f"{used:.0%} of the five-hour limit is used, the factory stops at "
                 f"{1 - reserve:.0%}", reset_time(five))
    week = windows.get("seven_day")
    if week and week.get("utilization") is not None:
        used, resets = float(week["utilization"]), reset_time(week)
        gate["seven_day"] = used
        if resets:
            gate["seven_day_resets"] = stamp(resets)
        if resets is None or not paced:
            if used >= 1 - reserve:
                hold(f"{used:.0%} of the weekly limit is used, the factory stops at "
                     f"{1 - reserve:.0%}", resets)
        else:
            elapsed = min(1.0, max(1 / 7, 1 - (resets - now) / WEEK))
            pace = (1 - reserve) * elapsed
            gate["weekly_pace"] = round(pace, 3)
            if used >= pace:
                # The pace reaches `used` when (1 - reserve) * elapsed = used.
                catch_up = (resets - WEEK * (1 - used / (1 - reserve))
                            if used < 1 - reserve else resets)
                hold(f"{used:.0%} of the weekly limit is used, ahead of the {pace:.0%} the "
                     f"week so far allows", max(catch_up, now), everything=used >= 1 - reserve)
    top_live = live(info)
    # Without the windows (a get_session result) only the status is known. A
    # refused limit stops all work; `allowed_warning` only says a threshold
    # (such as 75% of the week) is passed, which says nothing of the pace, so
    # it holds new work and lets started work finish.
    if not info.get("unifiedWindows") and top_live and \
            info.get("status") in ("rejected", "allowed_warning"):
        hold(f"the {info.get('rateLimitType', 'usage')} limit reports {info['status']}",
             reset_time(info), everything=info["status"] == "rejected")
    # Extra usage is paid past the limits: the factory never spends it. `overage`
    # says whether the account could, so a report can warn that only the hold
    # stands between a long batch and the bill.
    status = info.get("overageStatus")
    gate["overage"] = "unknown" if status is None else "off" if status == "rejected" else "on"
    if info.get("isUsingOverage") and top_live:
        hold("the account is spending extra usage, which the factory never does",
             reset_time(info))
    gate["why"] = "; ".join(gate["why"]) or None
    gate["until"] = stamp(gate["until"]) if gate["until"] else None
    return gate


def read_usage(path, config, now):
    """The usage gate from a file holding what `list_events` or `get_session`
    returned, or None without a file. A file it can't read leaves the gate
    open, with the reason in `error`, so the run still plans and merges."""
    if not path:
        return None
    fraction_setting(config, "usage-reserve", DEFAULT_USAGE_RESERVE)
    usage_pace(config)
    try:
        with open(path) as fh:
            return usage_gate(rate_limit_info(json.load(fh)), config, now)
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        return {"known": False, "hold": False, "hold_new": False,
                "error": f"{error.__class__.__name__}: {error}"}


def scans_enabled(config):
    listed = config.get("scans", ", ".join(DEFAULT_SCANS))
    names = {s.strip() for s in listed.split(",") if s.strip()} - {"none"}
    names = {n if n.endswith("-scan") or n == "retro" else f"{n}-scan" for n in names}
    unknown = names - set(SCANS)
    if unknown:
        raise ValueError(f"unknown scans: {', '.join(sorted(unknown))}")
    return [s for s in SCANS if s in names]


def addressee(config, owner):
    """Who a wait is for: `po` for product calls, `dev` for the rest."""
    return config.get(owner) or config.get("fallback")


# ── Time ────────────────────────────────────────────────────────────────────

def parse_time(stamp):
    return datetime.fromisoformat(stamp.replace("Z", "+00:00"))


def stamp(when):
    return when.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# ── Markers ─────────────────────────────────────────────────────────────────
# `<!-- agent:<kind> key=value ... -->`. A marker without its required fields,
# such as an example pasted from the docs, is not state.

MARKER = re.compile(r"<!--\s*agent:([a-z-]+)((?:\s+[a-z-]+=\S*)*)\s*-->")
REQUIRED = {
    "run": ("task", "outcome", "next", "tokens", "at"),
    "wait": ("reason", "resume", "at"),
    "scan": ("kind", "at"),
    "session": ("id", "for", "at"),
    "log": (),
    "revoke": ("at",),
    "usage": ("five-hour", "seven-day", "at"),
}


def markers_in(comment, kind=None):
    found = []
    for match in MARKER.finditer(comment["body"]):
        fields = dict(pair.split("=", 1) for pair in match.group(2).split())
        fields["kind_"] = match.group(1)
        fields["comment_at"] = comment["createdAt"]
        if kind is not None and fields["kind_"] != kind:
            continue
        if fields["kind_"] not in REQUIRED:
            continue
        if any(key not in fields for key in REQUIRED[fields["kind_"]]):
            continue
        try:
            if "tokens" in fields:
                int(fields["tokens"])
            if "at" in fields:
                parse_time(fields["at"])
        except ValueError:
            continue
        found.append(fields)
    return found


def markers(comments, kind=None):
    """Every marker in comments from people with write access, oldest first.
    The factory writes as one of them; anyone else's marker is only text."""
    ordered = sorted((c for c in comments if c.get("association") in WRITE_ACCESS),
                     key=lambda c: parse_time(c["createdAt"]))
    return [m for c in ordered for m in markers_in(c, kind)]


def trusted(comments, me):
    """The comments `me` or someone with write access wrote. The rest are
    data for a task to read, never state or answers."""
    return [c for c in comments if c["author"] == me or c.get("association") in WRITE_ACCESS]


def is_factory_comment(comment):
    """A comment carrying a well-formed `agent:` marker. Quoting `<!-- agent:`
    in prose is not enough."""
    return MARKER.search(comment["body"]) is not None


def human_after(comments, me, when):
    """Comments a person with write access wrote after `when`, other than the
    factory's own run comments. The person running the factory counts too:
    the factory writes as them, and its comments carry markers theirs don't."""
    return [c for c in comments
            if c.get("association") in WRITE_ACCESS
            and not is_factory_comment(c) and parse_time(c["createdAt"]) > when]


# ── What a task sees ────────────────────────────────────────────────────────
# A task reads its item through `fetch --for <task>`: enough to do the task,
# and nothing that argues it toward an earlier run's conclusion. Humans'
# comments and the issue body always stay. Of the factory's own comments a
# task sees the runs named below, the wait it resumes, and, for implement,
# everything since its own last run. Review and QA judge the PR cold, so the
# builder's PR body is out of their view.

SEES_RUNS = {
    "explore": set(),
    "spec": {"explore", "spec"},
    "design": {"design"},
    "architecture": {"architecture"},
    "implement": None,  # every factory comment after its own last run
    "review": set(),
    "qa": set(),
    "update-branch": set(),
}
COLD = {"review", "qa"}
REFRESH_BODY = {"implement", "update-branch"}  # tasks that see the PR body and may rewrite it

# The settings each task's brief carries, beside `autonomy` and `phase`.
TASK_SETTINGS = {
    "explore": ["start"],
    "spec": [],
    "design": ["design", "web-guidance", "preview"],
    "architecture": [],
    "implement": ["check", "regenerate", "web-guidance"],
    "review": ["check", "design-lint", "web-guidance"],
    "qa": ["start", "deploy-check", "scenarios", "scenario-bar"],
    "update-branch": ["check", "regenerate"],
    "architecture-scan": [],
    "design-scan": ["start", "web-guidance"],
    "retro": [],
    "usage-scan": ["start", "scenarios"],
}


def view(item, task, me):
    """The item as `task` should read it: the comments it sees, the PR body
    only when it is not cold, and `hidden` saying what was left out. A
    comment is the factory's only when `me` or someone with write access
    wrote it; anyone else's marker is text, so it can neither hide a run's
    findings nor stand in for one."""
    if task not in SEES_RUNS:
        raise ValueError(f"no view for task {task!r}")
    comments = sorted(item["comments"], key=lambda c: parse_time(c["createdAt"]))

    def ours(c):
        return (c["author"] == me or c.get("association") in WRITE_ACCESS) and is_factory_comment(c)

    since = None
    if SEES_RUNS[task] is None:
        own = [c for c in comments
               if ours(c) and any(m["task"] == task for m in markers_in(c, "run"))]
        since = parse_time(own[-1]["createdAt"]) if own else None
    kept, hidden = [], 0
    for c in comments:
        if not ours(c):
            kept.append(c)
            continue
        runs = {m["task"] for m in markers_in(c, "run")}
        resumes = any(w["resume"] == task for w in markers_in(c, "wait"))
        if SEES_RUNS[task] is None:
            seen = since is None or parse_time(c["createdAt"]) >= since
        else:
            seen = bool(runs & SEES_RUNS[task])
        if seen or resumes:
            kept.append(c)
        else:
            hidden += 1
    cold = task in COLD and item["kind"] == "pr"
    out = {**item, "comments": kept, "body": "" if cold else item["body"]}
    out["hidden"] = {"factory_comments": hidden, "pr_body": cold}
    if task == "review" and item["kind"] == "pr":
        out["last_review"] = last_review(comments, ours)
    return out


def last_review(comments, ours):
    """The head and time of the factory's latest review of this PR, read only
    from its own run markers, so a second round can read just what is new. A
    `bredvid-review` marker anyone else writes moves nothing: review never
    sees the factory's comments, so it must not trust one it finds."""
    for c in reversed(comments):
        if not ours(c):
            continue
        for m in markers_in(c, "run"):
            if m["task"] == "review" and m.get("head"):
                return {"head": m["head"], "at": c["createdAt"]}
    return None


def task_settings(config, task):
    if task not in TASK_SETTINGS:
        raise ValueError(f"no settings for task {task!r}")
    picked = {"autonomy": autonomy(config), "phase": phase(config)}
    web_guidance(config)
    picked.update({k: config[k] for k in TASK_SETTINGS[task] if k in config})
    return picked


# ── Items ───────────────────────────────────────────────────────────────────

LINKS = re.compile(rf"\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#{REF}\b", re.I)
DEPENDS = re.compile(rf"\b(?:blocked by|depends on)\b:?((?:\s*,?\s*(?:and\s+)?#(?:\d+|{KEY}))+)", re.I)


def closes(body):
    """The issues a PR body closes with one of GitHub's keywords."""
    return [item_id(n) for n in LINKS.findall(body or "")]


ISSUE_OF_PR = re.compile(rf"<!--\s*agent-issue:\s*{REF}\s*-->", re.I)


def pr_issue(body):
    """The issue a PR is for: the factory's own marker, else the first issue
    its body closes (a PR that closes a parent and its tickets names the
    parent first)."""
    match = ISSUE_OF_PR.search(body or "")
    if match:
        return item_id(match.group(1))
    found = closes(body)
    return found[0] if found else None


def only_closes(body, n):
    """A PR body that closes issue `n` and no other: other closing keywords
    become plain references, so merging never closes an issue by accident."""
    def keep(match):
        return match.group(0) if item_id(match.group(1)) == n else f"Refs #{match.group(1)}"
    return LINKS.sub(keep, body or "")


def factory_pr_body(text, n):
    """The PR body as the factory writes it: closing issue `n` and no other,
    with the marker that binds the PR to its issue at the end. A local issue
    gets the marker alone: GitHub can't close it, and a tracker's key after a
    closing word may close the tracker's ticket on merge."""
    body = only_closes(text, n)
    body = re.sub(rf"(?im)^\s*closes #{re.escape(str(n))}\s*$|<!--\s*agent-issue:\s*\S+?\s*-->",
                  "", body).rstrip()
    if is_local(n):
        return f"{body}\n\n<!-- agent-issue: {n} -->\n"
    return f"{body}\n\nCloses #{n}\n<!-- agent-issue: {n} -->\n"


def dependencies(body):
    found = []
    for group in DEPENDS.findall(body or ""):
        found += [item_id(n) for n in re.findall(rf"#{REF}", group, re.I)]
    return found


def labels_of(item):
    return set(item["labels"])


def bot_labels(events):
    """The `agent:*` labels, `agent:spec` apart, whose latest `labeled`
    event was by a bot not in `trusted-bots`: an untrusted app may file an
    issue for the factory, and never steer it past the spec."""
    last = {}
    for event in events:
        if event.get("event") == "labeled":
            last[(event.get("label") or {}).get("name")] = event.get("actor") or {}
    return {name for name, actor in last.items()
            if name and name.startswith(PREFIX) and name != PREFIX + "spec"
            and actor.get("type") == "Bot" and actor.get("login") not in TRUSTED_BOTS}


def trigger(item):
    """The `agent:<task>` label on an item, the one furthest along."""
    names = labels_of(item)
    tasks = [t for t in CHAIN if PREFIX + t in names]
    return tasks[-1] if tasks else None


def lost_wait(item, issue=None, pr=None):
    """The wait label an item still waits under when a human took it off:
    its latest wait has no run since on either half of the issue and its PR
    (a resumed run may write its marker on the other half), and neither half
    carries a task, wait, lock or pause label. None otherwise."""
    busy = {PREFIX + t for t in TASKS} | {NEEDS_HUMAN, BLOCKED, IN_PROGRESS, PAUSED}
    if any(labels_of(half) & busy for half in (item, issue, pr) if half):
        return None
    wait = last_wait(item["comments"])
    if not wait:
        return None
    runs = history(issue if issue is not None else (item if item["kind"] == "issue" else None),
                   pr if pr is not None else (item if item["kind"] == "pr" else None))
    if runs and parse_time(runs[-1]["at"]) > parse_time(wait["at"]):
        return None
    return BLOCKED if wait["reason"] == "blocked" else NEEDS_HUMAN


def restore_wait(gh, item, issue=None, pr=None):
    """Put back the wait label a human removed, often right after answering,
    so the answer is read and the work goes on instead of dropping out of
    the queue."""
    label = lost_wait(item, issue, pr)
    if label:
        gh.add_labels(item["number"], [label])
        item["labels"] = list(item["labels"]) + [label]


def last_wait(comments):
    waits = markers(comments, "wait")
    return waits[-1] if waits else None


def answered(item, me):
    """The latest wait on the item, once a human has answered it in a comment.
    None while it waits."""
    wait = last_wait(item["comments"])
    if not wait:
        return None
    if human_after(item["comments"], me, parse_time(wait["at"])):
        return wait
    return None


def neutral(text):
    """Text a person typed elsewhere, made safe to post as the factory's
    account: a marker in it would read as the factory's own state."""
    return text.replace("<!--", "&lt;!--")


HANGUL_FILLERS = "\u115f\u1160\u3164\uffa0"  # letters by category, blank on screen


def signature(name):
    """A person's display name as the panel signs a GitHub comment with it:
    letters, spaces and `.'-` only, so no marker, markdown, mention, link,
    issue reference or hidden character gets through, at most 60 characters.
    A page's opaque user id (`u_` and a long run of id characters) is no
    name: it signs nothing rather than a garbled id."""
    if re.fullmatch(r"\s*u_[A-Za-z0-9_-]{16,}\s*", str(name or "")):
        return ""
    text = unicodedata.normalize("NFC", str(name or ""))
    text = "".join(c if (unicodedata.category(c)[0] in "LM" and c not in HANGUL_FILLERS) or c in ".'-"
                   else " " for c in text)
    text = re.sub(r"\.(?=\S)", " ", text)  # no dotted host such as www.x.com
    return re.sub(r"\s+", " ", text).strip()[:60].strip()


def page_answers(wait):
    """Whether a person on the intake page may answer this wait. Only a
    task's own question (a blocked run, not a blocked merge) and the spec's
    approval are theirs; a merge gate, a one-way door and a limit stay the
    owner's, whom the relayed answer would otherwise speak for."""
    return (wait["reason"] == "blocked" and wait["resume"] != "merge") or \
        (wait["reason"] == "gate" and wait["resume"] == "spec")


def history(issue, pr):
    """Run markers on the issue and its PR, oldest first."""
    comments = (issue or {}).get("comments", []) + (pr or {}).get("comments", [])
    return markers(comments, "run")


def since_limit_lifted(issue, pr, me):
    """The run markers that count toward the limits. A human who answers a
    limit takes responsibility for another lap, so counting restarts."""
    comments = (issue or {}).get("comments", []) + (pr or {}).get("comments", [])
    runs = markers(comments, "run")
    limits = [w for w in markers(comments, "wait") if w["reason"] == "limit"]
    if not limits:
        return runs
    lifted = None
    for wait in limits:
        if human_after(comments, me, parse_time(wait["at"])):
            lifted = parse_time(wait["at"])
    if lifted is None:
        return runs
    return [r for r in runs if parse_time(r["at"]) > lifted]


def plan_of(issue):
    """The tasks spec planned before implement. Read from the latest spec
    run's marker; from the body only when its author has write access, since
    anyone else can edit their own issue after a collaborator labelled it.
    None (every task runs) when neither says."""
    if not issue:
        return None
    specs = [m for m in markers(issue.get("comments", []), "run")
             if m["task"] == "spec" and "plan" in m]
    if specs:
        return [t for t in specs[-1]["plan"].split(",") if t and t != "none"]
    if issue.get("association") not in WRITE_ACCESS:
        return None
    match = re.search(r"<!--\s*agent-plan:\s*([^>]*?)\s*-->", issue.get("body", ""))
    if not match:
        return None
    return [t.strip() for t in match.group(1).split(",") if t.strip()]


# ── Transitions ─────────────────────────────────────────────────────────────

def next_after_spec(plan):
    for task in ("design", "architecture"):
        if plan is None or task in plan:
            return task
    return "implement"


def default_next(task, plan):
    return {
        "explore": "spec",
        "spec": next_after_spec(plan),
        "design": "architecture" if plan is None or "architecture" in plan else "implement",
        "architecture": "implement",
        "implement": "review",
        "update-branch": "review",
        "review": "qa",
        "qa": "merge",
    }.get(task)


ALLOWED_NEXT = {
    "explore": {"spec", "implement"},
    # review and qa only when spec rewrote a criterion of an issue with a PR
    "spec": {"design", "architecture", "implement", "review", "qa"},
    "design": {"architecture", "implement"},
    "architecture": {"implement"},
    "implement": {"review"},
    "update-branch": {"review", "qa", "merge"},
    "review": {"qa"},
    "qa": {"merge"},
}
ALLOWED_BACK = {
    "design": {"spec"},
    "architecture": {"spec", "design"},
    "implement": {"spec", "design", "architecture"},
    "review": {"implement", "spec"},
    "qa": {"implement", "review"},
    "update-branch": {"implement"},
}
# Tasks whose decision on an acceptance criterion sends the issue to spec
# before QA judges the old text.
CRITERION_TASKS = {"architecture", "implement", "review"}
# A token count this round was guessed, not read from the Agent tool.
ROUND_TOKENS = 10_000
ON_PR = {"update-branch", "review", "qa", "merge"}


def reviewed_head(pr):
    """True when the PR's latest code-changing or reviewing run is a review
    that went forward at the PR's current head."""
    for run in reversed(markers((pr or {}).get("comments", []), "run")):
        if run["task"] in ("implement", "update-branch", "review"):
            return run["task"] == "review" and run["outcome"] == "forward" \
                and run.get("head") == (pr or {}).get("head")
    return False


def limit_hit(runs, task, outcome, target, tokens, budget, failed):
    returns = sum(1 for r in runs if r["outcome"] == "back" and r["next"] == "implement")
    returns += outcome == "back" and target == "implement"
    fails = [n for r in runs for n in r.get("failed", "").split(",") if n] + [str(n) for n in failed]
    repeated = sorted({n for n in fails if fails.count(n) >= MAX_QA_FAILURES}, key=int)
    spent = sum(int(r["tokens"]) for r in runs) + tokens
    if repeated:
        return f"QA failed acceptance criterion {repeated[0]} {MAX_QA_FAILURES} times."
    if len(runs) + 1 > MAX_RUNS:
        return f"Hit the limit of {MAX_RUNS} runs on one issue."
    if returns > MAX_RETURNS:
        return f"Hit the limit of {MAX_RETURNS} returns to implement."
    if spent > budget:
        return f"Spent {spent} of {budget} tokens on this issue."
    return None


def preview_on(config):
    """`preview: on`: the owner sees the design's sketch before implement."""
    value = str(config.get("preview", "off")).strip().lower()
    if value not in ("on", "off"):
        raise ValueError(f"preview is on or off, not {value!r}")
    return value == "on"


def resumes_gate(issue, pr, task):
    """True when this run of `task` follows its own gate, which a human has
    answered since, with no return to the task in between: the answer is the
    approval."""
    comments = (issue or {}).get("comments", []) + (pr or {}).get("comments", [])
    waits = markers(comments, "wait")
    if not waits:
        return False
    wait = waits[-1]
    if wait["reason"] != "gate" or wait["resume"] != task:
        return False
    at = parse_time(wait["at"])
    if not human_after(comments, None, at):
        return False
    if any(parse_time(r["at"]) > at for r in markers(comments, "revoke")):
        return False  # the owner asked for a change instead: the gate waits for a new answer
    return not any(r["outcome"] == "back" and r["next"] == task and parse_time(r["at"]) > at
                   for r in markers(comments, "run"))


def approvers(issue, pr):
    """Who answered the latest door or gate wait on the issue or its PR."""
    comments = (issue or {}).get("comments", []) + (pr or {}).get("comments", [])
    waits = [w for w in markers(comments, "wait") if w["reason"] in ("door", "gate")]
    if not waits:
        return set()
    return {c["author"] for c in human_after(comments, None, parse_time(waits[-1]["at"]))}


def pending_doors(decisions, approved=frozenset()):
    """One-way doors no human has approved. An approval counts only when the
    login it names answered the latest wait."""
    return [d for d in decisions if d.get("door") == "one-way"
            and (not d.get("approved_by") or d["approved_by"] not in approved)]


NEEDS_HEAD = {"implement", "review", "qa", "update-branch"}


def validate(result):
    """Refuse a result `apply` could only half carry out, before it writes."""
    task, outcome = result.get("task"), result.get("outcome")
    if not isinstance(result.get("comment", ""), str):
        raise ValueError("comment must be Markdown text")
    for d in result.get("decisions") or []:
        if not isinstance(d, dict) or not all(isinstance(d.get(k), str) and d[k].strip()
                                              for k in ("title", "answer", "reason")):
            raise ValueError("each decision needs a title, an answer and a reason")
        if d.get("door", "two-way") not in ("one-way", "two-way"):
            raise ValueError(f"door must be one-way or two-way, not {d.get('door')!r}")
        if d.get("criterion") is not None and not str(d["criterion"]).isdigit():
            raise ValueError("a decision's criterion is the acceptance criterion's number")
    for q in result.get("questions") or []:
        if not isinstance(q, dict) or not all(isinstance(q.get(k), str) for k in ("question", "recommended", "reason")):
            raise ValueError("each question needs question, recommended and reason")
    for i, t in enumerate(result.get("tickets") or []):
        if not isinstance(t, dict) or not t.get("title") or not t.get("body"):
            raise ValueError("each ticket needs a title and a body")
        if any(not isinstance(d, int) or not 0 <= d < i for d in t.get("depends_on") or []):
            raise ValueError("depends_on counts tickets from 0 and names only earlier ones")
    for c in result.get("inline") or []:
        if not isinstance(c, dict) or not c.get("path") or not str(c.get("line", "")).isdigit() or not c.get("body"):
            raise ValueError("each inline finding needs path, line and body")
    for p in result.get("proposals") or []:
        if not isinstance(p, dict) or not p.get("title") or not p.get("body"):
            raise ValueError("each proposal needs a title and a body")
        if p.get("door") is not None and p["door"] not in ("one-way", "two-way"):
            raise ValueError(f"a proposal's door is one-way or two-way, not {p['door']!r}")
        if p.get("size") is not None and p["size"] not in ("S", "M", "L"):
            raise ValueError(f"a proposal's size is S, M or L, not {p['size']!r}")
        if not isinstance(p.get("paths", []), list) or \
                not all(isinstance(x, str) and x.strip() for x in p.get("paths", [])):
            raise ValueError("a proposal's paths is a list of the files or folders it would change")
    for r in result.get("resolved") or []:
        if not isinstance(r, dict) or not str(r.get("number", "")).strip() or not r.get("reason"):
            raise ValueError("each resolved proposal needs its number and a reason")
    if (result.get("proposals") or result.get("resolved")) and task not in SCANS:
        raise ValueError("only a scan files or resolves proposals")
    found = result.get("found_on_main") or []
    if not isinstance(found, list) or not all(
            isinstance(f, dict) and all(isinstance(f.get(k), str) and f[k].strip() for k in ("title", "body"))
            for f in found):
        raise ValueError("found_on_main is a list of faults, each with a title and a body")
    if any(not isinstance(f.get("signature", ""), str) or not isinstance(f.get("stops", False), bool)
           for f in found):
        raise ValueError("a fault's signature is text and its stops is true or false")
    if "approved" in result and (task != "design" or not isinstance(result["approved"], bool)):
        raise ValueError("approved is design's true or false: the human approved the sketch as it is")
    plays = result.get("scenarios")
    if plays is not None:
        if task not in ("qa", "usage-scan") or not isinstance(plays, list) or not all(
                isinstance(x, dict) and isinstance(x.get("name"), str) and x["name"].strip()
                and isinstance(x.get("plays"), int) and isinstance(x.get("satisfied"), int)
                and 0 <= x["satisfied"] <= x["plays"] and x["plays"] > 0 for x in plays):
            raise ValueError("scenarios is QA's list of {name, plays, satisfied}, "
                             "satisfied at most plays")
    for field in ("found", "fixed"):
        if field in result and (task != "review" or not isinstance(result[field], int)
                                or isinstance(result[field], bool) or result[field] < 0):
            raise ValueError(f"{field} is review's count of findings, a whole number of 0 or more")
    steps = result.get("human_steps") or []
    if not isinstance(steps, list) or not all(isinstance(x, str) and x.strip() for x in steps):
        raise ValueError("human_steps is a list of steps, each one line of text")
    if outcome in ("forward", "back") and task in NEEDS_HEAD and task != "implement" \
            and not result.get("head"):
        raise ValueError(f"{task} must return the head it verified or produced")
    if outcome == "forward" and task in ("implement", "update-branch") and not result.get("branch"):
        raise ValueError(f"{task} must return the branch it committed to")


def decide(result, issue, pr, config, me, now, resume=None):
    """What a run's result does to GitHub: the next label and where it goes,
    the run marker, and any wait. Pure: `apply` carries it out, and refuses a
    result this raises on before it writes anything.

    `issue` is the issue the work is for, `pr` its PR or None, `resume` the
    task an `update-branch` run interrupted."""
    task, outcome = result.get("task"), result.get("outcome")
    if task not in AGENT_TASKS:
        raise ValueError(f"unknown task {task!r}")
    validate(result)
    level = autonomy(config)
    plan = result["plan"] if result.get("plan") is not None else plan_of(issue)
    tokens = int(result.get("tokens") or 0)
    failed = [int(n) for n in result.get("failed") or []]
    approved = approvers(issue, pr)
    doors = pending_doors(result.get("decisions") or [], approved)
    wait = None
    target = None

    if task in SCANS:
        if outcome not in ("done", "blocked"):
            raise ValueError(f"a scan ends done or blocked, not {outcome!r}")
    elif outcome in ("forward", "back") and task in CRITERION_TASKS and \
            any(d.get("criterion") is not None for d in result.get("decisions") or []):
        # A decision that changes what a criterion asks goes to spec now, so
        # QA never judges the old text against a build that differs by design.
        outcome, target = "back", "spec"
    elif outcome == "forward":
        target = result.get("next") or (resume if task == "update-branch" and resume else None) \
            or default_next(task, plan)
        if target not in ALLOWED_NEXT.get(task, set()):
            raise ValueError(f"{task} cannot go forward to {target!r}")
        if task == "spec" and target in ("review", "qa") and pr is None:
            raise ValueError("spec goes forward to review or qa only on an issue with an open PR")
        if task == "spec" and target == "qa" and not reviewed_head(pr):
            target = "review"  # review always runs: QA only on a head review checked
        if task == "explore" and target == "implement" and level == "supervised":
            target = "spec"
        if target == "design" and config.get("design") == "off":
            target = "architecture" if plan is None or "architecture" in plan else "implement"
    elif outcome == "back":
        target = result.get("next")
        if target not in ALLOWED_BACK.get(task, set()):
            raise ValueError(f"{task} cannot go back to {target!r}")
        if task == "review" and target == "spec" and \
                not any(d.get("criterion") is not None for d in result.get("decisions") or []):
            raise ValueError("review goes back to spec only with a decision on a criterion")
    elif outcome == "done":
        if task != "explore" or not result.get("duplicate_of"):
            raise ValueError("only explore ends done, when it closes a duplicate")
    elif outcome != "blocked":
        raise ValueError(f"outcome must be forward, back, done or blocked, not {outcome!r}")
    if failed and task != "qa":
        raise ValueError("failed criteria come from QA")

    if outcome == "blocked":
        wait = {"reason": "blocked", "resume": task,
                "why": "This run cannot go on until a human unblocks it."}
    elif outcome == "done" and task == "explore" and level == "supervised" \
            and not resumes_gate(issue, pr, task):
        wait = {"reason": "gate", "resume": task,
                "why": f"Explore found this a duplicate of #{result['duplicate_of']}. Say "
                       "\"yes\" to close it, or say why it isn't one."}
    elif task == "spec" and outcome == "forward" and level == "supervised" \
            and not resumes_gate(issue, pr, "spec"):
        wait = {"reason": "gate", "resume": "spec",
                "why": "The spec is ready for a human's approval before anything is built."
                       + (" Approving it approves its one-way doors too." if doors else "")}
    elif doors_wait(level) and doors:
        wait = {"reason": "door", "resume": task,
                "why": f"{len(doors)} one-way door{'s' if len(doors) > 1 else ''} "
                       "need a human's approval before the factory builds on "
                       f"{'them' if len(doors) > 1 else 'it'}."}
    elif task == "design" and outcome == "forward" and preview_on(config) \
            and not (result.get("approved") and resumes_gate(issue, pr, "design")):
        wait = {"reason": "gate", "resume": "design",
                "why": "The sketch is ready. Does it hit what you want? Answer \"yes\", or say "
                       "what to change, before anything is built."}
    elif task == "qa" and outcome == "forward" and merge_policy(config) == "human":
        wait = {"reason": "gate", "resume": "implement",
                "why": "QA passed. The PR is ready for a human to review and merge. "
                       "Merge it, or say in a comment what to change."}

    if task not in SCANS:
        runs = since_limit_lifted(issue, pr, me)
        budget = number_setting(config, "budget", DEFAULT_BUDGET)
        why = limit_hit(runs, task, outcome, target, tokens, budget, failed)
        if why:
            again = task if (wait or task == "spec" and result.get("tickets")) else (target or task)
            wait = {"reason": "limit", "resume": again,
                    "why": why + (" " + wait["why"] if wait else "")}

    shown_next = "human" if wait else (target or "none")
    marker = (f"<!-- agent:run task={task} outcome={outcome} next={shown_next}"
              f" tokens={tokens} at={stamp(now)}")
    if result.get("tokens_estimated") or (tokens and tokens % ROUND_TOKENS == 0):
        marker += " estimated=1"
    if result.get("head"):
        marker += f" head={result['head']}"
    if failed:
        marker += " failed=" + ",".join(str(n) for n in failed)
    if result.get("clean"):
        marker += " clean=1"
    for field in ("found", "fixed"):
        if field in result:
            marker += f" {field}={result[field]}"
    if result.get("scenarios"):
        plays = sum(x["plays"] for x in result["scenarios"])
        marker += f" satisfaction={sum(x['satisfied'] for x in result['scenarios']) / plays:.2f}"
    if resume:
        marker += f" resume={resume}"
    if task == "spec" and result.get("plan") is not None:
        marker += " plan=" + (",".join(result["plan"]) or "none")
    marker += " -->"
    if wait:
        marker += f"\n<!-- agent:wait reason={wait['reason']} resume={wait['resume']} at={stamp(now)} -->"

    has_pr = pr is not None or (task == "implement" and bool(result.get("branch")))
    if task in SCANS:
        where = "log"
    elif outcome == "back" and target in ISSUE_TASKS and target != "implement":
        where = "issue"  # the task it goes back to reads the issue
    elif task in ON_PR or (task == "implement" and has_pr):
        where = "pr"
    else:
        where = "issue"
    add = None
    if wait:
        add = BLOCKED if wait["reason"] == "blocked" else NEEDS_HUMAN
    elif target and not (task == "spec" and result.get("tickets")):
        add = PREFIX + target
    # A wait's label goes where its comment is, so the answer is read there.
    # The next task runs on the PR once there is one, on the issue before.
    if wait:
        label_where = where if where != "log" else None
    elif target:
        label_where = "pr" if (target in ON_PR or (target == "implement" and has_pr)) else "issue"
    else:
        label_where = None
    return {
        "task": task,
        "target": target,
        "wait": wait,
        "marker": marker,
        "comment_on": where,
        "add_label": add,
        "label_on": label_where,
        "owner": owner_of(result, wait, approved),
        "doors": doors,
        # An approval stands only when its login answered the wait.
        "decisions": [{**d, "approved_by": d.get("approved_by") if d.get("approved_by") in approved
                       else None} for d in result.get("decisions") or []],
    }


def owner_of(result, wait, approved=frozenset()):
    """`po` answers product calls, `dev` the rest."""
    if not wait:
        return None
    doors = pending_doors(result.get("decisions") or [], approved)
    if wait["reason"] == "door" and doors:
        return "po" if all(d.get("owner") == "po" for d in doors) else "dev"
    if wait["reason"] == "gate" and wait["resume"] in ("spec", "design"):
        return "po"
    return "dev"


# ── Comments and decisions ──────────────────────────────────────────────────

def run_number(comments, task):
    return sum(1 for m in markers(comments, "run") if m["task"] == task) + 1


def decision_line(decision, task, level="doors"):
    """One decision as a line under `## Decisions`. Under autonomy `full` a
    one-way door is the factory's call, so it waits for nobody."""
    door = decision.get("door", "two-way")
    if door == "one-way":
        door_text = f"One-way door: {decision.get('locks') or 'hard to walk back'}"
    else:
        door_text = "Two-way door"
    status = ""
    if door == "one-way":
        if decision.get("approved_by"):
            status = f" Approved by @{decision['approved_by']}."
        elif not doors_wait(level):
            status = " Decided by the factory (autonomy `full`)."
        else:
            status = " **Awaiting approval.**"
    rejected = decision.get("rejected")
    rejected = f" Rejected: {rejected}." if rejected else ""
    criterion = decision.get("criterion")
    task = f"{task}, changes acceptance criterion {criterion}" if criterion is not None else task
    return (f"- **{decision['title'].strip()}** ({task}): {decision['answer'].strip()}, "
            f"because {decision['reason'].strip().rstrip('.')}.{rejected} {door_text}.{status}")


DECISIONS_HEADING = "## Decisions"
ORIGINAL = "<details><summary>Original input"


def split_original(body):
    """The body's own part and the collapsed original input below it, as two
    lists of lines. Headings inside the original input are the reporter's
    text, never sections of the issue."""
    lines = (body or "").rstrip("\n").split("\n") if (body or "").strip() else []
    at = next((i for i, line in enumerate(lines) if line.startswith(ORIGINAL)), len(lines))
    head, tail = lines[:at], lines[at:]
    while head and not head[-1].strip():
        head.pop()
    return head, tail


def joined(head, tail):
    return "\n".join(head + ([""] if head and tail else []) + tail).rstrip() + "\n"


def section_end(lines, start):
    return next((i for i in range(start, len(lines)) if lines[i].startswith("## ")), len(lines))


def with_decisions(body, decisions, task, level="doors"):
    """The issue body with each decision recorded under `## Decisions`: a
    decision with the title of one already there replaces it."""
    if not decisions:
        return body
    head, tail = split_original(body)
    if DECISIONS_HEADING not in head:
        head += ([""] if head else []) + [DECISIONS_HEADING, ""]
    start = head.index(DECISIONS_HEADING) + 1
    end = section_end(head, start)
    section = [line for line in head[start:end]]
    for decision in decisions:
        title = f"- **{decision['title'].strip()}**"
        line = decision_line(decision, task, level)
        for i, existing in enumerate(section):
            if existing.startswith(title):
                section[i] = line
                break
        else:
            while section and not section[-1].strip():
                section.pop()
            section = (section or [""]) + [line]
    if section[0].strip():
        section = [""] + section
    return joined(head[:start] + section + ([""] if end < len(head) else []) + head[end:], tail)


def with_section(body, heading, text):
    """The issue body with `## <heading>` holding `text`, replacing the
    section when it is there, else placed above `## Decisions`."""
    head, tail = split_original(body)
    title = f"## {heading}"
    block = [title, "", text.strip()]
    if title in head:
        start = head.index(title)
        end = section_end(head, start + 1)
        head = head[:start] + block + ([""] if end < len(head) else []) + head[end:]
    else:
        at = head.index(DECISIONS_HEADING) if DECISIONS_HEADING in head else len(head)
        before = head[:at]
        while before and not before[-1].strip():
            before.pop()
        head = before + ([""] if before else []) + block + ([""] if at < len(head) else []) + head[at:]
    return joined(head, tail)


def wait_section(decision, result, config):
    wait = decision["wait"]
    who = addressee(config, decision["owner"])
    lines = ["", "### Waiting for a human", "", wait["why"]]
    doors = decision["doors"]
    if wait["reason"] in ("door", "gate") and doors:
        lines += ["", "Approve or change each one-way door:", ""]
        for i, d in enumerate(doors, 1):
            lines.append(f"{i}. **{d['title']}**: {d['answer']}. "
                         f"Locks in: {d.get('locks') or 'hard to walk back'}. "
                         f"_Recommended: yes, because {d['reason'].rstrip('.')}._")
    for i, q in enumerate(result.get("questions") or [], 1):
        if i == 1:
            lines += ["", "Questions:", ""]
        lines.append(f"{i}. {q['question']} _Recommended: {q['recommended']}, "
                     f"because {q['reason'].rstrip('.')}._")
    return "\n".join(lines)


def handoff(decision, config, n, steps=None, proposals=None):
    """The comment's last lines: what runs next on its own, what a human does,
    and what follows once they have. Every run comment ends with them, so a
    reader knows whether to act and what their action sets off. `steps` is
    the issue holding the steps only a human can take outside the factory."""
    hourly = schedule(config) == "hourly"
    wait, target = decision["wait"], decision["target"]
    after = None
    if wait:
        who = addressee(config, decision.get("owner"))
        # Under a local tracker every comment, a PR's too, sits in a file: the
        # answer is text typed below them.
        where = "below the last comment in this file" if tracker(config) == "local" else "in a comment here"
        answer = (f"{'@' + who + ': ' if who else ''}answer {where}; `yes` accepts "
                  "every recommendation")
        auto = "nothing until a human answers here."
        if n is None:
            you = answer + "."
            after = f"the next `{decision['task']}` reads the answer when it runs."
        elif hourly:
            you = answer + "."
            after = (f"the next factory run, within the hour, resumes at `{wait['resume']}` "
                     "and carries the work on from there.")
        else:
            you = f"1. {answer}. 2. Type `/factory {n}`."
            after = f"the factory resumes at `{wait['resume']}` and carries the work on from there."
    elif target and n is not None:
        if hourly:
            auto, you = f"`{target}` at the next factory run, within the hour.", "nothing."
        else:
            auto = "nothing: no scheduled task runs the factory."
            you = f"type `/factory {n}`."
            after = f"the factory runs `{target}` and carries the work on from there."
    else:
        auto, you = "nothing.", "nothing; this run finished the work."
    started = (proposals or {}).get("started") or []
    waiting = (proposals or {}).get("waiting") or []
    if started:
        refs = ", ".join(f"#{p}" for p in started)
        auto = (f"{refs} {'start' if len(started) > 1 else 'starts'} at `spec` "
                + ("at the next factory run, within the hour." if hourly
                   else "when someone types `/factory`."))
    if waiting:
        refs = ", ".join(f"#{p}" for p in waiting)
        who = addressee(config, "po")
        you = (f"{'@' + who + ': ' if who else ''}choose which of {refs} to build: add "
               "`agent:spec` to each you want, and close the rest. They change what a "
               "human decides (a one-way door, a large change or a guarded file), so the "
               "factory waits for you.")
    if steps:
        outside = f"the steps in #{steps}, which only a human can take; they hold up nothing here."
        you = (f"nothing for the factory. Outside it: {outside}" if you.startswith("nothing")
               else f"{you} Outside the factory: {outside}")
    lines = ["", "### Next", "", f"- **Automatic:** {auto}", f"- **You:** {you}"]
    if after:
        lines.append(f"- **After that:** {after}")
    return "\n".join(lines)


def comment_body(decision, result, comments, config, n=None, steps=None, proposals=None, found=None):
    task = decision["task"]
    heading = f"## {TITLE[task]} · run {run_number(comments, task)}"
    parts = [decision["marker"], heading, "", result.get("comment", "").strip()]
    if found:
        parts += ["", "### Found on the default branch", ""]
        parts += [f"- #{f['number']}: " + ("filed for triage." if f["new"] else "already filed; seen again.")
                  for f in found]
    if result.get("decisions"):
        parts += ["", "### Decisions", ""]
        parts += [decision_line(d, task, autonomy(config)) for d in decision["decisions"]]
    if proposals and any(proposals.values()):
        parts += ["", "### Proposals", ""]
        for p in proposals.get("started") or []:
            parts.append(f"- #{p}: a two-way door of size S or M that touches no guarded file, "
                         "so the factory builds it.")
        for p in proposals.get("waiting") or []:
            parts.append(f"- #{p}: waits for a human to choose it.")
        for p in proposals.get("closed") or []:
            parts.append(f"- #{p}: closed, it no longer holds.")
    if decision["wait"]:
        parts.append(wait_section(decision, result, config))
    parts.append(handoff(decision, config, n, steps, proposals))
    return "\n".join(parts).rstrip() + "\n"


# ── Queue ───────────────────────────────────────────────────────────────────

def read_order(body):
    """The issue numbers in an `agent:order` marker, first to last."""
    match = ORDER_MARKER.search(body or "")
    if not match:
        return []
    seen, numbers = set(), []
    for n in (int(x) for x in re.findall(r"\d+", match.group(1))):
        if n not in seen:
            seen.add(n)
            numbers.append(n)
    return numbers


def priorities(gh):
    """The order a human set for the factory's work, as {issue: place}: the
    `agent:order` marker in the oldest open `agent:queue` issue that someone
    with write access opened (the control panel keeps it). Work not in it
    comes after, in the factory's own order."""
    try:
        queue = queue_issue(gh)
    except GitHubError:
        return {}
    if not queue:
        return {}
    return {n: place for place, n in enumerate(read_order(queue.get("body")))}


def choose(items, issues, prs, me, config, now, deps_open, scans_due=(), skip=frozenset(),
           priority=None):
    """What can run now, in order: finishing before starting. Started work
    first, the furthest along first (PRs before issues), then `new` work: an
    issue no run has touched, and due scans. `items` are the open items with
    an agent label; `deps_open` holds issue numbers with an open dependency.
    A PR counts only when it carries the factory's `agent` label: `review-pr`
    puts `agent:review` on other people's PRs for a moment while it claims
    them."""
    entries, waiting, running, paused = [], [], [], []
    priority = priority or {}
    with_pr = {pr.get("issue") for pr in prs.values()}
    for item in items:
        n = item["number"]
        names = labels_of(item)
        if n in skip or (item["kind"] == "pr" and PR_LABEL not in names):
            continue
        if IN_PROGRESS in names:
            running.append(n)  # a run holds it, paused or not: its lock still counts and expires
            continue
        parent = issues.get(item.get("issue")) if item["kind"] == "pr" else None
        if PAUSED in names or (parent and PAUSED in labels_of(parent)):
            paused.append(n)
            continue
        if NEEDS_HUMAN in names or BLOCKED in names:
            wait = answered(item, me)
            if not wait:
                waiting.append(n)
                continue
            entry = {"number": n, "task": wait["resume"],
                     "label": NEEDS_HUMAN if NEEDS_HUMAN in names else BLOCKED,
                     "why": "A human answered the wait."}
        else:
            task = trigger(item)
            if task is None:
                if item["kind"] == "issue" and ENTRY in names:
                    entries.append({"number": n, "task": "spec", "label": ENTRY,
                                    "why": f"Labelled {ENTRY}."})
                continue
            if item["kind"] == "issue" and n in deps_open:
                waiting.append(n)
                continue
            entry = {"number": n, "task": task, "label": PREFIX + task,
                     "why": f"Labelled {PREFIX}{task}."}
        if item["kind"] == "pr" and entry["task"] in ("qa", "merge") and item.get("behind"):
            entry.update(task="update-branch", resume=entry["task"],
                         why=entry["why"] + " The branch is behind the default branch first.")
            if entry["label"] == PREFIX + entry["resume"]:
                entry["try_update"] = True  # the conductor tries it before a run does
        if entry["task"] == "merge":
            entry["deterministic"] = True
        if item["kind"] == "pr" and item.get("issue"):
            entry["issue"] = item["issue"]
        entries.append(entry)
    for entry in entries:
        item = issues.get(entry["number"])
        if item and entry["number"] not in with_pr and not history(item, None):
            entry["new"] = True

    def rank(entry):
        # The human's order first, for an issue and its PRs alike; then the
        # factory's own: finishing before starting, furthest along first.
        resumed = entry["label"] in (NEEDS_HUMAN, BLOCKED)
        place = priority.get(entry.get("issue") or entry["number"])
        return (place is None, place or 0, entry.get("new", False),
                -CHAIN.index(entry["task"]), not resumed, order(entry["number"]))

    entries.sort(key=rank)
    entries += [{"number": None, "task": s, "label": None, "new": True,
                 "why": "Due after enough merges."} for s in scans_due]
    return {"run": entries, "waiting": sorted(waiting, key=order),
            "running": sorted(running, key=order), "paused": sorted(paused, key=order)}


def task_list(config, key):
    names = {t.strip() for t in config.get(key, "").split(",") if t.strip()}
    names = {n if n in TASKS else f"{n}-scan" for n in names}
    unknown = names - set(TASKS)
    if unknown:
        raise ValueError(f"{key} names unknown tasks: {', '.join(sorted(unknown))}")
    return names


def batch(entries, config):
    """The first batch to run at once: at most `parallel` tasks, of which at
    most `build-parallel` write code, and at most one of each task named in
    `serial` (tasks that share one running app, such as QA)."""
    size = number_setting(config, "parallel", 3)
    builds = number_setting(config, "build-parallel", 2)
    serial = task_list(config, "serial")
    chosen, building, taken = [], 0, set()
    for entry in entries:
        writes = entry["task"] in ("implement", "update-branch")
        if writes and building >= builds:
            continue
        if entry["task"] in serial and entry["task"] in taken:
            continue
        chosen.append(entry)
        building += writes
        taken.add(entry["task"])
        if len(chosen) >= size:
            break
    return chosen


def scans_due(config, merged_since):
    """The scans whose `scan-every` merges have happened. `merged_since` maps
    each scan to the merges since it last ran."""
    every = number_setting(config, "scan-every", 10)
    if every <= 0:
        return []
    return [s for s in scans_enabled(config) if merged_since.get(s, 0) >= every]


# ── Merge ───────────────────────────────────────────────────────────────────

def checks_state(check_runs, statuses):
    """`success`, `pending` or `failure` over a commit's check runs and
    commit statuses."""
    states = []
    for run in check_runs:
        if run["status"] != "completed":
            states.append("pending")
        elif run.get("conclusion") in ("success", "neutral", "skipped"):
            states.append("success")
        else:
            states.append("failure")
    for status in statuses:
        states.append({"success": "success", "pending": "pending"}.get(status["state"], "failure"))
    if "failure" in states:
        return "failure"
    if "pending" in states:
        return "pending"
    return "success" if states else "none"


NOT_STARTED = "was not started"


def never_ran(gh, check_runs):
    """The reason CI failed without running, when every failed check run is
    a job GitHub never started (billing, a spending limit, no runner); else
    None. A check that ran and failed is the code's; one that never started
    says nothing about it."""
    failed = [r for r in check_runs if r["status"] == "completed"
              and r.get("conclusion") not in ("success", "neutral", "skipped")]
    reasons = []
    for run in failed:
        if not run.get("id"):
            return None
        notes = [a.get("message", "") for a in gh.list(gh.r(f"check-runs/{run['id']}/annotations"))]
        reason = next((m for m in notes if NOT_STARTED in m), None)
        if not reason:
            return None
        reasons.append(reason)
    return reasons[0] if reasons else None


def verified_head(pr):
    """The head QA verified, carried forward through clean `update-branch`
    runs after it. None when no QA has passed since the last change."""
    head = None
    for run in markers(pr["comments"], "run"):
        if run["task"] == "qa" and run["outcome"] == "forward":
            head = run.get("head")
        elif run["task"] == "update-branch" and run["outcome"] == "forward" and run.get("clean") \
                and head is not None:
            head = run.get("head")
        elif run["task"] in ("implement", "update-branch", "review"):
            head = None
    return head


def glob_to_regex(pattern):
    out, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            out, i = out + "(?:.*/)?", i + 3
        elif pattern.startswith("**", i):
            out, i = out + ".*", i + 2
        elif pattern[i] == "*":
            out, i = out + "[^/]*", i + 1
        elif pattern[i] == "?":
            out, i = out + "[^/]", i + 1
        else:
            out, i = out + re.escape(pattern[i]), i + 1
    return re.compile(out + "$")


# The files that hold the factory's own rules and the agents' settings. A human
# reads every change to them before a merge, whatever `human-paths` lists, so
# no run can loosen what binds the next one.
ALWAYS_HUMAN = ["docs/agents/factory.md", "**/AGENTS.md", "**/CLAUDE.md", ".claude/**", ".mcp.json"]


def human_paths(config):
    """The globs a human must see change before a merge (`human-paths`, plus
    `ALWAYS_HUMAN`): a directory ending in `/` covers everything inside it."""
    globs = [g.strip() for g in config.get("human-paths", "").split(",") if g.strip()]
    globs = [g.rstrip("/") + "/**" if g.endswith("/") else g for g in globs]
    return globs + [g for g in ALWAYS_HUMAN if g not in globs]


# One-way doors the conductor sees in a PR's diff, so a door waits on what the
# change does and not only on how a run classed it. Each kind has default
# globs; a project adds its own as `door-paths: <kind>=<glob>, ...`.
DOOR_KINDS = {
    "migration": ["**/migrations/**", "drizzle/**/*.sql", "prisma/migrations/**"],
    "dependency": ["**/package.json", "**/pyproject.toml", "**/requirements*.txt",
                   "**/go.mod", "**/Cargo.toml", "**/Gemfile"],
    "adr": ["docs/adr/**"],
    "api": [],
}
# The kinds that are one-way in each phase. Before anyone outside the team
# relies on the code, a migration and an API are two-way: data can be
# reseeded and every client is ours (ADR-0014).
PHASE_DOORS = {
    "poc": set(),
    "build": {"dependency", "adr"},
    "live": {"migration", "dependency", "adr", "api"},
    "maintain": {"migration", "dependency", "adr", "api"},
}
# Phases where a migration that loses data waits for a human at every
# autonomy level: users' data is the one mistake no later run can fix.
KEEPS_DATA = {"live", "maintain"}
LOSES_DATA = re.compile(r"\b(?:DROP|TRUNCATE|DELETE\s+FROM|RENAME|ALTER\s+COLUMN\s+\S+\s+"
                        r"(?:SET\s+DATA\s+)?TYPE)\b", re.I)
MANIFEST_KEYS = {"name", "version", "description", "main", "type", "private", "license",
                 "node", "npm", "pnpm", "packageManager"}
DEPENDENCY_LINE = re.compile(r'^([+-])\s*"([^"]+)"\s*:\s*"[^"]*"\s*,?\s*$')


def door_paths(config):
    """The globs of each door kind: the defaults and the project's own."""
    kinds = {k: list(v) for k, v in DOOR_KINDS.items()}
    for pair in filter(None, (p.strip() for p in config.get("door-paths", "").split(","))):
        kind, _, glob = pair.partition("=")
        kind, glob = kind.strip(), glob.strip()
        if kind not in kinds or not glob:
            raise ValueError(f"door-paths takes <kind>=<glob> with a kind of "
                             f"{', '.join(DOOR_KINDS)}, not {pair!r}")
        kinds[kind].append(glob.rstrip("/") + "/**" if glob.endswith("/") else glob)
    return kinds


def new_dependencies(patch):
    """The packages a `package.json` patch adds: a `"name": "..."` line added
    whose name no removed line had, leaving out the manifest's own fields and
    scripts that look the same."""
    added, removed = set(), set()
    for line in (patch or "").splitlines():
        m = DEPENDENCY_LINE.match(line)
        if m and m.group(2) not in MANIFEST_KEYS:
            (added if m.group(1) == "+" else removed).add(m.group(2))
    # A script is "name": "command"; a dependency's value starts like a version.
    versions = re.compile(r'^\+\s*"([^"]+)"\s*:\s*"(?:[\^~<>=]*\d|npm:|workspace:|catalog:|'
                          r'github:|git|https?:|file:|link:|\*|latest)')
    looks = {versions.match(l).group(1) for l in (patch or "").splitlines() if versions.match(l)}
    return sorted((added - removed) & looks)


def doors_in(changed, config):
    """The one-way doors a PR's files open in the project's phase, as
    `{"file", "kind", "loses_data"}`: the kinds the phase counts, and in a
    phase that keeps users' data, every migration that drops, truncates,
    deletes, renames or retypes, or that edits, moves or removes an existing
    one. A rename counts at its old path too, and a file GitHub sends without
    its patch counts as the door its kind can be."""
    level, stage = autonomy(config), phase(config)
    kinds = door_paths(config)
    found = []
    for f in changed:
        name, status = f["filename"], f.get("status", "modified")
        paths = [name] + ([f["previous_filename"]] if f.get("previous_filename") else [])
        unseen = "patch" not in f
        for kind, globs in kinds.items():
            if not touched(paths, globs):
                continue
            if kind == "adr" and status == "added":
                continue
            if kind == "dependency" and name.endswith("package.json") and not unseen \
                    and not new_dependencies(f.get("patch")):
                continue
            added = "\n".join(l[1:] for l in (f.get("patch") or "").splitlines()
                              if l.startswith("+"))
            loses = kind == "migration" and stage in KEEPS_DATA \
                and (status != "added" or unseen or bool(LOSES_DATA.search(added)))
            if loses or (kind in PHASE_DOORS[stage] and doors_wait(level)):
                found.append({"file": name, "kind": kind, "loses_data": loses})
            break
    return found


def human_edits(config):
    """The globs where a change to an existing file waits for a human, while
    a new file merges like any other (`human-edits`): guard tests, say, where
    adding one only makes the guard stricter."""
    globs = [g.strip() for g in config.get("human-edits", "").split(",") if g.strip()]
    return [g.rstrip("/") + "/**" if g.endswith("/") else g for g in globs]


def touched(files, globs):
    patterns = [glob_to_regex(g) for g in globs]
    return sorted(f for f in files if any(p.match(f) for p in patterns))


# Line comments by file type, for a gate to tell a change that only
# comments from one a human must read.
COMMENTS = {}
for _exts, _prefixes in (
        (("py", "sh", "bash", "zsh", "yml", "yaml", "toml", "rb", "pl", "r", "tf", "cfg", "ini",
          "conf", "dockerfile", "makefile", "gitignore", "gitleaksignore", "dockerignore",
          "npmrc", "editorconfig", "gitattributes", "codeowners"), ("#",)),
        (("js", "jsx", "ts", "tsx", "mjs", "cjs", "mts", "cts", "go", "rs", "java", "kt", "c",
          "h", "cc", "cpp", "hpp", "cs", "swift", "scala", "dart", "jsonc", "scss", "less",
          "proto"), ("//", "/*", "*")),
        (("css",), ("/*", "*")),
        (("sql", "lua", "hs"), ("--",))):
    COMMENTS.update(dict.fromkeys(_exts, _prefixes))
GATE_DIFF_FILE = 8000    # characters of one file's diff in a gate comment


# Comment lines that still change what a tool does: lint and type-check
# switches, coverage and formatter skips, build tags, encodings, shebangs.
PRAGMA = re.compile(r"eslint-|@ts-|prettier-ignore|biome-ignore|istanbul|[cv]8 ignore|noqa|"
                    r"type:\s*ignore|pylint:|mypy:|shellcheck|nosec|nolint|go:|\+build|@jsx|"
                    r"<reference|coding[:=]|frozen_string_literal|sourceMappingURL|@flow|"
                    r"webpack|vite-ignore|\[\[|\]\]", re.I)


def closes_cleanly(text, start):
    """True when `text` has no `*/` from `start`, or nothing after its first."""
    i = text.find("*/", start)
    return i < 0 or not text[i + 2:].strip()


def is_comment(text, in_block, prefixes):
    """True when the stripped line `text` is blank or a whole comment, with
    no pragma, in a language whose comments start with `prefixes`.
    `in_block`: the line starts inside a `/* */` comment."""
    if not text:
        return True
    if text.startswith("#!") or PRAGMA.search(text):
        return False
    if in_block:
        return closes_cleanly(text, 0)
    if "/*" in prefixes:
        if text.startswith("/*"):
            return closes_cleanly(text, 2)
        if text.startswith("*") and (len(text) == 1 or text[1] in " /"):
            return closes_cleanly(text, 0)  # inside a block opened above the hunk
    return any(text.startswith(p) for p in prefixes if p not in ("/*", "*"))


def block_after(text, in_block):
    """Whether a `/* */` comment is open after the line `text`."""
    i = 0
    while True:
        if in_block:
            j = text.find("*/", i)
            if j < 0:
                return True
            in_block, i = False, j + 2
        else:
            j, k = text.find("/*", i), text.find("//", i)
            if j < 0 or 0 <= k < j:
                return False
            in_block, i = True, j + 2


def comments_only(f):
    """True when every line a file's patch adds or removes is a whole
    comment in the file's language, and no unchanged line moves into or out
    of a block comment (code commented out by an added `/*` and `*/`). A
    file without its patch, or in a language with no comments known here,
    changes content."""
    name = f["filename"].rsplit("/", 1)[-1].lower()
    prefixes = COMMENTS.get(name.rsplit(".", 1)[-1])
    patch = f.get("patch") or ""
    if not prefixes or not any(l[:1] in "+-" and l[1:].strip() for l in patch.splitlines()):
        return False
    blocks = "/*" in prefixes
    state = {"old": False, "new": False}
    for line in patch.splitlines():
        if line.startswith("@@"):
            if state["old"] != state["new"]:
                return False
            state = {"old": False, "new": False}
            continue
        tag, text = line[:1], line[1:].strip()
        if tag == " " or tag == "":
            if state["old"] != state["new"]:
                return False
            if blocks:
                state["old"] = state["new"] = block_after(text, state["new"])
        elif tag in "+-":
            side = "new" if tag == "+" else "old"
            if not is_comment(text, state[side], prefixes):
                return False
            if blocks:
                state[side] = block_after(text, state[side])
    return state["old"] == state["new"]


GATE_SECTION_MAX = 40000  # characters of the guarded files' section; GitHub takes 65536
GATE_NAMES_MAX = 30       # files named in one sentence of a gate


def named(paths, limit=GATE_NAMES_MAX):
    """`a`, `b` and N more: file names for a gate's sentence, neutralised."""
    shown = ", ".join(f"`{neutral(p)}`" for p in paths[:limit])
    return shown + (f" and {len(paths) - limit} more" if len(paths) > limit else "")


def guarded_groups(guarded, changed):
    """Each guarded file once, in one of three groups: `content`, `comments`
    (only comment lines changed) and `renamed` (moved with no change), each a
    file dict from the PR's files. A rename lists under its new name."""
    groups = {"content": [], "comments": [], "renamed": []}
    seen = set()
    for f in changed:
        names = {f["filename"], f.get("previous_filename")} - {None}
        if not names & set(guarded) or f["filename"] in seen:
            continue
        seen |= names
        if f.get("status") == "renamed" and not f.get("patch") \
                and not f.get("additions") and not f.get("deletions"):
            groups["renamed"].append(f)
        else:
            groups["comments" if comments_only(f) else "content"].append(f)
    groups["content"] += [{"filename": g} for g in guarded if g not in seen]
    return groups


def guarded_section(groups):
    """The `### Guarded files` section of a merge gate: content changes first,
    each diff folded, then comment-only changes, then pure renames, within
    GATE_SECTION_MAX. Every name and diff is neutralised: a guarded file's
    text never posts as the factory's marker."""
    budget = GATE_SECTION_MAX

    def plain(f):
        size = f" · +{f.get('additions', 0)} −{f.get('deletions', 0)}" if "additions" in f else ""
        moved = f" (from `{neutral(f['previous_filename'])}`)" if f.get("previous_filename") else ""
        return f"`{neutral(f['filename'])}`{moved}{size}"

    def diff(f, room):
        patch = neutral(f.get("patch") or "")
        if not patch or room < 600:
            why = "GitHub sent no diff" if not patch else "the diff would make this comment too long"
            return f"- {plain(f)}: {why}; read it in the PR's files."
        cut = patch[:min(GATE_DIFF_FILE, room - 500)]
        if len(cut) < len(patch):
            cut += "\n… cut here; the rest is in the PR's files."
        fence = "`" * max(3, 1 + max((len(r) for r in re.findall(r"`+", cut)), default=0))
        size = f" · +{f.get('additions', 0)} −{f.get('deletions', 0)}" if "additions" in f else ""
        summary = f"<code>{html.escape(neutral(f['filename']), quote=False)}</code>{size}" + (
            f" (from <code>{html.escape(neutral(f['previous_filename']), quote=False)}</code>)"
            if f.get("previous_filename") else "")
        return (f"<details><summary>{summary}</summary>\n\n{fence}diff\n{cut}\n{fence}\n\n"
                "</details>")

    entries = [("content", f) for f in groups["content"]] \
        + [("comments", f) for f in groups["comments"]] + [("renamed", f) for f in groups["renamed"]]
    headings = {"content": "**Content changed**", "comments": "**Comments only**",
                "renamed": "**Renamed, no content change**"}
    lines, used, group = ["### Guarded files"], len("### Guarded files"), None
    for i, (kind, f) in enumerate(entries):
        text = (f"- `{neutral(f['previous_filename'])}` → `{neutral(f['filename'])}`"
                if kind == "renamed" else diff(f, budget - used - 200))
        head = ["", headings[kind], ""] if kind != group else []
        size = sum(len(x) + 1 for x in head + [text])
        if used + size > budget - 200:
            lines += ["", f"And {len(entries) - i} more files: read them in the PR's files."]
            break
        lines += head + [text]
        used, group = used + size, kind
    return "\n".join(lines)


def merge_verdict(pr, checks, me, files=(), globs=(), edited=(), edit_globs=(), merged_only=False,
                  doors=(), after_answer=None, changed=()):
    """Whether the factory may merge the PR now: `merge`, `pending` (try
    again later), `update`, or `back`/`human` with the reason. A PR that
    changes a path in `globs`, or changes or removes an existing file in
    `edit_globs`, or opens one of `doors` (from `doors_in`), merges only once
    a human has answered the gate that names them. The answer covers the
    files as the human read them: one that a commit changed since
    (`after_answer`, {path: [commits]} from `changed_since`) gates again.
    The gate shows each guarded file once, grouped, with its diff from
    `changed` (the PR's files)."""
    names = labels_of(pr)
    if pr["state"] != "open":
        return {"verdict": "human", "why": "The PR is no longer open."}
    if NEEDS_HUMAN in names or BLOCKED in names:
        return {"verdict": "human", "why": "The PR waits for a human."}
    if pr.get("mergeable") is None:
        return {"verdict": "pending", "why": "GitHub is still computing mergeability."}
    if not pr["mergeable"]:
        return {"verdict": "update", "why": "The PR conflicts with the default branch."}
    head = verified_head(pr)
    if head != pr["head"] and merged_only:
        return {"verdict": "back", "next": "update-branch",
                "why": f"QA verified {head}, and since then only merges of the default branch "
                       f"moved the PR to {pr['head']}. `update-branch` checks they needed no "
                       "judgement and carries QA forward, so no new QA run is needed."}
    if head != pr["head"]:
        return {"verdict": "back", "next": "qa",
                "why": f"QA verified {head or 'no head'}, but the PR is at {pr['head']}."}
    if pr.get("draft"):
        return {"verdict": "human", "why": "The PR is a draft, and GitHub merges no draft. "
                "Mark it ready for review on GitHub, then answer here."}
    if checks == "pending":
        return {"verdict": "pending", "why": "Checks are still running on the head."}
    if checks == "failure":
        return {"verdict": "back", "next": "implement",
                "why": "A check failed on the head QA verified."}
    guarded = sorted(set(touched(files, globs)) | set(touched(edited, edit_globs)))
    answered = resumes_gate(None, pr, "merge")
    again = sorted({f for f in guarded + [d["file"] for d in doors] if f in (after_answer or {})})
    if (guarded or doors) and (not answered or again):
        why = []
        if answered:
            commits = sorted({c for f in again for c in after_answer[f]})
            why.append("Changed since your answer: " + named(again) + " ("
                       + (", ".join(f"`{c}`" for c in commits[:GATE_NAMES_MAX])
                          if commits else "the commits since are not known") + ").")
        groups = guarded_groups(guarded, changed)
        if guarded:
            counts = [f"{len(groups['content'])} with content changes" if groups["content"] else "",
                      f"{len(groups['comments'])} in comments only" if groups["comments"] else "",
                      f"{len(groups['renamed'])} renamed with no content change"
                      if groups["renamed"] else ""]
            why.append("The PR changes files a human reads before a merge, under Guarded files "
                       "below: " + ", ".join(c for c in counts if c) + ".")
        if doors:
            why.append("It opens one-way doors in this phase: "
                       + ", ".join(f"`{neutral(d['file'])}` ({d['kind']}"
                                   + (", loses data" if d["loses_data"] else "") + ")"
                                   for d in doors[:GATE_NAMES_MAX])
                       + (f" and {len(doors) - GATE_NAMES_MAX} more" if len(doors) > GATE_NAMES_MAX
                          else "") + ".")
        if any(d["loses_data"] for d in doors):
            why.append("A migration that loses data waits for a human at every autonomy "
                       "level while users rely on the product: check it runs as expand, "
                       "then contract, or that the data may go.")
        return {"verdict": "gate", "files": guarded + [d["file"] for d in doors],
                "why": " ".join(why) + " Read them, and answer here to let the factory merge.",
                "detail": guarded_section(groups) if guarded else ""}
    return {"verdict": "merge", "why": "QA passed on the head, checks are green."}


# ── Close log ───────────────────────────────────────────────────────────────

def report(issue, pr, now):
    runs = history(issue, pr)
    comments = issue["comments"] + (pr or {}).get("comments", [])
    waits = markers(comments, "wait")
    by_task = {}
    for r in runs:
        by_task[r["task"]] = by_task.get(r["task"], 0) + 1
    reasons = {}
    for w in waits:
        reasons[w["reason"]] = reasons.get(w["reason"], 0) + 1
    tokens = sum(int(r["tokens"]) for r in runs)
    estimated = any(r.get("estimated") for r in runs)
    returns = sum(1 for r in runs if r["outcome"] == "back")
    # Only the lines this factory wrote: `- **title** (<task>): ...`. An older
    # factory's lines in the same section name roles, not tasks.
    ours = re.compile(rf"^- \*\*.+?\*\* \((?:{'|'.join(map(re.escape, AGENT_TASKS))})\): .*$", re.M)
    lines = ours.findall(decision_block(issue.get("body", "")))
    decisions = len(lines)
    doors = sum("One-way door" in line for line in lines)
    first = parse_time(runs[0]["at"]) if runs else None
    end = parse_time(pr["mergedAt"]) if pr and pr.get("mergedAt") else now
    hours = f"{(end - first).total_seconds() / 3600:.1f} h" if first else "–"
    waited = sum(len(human_after(comments, "", parse_time(w["at"]))) > 0 for w in waits)
    outcome = "closed without a PR"
    if pr:
        outcome = ("merged" if pr.get("merged") else "PR closed unmerged") + f" (#{pr['number']})"
    rows = [
        ("First run to merge", hours),
        ("Runs", ", ".join(f"{t} {c}" for t, c in by_task.items()) or "0"),
        ("Returns", str(returns)),
        ("Waits", ", ".join(f"{c} {r}" for r, c in reasons.items()) + f" ({waited} answered)"
         if waits else "0"),
        ("Decisions", f"{decisions} ({doors} one-way doors)"),
        ("Tokens", f"{tokens}{' (some estimated)' if estimated else ''}"),
        ("Outcome", outcome),
    ]
    table = "\n".join(f"| {name} | {value} |" for name, value in rows)
    return f"<!-- agent:log -->\n## Factory · log\n\n| Measure | Value |\n|---|---|\n{table}\n"


def decision_block(body):
    if DECISIONS_HEADING not in body:
        return ""
    rest = body.split(DECISIONS_HEADING, 1)[1]
    return re.split(r"\n## |\n<details>", rest, maxsplit=1)[0]


# ── Label migration ─────────────────────────────────────────────────────────

OLD_STAGE = {"spec": "spec", "design": "design", "architecture": "architecture",
             "build": "implement", "review": "review", "qa": "qa"}


def migration(item, has_pr):
    """The label changes that move an item from the factory:* labels to
    agent:*. PR stages move to the PR when the issue has one."""
    remove, add_issue, add_pr = [], [], []
    for name in item["labels"]:
        if name.startswith("factory:"):
            remove.append(name)
            stage = name.split(":", 1)[1]
            if stage == "waiting-human":
                add_issue.append(NEEDS_HUMAN)
            elif stage in OLD_STAGE:
                new = PREFIX + OLD_STAGE[stage]
                (add_pr if has_pr and stage in ("build", "review", "qa") else add_issue).append(new)
        elif name == "factory" and item["kind"] == "pr":
            remove.append(name)
            add_issue.append(PR_LABEL)
        elif name in ("ask-po", "ask-dev"):
            pass  # answered through comments now; the old ask issues stay as they are
    return {"remove": remove, "add": add_issue, "add_pr": add_pr}


# ── GitHub ──────────────────────────────────────────────────────────────────

class GitHubError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


EMPTY_BODY = "unexpected end of JSON input"


class GitHub:
    """`gh api` on the REST API."""

    def __init__(self, repo):
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo):
            sys.exit("error: expected <owner>/<repo>")
        self.repo = repo

    def call(self, method, path, body=None):
        command = ["gh", "api", "-X", method, path, "-H", "Accept: application/vnd.github+json"]
        stdin = None
        if body is not None:
            command += ["--input", "-"]
            stdin = json.dumps(body)
        done = subprocess.run(command, input=stdin, capture_output=True, text=True)
        if done.returncode != 0 and method != "GET" and EMPTY_BODY in done.stderr:
            return None  # GitHub answered a write with an empty body, which gh can't parse
        if done.returncode != 0:
            match = re.search(r"HTTP (\d{3})", done.stderr + done.stdout)
            raise GitHubError(int(match.group(1)) if match else 0,
                              f"{method} {path}: {(done.stderr or done.stdout).strip()}")
        return json.loads(done.stdout) if done.stdout.strip() else None

    def get(self, path):
        return self.call("GET", path)

    def list(self, path):
        url = urlsplit(path)
        query = [(k, v) for k, v in parse_qsl(url.query) if k not in ("page", "per_page")]
        items, page = [], 1
        while True:
            chunk = self.get(url.path + "?" + urlencode(query + [("per_page", 100), ("page", page)]))
            items += chunk
            if len(chunk) < 100:
                return items
            page += 1

    def r(self, path):
        return f"repos/{self.repo}/{path}"

    # Labels -------------------------------------------------------------
    kind = "github"

    def ensure_labels(self):
        made = []
        for name in github_labels(self.kind):
            color, description = LABELS[name]
            try:
                self.call("POST", self.r("labels"),
                          {"name": name, "color": color, "description": description})
                made.append(name)
            except GitHubError as error:
                if error.status != 422:
                    raise
        return made

    def add_labels(self, n, names):
        if names:
            self.call("POST", self.r(f"issues/{n}/labels"), {"labels": list(names)})

    def remove_label(self, n, name):
        """True when this call removed the label: the claim."""
        try:
            self.call("DELETE", self.r(f"issues/{n}/labels/{quote(name, safe='')}"))
            return True
        except GitHubError as error:
            if error.status == 404:
                return False
            raise

    # Items --------------------------------------------------------------
    def comments(self, n):
        return [{
            "id": c["id"],
            "url": c["html_url"],
            "author": (c.get("user") or {}).get("login", "ghost"),
            "association": c.get("author_association"),
            "body": c.get("body") or "",
            "createdAt": c["created_at"],
        } for c in self.list(self.r(f"issues/{n}/comments"))]

    def item(self, n, with_comments=True):
        raw = self.get(self.r(f"issues/{n}"))
        labels = [label["name"] for label in raw["labels"]]
        if any(name.startswith(PREFIX) and name != PREFIX + "spec" for name in labels):
            ignored = bot_labels(self.list(self.r(f"issues/{n}/events")))
            labels = [name for name in labels if name not in ignored]
        item = {
            "number": raw["number"],
            "kind": "pr" if raw.get("pull_request") else "issue",
            "title": raw["title"],
            "state": raw["state"],
            "createdAt": raw["created_at"],
            "closedAt": raw.get("closed_at"),
            "labels": labels,
            "body": raw.get("body") or "",
            "author": (raw.get("user") or {}).get("login"),
            "association": raw.get("author_association"),
            "comments": self.comments(n) if with_comments else [],
        }
        if item["kind"] == "pr":
            pr = self.get(self.r(f"pulls/{n}"))
            item.update({
                "head": pr["head"]["sha"],
                "branch": pr["head"]["ref"],
                "base": pr["base"]["ref"],
                "fork": pr["head"]["repo"] is None or pr["head"]["repo"]["full_name"] != self.repo,
                "merged": bool(pr.get("merged_at")),
                "mergedAt": pr.get("merged_at"),
                "draft": pr.get("draft", False),
                "mergeable": pr.get("mergeable"),
                "issue": pr_issue(item["body"]),
            })
        return item

    def behind(self, pr):
        compare = self.get(self.r(f"compare/{quote(pr['head'])}...{quote(pr['base'])}"))
        return compare.get("ahead_by", 0) > 0  # commits on the base the head lacks

    def pr_for(self, issue_number, labels=(PR_LABEL,)):
        """The open factory PR that closes the issue, or else a closed one."""
        found = None
        for label in labels:
            for raw in self.list(self.r(f"issues?state=all&labels={label}")):
                body = raw.get("body")
                if raw.get("pull_request") and (issue_number in closes(body)
                                                or pr_issue(body) == issue_number):
                    if raw["state"] == "open":
                        return raw["number"]
                    found = found or raw["number"]
        return found

    def default_branch(self):
        return self.get(f"repos/{self.repo}")["default_branch"]

    def comment(self, n, body):
        return self.call("POST", self.r(f"issues/{n}/comments"), {"body": body})["html_url"]

    def set_body(self, n, body):
        self.call("PATCH", self.r(f"issues/{n}"), {"body": body})

    def create(self, title, body, labels=(), key=None, author=None, assignees=()):
        """A new issue, numbered by GitHub. `key` belongs to a local tracker."""
        if key is not None:
            raise ValueError("a key names a local issue; GitHub numbers its own")
        created = self.call("POST", self.r("issues"),
                            {"title": title, "body": body, "labels": list(labels)})
        return created["number"]

    def log_issue(self):
        found = self.list(self.r(f"issues?state=open&labels={quote(LOG)}"))
        found = [i for i in found if not i.get("pull_request")]
        if found:
            return min(found, key=lambda i: i["number"])["number"]
        body = ("The factory posts here what each unattended run did, and the scans post "
                "their reports. Keep it open.\n\n<!-- agent:log-issue -->\n")
        return self.call("POST", self.r("issues"),
                         {"title": "Factory log", "body": body, "labels": [LOG]})["number"]


# ── Local tracker ───────────────────────────────────────────────────────────
# `tracker: local`: each issue is a folder under the tracker directory,
# `<key>-<slug>/factory/`, holding three files a human can read and edit:
#
#   issue.md       `# <title>`, then `Key: value` lines (Labels, State, ...),
#                  a blank line, and the body
#   comments.md    each comment between `<!-- comment ... -->` and
#                  `<!-- end -->`; text a human adds after an end line
#                  becomes their comment, stamped when the conductor reads it
#   events.jsonl   label events, for claims and stale locks
#
# `Local` answers the issue routes of the REST API from these files, so every
# command runs unchanged, and passes everything else (PRs, CI, merges) to
# GitHub. Issues GitHub itself holds are left out of its listings.

LOCAL_HEADER = ("Labels", "State", "Created", "Closed", "Author", "Assignees")
COMMENT_START = re.compile(r"<!-- comment id=(\d+) by=(\S+) at=(\S+) -->\n")
COMMENT_END = "<!-- end -->"


def slug(title):
    return re.sub(r"[^a-z0-9]+", "-", (title or "").lower()).strip("-")[:40].rstrip("-") or "issue"


def parse_issue_file(text):
    lines = text.splitlines()
    title = lines[0][2:].strip() if lines and lines[0].startswith("# ") else ""
    header, i = {}, 1 if title else 0
    while i < len(lines) and lines[i].strip():
        key, sep, value = lines[i].partition(":")
        if not sep or key.strip() not in LOCAL_HEADER:
            break
        header[key.strip()] = value.strip()
        i += 1
    body = "\n".join(lines[i:]).strip("\n")
    return title, header, body + "\n" if body else ""


def write_issue_file(title, header, body):
    lines = [f"# {title}"] + [f"{k}: {header[k]}" for k in LOCAL_HEADER if header.get(k)]
    return "\n".join(lines) + "\n\n" + (body or "").rstrip("\n") + "\n"


def safe_comment(body):
    """A comment body can't end the comment it sits in or start another."""
    return (body or "").replace(COMMENT_END, "&lt;!-- end -->").replace("<!-- comment ", "&lt;!-- comment ")


class Local(GitHub):
    """Issues from the tracker directory, and everything the factory writes
    about a PR (labels, comments, events, review findings) beside its issue
    in `<issue folder>/factory/pr-<n>/`. GitHub sees only the PR, its pushes
    and its merge, so nothing the factory does shows to the rest of a team."""

    kind = "local"

    def __init__(self, repo, root, me="factory", human="human", clock=None):
        super().__init__(repo)
        self.root = root
        self.me = me
        self.human = human  # who a comment a human typed in is from
        self.time = clock or (lambda: datetime.now(timezone.utc))
        self.cache = {}

    # Files --------------------------------------------------------------
    def folder(self, key):
        """The issue's folder: `<key>` or `<key>-<slug>`, one with a factory
        issue in it first."""
        if not os.path.isdir(self.root):
            return None
        found = [name for name in sorted(os.listdir(self.root))
                 if name.lower() == key or name.lower().startswith(key + "-")]
        found.sort(key=lambda name: not os.path.isfile(os.path.join(self.root, name, "factory", "issue.md")))
        return os.path.join(self.root, found[0]) if found else None

    def pr_dir(self, n):
        """The folder for what the factory writes about PR `n`: beside the
        issue its body names, else under `.factory/` in the tracker directory."""
        for base in [os.path.join(self.root, name, "factory") for name in self.listdir()] \
                + [os.path.join(self.root, ".factory")]:
            if os.path.isdir(os.path.join(base, f"pr-{n}")):
                return os.path.join(base, f"pr-{n}")
        key = pr_issue(self.remote(n).get("body") or "")
        folder = self.folder(key) if is_local(key) else None
        base = os.path.join(folder, "factory") if folder else os.path.join(self.root, ".factory")
        os.makedirs(os.path.join(base, f"pr-{n}"), exist_ok=True)
        return os.path.join(base, f"pr-{n}")

    def listdir(self):
        return sorted(os.listdir(self.root)) if os.path.isdir(self.root) else []

    def pr_numbers(self):
        """Every PR the factory wrote about."""
        found = set()
        for base in [os.path.join(self.root, name, "factory") for name in self.listdir()] \
                + [os.path.join(self.root, ".factory")]:
            if os.path.isdir(base):
                found |= {int(d[3:]) for d in os.listdir(base) if re.fullmatch(r"pr-\d+", d)}
        return sorted(found)

    def remote(self, n):
        """PR `n` as GitHub has it, read once per run until a write."""
        if n not in self.cache:
            self.cache[n] = super().call("GET", self.r(f"issues/{n}"))
        return self.cache[n]

    def load_header(self, key):
        if isinstance(key, int):
            path = self.path(key, "state.json")
            if not os.path.isfile(path):
                return {}
            with open(path) as f:
                return json.load(f)
        return self.read(key)[1]

    def save_header(self, key, header):
        if isinstance(key, int):
            with open(self.path(key, "state.json"), "w") as f:
                json.dump(header, f, indent=1)
            return
        title, _, text = self.read(key)
        self.write(key, title, header, text)

    def pr_raw(self, n):
        """PR `n` with the labels and assignees the tracker directory holds."""
        raw = dict(self.remote(n))
        if not raw.get("pull_request"):
            return raw
        header = self.load_header(n)
        raw["labels"] = [{"name": x} for x in self.labels_in(header)]
        raw["assignees"] = [{"login": x.strip()} for x in header.get("Assignees", "").split(",") if x.strip()]
        return raw

    def path(self, key, name):
        if isinstance(key, int):
            return os.path.join(self.pr_dir(key), name)
        folder = self.folder(key)
        path = folder and os.path.join(folder, "factory", name)
        if name == "issue.md" and not (path and os.path.isfile(path)):
            raise GitHubError(404, f"no local issue {key} under {self.root}")
        return path

    @contextmanager
    def locked(self, key):
        """One writer at a time per issue, across sessions."""
        import fcntl
        with open(os.path.join(os.path.dirname(self.path(key, "issue.md")), ".lock"), "w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            try:
                yield
            finally:
                fcntl.flock(lock, fcntl.LOCK_UN)

    def keys(self):
        if not os.path.isdir(self.root):
            return []
        keys = []
        for name in os.listdir(self.root):
            match = re.match(KEY, name.lower())
            if match and os.path.isfile(os.path.join(self.root, name, "factory", "issue.md")):
                keys.append(match.group(0))
        return sorted(set(keys), key=order)

    def read(self, key):
        path = self.path(key, "issue.md")
        with open(path) as f:
            title, header, body = parse_issue_file(f.read())
        if not header.get("Created"):
            header["Created"] = stamp(datetime.fromtimestamp(os.path.getmtime(path), timezone.utc))
        return title, header, body

    def write(self, key, title, header, body):
        with open(self.path(key, "issue.md"), "w") as f:
            f.write(write_issue_file(title, header, body))

    def labels_in(self, header):
        return [x.strip() for x in header.get("Labels", "").split(",") if x.strip()]

    def raw(self, key):
        title, header, body = self.read(key)
        return {"number": key, "title": title, "state": header.get("State", "open"),
                "labels": [{"name": n} for n in self.labels_in(header)], "body": body,
                "created_at": header["Created"], "closed_at": header.get("Closed"),
                "user": {"login": header.get("Author") or self.human},
                "author_association": "OWNER",
                "html_url": os.path.relpath(self.path(key, "issue.md"))}

    def read_comments(self, key):
        """The comments, after stamping any a human typed in since the last read."""
        path = self.path(key, "comments.md")
        if not os.path.isfile(path):
            return []
        with open(path) as f:
            text = f.read()
        found, typed, pos = [], [], 0
        starts = list(COMMENT_START.finditer(text))
        for i, match in enumerate(starts):
            gap = text[pos:match.start()]
            if gap.strip():
                typed.append((pos, match.start()))
            end = text.find(COMMENT_END, match.end())
            end = end if end >= 0 and (i + 1 == len(starts) or end < starts[i + 1].start()) \
                else (starts[i + 1].start() if i + 1 < len(starts) else len(text))
            found.append({"id": int(match.group(1)), "by": match.group(2), "at": match.group(3),
                          "body": text[match.end():end].strip("\n") + "\n"})
            pos = end + len(COMMENT_END) if text.startswith(COMMENT_END, end) else end
        if text[pos:].strip():
            typed.append((pos, len(text)))
        if typed:
            # A human's text: give it a start and an end line, stamped now, so
            # its time never moves again.
            next_id = max([c["id"] for c in found] + [0])
            out, last = [], 0
            for start, end in typed:
                next_id += 1
                out.append(text[last:start])
                out.append(f"\n<!-- comment id={next_id} by={self.human} at={stamp(self.time())} -->\n"
                           f"{safe_comment(text[start:end].strip())}\n{COMMENT_END}\n")
                last = end
            out.append(text[last:])
            with open(path, "w") as f:
                f.write("".join(out))
            return self.read_comments(key)
        return found

    def raw_comments(self, key):
        url = os.path.relpath(self.path(key, "comments.md"))
        return [{"id": c["id"], "html_url": f"{url}#c{c['id']}", "user": {"login": c["by"]},
                 "author_association": "OWNER", "body": c["body"], "created_at": c["at"]}
                for c in self.read_comments(key)]

    def add_comment(self, key, body):
        comments = self.read_comments(key)
        cid = max([c["id"] for c in comments] + [0]) + 1
        with open(self.path(key, "comments.md"), "a") as f:
            f.write(f"\n<!-- comment id={cid} by={self.me} at={stamp(self.time())} -->\n"
                    f"{safe_comment(body).rstrip()}\n{COMMENT_END}\n")
        return {"html_url": f"{os.path.relpath(self.path(key, 'comments.md'))}#c{cid}"}

    def add_event(self, key, kind, name):
        with open(self.path(key, "events.jsonl"), "a") as f:
            f.write(json.dumps({"event": kind, "label": {"name": name},
                                "created_at": stamp(self.time())}) + "\n")

    def local_events(self, key):
        path = self.path(key, "events.jsonl")
        if not os.path.isfile(path):
            return []
        with open(path) as f:
            return [json.loads(line) for line in f if line.strip()]

    def create(self, title, body, labels=(), key=None, author=None, assignees=()):
        """A new issue: under the tracker's key, or the next `local-<n>`."""
        if key is None:
            taken = [int(k.rpartition("-")[2]) for k in self.keys() if k.startswith("local-")]
            key = f"local-{max(taken + [0]) + 1}"
        folder = self.folder(key) or os.path.join(self.root, f"{key}-{slug(title)}")
        if os.path.isfile(os.path.join(folder, "factory", "issue.md")):
            raise ValueError(f"local issue {key} already exists: {folder}")
        os.makedirs(os.path.join(folder, "factory"), exist_ok=True)
        header = {"Labels": ", ".join(labels), "State": "open", "Created": stamp(self.time()),
                  "Author": author or self.me, "Assignees": ", ".join(assignees)}
        with open(os.path.join(folder, "factory", "issue.md"), "w") as f:
            f.write(write_issue_file(title, header, body))
        for name in labels:
            self.add_event(key, "labeled", name)
        return key

    def matches(self, raw, query):
        state = query.get("state", "open")
        wanted = [x for x in query.get("labels", "").split(",") if x]
        names = {label["name"] for label in raw["labels"]}
        return (state == "all" or raw["state"] == state) and all(x in names for x in wanted)

    # The API ------------------------------------------------------------
    def list(self, path):
        url = urlsplit(path)
        if unquote(url.path) != self.r("issues"):
            return super().list(path)
        query = dict(parse_qsl(url.query))
        prs = [raw for raw in (self.pr_raw(n) for n in self.pr_numbers())
               if raw.get("pull_request") and self.matches(raw, query)]
        local = [raw for raw in (self.raw(k) for k in self.keys()) if self.matches(raw, query)]
        return prs + local

    def call(self, method, path, body=None):
        url = urlsplit(path)
        route = unquote(url.path)
        prefix = self.r("")
        rest = route[len(prefix):] if route.startswith(prefix) else None
        if rest == "issues" and method == "POST":
            return {"number": self.create(body["title"], body.get("body", ""), body.get("labels", ()),
                                          assignees=body.get("assignees", ()))}
        review = rest is not None and re.fullmatch(r"pulls/(\d+)/reviews", rest)
        if review and method == "POST":
            # Findings stay beside the PR's other comments, not on GitHub.
            n = int(review.group(1))
            lines = [f"- `{c['path']}:{c['line']}`: {c['body']}" for c in body.get("comments", [])]
            with self.locked(n):
                return self.add_comment(n, "\n".join([body.get("body", ""), ""] + lines))
        pr = rest is not None and re.fullmatch(r"issues/(\d+)/(comments|events|assignees|labels(?:/.*)?)", rest)
        if pr:
            n = int(pr.group(1))
            if not self.remote(n).get("pull_request"):
                return super().call(method, path, body)
            with self.locked(n):
                return self.issue_call(method, n, pr.group(2), body)
        if rest is not None and re.fullmatch(r"issues/\d+", rest) and method == "GET":
            return self.pr_raw(int(rest[len("issues/"):]))
        match = rest is not None and re.fullmatch(rf"issues/({KEY})(?:/(.*))?", rest, re.I)
        if not match:
            if method != "GET":
                self.cache.clear()
            return super().call(method, path, body)
        key, sub = match.group(1).lower(), match.group(2) or ""
        with self.locked(key):
            return self.issue_call(method, key, sub, body)

    def issue_call(self, method, key, sub, body):
        if sub == "" and method == "GET":
            return self.raw(key)
        if sub == "" and method == "PATCH":
            title, header, text = self.read(key)
            if "body" in body:
                text = body["body"]
            if body.get("state") in ("open", "closed"):
                header["State"] = body["state"]
                header["Closed"] = stamp(self.time()) if body["state"] == "closed" else ""
            self.write(key, body.get("title", title), header, text)
            return self.raw(key)
        if sub == "comments":
            return self.add_comment(key, body["body"]) if method == "POST" else self.raw_comments(key)
        if sub == "events":
            return self.local_events(key)
        if sub == "assignees" and method == "POST":
            header = self.load_header(key)
            names = [x.strip() for x in header.get("Assignees", "").split(",") if x.strip()]
            header["Assignees"] = ", ".join(dict.fromkeys(names + list(body["assignees"])))
            self.save_header(key, header)
            return {}
        if sub == "labels" and method == "POST":
            header = self.load_header(key)
            names = self.labels_in(header)
            for name in body["labels"]:
                if name not in names:
                    names.append(name)
                    self.add_event(key, "labeled", name)
            header["Labels"] = ", ".join(names)
            self.save_header(key, header)
            return []
        if sub.startswith("labels/") and method == "DELETE":
            name = unquote(sub[len("labels/"):])
            header = self.load_header(key)
            names = self.labels_in(header)
            if name not in names:
                raise GitHubError(404, "Label does not exist")
            header["Labels"] = ", ".join(n for n in names if n != name)
            self.save_header(key, header)
            self.add_event(key, "unlabeled", name)
            return []
        raise GitHubError(404, f"{method} issues/{key}/{sub}: not supported for a local issue")


def git_root():
    """The main worktree's root, so every worktree shares one tracker
    directory; the current directory outside git."""
    done = subprocess.run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
                          capture_output=True, text=True)
    if done.returncode != 0:
        return os.getcwd()
    return os.path.dirname(done.stdout.strip())


TRACKERS = ("github", "local")


def tracker(config):
    kind = config.get("tracker", "github")
    if kind not in TRACKERS:
        raise ValueError(f"tracker must be github or local, not {kind!r}")
    return kind


def tracker_for(repo, config, me=None):
    if tracker(config) == "github":
        return GitHub(repo)
    root = os.path.join(git_root(), config.get("tracker-dir", ".scratch"))
    return Local(repo, root, me=me or "factory",
                 human=config.get("dev") or config.get("fallback") or "human")


def triage_entry(path):
    """The repo's string for the `ready-for-agent` role, from the label table
    in `docs/agents/triage-labels.md`; the role's own name without one."""
    try:
        with open(path) as f:
            text = f.read()
    except FileNotFoundError:
        return "ready-for-agent"
    for line in text.splitlines():
        cells = [c.strip().strip("`").strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 2 and cells[0] == "ready-for-agent" and cells[1]:
            return cells[1]
    return "ready-for-agent"


# ── Commands ────────────────────────────────────────────────────────────────

def config_at(path):
    try:
        with open(path) as f:
            return read_config(f.read())
    except FileNotFoundError:
        return {}


def family(open_items, only):
    """`only` and the items that belong with it: an issue's factory PRs, or a
    PR's issue and that issue's other PRs. A session started for one number
    takes its issue from spec to merge."""
    def parent(raw):
        return pr_issue(raw.get("body") or "") if raw.get("pull_request") else None
    root = parent(open_items[only]) if only in open_items else None
    root = root or only
    return {n for n, raw in open_items.items() if n in (only, root) or parent(raw) == root}


def scan_name(name):
    name = name if name in SCANS else f"{name}-scan"
    if name not in SCANS:
        raise ValueError(f"unknown scan: {name}")
    return name


def settle(entry, config):
    """Put the model and effort for the entry's subagent on it, and for
    review the settings of its two parts."""
    if entry["task"] == "merge":
        return entry
    entry.update(run_settings(config, entry["task"]))
    if entry["task"] == "review":
        entry["parts"] = {p: run_settings(config, p) for p in PARTS}
    return entry


def cmd_queue(gh, config, me, limit, skip, now, only=None, scan=None, usage=None):
    if scan is not None:
        scan = scan_name(scan)
        _, since = merges_since_scans(gh, config, now)
        entry = {"number": None, "task": scan, "label": None, "since": since[scan],
                 "why": "Asked for with --scan."}
        settle(entry, config)
        out = {"run": [entry], "batch": [entry], "waiting": [], "running": [],
               "logs": [], "stale": []}
        if usage is not None:
            out["usage"] = usage
            if usage.get("hold_new", usage["hold"]):
                out["batch"] = []
        return out
    open_items = {}
    for name in [PREFIX + t for t in TASKS] + [NEEDS_HUMAN, BLOCKED, IN_PROGRESS, ENTRY, PR_LABEL]:
        for raw in gh.list(gh.r(f"issues?state=open&labels={quote(name)}")):
            open_items[raw["number"]] = raw
    items, issues, prs, deps_open = [], {}, {}, set()
    dep_state = {}
    if only is not None:
        keep = family(open_items, only)
        open_items = {n: raw for n, raw in open_items.items() if n in keep}
    for n in sorted(open_items, key=order):
        item = gh.item(n)
        if item["kind"] == "pr" and item.get("fork"):
            continue
        if item["kind"] == "pr":
            prs[n] = item
            if trigger(item) in ("qa", "merge"):
                item["behind"] = gh.behind(item)
        else:
            issues[n] = item
            for d in dependencies(item["body"]):
                if d not in dep_state:
                    dep_state[d] = gh.get(gh.r(f"issues/{d}"))["state"]
                if dep_state[d] == "open":
                    deps_open.add(n)
        items.append(item)
    for item in items:
        if item["kind"] == "pr" and item.get("issue") and item["issue"] not in issues:
            try:
                issues[item["issue"]] = gh.item(item["issue"])
            except GitHubError:
                pass
    pr_of = {pr["issue"]: pr for pr in prs.values() if pr.get("issue")}
    for item in items:
        if item["kind"] == "pr":
            restore_wait(gh, item, issues.get(item.get("issue")), item)
        else:
            restore_wait(gh, item, item, pr_of.get(item["number"]))
    due, since = [], {}
    if only is None and scans_enabled(config) and number_setting(config, "scan-every", 10) > 0:
        counts, since = merges_since_scans(gh, config, now)
        due = scans_due(config, counts)
    priority = priorities(gh) if tracker(config) != "local" else {}
    chosen = choose(items, issues, prs, me, config, now, deps_open, due, skip, priority)
    chosen["order"] = sorted(priority, key=priority.get)
    for entry in chosen["run"]:
        if entry["task"] in SCANS:
            entry["since"] = since.get(entry["task"])
    chosen["logs"] = missing_logs(gh, now)
    for entry in chosen["run"]:
        settle(entry, config)
    runnable = chosen["run"]
    chosen["red_check"] = red_check_issues(gh, me) if only is None else []
    if chosen["red_check"]:
        # Stop the line: work already started may finish, nothing new starts
        # on a default branch whose own check is red.
        runnable = [e for e in runnable if not e.get("new")]
    if usage is not None:
        chosen["usage"] = usage
        if usage["hold"]:
            # A merge spends no tokens; everything else waits for the limit.
            runnable = [e for e in runnable if e.get("deterministic")]
        elif usage.get("hold_new"):
            # Started work may finish; new work waits for the pace.
            runnable = [e for e in runnable if not e.get("new")]
    chosen["batch"] = batch(runnable, config)
    if limit:
        chosen["run"] = chosen["run"][:limit]
        chosen["batch"] = chosen["batch"][:limit]
    chosen["stale"] = stale_locks(gh, chosen["running"], now)
    chosen["parents"] = {n: pr["issue"] for n, pr in prs.items() if pr.get("issue")}
    return chosen


def session_key(number, parents):
    """The `for` of the session that holds `number`: its issue when it is a
    PR with one, else the number itself."""
    return str(parents.get(number) or number)


def key_order(key):
    """Sorts session keys: issue numbers by number, then local keys and scans."""
    return (0, int(key), "") if key.isdigit() else (1, 0, key)


def cmd_dispatch(gh, config, me, live, now, usage=None, blocked=()):
    """What /factory-dispatch starts: one session per issue (with its PRs) and
    per due scan, up to `parallel` sessions alive at once, finishing before
    starting. Started work takes the free sessions first; `new` work starts
    only while fewer than `wip` issues are in flight (a live session, a run
    holding a lock, or started work waiting for a session) and `usage` has
    no `hold_new`. `live` holds the `for` keys of sessions still working.
    Merges need no session: the dispatcher runs them itself. While `usage`
    holds, nothing starts. `stuck` names the issues a run holds without a
    live session: the dispatcher wakes their session before it starts more,
    so each takes a seat of `parallel`; under `hold`, none is woken.
    `blocked` holds the `for` keys of sessions that stopped for input: one
    whose run still holds its item keeps its seat; any other has ended (its
    item's labels say what comes next, an answer included), so it is in
    `ended` for the dispatcher to archive, and its item can start afresh."""
    chosen = cmd_queue(gh, config, me, 0, set(), now)
    parents = chosen["parents"]
    held = {session_key(n, parents) for n in chosen["running"]}
    ended = sorted(set(blocked) - held - set(live), key=key_order)
    live = set(live) | (set(blocked) & held)
    # A closed issue has no work left, so its session holds no seat. Without
    # this, a `--live` list carried over from an earlier run fills every seat
    # with finished issues and the factory starts nothing. A run that still
    # holds a lock under it (a PR of an issue closed by hand) keeps its seat.
    closed = sorted((k for k in live if str(k).isdigit() and k not in held
                     and gh.item(int(k), with_comments=False)["state"] == "closed"), key=key_order)
    live = set(live) - set(closed)
    wip = number_setting(config, "wip", number_setting(config, "parallel", 3))
    hold_new = bool(usage and usage.get("hold_new", usage["hold"]))
    # An item a run still holds keeps its whole issue out of a new session,
    # and a live session's lock is never stale, however long it runs.
    stale = [n for n in chosen["stale"] if session_key(n, parents) not in live]
    stuck = sorted(held - set(live) - {session_key(n, parents) for n in stale}, key=key_order)
    # A stuck session takes a seat too: the dispatcher wakes it.
    capacity = max(0, number_setting(config, "parallel", 3) - len(set(live) | set(stuck)))
    if usage and usage["hold"]:
        capacity = 0
        stuck = []  # a woken session would spend what the hold keeps
    start, merges = [], []
    taken = set(live) | held
    # `wip` counts issues: a scan holds a session, never an issue's place.
    in_flight = {k for k in set(live) | held if k not in SCANS} | {
        session_key(e["number"], parents) for e in chosen["run"]
        if e["number"] is not None and not e.get("new") and not e.get("deterministic")}
    for entry in chosen["run"]:
        key = entry["task"] if entry["number"] is None else session_key(entry["number"], parents)
        if key in taken:
            continue
        if entry.get("deterministic"):
            taken.add(key)
            merges.append({"number": entry["number"], "label": entry["label"]})
            continue
        if len(start) >= capacity:
            continue
        if entry.get("new"):
            if hold_new or (entry["number"] is not None and len(in_flight) >= wip):
                continue
            if entry["number"] is not None:
                in_flight.add(key)
        taken.add(key)
        start.append({"for": key, "task": entry["task"], "number": entry["number"],
                      "why": entry["why"]})
    for entry in start:
        if config.get("session-model"):
            entry["model"] = config["session-model"]
        if config.get("factory-environment"):
            entry["environment"] = config["factory-environment"]
    out = {"start": start, "merges": merges, "capacity": capacity, "wip": wip,
           "in_flight": sorted(in_flight, key=key_order), "live": sorted(live),
           "waiting": chosen["waiting"], "running": chosen["running"],
           "paused": chosen["paused"], "order": chosen["order"], "stuck": stuck, "stale": stale, "logs": chosen["logs"],
           "ended": ended}
    if closed:
        out["closed_live"] = closed
    if usage is not None:
        out["usage"] = usage
    return out


def cmd_sessions(gh, now):
    """The sessions /factory-dispatch started in the last week, newest last,
    from the `agent:session` markers in its notes on the log issue."""
    found = {}
    for m in markers(gh.comments(gh.log_issue()), "session"):
        if now - parse_time(m["at"]) <= SESSION_WINDOW:
            found[m["id"]] = {"id": m["id"], "for": m["for"], "at": m["at"]}
    return list(found.values())


def session_markers(pairs, now):
    lines = []
    for pair in pairs:
        key, sep, sid = pair.partition("=")
        if not sep or not re.fullmatch(r"[\w-]+", key) or not re.fullmatch(r"[\w-]+", sid):
            raise ValueError(f"expected --session <for>=<session id>, got {pair!r}")
        lines.append(f"<!-- agent:session id={sid} for={key} at={stamp(now)} -->")
    return lines


def merges_since_scans(gh, config, now):
    log = gh.log_issue()
    comments = gh.comments(log)
    created = parse_time(gh.get(gh.r(f"issues/{log}"))["created_at"])
    last = {}
    for m in markers(comments, "scan"):
        last[m["kind"]] = parse_time(m["at"])
    default = gh.default_branch()
    merged = [parse_time(p["merged_at"]) for p in
              gh.list(gh.r(f"pulls?state=closed&base={quote(default)}&sort=updated&direction=desc"))
              if p.get("merged_at")]
    counts = {s: sum(1 for t in merged if t > last.get(s, created)) for s in SCANS}
    since = {s: stamp(last.get(s, created)) for s in SCANS}
    return counts, since


def missing_logs(gh, now):
    since = stamp(now - LOG_WINDOW)
    found = []
    for raw in gh.list(gh.r(f"issues?state=closed&labels={PR_LABEL}&since={since}")):
        if not raw.get("pull_request") or not raw.get("pull_request", {}).get("merged_at"):
            continue
        marker = ISSUE_OF_PR.search(raw.get("body") or "")
        numbers = [item_id(marker.group(1))] if marker else closes(raw.get("body"))
        on_pr = markers(gh.comments(raw["number"]), "run")
        for n in numbers:
            try:
                comments = gh.comments(n)
            except GitHubError:
                continue  # a local issue removed by hand
            if (markers(comments, "run") or on_pr) and not markers(comments, "log"):
                found.append(n)
    return sorted(set(found), key=order)


def stale_locks(gh, numbers, now):
    stale = []
    for n in numbers:
        events = gh.list(gh.r(f"issues/{n}/events"))
        locked = [e for e in events if e["event"] == "labeled" and e["label"]["name"] == IN_PROGRESS]
        if locked and now - parse_time(locked[-1]["created_at"]) > LOCK_LIFETIME:
            stale.append(n)
    return stale


def cmd_claim(gh, n, label):
    if label is None:
        return {"claimed": True}
    if gh.remove_label(n, label):
        gh.add_labels(n, [IN_PROGRESS])
        return {"claimed": True}
    return {"claimed": False, "why": f"Another run took {label} first."}


def cmd_release(gh, n, me, expect_lock_at=None):
    """Give a stale run's task back: the trigger label the run took when it
    locked the item goes back on, and the lock comes off. With
    `expect_lock_at`, only a lock taken at that time: one taken since is
    another run's, and is left alone."""
    if expect_lock_at is not None:
        taken = lock_at(gh, n)
        if taken is None or stamp(taken) != stamp(parse_time(expect_lock_at)):
            raise ValueError(f"#{n}'s lock is not the one named (taken {stamp(taken) if taken else 'never'}); "
                             "another run holds it now, so it stays")
    triggers = [PREFIX + t for t in TASKS] + [NEEDS_HUMAN, BLOCKED, ENTRY]
    taken = lock_taken = None
    for event in gh.list(gh.r(f"issues/{n}/events")):
        name = (event.get("label") or {}).get("name")
        if event["event"] == "unlabeled" and name in triggers:
            taken = name
        elif event["event"] == "labeled" and name == IN_PROGRESS:
            lock_taken = taken
    if lock_taken:
        gh.add_labels(n, [lock_taken])
    gh.remove_label(n, IN_PROGRESS)
    return {"released": n, "label": lock_taken}


def push(repo_dir, branch, default):
    if branch in (default, "main", "master") or not re.fullmatch(r"[\w./-]+", branch):
        raise ValueError(f"refusing to push {branch!r}")
    done = subprocess.run(["git", "-C", repo_dir, "push", "origin", f"{branch}:refs/heads/{branch}"],
                          capture_output=True, text=True)
    if done.returncode != 0:
        raise ValueError(f"push of {branch} failed: {done.stderr.strip()}")


EVIDENCE_BRANCH = "agent-evidence"


def git(repo_dir, *args, env=None, stdin=None):
    done = subprocess.run(["git", "-C", repo_dir, *args], capture_output=True, text=True,
                          encoding="utf-8", input=stdin, env={**os.environ, **(env or {})})
    if done.returncode != 0:
        raise ValueError(f"git {' '.join(args)}: {done.stderr.strip()}")
    return done.stdout.strip()


def identity(repo_dir):
    """The repo's git identity, or the factory's own when none is set (a CI
    runner has none), for the evidence commit."""
    has = subprocess.run(["git", "-C", repo_dir, "config", "user.email"],
                         capture_output=True, text=True).returncode == 0
    if has:
        return {}
    return {"GIT_AUTHOR_NAME": "factory", "GIT_AUTHOR_EMAIL": "factory@users.noreply.github.com",
            "GIT_COMMITTER_NAME": "factory", "GIT_COMMITTER_EMAIL": "factory@users.noreply.github.com"}


EVIDENCE_MAX = 50 * 1024 * 1024  # GitHub refuses a push with a file over 100 MB


def evidence_files(folder, big=False):
    """The files to publish: plain files in the folder, never dotfiles, each
    at most EVIDENCE_MAX. With `big`, the files left out for their size."""
    if not folder or not os.path.isdir(folder):
        return []
    plain = [name for name in sorted(os.listdir(folder))
             if not name.startswith(".") and os.path.isfile(os.path.join(folder, name))]
    return [name for name in plain
            if (os.path.getsize(os.path.join(folder, name)) > EVIDENCE_MAX) == big]


# Secret-shaped text in a log or a transcript. The evidence branch is public to
# everyone who reads the repo, and a project's secret scan reads every branch,
# so a token a run captured must never reach it. Standard library only: a
# cloud session has no scanner installed.
SECRET_VALUE = r"[\w.=+/~@!#$%^*-]{8,}"
SECRET_KEY = re.compile(
    r"""(?ix)
    ( ["']?[\w.-]*(?:token|secret|passw(?:or)?d|pwd|credential|creds|auth|access|api|key|code|
                     cookie|session|signature|sig|salt|private)[\w.-]*["']?
      \s*(?::=|=>|[:=])\s*["']? )
    ( """ + SECRET_VALUE + ")")
SECRET_BEARER = re.compile(r"(?i)(\b(?:bearer|basic|token|bot)\s+)(" + SECRET_VALUE + ")")
# Every value of these headers is secret, whatever it looks like.
SECRET_HEADERS = [
    re.compile(r"(?im)(\b(?:proxy-)?authorization[\"']?\s*[:=]\s*[\"']?(?:[a-z]+\s+)?)([^\s\"',;]{4,})"),
    re.compile(r"(?im)(\b(?:set-)?cookie[\"']?\s*[:=]\s*[\"']?)([^\r\n\"']+)"),
]
SECRET_SHAPES = [
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----", re.S),
    re.compile(r"\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}"),            # a JWT
    re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})"),
    re.compile(r"\bxox[abprs]-[\w-]{10,}"),                          # Slack
    re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),                    # AWS
    re.compile(r"\bsk-[\w-]{20,}"),                                  # model API keys
    re.compile(r"(?<=://)[^/\s:@]+:[^/\s@]+(?=@)"),                  # user:password@ in a URL
]
REDACTED = "<redacted>"


def generated(value):
    """True when a value looks generated rather than written: a token or a
    password, not a word such as `ArrowDown` or a date. A value of letters
    alone is a word below 20 characters; otherwise it counts when its
    characters vary enough (Shannon entropy of 3 bits each), or when it
    mixes letters and digits over 16 characters."""
    import math
    if len(value) < 8:
        return False
    digits, letters = any(c.isdigit() for c in value), any(c.isalpha() for c in value)
    if not digits and len(value) < 20 and value.replace("-", "").replace("_", "").isalpha():
        return False
    counts = {c: value.count(c) for c in set(value)}
    entropy = -sum(n / len(value) * math.log2(n / len(value)) for n in counts.values())
    return entropy >= 3 or (digits and letters and len(value) >= 16)


def redact(text):
    """`text` with every secret-shaped value replaced by `<redacted>`."""
    for shape in SECRET_SHAPES:
        text = shape.sub(REDACTED, text)
    for header in SECRET_HEADERS:
        text = header.sub(lambda m: m.group(1) + REDACTED, text)
    for pattern in (SECRET_KEY, SECRET_BEARER):
        text = pattern.sub(lambda m: m.group(1) + (REDACTED if generated(m.group(2))
                                                   else m.group(2)), text)
    return text


def redacted(path):
    """A text file's bytes with its secrets redacted, or None when the file
    is binary or holds nothing secret-shaped. A file in any encoding is read
    byte for byte (bytes UTF-8 can't decode pass through as they are), so a
    Latin-1 log is redacted too."""
    with open(path, "rb") as f:
        data = f.read()
    if b"\0" in data[:8192]:
        return None
    text = data.decode("utf-8", errors="surrogateescape")
    clean = redact(text)
    return clean.encode("utf-8", errors="surrogateescape") if clean != text else None


def scanned(folder, names):
    """{name: bytes to publish, or None for the file as it is} for each file
    redaction could process. A file it couldn't is left out: nothing
    unscanned is published."""
    out = {}
    for name in names:
        try:
            out[name] = redacted(os.path.join(folder, name))
        except (OSError, ValueError, UnicodeError, RecursionError):
            continue
    return out


def hash_blob(repo_dir, data):
    done = subprocess.run(["git", "-C", repo_dir, "hash-object", "-w", "--stdin"],
                          input=data, capture_output=True)
    if done.returncode != 0:
        raise ValueError(f"git hash-object: {done.stderr.decode(errors='replace').strip()}")
    return done.stdout.decode().strip()


def publish_evidence(gh, folder, prefix, repo_dir="."):
    """Commit each file in `folder` to the `agent-evidence` branch under
    `prefix`, with git plumbing and a normal push (the cloud proxy refuses
    the REST git-data routes), and return {file name: URL}. A text file goes
    with its secrets redacted. git runs in `repo_dir`, so the folder's paths
    are made absolute first."""
    folder = os.path.abspath(folder)
    clean = scanned(folder, evidence_files(folder))
    names = list(clean)
    if not names:
        return {}
    for attempt in range(3):
        fetched = subprocess.run(["git", "-C", repo_dir, "fetch", "-q", "origin",
                                  f"+refs/heads/{EVIDENCE_BRANCH}:refs/remotes/origin/{EVIDENCE_BRANCH}"],
                                 capture_output=True, text=True).returncode == 0
        parent = git(repo_dir, "rev-parse", f"origin/{EVIDENCE_BRANCH}") if fetched else None
        index = os.path.join(folder, ".agent-evidence-index")
        env = {"GIT_INDEX_FILE": index}
        try:
            if parent:
                git(repo_dir, "read-tree", parent, env=env)
            else:
                git(repo_dir, "read-tree", "--empty", env=env)
            for name in names:
                sha = (hash_blob(repo_dir, clean[name]) if clean[name] is not None
                       else git(repo_dir, "hash-object", "-w", os.path.join(folder, name)))
                git(repo_dir, "update-index", "--add", "--cacheinfo", f"100644,{sha},{prefix}/{name}",
                    env=env)
            tree = git(repo_dir, "write-tree", env=env)
        finally:
            if os.path.exists(index):
                os.remove(index)
        commit = git(repo_dir, "commit-tree", tree, *(["-p", parent] if parent else []),
                     "-m", f"Evidence: {prefix}", env=identity(repo_dir))
        pushed = subprocess.run(["git", "-C", repo_dir, "push", "-q", "origin",
                                 f"{commit}:refs/heads/{EVIDENCE_BRANCH}"],
                                capture_output=True, text=True)
        if pushed.returncode == 0:
            return {name: f"https://github.com/{gh.repo}/blob/{EVIDENCE_BRANCH}/{quote(prefix + '/' + name)}"
                    for name in names}
    raise ValueError(f"could not push evidence to {EVIDENCE_BRANCH}: {pushed.stderr.strip()}")


def keep_evidence(gh, folder, n, name):
    """Under a local tracker: copy the evidence beside the item it proves,
    in `evidence/<name>/`, and link each file by its path."""
    import shutil
    dest = os.path.join(os.path.dirname(gh.path(n, "comments.md")), "evidence", name)
    os.makedirs(dest, exist_ok=True)
    urls = {}
    files = sorted(evidence_files(folder) + evidence_files(folder, big=True))
    for file, clean in scanned(folder, files).items():
        if clean is None:
            shutil.copy2(os.path.join(folder, file), os.path.join(dest, file))
        else:
            with open(os.path.join(dest, file), "wb") as f:
                f.write(clean)
        urls[file] = os.path.relpath(os.path.join(dest, file))
    return urls


# `evidence:<file>`, with a space or a path before the name and punctuation
# after it: the name ends on a letter or digit, and a path the run wrote
# (its scratchpad) is replaced along with it.
EVIDENCE_LINK = re.compile(r"evidence:[ \t]*(?:[^\s|()`]*/)?([\w.-]*\w)")


def link_evidence(text, urls):
    """`text` with each `evidence:<file>` naming a published file replaced by
    its URL; any other stays as written."""
    return EVIDENCE_LINK.sub(lambda m: urls.get(m.group(1), m.group(0)), text)


REQUEST_SOURCES = ("chat", "intake", "panel", "app")


def request_marker(source):
    """The line that says a human asked for this issue, and through what, so
    the retro can learn from requests (`tasks/retro.md`, "Requests"): every
    issue is filed as `<me>`, so the author can't tell a request from the
    factory's own issues."""
    if source not in REQUEST_SOURCES:
        raise ValueError(f"a request comes from one of {', '.join(REQUEST_SOURCES)}")
    return f"<!-- agent:request from={source} -->"


def cmd_new(gh, config, repo, title, body, labels, me, key=None, evidence=None, repo_dir=".", now=None,
            request_from=None):
    """A new issue. With `evidence`, its files are published as a run's are
    and each `evidence:<file>` in the body links to one: a design overhaul's
    issues carry the sketch QA shoots the build against. With `request_from`,
    the body ends with the request marker, added after the body was made
    inert, so only the factory can write it."""
    local = tracker(config) == "local"
    if request_from is not None:
        body = f"{body.rstrip()}\n\n{request_marker(request_from)}\n"
    if key is not None and not (local and is_local(key)):
        raise ValueError("a key names a local issue, like SEAL-522, under tracker: "
                         "local; leave it out on GitHub, which numbers its own")
    name = f"new-{stamp(now or datetime.now(timezone.utc)).replace(':', '')}"
    if evidence and not local:
        urls = publish_evidence(gh, evidence, f"repo/{name}", repo_dir)
        body = link_evidence(body, urls)
    key = gh.create(title, body, labels, key=key, author=me)
    if evidence and local:
        urls = keep_evidence(gh, evidence, key, name)
        gh.set_body(key, link_evidence(body, urls))
    return ({"number": key, "folder": gh.folder(key)} if local else
            {"number": key, "url": f"https://github.com/{repo}/issues/{key}"})


HUMAN_STEPS = "<!-- agent:human-steps -->"


def file_human_steps(gh, config, issue, steps, me):
    """The one open issue holding every step only a human can take (Azure,
    DNS, secrets), so they are in one place: created once, then added to,
    each batch naming the issue it is for. Returns its number, or None when
    there are no steps. It carries no `agent:*` label, so it holds up nothing
    in the factory."""
    if not steps:
        return None
    lines = "\n".join(f"- [ ] {step.strip()}" for step in steps)
    # The issue number alone: GitHub renders its title, and a title is anyone's text.
    batch = f"For #{issue['number']}:\n\n{lines}\n"
    for raw in gh.list(gh.r("issues?state=open")):
        body = raw.get("body") or ""
        trusted = (raw.get("user") or {}).get("login") == me \
            or raw.get("author_association") in WRITE_ACCESS
        if not raw.get("pull_request") and trusted \
                and (HUMAN_STEPS in body or "<!-- agent:human-steps for=" in body):
            gh.comment(raw["number"], batch)
            return raw["number"]
    who = addressee(config, "dev")
    created = gh.call("POST", gh.r("issues"), {
        "title": "Steps only a human can take",
        "body": ("Every step the factory needs a human for outside the repo, in one place. The "
                 "factory built what it could and left these switched off; they hold up nothing "
                 f"in the factory.\n\n{batch}\n{HUMAN_STEPS}\n"),
        **({"assignees": [who]} if who else {})})
    return created["number"]


FOUND_ON_MAIN = re.compile(r"<!--\s*agent:found-on-main key=(\w+)((?:\s+[a-z]+=\w+)*)\s*-->")


def fault_key(title):
    """The same fault under the same title, give or take case and punctuation."""
    words = re.sub(r"[\W_]+", " ", title.lower()).strip()
    return hashlib.sha1(words.encode()).hexdigest()[:12]


def signature_key(signature):
    """The same fault by what failed: the command and its first error line,
    give or take case, punctuation, numbers and hashes, so two runs that word
    the title differently still find one issue."""
    words = re.sub(r"\b[0-9a-f]{7,40}\b|\d+", " ", signature.lower())
    words = re.sub(r"[\W_]+", " ", words).strip()
    return hashlib.sha1(("sig " + words).encode()).hexdigest()[:12]


def fault_keys(fault):
    """Every key a fault is known by: its signature's, when it has one, and
    its title's."""
    keys = [fault_key(fault["title"])]
    if (fault.get("signature") or "").strip():
        keys.insert(0, signature_key(fault["signature"]))
    return keys


def red_check_issues(gh, me):
    """Open issues for a fault that stops the line: the project's `check`
    failing on the default branch (`stops: true` in `found_on_main`)."""
    out = []
    for raw in gh.list(gh.r("issues?state=open&labels=needs-triage")):
        trusted = (raw.get("user") or {}).get("login") == me \
            or raw.get("author_association") in WRITE_ACCESS
        match = FOUND_ON_MAIN.search(raw.get("body") or "")
        if match and trusted and not raw.get("pull_request") and " stop=1" in match.group(2):
            out.append(raw["number"])
    return out


def file_found_on_main(gh, found, task, n, me):
    """File each fault a run reproduced on the default branch, outside its
    PR, as an issue for triage, once: a fault an open issue already carries
    gets a comment that this run saw it again. Returns `{number, new}` for
    each, in order."""
    if not found:
        return []
    open_keys = {}
    for raw in gh.list(gh.r("issues?state=open")):
        trusted = (raw.get("user") or {}).get("login") == me \
            or raw.get("author_association") in WRITE_ACCESS
        match = FOUND_ON_MAIN.search(raw.get("body") or "")
        if match and trusted and not raw.get("pull_request"):
            open_keys.setdefault(match.group(1), raw["number"])
            for extra in re.findall(r"title=(\w+)", match.group(2)):
                open_keys.setdefault(extra, raw["number"])
    by = f"#{n}, {task}" if n is not None else f"the {TITLE[task].lower()}"
    out = []
    for fault in found:
        keys = fault_keys(fault)
        known = next((open_keys[k] for k in keys if k in open_keys), None)
        if known is not None:
            gh.comment(known, f"Seen again by {by}.\n")
            out.append({"number": known, "new": False})
            continue
        extra = f" title={keys[1]}" if len(keys) > 1 else ""
        if fault.get("stops"):
            extra += " stop=1"
        created = gh.call("POST", gh.r("issues"), {
            "title": fault["title"].strip(),
            "body": (fault["body"].rstrip() + f"\n\nFound on the default branch by {by}.\n\n"
                     f"<!-- agent:found-on-main key={keys[0]}{extra} -->\n"),
            "labels": ["needs-triage"]})
        for k in keys:
            open_keys[k] = created["number"]
        out.append({"number": created["number"], "new": True})
    return out


RED_MAIN = "<!-- agent:red-main -->"
RED_MAIN_RUNS = 20
# A run that ended for these says nothing about the commit: a newer commit
# cancelled it, or its workflow chose not to run.
NO_VERDICT = ("cancelled", "skipped", "neutral", "stale")


def main_workflows(config):
    """The workflows whose newest finished push run on the default branch
    must be green before the factory merges (`main-workflows`, default the
    `stage-workflow`). `none` turns the check off."""
    value = config.get("main-workflows")
    if value is None:
        value = config.get("stage-workflow") or ""
    names = [w.strip() for w in value.split(",") if w.strip()]
    return [] if names == ["none"] else names


def red_main(gh, config):
    """The first of `main_workflows` whose newest finished push run on the
    default branch failed, as {workflow, run, sha, conclusion, url}, or None.
    A failure there (a deploy that lost a permission, an infrastructure step
    nobody took) is invisible to a PR's checks, so every merge on top of it
    lands on a branch nobody can deploy."""
    workflows = main_workflows(config)
    if not workflows:
        return None
    default = gh.default_branch()
    for workflow in workflows:
        try:
            runs = gh.get(gh.r(f"actions/workflows/{quote(workflow, safe='')}/runs?branch="
                               f"{quote(default, safe='')}&event=push&per_page={RED_MAIN_RUNS}"))
        except GitHubError:
            continue
        for run in (runs or {}).get("workflow_runs") or []:
            if run.get("status", "completed") != "completed" or run.get("conclusion") in NO_VERDICT:
                continue
            if run.get("conclusion") != "success":
                return {"workflow": workflow, "run": run.get("id"), "sha": run.get("head_sha"),
                        "conclusion": run.get("conclusion"), "url": run.get("html_url")}
            break
    return None


def red_main_issues(gh, me):
    out = []
    for raw in gh.list(gh.r("issues?state=open")):
        trusted = (raw.get("user") or {}).get("login") == me \
            or raw.get("author_association") in WRITE_ACCESS
        if trusted and not raw.get("pull_request") and RED_MAIN in (raw.get("body") or ""):
            out.append(raw["number"])
    return out


def file_red_main(gh, config, red, me, n):
    """One open issue for the human while the default branch is red: created
    once, then a comment for each new failed run, never one per held PR.
    Returns its number."""
    seen = f"<!-- agent:red-main run={red['run']} -->"
    text = (f"`{red['workflow']}` failed ({red['conclusion']}) on `{(red['sha'] or '')[:7]}`, the "
            f"newest finished push run on the default branch: {red['url'] or 'no link'}.\n\n"
            "The factory merges nothing until it is green again; PRs wait in `agent:merge`. Fix "
            "what failed (often a step only a human can take, such as rolling out infrastructure), "
            "then re-run the failed run so it reads green. A merge by hand also starts a new run.\n")
    for number in red_main_issues(gh, me):
        item = gh.item(number)
        if seen in item["body"] or any(seen in c["body"] for c in item["comments"]):
            return number
        gh.comment(number, f"{seen}\nStill red, first held #{n}.\n\n{text}")
        return number
    who = addressee(config, "dev")
    created = gh.call("POST", gh.r("issues"), {
        "title": "The default branch is red: the factory holds every merge",
        "body": f"{RED_MAIN}\n{seen}\nFirst held #{n}.\n\n{text}",
        **({"assignees": [who]} if who else {})})
    return created["number"]


def close_red_main(gh, me):
    """Close the red-main issue once the factory finds the branch green."""
    for number in red_main_issues(gh, me):
        gh.comment(number, "The default branch is green again, so the factory merges again.\n")
        gh.call("PATCH", gh.r(f"issues/{number}"), {"state": "closed", "state_reason": "completed"})


def after_merge_steps(config, files):
    """The steps only a human can take once a PR that changes these files
    has merged (`after-merge: <glob>=<step>; ...`), such as rolling out the
    infrastructure the PR changed."""
    steps = []
    for pair in (config.get("after-merge") or "").split(";"):
        glob, _, step = (part.strip() for part in pair.partition("="))
        glob = glob.rstrip("/") + "/**" if glob.endswith("/") else glob
        if glob and step and touched(files, [glob]) \
                and step.strip() not in steps:
            steps.append(step)
    return steps


def guarded_paths(paths, config):
    """The paths a proposal would change that a human reads before a merge:
    a path inside a guarded glob, or a folder that holds one."""
    globs = human_paths(config) + human_edits(config)
    hit = set(touched(paths, globs))
    for p in paths:
        folder = p.rstrip("*").rstrip("/")
        if folder in ("", ".") or any(g.split("*")[0].startswith(folder + "/") for g in globs):
            hit.add(p)
    return sorted(hit)


def builds_itself(proposal, config):
    """Whether a scan's proposal goes straight to `agent:spec`: the autonomy
    lets the factory take two-way doors, the proposal is one (`door`), small
    enough (`size` S or M), names the paths it changes, and none of them is a
    file a human reads before a merge. Everything else waits for a human, and
    a design overhaul always does, however the scan rated it."""
    if proposal.get("title", "").strip().lower().startswith("design overhaul"):
        return False
    return (autonomy(config) != "supervised"
            and proposal.get("door") == "two-way"
            and proposal.get("size") in ("S", "M")
            and bool(proposal.get("paths"))
            and not guarded_paths(proposal["paths"], config))


def file_proposals(gh, config, result, task, me):
    """File a scan's proposals and close the ones it found resolved. A
    proposal the factory may build itself is labelled `agent:spec`; the rest
    `agent:proposal`, for a human to choose. Returns the numbers by fate."""
    out = {"started": [], "waiting": [], "closed": []}
    proposals = result.get("proposals") or []
    if proposals:
        mine = re.compile(r"<!--\s*agent:proposal-from\s")
        open_titles = {i["title"] for i in gh.list(gh.r("issues?state=open"))
                       if not i.get("pull_request") and mine.search(i.get("body") or "")}
    for proposal in proposals:
        if proposal["title"] in open_titles:
            continue
        start = builds_itself(proposal, config)
        meta = []
        if proposal.get("door") or proposal.get("size"):
            meta.append(f"**Door:** {proposal.get('door', '?')} · **Size:** {proposal.get('size', '?')}")
        if proposal.get("paths"):
            meta.append("**Paths:** " + ", ".join(f"`{p}`" for p in proposal["paths"]))
        body = proposal["body"].rstrip()
        if meta:
            body += "\n\n" + "\n".join(meta)
        created = gh.call("POST", gh.r("issues"), {
            "title": proposal["title"],
            "body": body + f"\n\n<!-- agent:proposal-from {task} -->\n",
            "labels": [PREFIX + "spec" if start else PROPOSAL]})
        out["started" if start else "waiting"].append(created["number"])
        open_titles.add(proposal["title"])
    for r in result.get("resolved") or []:
        n = item_id(r["number"])
        raw = gh.get(gh.r(f"issues/{n}"))
        # Only an open proposal a scan filed, and nothing a run holds now.
        if raw.get("state") != "open" or raw.get("pull_request") \
                or "agent:proposal-from" not in (raw.get("body") or "") \
                or (raw.get("user") or {}).get("login") != me \
                or PROPOSAL not in {lb["name"] for lb in raw.get("labels", [])} \
                or any(lb["name"].startswith(PREFIX) and lb["name"] != PROPOSAL
                       or lb["name"] == ENTRY for lb in raw.get("labels", [])):
            continue  # a run took it, or someone asked for it: not the scan's to close
        gh.comment(n, f"The {TITLE[task].lower()} found that this no longer holds: "
                      f"{r['reason'].strip()}\n")
        gh.call("PATCH", gh.r(f"issues/{n}"), {"state": "closed", "state_reason": "not_planned"})
        out["closed"].append(n)
    return out


def cmd_apply(gh, config, me, result, label, repo_dir, now):
    task = result["task"]
    resume = None
    if task == "update-branch" and label and label.startswith(PREFIX):
        taken = label[len(PREFIX):]
        resume = taken if taken in ("qa", "merge") else None
    n = result.get("item")
    item = gh.item(n) if n else None
    if task == "update-branch" and resume is None and item:
        # Merge sent the PR here because only merges of the default branch
        # moved its head after QA: bring QA forward and go back to merge.
        runs = markers(item["comments"], "run")
        if runs and runs[-1]["task"] == "merge" and runs[-1].get("resume") == "merge":
            resume = "merge"
    issue = pr = None
    if item and item["kind"] == "pr":
        pr = item
        issue = gh.item(item["issue"]) if item.get("issue") else None
    elif item:
        issue = item
        pr_number = gh.pr_for(n)
        pr = gh.item(pr_number) if pr_number else None
        if pr and pr["state"] != "open":
            pr = None
    decision = decide(result, issue, pr, config, me, now, resume)

    if result.get("branch"):
        # Work is pushed even when the run waits, so nothing is lost.
        if pr and pr["state"] != "open":
            raise ValueError(f"PR #{pr['number']} is no longer open; nothing was pushed")
        push(repo_dir, result["branch"], gh.default_branch())
    if task == "implement" and result.get("branch") and pr is None:
        body = factory_pr_body(result.get("pr_body") or "", issue["number"])
        created = gh.call("POST", gh.r("pulls"), {
            "title": result.get("pr_title") or issue["title"], "head": result["branch"],
            "base": gh.default_branch(), "body": body, "draft": False})
        gh.add_labels(created["number"], [PR_LABEL])
        pr = gh.item(created["number"])
    elif task in REFRESH_BODY and result.get("pr_body") and pr and issue:
        # The PR changed since it was opened; the body says what it does now.
        gh.call("PATCH", gh.r(f"pulls/{pr['number']}"),
                {"body": factory_pr_body(result["pr_body"], issue["number"])})

    urls = {}
    if result.get("evidence") and gh.kind == "local":
        urls = keep_evidence(gh, result["evidence"], n if n is not None else gh.log_issue(),
                             f"{task}-{stamp(now).replace(':', '')}")
    elif result.get("evidence"):
        key = n or "repo"
        urls = publish_evidence(gh, result["evidence"], f"{key}/{task}-{stamp(now).replace(':', '')}",
                                repo_dir)

    def linked(text):
        # The comment, the issue's sections and a scan's proposals all link
        # evidence: a `Design` section's sketch is what QA shoots the build against.
        return link_evidence(text, urls)
    comment = linked(result.get("comment", ""))
    if result.get("evidence") and gh.kind != "local":
        left = evidence_files(result["evidence"], big=True)
        if left:
            comment += ("\n\nLeft out of the evidence, over 50 MB: "
                        + ", ".join(f"`{name}`" for name in left) + ".")
    if result.get("evidence"):
        names = evidence_files(result["evidence"])
        clean = scanned(result["evidence"], names)
        hidden = [name for name in names if clean.get(name) is not None]
        unscanned = [name for name in names if name not in clean]
        if unscanned:
            comment += ("\n\nLeft out of the evidence, it could not be scanned for secrets: "
                        + ", ".join(f"`{name}`" for name in unscanned) + ".")
        if hidden:
            comment += ("\n\nSecrets redacted from the evidence before it was published: "
                        + ", ".join(f"`{name}`" for name in hidden) + ".")
    result = {**result, "comment": comment}
    if result.get("sections"):
        result["sections"] = {h: linked(t) for h, t in result["sections"].items()}
    if result.get("proposals"):
        result["proposals"] = [{**p, "body": linked(p["body"])} for p in result["proposals"]]
    found = file_found_on_main(gh, [{**f, "body": linked(f["body"])} for f in result.get("found_on_main") or []],
                               task, n, me)

    next_n = pr["number"] if decision["label_on"] == "pr" and pr else (issue or {}).get("number")
    steps = file_human_steps(gh, config, issue, result.get("human_steps"), me) if issue else None
    proposals = file_proposals(gh, config, result, task, me) if task in SCANS else None
    if decision["comment_on"] == "log":
        target_n = gh.log_issue()
        comments = gh.comments(target_n)
        body = comment_body(decision, result, comments, config, next_n, steps, proposals, found)
        body = f"<!-- agent:scan kind={task} at={stamp(now)} -->\n" + body
    else:
        target_n = pr["number"] if decision["comment_on"] == "pr" and pr else issue["number"]
        comments = (pr or issue)["comments"] if decision["comment_on"] == "pr" and pr else issue["comments"]
        body = comment_body(decision, result, comments, config, next_n, steps, found=found)
    url = gh.comment(target_n, body)

    if issue and task == "spec" and result.get("body"):
        body = re.sub(r"<!--\s*agent-plan:[^>]*-->\n?", "", result["body"]).rstrip() + "\n"
        if result.get("plan"):
            body += f"\n<!-- agent-plan: {', '.join(result['plan'])} -->\n"
        gh.set_body(issue["number"], with_decisions(body, decision["decisions"], task, autonomy(config)))
    elif issue and decision["decisions"]:
        fresh = gh.get(gh.r(f"issues/{issue['number']}"))["body"] or ""
        gh.set_body(issue["number"], with_decisions(fresh, decision["decisions"], task, autonomy(config)))

    tickets = []
    if issue and task == "spec" and result.get("tickets") and decision["wait"] is None:
        plan = result.get("plan") if result.get("plan") is not None else plan_of(issue)
        for t in result["tickets"]:
            deps = [tickets[i] for i in t.get("depends_on", []) if i < len(tickets)]
            body = t["body"].rstrip() + f"\n\nPart of #{issue['number']}\n"
            if deps:
                body += "Blocked by " + ", ".join(f"#{d}" for d in deps) + "\n"
            body += f"\n<!-- agent-plan: {', '.join(plan or [])} -->\n"
            created = gh.call("POST", gh.r("issues"), {
                "title": t["title"], "body": body, "labels": [PREFIX + decision["target"]]})
            tickets.append(created["number"])
    if issue and result.get("sections"):
        fresh = gh.get(gh.r(f"issues/{issue['number']}"))["body"] or ""
        for heading, text in result["sections"].items():
            fresh = with_section(fresh, heading, text)
        gh.set_body(issue["number"], fresh)
    if pr and result.get("inline"):
        comments = [{"path": c["path"], "line": int(c["line"]), "side": "RIGHT", "body": c["body"]}
                    for c in result["inline"]]
        try:
            gh.call("POST", gh.r(f"pulls/{pr['number']}/reviews"), {
                "commit_id": result.get("head") or pr["head"], "event": "COMMENT",
                "body": "The findings this review left for a decision, on their lines.",
                "comments": comments})
        except GitHubError:
            pass  # a line outside the diff; the findings are in the run's comment too

    if result.get("duplicate_of") and decision["wait"] is None and issue:
        gh.call("PATCH", gh.r(f"issues/{issue['number']}"),
                {"state": "closed", "state_reason": "not_planned"})

    # Labels: the lock comes off where the run took it; the next label goes on
    # the issue or the PR.
    if item:
        gh.remove_label(item["number"], IN_PROGRESS)
    if decision["add_label"] and decision["label_on"]:
        on = pr["number"] if decision["label_on"] == "pr" and pr else issue["number"]
        gh.add_labels(on, [decision["add_label"]])
        who = addressee(config, decision["owner"]) if decision["owner"] else None
        if who:
            try:
                gh.call("POST", gh.r(f"issues/{on}/assignees"), {"assignees": [who]})
            except GitHubError:
                pass
    return {"comment": url, "next": decision["target"], "wait": decision["wait"],
            "label": decision["add_label"],
            "proposals": (proposals or {}).get("started", []) + (proposals or {}).get("waiting", []),
            "started": (proposals or {}).get("started", []),
            "closed": (proposals or {}).get("closed", []), "tickets": tickets,
            "pr": pr["number"] if pr else None}


MAX_MERGE_WALK = 20


def only_merges(gh, base, head, default):
    """True when the first-parent chain from `head` back to `base` holds only
    merges whose second parent is on the default branch: GitHub's «Update
    branch», or the factory's own update. Anything else on that chain, a fix
    pushed after QA say, is not. The commits the merges brought in from the
    default branch are not on the chain, so they are not inspected."""
    try:
        sha = head
        for _ in range(MAX_MERGE_WALK):
            if sha == base:
                return sha != head
            parents = [p["sha"] for p in gh.get(gh.r(f"commits/{quote(sha)}")).get("parents") or []]
            if len(parents) != 2:
                return False
            status = gh.get(gh.r(f"compare/{quote(parents[1])}...{quote(default)}")).get("status")
            if status not in ("ahead", "identical"):
                return False
            sha = parents[0]
    except GitHubError:
        return False
    return False


NUMBERED = re.compile(r"^(\d+)[-_]")


def numbered_clash(ours, theirs):
    """Files both sides added in one folder under one number (two ADRs 0012,
    two migrations 0013): a merge git calls clean that still needs a run to
    renumber. Returns the clashing pairs."""
    def key(path):
        folder, _, name = path.rpartition("/")
        match = NUMBERED.match(name)
        return (folder, int(match.group(1))) if match else None
    seen = {key(f): f for f in theirs if key(f)}
    return sorted((f, seen[key(f)]) for f in ours if key(f) in seen)


def cmd_update(gh, config, me, n, now, label, resume):
    """Bring a PR that is only behind the default branch up to date without a
    run: GitHub merges the default branch in, the factory records a clean
    `update-branch` at the new head, so QA's verdict carries forward, and the
    label goes back for `resume`. Returns `agent: true` when a run must do it:
    a conflict, a numbered file both sides added, or GitHub refusing."""
    if not gh.remove_label(n, label):
        return {"updated": False, "why": f"Another run took {label} first."}
    gh.add_labels(n, [IN_PROGRESS])
    try:
        return update_now(gh, config, me, n, now, resume)
    finally:
        gh.remove_label(n, IN_PROGRESS)
        gh.add_labels(n, [label])


def update_now(gh, config, me, n, now, resume, wait=2, tries=10):
    if getattr(gh, "kind", "github") == "local":
        return {"updated": False, "agent": True, "why": "A local tracker updates in a run."}
    pr = gh.item(n)
    if not pr.get("mergeable"):
        return {"updated": False, "agent": True,
                "why": "The PR conflicts with the default branch, or GitHub can't tell yet."}
    default = gh.default_branch()
    ours = [f["filename"] for f in gh.list(gh.r(f"pulls/{n}/files")) if f.get("status") == "added"]
    compare = gh.get(gh.r(f"compare/{quote(pr['head'])}...{quote(default)}"))
    theirs = [f["filename"] for f in compare.get("files") or [] if f.get("status") == "added"]
    clash = numbered_clash(ours, theirs)
    if clash:
        return {"updated": False, "agent": True,
                "why": "Both sides added a numbered file: "
                       + ", ".join(f"`{a}` and `{b}`" for a, b in clash) + "."}
    try:
        gh.call("PUT", gh.r(f"pulls/{n}/update-branch"), {"expected_head_sha": pr["head"]})
    except GitHubError as error:
        return {"updated": False, "agent": True, "why": f"GitHub refused the update: {error}"}
    head = pr["head"]
    for _ in range(tries):
        head = gh.get(gh.r(f"pulls/{n}"))["head"]["sha"]
        if head != pr["head"]:
            break
        if wait:
            import time
            time.sleep(wait)
    if head != pr["head"] and not only_merges(gh, pr["head"], head, default):
        # Something besides GitHub's merge landed while it ran (a push in the
        # window): nobody verified it, so a run must look.
        return {"updated": False, "agent": True,
                "why": f"The head moved to {head}, and not only by GitHub's merge."}
    if head == pr["head"]:
        # GitHub merges in the background. The next merge sees that only a
        # merge moved the head, and a cheap update-branch run carries QA on.
        return {"updated": True, "pending": True,
                "why": "GitHub is still merging; the head has not moved yet."}
    gh.comment(n, f"<!-- agent:run task=update-branch outcome=forward next={resume} tokens=0"
                  f" at={stamp(now)} head={head} clean=1 resume={resume} -->\n"
                  f"## Update branch · by the conductor\n\nGitHub merged `{default}` into the "
                  f"branch at `{head}` without a conflict, and no numbered file clashed, so no run "
                  "was needed. CI checks the new head before the merge.\n"
                  + handoff({"task": "update-branch", "wait": None, "target": resume}, config, n)
                  + "\n")
    return {"updated": True, "head": head}


def cmd_merge(gh, config, me, n, now, label=PREFIX + "merge"):
    """Merge a PR the factory may merge, or say why not. `label` is the label
    the queue entry names: `agent:merge`, or the wait a human answered."""
    if not gh.remove_label(n, label):
        return {"merged": False, "why": f"Another run took {label} first."}
    gh.add_labels(n, [IN_PROGRESS])
    try:
        return merge_now(gh, config, me, n, now)
    finally:
        gh.remove_label(n, IN_PROGRESS)


MAX_GATE_WALK = 50
COMMIT_FILE_PAGES = 30  # GitHub lists at most 3000 files of a commit


def changed_since(gh, base, head, default):
    """The files each commit on the first-parent chain from `head` back to
    `base` changed, as {path: [short shas]}, leaving out merges whose second
    parent is on the default branch (what they bring in was not the PR's
    work). None when the chain doesn't reach `base`: a rewritten history."""
    found = {}
    try:
        sha = head
        for _ in range(MAX_GATE_WALK):
            if sha == base:
                return found
            commit = gh.get(gh.r(f"commits/{quote(sha)}?per_page=100&page=1"))
            parents = [p["sha"] for p in commit.get("parents") or []]
            if not parents:
                return None
            update = len(parents) == 2 and gh.get(gh.r(
                f"compare/{quote(parents[1])}...{quote(default)}")).get("status") in ("ahead", "identical")
            if not update:
                files, page = list(commit.get("files") or []), 1
                while len(files) == 100 * page and page < COMMIT_FILE_PAGES:
                    page += 1
                    files += gh.get(gh.r(f"commits/{quote(sha)}?per_page=100&page={page}")).get("files") or []
                for f in files:
                    for path in filter(None, (f.get("filename"), f.get("previous_filename"))):
                        found.setdefault(path, []).insert(0, sha[:7])
            sha = parents[0]
    except GitHubError:
        return None
    return None


def merge_now(gh, config, me, n, now):
    pr = gh.item(n)

    def stop(why, label, outcome="blocked", nxt=None, reason="blocked", detail=""):
        marker = (f"<!-- agent:run task=merge outcome={outcome} next={nxt or 'human'}"
                  f" tokens=0 at={stamp(now)}"
                  + (" resume=merge" if nxt == "update-branch" else "") + " -->")
        if not nxt:
            # A gate names the head the human reads, so a later change to
            # what they read asks them again.
            head = f" head={pr['head']}" if reason == "gate" else ""
            marker += f"\n<!-- agent:wait reason={reason} resume=merge{head} at={stamp(now)} -->"
        wait = None if nxt else {"resume": "merge"}
        gh.comment(n, f"{marker}\n## Merge · not merged\n\n{why}\n"
                      + (f"\n{detail}\n" if detail else "")
                      + handoff({"task": "merge", "wait": wait, "target": nxt, "owner": "dev"}, config, n) + "\n")
        gh.add_labels(n, [label])
        return {"merged": False, "why": why}

    if pr["state"] == "open" and gh.behind(pr):
        gh.add_labels(n, [PREFIX + "merge"])
        return {"merged": False, "pending": True,
                "why": "The branch is behind the default branch; the queue updates it first."}
    runs = gh.get(gh.r(f"commits/{pr['head']}/check-runs?per_page=100"))["check_runs"]
    statuses = gh.get(gh.r(f"commits/{pr['head']}/status"))["statuses"]
    state = checks_state(runs, statuses)
    if state == "none":
        commit = gh.get(gh.r(f"commits/{pr['head']}"))["commit"]
        young = now - parse_time(commit["committer"]["date"]) < CHECKS_GRACE
        state = "pending" if young else "success"
    if state == "failure":
        reason = never_ran(gh, runs)
        if reason:
            gh.add_labels(n, [PREFIX + "merge"])
            return {"merged": False, "pending": True,
                    "why": f"CI never ran on the head: {reason} The merge waits until CI runs."}
    changed = gh.list(gh.r(f"pulls/{n}/files"))
    # A rename counts at its old path too, so moving a guarded file away waits.
    files = [f["filename"] for f in changed] \
        + [f["previous_filename"] for f in changed if f.get("previous_filename")]
    # A rename counts as a change to the old path too.
    edited = [f["filename"] for f in changed if f.get("status", "modified") != "added"] \
        + [f["previous_filename"] for f in changed if f.get("previous_filename")]
    verified = verified_head(pr)
    merged_only = bool(verified) and verified != pr["head"] and pr.get("mergeable") \
        and only_merges(gh, verified, pr["head"], gh.default_branch())
    waits = markers(pr["comments"], "wait")
    gate = waits[-1] if waits and waits[-1]["reason"] == "gate" else {}
    after = None
    if gate and gate.get("head") != pr["head"] and resumes_gate(None, pr, "merge"):
        # A gate with no head (written before gates named one) can't say what
        # the human read: ask again, as for a history that can't be followed.
        after = changed_since(gh, gate["head"], pr["head"], gh.default_branch()) \
            if gate.get("head") else None
        if after is None:
            after = {f: [] for f in files}
    verdict = merge_verdict(pr, state, me, files, human_paths(config),
                            edited, human_edits(config), merged_only,
                            [d for d in doors_in(changed, config) if d["file"] not in
                             touched(files, human_paths(config))], after, changed)
    if verdict["verdict"] == "pending":
        gh.add_labels(n, [PREFIX + "merge"])
        return {"merged": False, "pending": True, "why": verdict["why"]}
    if verdict["verdict"] == "update":
        gh.add_labels(n, [PREFIX + "update-branch"])
        return {"merged": False, "why": verdict["why"]}
    if verdict["verdict"] == "back":
        return stop(verdict["why"], PREFIX + verdict["next"], "back", verdict["next"])
    if verdict["verdict"] == "gate":
        return stop(verdict["why"], NEEDS_HUMAN, reason="gate", detail=verdict["detail"])
    if verdict["verdict"] != "merge":
        return stop(verdict["why"], NEEDS_HUMAN)
    red = red_main(gh, config)
    if red:
        gh.add_labels(n, [PREFIX + "merge"])
        issue = file_red_main(gh, config, red, me, n)
        return {"merged": False, "pending": True, "red_main": issue,
                "why": f"`{red['workflow']}` is red on the default branch (#{issue}); "
                       "the merge waits until it is green."}
    if main_workflows(config):
        close_red_main(gh, me)
    try:
        gh.call("PUT", gh.r(f"pulls/{n}/merge"),
                {"sha": pr["head"], "merge_method": merge_method(config)})
    except GitHubError as error:
        return stop(f"GitHub refused the merge: {error}. A branch rule may ask for a "
                    "review or a check the factory can't give; merge it by hand, or "
                    "change the rule.", NEEDS_HUMAN)
    gh.comment(n, f"<!-- agent:run task=merge outcome=done next=none tokens=0 at={stamp(now)}"
                  f" head={pr['head']} -->\n## Merge\n\nMerged at `{pr['head']}`: QA passed on "
                  f"this head and every check is green.\n"
                  + handoff({"task": "merge", "wait": None, "target": None}, config, n) + "\n")
    steps = file_human_steps(gh, config, {"number": n}, after_merge_steps(config, files), me)
    if pr.get("issue"):
        write_log(gh, pr["issue"], now, me)
    return {"merged": True, "pr": n, "issue": pr.get("issue"),
            **({"human_steps": steps} if steps else {})}


PART_OF = re.compile(rf"(?mi)^Part of #{REF}\s*$")


def close_finished_parent(gh, issue, me):
    """Close the issue `issue` is a ticket of (`Part of #p`, written when spec
    split it) once every other ticket of it is closed, so no human has to.
    Only a ticket the factory wrote counts, only an issue is closed, and a
    parent a human or a run still holds, or one the factory never ran on,
    stays open. `issue` itself counts as done: GitHub may not have closed it
    yet when its PR has just merged. Returns the parent's number when closed."""
    match = PART_OF.search(issue["body"])
    if not match or issue["author"] != me:
        return None
    p = item_id(match.group(1))
    parent = gh.item(p)
    if parent["kind"] != "issue" or parent["state"] != "open" \
            or any(l.startswith(PREFIX) for l in parent["labels"]) \
            or not markers(parent["comments"], "run"):
        return None
    tickets = re.compile(rf"(?mi)^Part of #{re.escape(str(p))}\s*$")
    for raw in gh.list(gh.r("issues?state=open")):
        if raw.get("pull_request") or raw["number"] == issue["number"]:
            continue
        if tickets.search(raw.get("body") or "") and (raw.get("user") or {}).get("login") == me:
            return None
    gh.comment(p, "Every ticket of this issue is closed, so the factory closes it.\n")
    gh.call("PATCH", gh.r(f"issues/{p}"), {"state": "closed", "state_reason": "completed"})
    return p


def write_log(gh, issue_number, now, me):
    """The close log for a merged issue, then its parent closed when this was
    its last open ticket. GitHub closes an issue its merged PR closes; a local
    issue is closed here, whether the factory or a human merged."""
    issue = gh.item(issue_number)
    if is_local(issue_number) and issue["state"] == "open":
        merged = gh.pr_for(issue_number)
        if merged and gh.item(merged, with_comments=False).get("merged"):
            gh.call("PATCH", gh.r(f"issues/{issue_number}"),
                    {"state": "closed", "state_reason": "completed"})
    if markers(issue["comments"], "log"):
        return None
    pr_number = gh.pr_for(issue_number)
    pr = gh.item(pr_number) if pr_number else None
    url = gh.comment(issue_number, report(issue, pr, now))
    close_finished_parent(gh, issue, me)
    return url


def cmd_relay(gh, n, text, name):
    """Post an answer from the intake page on the issue or PR whose wait it
    answers. It goes up as the factory's account, which the next run reads
    as a human's answer, so it is refused unless the wait is the person's."""
    issue = gh.item(n)
    if issue["kind"] != "issue":
        raise ValueError(f"#{n} is a PR; the intake answers on its issue")
    pr_n = gh.pr_for(n)
    candidates = [issue] + ([gh.item(pr_n)] if pr_n else [])
    waiting = [i for i in candidates if {NEEDS_HUMAN, BLOCKED} & set(i["labels"])]
    wait = last_wait(waiting[-1]["comments"]) if waiting else None
    if not wait:
        raise ValueError(f"nothing on #{n} waits for an answer")
    if not page_answers(wait):
        raise ValueError(f"the {wait['reason']} wait on #{waiting[-1]['number']} is the owner's "
                         "to answer, not the intake page's")
    quoted = "\n".join("> " + line for line in neutral(text).strip().splitlines())
    body = f"{neutral(name).strip() or 'Someone'} answered on the intake page:\n\n{quoted}\n"
    item = waiting[-1]["number"]
    return {"item": item, "reason": wait["reason"], "url": gh.comment(item, body)}


# ── The control panel ───────────────────────────────────────────────────────
# Fabrikkpanelet is an Artifact page the owner steers the factory from. It
# reads a snapshot (`panel snapshot`) from its own database and queues the
# owner's commands there; the session that watches the page applies them
# (`panel apply`), so every GitHub write goes through the conductor.

PANEL_STAGES = ["explore", "spec", "design", "architecture", "implement", "review", "qa", "merge"]
PANEL_KINDS = ("order", "pause", "resume", "start", "answer", "change", "create", "archive")
def session_title(repo):
    return re.compile(rf"^Factory {re.escape(repo.split('/')[-1])} #(\d+)\b")


def factory_session(session, repo):
    """One of this repo's factory sessions that works an item: tagged for the
    repo, and not the dispatcher, which no one may archive from the panel."""
    tags = session.get("tags") or []
    return "factory:" + repo.split("/")[-1] in tags and "factory:dispatcher" not in tags


def stuck_session(session, repo, open_numbers):
    """A factory session stopped mid-run, on items that are all still open."""
    numbers = [int(n) for n in re.findall(r"#(\d+)", session.get("title") or "")]
    return (factory_session(session, repo) and "BLOCKED" in (session.get("status_bucket") or "")
            and bool(numbers) and all(n in open_numbers for n in numbers))


def lock_at(gh, n):
    """When the item's current `agent:in-progress` lock was taken, or None
    when no lock is on it now."""
    taken = None
    for event in gh.list(gh.r(f"issues/{n}/events")):
        if (event.get("label") or {}).get("name") != IN_PROGRESS:
            continue
        if event["event"] == "labeled":
            taken = parse_time(event["created_at"])
        elif event["event"] == "unlabeled":
            taken = None
    return taken


def panel_text(body, limit=2000):
    """A comment as the panel shows it: no markers, no footer."""
    text = re.sub(r"<!--.*?-->", "", body or "", flags=re.S)
    text = re.sub(r"\n-{3,}\n_Generated by.*\Z", "", text, flags=re.S)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return text[:limit]


RECOMMENDED = re.compile(r"_Recommended:\s*(.+?)_(?=[\s,.]|$)", re.S)
GUARD_SENTENCE = re.compile(r"files a human reads before a merge:(.*?)\.(?:\s|$)", re.S)
GUARD_SECTION = re.compile(r"^#+ Guarded files\s*\n(.*?)(?=^#+ |\Z)", re.S | re.M)


def wait_question(comments):
    """What the latest wait asks, from the factory's own comment."""
    detail = wait_detail(None, None, comments)
    return detail["question"] if detail else None


def section(body, heading, limit=1500):
    match = re.search(rf"^##\s+{heading}\s*\n(.*?)(?=^##\s|\Z)", body or "", re.S | re.M | re.I)
    return panel_text(match.group(1), limit) if match else None


def wait_detail(gh, holder, comments):
    """What the latest wait on `holder` asks, and what the owner needs to
    decide it: its kind, the factory's recommendations, and for a merge gate
    the guarded files with their diffs and the PR's own summary."""
    trusted = [c for c in comments if c.get("association") in WRITE_ACCESS]
    for comment in reversed(trusted):
        found = markers_in(comment, "wait")
        if not found:
            continue
        wait, text = found[-1], panel_text(comment["body"], 20000)
        match = re.search(r"#+ Waiting for a human\s*\n(.*?)(?=\n#+ (?:Next|Guarded files)\b|\Z)",
                          text, re.S | re.I)
        if not match:
            match = re.search(r"\A(?:#+ [^\n]*\n)?(.*?)(?=\n#+ (?:Next|Guarded files)\b|\Z)", text, re.S)
        question = (match.group(1) if match else text).strip()
        detail = {"reason": wait["reason"], "resume": wait["resume"], "at": wait["at"],
                  "question": question[:2500],
                  "recommendations": [panel_text(r, 600) for r in RECOMMENDED.findall(comment["body"])][:6]}
        if holder is not None:
            detail["on"] = holder["number"]
            detail["key"] = f"{holder['number']}-{wait['at']}"
        grouped = GUARD_SECTION.search(comment["body"])
        guarded = grouped or GUARD_SENTENCE.search(comment["body"])
        if gh is not None and holder is not None and holder["kind"] == "pr" and guarded:
            changed = {f["filename"]: f for f in gh.list(gh.r(f"pulls/{holder['number']}/files"))}
            named = re.sub(r"^(`{3,})diff\n.*?^\1$", "", guarded.group(1), flags=re.S | re.M)
            names = [html.unescape(a or b) for a, b in
                     re.findall(r"<code>([^<]+)</code>|`([^`]+)`", named)]
            # The section names a rename's old path too, which the PR no longer has.
            paths = list(dict.fromkeys(p for p in names if p in changed or not grouped))
            detail["files"] = [{"path": path, "status": changed.get(path, {}).get("status"),
                                "additions": changed.get(path, {}).get("additions", 0),
                                "deletions": changed.get(path, {}).get("deletions", 0),
                                "patch": (changed.get(path, {}).get("patch") or "")[:6000]}
                               for path in paths]
            detail["changed"] = {"files": len(changed),
                                 "additions": sum(f.get("additions", 0) for f in changed.values()),
                                 "deletions": sum(f.get("deletions", 0) for f in changed.values())}
            detail["summary"] = section(holder.get("body"), "Summary")
            detail["danger"] = section(holder.get("body"), "Merge Danger", 900)
        return detail
    return None


def panel_status(names, live):
    if NEEDS_HUMAN in names:
        return "wait"
    if BLOCKED in names:
        return "blocked"
    if IN_PROGRESS in names or live:
        return "run"  # a run holds it, paused or not: it takes a seat until it ends
    if PAUSED in names:
        return "paused"
    return "queued" if trigger({"labels": names}) else "idle"


PANEL_DONE_DAYS = 21


def panel_done(gh, now):
    """The factory's PRs merged in the last PANEL_DONE_DAYS days, newest
    first, for the panel's charts: when each opened and merged."""
    since = now - timedelta(days=PANEL_DONE_DAYS)
    done = []
    for raw in gh.list(gh.r(f"issues?state=closed&labels={quote(PR_LABEL)}&since={stamp(since)}")):
        merged = (raw.get("pull_request") or {}).get("merged_at")
        if not merged or parse_time(merged) < since:
            continue
        done.append({"n": raw["number"], "title": raw["title"], "issue": pr_issue(raw.get("body") or ""),
                     "opened": raw.get("created_at"), "merged": merged})
    return sorted(done, key=lambda d: d["merged"], reverse=True)


PANEL_RELEASE_MAX = 30
MERGED_PR = re.compile(r"^Merge pull request #(\d+)\b")
SQUASHED_PR = re.compile(r"\(#(\d+)\)\s*$")


RELEASE_RUNS = 20  # successful runs looked at for one whose deploy step ran
COMPARE_PAGES = 30  # pages of 100 commits read from a compare


def latest_run(gh, workflow, step=""):
    """The newest successful run of `.github/workflows/<workflow>` that
    deployed, or None. A workflow can finish green having skipped its
    deploy (the commit was no longer the top of the branch, say), so with
    `step` named, a run counts only when a step of that name succeeded in
    one of its jobs; without it, any successful run counts."""
    runs = gh.get(gh.r(f"actions/workflows/{quote(workflow, safe='')}/runs"
                       f"?status=success&per_page={RELEASE_RUNS if step else 1}"))
    for run in (runs or {}).get("workflow_runs") or []:
        if not step:
            return run
        jobs = gh.get(gh.r(f"actions/runs/{run['id']}/jobs?per_page=100")) or {}
        if any(s.get("name") == step and s.get("conclusion") == "success"
               for job in jobs.get("jobs") or [] for s in job.get("steps") or []):
            return run
    return None


def compare_commits(gh, base, head):
    """Every commit on `head` since `base`, oldest first, read page by page:
    one compare answers with at most 250 commits, the oldest, so a long
    stretch since the last release would leave out the newest PRs."""
    path = f"compare/{quote(base, safe='')}...{quote(head, safe='')}"
    commits, total = [], None
    for page in range(1, COMPARE_PAGES + 1):
        answer = gh.get(gh.r(f"{path}?per_page=100&page={page}"))
        total = answer.get("total_commits", total)
        batch = answer.get("commits") or []
        commits.extend(batch)
        if len(batch) < 100 or (total is not None and len(commits) >= total):
            break
    return commits, (total if total is not None else len(commits))


def release_prs(gh, base, head):
    """The PRs merged on `head` since `base`, newest first, from the merge
    commits' messages (`Merge pull request #N`, or a squash's `… (#N)`), else
    from the PRs GitHub links each commit to (a rebase merge)."""
    commits, total = compare_commits(gh, base, head)
    commits = list(reversed(commits))  # newest first
    titles = [((c.get("commit") or {}).get("message") or "").split("\n", 1)[0] for c in commits]
    # A merge commit names its PR; when there are any, the branch commits'
    # own «(#N)» endings name issues, not PRs, so only a squash-merged
    # history reads them.
    merged = [MERGED_PR.match(t) for t in titles]
    matches = [m for m in merged if m] or [SQUASHED_PR.search(t) for t in titles]
    numbers = []
    for match in matches:
        if match and int(match.group(1)) not in numbers:
            numbers.append(int(match.group(1)))
    if not numbers:
        for commit in commits[:PANEL_RELEASE_MAX]:
            for pr in gh.get(gh.r(f"commits/{commit['sha']}/pulls")) or []:
                if pr.get("merged_at") and pr["number"] not in numbers:
                    numbers.append(pr["number"])
    truncated = total > len(commits)  # past COMPARE_PAGES pages
    head_sha = None if truncated else commits[0]["sha"] if commits else base
    return numbers, head_sha, truncated


def panel_release(gh, config):
    """What is merged to the default branch and not yet in production, when
    `release-workflow` names the workflow a human runs to deploy: its last
    successful run that deployed (`release-step`) is production. None when
    the key is unset."""
    workflow = (config.get("release-workflow") or "").strip()
    if not workflow:
        return None
    step = (config.get("release-step") or "").strip()
    branch = gh.default_branch()
    release = {"workflow": workflow, "branch": branch,
               "workflow_url": f"https://github.com/{gh.repo}/actions/workflows/{quote(workflow, safe='')}",
               "prod_sha": None, "prod_at": None, "prod_url": None, "pending": [], "more": 0}
    run = latest_run(gh, workflow, step)
    if run:
        release.update(prod_sha=run["head_sha"], prod_at=run.get("updated_at") or run.get("created_at"),
                       prod_url=run.get("html_url"))
        numbers, head, truncated = release_prs(gh, run["head_sha"], branch)
        for n in numbers[:PANEL_RELEASE_MAX]:
            try:
                pr = gh.get(gh.r(f"pulls/{n}"))
            except GitHubError:  # «(#N)» named an issue, not a PR
                continue
            if not pr.get("merged_at") or (pr.get("base") or {}).get("ref") != branch:
                continue
            release["pending"].append({"n": n, "title": pr["title"], "merged_at": pr["merged_at"],
                                       "issue": pr_issue(pr.get("body") or ""),
                                       "url": pr.get("html_url") or f"https://github.com/{gh.repo}/pull/{n}"})
        release["more"] = max(0, len(numbers) - PANEL_RELEASE_MAX)
        release["truncated"] = truncated
        release["pending"].sort(key=lambda p: p["merged_at"], reverse=True)
        release["head_sha"] = head
    stage_workflow = (config.get("stage-workflow") or "").strip()
    if stage_workflow:
        stage = latest_run(gh, stage_workflow, step)
        head = release.get("head_sha") or gh.get(gh.r(f"commits/{quote(branch, safe='')}"))["sha"]
        release["stage"] = {"sha": stage["head_sha"] if stage else None,
                            "at": (stage.get("updated_at") or stage.get("created_at")) if stage else None,
                            "current": bool(stage and stage["head_sha"] == head)}
    return release


def safe_release(gh, config):
    """`panel_release`, or None when GitHub can't answer: the release line is
    a convenience, and never costs the panel its snapshot."""
    try:
        return panel_release(gh, config)
    except (GitHubError, KeyError, TypeError, ValueError, AttributeError) as error:
        print(f"warning: release status left out: {error}", file=sys.stderr)
        return None


def cmd_panel_snapshot(gh, config, me, now, sessions=(), usage=None):
    """Everything the panel shows, in the order the factory takes it."""
    raws = gh.list(gh.r("issues?state=open"))
    open_numbers = {raw["number"] for raw in raws}
    priority = priorities(gh)
    live, stuck = {}, []
    title = session_title(gh.repo)
    # A run's lock says what runs, and the markers on the log issue say which
    # session the dispatcher started for it; a sessions list adds its summary.
    started = {int(m["for"]): {"id": m["id"], "updated": m["at"]}
               for m in cmd_sessions(gh, now) if m["for"].isdigit()}
    for session in sessions or ():
        if not factory_session(session, gh.repo):
            continue  # another repo's factory, or the dispatcher
        match = title.match(session.get("title") or "")
        bucket = session.get("status_bucket") or ""
        if match and "WORKING" in bucket:
            live[int(match.group(1))] = {"id": session.get("id"), "summary": session.get("task_summary"),
                                         "updated": session.get("updated_at")}
        elif stuck_session(session, gh.repo, open_numbers):
            # A session stuck on an issue or PR that has since closed waits on nothing.
            stuck.append({"id": session.get("id"), "title": session.get("title"),
                          "needs": (session.get("post_turn_summary") or {}).get("needs_action"),
                          "updated": session.get("updated_at")})
    pr_of = {}
    for raw in raws:
        if raw.get("pull_request") and PR_LABEL in {l["name"] for l in raw["labels"]}:
            pr = gh.item(raw["number"])
            if pr.get("issue") and not pr.get("fork"):
                pr_of[pr["issue"]] = pr
    items, backlog, proposals = [], [], []
    for raw in raws:
        if raw.get("pull_request"):
            continue
        n, names = raw["number"], {l["name"] for l in raw["labels"]}
        brief = {"n": n, "title": raw["title"], "updated": raw.get("updated_at")}
        if QUEUE in names:
            continue
        if LOG in names:
            continue
        if PROPOSAL in names:
            proposals.append(brief)
            continue
        pr = pr_of.get(n)
        both = names | (labels_of(pr) if pr else set())
        task = (trigger(pr) if pr else None) or trigger({"labels": names})
        if not (task or pr or both & {IN_PROGRESS, NEEDS_HUMAN, BLOCKED, PAUSED}):
            backlog.append(brief)
            continue
        issue = gh.item(n)
        status = panel_status(both, n in live)
        waiting = pr if pr and labels_of(pr) & {NEEDS_HUMAN, BLOCKED} else issue
        runs = markers(issue["comments"] + (pr["comments"] if pr else []), "run")
        if task is None and runs and runs[-1]["next"] in CHAIN:
            task = runs[-1]["next"]  # a run holds it: the task its last run handed on to
        stage = "implement" if task == "update-branch" else task
        if status in ("wait", "blocked") and answered(waiting, me):
            # Answered: it no longer waits on anyone; the next run takes it unless it is paused.
            status = "paused" if PAUSED in both else "queued"
        detail = wait_detail(gh, waiting, waiting["comments"]) if status in ("wait", "blocked") else None
        items.append({
            **brief, "labels": sorted(names), "task": task,
            "stage": PANEL_STAGES.index(stage) if stage in PANEL_STAGES else (5 if pr else -1),
            "status": status, "session": live.get(n) or (started.get(n) if status == "run" else None),
            "pr": {"n": pr["number"], "title": pr["title"], "labels": sorted(labels_of(pr)),
                   "url": f"https://github.com/{gh.repo}/pull/{pr['number']}"} if pr else None,
            "wait_on": waiting["number"],
            "wait": detail, "question": detail["question"] if detail else None,
            "runs": [{"task": r["task"], "outcome": r["outcome"], "next": r["next"],
                      "tokens": int(r["tokens"]), "at": r["at"]} for r in runs][-30:],
            "tokens": sum(int(r["tokens"]) for r in runs),
        })
    weight = {"run": 0, "wait": 1, "blocked": 1, "queued": 2, "idle": 3, "paused": 4}
    items.sort(key=lambda i: (priority.get(i["n"]) is None, priority.get(i["n"], 0), i["pr"] is None,
                              -i["stage"], weight[i["status"]], i["n"]))
    backlog.sort(key=lambda b: -b["n"])
    found = queue_issue(gh)
    queue = found["number"] if found else None
    snapshot = {"at": stamp(now), "repo": gh.repo, "queue": queue, "order": sorted(priority, key=priority.get),
                "done": panel_done(gh, now), "usage": usage,
                "budget": number_setting(config, "budget", DEFAULT_BUDGET), "items": items,
                "backlog": backlog, "proposals": proposals,
                "sessions": [{"n": i["n"], **i["session"]} for i in sorted(items, key=lambda i: i["n"])
                             if i["session"] and i["status"] == "run"], "stuck": stuck}
    release = safe_release(gh, config)
    if release is not None:
        snapshot["release"] = release
    return snapshot


def queue_issue(gh):
    found = [i for i in gh.list(gh.r(f"issues?state=open&labels={quote(QUEUE)}"))
             if not i.get("pull_request") and i.get("author_association") in WRITE_ACCESS]
    return min(found, key=lambda i: i["number"]) if found else None


def write_order(gh, order, who=""):
    numbers = [int(n) for n in order]
    who = signature(who)
    body = ("The order the factory takes its work in. Fabrikkpanelet keeps this issue: "
            "change the order there." + (f" Last set by {who}." if who else "") +
            "\n\n<!-- agent:order " + " ".join(map(str, numbers)) + " -->\n")
    found = queue_issue(gh)
    if found:
        gh.set_body(found["number"], body)
        return found["number"]
    return gh.call("POST", gh.r("issues"), {"title": "Factory queue", "body": body,
                                             "labels": [QUEUE]})["number"]


def open_pr(gh, n):
    pr_n = gh.pr_for(n)
    pr = gh.item(pr_n) if pr_n else None
    return pr if pr and pr["state"] == "open" else None


def panel_command(gh, config, me, command, now, sessions=()):
    kind, n = command.get("kind"), command.get("n")
    text = neutral(str(command.get("text") or "")).strip()
    who = signature(command.get("by_name"))
    by = f" by {who}" if who else ""
    if kind not in PANEL_KINDS:
        raise ValueError(f"unknown command {kind!r}")
    if kind == "archive":
        session = next((s for s in sessions or () if s.get("id") == command.get("session")), None)
        open_numbers = {raw["number"] for raw in gh.list(gh.r("issues?state=open"))}
        if not session or not stuck_session(session, gh.repo, open_numbers):
            raise ValueError("only a stuck factory session of this repo can be archived from the panel")
        # Only the locks this session took: one taken after its last activity is a newer run's.
        last = parse_time(session["updated_at"]) if session.get("updated_at") else None
        release = []
        for number in (int(x) for x in re.findall(r"#(\d+)", session.get("title") or "")):
            item = gh.item(number, with_comments=False)
            pr_n = gh.pr_for(number) if item["kind"] == "issue" else None
            for holder in [number] + ([pr_n] if pr_n else []):
                if IN_PROGRESS not in labels_of(gh.item(holder, with_comments=False)):
                    continue
                taken = lock_at(gh, holder)
                if taken and (last is None or taken <= last):
                    release.append({"n": holder, "lock_at": stamp(taken)})
        # Nothing is released here: the session is archived first, then each
        # lock goes with `conductor.py release`, so no two runs hold one item.
        return {"archive": session["id"], "release": release,
                "message": "archive the session, then release " + (str(release) if release else "nothing")}
    if kind == "order":
        return {"queue": write_order(gh, command["order"], who), "message": "order saved"}
    if kind == "create":
        task = command.get("task", "spec")
        if task not in ("spec", "explore") or not isinstance(command.get("title"), str) \
                or not command["title"].strip() or not isinstance(command.get("text") or "", str):
            raise ValueError("create needs a title and the task spec or explore")
        body = "## Request\n\n" + "\n".join("> " + l for l in (text or command["title"]).splitlines()) + \
            f"\n\nSent from Fabrikkpanelet{by}.\n\n{request_marker('panel')}\n"
        number = gh.create(neutral(command["title"]).strip(), body, [PREFIX + task])
        if command.get("top"):
            current = sorted(priorities(gh).items(), key=lambda kv: kv[1])
            write_order(gh, [number] + [k for k, _ in current if k != number], who)
        return {"number": number, "message": f"#{number} filed"}
    n = int(n)
    issue = gh.item(n, with_comments=False)
    if issue["kind"] != "issue":
        raise ValueError(f"#{n} is a PR; the panel works on issues")
    if kind == "pause":
        gh.add_labels(n, [PAUSED])
        return {"message": f"#{n} paused"}
    if kind == "resume":
        gh.remove_label(n, PAUSED)
        return {"message": f"#{n} resumed"}
    if kind == "start":
        task = command.get("task", "spec")
        if task not in ("spec", "explore"):
            raise ValueError("start takes spec or explore")
        for name in labels_of(issue) & {PROPOSAL, PAUSED}:
            gh.remove_label(n, name)
        gh.add_labels(n, [PREFIX + task])
        return {"message": f"#{n} queued for {task}"}
    if not text:
        raise ValueError(f"{kind} needs text")
    pr = open_pr(gh, n)
    if kind == "answer":
        holders = [i for i in ([pr] if pr else []) + [issue] if labels_of(i) & {NEEDS_HUMAN, BLOCKED}]
        if not holders:
            raise ValueError(f"nothing on #{n} waits for an answer")
        url = gh.comment(holders[0]["number"], text + f"\n\n---\n_Answered in Fabrikkpanelet{by}._")
        return {"message": f"answered on #{holders[0]['number']}", "url": url}
    target = pr or issue
    quoted = "\n".join("> " + line for line in text.splitlines())
    url = gh.comment(target["number"], f"Change requested in Fabrikkpanelet{by}:\n\n{quoted}\n")
    if IN_PROGRESS in labels_of(target):
        return {"message": f"noted on #{target['number']} for its next run", "url": url}
    waits = labels_of(target) & {NEEDS_HUMAN, BLOCKED}
    if waits:
        # A change is not an approval: a gate it lands on waits for a new answer.
        gh.comment(target["number"], "The owner asked for the change above instead of answering "
                   "the wait, so it approves nothing.\n\n"
                   f"<!-- agent:revoke at={stamp(now)} -->")
        for name in waits:
            gh.remove_label(target["number"], name)
    for name in labels_of(target):
        if name.startswith(PREFIX) and name[len(PREFIX):] in TASKS:
            gh.remove_label(target["number"], name)
    gh.add_labels(target["number"], [PREFIX + ("implement" if pr else "spec")])
    return {"message": f"#{target['number']} goes to {'implement' if pr else 'spec'}", "url": url}


def cmd_panel_apply(gh, config, me, commands, now, sessions=()):
    """Apply the owner's queued commands, each on its own: one that fails
    says why and leaves the rest to run. Any error fails only its command,
    so a malformed document is marked failed instead of retried forever."""
    results = []
    for command in commands:
        try:
            results.append({"id": command.get("id"), "ok": True,
                            **panel_command(gh, config, me, command, now, sessions)})
        except Exception as error:  # noqa: BLE001 - a result per command, whatever went wrong
            results.append({"id": command.get("id"), "ok": False, "message": str(error) or type(error).__name__})
    return {"results": results}


PANEL_SYNC_MAX = 40  # commands per sync: their writes and the state's fit one batch


def seen_sessions(path, repo, now):
    """The sessions the last dispatch run saw stopped for input, as
    `list_sessions` rows, from the file `dispatch --seen` wrote. Each row's
    `updated_at` is when dispatch saw it: dispatch starts nothing on an item
    a blocked session holds, so a lock taken before then is that session's.
    Older than LOCK_LIFETIME (a three-hour schedule's last run stays in), or
    missing, it says nothing."""
    try:
        with open(path) as fh:
            seen = json.load(fh)
        if now - parse_time(seen["at"]) > LOCK_LIFETIME:
            return []
        name = repo.split("/")[-1]
        return [{"id": b["id"], "title": f"Factory {name} #{b['for']}", "tags": [f"factory:{name}"],
                 "status_bucket": "SESSION_STATUS_BUCKET_BLOCKED", "updated_at": seen["at"]}
                for b in seen.get("blocked", []) if str(b.get("for", "")).isdigit() and b.get("id")]
    except (OSError, ValueError, TypeError, KeyError):
        return []


def cmd_panel_sync(gh, config, me, now, inbox, outbox, versions, usage=None, seen=(), names=None):
    """One pass of the panel. Applies up to PANEL_SYNC_MAX pending commands
    that ArtifactData saved under `inbox`/commands (the rest wait for the next
    pass), writes each result and the snapshot under `outbox`, and returns
    the `commands` writes (one batch, each pinned to the version the read
    showed) and the `state` write (pinned the same way). An `archive`
    command's result waits for the session's archive, under `archive`."""
    commands = []
    folder = os.path.join(inbox, "commands")
    for name in sorted(os.listdir(folder)) if os.path.isdir(folder) else ():
        if name.endswith(".json"):
            with open(os.path.join(folder, name)) as fh:
                doc = json.load(fh)
            if isinstance(doc, dict) and doc.get("status") == "pending":
                commands.append({**doc, "id": name[:-len(".json")]})
    commands.sort(key=lambda c: str(c.get("createdAt") or ""))
    left = max(0, len(commands) - PANEL_SYNC_MAX)
    commands = commands[:PANEL_SYNC_MAX]
    missing = [c["id"] for c in commands if c["id"] not in versions]
    if os.path.exists(os.path.join(inbox, "board", "state.json")) and "state" not in versions:
        missing.append("state")
    if missing:
        raise ValueError(f"--versions needs the version each read showed, for: {', '.join(missing)}")
    for command in commands:
        # Only a name ArtifactData `profiles` gave signs a comment, never one stored in the doc.
        command.pop("by_name", None)
        if names and names.get(command.get("by")):
            command["by_name"] = names[command["by"]]
    apply = [c for c in commands if c.get("kind") != "refresh"]
    results = {r["id"]: r for r in cmd_panel_apply(gh, config, me, apply, now, seen)["results"]}
    os.makedirs(os.path.join(outbox, "commands"), exist_ok=True)
    writes, archive = [], []

    def result_file(command_id, ok, message):
        path = os.path.join(outbox, "commands", command_id + ".json")
        with open(path, "w") as fh:
            json.dump({"status": "done" if ok else "failed", "message": message, "doneAt": stamp(now)}, fh)
        return os.path.abspath(path)

    for command in commands:
        result = results.get(command["id"], {"ok": True, "message": "refreshed"})
        write = {"op": "update", "collection": "commands", "doc_id": command["id"],
                 "if_version": versions[command["id"]]}
        if result.get("archive"):
            archive.append({**write, "session": result["archive"], "release": result.get("release", []),
                            "file_path": result_file(command["id"], True, "archived the session"),
                            "failed_file_path": result_file(command["id"] + ".failed", False,
                                                            "the session could not be archived")})
            continue
        writes.append({**write, "file_path": result_file(command["id"], result["ok"], result.get("message", ""))})
    # The commands are applied now: a failed snapshot must not hide their
    # results, or the next sync would apply them again.
    path = os.path.join(outbox, "state.json")
    try:
        snapshot = cmd_panel_snapshot(gh, config, me, now, seen, usage)
    except Exception as error:  # noqa: BLE001
        return {"at": None, "results": list(results.values()), "commands": writes, "state": None,
                "error": f"snapshot failed: {error}", "archive": archive, "left": left}
    with open(path, "w") as fh:
        json.dump(snapshot, fh)
    state = {"collection": "board", "doc_id": "state", "file_path": os.path.abspath(path)}
    if "state" in versions:
        state["if_version"] = versions["state"]
    return {"at": snapshot["at"], "results": list(results.values()), "commands": writes,
            "state": state, "archive": archive, "left": left}


def cmd_note(gh, path, sessions=(), now=None):
    with open(path) as f:
        # The report quotes issue titles and comments; a marker copied from
        # them would become state once posted as `me`. Only the markers below
        # are the conductor's.
        text = f.read().replace("<!--", "&lt;!--").rstrip() + "\n"
    lines = session_markers(sessions, now or datetime.now(timezone.utc))
    if lines:
        text += "\n" + "\n".join(lines) + "\n"
    return gh.comment(gh.log_issue(), text)



USAGE_STEP = 0.05  # a change this large in either window is news
USAGE_STALE = timedelta(hours=1)  # past this, a reader treats the last reading as unknown


def cmd_usage_log(gh, gate, now):
    """Leave the account's usage on the log issue as an `agent:usage` marker,
    so a reader outside this session (a control panel over several repos and
    accounts) can show it: Pro and Max have no API for it. It writes only when
    the reading is news: no marker yet, either window moved `USAGE_STEP`, or
    the last one is `USAGE_STALE` old. An unknown reading writes nothing, so
    the reader's last marker ages into unknown on its own."""
    if not gate or not gate.get("known") or "five_hour" not in gate or "seven_day" not in gate:
        return {"written": False, "why": "usage unknown"}
    log = gh.log_issue()
    last = (markers(gh.comments(log), "usage") or [None])[-1]
    if last is not None:
        try:
            moved = max(abs(float(last["five-hour"]) - gate["five_hour"]),
                        abs(float(last["seven-day"]) - gate["seven_day"]))
        except ValueError:
            moved = 1.0
        if moved < USAGE_STEP and now - parse_time(last["at"]) < USAGE_STALE:
            return {"written": False, "why": "no news since " + last["at"]}
    fields = [f"five-hour={gate['five_hour']:.2f}", f"seven-day={gate['seven_day']:.2f}"]
    fields += [f"{k.replace('_', '-')}={gate[k]}" for k in ("five_hour_resets", "seven_day_resets")
               if gate.get(k)]
    fields += [f"overage={gate.get('overage', 'unknown')}", f"at={stamp(now)}"]
    text = (f"Usage: five hours {gate['five_hour']:.0%}, week {gate['seven_day']:.0%}.\n\n"
            f"<!-- agent:usage {' '.join(fields)} -->\n")
    gh.comment(log, text)
    return {"written": True, "issue": log}


def cmd_stats(gh, me, since, now):
    """What the factory cost and redid since `since`, from the `agent:run`
    markers its own comments carry and the PRs merged in that time: the
    numbers a retro, a human or the panel needs to tell whether a change to
    the factory helped (cost and rework per merged PR)."""
    tasks, items, tokens, review = {}, {}, 0, {"found": 0, "fixed": 0, "runs": 0}
    since_at = stamp(since)
    for raw in gh.list(gh.r(f"issues/comments?since={quote(since_at)}")):
        if (raw.get("user") or {}).get("login") != me:
            continue
        number = int(raw.get("issue_url", "").rstrip("/").rsplit("/", 1)[-1] or 0)
        comment = {"body": raw.get("body") or "", "createdAt": raw.get("created_at") or since_at}
        for run in markers_in(comment, "run"):
            if parse_time(run["at"]) < since:
                continue
            t = tasks.setdefault(run["task"], {"runs": 0, "tokens": 0, "back": 0, "blocked": 0,
                                               "waits": 0})
            spent = int(run["tokens"])
            t["runs"] += 1
            t["tokens"] += spent
            t["back"] += run["outcome"] == "back"
            t["blocked"] += run["outcome"] == "blocked"
            t["waits"] += run["next"] == "human"
            tokens += spent
            items[number] = items.get(number, 0) + spent
            if run["task"] == "review" and "found" in run:
                review["runs"] += 1
                review["found"] += int(run["found"])
                review["fixed"] += int(run.get("fixed", 0))
    merged = [p for p in gh.list(gh.r("pulls?state=closed&sort=updated&direction=desc"))
              if p.get("merged_at") and parse_time(p["merged_at"]) >= since]
    found = [i for i in gh.list(gh.r("issues?state=all&labels=needs-triage"))
             if FOUND_ON_MAIN.search(i.get("body") or "")
             and parse_time(i.get("created_at") or since_at) >= since]
    for t in tasks.values():
        t["share"] = round(t["tokens"] / tokens, 3) if tokens else 0
    return {
        "since": since_at, "until": stamp(now), "runs": sum(t["runs"] for t in tasks.values()),
        "tokens": tokens, "merged_prs": len(merged),
        "tokens_per_merged_pr": round(tokens / len(merged)) if merged else None,
        "tasks": dict(sorted(tasks.items(), key=lambda kv: -kv[1]["tokens"])),
        "review": review,
        "found_on_main": len(found),
        "costliest": [{"number": n, "tokens": t}
                      for n, t in sorted(items.items(), key=lambda kv: -kv[1])[:3]],
    }


def cmd_migrate(gh, dry_run=False):
    made = [] if dry_run else gh.ensure_labels()
    moved = []
    names = ["factory:" + s for s in list(OLD_STAGE) + ["waiting-human"]] + ["factory"]
    seen = {}
    for name in names:
        for raw in gh.list(gh.r(f"issues?state=open&labels={quote(name)}")):
            seen[raw["number"]] = raw
    for n in sorted(seen):
        item = gh.item(n, with_comments=False)
        pr_number = gh.pr_for(n, (PR_LABEL, "factory")) if item["kind"] == "issue" else None
        change = migration(item, pr_number is not None)
        if dry_run:
            moved.append({"number": n, **change, "pr": pr_number})
            continue
        for name in change["remove"]:
            gh.remove_label(n, name)
        gh.add_labels(n, change["add"])
        if pr_number:
            gh.add_labels(pr_number, change["add_pr"])
        moved.append({"number": n, **change, "pr": pr_number})
    return {"labels_created": made, "moved": moved}


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--config", default="docs/agents/factory.md")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("labels").add_argument("repo")
    q = sub.add_parser("queue")
    q.add_argument("repo")
    q.add_argument("--me", required=True)
    q.add_argument("--max", type=int, default=0)
    q.add_argument("--skip", default="")
    q.add_argument("--only", type=item_id)
    q.add_argument("--scan")
    q.add_argument("--usage")
    d = sub.add_parser("dispatch")
    d.add_argument("repo")
    d.add_argument("--me", required=True)
    d.add_argument("--live", default="")
    d.add_argument("--blocked", default="")
    d.add_argument("--seen")
    d.add_argument("--usage")
    us = sub.add_parser("usage")
    us.add_argument("file")
    ul = sub.add_parser("usage-log")
    ul.add_argument("repo")
    ul.add_argument("--usage", required=True)
    sub.add_parser("sessions").add_argument("repo")
    st = sub.add_parser("stats")
    st.add_argument("repo")
    st.add_argument("--me", required=True)
    st.add_argument("--since", help="an ISO date or time; default seven days ago")
    c = sub.add_parser("claim")
    c.add_argument("repo")
    c.add_argument("number", type=item_id)
    c.add_argument("--label", required=True)
    c.add_argument("--me", required=True)
    f = sub.add_parser("fetch")
    f.add_argument("repo")
    f.add_argument("number", type=item_id)
    f.add_argument("--me", required=True)
    f.add_argument("--for", dest="task")
    a = sub.add_parser("apply")
    a.add_argument("repo")
    a.add_argument("result")
    a.add_argument("--me", required=True)
    a.add_argument("--from", dest="label")
    a.add_argument("--repo-dir", default=".")
    m = sub.add_parser("merge")
    m.add_argument("repo")
    m.add_argument("number", type=item_id)
    m.add_argument("--me", required=True)
    m.add_argument("--label", default=PREFIX + "merge")
    u = sub.add_parser("update")
    u.add_argument("repo")
    u.add_argument("number", type=item_id)
    u.add_argument("--me", required=True)
    u.add_argument("--label", required=True)
    u.add_argument("--resume", required=True, choices=["qa", "merge"])
    r = sub.add_parser("release")
    r.add_argument("repo")
    r.add_argument("number", type=item_id)
    r.add_argument("--me", required=True)
    r.add_argument("--lock-at")
    lg = sub.add_parser("log")
    lg.add_argument("repo")
    lg.add_argument("number", type=item_id)
    lg.add_argument("--me", required=True)
    mg = sub.add_parser("migrate")
    mg.add_argument("repo")
    mg.add_argument("--dry-run", action="store_true")
    nt = sub.add_parser("note")
    nt.add_argument("repo")
    nt.add_argument("file")
    nt.add_argument("--session", action="append", default=[])
    nw = sub.add_parser("new")
    nw.add_argument("repo")
    nw.add_argument("key", type=item_id, nargs="?")
    nw.add_argument("--title", required=True)
    nw.add_argument("--body-file", required=True)
    nw.add_argument("--me", required=True)
    nw.add_argument("--label", action="append", default=[])
    nw.add_argument("--evidence")
    nw.add_argument("--repo-dir", default=".")
    nw.add_argument("--request-from", choices=REQUEST_SOURCES)
    rl = sub.add_parser("relay")
    rl.add_argument("repo")
    rl.add_argument("number", type=item_id)
    rl.add_argument("--file", required=True)
    rl.add_argument("--name", required=True)
    rl.add_argument("--me", required=True)
    pn = sub.add_parser("panel")
    pn.add_argument("action", choices=["snapshot", "apply", "sync"])
    pn.add_argument("repo")
    pn.add_argument("--me", required=True)
    pn.add_argument("--sessions")
    pn.add_argument("--commands")
    pn.add_argument("--usage")
    pn.add_argument("--in", dest="inbox")
    pn.add_argument("--out", dest="outbox")
    pn.add_argument("--versions", default="")
    pn.add_argument("--seen")
    pn.add_argument("--names")
    pn.add_argument("--keep")
    sub.add_parser("list").add_argument("path")
    sub.add_parser("config").add_argument("--for", dest="task")

    args = parser.parse_args()
    config = config_at(args.config)
    global ENTRY
    ENTRY = triage_entry(os.path.join(os.path.dirname(args.config), "triage-labels.md"))
    TRUSTED_BOTS.update(x.strip() for x in str(config.get("trusted-bots", "")).split(",") if x.strip())
    now = datetime.now(timezone.utc)

    def out(value):
        print(json.dumps(value, ensure_ascii=False, indent=2))

    try:
        if args.command == "config" and args.task:
            out(task_settings(config, args.task))
            return
        if args.command == "config":
            task_list(config, "serial")
            per_task(config, "models", MODELS)
            per_task(config, "effort", EFFORTS)
            out({**config, "tracker": tracker(config), "entry": ENTRY,
                 "autonomy": autonomy(config), "phase": phase(config),
                 "merge": merge_policy(config),
                 "human-paths": human_paths(config),
                 "merge-method": merge_method(config),
                 "budget": number_setting(config, "budget", DEFAULT_BUDGET),
                 "usage-reserve": fraction_setting(config, "usage-reserve",
                                                   DEFAULT_USAGE_RESERVE),
                 "usage-pace": usage_pace(config),
                 "scans": scans_enabled(config), "schedule": schedule(config),
                 "web-guidance": web_guidance(config)})
            return
        if args.command == "usage":
            out(read_usage(args.file, config, now))
            return
        if args.command == "list":
            match = re.fullmatch(r"repos/([\w.-]+/[\w.-]+)/\S+", args.path)
            if not match:
                sys.exit("error: expected a REST path under repos/<owner>/<repo>/")
            out(GitHub(match.group(1)).list(args.path))
            return
        gh = tracker_for(args.repo, config, getattr(args, "me", None))
        if args.command in ("dispatch", "sessions") and tracker(config) == "local":
            raise ValueError("tracker: local keeps issues in the clone's tracker directory, which a "
                             "cloud session never sees; run /factory in the clone instead")
        if args.command == "labels":
            out({"created": gh.ensure_labels()})
        elif args.command == "queue":
            skip = {item_id(x) for x in args.skip.split(",") if x}
            if args.only is not None and args.scan:
                raise ValueError("--only and --scan exclude each other")
            out(cmd_queue(gh, config, args.me, args.max, skip, now, args.only, args.scan,
                          read_usage(args.usage, config, now)))
        elif args.command == "dispatch":
            live = {x for x in args.live.split(",") if x}
            # `<for>=<id>`: the item and the session seen blocked on it.
            pairs = [x.partition("=")[::2] for x in args.blocked.split(",") if x]
            blocked = {k for k, _ in pairs if k}
            plan = cmd_dispatch(gh, config, args.me, live, now, read_usage(args.usage, config, now), blocked)
            if args.seen:
                # What the panel's sync shows under the sessions that stopped:
                # the blocked ones that still hold their item, by the id
                # dispatch saw, never another session's marker for the item.
                ended = set(plan["ended"])
                stopped = [{"for": k, "id": v} for k, v in sorted(pairs, key=lambda p: key_order(p[0]))
                           if k and v and k not in ended]
                try:
                    os.makedirs(os.path.dirname(os.path.abspath(args.seen)), exist_ok=True)
                    with open(args.seen, "w") as fh:
                        json.dump({"at": stamp(now), "blocked": stopped}, fh)
                except OSError as error:  # the plan matters more than the panel's view
                    print(f"warning: could not write {args.seen}: {error}", file=sys.stderr)
            out(plan)
        elif args.command == "sessions":
            out(cmd_sessions(gh, now))
        elif args.command == "claim":
            label = None if args.label in ("", "none") else args.label
            out(cmd_claim(gh, args.number, label))
        elif args.command == "fetch":
            item = gh.item(args.number)
            item["trusted"] = item.get("association") in WRITE_ACCESS
            for comment in item["comments"]:
                comment["trusted"] = comment["author"] == args.me or \
                    comment.get("association") in WRITE_ACCESS
            out(view(item, args.task, args.me) if args.task else item)
        elif args.command == "apply":
            with open(args.result) as fh:
                result = json.load(fh)
            out(cmd_apply(gh, config, args.me, result, args.label, args.repo_dir, now))
        elif args.command == "merge":
            out(cmd_merge(gh, config, args.me, args.number, now, args.label))
        elif args.command == "update":
            out(cmd_update(gh, config, args.me, args.number, now, args.label, args.resume))
        elif args.command == "release":
            out(cmd_release(gh, args.number, args.me, args.lock_at))
        elif args.command == "log":
            out({"comment": write_log(gh, args.number, now, args.me)})
        elif args.command == "migrate":
            out(cmd_migrate(gh, args.dry_run))
        elif args.command == "new":
            with open(args.body_file) as fh:
                body = neutral(fh.read())
            out(cmd_new(gh, config, args.repo, args.title, body, args.label, args.me, args.key,
                        args.evidence, args.repo_dir, now, args.request_from))
        elif args.command == "relay":
            with open(args.file) as fh:
                out(cmd_relay(gh, args.number, fh.read(), args.name))
        elif args.command == "panel":
            sessions = []
            if args.sessions:
                with open(args.sessions) as fh:
                    raw = json.load(fh)
                raw = raw.get("ccr", raw) if isinstance(raw, dict) else raw
                sessions = (raw.get("data", [raw] if raw.get("id") else []) if isinstance(raw, dict) else raw)
            if args.action == "sync":
                if not (args.inbox and args.outbox):
                    raise ValueError("panel sync needs --in <dir> and --out <dir>")
                versions = {}
                for pair in (x for x in args.versions.split(",") if x.strip()):
                    key, sep, value = pair.strip().partition("=")
                    if not sep or not value.isdigit():
                        raise ValueError(f"expected --versions <doc id>=<version>, got {pair!r}")
                    versions[key] = int(value)
                fresh = args.usage and os.path.exists(args.usage) and (
                    now.timestamp() - os.path.getmtime(args.usage) < LOCK_LIFETIME.total_seconds())
                usage = read_usage(args.usage, config, now) if fresh else None
                names = {}
                if args.names and os.path.exists(args.names):
                    with open(args.names) as fh:
                        names = {str(k): str(v) for k, v in json.load(fh).items()}
                seen = seen_sessions(args.seen, args.repo, now) if args.seen else []
                out(cmd_panel_sync(gh, config, args.me, now, args.inbox, args.outbox, versions, usage,
                                   seen, names))
            elif args.action == "snapshot":
                usage = read_usage(args.usage, config, now) if args.usage else None
                snapshot = cmd_panel_snapshot(gh, config, args.me, now, sessions, usage)
                if args.keep and os.path.exists(args.keep):
                    # A mid-run refresh knows no stopped sessions and maybe no
                    # usage: keep what the dispatcher's last sync wrote.
                    with open(args.keep) as fh:
                        kept = json.load(fh)
                    if not sessions:
                        snapshot["stuck"] = kept.get("stuck") or []
                    if not (snapshot.get("usage") or {}).get("known"):
                        snapshot["usage"] = kept.get("usage")
                out(snapshot)
            else:
                if not args.commands:
                    raise ValueError("panel apply needs --commands <file>")
                with open(args.commands) as fh:
                    out(cmd_panel_apply(gh, config, args.me, json.load(fh), now, sessions))
        elif args.command == "stats":
            if tracker(config) == "local":
                raise ValueError("stats reads the run markers on GitHub; a local tracker keeps them "
                                 "in its folders")
            since = parse_time(args.since if "T" in (args.since or "T")
                               else args.since + "T00:00:00Z") if args.since \
                else now - timedelta(days=7)
            if since.tzinfo is None:
                since = since.replace(tzinfo=timezone.utc)
            out(cmd_stats(gh, args.me, since, now))
        elif args.command == "usage-log":
            out(cmd_usage_log(gh, read_usage(args.usage, config, now), now))
        elif args.command == "note":
            out({"comment": cmd_note(gh, args.file, args.session, now)})
    except (ValueError, KeyError, TypeError, GitHubError) as error:
        sys.exit(f"error: {error.__class__.__name__}: {error}")


if __name__ == "__main__":
    main()
