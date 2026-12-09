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

### The Training Room as a fitness centre: food, energy, sleep and weight (replacing MyFitnessPal)
- Status: building in four PRs (approved by James 9 Dec 2026). 1 Today and Food tabs: PR #114 (merged). 2 Withings scale
  (with a display-only "real burn" from intake and the weight trend): PR #115. 3 Watch and sleep via the Google Health API: PR #118.
  4 Joins to the other rooms (Larder "I ate this", Ledger, Study, Wardrobe). Moves to Done with the last one.
- Decided at build time (James, 9 Dec 2026): targets are four numbers he types (no suggested split), dated so old
  days keep theirs; no vitamins. Added: what's left with Larder recipes that fit, quick calories, combos, a portion
  slider, label photos, a menu check, per-portion figures for Larder recipes, estimates that lean high and ask
  about oil or sauce, and an "Add food" home-screen shortcut.
- Why: James uses MyFitnessPal almost only for daily calorie and macro targets and wants to cancel it. Packaged food
  is easy; restaurant meals and food that didn't come from a box are the hard part. He also wants what his watch knows
  (calories burned, sleep) and his Withings scale in the same place, so the Training Room becomes one fitness centre
  rather than a Peloton log, and so the pieces can explain each other (a weight change after a stretch of low
  calories; a low-energy week next to short nights or under-eating).
