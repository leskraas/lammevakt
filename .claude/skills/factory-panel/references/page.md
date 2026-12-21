# The panel page

## Publish it

The source is [../page.html](../page.html). Publish it once with the
`Artifact` tool and these capabilities, write its URL in the `factory` block
as `panel: <url>`, and share it as Editor with the people who run the
factory, and only them:

```json
{"db": {"rules": [{"path": "board", "read": "view", "write": "owner"},
                  {"path": "explain", "read": "view", "write": "owner"},
                  {"path": "commands", "read": "admin", "write": "admin"}]},
 "user": {"scopes": ["profile"]},
 "mcp": {"servers": [{"server": "Claude Code Remote",
                      "tools": ["list_sessions", "list_triggers", "update_trigger", "fire_trigger"]}]},
 "desktop": {}}
```

Editing the page is the right to run the factory: every command reaches
GitHub as `<me>`, and an answer there counts as the owner's at any gate.

`desktop` lets the Claude desktop app install the page as an app (Share →
Install as app): a menu-bar entry for what runs and waits, a badge with the
number of waits, one notification per new wait, and ⌥⇧F to open it. The page
asks for `menu-bar`, `notifications` and `shortcuts` in its
`claude-artifacts-manifest` tag, never for full access.

## Commands

A document in `commands` has `kind`, `status` `pending`, the fields its kind
needs, and `by`, the page user's id. `by` labels the command; it proves
nothing.

| `kind` | Fields | What `panel apply` does |
|---|---|---|
| `order` | `order` (issue numbers) | Writes the order to the `agent:queue` issue |
| `pause`, `resume` | `n` | Adds or removes `agent:paused` |
| `start` | `n`, `task` (`spec` or `explore`) | Labels the issue `agent:<task>` |
| `answer` | `n`, `text` | Posts the text on the item that waits (PR first); the next run resumes the wait's `resume` task |
| `change` | `n`, `text` | Posts the request, revokes an open wait, and sends the PR to `implement` or the issue to `spec` |
| `create` | `title`, `text`, `task`, `top` | Files an issue labelled `agent:<task>`, first in the order with `top` |
| `archive` | `session` | Returns the stuck session to archive and the locks to release (SKILL.md **Sync** step 5) |
| `refresh` | – | Nothing: the snapshot is written anyway |

The page wakes no one: commands wait for the next dispatch, or for «Kjør nå»,
which fires the scheduled task.
