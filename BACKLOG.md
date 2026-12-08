# BACKLOG.md

Feature briefs for Claude Code. Alfred writes them here when James asks for something to be built; Claude Code
picks them up. Nothing here is approved to build until its **Status** says so: ideas are ideas.

## How to write a brief

```
### Short title
- Status: idea | approved (date, by James) | building (PR #NN) | parked
- Why: what James wants it to do for him, in his words where possible.
- What: the behaviour, room by room.
- Data: new or changed apps/keys/fields (these must land in DATA.md with the PR).
- For Alfred: how he'd use it once it's built.
- Open questions: anything only James can answer.
```

No personal details (names, gift recipients, health figures) and nothing about James's job: this repo is public.
Keep the detail Alfred needs in his own memory and write the brief in general terms.

When a brief merges, move it to **Done** with the PR number and add the "For Alfred" line to CHANGES.md.

---

## Open

### Retire the Sunday Shutdown room
- Status: building (PR #99). James's answers, 7 Dec: leave `plans/*` in `shutdown`; delete `shutdown.html` outright; keep nothing (postcards and week-in-figures go).
- Why: the weekly close-out isn't earning its place. By Sunday evening James has already had a restful weekend, so
  "take a breath" doesn't land, and his answers rarely changed the week that followed. The room also sat between
  James and Alfred: a Work Load Profile typed into it never reached Alfred, because the room deliberately doesn't
  save the profile text. From now on James pastes the profile to Alfred directly, and Alfred does the look back at
  the week himself from the Ledger, Training, Focus and the calendar.
- What:
  - Take the Shutdown out of the Study: its door, the console order (`CONSOLE_ORDER`), the "last shutdown" stat on
    the front page, the Sunday "today's room" default (index and console should fall back to the Ledger), and its
    entry in `rooms.js` captions. Remove it from `ROOMS` and the service worker `SHELL`; bump `CACHE`.
  - `shutdown.html` itself: delete it, or leave a one-line "this room has closed" page for old bookmarks (open question).
  - The week's work plan stays. The console and Study read `plans/<Monday>` from the `shutdown` store
    (`js/study.js` `weekPlan`, `console.html`), and Alfred writes it after booking meetings (alfred-load-profile).
    That read path and Alfred's write must keep working.
  - Anything else that reads `shutdowns/*` (the postcards in `js/fx-postcard.js`, tests) is removed or made to cope
    with no new records.
- Data:
  - **Keep the `shutdown` app's rows. Archive, never delete.** `shutdowns/*` and `parked/current` stop being
    written but stay in Supabase as history; no migration, no bulk edit, no `deleted = true`.
  - `plans/<Monday>` keeps its shape and its home in the `shutdown` app unless James agrees to move it (see below).
  - DATA.md: mark the `shutdown` section "room retired (date, PR)": `shutdowns/*` and `parked/current` read-only
    history, `plans/<Monday>` still live. Keep the app in `DATA_APPS` while `plans/*` lives there.
- For Alfred: stop reading `shutdowns/<latest>` before the Sunday plan and stop pointing James to the room. Ask for
  the Work Load Profile in the chat. Keep writing `plans/<Monday>` exactly as now. Do the week's look back from the
  Ledger, Training, Focus and the calendar.
- Open questions:
  - Move `plans/<Monday>` to another app (for example `alfred`) so the dead room's name stops holding live data, or
    leave it where it is? Leaving it is simpler and needs no migration.
  - `shutdown.html`: remove outright, or a small "closed" page?
  - Anything from the room worth keeping elsewhere (the week-in-figures summary, the postcards)?

### Receipt prices in the Larder
- Status: idea (prices are read from receipt photos since PR #94 but not stored, pending James's call)
- Why: see what groceries cost over time.
- What: keep each line's price on the pantry item or a price history; show it somewhere light.
- Data: likely a `price` on `larder` items/pantry or a new key. Shared room: needs care.
- Open questions: does James want this at all; is it visible to the household.

### Send Reading Room pieces to Kindle
- Status: idea (a test EPUB was made; waiting on James to try sending one)
- Why: read longer shelf pieces on the Kindle rather than the phone.
- What: a "Send to Kindle" action on a shelf piece that builds an EPUB from the offline copy and emails it to the Kindle address.
- Data: `reading` items gain `sentTo` / `sentAt` style marks (check DATA.md: `sentAt` already means "suggested" for From-the-feed items, so pick a distinct field).
- Open questions: does the test send work; which mail route (the morning note's sender or another).

### A voice route for groceries that doesn't need "in Google Tasks"
- Status: idea
- Why: Gemini's own "shopping list" goes to Google Keep, which has no API, so a voice add only reaches the Larder if James remembers to say "in Google Tasks" (PR #92).
- What: (unknown) research another route, or a gentler reminder.

### Ledger suggests ticks from the Desk and Focus Room
- Status: idea (28 Nov ranked list, #1; partly covered by the calendar-as-one work in PR #69)
- Why: Write and Walk Mara were rarely ticked even when they happened.
- What: tap-to-confirm suggestions from evidence in other rooms; never auto-tick.
- Open questions: should Write's weekly target follow the fortnightly post rhythm.

### Garage tab in the Errand Book
- Status: idea (28 Nov ranked list, #2)
- What: odometer, service log, mile/month intervals for the car's jobs.

### Gift ledger in Reading Room "Wants & gifts"
- Status: idea (28 Nov ranked list, #3)
- What: per person, status and last year's gift, building on `forWho` / `gotAt`.

### Workshop for house projects
- Status: idea (28 Nov ranked list, #4)
- What: house projects, DIY vs trade, receipts tally. The shared house spreadsheet stays the shared plan.

### Listening Room
- Status: idea (28 Nov ranked list, #5)
- What: records, bands seen, gigs.

### Renewals shelf
- Status: idea (28 Nov ranked list, #6)
- What: renewals in the Errand Book, raised in the morning note two weeks ahead.

### Keep in touch in the Sunday Shutdown
- Status: dropped (7 Dec 2026: the Shutdown room is being retired, see above; keep-in-touch runs from the Notion page and the phone log)

### Morning note "did this happen?" line
- Status: idea (offered 28 Nov, not taken up)
- What: one line asking about yesterday's untickable blocks. Needs the morning-note scheduled task replaced, not a code change only.

### Per-habit "evening only" flag
- Status: idea (offered 29 Nov)
- Why: the console hides evening habits by a name rule (bed / evening / night).
- Data: `ledger` habits gain a flag.

### Watch tiles and Google Health
- Status: idea (Alfred Reference "Watch nudges", planned not built; Google Health integration paused until about end of December)
- What: sleep and workouts into the Ledger via the Google Health API.

### Push alerts for the morning note
- Status: parked (ntfy code drafted; only if Gmail alerts fail)

## Done
- **More figures on the Study's "This week" card** (PR #101, 8 Dec 2026). Workout days (of 7: a Peloton class or a hand tick in the Ledger, a day counts once), pieces read and writing minutes join focus minutes and habit ticks; the Workout habit row below the card goes, as the figure covers it. No data change.
