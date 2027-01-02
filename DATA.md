# DATA.md: what the rooms keep, and what Alfred does with it

The single source of truth for every row in Supabase (project **alfred**, table `app_data`, one row per item,
keyed by `app` + `key`, value in `value` as JSON). Two readers depend on it:

- **Whoever builds the rooms** (Alfred, or Claude Code for a big job). Any change that adds, renames, removes or changes the meaning of an app,
  a key or a field updates this file in the same pull request, and adds a "For Alfred" line to [CHANGES.md](CHANGES.md).
  See [CLAUDE.md](CLAUDE.md).
- **Alfred (the planning assistant).** Reads this file to know why a key exists, who writes it, and what he may do
  with it. The **Alfred may** column and lines describe how he uses the data today. They never widen the permissions
  in his project instructions: the room cautions and approval rules there always win.

Built on 7 Dec 2026 from the code, the edge functions and a count of live keys (field names only, no values).
Anything marked **(unknown)** couldn't be confirmed from either; fix it here when someone knows.

This repo is public: never put a name, email, id, token or any personal value in this file. Field names and shapes only.

## Conventions

- **Rows.** `user_id` (owner), `app`, `key`, `value` (jsonb), `deleted` (soft delete so other devices hear about it),
  `updated_at` (set by the server). Primary key `(user_id, app, key)`. Schema in `supabase/schema.sql`.
