# BACKLOG.md

Feature briefs for Claude Code. Alfred writes them here when James asks for something to be built; Claude Code
picks them up. Nothing here is approved to build until its **Status** says so: ideas are ideas.

## How to write a brief

```
### Short title
- Status: idea | approved (date, by James) | building (PR #106) | parked
- Why: what James wants it to do for him, in his words where possible.
- What: the behaviour, room by room.
- Data: new or changed apps/keys/fields (these must land in DATA.md with the PR).
- For Alfred: how he'd use it once it's built.
- Open questions: anything only James can answer.
```

No personal details (names, gift recipients, health figures) and nothing about James's job: this repo is public.
Keep the detail Alfred needs in his own memory and write the brief in general terms.

In the build PR, move the brief to **Done** with its PR number and add the "For Alfred" line to CHANGES.md.

---

## Open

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

### The Training Room after Strava: freshness, effort, repeats and goals
- Status: building (James said go 9 Dec 2026; defaults taken: dog walks count, 25/100 points, 20 minutes). Part 1,
  freshness and effort: PR #131. Part 2, goals and the Ledger: PR #PR2NUM. Part 3, repeats, to follow.
- Why: James is cancelling Strava's paid tier and wants the parts he'd miss in the Training Room, next to the food,
  watch, sleep and scale data the fitness centre already holds. He also wants goals to pay out in the Ledger's Store,
  so a month of steady training feels like it earned something.
