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

### Bug: the link reader runs out of CPU, so "Pack for the trip" and new titles fail
- Status: bug (reported by James, 11 Dec)
- Why: "Pack for the trip" says "Stopped at 0 of 185: the link reader didn't answer." Only 20 of 205 shelf pieces
  have an offline copy, so "Read here" is missing on most of the shelf. New pieces shared from X arrive titled just
  "t.co" with no reading time, because the same reader fetches titles and follows the redirect.
- What we know (Supabase logs, 10 Dec 20:39Z to 11 Dec 14:16Z): every POST to `reading-peek` (11 of 11) ends
  `546 WORKER_RESOURCE_LIMIT`, and the function's own log says **"CPU Time exceeded"** each time, about 3 s into the
  request. OPTIONS calls are fine. The deployed code (version 11) is the same as `supabase/functions/reading-peek/index.ts`
  in main, so this isn't a bad deploy. No calls at all are logged for the 24 hours before, so it's not known when it
  last worked (the 20 saved copies prove it did once).
- Likely cause: CPU, not memory. Each request runs many full-page regex passes over up to 3 MB of HTML:
  - `wordsOf` runs on the whole page in the redirect loop, again for `words`, and once per candidate in `copyOf`;
  - the furniture strippers use lazy `[\s\S]*?<\/\1>` with a back-reference, which backtracks badly on big pages
    full of `<script>` and `<svg>`;
  - `meta()` builds two regexes per key, each `<meta[^>]+…[^]*?` scanned over the whole page, about 13 keys a request;
  - `ldBlocks` is matched twice for `isRecipe`/`isArticle` and again for `priceOf`.
  Edge functions get roughly 2 s of CPU per request, and a modern news page or X's redirect page now blows it.
- What (server, `reading-peek`):
  - Cap the page much lower for parsing (say 600 KB), and read the body as a stream so a huge page stops early.
  - Do the expensive work once: cut `<head>` out for all the `meta()` / JSON-LD / title lookups; strip
    script/style/svg/noscript once with a linear scan (indexOf), then reuse that cleaned text for word counts and the copy.
  - Follow t.co and other shorteners with the `Location` header (`redirect: "manual"`, a few hops, each checked with
    `publicUrl`) before reading any HTML, so a stub page never has to be parsed.
  - If the time is nearly up, return what's known (title, url) rather than crash.
- What (page, `reading.html` / `js/reading-offline.js`):
  - "Pack for the trip" stops at the first failure. Skip a piece the reader can't manage, mark it "online only",
    and carry on; only stop if several in a row fail (that's the reader being down).
  - Toast wording when it does stop: say how many were packed and how many were skipped.
  - Pieces saved with a bare "t.co" title (and no reading time) get one quiet retry once the reader is answering again.
- Test: a node test with a made-up 2–3 MB page (many scripts and svgs, one long article) checks the parser
  helpers finish well under a second; plus a made-up t.co-style stub.
- Data: none. No new keys or fields; titles and minutes on existing `reading` items get filled in as before.
- For Alfred: nothing changes in what he reads or writes. Once fixed, shelf pieces from X should arrive with real
  titles again, and most of the shelf can be read offline.
- Open questions: none for James. Deploying the fixed function needs his OK in the session (CLAUDE.md).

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
- **Room colours and banners** (PR #143, 10 Dec 2026). A colour per room (Larder, Booth and Clubhouse tuned darker for AA), a banner on every tab with the room's drawing redrawn to one standard and a slim bar once you scroll, coloured tiles and left edges on the Study's and Maggie's doors, and a "Room colours" switch under Touches.
- **Polish the Study's front page** (PR #142, 10 Dec 2026). Warm parchment paper in every room (brown-black at night), Literata headings at 600 in place of Young Serif, an evening scene and sky on a dark page, one-line doors on the phone, the date, title, greeting and surprise as one block beside the scene on tablet, doors without figures (`doorFigures` removed), and the hidden "This week" stat fixed.
- **The Training Room after Strava** (PRs #131, #132 and #133, 9 Dec 2026). Freshness (Fresh, Building, Rest earned, Easing back) from a heart-rate load per session, with a 12-week chart and effort this week against his usual range. `fitness/<date>` is for Alfred. Goals for a month or a year, which can pay a Ledger bonus (inside the cap) or hold a prize on the Store shelf. Repeats: Peloton classes taken again, and outdoor routes matched by fingerprint (never coordinates), with heart rate compared at about the same pace. Built on the suggested defaults (dog walks count, 25/100 points, 20 minutes), which James can change per goal. Turned down: segment leaderboards, live tracking, and a heatmap.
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