- What, in the Training Room (no new room):
  - **Today tab (new, first):** one card per part of the day's body: food in against targets, calories out from the
    watch, last night's sleep, the day's workout and the latest weigh-in. Plain figures and quiet bars. Over or under is neutral: nothing
    turns red, no score, no streak (WHIMSY.md, CLAUDE.md style).
  - **Food tab:**
    - Add by barcode: scan with the camera; look up Open Food Facts (free, no key). Pick the portion.
    - Add by photo or plain words ("chicken burrito bowl, no sour cream"). Order of trust: (1) a chain's published
      nutrition when the entry names one; (2) USDA FoodData Central for fresh and whole foods (free key, kept as a
      Supabase secret); (3) otherwise a sensible Claude estimate, marked **soft** ("≈" on the entry and in the day's
      totals). Chains are rare for James, so most restaurant meals land in (2) or (3). Correcting a figure clears "≈".
    - Same as before: a repeat button on any past entry, and a short "usual" list (most-logged meals) at the top of
      Add, so a regular breakfast is one tap.
    - Photo and words go through `larder-ai` (new `f_*` actions) so the cost lands in the same `ai_usage` budget and
      monthly cap. Barcode and USDA lookups cost nothing.
  - **Sleep tab:** nights from the watch (asleep, awake, the stages it gives), a 14-night strip and a weekly average.
    The watch's start time is sleep onset, not getting into bed, so it never ticks or checks the Ledger's "In bed by
    11"; it may sit beside the phone-charger evidence as a second hint only.
  - **Log, Lifts, Rides** stay as they are. Watch workouts that aren't Peloton (walks, other sessions) appear in Log
    marked "watch", without duplicating a Peloton class that the watch also recorded.
  - **Week view** (on Today): seven days of food against targets, calories out, sleep and workouts side by side.
  - **Weight:** weigh-ins from the Withings scale as a quiet trend line (a rolling average, so one day's water
    doesn't read as news), with muscle mass beside it where the scale reports it, on Today and in its own small
    section. No goal line unless James sets one; no colour for
    up or down.
  - **Larder:** an "I ate this" button on a cookbook recipe logs a portion into the food log.
  - **Ledger:** a watch workout shows as a suggestion on the Workout habit, never a tick.
  - **Study:** the "This week" card adds a food figure and a sleep figure.
  - **Wardrobe:** when the weight trend has moved by more than a set amount since the last `wardrobe/measures/*`
    entry (amount in `settings.body`, not here), the Wardrobe shows a gentle "worth a fresh measure?" line. The
    Wardrobe's fit checks may use the latest scale weight instead of a hand-typed one. Measurements are still taken
    by hand; nothing is written into `wardrobe` automatically.
- Watch data route: the Google Health API (the Fitbit Web API's replacement), through a new edge function on the
  same Google Cloud project and sign-in pattern as `alfred-gtasks`. Read-only scopes: `.sleep.readonly`,
  `.activity_and_fitness.readonly`, `.health_metrics_and_measurements.readonly`. Sleep, exercise and resting heart
  rate support webhooks; total and active calories don't (daily rollup only, 14 days at a time), so a pg_cron pull a
  few times a day is simpler for all of it. Webhooks are best-effort with no backfill, which a pull covers anyway.
- Scale data route: the Withings public API directly (free developer app, OAuth, the Measure "getmeas" endpoint;
  its notify webhook can trigger a pull after each weigh-in, with a daily pull as backstop), through a small edge
  function or a second job in the same one. Not via Health Connect: that lives on the phone, the cloud Health API
  isn't known to see it, and Withings now charges new accounts for third-party sync.
- Decided (James, 8 Dec 2026):
  - Start fresh: no MyFitnessPal history import.
  - Food targets are fixed: calories burned are shown, never added back to the target.
  - Meal photos are read and dropped, never kept.
  - Chains are rare: no list of chain pages to prepare.
  - Build food, calories out and sleep together (this reverses an earlier "no watch integration for now").
  - The room keeps its name, "The Training Room".
  - A watch workout that isn't Peloton only suggests the Ledger's Workout tick (tap to confirm); it never ticks it.
  - "I ate this" on a Larder cookbook recipe logs one portion from its servings (recipes already carry `protein_g`;
    the other macros come from USDA or a soft estimate). It writes only to `training`, never to the shared Larder.
  - The Study's "This week" card gains food (days near target, of those logged) and sleep (average) figures.
  - Add the Withings scale (weight, plus body fat and muscle mass where it reports them), with the Wardrobe re-measure nudge and Alfred's
    low-energy check as its uses.
- Data (proposed; lands in DATA.md with the build PR). All in `training`, private to James (not in `SHARED_APPS`);
  not the Larder, which is shared with the household.
  - `food/<date>`: `{ entries: [{ id, at, meal, name, qty, unit, kcal, protein, carbs, fat, source, ref, soft,
    from? }] }`. `meal` breakfast | lunch | dinner | snack. `source` barcode | chain | usda | estimate | manual |
    repeat. `ref` the barcode, USDA id or the chain's page. `soft: true` for an AI estimate not yet corrected.
  - `food-usual/<id>`: `{ name, kcal, protein, carbs, fat, source, ref, soft, uses, lastAt }`: the repeat list.
  - `body/<date>`: `{ kcalOut, activeKcal, steps, restingHr, sleep: { start, end, asleepMin, awakeMin, stages },
    workouts: [{ id, kind, start, minutes, kcal, peloton? }], at }`. Written by the new function; `sleep` belongs to
    the morning it ended on. No row = unknown, not a miss.
  - `weight/<date>`: `{ kg, fatPct?, muscleKg?, at, source: "withings" }`: the day's first weigh-in (more in a day keep the
    earliest). Written by the Withings function. No row = no weigh-in, not a miss.
  - `health-sync/last`: `{ ran_at, days, error, withings: { ran_at, error } }`. Google and Withings tokens live in
    the vault, never in `app_data`.
  - `settings.food`: `{ targets: { kcal, protein, carbs, fat }, weekStarts, since }`. Fixed daily targets.
  - `settings.body`: `{ remeasureChange, lowCalDays, goalKg? }`: the Wardrobe nudge's thresholds and an optional
    goal; James's to set.
  - Targets and every health figure are James's own and live only in Supabase: never in the repo, tests (made-up
    figures only), commits or PRs.