- What, in the Training Room (no new room, no new table):
  - **Freshness (Fitness and form):** a load figure for each session from heart rate, rolled into a long average
    (fitness, about 6 weeks) and a short one (fatigue, about a week). The gap between them gives one of three plain
    words on Today: **Fresh** (a good day for the hard class), **Building** (normal steady training) or **Rest earned**
    (a run of hard days; an easy day or a walk will do more good than another hard class). A long gap shows **Easing
    back**, never "losing fitness". A small 12-week chart sits behind a tap. No red, no score in the headline.
    - Load per session: time in heart-rate bands between resting and maximum heart rate, weighted towards the top
      bands (a TRIMP-style sum). Watch sessions use the watch's heart rate; Peloton classes use Peloton's `hr` (or the
      watch's, where the same session was recorded by both: counted once, as now). A session with no heart rate gets
      an estimate from minutes and kind, marked "≈".
    - Resting heart rate comes from `body/*`; maximum heart rate from the highest seen in recent sessions unless
      James types his own.
    - The averages need about six weeks behind them: a one-off backfill of the watch and Peloton history, and
      "still learning your usual" until there's enough.
  - **Effort this week:** the week's load against James's usual range (the middle half of his last 12 weeks), as a dot
    on a quiet band: below usual, within, above. A week in progress says "so far". A light week (Ledger
    `weeks/<Monday>.light`) is marked and never read as a dip. Shown on Today's week view and in the Sunday
    plan's line.
  - **Repeats:** the same effort compared over time.
    - Peloton: a class taken again (same `class_id`) lines up its output, average heart rate and cadence against the
      earlier attempts. No GPS needed.
    - Walks and runs outdoors: a route seen twice becomes a "repeat" James can name once (for example the regular
      dog-walk loop). Each repeat shows date, time, distance, pace and average heart rate, plus "heart rate at this
      pace" so a slow walk on a sniffy day isn't read as lost fitness. Walks with the dog are shown as walks, never
      ranked.
    - Route matching uses the watch's GPS track (see Data route). Only a fingerprint is kept (distance, a coarse
      start cell and a simplified shape hash), never the coordinates, so nothing in the database draws a map of
      where James lives.
  - **Goals:** monthly or yearly targets James sets: minutes, distance, or a count of sessions (any, or one kind:
    strength, cardio, yoga, walk). A calm progress bar with "on pace" or "a little behind, plenty of month left";
    never a streak, never red.
    - Only full sessions count towards a session goal (a minimum length per goal, James's to set), in line with
      reduced sessions not counting as full targets. Minutes and distance goals count everything.
    - A light week trims that month's target by the Ledger's light-week share, and says so on the goal.
    - A goal that isn't reached closes quietly at the end of its period ("9 of 12. Noted."). Nothing carries over,
      nothing is lost.
- **Goals and the Ledger Store (James's idea).** Each goal can carry a reward, chosen when it's set: either, both or
  none.
  - **Goal bonus:** reaching the goal adds a one-off bonus line to that week's Ledger score ("December strength,
    12 of 12, +40"), exactly like a habit's weekly bonus. It sits inside the weekly cap like every bonus, so points
    still don't create money. Suggested size: 25 for a month, 100 for a year (James sets it per goal).
  - **A prize on the Store shelf:** a Store item (`kind` thing) can be tied to a goal. It shows on the shelf with the
    goal's progress bar and can't be bought until the goal is reached. Once reached it's bought with fun money as
    usual, but skips the 48-hour wait for things over $100, since the decision was made when the goal was set.
  - Guardrails:
    - Goals never open the PS/TV gate. That stays "two habits ticked today" (rest day unlocks), and errands still
      never count towards it.
    - No penalty for a missed goal: no lost points, no locked items that were open before.
    - Rest days, light weeks and "Rest earned" days never count against a goal. Alfred never plans an extra session,
      cuts rest or shortens sleep to chase a goal or its reward, and never stacks catch-up sessions at month end.
- Data route:
  - Heart rate per session: the Google Health API's exercise summary gives average heart rate, distance, pace and
    splits; intraday heart rate comes from its `heart-rate` data type for the session's window. Both are under the
    scopes the `google-health` function already has.
  - GPS: the API keeps routes apart from the session, as a TCX file from `exportExerciseTcx`, and needs one more
    read-only scope (`googlehealth.location.readonly`), so James signs in to Google once more. Without it the
    summaries still work, and repeats fall back to matching by kind, distance and start time (weaker). Only
    outdoor sessions recorded with GPS have a track.
  - Decided (James, 9 Dec 2026): he runs or rides outdoors as well as walking, so the build adds the location scope
    and asks him to sign in to Google once more. Outdoor runs and rides get route repeats alongside walks.
  - Backfill: the watch pull is capped at 30 days today; the first build pulls about 90 days once, and Peloton
    history from its API, so freshness starts with a usual range.
- Data (proposed; lands in DATA.md with the build PR). All in `training` unless said, private to James:
  - `body/<date>.workouts[]` gains `load`, `loadSoft?`, `hrAvg?`, `hrMax?`, `distanceM?`, `paceSPerKm?`, `route?`
    (a `routes/*` id). `workouts/<peloton id>` gains `load` (worked out by the page or the `peloton` function).
  - `fitness/<date>`: `{ load, fitness, fatigue, form, state: fresh | building | rest | easing, learning? }`, one row
    per New York day, so Alfred reads one key rather than doing the sums.
  - `routes/<id>`: `{ name?, kind, distanceM, fingerprint, firstAt, count }`: a repeat, never coordinates.
  - `goals/<id>`: `{ name, period: month | year, start, measure: minutes | distance | sessions, kind?, minMinutes?,
    target, reward?: { points?, storeId? }, reached?: { at, day, value }, closed?, active }`. Only James creates or
    edits these.
  - `settings.fitness`: `{ maxHr?, bands? }`: James's own maximum, if he types one.
  - `ledger` `store/<id>` gains `goal?` (a `training` goals id): a prize. The Ledger reads `training/goals/*` to
    add the goal bonus in the week `reached.day` falls in, and to unlock a prize; it never writes `training`.
- For Alfred (proposed):
  - Read `fitness/<today>` when placing the week's workouts. **Rest earned**: put yoga, a walk or an easy ride on the
    next day or two instead of the hardest class; **Fresh**: a good day for the main strength session; **Easing
    back**: shorter sessions to start. A suggestion inside the plan, never a rule, and it sits beside the rough-night
    check (sleep still comes first).
  - Sunday plan line: the week's effort against his usual range in plain words ("about usual", "a big week"), and any
    goal's progress in one phrase. No numbers he didn't ask for, no comment on a single session.
  - Goals: never set, change or suggest a target unless James asks; never plan extra sessions or cut rest to reach
    one; when a goal closes short, say nothing unless he asks.
  - Never write `fitness/*`, `routes/*` or `goals/*`; never tie a Store item to a goal or change a reward.
- Turned down (9 Dec 2026): segment leaderboards, live tracking for safety, and a personal heatmap.
- Open questions:
  - Should a walk with the dog count towards fitness load at all (heart rate often barely moves)? Suggested: count it,
    since the sums handle low effort on their own.
  - Goal bonus sizes and the minimum minutes for a "full" session: James's numbers, or the suggested 25/100 and 20.

### Push alerts for the morning note
- Status: parked (ntfy code drafted; only if Gmail alerts fail)

## Done
- **A private journal in the Writing Desk** (PRs #124, #125, #126, #127 and #128, 9 Dec 2026). Replaces the old journal app. The Journal at `desk.html#journal`, with its own home-screen icon. Encrypted on the device: you can write without the passphrase, but reading needs it or the printed recovery code. Today's page with one-line days, the day's strip, prompts on request, photos, a month calendar, On this day and search. The Ledger is ticked, and one entry can be shared with Alfred. The old app's JSON export is imported on the phone, and there's Download my journal and Print a year (offered once each December).
- **The Training Room as a fitness centre** (PRs #114, #115, #116, #117, #118, #119 and #120, 9 Dec 2026). Food log against James's own targets, the Withings scale with a real burn, the Pixel Watch (sleep, calories out, workouts, resting heart and HRV) through the Google Health API, and joins to the Larder, Ledger, Study and Wardrobe. MyFitnessPal can go.
- **Garage manuals shared through the Study** (PR #111, 8 Dec 2026). James chose one shared copy over a copy per phone: the PDF goes into a private `garage` bucket, and every signed-in household device fetches it for offline search.
- **Garage: warning lights, roadside, the Minder and how-to guides** (PR #110, 8 Dec 2026). Each car's warning lights (the Accord's from the old app, the Forester's from Subaru's meanings) with a search by what you see, roadside steps with a call button, the Forester's quick facts from its manual, and the Accord's Minder codes ticking jobs in the Log sheet. How-to guides: the old app's 14 for the Accord, 5 for the Forester, offered from each job's sheet.
- **The morning note's outfit on the dressing board** (PR #109, 8 Dec 2026). The note's Outfit section carries `pieces` and `swap` (piece ids) in Alfred's own `outbox/<date>`; the Wardrobe shows "This morning's note" with photos and numbers on Today and above the board, with "I'm wearing this" and a "Put this morning's outfit on the board" button (James's choice: never fills the board by itself). The email gets a "See the pieces" link (`alfred-mail` deploy).
- **"Dress me" stops repeating outfits** (PR #108, 8 Dec 2026). The morning note's variety rule now runs in the page (`js/wardrobe-variety.js`) and goes to `w_outfit`. "Seen" counts logged wears, the first Dress me outfit, any other outfit he liked or put on the board, and (once the next brief lands) the morning note's outfit. The prompt half needs a `larder-ai` deploy.
- **Wardrobe photo round** (PR #107, 8 Dec 2026). "Retake the photos" on the rail walks through every piece (or one kind) with the old photo, a camera button, Skip, It's gone and Stop for now; progress shows as "48 of 131 done". A "Still fits?" row on each piece refreshes its fit verdict on the way (James's addition, for the buying plan). Pieces at the tailor wait until collected. Tip card instead of a hanger guide (James's choice); no colour re-tag.
- **Owner's manuals in the Garage** (PR #106, 8 Dec 2026). Each car's page: get the official PDF (Honda's direct link; subaru.com for the Forester), add it once per device (kept in IndexedDB, never uploaded), search it in plain words as the old Accord app did, open a page with the words highlighted, shared bookmarks, and quick facts (the Accord's checked values; the Forester's are searches until filled in).
- **The Garage** (PR #102, 7 Dec 2026). Replaces the "Garage tab in the Errand Book" idea: its own shared room for both cars, with due jobs shown in the Errand Book. Recalls followed (PR #103), then receipt photos (PR #104). Next steps, not built: an mpg chart.
- **More figures on the Study's "This week" card** (PR #101, 8 Dec 2026). Workout days (of 7: a Peloton class or a hand tick in the Ledger, a day counts once), pieces read and writing minutes join focus minutes and habit ticks; the Workout habit row below the card goes, as the figure covers it. No data change.
- **Retire the Sunday Shutdown room** (PR #99, 7 Dec 2026). `plans/*` stays in `shutdown`; the page, postcards and week-in-figures went; old records kept as history.
