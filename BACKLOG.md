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

### Wardrobe: a photo round to retake every picture
- Status: approved (8 Dec 2026, by James: "reset the rail and take all new pictures"; he chose to keep the pieces and
  retake the photos rather than wipe the rail)
- Why: a fresh, consistent set of photos for the whole rail. Today a photo can only be replaced one piece at a time
  from its sheet ("Replace photo").
- What: a "Photo round" mode in the Wardrobe that steps through the rail one piece at a time (by number, or by
  category so he can work drawer by drawer): show the piece's name, number and old photo, open the camera, save the
  new photo as the sharp and thumbnail copies, then move to the next. Skip, "Gone" (sets the verdict to Donate or
  Retire) and "Stop for now" buttons; progress is kept (for example "48 of 131 done") so the round can run over
  several days. Pieces at the tailor can be skipped and offered again when collected. Nothing else on a piece changes:
  number, tags, wears, notes and saved looks stay. Optional extra: after the new photo, offer a 1¢ re-tag for colour
  only, never overwriting his own edits without asking.
- Data: probably a `photoAt` (date of the current photo) on `pieces/<id>` so the round knows what's done, or a
  `settings.photoRound` `{ started, done: [ids] }`. Old photos in Storage: overwrite or delete when replaced, so the
  bucket doesn't fill up.
- For Alfred: nothing to do; outfit suggestions and "Does this work?" just see better photos.
- Open questions: a plain background or hanger guide on the camera screen?

### Wardrobe: "Dress me" stops repeating outfits
- Status: approved (8 Dec 2026, by James)
- Why: "I want more variety from my wardrobe selections." The morning note now follows a variety rule; James wants
  the same rule in "Dress me".
- What: `w_outfit` gets the rule the morning note uses (since 8 Dec): no repeat of a shirt or top within 7 days, a
  jumper or other layer within 4 days, trousers or jeans within 3 days; shoes, belt and coat may repeat; never the
  same top-and-trousers pairing twice in 14 days; about once a week bring in a piece unseen for a month or more. If
  the rules can't be met from what fits, repeat the least recently used piece and say in a few words which gap caused
  it (for example "only two smart jumpers on the rail").
  "Recent" should come from more than logged wears, which are rarely logged: also count pieces in the last 14 days of
  `outfits/<date>` suggestions and of the morning note's outfit (see the next brief). Today the page sends only pieces
  whose last logged wear was in the past 4 days (`recent` in `wardrobe.html`).
- Data: no new keys if the page builds `recent` from existing rows. If the prompt in `larder-ai/wardrobe.ts` changes,
  that's an edge-function deploy (needs James's OK).
- For Alfred: nothing new to read; "Dress me" and the morning note now agree on what counts as a repeat.
- Open questions: should a suggestion he didn't wear count as a repeat (the morning note counts it, since wears are
  rarely logged)?

### Wardrobe: the morning note's outfit on the dressing board
- Status: approved (8 Dec 2026, by James)
- Why: "I want the morning note's outfit suggestion to be on the dressing board so I can see what pieces are being
  referred to." The note names pieces in words only.
- What: when the Wardrobe opens on a day the morning note suggested an outfit, the dressing board (or a "This
  morning's note" card above it) shows those pieces with their photos and numbers, ready for "I'm wearing this",
  "Does this work?" or a swap. A chore or evening swap the note names can show as a second, smaller line. The email
  could link straight to it (`wardrobe.html#board` or similar).
- Data: the note must give piece ids, not just names. Suggested shape: the Outfit section in `alfred` `outbox/<date>`
  gains `pieces: [<piece id>, ...]` (and `swap: [<piece id>, ...]` for a change of clothes), so Alfred keeps writing
  only his own rows. Alternative: Alfred writes `wardrobe` `outfits/<date>` with `from: "note"`, which would widen his
  write permissions and needs James's say-so. Whichever lands goes in DATA.md.
- For Alfred: once built, the morning note task writes the piece ids alongside the Outfit line (Alfred replaces the
  scheduled task's prompt after the CHANGES.md line appears).
- Open questions: should the board fill itself on opening, or show a "Put this morning's outfit on the board" button
  so it doesn't clear what he'd laid out?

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
- **Owner's manuals in the Garage** (PR #106, 8 Dec 2026). Each car's page: get the official PDF (Honda's direct link; subaru.com for the Forester), add it once per device (kept in IndexedDB, never uploaded), search it in plain words as the old Accord app did, open a page with the words highlighted, shared bookmarks, and quick facts (the Accord's checked values; the Forester's are searches until filled in).
- **The Garage** (PR #102, 7 Dec 2026). Replaces the "Garage tab in the Errand Book" idea: its own shared room for both cars, with due jobs shown in the Errand Book. Recalls followed (PR #103), then receipt photos (PR #104). Next steps, not built: Accord guides and warning lights.
- **More figures on the Study's "This week" card** (PR #101, 8 Dec 2026). Workout days (of 7: a Peloton class or a hand tick in the Ledger, a day counts once), pieces read and writing minutes join focus minutes and habit ticks; the Workout habit row below the card goes, as the figure covers it. No data change.
- **Retire the Sunday Shutdown room** (PR #99, 7 Dec 2026). `plans/*` stays in `shutdown`; the page, postcards and week-in-figures went; old records kept as history.
