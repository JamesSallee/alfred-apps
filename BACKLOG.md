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

### Polish the Study's front page
- Status: approved (10 Dec 2026, by James)
- Why: James wants the Study to look more polished. Compared on phone, tablet and desktop, light and dark (10 Dec):
  the basics hold, but the page is cool and flat, the headings have only one weight, and proportion and rhythm let it down.
- What:
  1. **Warmer paper, every room.** In `css/base.css`, move the cool grey-green ground to warm paper: parchment behind
     cream cards in light mode (roughly `--bg #f3eee4`, `--paper #fbf8f1`, `--line #e0d6c4`, `--ink #262420`,
     `--muted #6a6256`) and a brown-black at night (roughly `--bg #17140f`, `--paper #211d17`, `--line #352e24`).
     Bottle green and brass stay. Check AA contrast for `--muted` and `--brass-ink` on both grounds; check the
     Reading Room, Focus Room (dark), Writing Desk paper and Clubhouse grounds still sit well beside it.
  2. **Literata headings.** Swap `--display` from Young Serif to Literata (upright, variable weight; Literata italic
     is already the voice face), so the Study uses two families, not three. Titles around 600–650, card headings
     around 600. Keep Figtree for body text. Offline fallback stays Georgia.
  3. **Dim the scene at night.** In dark mode the Study scene (`js/fx-study-scene.js`) and plain sky stay a bright
     cream panel. Give them an evening palette when the page is dark, whatever the hour.
  4. **Tighter doors on the phone.** Under 640 px: one-line descriptions (clamped with an ellipsis), a slightly
     smaller icon tile and padding, so the eleven doors fit in about one and a half screens rather than three. Long
     names (the Clubhouse) shouldn't wrap.
  5. **One composed top.** On tablet and desktop the title sits in a narrow column with empty space beneath it,
     and the day's surprise line floats on its own. Put the date, title, greeting and surprise together as one
     block beside the scene.
  6. **Doors without figures.** Drop the live figure on each door (`doorFigures`): every door ends in the arrow.
     Today's note and the "This week" card carry the numbers (James, 10 Dec). Keep the brass "Today" door.
  7. **Fix: an empty "today" figure in This week.** `.week .stat` sets `display:flex`, which beats the `hidden`
     attribute, so a hidden stat (the Training freshness figure with no reading) shows its label with no number.
     Add `.week .stat[hidden]{display:none}`.
- Data: none. If `doorFigures` has no other caller once the doors stop using it, remove it and its tests.
- For Alfred: nothing to read or write. The Study's doors no longer show figures, so don't point James at a door
  for a number; the note and "This week" have them.
- Open questions: none. The palette and font mock-up is in `briefs/study-polish/palette-and-fonts.png`; build
  from the values above and check phone (390 px), tablet (1280×800) and dark mode.

### Room colours and banners
- Status: approved (10 Dec 2026, by James)
- Why: ten of the eleven rooms share one green and one header, so they blur together. James wants each room to
  have its own flourish: a colour and a banner with a drawing, rather than a coloured title. Build after (or with)
  "Polish the Study's front page", since it assumes the warm paper and Literata headings.
- What:
  1. **A colour for each room**, as a token (`--room`, plus a soft and a night version) set per room. Starting
     values from the sketch: Ledger plum `#6b3a5e`, Focus midnight `#2a3558`, Larder terracotta `#a4472f`, Desk ink
     blue `#2b4c8c`, Training teal `#1d6a6a`, Errand Book slate `#3d5361`, Booth on-air orange `#b0521a`, Reading
     Room oxblood `#7d2a2a` (its existing colour), Clubhouse lavender `#6a5a9a`, Garage olive `#4f5a2e`, Wardrobe
     tweed brown `#6b4a32`. Tune them as a set so none two look alike, and check cream text on each passes AA.
     Brass stays the shared "today" colour. Buttons, tabs and the rest of the page keep the shared green.
  2. **A banner at the top of every tab** of each room: the back link, the date and the title in cream on the
     room's colour, with the room's drawing on the right. Keep each tab's current title text (the Larder's
     "Groceries", the Wardrobe's "What shall I wear?"). Once you scroll, it shrinks to a slim bar with the title.
     Slightly dimmed at night. It replaces the current header, so the page grows no taller on a phone.
  3. **A drawing for each room**: Ledger an open book and pen with coins; Focus a desk clock and candle; Larder jars
     and a loaf on a shelf; Desk a ruled sheet with quill and inkwell; Training a kettlebell and barbell; Errand Book
     a checklist and pencil; Booth a microphone and an ON AIR lamp; Reading Room stacked books and a lamp; Clubhouse
     a ball, a bone and a paw; Garage a pegboard of tools; Wardrobe jackets on a rail. Rough SVG sketches are in
     `briefs/study-polish/banner-sketches.cjs` (pictured in `room-banners.png`; `render-sketches.cjs` redraws the
     picture). Redraw them all to one standard: same stroke, one brass accent each, cream on the room colour.
     The Wardrobe and Reading Room sketches are the weakest. Drawings go in a `js/fx-*.js` file (WHIMSY.md rule 5).
  4. **The Study's doors take the colours**: each door's icon tile and a coloured left edge in its room's colour, so
     the door matches the banner behind it. Maggie's Study does the same for her shared rooms.
  5. **One switch under Touches** ("Room colours"), per WHIMSY.md rule 12. Off: today's look (the shared green
     header, plain doors). Rooms with their own ground (Focus dark, Desk paper, Clubhouse) must look right both ways.
     Add a row to WHIMSY.md's touch table.
- Data: none.
- For Alfred: nothing to read or write. He can describe a room by its colour if it helps James find it.
- Open questions: none for James. Shared rooms (Larder, Clubhouse, Garage) show their colours to the household too;
  that's fine (WHIMSY.md rule 11: nothing James-only in them).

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