- For Alfred (approved by James, 8 Dec 2026):
  - **After a rough night** (under his rough-night threshold, kept in Alfred's memory, not here): suggest a lighter
    day and move the hard workout to another day. Never cut rest, meals or time with people to make up for it.
  - **Sunday plan:** one factual line from `food/*`, `body/*` and `weight/*`: average sleep, days on the food target
    (of the days logged; "two mostly estimates" where it matters), workouts, and the week's change in weight and
    muscle mass from the rolling trend (James weighs often, so a weekly trend is fair). This replaces the weekly sleep screenshot once the data is flowing.
  - **Patterns:** only after about two weeks of evidence, and only to change the plan (timing, a lighter target, an
    earlier night), never to ask James to try harder. One pattern at a time, under his usual follow-through rules.
  - **Meals:** when planning meals or asked "what's for dinner", suggest Larder recipes that fit the day's remaining
    macros (recipes carry `protein_g` and servings). Suggestions only; he writes nothing to the shared Larder.
  - **Weight plus food:** when the weight trend has moved past `settings.body.remeasureChange` since the last
    Wardrobe measurement, especially after a stretch of days under the calorie target (`lowCalDays`), suggest a
    fresh Wardrobe measurement, once, in the Sunday plan or the chat.
  - **"I'm low on energy":** when James says so, look at the last three to five days of `food/*` (under target?
    mostly missing?) and `body/*` sleep, and offer at most one plain observation and one small idea ("three short
    nights in a row; an early night tonight?"). Leave it if nothing stands out.
  - **Tone:** candid is welcome. James is happy with a little judgment when it points at a positive change ("under
    on protein all week; worth a bigger breakfast?"). Never guilt or shame, and nothing about a miss.
  - **Won't:** comment on a single day or weigh-in unless asked; read missing entries or missed sessions as low
    motivation or fatigue (missing days are unknown, not evidence); put food, sleep or weight in the morning note;
    share any of it with anyone; diagnose anything.
  - **Writes:** never `food/*`, `body/*` or `weight/*`; he may log a meal only when James asks him to in the chat.
    Targets change only when James says so. Calories out never change the food target.
  - Use `body/*` workouts alongside Peloton for the strength/cardio/yoga balance and for where James actually trains.
- Still to check at build time (not a question for James): the Health API's scopes are "restricted". Fine for one
  user unverified, but refresh tokens may expire weekly if the Cloud project is in testing mode. Check at first
  sign-in; if they do, the room needs a gentle "reconnect the watch" line.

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

### Push alerts for the morning note
- Status: parked (ntfy code drafted; only if Gmail alerts fail)

## Done
- **Garage manuals shared through the Study** (PR #111, 8 Dec 2026). James chose one shared copy over a copy per phone: the PDF goes into a private `garage` bucket, and every signed-in household device fetches it for offline search.
- **Garage: warning lights, roadside, the Minder and how-to guides** (PR #110, 8 Dec 2026). Each car's warning lights (the Accord's from the old app, the Forester's from Subaru's meanings) with a search by what you see, roadside steps with a call button, the Forester's quick facts from its manual, and the Accord's Minder codes ticking jobs in the Log sheet. How-to guides: the old app's 14 for the Accord, 5 for the Forester, offered from each job's sheet.
- **The morning note's outfit on the dressing board** (PR #109, 8 Dec 2026). The note's Outfit section carries `pieces` and `swap` (piece ids) in Alfred's own `outbox/<date>`; the Wardrobe shows "This morning's note" with photos and numbers on Today and above the board, with "I'm wearing this" and a "Put this morning's outfit on the board" button (James's choice: never fills the board by itself). The email gets a "See the pieces" link (`alfred-mail` deploy).
- **"Dress me" stops repeating outfits** (PR #108, 8 Dec 2026). The morning note's variety rule now runs in the page (`js/wardrobe-variety.js`) and goes to `w_outfit`. "Seen" counts logged wears, the first Dress me outfit, any other outfit he liked or put on the board, and (once the next brief lands) the morning note's outfit. The prompt half needs a `larder-ai` deploy.
- **Wardrobe photo round** (PR #107, 8 Dec 2026). "Retake the photos" on the rail walks through every piece (or one kind) with the old photo, a camera button, Skip, It's gone and Stop for now; progress shows as "48 of 131 done". A "Still fits?" row on each piece refreshes its fit verdict on the way (James's addition, for the buying plan). Pieces at the tailor wait until collected. Tip card instead of a hanger guide (James's choice); no colour re-tag.
- **Owner's manuals in the Garage** (PR #106, 8 Dec 2026). Each car's page: get the official PDF (Honda's direct link; subaru.com for the Forester), add it once per device (kept in IndexedDB, never uploaded), search it in plain words as the old Accord app did, open a page with the words highlighted, shared bookmarks, and quick facts (the Accord's checked values; the Forester's are searches until filled in).
- **The Garage** (PR #102, 7 Dec 2026). Replaces the "Garage tab in the Errand Book" idea: its own shared room for both cars, with due jobs shown in the Errand Book. Recalls followed (PR #103), then receipt photos (PR #104). Next steps, not built: an mpg chart.
- **More figures on the Study's "This week" card** (PR #101, 8 Dec 2026). Workout days (of 7: a Peloton class or a hand tick in the Ledger, a day counts once), pieces read and writing minutes join focus minutes and habit ticks; the Workout habit row below the card goes, as the figure covers it. No data change.
- **Retire the Sunday Shutdown room** (PR #99, 7 Dec 2026). `plans/*` stays in `shutdown`; the page, postcards and week-in-figures went; old records kept as history.
