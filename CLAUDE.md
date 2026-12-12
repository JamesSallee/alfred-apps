# CLAUDE.md: building Alfred's Study

This repo is **Alfred's Study**: James's personal rooms (Ledger, Focus, Shutdown, Larder, Desk, Training, Errand Book,
Booth, Reading Room, Clubhouse, Wardrobe and the Study itself), served from GitHub Pages with data in Supabase.

Building is done from the **Alfred** project (since 12 Dec 2026): James asks Alfred for a feature or fix, Alfred
builds it here and brings back a PR for James to merge. Alfred also plans, coaches, and reads and fills the rooms'
data. Whoever builds (Alfred, or Claude Code on the Mac for a big job), the repo files are what keep Alfred's
everyday self accurate: [DATA.md](DATA.md) and [CHANGES.md](CHANGES.md). [BACKLOG.md](BACKLOG.md) is a parking spot
for someday ideas. Other projects (such as WUFR) stay separate; the Study only knows they exist and takes cues from
the data they write, as DATA.md describes.

## The contract with Alfred (non-negotiable)

1. **Any PR that adds, renames, removes or changes the meaning of an app, key or field updates [DATA.md](DATA.md)**
   in the same PR: shape, why it exists, who writes it, and what Alfred may do with it.
2. **The same PR adds a "For Alfred" line to [CHANGES.md](CHANGES.md)** saying what changed for him in plain words
   (what to read, what he may now write, what to stop doing). A PR with no data or behaviour change for Alfred
   needs no line.
3. **No DATA.md update, no merge.** `node --test` checks that every app in `DATA_APPS` has a section in DATA.md.
4. **Work comes from James.** Build what he asks for. If it matches a brief in [BACKLOG.md](BACKLOG.md), move that
   brief to "Done" with its PR number in the build PR (open the PR, then add the number); never a separate PR
   afterwards. A new idea that isn't for now can be parked in BACKLOG.md as an idea.
5. **Shared data needs care.** `larder` and `clubhouse` are shared with another person: never migrate, bulk-edit or
   delete their rows without James saying so.

## Never

- **Nothing personal in the repo. It is public.** No names of friends or family beyond what's already in the UI, no
  emails, account ids, tokens, addresses, gift recipients, health figures or seed data copied from the database.
  Test data must be made up. Secrets live in Supabase secrets or the vault.
- **Nothing about James's job.** No employer, colleagues, clients, projects, meeting titles or metrics, in code,
  tests, commits or PRs. Work appears only as times and opaque topic letters (`shutdown` / `plans/*`).
- No new rooms, apps or Supabase tables without James's approval.
- Don't merge, deploy an edge function, write live data or run SQL against the live project without James's OK in
  the session.

## How the code is put together

No build step: each page is plain HTML with its own `<style>` and `<script type="module">`.

- `css/base.css`: palette (light and dark), type and shared rules. Every page links it before its own `<style>`.
- `js/registry.js`: the one list of rooms (`ROOMS`), the console order and `DATA_APPS`. Adding a room: see README "Adding a room".
- `js/sync.js`: local copy, offline queue and Supabase sync for each app (`openStore`). `SHARED_APPS` lists the shared ones.
  The local copy lives in localStorage (about 5 MB for the whole Study); large rows go in IndexedDB instead (`BIG`).
  A row kept up to date on every redraw must compare with `sameData` (`js/ui.js`), never `JSON.stringify`: jsonb re-sorts keys.
- `js/rooms.js`: the joins between rooms (Training → Ledger, Focus → Desk, Booth ↔ Desk).
- `js/ui.js`, `js/dates.js`: small helpers. Dates are `YYYY-MM-DD`, New York time.
- `supabase/functions/*`: edge functions (each starts with a comment saying what it reads and writes). `supabase/*.sql`: schema, policies, cron.
- **Whimsy:** read [WHIMSY.md](WHIMSY.md) and check every flourish against its ten rules. Switches and sound in
  `js/whimsy.js`, words in `js/whimsy-data.js`, drawings in `js/fx-*.js`.

## Before every PR

- `node --test` passes (Node 22, nothing to install).
- **Bump `CACHE` in `sw.js`** when any cached file changes (any `.html`, `.webmanifest`, `js/`, `css/`, `icon.svg`).
  CI runs `scripts/check-cache-bump.js` and fails otherwise. New pages go in `SHELL`.
- DATA.md and CHANGES.md updated if data or Alfred's behaviour changed (see the contract above).
- README updated if a room's purpose or setup changed.
- Check phone (390 px), tablet console (1280×800 landscape) and dark mode for anything visual.

## Style

- British spelling. Alfred's voice in the UI: short, dry, warm, never guilt, never a score (`class="voice"`).
- Misses are neutral. Nothing wilts, empties or turns red.
- Prefer improving an existing room over adding a new one.
