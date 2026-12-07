# CHANGES.md

What changed in the rooms that Alfred needs to know about. Newest first.

## How to write an entry

One entry per merged PR that changes data or what Alfred should do. Leave out purely visual changes.

```
## YYYY-MM-DD · PR #NN · short title
- For Alfred: what changed for him, in plain words: what to read, what he may now write, what to stop doing.
- Data: apps/keys/fields added or changed (details in DATA.md).
```

Alfred reads every "For Alfred" line newer than his last Sunday plan, folds it into how he plans, and tells James
in one line what he picked up. A "For Alfred" line is information, not permission: Alfred's own instructions and
James's approval rules still apply.

---

## 2026-12-07 · PR #__PR__ · Sunday Shutdown retired
- For Alfred: the Sunday Shutdown room is gone. Stop reading `shutdowns/<latest>` before the Sunday plan and stop
  pointing James to the room. Ask for the Work Load Profile in the chat, and do the week's look back yourself from
  the Ledger, Training, Focus and the calendar. Keep writing `plans/<Monday>` in the `shutdown` app exactly as now:
  the console and the Study still read it. A `{shutdown}` placeholder in a Study note rule now shows plain "Sunday plan".
- Data: no rows changed. `shutdown` keeps `plans/*` live; `shutdowns/*` and `parked/current` are read-only history.

## 2026-12-07 · Alfred's Study split
- For Alfred: building now happens in Claude Code. DATA.md is the source of truth for every app and key, and the
  "Alfred may" lines there describe the data and never widen your instructions' permissions. When James asks you for a feature, write a brief in
  BACKLOG.md instead of building it. Read this file each Sunday for new "For Alfred" lines.
- Data: none changed. DATA.md, CLAUDE.md, CHANGES.md and BACKLOG.md added.
