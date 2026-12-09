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

### A food log in the Training Room (to replace MyFitnessPal)
- Status: idea (approach agreed with James 8 Dec 2026; build once he answers the open questions)
- Why: James uses MyFitnessPal almost only for daily calorie and macro targets and wants to cancel it. Packaged food
  is easy; restaurant meals and food that didn't come from a box are the hard part.
- What, in the Training Room (a new "Food" tab beside Log, Lifts and Rides):
  - **Today:** calories, protein, carbs and fat against the day's targets, as plain figures and a quiet bar. Over or
    under is neutral: nothing turns red, no score, no streak (WHIMSY.md, CLAUDE.md style).
  - **Add by barcode:** scan with the camera; look up Open Food Facts (free, no key). Pick the portion.
  - **Add by photo or plain words:** "chicken burrito bowl, Chipotle, no sour cream". The order of trust:
    1. the chain's published nutrition where it exists (cite the source on the entry);
    2. USDA FoodData Central for fresh and whole foods (free key, kept as a Supabase secret);
    3. otherwise a sensible Claude estimate, marked **soft** (a "≈" on the entry and in the day's totals).
    James can correct any figure; a corrected entry stops being soft.
  - **Same as before:** a repeat button on any past entry, and a short "usual" list (most-logged meals) at the top
    of Add, so a regular breakfast is one tap.
  - **Week view:** seven days against targets, averages, and how many days had soft entries.
  - Photo and words go through `larder-ai` (new `f_*` actions) so the cost lands in the same `ai_usage` budget and
    monthly cap. Barcode and USDA lookups cost nothing.
- Data (proposed; lands in DATA.md with the build PR). All in `training`, which is private to James (not in
  `SHARED_APPS`); not the Larder, which is shared with the household.
  - `food/<date>`: `{ entries: [{ id, at, meal, name, qty, unit, kcal, protein, carbs, fat, source, ref, soft,
    photo?, from? }] }`. `meal` breakfast | lunch | dinner | snack. `source` barcode | chain | usda | estimate |
    manual | repeat. `ref` the barcode, USDA id or the chain's page. `soft: true` for an AI estimate not yet
    corrected. `from` the entry it repeats.
  - `food-usual/<id>`: `{ name, kcal, protein, carbs, fat, source, ref, soft, uses, lastAt }`: the repeat list.
  - `settings.food`: `{ targets: { kcal, protein, carbs, fat }, weekStarts, since }`. Targets are James's own
    figures and live only in Supabase, never in the repo or tests.
  - No photos kept by default (the photo is read and dropped); see open questions.
- For Alfred: read `food/*` for the Sunday plan and give one line on how the week's targets held up (e.g. "five of
  seven days near the protein target; two days mostly estimates"). Days with no entries are unknown, not misses.
  Never comment on single days, never guilt, never suggest eating less to "make up". Never write `food/*`; he may
  log a meal only when James asks him to in the chat. Targets change only when James says so.
- Open questions:
  - Is the Training Room right? It's private and already about the body; the Larder is shared, so a personal food
    log shouldn't live there. A Larder link is still possible: "I ate this" on a cookbook recipe could log a
    portion from its servings (recipes already carry `protein_g`).
  - MyFitnessPal history: there is no API. Its own data export (CSV, if James's plan includes it) could be imported
    once as daily totals only. Worth it, or start fresh?
  - Should Peloton workouts (already in `training/workouts`) add calories back to the day's target, or are the
    targets fixed?
  - Keep meal photos (private Storage bucket) or read and drop them?
  - Does a "Food" line belong on the Study's "This week" card, or only in the Sunday plan?
  - Any chains he eats at often, so the build can check their published nutrition pages first?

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