- **Reading.** Always filter `deleted = false`. A row whose `value` is `null` is a tombstone (the Larder's way of deleting).
- **Writing from SQL** (Alfred's route): copy `user_id` from an existing row of the same app; never invent one.
  Check for an open duplicate first. Never write the `notion` app or the `island` schema by hand.
- **Dates** are `YYYY-MM-DD` in New York time. `created` / `savedAt` style fields are epoch milliseconds unless noted.
  In `todo` and `desk`, `created` and `doneAt` are ISO times (`2026-12-16T14:05:09.412Z`).
- **Shared apps** (`SHARED_APPS` in `js/sync.js`): `larder` and `clubhouse`. A household member reads and writes the
  owner's rows of those apps only. Everything else is private to the owner.
- **Backup.** Every app in `DATA_APPS` (`js/registry.js`: the rooms plus `study` and `wend`) goes into Export backup and
  the Sunday Notion backup. Files in Storage (photos, clips, manuals) go weekly to the NAS instead (see "Outside `app_data`").

## Who writes what (at a glance)

| App | Room / owner | Written by | Alfred may |
| --- | --- | --- | --- |
| `ledger` | Daily Ledger | the room; `phone-log` (signals); Clubhouse and Focus/Training joins | read; write only when James asks |
| `focus` | Focus Room | the room, the console, Start (Study and Desk) | read |
| `shutdown` | Sunday Shutdown (room retired) | Alfred (`plans/*`); history only otherwise | read; write `plans/<Monday>` after booking meetings |
| `larder` | Larder (shared) | the room (both people); `alfred-gtasks` (voice adds, add only) | read; write only when James asks |
| `desk` | Writing Desk | the room; `alfred-gtasks` (Ideas list); Pocket (new ideas only); Alfred | read; move posts/dates after James approves; write `start/<date>` each morning |
| `journal` | The Journal (in the Writing Desk) | the room only, on James's device | never read `entries/*` or `keys`; read `shared/*` only |
| `training` | Training Room | the room; `peloton` and `withings` functions | read; log a meal or change food targets only when James asks |
| `todo` | Errand Book | the room (including James's chore hand-overs); Alfred; `alfred-gtasks`; Pocket (add and tick only); the chore board (assignment fields only); `home-projects` (`tasks/home-*`; and `sendHome`, `movedTo`, `deleted` on errands James moves to Home Projects) | read and write (source of truth for to-dos); never the chore board's fields |
| `podcast` | Recording Booth | the room; `wufr-sync` (`episodes/*` only, from the WUFR project) | read |
| `reading` | Reading Room | the room, Chrome extension, Android share; Alfred (one new find a week) | read; add one new find each Saturday; add to Wants & gifts when asked; add a wanted record to the record cabinet when asked |
| `people` | Address book (in the Reading Room) | the room; `people-log` | read; never message text |
| `clubhouse` | Good Girl Clubhouse (shared) | the room (both people) | read |
| `wardrobe` | Wardrobe | the room; `larder-ai` w_* actions | read |
| `study` | Alfred's Study | the room | read |
| `wend` | Isle of Wend | database trigger from the `island` schema | read |
| `music` | Listening history (no room) | `listening` function (ListenBrainz, nightly); a one-off import of Spotify's export | read; write `settings` only on James's word |
| `alfred` | Alfred's own rows | Alfred; `alfred-mail`; `alfred-gtasks`; `photo-backup` (`photos/backup`); `data-backup` (`data/backup`); `home-projects` (`house`); `alfred-heard` and the Study's page (`heard/*`, `watch/app`, `watch/pairing`); read by Pocket (`launcher`, `outbox/*`) | read and write (see below) |
| `here` | HERE, the place memory in Pocket (outside this repo) | Pocket only | read only; never write |
| `phone` | Phone helper token | set up once | never touch |
| `notion` | Notion copy bookkeeping | `alfred-notion` | never touch |

## The apps, key by key

### `ledger`: the Daily Ledger
What actually happened. The record Alfred reads before saying anything slips. Missing entries are not misses.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `habits/<id>` | `{ name, kind, minutes, points, weeklyTarget, order, active, note, variants, bonus, bonusAt, created }` | The habit list. Ids are readable (`habits/write`, `habits/workout`, `habits/bed-by-11`, `habits/mara-games`). |
| `days/<date>` | `{ done, rest, jobs, cal }` | One day's ticks. `done`: habit ticks. `rest`: a rest day. `jobs`: `{ "e:<event id>": { pts, tasks } }` errand points from calendar blocks. `cal`: `{ <event id>: skip \| later \| done }`. Also `desk`, `dismissed` from the calendar join (`js/calendar.js`). |
| `weeks/<Monday>` | `{ frozen, light, phone }` | `frozen`: the week's points and money once closed. `light`: a light week (smaller targets). `phone`: screen time James typed in (his figure always wins over `signals`). |
| `signals/<date>` | `{ bed, beds, screenMin }` | From `phone-log`: when the phone went on the bedside charger (evidence for "Bed by 11"; never ticks anything) and the night's screen minutes. "The night of": before noon belongs to the evening before. No row = unknown, not a miss. |
| `settings/main` | `{ bank, money, streakMode, calHidden? }` | Points bank, fun-money settings (`js/money.js`). |
| `store/<id>` | `{ name, kind, price, extraPrice, gateAny, note, url }` | The fun-money store (e.g. PS and TV hours; both locked until two habits are ticked). A thing named as a Training Room goal's prize (`training` `goals/*` `reward.storeId`) can't be bought while that goal is open and unreached; once reached it skips the 48-hour wait. A goal that closes short lets go of it. |
| `spends/<id>` | `{ at, day, dollars, itemId, kind, name }` | What was spent in the store. |

**Alfred:** read for "End of day", the Sunday follow-through review and before claiming a pattern. Write only when James asks. Errands never count towards the PS/TV unlock.
The Ledger reads `training` `goals/*` (never writes it): a reached goal's `reward.points` is a bonus line in its week, inside the weekly cap like any bonus, and its prize opens on the shelf. Goals never open the PS/TV gate.

### `focus`: the Focus Room

| Key | Shape | Why / notes |
| --- | --- | --- |
| `log/<epoch ms>` | `{ t, m, k, label, piece?, pieceTitle?, size?, via? }` | A finished session: start time, minutes, kind, label. A Writing session carries `piece` (the Desk piece) and ticks the Ledger's Write habit once (`ticked/<t>` mark stops a re-tick). Sessions from **Start** add `via: "start"` and `size`: `full` (Plenty, 30 min), `some` (10) or `fumes` (2), the size James chose, not a judgment; `t` is when it ended and `m` is at least 1. Any size ticks Write in full (James, 30 Dec 2026). |
| `settings` | timer, sound and alert settings (`plan`, `labels`, `levels`, `alert*`, ...) | Device-facing preferences. |
| `running` | `{ start, minutes }` | Only while a session is on (written at Begin by the Focus Room, the console or Start, removed when it ends; treated as over 15 minutes after `start + minutes`). The Breather's server check never taps during it. |

**Alfred:** read to see real focus and writing time. Point James to the room when a long block starts. `size` on a
Start session is James's own word on his energy that morning: treat it like any session (it counts), never as a score,
and don't comment on Fumes days.

### `shutdown`: Sunday Shutdown (room retired 7 Dec 2026, PR #99)

The room is gone; the app stays because Alfred's weekly plans live here. It is listed in `DATA_APPS` by hand
(`js/registry.js`) so Export backup keeps it.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `plans/<Monday>` | `{ week, focusPlan, plannedAt, by: "alfred", blocks, afterHours?, meetingsOnly? }` | **Live.** The week's work meetings as Alfred booked them, read by the console and the Study (`js/study.js` `weekPlan`). `blocks`: `[{ day, id, start, end, overflow }]`, 24-hour times. Times and topic letters only. |
| `shutdowns/<date>` | `{ date, well, drained, grateful, letgo, worries, matters, word, note, todos, figures, sitMode, sitSecs, work, savedAt }` | **History, read-only.** The old weekly reviews. Nothing writes them any more; never edit or delete. |
| `parked/current` | `{ items, updatedAt }` | **History, read-only.** Worries parked by the old room. |

**Alfred:** write `plans/<Monday>` only once that week's meetings are confirmed on the calendar (alfred-load-profile skill). Never save a proposed week. Don't read `shutdowns/*` for the Sunday plan and don't point James to the room: do the week's look back from the Ledger, Training, Focus and the calendar, and ask for the Work Load Profile in the chat.

### `larder`: the Larder (shared with the household)

| Key | Shape | Why / notes |
| --- | --- | --- |
| `items/<uuid>` | `{ name, list, done, doneAt, by, via?, tickedVia?, meal, aisle, qty, order, pantryId, created }` | Shopping-list lines. `list` is a list id from `lists` ("weekly" = Weekly shop). `by` is an initial (Alfred uses "A"). `via: "voice"` from Google Tasks, `"receipt"` from a receipt photo. |
| `lists` | `{ lists: [...] }` | The lists. Only lists with `pantry: true` (Weekly shop by default) stock the pantry when ticked. |
| `pantry/<uuid>` | `{ name, where, added, useBy, by, via, auto }` | What's in the house. `where`: fridge \| cupboard \| freezer. |
| `recipes/<uuid>` | `{ title, url, site, image, servings, minutes, protein_g, ingredients, steps, tags, fav, notes, made, savedBy, created }` | The cookbook. |
| `suggestions/latest`, `suggestions/web` | `{ kind, at, by, note, meals \| recipes, cost }` | The last Claude meal ideas / web recipes. |
| `categories` | `{ categories: [{ name, base }] }` | Household aisle categories; `base` is the built-in aisle it grew from. Items' `aisle` holds a category name. |
| `aisles` | `{ aisles: { <normalised name>: aisle } }` | Remembered aisle moves. Use these when adding an item. |
| `places` | `{ places: { <normalised name>: fridge \| cupboard \| freezer } }` | Remembered pantry moves. |
| `settings` | `{ rules }` | House rules (tastes, goals, dislikes) for Claude's meal ideas. |

**Alfred:** read for meal planning and shopping trips. Shared with another person: write only when James asks, check the
same list for an open duplicate first (normalised name, ignoring parentheses), and delete by tombstone (`value = null`).
Receipt prices are read but not stored (pending James).

### `desk`: the Writing Desk

| Key | Shape | Why / notes |
| --- | --- | --- |
| `pieces/<id>` | `{ title, series, stage, publish, due, draft, link, notes, gather, gathers, banked, track, from, auto, created, wufr?, pitched? }` | Posts, ideas (stage Idea) and podcast link scripts. Ids are readable (`p-…` posts, `i-…` ideas). The ILKWIM schedule lives here and copies one way to Notion. |
| `settings` | `{ checklist, remedies, tips }` | Stage checklist and stuck-remedies. |
| `start/<date>` | `{ question, piece?, kind?, link?, by: "alfred", at }` | **Start**: Alfred's set-up for the day's writing session, written by the morning note. `question`: one small thing to answer first (a sentence; never a task list). `piece`: a piece id, only when the day's calendar block names none. On WUFR worksheet days `kind: "wufr"` and `link` is that day's worksheet in the Drive Newsroom (https). Read by the Start card; one row a day. |
| `pickup/wufr` | `{ line, at, jots? }` | **Start** on WUFR worksheet days: James's closing line ("what comes next") and any Fumes sentences, kept in the Study because the worksheet is the Producer's. Written by the Start card only. |

`track` is the kind, one pill each in the Desk: `ilkwim` (stages Idea, Gather, Draft, Polish, Scheduled, Out), `fiction`
and `comedy` (Sketch, Outline, Draft, Revise, Done), and three short kinds added 20 Dec 2026: `wufr` (Idea, Done) for a
radio bit meant for WUFR, `note` (Note, Done) for a jotting, and `scrap` (Scrap, Done) for a leftover line or fragment
to use somewhere. Every kind but ILKWIM finishes at Done. Only ILKWIM pieces have dates, a series or the bank.

`wufr: true` marks an idea that "could be WUFR" (a radio bit for the podcast rather than a post or story; undecided).
`pitched: [{ at, doc, ep? }]` has one entry per "Send to WUFR": `at` ISO time, `doc` the starter Google Doc's link in the
Newsroom's Inbox, `ep` the WUFR episode id when it was sent to an existing episode (none = a new episode). Both are
written only by the Desk; the doc is made by the `wufr-pitch` edge function, which only ever creates files.

**Start** (from 31 Dec 2026, `js/start-core.js`, `js/start.js`) adds two fields to a piece, both written only by the
Start card: `pickup: { line, at }`, the one line James left when he last stopped ("what comes next"), shown as "Stopped
at" next time; and `jots: [{ text, at }]` (at most 20), sentences typed during a two-minute Fumes session, waiting to be
pasted into the draft ("They're in" clears them). The step comes from the day's "◆ Writing: <piece>, <step>" block on
the calendar, so title those blocks with the piece's Desk title for Start to find it.

**Alfred:** read every Sunday for posts due. Change posts, dates and walks here (never in Notion), after James approves.
Write `start/<date>` each morning (the morning note) without asking: one question for the day's writing block, plus
`kind`/`link` on WUFR worksheet days. Read `pickup` lines and `pickup/wufr` to pick the question and to name the next
step in the Sunday plan; never write `pickup`, `jots` or `pickup/wufr`, and never read anything into a day with no line.
Read ideas marked `wufr` (and `track` wufr, which the Desk always saves with `wufr: true`) and their `pitched` marks
only as context; never write `wufr` or `pitched`. Notes and scraps are raw material: don't plan writing blocks for
them unless James names one.

**Pocket** (James's Android home screen, outside this repo) adds new ideas only: `{ title, track, stage, created }`, with
`track` ilkwim (stage Idea), fiction or comedy (stage Sketch). It doesn't offer wufr, note or scrap yet; if it learns
them, they start at stage Idea, Note and Scrap. No `id` inside the value: take it from the key. It never
edits or removes a piece, and never touches the Journal.

### `training`: the Training Room

| Key | Shape | Why / notes |
| --- | --- | --- |
| `workouts/<peloton id>` | `{ id, class_id, title, instructor, discipline, start, minutes, class_minutes, moves, muscles, hr, ride }` | Written by the `peloton` function (last 14 days, or 90 once for the freshness history; cardio only for spin). `hr` is `{ avg, max, zones }`, `zones` minutes in Peloton's five heart-rate zones. |
| `log/<workout id>` | `{ moves: { <move>: { <tier>: { lb, held?, reps, seconds } } }, skipped, saved_at }` | The weights James lifted per move and tier. `lb` is always **one dumbbell's** weight. `held` is how many dumbbells he held (1 or 2), from the One/Two switch in the logger; logs saved before 31 Dec 2026 have none, and how many he held then is unknown (never guess it). The switch starts on his last choice for that move, else 1 for one-dumbbell moves by name (goblet, single-arm, swing and the like) and 2 for the rest. Progress keeps the two apart: a move done the unusual way gets its own line ("Dumbbell Squat · one dumbbell"); unmarked logs stay on the move's own line. Peloton's class plan doesn't say how many (the `peloton` function only ever saw name and tier). |
| `ticked/<workout id>` | `{ at, day }` | Marks that a class ticked the Ledger, so an untick sticks. |
| `sync/last` | `{ ran_at, added, more, debug }` | Last Peloton fetch. |
| `peloton/probe` | `{ ran_at, workouts, steps, sample_segments_shape }` | Original API test. (unknown whether still used) |
| `settings` | `{ kit, keyLifts, food, fitness?, body? }` | Dumbbells owned, pinned lifts, and `food: { targets: [{ since, kcal, protein, carbs, fat }] }`: James's daily food targets, typed by him. Each entry applies from `since` until the next, so old days keep the targets they had. `fitness: { maxHr?, backfilledAt?, strava? }`: James's own maximum heart rate (else the highest seen in six months is used), when the 90-day history was brought in, and `strava: { at, activities, withHr, routes, unread, span }` (`unread`: files that couldn't be read; an import before PR #136 has `fit` instead, FIT files it skipped), a note of the last Strava archive import. `body: { remeasureChange?, goalKg? }`: `remeasureChange` (lb; 4 when unset) is how far the weight trend moves before the Wardrobe suggests a fresh measure; `goalKg` is James's optional goal weight (set on the Weight card), which adds a faint chart line and an "at this pace, around …" line. Both James's to set. |
| `food/<date>` | `{ date, entries: [{ id, at, meal, name, qty, unit, portion, kcal, protein, carbs, fat, source, ref, soft, from? }] }` | The food log, one row per day. `meal` breakfast \| lunch \| dinner \| snack. Figures are for the whole entry as logged; `qty` + `unit` say how much in James's words ("1.5 cup", "1 cup (240ml)", "g"). `portion` (default 1) scales them ("ate half": 0.5). `source` barcode \| label \| usda \| chain \| estimate \| manual \| recipe \| repeat. `ref` the barcode, USDA id, chain or Larder recipe id. `soft: true` = an estimate not yet corrected (shown "≈"). `from` = the day it was copied from. No row = not logged (unknown, not zero). |
| `food-usual/<id>` | `{ name, kcal, protein, carbs, fat, source, ref, soft, unit, qty, items?, uses, lastAt }` | The usual list (one tap to log). `items` makes it a combo (several foods logged together). `id` is the normalised name. |
| `foods/<barcode>` | `{ name, servingLabel, servingGrams, perServing: { kcal, protein, carbs, fat }, source: "label", ref, at }` | Products Open Food Facts didn't know, read once from a label photo. |
| `recipe-macros/<larder recipe id>` | `{ title, kcal, protein, carbs, fat, servings, soft, estimated, at }` | One portion of a Larder cookbook recipe, worked out on request (USDA per ingredient; `estimated` = ingredients USDA didn't know). Kept here because the Larder is shared. |
| `weight/<date>` | `{ kg, fatPct?, muscleKg?, at, source: "withings" }` | The day's first weigh-in from the Withings scale (New York date; a later one the same day is ignored). Written by the `withings` function. No row = no weigh-in, not a miss. The page shows lb and a smoothed trend (`js/body-core.js`). |
| `body/<date>` | `{ kcalOut?, activeKcal?, steps?, restingHr?, hrv?, sleep?: { start, end, asleepMin, awakeMin, inBedMin, stages?: { deep, rem, light, awake } }, workouts?: [{ id, kind, name, start, end?, minutes, kcal?, peloton?, hrAvg?, hrMax?, hrHist?, distanceM?, paceSPerKm?, fp? }], at }` | The watch's day (New York date), written by the `google-health` function. `sleep` is the night that ended that morning (naps left out); minutes. `kcalOut` is the watch's total burn, resting included; `hrv` ms. `kind` strength \| cardio \| yoga \| walk. `peloton` = the Peloton workout id the watch also recorded (start within 15 minutes): the same session, count it once. `hrAvg`/`hrMax` bpm; `hrHist` seconds spent in each 5-bpm band (`{ "140": 320, … }`), which the page turns into a load; `distanceM` metres; `paceSPerKm` seconds per km. `fp` is a route fingerprint from the GPS track, `{ cell, dirs, loop }`: `cell` a hash of the start rounded to about 2 km, `dirs` the compass heading of each twelfth of the route, `loop` whether it ended near the start. Never coordinates. `fp: false` = the session had no track. A missing field or row = unknown, not zero. |
| `fitness/<date>` | `{ load, fitness, fatigue, form, state, learning?, sessions: [{ id, load, soft? }], week?: { load, low, high, place }, at }` | Freshness, one row per New York day, written by the Training Room page (the last three weeks are kept up to date). `load` is the day's training load (each session's minutes in five heart-rate zones, weighted 1 to 5; `soft` = estimated from minutes and kind, no heart rate). `fitness` is the ~6-week average of daily load, `fatigue` the ~1-week one, `form` = fitness − fatigue. `state` fresh \| building \| rest \| easing (Fresh, Building, Rest earned, Easing back). `learning` = under four weeks of history. `week` (this week's rows only): the week's load so far against `low`–`high`, the middle half of the last 12 weeks; `place` below \| within \| above \| sofar \| light \| learning. Session ids are Peloton workout ids, or watch ids for sessions that weren't a class. |
| `month/<YYYY-MM>` | `{ month, food: { days, kcal, protein, nearTarget: { near, of } }, sleep: { nights, asleepMin }, out: { days, kcal, steps, restingHr }, weight: { weighIns, startKg, endKg, muscleChangeKg }, workouts: { strength, cardio, yoga, walk, other }, at, final }` | A finished month in figures, written by the Training Room page once the month is over (`final` three days later, after any late watch sync). Averages are over the days that have each figure; a part is null when it had none. `workouts` counts Peloton classes plus watch sessions that weren't Peloton. The current month is never stored. |
| `goals/<id>` | `{ name, period: month \| year, start, measure: minutes \| distance \| sessions, kind?, minMinutes?, target, reward?: { points?, storeId? }, progress?: { value, target, trimmed, pace, left }, reached?: { at, day, value, target }, closed?, active, created }` | James's training goals, set on the Training Room's Today tab. `start` is the first day of the month or year. `kind` strength \| cardio \| yoga \| walk (none = any). `target` is sessions, minutes, or metres for distance (the form takes miles). A session goal counts only full sessions: at least `minMinutes` (default 20) of activity, or a Peloton class whose `class_minutes` is at least `minMinutes` and that was at least half done (Peloton's clock often reads a 20-minute class as 18). Minutes and distance count everything. `progress` is kept by the page: `target` there is after light weeks (`trimmed` = how much they took off), `pace` on \| behind \| reached \| closed. `reached` is marked once, on the day the target was met. `closed` once the period is over. `reward.points` is a one-off Ledger bonus in the week of `reached.day`; `reward.storeId` is a Ledger `store/*` thing held as the prize. Sessions are counted once, as in `fitness/*`. |
| `strava/<YYYY>` | `{ activities: [{ id, start, type, kind, name, minutes, distanceM?, hrAvg?, hrMax?, hrHist?, paceSPerKm?, fp? }], at }` | One year of James's old Strava history, read from Strava's archive zip on his device in the Freshness sheet (a re-import merges by `id`). `start` ISO (UTC), `kind` strength \| cardio \| yoga \| walk \| other, `minutes` moving time, `fp` a route fingerprint as in `body/*` (`false` = the file had no track; absent = no file). `hrHist` seconds per 5-bpm band from the GPS file (GPX, TCX or FIT), as on watch sessions. Never GPS points. Counted in freshness, goals, the year card and Repeats like any session, except when a Peloton or watch session started within 15 minutes (the same outing). Load comes from `hrHist` (zones), else `hrAvg` (all minutes in that zone), else the usual estimate. |
| `routes/<id>` | `{ name?, kind, distanceM, fingerprint: { cell, dirs, loop }, firstAt, count }` | A route walked, run or ridden outdoors at least twice, written by the Repeats tab. `fingerprint` is the first session's `fp` (see `body/*`): never coordinates. `name` is James's own ("the usual loop"). Which sessions belong is worked out on the page each time (same start cell and loop, distance within 12%, at most 3 of 12 headings different); `count` is how many so far. |
| `health-sync/last` | `{ withings: { ran_at, added, lastupdate, connectedAt, error }, google: { ran_at, days, connectedAt, weekly, error, parts, shapes } }` | Status lines for the scale and the watch. `parts` names any data type that failed; `shapes` keeps field names only. Tokens are in the vault, never here. |

**Alfred:** read before placing workouts: which happened and the strength/cardio/yoga balance (4/2/1). Mention any muscle region under 15%.
Food (`food/*`, `settings.food`): read for the Sunday plan line (days near the calorie target, of the days logged; say when they're mostly estimates), for "what's for dinner" (Larder recipes that fit what's left, using `recipe-macros/*`) and when James says he's low on energy (last three to five days). Never write `food/*` unless James asks you to log a meal in the chat; change `settings.food.targets` only when he says so, by adding an entry with today's `since` (never edit old ones). Never comment on a single day, never treat an unlogged day as a miss, and keep food out of the morning note.
Months (`month/*`): use for longer-range plans and month-on-month comparisons; never write them. Goal (`settings.body.goalKg`): only James sets or changes it; never push toward it or comment on the pace unless he asks.
Weight (`weight/*`): use the trend, never one weigh-in (weekly change in the Sunday plan's line; muscle mass beside it where present). The page's real burn is display only: never change targets because of it. Never write `weight/*`.
Strava history (`strava/*`): background only, for "how does this compare with last year" when James asks. Never write it, and never mention Strava as something he should go back to.

Repeats (`routes/*`): background only. A route's name helps when James mentions it ("the usual loop"). Never compare one walk with another unprompted, never rank sessions, and never write `routes/*`.
Goals (`goals/*`): read for the Sunday plan line, one phrase per open goal from `progress.pace` ("on pace", "a little behind"). Never set, change or suggest a target unless James asks; never plan an extra session, cut rest or shorten sleep to reach one or its reward, and never stack catch-up sessions at the end of a month. When a goal closes short, say nothing unless he asks. Never write `goals/*`, and never tie a prize or change a reward.
Freshness (`fitness/*`): read `fitness/<today>` when placing the week's workouts. **Rest earned** (`rest`): put yoga, a walk or an easy ride on the next day or two instead of the hardest class. **Fresh**: a good day for the main strength session. **Easing back** (`easing`): shorter sessions to start. A suggestion inside the plan, never a rule, and it sits beside the rough-night check (sleep comes first). Ignore the word while `learning` is set. Sunday plan line: the week's effort in plain words from `week.place` ("about usual", "a big week", "a quieter week"; "a light week" when it was one), no numbers unless he asks, and never a comment on a single session. Never write `fitness/*`, and never set `settings.fitness`.
Other rooms read `training` (never write it): the Larder's "I ate this" opens `training.html#ate=<recipe id>`, which logs one portion here (never in the shared Larder); the Ledger offers a non-Peloton watch workout from `body/<today>` as a suggestion on Workout (never a tick); the Study's "This week" shows days near the food target and average sleep; the Wardrobe uses the `weight/*` trend for its weight and its "worth a fresh measure?" line.
Watch (`body/*`): sleep for the rough-night check and the Sunday plan's average; workouts with no `peloton` field alongside Peloton for the strength/cardio/yoga balance (count a `peloton`-matched one once, as the Peloton class). `restingHr` and `hrv` only as background for "I'm low on energy", never as a diagnosis. The watch's sleep start is falling asleep, not getting into bed: never tick or judge "In bed by 11" from it. Calories out never change food targets. Never write `body/*`.

### `todo`: the Errand Book
Source of truth for personal to-dos.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `tasks/<id>` | `{ id, title, area, priority, status, due, size, notes, order, created, doneAt, someday, snoozeUntil, snoozes, waitingOn, wantsSlot, triage, booked, calEvent, planFor, repeats, place, repeatOf, season, source, from, homeTask, sendHome, movedTo, assignee, assignedFor, assignedBy, assignedAt, doneBy, nextKey }` | `priority` High \| Normal \| Low. `status` todo \| doing \| waiting \| done. `size` minutes. `planFor` "YYYY-MM" (a month) or a Monday date (a week). `booked` `{ start, end }` once on the calendar. `triage` = needs sizing; giving a size clears it. `place` where it gets done (see below). |
| `settings` | `{ areas, homeSend? }` | The room's areas. `homeSend` true shows "Move to Home Projects" (off until one real test errand has been through). |

**Alfred:** read and write. Capture loose to-dos here (title, due, area, priority, size). Set `booked` only after a confirmed booking. Copies one way to Notion Tasks hourly (Notion edits are overwritten).

**`place`: where the errand gets done** (from 30 Dec 2026, PR #206, James asked). Optional short text. Why: so errands at the
same kind of place can be batched into one trip, and a slot can allow for getting there.
- A kind of place when any will do: "post office", "hardware store", "pharmacy", "bank", "library", "grocery store",
  "dry cleaner". The name when it has to be that one: "Home Depot", "Harbor Books". Several that would each work are
  split by commas: "hardware store, Home Depot".
- Never a street address, and never "home", "online" or "phone": an errand not done at a place has no `place`.
- Missing = not placed yet. `""` = James cleared it in the editor: leave it empty. Anything else is a place.
- Written by James (the "Where" box in the edit sheet, which only writes it when he types or clears something) and by
  Alfred. Kept on a repeat's next copy (`nextRepeat` copies it, in the Study and in `alfred-gtasks`). Pocket, the
  chore board and Home Projects don't write it.

**Alfred and `place`:** fill it in when you size an errand, and only when you're sure where it gets done; if in
doubt, leave it out rather than guess. Write it only when the field is missing (never over a place that's there,
whoever wrote it, and never over `""`). If one James typed looks wrong, ask him; don't change it.

**Other writers.** James adds and ticks errands in the Errand Book, on the watch (`alfred-gtasks`) and on his phone's home
screen (Pocket, an Android launcher outside this repo). Treat them all alike: nothing marks a row as coming from Pocket.
- Pocket adds `{ title, area: "", priority: "Normal", status: "todo", triage: true, wantsSlot: true, order, created, due? }`
  with no `id` inside the value (take it from the key). It ticks by setting only `status: "done"`, `doneAt` and
  `wantsSlot: false`, and for a repeat adds the next copy as the Errand Book does (`nextRepeat`). It never edits, snoozes,
  books or deletes. It re-reads a row before ticking and leaves one already done or deleted alone.
- Its writes can arrive hours or days late (offline queue). `created` and `doneAt` say when James tapped; `updated_at`
  says when the row arrived.
- An undated errand with no `planFor` sits in Later, off his home screen, so size and plan it like any other triage task.
- `alfred-gtasks` (watch / Google Tasks ticks) also makes a repeat's next copy, from 16 Dec 2026, through the same
  `nextRepeat` (`supabase/functions/alfred-gtasks/repeat.js`). Before that a watch tick ended the repeat.

- Home Projects (part of salluebs.com, a separate project) has a "Find a time" button on James's house tasks. Since
  28 Dec 2026 a press adds an errand through the `home-projects` edge function (`supabase/functions/home-projects`,
  checked by `shape.js`), which can only touch keys `tasks/home-<Home Projects id>` whose row has `source`
  "home-projects" and `homeTask` = that id. Its row: `{ id: "home-<id>", title, area: "Home", priority, status: "todo",
  size? (else triage: true), due? (a real deadline only), planFor?, notes? (with a link back), wantsSlot: true,
  source: "home-projects", homeTask: <its own task id>, created }`. It never writes `booked`, `calEvent`, `repeats`, or
  any chore-board field, never uses area Chores, and never sends Maggie's tasks. A second press while the errand is open
  changes nothing; once it's done or removed a press adds it afresh. Home Projects reads back only `status`, `booked`
  `{ start, end }` and `doneAt` (plus whether the row is removed), and can close its own errand: "done" sets `status`
  done, `doneAt` and `wantsSlot: false`; "remove" sets `deleted`. Neither touches `booked` or `calEvent`, so a calendar
  block already made stays (Alfred tidies it if James asks). It won't close one James has made repeat.

**How Alfred writes an errand.** Read the row just before writing; change only the fields you mean to and keep the rest;
check `updated_at` hasn't moved since you read it (if it has, read again). Marking a repeat done means adding its next
copy too (same fields as `nextRepeat`). Remove an errand by setting `deleted = true`, never by deleting the row: other
devices hear about `deleted` at once, a missing row only at their next full read.

**Moving an errand to Home Projects** (from 28 Dec 2026). "Move to Home Projects" in an errand's ⋯ menu (hidden until
one real test errand has been through: `settings.homeSend` true shows it, as does opening `todo.html#home-test`). The page
only writes `sendHome` `{ to, at }`: `to` is `{ project: "project-…" }` (picked from the house list), `{ newProject: true }`,
or, for a repeating errand, `{ upkeep: { n, unit, next } }`. Home Projects collects marked errands every five minutes
through the `home-projects` function, which adds `sendHome.collected` (ISO time) as it hands each over, and then answers:
- made: the function sets `movedTo` `{ item, link?, at, late? }` (`item` is Home Projects' task-, project- or upkeep- id)
  and `deleted = true`. The errand has left; it is not done. `late` = James pressed "Keep it here" after Home Projects
  had already collected it (collection wins, so the job is never in both places).
- refused: `sendHome.refused` holds the reason, and the errand stays until James keeps it here or tries again.
Only James's errands go: never Maggie's chores, never a `home-projects` row, never a done one. A booked calendar block
is left alone.

**Alfred and Home Projects errands** (`source` "home-projects"). Treat them like any other errand James added:
size them (giving a size clears `triage`), slot them at the Sunday plan, set `booked` after the booking. James may edit
or tick them in the Errand Book as usual. Never write `source` or `homeTask`, and never add a `tasks/home-*` row
yourself: anything for Home Projects goes through James. Where the errand came from is in `notes` (the link).
Never write `sendHome` or `movedTo`: when an errand belongs in Home Projects, tell James and point him to "Move to Home
Projects". An errand with `sendHome` is on its way: don't plan or slot it. A deleted row with `movedTo` lives in Home
Projects now; don't count it as done or missed.

**Chore board fields** (since 13 Dec 2026). The chore board, a separate household app outside the Study, shares the
Chores-area tasks between James and Maggie, fairly by minutes, and shows them on a kitchen display. It writes these
fields onto each chore task with `status` todo. The Errand Book reads them: it tags
a chore "James" or "Maggie" (only when `assignedFor` matches), can hide Maggie's, and leaves Maggie's out of the
"By month" week totals. Since 18 Dec 2026 James can also hand a chore over in the Errand Book ("Whose chore" in the
edit sheet, or "Take it on myself" / "Hand to Maggie" in the ⋯ menu): it writes `assignee`, `assignedFor` (the task's
own id), `assignedBy` "james" and `assignedAt` the board's way, so the board just sees the new owner; "Let the board
decide" removes those four so the board hands the chore out again. It never writes `doneBy` or `nextKey`. When a repeating task is ticked off in the Study, its next copy is made without these six
fields, so it starts unassigned until the board assigns it.

| Field | Shape | Why / notes |
| --- | --- | --- |
| `assignee` | `"james"` \| `"maggie"` | Whose chore this copy is. Missing = not assigned yet. |
| `assignedFor` | task id | The id of the task copy the assignment was made for. **Trust `assignee` only when `assignedFor` equals the task's own id:** the Errand Book copies a repeating task's fields onto its next copy, so a stale `assignee` can ride along. If they differ, treat the chore as unassigned. |
| `assignedBy`, `assignedAt` | text, ISO time | Who made the assignment and when. `"board"` = the board handed it out; `"james"` = James handed it over himself in the Errand Book, and the board should leave it with that person when it shares out the week. |
| `doneBy` | `"james"` \| `"maggie"` | Who ticked it off on the board. Ticking in the Errand Book still works as before and doesn't set it. |
| `nextKey` | text | The board's own bookkeeping for the next copy. Opaque; never read meaning into it. |

**Alfred and the chore board:** read only. Plan, size and book only chores assigned to James (`assignee` "james" with a
matching `assignedFor`) or not assigned yet. Maggie's chores are never scheduled, sized, nudged or counted against his
errand hours; the Sunday plan may say in one line how many she has open, nothing more. Never write, change or clear any
of these six fields, and never move a chore between them: hand-overs are James's, on the chore board or in the
Errand Book. If he asks you to swap one, tell him where the switch is rather than doing it.

### `podcast`: the Recording Booth

| Key | Shape | Why / notes |
| --- | --- | --- |
| `episodes/<WUFR id>` | `{ number, title, stage, record, publish, publishFirm, aired, songs: [{ title, artist, licence, track? }], doc?, by: "wufr", syncedAt }` | **Written only by the WUFR sync** (the WUFR project, nightly, through the `wufr-sync` edge function; checked by `supabase/functions/wufr-sync/shape.js`). Keyed by the episode's permanent WUFR id, never its number. `stage` plan \| record \| edit \| publish \| out, from the Newsroom's Production Board. `record`, `publish`, `aired` are `YYYY-MM-DD` or null; `publishFirm` true = the release date is committed, false = tentative. `aired` set = released. `songs` are the songs played, with the licence as the Sheet has it (`track` = a licence-log id when known). `doc` a Google Docs/Drive link. The Booth never writes these rows. Before 12 Dec 2026 this key held the Booth's own planning (stage ticks, dates); no rows were ever stored. |
| `prep/<WUFR id>` | `{ slots, uses, takes, jots, cover, checks, summary, links, url, notes, guest, release, length }` | The Booth's own half of an episode (`BOOTH_FIELDS` in `js/wufr.js`), kept apart so the sync never overwrites it. `slots` the running order, `uses` theme/stings/beds, `checks.record` the run sheet's "Ready to record?" ticks, `takes` `{ <slot id>: { done, secs, at } }`, `jots` `[{ id (cue), cue, secs?, text, at }]` notes jotted on recording day, `cover` `{ at, w, h }` (picture in the private bucket `booth` at `<owner id>/covers/<id>`), `url` where it's published. Written only by the Booth. |
| `tracks/<id>` | `{ title, artist, source, licence, version, notes, found, created }` | Licence log; `found: true` = still in the crate. |
| `settings` | `{ checklists, paid, coverFrame }` | `checklists.record` feeds the run sheet; lists for other stages are no longer used (stages live on the Production Board). `coverFrame` tape \| polaroid \| record \| dial \| stamp: the frame every cover is drawn in (tape if unset). |
| `pads/<id>` | `{ name, colour, secs, start, type, size, created }` | One of James's own soundboard clips. `colour` rust \| brass \| green \| teal \| navy \| plum \| rose \| slate; `secs` its length; `start` where the sound begins (the quiet before it is skipped). The audio is in the private Storage bucket `booth` at `<owner id>/<id>`, never in the row. Written only by the Booth. |
| `board` | `{ hide: [house pad ids] }` | House pads James has put away (`js/booth-sounds.js` ids: rimshot, applause, tada, trombone, drumroll, gong, correct, wrong, crickets, whoosh, scratch, boing). |

**Alfred:** read `episodes/*` for each episode's stage and dates. Plan firm writing and recording blocks back from a
committed `publish` (`publishFirm: true`); only pencil in work for a tentative one. Treat an episode as moved on only when
its `stage` says so, and as released only when `aired` is set. Never write `episodes/*` (the WUFR sync is the only writer),
`prep/*`, `pads/*` or `board`, and nothing in the Drive. You may read the pads' names (say, to suggest one for a running
order); never comment on how often he plays them.

### `reading`: the Reading Room

| Key | Shape | Why / notes |
| --- | --- | --- |
| `items/<id>` | `{ kind, title, url, site, minutes, drawer, tags, note, source, savedAt, openedAt, readAt, paywalled, looksSite, shot, rec, sentAt, sentTo, forWho, gotAt, price?, image?, desk, errands, folioSavedAt, readVia }` | `kind` read \| curio. `readVia: "kindle"` when it was finished on the Kindle (`reading-kindle` writes it with `readAt`); `source: "kindle"` for a link added there. `source: "alfred"` for the Saturday find (key `items/alf<YYYYMMDD>`, `note` says why it was picked). Wants & gifts drawer: `forWho`, `gotAt`, `price`. From the feed: `rec` `{ kind: book \| album \| song \| artist \| podcast \| film \| tv \| unsure, ... }`; `sentAt` once suggested. |
| `settings` | `{ drawers, atticDays, archive, sitesAdded, feedAdded, libby }` | Drawers and attic rule (60 days). `libby` `[{ name, key }]`: his Libby cards, so each book gets a borrow link per library (James adds them in the room). |
| `books/<id>` | `{ title, authors, isbn, year, cover, forms, lent, lends, note, readAt?, addedAt, source }` | The Library: books James owns. `forms` says which copies he has: `paper { where: "Office", spot? }`, `nas { cid }` (a NAS ebook he has saved a note or a read tick on, or the paper book it matched; NAS-only books otherwise live in `nas-books` and get a row only when he saves something on one), `kindle { asin }` (bought on his own Amazon account; `asin` may be "" when added by hand). A book can have several. `readAt` (YYYY-MM-DD) when he taps "I've read it". `isbn` is 13 digits or "". `lent` `{ to, at (YYYY-MM-DD), askedAt? }` while a book is out, else null; "It's back" moves it to `lends` `[{ to, at, back }]`. `note` is "What I took from it". `source` scan \| search \| hand \| photo (read from a shelf photo by larder-ai `r_shelf`, ticked by James) \| kindle (from a Kindle list file). James writes these in the room. |
| `records/<id>` | `{ artist, album, year, genres, status, seenLive, aotd?, note, price?, cover?, coverAt?, addedAt, gotAt?, source }` | The records in the Library tab. `status` `own` = in the crate (records he owns); `need` and `someday` = the two drawers of the record cabinet (what he wants: Need for the next record-shop trip, Someday for no hurry). "Got it" sets `status: "own"` and `gotAt` (YYYY-MM-DD). `year` is the original release year or "", `genres` a list of words (Rock, Indie, Psych…), `seenLive` true when he's seen the band. Artists may be written shop-style ("Bowie, David", "Beatles, The"); matching ignores the order. `aotd` is the "Album of the Day" tick carried over from Notion; nothing uses it yet. `cover` is the sleeve art's address (iTunes, 600px), found by the room a few a minute while the Library is open, or picked by James; `coverAt` (YYYY-MM-DD) once it has been looked for, found or not, so it isn't asked again. Each record opens from `reading.html?record=<id>` (the id is the key after `records/`): Pocket, James's phone launcher, links each want this way. `source` hand \| file (a CSV he loaded) \| wants (moved once from Wants & gifts on 28 Dec 2026) \| alfred (copied in by Alfred, e.g. from the old Notion Record Collection). James writes these in the room. |
| `goodreads` | `{ importedAt, books: [{ gid, title, author, isbn, shelf, rating, dateRead, dateAdded }] }` | His Goodreads shelves (`shelf` currently-reading \| to-read \| read), from the library export he loads in the room now and then. Goodreads switched off its shelf feeds, so this is only as fresh as his last export; `importedAt` says how fresh. Goodreads stays where he keeps want-to-read and reading; nothing goes back to it. |
| `nas` | `{ hash }` | SHA-256 of the NAS token for `library-nas`. Set up once; never touch, never the token itself. |
| `nas-books` | `{ syncedAt, base, books: [{ cid, title, authors, isbn, year, series?, seriesIndex?, tags?, added? }] }` | The ebooks in Calibre-Web on James's NAS, sent nightly by `nas/library-sync.sh` through `library-nas` (titles only; files never leave the NAS). `cid` is Calibre's book id; `base` is Calibre-Web's tailnet address, so a book links to its page there. `tags` are Calibre's own (fine-grained; the room folds them into a dozen broad genres), `added` is the date Calibre took the book in. Only `library-nas` writes it. The Library shows them as the "On the NAS" case, joined to a paper book of the same title (that book's `forms.nas.cid` pins the match once saved). |
| `share` | `{ token, since }` | The shared crate: guests open `crate.html?k=<token>` (James shows them a QR code from Share in the Library) and the `records-share` edge function checks the token. James makes, changes ("New link") or removes it (Stop sharing) in the room. Never touch it, and never pass the link on. |
| `requests/<id>` | `{ record, artist, album, name, note, at }` | A guest's request from the shared crate: which record (`records/<record>`), the name they typed and an optional note. Written only by `records-share` (at most 40 waiting); shown above the crate until James ticks it Played, which removes it. |
| `kindle` | `{ hash }` | SHA-256 of the Kindle's token for `reading-kindle` (KOReader's Wallabag sync). Set up once; never touch, never the token itself. |

**Kindle:** KOReader on James's old Kindle syncs the unread shelf through `reading-kindle` (it poses as a Wallabag server). Each sync downloads unread shelf pieces as small text-only EPUBs and sends back the ones he marked finished, which get `readAt`. Pieces read in the room drop off the Kindle at its next sync.

**Library:** the room's third tab (reading.html#library; the address book is #address-book). "You own this" shows on a
Goodreads want-to-read book or a Wants & gifts wish that matches a book on his shelves (ISBN first, then title and
author). Each case can show as spines or as a list; the list browses by author, genre, series, date added or read
(read = `readAt`, or on his Goodreads Read shelf). How each case is shown is kept on the device, not in data. The Kindle
case fills from the add sheet (On paper / On Kindle / Both) or a Kindle list file (JSON, made once from his Amazon
Kindle library; samples and free books left out). Never a count of books read, never a target.

**NAS:** each night a small container on James's NAS reads the Calibre-Web library and posts its list to
`library-nas` (verify_jwt off; it checks the NAS token). The old Kindle reads the books themselves straight from
Calibre-Web's catalogue over home Wi-Fi; nothing about the files passes through Supabase.

**Alfred and the Library:** read `books/*`, `nas-books` and `goodreads` freely: what he owns (paper and ebooks), what he's reading now and wants to read,
his notes. In the morning note, once a loan is 21 days old and `lent.askedAt` is unset, add one quiet line asking how
the borrower is enjoying the book (by its title and their name), then set `lent.askedAt` to today: that one field is
the only thing Alfred writes here. Never ask twice, never chase the book back, never mention it again. Don't add, edit
or remove books, shelves or loans unless James asks ("I lent X to Y" → set `lent`). If he asks whether he owns
something, check the Library before suggesting a purchase or a gift. The Sunday plan may suggest one book he owns
in its text, never as a to-do.

**Records:** the Library's crate and record cabinet (`records/*`) are the one list of records James owns and wants (from
28 Dec 2026; the Notion Record Collection is retired, read it no more). Read them freely: before suggesting a record
to buy or give, check the crate; when he says he wants a record, add a `records/<id>` row with `status: "someday"`
(or `"need"` if he says he needs it, for a shop trip) and `source: "alfred"`, after checking it isn't already there.
Don't move a record to the crate, edit or remove one unless he asks ("I got X" → `status: "own"`, `gotAt`). Record
wishes no longer go in Wants & gifts (a record as a gift for someone else still does). Never a count of records as a
target.

**Shared crate:** guests see only owned records (artist, album, year, genres, sleeve, seen live), never notes, prices,
dates or the cabinet, and can only leave a request. Alfred never reads or mentions guests' names from `requests/*`, never
writes `share` or `requests/*`, and never suggests sharing the link with anyone.

**The Saturday Three** (from 26 Dec 2026, James's yes): each Saturday Alfred suggests two unread pieces from the shelf and
one new find from elsewhere. The new find is the only one he writes: one new `items/alf<YYYYMMDD>` row, `kind: "read"`,
`source: "alfred"`, skipped if its `url` is already in the room. He never edits, ticks or removes a piece.

**Alfred:** no article suggestions in the Sunday plan (the Saturday Three does that); one From-the-feed pick there is fine. Gift ideas come from Wants & gifts. Never counts as to-dos.

### `people`: the Address book (inside the Reading Room)
Names, routes and dates only. **Never message text, never phone numbers.**

| Key | Shape | Why / notes |
| --- | --- | --- |
| `days/<date>` | `{ <name>: { whatsapp, group, sms, calls, callSecs, missed, last } }` | From `people-log` (the phone sends notification titles only). |
| `persons/<id>` | `{ name, aliases, status, notes, from, added }` | `status` Person \| Business \| Ignore. |
| `mailcal/<date>` | `{ <name>: ... }` | Contact from mail and calendar. (shape unknown in detail) |
| `emailmap` | `{ <address>: <name> }` | Joins addresses to people. |
| `settings` | `{ exclude, instagramAt, instagramMe }` | `exclude`: never logged. |
| `token` | `{ hash }` | SHA-256 of the phone's token. Never touch. |

**Alfred:** read the last 7 days at the Sunday plan and update Last in touch on the Keep in touch page. Never ask James whether he got in touch.

### `clubhouse`: the Good Girl Clubhouse (shared with the household)
Mara's training. Keys from `clubhouse.html` / `js/clubhouse.js`; no rows yet at the time of writing.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `ticks/<date>/<slot>` | who ticked a slot (breakfast, walk, after dinner) | |
| `reps/<id>` | a 10-rep counter session | |
| `log/<id>` | a walk log entry (scale and phases in `js/mara.js`) | |
| `post/<id>` | the post's usual time | |
| `days/<date>`, `ledgered/<date>` | day record; marks James's first tick already sent to the Ledger's `mara-games` habit | |
| `settings` | house rules, phase | |

**Alfred:** read for Mara's monthly review. Write only when James asks.

### `garage`: the Garage (shared with the household)
Both cars: the Accord and the Forester. Written from `garage.html`; job lists, intervals and the sums in `js/garage.js`.
Car ids are `accord` and `forester`. Dates `YYYY-MM-DD`, odometer in miles, money in dollars.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `log/<id>` | `{ car, kind: "service" \| "fuel" \| "odo" \| "oil", date, odo, by, note, at }` plus, for a service, `{ jobs: [jobId], where, cost, minder }` (`minder`: the Accord's Maintenance Minder code, e.g. `"B13"`, when one was typed) (`where` blank = DIY); a fill-up, `{ gallons, cost, full }`; an oil top-up, `{ quarts }` | Everything that happened to a car. The highest `odo` is the car's odometer; the past year's readings give miles a day. |
| `intervals/<car>/<job>` | `{ miles, months }` (either may be null) | An interval changed from the default in `js/garage.js`. |
| `snooze/<car>/<job>` | `{ until, by }` | A job put off: hidden from Coming up and the Errand Book until then. Logging the job clears it. |
| `unknown/<car>/<job>` | `{ at }` | "Don't know when it was last done": stops the room asking. Logging the job clears it. |
| `milestones/<car>/<miles>` | `{ car, miles, date, by }` | A round 10,000 passed, stamped in the service book. |
| `cars/<car>` | `{ replaceMonthly, vin, roadside }` | What a replacement would cost a month, for Keep or replace; the VIN, typed in the room, for the recall check link; the roadside assistance number, for the Roadside card's call button. Never copy the VIN or the number anywhere else. |
| `recalls/<car>` | `{ at, items: [{ campaign, component, summary, consequence, remedy, date, parkIt }] }` | NHTSA's recall list for the car's make, model and year, fetched by the page when a week old. Covers every car of that model year, so not all apply. |
| `recall-done/<car>/<campaign>` | `{ date, by }` | A recall ticked done (or not applying to this car). |
| `manual/<car>/<page>` | `{ label, by, at }` | A bookmarked page of the car's owner's manual (`page` is the PDF page). `label` is the chapter it sits in, or blank. |
| `manual-file/<car>` | `{ name, size, count, at, by }` | The car's manual is in the Study: the PDF is in the private Storage bucket `garage` at `<owner id>/manuals/<car>.pdf` (supabase/garage.sql; the owner and household members of `garage` only). `count` is its pages; `at` when it was added or replaced, so each device fetches a new copy. Each device also keeps one in IndexedDB for offline search (`js/manual-file.js`). |

A job is due after its miles or its months since it was last logged, whichever comes first, and "soon" inside
500 miles or 14 days. The Errand Book shows due and soon jobs in a "From the Garage" card (read only; nothing is
written to `todo`).

**Alfred:** mention a recall that isn't ticked once, when it first appears, and suggest the VIN check; never nag about one. Read the due and soon jobs (or ask James to look at the Garage) for the morning note and the Sunday
plan, e.g. "Forester: tyre rotation due; the Accord's oil in about 590 miles." Suggest a slot for a job that needs
a garage visit. May write a `log/<id>` with `kind: "odo"` when James tells him a mileage, with `by: "Alfred"`.
Bookmarks (`manual/*`) say which pages James or Maggie found useful; when he asks how to do something on a car, he can be pointed to the car's page in the Garage to search its manual. Alfred can't read the manual itself. Warning lights, roadside steps and the Minder codes are words in `js/car-help.js`, not data.
Never edit or delete other rows: this room is shared with Maggie.

### `wardrobe`: the Wardrobe

| Key | Shape | Why / notes |
| --- | --- | --- |
| `pieces/<id>` | `{ name, category, colour, pattern, fabric, formality, styles, seasons, size, care, verdict, fitCheck, wears, pairs_with, photo, notes, no, ... }` | The rail. Photos in the private `wardrobe` Storage bucket, not here. |
| `outfits/<date>` | `{ outfits, style, level, note, at, cost, cap, spent }` | Claude's outfit suggestions. Each of `outfits` is `{ name, piece_ids, why, missing, check?, rated?, lookId?, boarded? }`; `boarded: true` once he put it on the dressing board. For the variety rule the first outfit always counts as seen; another counts only if rated 👍, boarded or worn. |
| `looks/<id>` | saved dressing-board looks | |
| `occasions/<id>` | `{ label, kind, date, end, level, levels, note, plan, planned, packed }` | Events and packing. Dress level only; work stays out. |
| `tailoring/<id>` | `{ pieceId, alteration, cost, status, created }` | |
| `buy/<id>` | `{ item, why, priority, budget, when, where, link, found, done, created }` | The buying plan. Clothing wishes go here. |
| `measures/<date>` | `{ chest, waist, hips, inseam, neck, sleeve, weight }` | Monthly measurements. |
| `fit`, `style` | latest fit summary / style brief from Claude | |
| `errands` | `{ <tailoring id>: <todo task id> }` | Joins tailoring jobs to Errand Book tasks. |
| `settings` | `{ location, profile, sizes, sizesMine, remeasureDays, targetWeight, targetNote, photoRound }` | `photoRound` `{ started, cat, skipped: [ids], finished? }`: a round of retaking every photo. A piece is done when its `photo` (the time the photo was taken) is newer than `started`. Each piece in the round can get a fit verdict too: it sets `verdict` and `fitCheck` `{ date, weight, verdict, advice: "", via: "photo round" }`. |

**Variety rule** (`js/wardrobe-variety.js`, the same one the morning note follows): a piece is "seen" on a day it
was worn (`wears`) or suggested (see `outfits/<date>` above, and the morning note's outfit). Shirts and tops rest 7
days, knitwear, blazers, jackets and suits 4, trousers and jeans 3. A top-and-trousers pairing waits 14 days.
**Everything gets a turn** (James, 29 Dec 2026: he wants to wear everything he owns): every outfit includes at least
one piece whose turn it is, never-seen first, then whatever has waited longest, looking back through every stored
`outfits/<date>`, morning-note outfit and wear (`turnQueue`). Shoes, belts and coats seen in the last two days take a
turn with another if the weather allows; ties and accessories may repeat. Some pieces wait for their moment instead
(`waitsForMoment`): suits, ties, activewear, swimwear, anything Formal, sports jerseys, pieces tagged only game day /
formal / occasion / active, and coats, jackets, knitwear, shorts and shoes out of season (T-shirts, shirts and polos
are never out of season). **Casual is the default dress level every day**, weekdays included; "On camera today" on
Today asks for a collar or a decent jumper on top (a jumper over a band T-shirt now and then is fine).

**Alfred:** check occasions when an event or trip is coming; nudge packing and tailoring pick-ups.

### `journal`: the Journal (inside the Writing Desk, `desk.html#journal`)

James's diary, encrypted in the browser before anything is saved (`js/journal-core.js`, `js/journal.js`). A random
journal key encrypts each entry (AES-GCM, fresh IV per save); that key is stored only wrapped by the passphrase
(PBKDF2-SHA-256, 600,000 rounds) and by the printed recovery code. Neither the passphrase, the code nor the key is
ever stored, synced or sent. Its own app (not keys under `desk`), so the Desk's Notion mirror and Alfred's Sunday
read of the Desk never touch it. Private, not in `SHARED_APPS`; in `DATA_APPS`, so backups carry the ciphertext.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `entries/<id>` | `{ date, updated, v, iv, ct, epk? }` | One entry (several a day allowed; a one-line day is an entry too). `ct` is AES-GCM ciphertext (base64) of `{ title, text, tags, place, prompt, weather: { temp, sky }, day: { events: [{ time, title }], ticks }, photos: [{ id, w, h }], oneLine, shared, sharedAt, created, importedFrom? }`, bound to the id and date. Only `date` and `updated` are readable. An entry written while the journal was locked also carries `epk` (its one-off public key) until the next unlock re-seals it under the journal key. |
| `keys` | `{ v, kdf, wrapped: { salt, iterations, iv, ct }, recovery: { salt, iterations, iv, ct }, drop: { pub, iv, ct } }` | The journal key, wrapped twice: by the passphrase and by the recovery code. No passphrase, no hash of it. `drop` lets James write without the passphrase: `pub` is a readable P-256 public key, `iv`/`ct` its private half sealed under the journal key. A locked entry's AES key comes from ECDH between a one-off key pair and `pub` (then HKDF), so only an unlocked journal can open it. A new code replaces `recovery`; a new passphrase replaces `wrapped`. |
| `shared/<id>` | `{ date, title?, text, sharedAt }` | A readable copy of an entry James chose to share (off by default). Kept in step while he edits it; unsharing or deleting the entry deletes it. Never photos. |
| `ticked/<date>` | `{ day, at }` | Marks that an entry ticked the Ledger's `journal` habit for that day, so an untick sticks. |
| `settings` | `{ lockMinutes, bookOffered }` | Minutes untouched before it locks (default 5); the year the December "Print this year" card was last offered and taken up or put aside. Nothing personal. |

Photos (listed inside an entry's ciphertext) live in the private Storage bucket `journal` (`supabase/journal.sql`):
`<owner id>/<photo id>-f` (about 1600 px) and `-t` (400 px), each the IV plus AES-GCM ciphertext, sealed in the
browser after the picture is redrawn (which drops its location and camera details). Each device keeps the sealed
files in Cache Storage (`alfred-journal-photos`) and queues uploads while offline. The Notion backup doesn't copy
them; from 21 Dec 2026 the NAS keeps a weekly copy, still sealed (`nas/photo-backup.sh`, see `alfred` `photos/backup`),
and Settings → Check a backup opens picked NAS copies with the key on the device as a trial restore (writes nothing). `title` is the entry's optional headline ("" for none); an imported entry whose words began "# Headline" shows that line as its headline, and it is saved that way the next time the entry is edited. `importedFrom` is the old journal app's entry id,
kept so the import never brings the same entry in twice; the import runs on James's device from the app's JSON
export (text, dates, tags, places, weather and photos; no video or audio).

The day's strip inside each entry is filled on the device from `alfred` `calendar/<date>` (James's own events only;
Alfred's ◆ blocks are left out, and the work calendar is never in `calendar/*`), the Ledger's ticks that day, and
Open-Meteo's current weather for the Wardrobe's town. Prompts come from `JOURNAL_PROMPTS` in `js/whimsy-data.js`
and are never sent anywhere. Search, On this day and the month calendar run on decrypted entries in memory only.

**Alfred:** the journal is closed to him. `entries/*` and `keys` are ciphertext: never read, copy, summarise or try
to open them, never ask for or keep the passphrase or the recovery code, and don't count entries as a signal of mood
or effort. He may read `shared/*` when James has shared an entry, and the Ledger's `journal` tick as before. The only
nudge to write is the 10 pm reminder tap James asked for (`study` `reminders/*`, 29 Dec 2026); Alfred adds none of his
own and says nothing about a day without an entry.

### `study`: Alfred's Study

| Key | Shape | Why / notes |
| --- | --- | --- |
| `notes` | `{ name, rules, fallback, publish }` | Today's note and greeting (`js/study.js`). |
| `whimsy` | `{ doors, ... }` | Touches switches (WHIMSY.md). |
| `breather/day/<date>` | `{ seen: [{ errand, wonder, kind, at }], notToday? }` | The Breather (`index.html#breather`, `js/breather.js`): what it showed that day, so no errand or wonder comes round again within 14 days and the treat stays weekly. Written by the page only; rows older than 30 days are cleared by the page. `wonder` is a `WONDERS` id or `curio:<reading item id>`. Nothing records whether James went. |
| `breather/taps/<date>` | `{ taps: [{ window, at, minutes }] }` | Written only by the `breather` function when it taps, so each window taps once a day. Kept apart from the page's `breather/day` row so the two never overwrite each other. Cleared by the function after 30 days. |
| `breather/settings` | `{ windows?: [{ from, to }], minMinutes? }` | Optional. When to look for a gap (default 11:15–12:30 and 14:30–15:45 New York time) and the least free time worth a tap (default 10). James's to set; no screen for it yet. |
| `alfred` | `{ chatUrl?, asked? }` | Retired with the Alfred page (22 Dec 2026): nothing reads it now. Left in place; never write it. |
| `reminders/settings` | `{ meditate?: { at?, off? }, "meditate-pm"?: { at?, off? }, write?: { at?, off? }, journal?: { at?, off? } }` | Optional. Moves a daily reminder (`at`, `"HH:MM"` New York time) or switches it off. Defaults: meditate 06:30 and meditate-pm 17:30 (20 minutes each; the afternoon one taps even when Meditate is ticked), write 08:00 (opens Start on the Desk; none once Write is ticked), journal 22:00 (`supabase/functions/alfred-remind/remind.js`). James's to set; Alfred may write it only when James asks to move or stop a reminder. No screen for it yet. |
| `reminders/taps/<date>` | `{ taps: [{ id, at }] }` | Written only by the `alfred-remind` function when it taps, so each reminder taps once a day. Cleared after 30 days. Says nothing about whether James did it; never read it as a miss. |
| `push/<device>` | `{ endpoint, keys: { p256dh, auth }, ua, at, kinds: { breather?, morning?, heard?, reminders? } }` | One per device that takes taps (`js/push.js`), written by the page when one of its switches is turned on (`breather`: the Breather page; `morning`: the morning note sheet; `heard`: the From your watch sheet; `reminders`: the second switch in the morning note sheet), removed when every kind is off or the push service says the device has gone. Read by the server's `sendPush`. Never touch. |

**The Today card** (`index.html`, `js/today.js`, from 23 Dec 2026) keeps no rows. It reads `alfred` `calendar/<today>`
and `calendar/<tomorrow>`, the Errand Book's `tasks/*` and the Wardrobe's `settings.location`, and fetches the weather
from Open-Meteo (kept on the device as `alfred:console:wx`, shared with the console). It shows the weather, the rest of
today's calendar, errands due, overdue or booked today that today's calendar doesn't already carry (never Maggie's
chores, never waiting ones), and tomorrow's first block. No model call, so it works whether or not Alfred has written
anything that day.

### `wend`: the Isle of Wend

| Key | Shape | Why / notes |
| --- | --- | --- |
| `years/<NNNN>` | `{ year, title, era, date, body, dispatch, historian, places, state, weather, omens }` | Read-only copies of the island's chronicle, made by a trigger in `supabase/wend.sql`. Change the island through its own page and the `island` schema, never these rows. |

**Alfred:** read for the morning note's daily "Washed up from Wend" line.

### `music`: listening history (no room of its own)
What James actually played, for the rooms that can use it: the Bureau's Sunday edition first, and later Alfred's Finds
and the Library, one at a time as James asks (agreed 1 Jan 2027). No page opens this app, so it never fills a device's
local copy. It is in `DATA_APPS` only so Export backup keeps it. ListenBrainz records his Spotify plays once Spotify is
connected there (Spotify makes him reconnect every six months); older years come once from Spotify's own "Extended
streaming history" export through `scripts/import-spotify-history.js`, which keeps only time, artist, track and album
(never IP addresses or devices) and counts a play at 30 seconds or more. Records played on the turntable are not here.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `plays/<date>` | `{ date, plays: [{ at, artist, track, album? }], source: "listenbrainz" \| "spotify", at }` | One New York day, plays oldest first (`at` when the song started, ISO). Kept for about 400 days; older rows are soft-deleted by the `listening` function once their month is summarised. A day with no row is unknown, not silence. |
| `months/<YYYY-MM>` | `{ month, plays, days, artists: { <name>: plays }, albums: [{ name, artist, plays }], tracks: [{ name, artist, plays }], at }` | A month in figures, every month on record. `artists` is complete; `albums` and `tracks` keep the top 100. `days` = days with at least one play. Months inside the kept window are rebuilt from the day rows. |
| `index/artists` | `{ artists: [{ name, first, last, plays }], at }` | Every artist's first and last recorded month and total plays, for "first recorded play" and "back after a long absence". Names are matched loosely (case, a leading "The", punctuation). |
| `sync/last` | `{ ran_at, user, through, added, error }` | The nightly run's status. `error` names what failed (a wrong username, ListenBrainz down). |
| `settings` | `{ listenbrainz, spotifyUntil? }` | The ListenBrainz username, and the time Spotify's export stops: plays before it come only from the export, so the two never count the same play twice. Written by Alfred on James's word (the username) and after an import (`spotifyUntil`). Never in this repo. |

**Alfred:** read for the Bureau's weekly edition and, once James says yes to each, for Alfred's Finds and the Library.
Say "first recorded play" and "not streamed", never "first ever" or "not played": the copy starts when the records do
and never sees vinyl. Never a count as a target, a streak or a score, and no comment on how much he listens. Never write
`plays/*`, `months/*`, `index/artists` or `sync/last` (the function and the import are the only writers). If
`sync/last.error` says the Spotify connection has lapsed on ListenBrainz, tell James once; he reconnects it there.

### `alfred`: Alfred's own rows

| Key | Shape | Why / notes |
| --- | --- | --- |
| `followups/<id>` | `{ what, why, checkOn, status, nudges, lastNudged, weekly, created, by, settled, settledAt, settledBy, settledNote }` | Things to ask James about later. `status` open \| done \| dropped. The morning note in the Study (`index.html#morning`) shows due ones with Done / Drop / In 3 days, and write the same patch with `settledBy: "study"` (done/dropped: `status`, `settledAt`; in 3 days: `status: "open"`, `checkOn` three days on). |
| `outbox/<date>` | `{ subject, preheader, greeting, sections, signoff?, sentAt, error, pushedAt? }` | The morning note. It is not emailed (from 21 Dec 2026, James's call: the Study has it): `alfred-mail` posts it and writes `sentAt` (posted); older rows also carry `resendId` from the email days. On the same call it taps every device whose `study` `push/<device>` takes `morning` (title "The morning note", the `preheader` as its words, so keep that one short sentence) and writes `pushedAt` when one went; the tap opens the note in the Study (`index.html#morning?d=<date>`), which shows the greeting, sections and sign-off. `sections` is `[{ heading, items, pieces?, swap? }]`: the Outfit section carries `pieces` (the `wardrobe` piece ids of the day's outfit) and `swap` (ids for a change of clothes later, e.g. a chore or the evening). The Wardrobe shows them as "This morning's note", counts `pieces` as seen for the variety rule, and the note in the Study adds a "See the pieces" link. Any section may also carry `link: { href, label }`, shown as a link under it (https addresses only; anything else is dropped); the WUFR writing section uses it to open that day's worksheet in Drive, where the writing happens. |
| `calendar/<date>` | `{ day, events: [{ id, rid, title, start, end, allDay, alfred, game? }], at }` | James's own primary-calendar events, yesterday to two weeks ahead, checked every 5 minutes by `alfred-gtasks` and rewritten only when that day's events change (from Jan 2027, to keep Supabase's logs under the free plan), so `at` is when the day last changed, not when it was last checked; plus Dolphins and Cornell hockey games from the shared "James + Maggie are BUSY" calendar (`game: true`; all are James's; nothing else from that calendar is copied; Cornell hockey shows the `dolphins` game-day pose on the tile until it has its own). Days older than 14 are cleared. |
| `launcher` | `{ pose, line, date, updatedAt, validUntil?, moments?: [{ from, to, pose, line }] }` | Which pose Alfred is in today, read by the Alfred tile on James's phone home screen (Pocket, the Android launcher outside this repo). The Alfred page that also read it was retired on 22 Dec 2026; a tap on the tile now opens the Study or Claude, set in the launcher. `pose` is one of `planning`, `standby`, `tea`, `leave`, `well-done`, `off-duty`, `walk`, `umbrella`, `writing`, `piano`, `reading`, `dolphins`, `armchair`, `workout`, `tinkering`, `meeting`, `writing-club`, `chores`, `texts`, `mara-games`, `podcast`, `bedtime`; anything else shows as `standby`. The tile plays its own GIF of that name (James supplies the GIFs to the launcher) and shows no text; `line` (short, one sentence) is kept but nothing shows it now. `pose`, `date` (the New York day it's for) and `updatedAt` are required, or the launcher treats the row as missing. Leave `validUntil` out: the row is then good until 4 am New York the next day (if ever set, it's UTC). `moments` are two-digit `HH:MM`–`HH:MM` New York times in that day when another pose shows: `to` after `from`, never crossing midnight, no `24:00`, no overlaps; one it can't read is skipped. From midnight to 4 am only the main `pose` counts, so a late-evening rewrite with `pose: "off-duty"` (same `date`) keeps him asleep. The launcher also wants the row saved within the last 28 hours (server `updated_at`) and reads it at most every 15 minutes. One row, overwritten. **Written every 5 minutes by `alfred-gtasks`** (from 19 Dec, James's go) from today's `calendar/<date>`, today's Family-calendar meals (read live, never copied into `calendar/*`: a meal out, with a place set or "at …"/"out" in the title, gets `leave` from half an hour before; a meal at home changes nothing) and the week's `shutdown` `plans/<Monday>` meetings (times only), using `supabase/functions/alfred-gtasks/pose.js`: `moments` cover the whole day (00:00–23:59) with the resting pose by the clock underneath, the pose now in `pose`, written only when something changed or the row is 20 hours old. Read-only for the launcher, through its existing sign-in; when the row is missing, stale or can't be read the tile shows the Study's bell. Nothing comes back. |
| `gtasks/state` | `{ map, lastSync, lastError, lastErrorAt, calendar, launcher, familyCalendar?, errandsList, ideasList, groceriesList, connectedAt, defaultSince }` | Google Tasks sync state. Never edit by hand. Saved when anything in it changes and otherwise once an hour (from Jan 2027), so `lastSync` can be up to an hour behind the last run: older than about 90 minutes means the sync has stopped. `familyCalendar` is the Family calendar's id (kept here because the repo is public), set once with James's OK so the tile can see Family meals. `busyCalendar` is the shared "James + Maggie are BUSY" calendar's id, kept here for the same reason, set once with James's OK so Dolphins and Cornell hockey games reach `calendar/<date>`. |
| `watch/token` | `{ hash, created }` | Never touch. |
| `heard/<id>` | `{ text, at, by: "watch", status, claimedAt?, filedAt?, reply?, say?, items?: [{ room, what, undo?, undone?, said? }], ask?: { text, change, until, state, answeredAt? }, trouble? }` | One thing James said to Alfred on his watch. `alfred-heard` saves it (`status: "waiting"`) before it wakes Alfred. `status` waiting \| filing (Alfred has claimed it) \| filed. `reply` is Alfred's short answer, shown on the watch and in the push. `items`: one per thing he did, `room` and `what` in plain words. `say: true` shows `reply` on the card even when there are items. `trouble`: why Alfred couldn't be woken. `undone` and `said` are written when James takes an item back: by the page when he taps Undo there, by `alfred-heard` when he taps it on the watch or says "undo that". `ask`: a calendar change that needs his yes (below). Cleared after 30 days. `undo` is described below. |
| `watch/app` | `{ hash, created }` | SHA-256 of the paired watch's token (made on the watch, never stored here). Written by the page when James says yes to a pairing. Never touch. |
| `watch/pairing` | `{ until, hash? }` | "Pair a watch" is open in the Study until `until` (ten minutes); `hash` once a watch has knocked. Never touch. |
| `ministry/token` | `{ hash, created }` | SHA-256 of the Ministry game's token for `duty-roster` (the token lives only in the game). Set up once. Deleting it switches the roster off. Never touch. |
| `photos/token` | `{ hash, created }` | SHA-256 of the NAS photo token for `photo-backup` (the token lives only on the NAS). Set up once. Never touch. |
| `photos/backup` | `{ at, files, bytes, copied, kept, problems }` | How the last weekly photo copy to the NAS went (from 21 Dec 2026), written by `photo-backup` when `nas/photo-backup.sh` reports. `at` ISO time; `files`/`bytes` what the four buckets hold; `copied` fetched this run (new, changed or damaged); `kept` copies on the NAS of files since gone from the Study (never deleted); `problems` files it couldn't fetch or that didn't match. Numbers only. |
| `data/token` | `{ hash, created }` | SHA-256 of the NAS data token for `data-backup` (the token lives only on the NAS). Set up once. Never touch. |
| `data/backup` | `{ at, tables, rows, bytes, kept, problems }` | How last night's copy of the Study's data to the NAS went (from Jan 2027), written by `data-backup` when `nas/data-backup.sh` reports. `at` ISO time; `tables`/`rows` what was copied (every table the copy takes, deleted rows too); `bytes` the night's packed file; `kept` nights on the NAS (the newest 30); `problems` tables or steps that failed. Numbers only. |
| `house` | `{ projects: [{ id, title, status, due, target, safety, for, every }], at, by: "home-projects" }` | **Home Projects' short copy of the house list** (from 28 Dec 2026, James's call: Home Projects is the only house list; it replaces Notion House Projects once the two are compared). Written only by the `home-projects` edge function, nightly and on Sunday afternoons; each send replaces the whole row, and an empty send is refused. `id` Home Projects' own id; `status` as Home Projects words it; `due` a real deadline, `target` a hoped-for date, each "YYYY-MM-DD", "YYYY-MM" or null; `safety` true = a safety job; `for` james \| maggie \| both \| null; `every` `{ n, unit: week\|month\|year }` for upkeep that repeats, else null. `at` when it last arrived. No notes, costs or contractors (those stay in Home Projects). |

**The house list** (`house`): read it for the Sunday plan's Home section to suggest house jobs (James's or "both", never
Maggie's alone), safety jobs first. If `at` is more than three days old, say in one line that the copy looks stale rather
than planning from it. Never write it; changes are made in Home Projects. When James mentions something (or adds an
errand) that belongs in Home Projects, tell him so he can reconcile it there.

**Undo steps** (`heard/<id>` `items[].undo`, read by `supabase/functions/alfred-heard/undo.js`, which the page and the function share): how to take back exactly what Alfred added, listed in the
order he did it. Each names the room's `app` and `key`:
- `{ do: "row", app, key }`: he made this row; Undo removes it.
- `{ do: "entry", app, key, list, id }`: he added an object with this `id` to the array `list` (a food entry).
- `{ do: "value", app, key, list, value }`: he added this plain value to the array `list` (a date in a piece's `wears`).
- `{ do: "field", app, key, path: [..], now, was? }`: he set the field at `path` to `now`; `was` is what it held before
  (leave `was` out if it wasn't there). If the field no longer holds `now`, Undo leaves James's version alone.

Undo reaches only the rooms (never `alfred`, `journal` or plumbing). An item with nothing to take back has no `undo`.

**A change that needs his yes** (`heard/<id>` `ask`): Alfred writes `{ text, change, until, state: "open" }` with
`status: "filed"`. `text` is the exact change in plain words with days and times, the only thing James sees; `change` is
the same thing precisely enough to carry out without guessing (calendar, event id, what it was, what it becomes); `until`
an ISO time, at most twelve hours on. The watch and the Study then offer Yes and No. `alfred-heard` records the tap:
`state` "no", or "yes" with `answeredAt` and `status: "waiting"`, which wakes Alfred. Alfred makes that change and nothing
else, and sets `state: "done"`. Only `alfred-heard` ever writes "yes" or "no": Alfred never does, and a spoken "yes" is
not one. If Alfred can't be woken the question goes back to "open".

**Alfred and `heard/*`:** what James says to his watch is him asking in the chat (his word, 24 Dec 2026), so a spoken
sentence is the "when James asks" that the rooms' own lines need, for that sentence only. His approval rules still hold:
calendar changes are proposed (as `ask`) and made only on his tapped yes, nobody is ever contacted. "Undo that" is
`select public.alfred_heard_undo('heard/<id>')` (add `'{1}'` for only the item at that position, from 0); a correction ("make
it two slices") undoes that item and files it again right. Claim a row (`waiting` to `filing`) before acting so nothing is filed
twice; write `items` with `undo`, `reply`, `filedAt` and `status: "filed"` in one update; then
`select public.alfred_heard_tap('heard/<id>')`. If a part fits nowhere, it goes to the Errand Book word for word.

**Alfred:** writes `followups/*`, `outbox/*` and `heard/*` (as above; the Study also settles a follow-up when James answers it there). Reads `calendar/*`, `gtasks/state`, `photos/backup` and `data/backup` only.
In the Sunday plan, if `photos/backup` is missing, its `at` is more than 15 days old, or `problems` is above 0, say so in one line under Home
(the NAS copy needs a look; the README has the steps). Otherwise say nothing about it. Never write `photos/*`.
Likewise for the nightly data copy: if `data/backup` is missing (once it's switched on), its `at` is more than 2 days old,
or `problems` is above 0, say so in one line under Home. Otherwise say nothing. Never write `data/*`, never open a night's
file for its contents (Pocket's `here_items` is in it, sealed: Alfred never reads it there either), and never restore one
without James's go.
Doesn't write `launcher` by hand: the calendar sync keeps it (see above). To change how Alfred's day is posed, change `pose.js`
(a PR). The rules it follows: a resting pose and line for the day, and `moments` for
that day's calendar items (writing, Walk Mara, piano, workouts, meetings, Writing Club, chores, texts and calls, Mara games,
podcast, bedtime, a Dolphins game, an umbrella for a wet-night drive). Lines are in his voice, short and dry: never about phone
or TV time, never a score or a miss, never anything about work beyond "Your next engagement, sir." The launcher only reads it.

### `here`: HERE, the place memory in Pocket (not a room)

HERE is an app inside Pocket, James's Android launcher (repo `casio-launcher`, outside this one). It remembers places
through moments he chooses to keep: a note, a photo, a sound, a Wikipedia story. It keeps no trail: a place is saved only
when he keeps something there, and it looks at his location only while it is open. Agreed with James on 1 Jan 2027;
**planned, not built yet**: the rows appear once Pocket has its own sync working, and Pocket will say when they are live.
Until then there is nothing to read. Not in `DATA_APPS`: HERE keeps its own export.

| Key | Shape | Why / notes |
| --- | --- | --- |
| `places/<id>` | `{ name, kind, nextTime, since?, spot: { lat, lon } }` | A place he has saved. `name` as HERE shows it. `kind` is HERE's plain word ("record store", "place to eat", "hardware store", "other place"). `nextTime` is his own "Next time" line, `""` if none. `since` YYYY-MM-DD, missing when HERE doesn't know it. `spot` is where the place is (James, 1 Jan 2027: positions may be useful). |
| `moments/<id>` | `{ place, day, note, story?: { title, url }, photos, sounds }` | Something he kept at a place (`place` is the place id). `day` YYYY-MM-DD. `note` his text or `""`. `story` is `{ title, url }` for a Wikipedia story, or `{ title }` alone from another source. `photos` and `sounds` are counts only; the files stay on the phone. |
| `notHere/<errand id>` | `{ task, place, day }` | He chose "Not here" on an errand HERE showed him. `task` is the `todo` key of the copy he was looking at (for a repeat, follow it to the open copy). `place` is where he was, by name (`""` only when HERE has no name). Only "Not here"s from when the sync began. "Bring back" in HERE takes back every one at that spot. |

HERE holds nothing back from Alfred (James, 1 Jan 2027): places at or near home, health-care places and places named by a
street address come like any other, with their moments. Never here: photos or sound files, Immich anything.
**Taken back** = `deleted = true` and an empty value: forget it. Never keep a copy of its words anywhere else (memory,
Notion, plans).

**Leave alone: `here_items`**, a separate table in the same Supabase project that HERE uses to sync its two apps (see
"Outside `app_data`"). It holds map positions. Never read or write it, even if a connection can open it.

**Alfred:** read only, never write.
- **Next time:** when a meal out or a booking is at a saved place, the morning note may repeat his `nextTime` line, as his
  own words.
- **Writing seeds:** now and then (at most one a week) the Sunday plan may offer one moment with a `note` as an idea for
  ILKWIM or WUFR. An offer, never a task.
- **Errand places:** when filling an errand's `place`, use a saved place's `name` if that is where it gets done, so HERE
  matches it. A `notHere` row: ask James whether that errand's place is wrong; never change a `place` that is set (see `todo`).
- **Positions** (`spot`): to group errands near a place he is already booked at, to work out rough travel times (checked
  with James before planning on them), and to tell apart two branches with the same name. Never copy a position into this
  repo (it is public), a calendar event, a note or memory.
- Never count visits, compare places, score anything, or treat a moment as proof that something happened or didn't.
  Don't repeat a note anywhere outside James's own plan and morning note.

### `phone`, `notion`: plumbing (never touch)

- `phone` / `token`: SHA-256 of the phone helpers' token (`phone-log`).
- `notion` / `todo/<id>`, `desk/<id>` (`{ pageId }`) and `state`: `alfred-notion`'s bookkeeping for the one-way copies and the weekly backup.

## Outside `app_data`

- `island` schema (`supabase/wend.sql`): the Isle of Wend's world, chronicle and omens.
- `household_members`, `allowed_users`, `signup_passes` (`supabase/larder.sql`, `supabase/allow-list.sql`): who can get in.
- `ai_usage` (`supabase/larder.sql`): every paid Claude call and the monthly cap.
- Storage bucket `wardrobe`: piece photos.
- Storage bucket `garage` (`supabase/garage.sql`): the cars' owner's manuals (see `garage` `manual-file/<car>`).
- The files in `journal`, `wardrobe`, `booth` and `garage` (owner's folders) are copied weekly to James's NAS by
  `nas/photo-backup.sh` through `supabase/functions/photo-backup` (read-only: it lists and hands out two-minute download
  links, never uploads or removes). The NAS never deletes a copy. See `alfred` `photos/backup`.
- Every table above, plus `app_data` whole (deleted rows too), `here_items` (Pocket's, copied sealed and never opened
  by Alfred), `chore_board_people`, `chore_board_keys` (key hashes only) and the sign-in ids and addresses, are copied
  to James's NAS **every night** by `nas/data-backup.sh` through `supabase/functions/data-backup` (read-only, through the
  service-only functions in `supabase/data-backup.sql`). The newest 30 nights are kept. Not copied: the vault, cron jobs,
  Storage (the weekly photo copy has it) and auth beyond ids and addresses. `nas/data-restore.sh` brings a night back;
  `nas/data-restore-trial.sh` tries it in a throwaway database. See `alfred` `data/backup`.
- Storage bucket `journal` (`supabase/journal.sql`): the Journal's photos, ciphertext only (see `journal`).
- Storage bucket `booth` (`supabase/booth.sql`): the Booth's soundboard clips and episode cover pictures, owner only (see `podcast` `pads/*`, `episodes/*` `cover`).
- `here_items` (HERE in Pocket, not this repo; planned): HERE syncs its two apps through it, map positions included. Not Alfred's: never read or write it (the nightly data copy carries it sealed, below).
- Vault secrets `alfred_wufr_drive_refresh` and `alfred_wufr_drive_account`: the sign-in and address of the Google account
  James linked for WUFR alone (`wufr-pitch`; Drive, create-only in code), separate from the Tasks and watch sign-ins.
- Reading Room offline copies live in each device's Cache Storage, never in Supabase.
- The **duty roster** (`supabase/functions/duty-roster`, from 1 Jan 2027) is read by the Ministry of Public Works game,
  James's own project outside this repo. It stores nothing: each ask builds this week's roster from `alfred`
  `calendar/<date>` ("◆ Workout: …" and "◆ Walk Mara" blocks only), `training` `workouts/*` and `body/<date>` workouts,
  and `ledger` `days/<date>` (`rest`, `done.workout`). It sends times, types, the strength area from the title,
  status (planned, done, partly, rest, unknown) and exercise names; never weights, tiers, heart rate, food, sleep,
  steps, or any other event or title. Token: `alfred` `ministry/token`. **Alfred:** keep naming the area on every
  strength block ("◆ Workout: strength (legs)"), since the game reads it; never report or ask about the game's story.
