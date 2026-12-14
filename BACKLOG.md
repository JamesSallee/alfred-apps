# BACKLOG.md

A parking spot for someday ideas. Building is done from the Alfred project: when James asks for something now,
Alfred builds it straight away and needs no brief. Park an idea here when it isn't for now, or when a big job is
handed to Claude Code on the Mac. Nothing here is approved to build until its **Status** says so: ideas are ideas.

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

### Send Reading Room pieces to Kindle, with "Finished" coming back
- Status: approved (14 Dec 2026, by James: the "Finished link" design). Build waits on two checks: the first test send (6 Dec) never arrived, and the Kindle's own browser hasn't been tried on an HTTPS page yet.
- Why: read shelf pieces on the old Kindle and have the room know when they're done, without ticking things off twice.
- What:
  - Reading Room: "Send to Kindle" on a shelf piece builds an EPUB from the offline copy (title, author, site, link on the first page; pictures in greyscale, sized for the screen) and sends it. The piece shows "On Kindle" with the date and stays on the shelf.
  - Each EPUB ends with a "Finished ✓" link. Tapping it on the Kindle opens a tiny page that marks the piece read (`readAt`) and says so. The link carries a per-piece token, so it works without signing in on the Kindle.
  - Reading it in the room first is fine: the Kindle copy just goes stale; tapping Finished later changes nothing.
- Data: `reading` items gain `kindleAt` (sent) and `kindleToken` (for the Finished link). Not `sentAt`/`sentTo`: those mean "suggested" for From-the-feed items.
- Mail route (open): the morning note's sender (`onboarding@resend.dev`) can only mail its own account owner, so it can't reach a kindle.com address. Options: a verified sending domain in Resend; or the room shares the EPUB file to the phone's mail app (James adds the Kindle address once). Whichever sender it is must be on the approved list of the Amazon account the Kindle belongs to.
- For Alfred: count "On Kindle" pieces as in progress, not unread; never resend a piece without asking.
- Open questions: why the test didn't arrive; does the Kindle browser open an HTTPS link; which mail route.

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

## Done
- **Errand Book knows about the chore board** (PR #164, 14 Dec 2026). A quiet "James" or "Maggie" tag on chores the board has assigned (trusted only when `assignedFor` matches the task), a "Hide Maggie's chores" switch remembered on the device, Maggie's chores left out of the "By month" week totals, and the six board fields dropped when a repeat makes its next copy. The Errand Book never changes who a chore belongs to.
- **WUFR: the Study hands ideas to the podcast's Drive and shows each episode's status** (PRs #159 and #160, 12 Dec 2026). The Booth shows each episode read-only from the WUFR project's nightly sync of the Production Board (`wufr-sync`, its own secret, episodes only), with the Booth's running order, takes, cover and show notes kept apart in `prep/<id>`, synced songs re-checked against the licence log, and a jot box on the run sheet with "Copy notes". The Writing Desk marks ideas "could be WUFR" and sends one or several as a starter doc to the Newsroom's Inbox, for a new episode or an existing one (`wufr-pitch`, James's own Google account with full Drive scope, his choice; create-only in code). Open questions settled on the suggested defaults: run sheet kept; crate songs picked by hand per send; no Ledger tick on airing. Needs: deploys of both functions, the secrets `WUFR_SYNC_KEY` and `WUFR_INBOX_FOLDER`, the Drive API and scope on the Google Cloud project, and the WUFR project's scheduled sync.
- **The morning note on the phone and watch** (PR #151, 12 Dec 2026). One tap when Alfred sends the note, through the Breather's push wiring with its own switch ("Tell me when it's ready, on this device"), opening the note in the Study (`index.html#morning`), also reachable from "Alfred's morning note" under Today's note. Needs the `alfred-mail` deploy.
- **The Breather: ten minutes away from the desk** (PRs #147 and #149 (reviewed as #148), 11 Dec 2026). James's "healthy dopamine" for the late-morning and 3pm dips: a page in the Study with one errand on his feet (his own lifts, outside, Mara, the piano, a weekly treat) and one wonder (sometimes from his own cabinet of curiosities), each with a small drawing; and a tap on the phone and watch only just after a meeting ends with ten free minutes ahead (James's choice), never during a Focus session, at weekends or on days off, with "Not today". Web Push wiring shared by any future kind of tap. Needs the `breather` deploy and `breather.sql`.
- **Bug: the link reader ran out of CPU** (PR #146, 11 Dec 2026). `reading-peek`'s parsing moved to `page.js`, one linear pass at a time (a made-up 3 MB page: 7.5 s before, under 10 ms after); shorteners followed by their Location header before any HTML is read; the body read as a stream and capped at 2 MB, with 600 KB parsed once scripts are cut out; what's known (title, url) goes back if parsing runs long. "Pack for the trip" skips a piece the reader can't manage (online only) and stops only after three misses in a row, saying how many it packed and skipped. Pieces titled "t.co" get one quiet retry, counted only once the reader answers. Needs the `reading-peek` deploy.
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
