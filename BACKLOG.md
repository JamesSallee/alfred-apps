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

### WUFR: the Study hands ideas to the podcast's Drive and shows each episode's status
- Status: building (PR #159: Booth side; Desk side next)
- Why: WUFR (James's podcast, a radio station that doesn't exist) is really made in a shared Google Drive folder, "the Newsroom",
  where James, his ChatGPT producer and a separate WUFR Claude project write scripts, keep clips and plan episodes. Full
  scripts don't belong in the Study, which has no real text editing. What the Study is good at: catching ideas (the Writing
  Desk, where a story idea might turn into a radio bit instead), keeping songs and links (the Booth's crate) and the
  soundboard. James wants the rooms and the Drive to stay in line without him being the one copying things across.
- The flow and its rules:
  - **Each piece of data has one writer, and data moves in fixed directions.** Ideas go Study → Drive. Episode status goes
    Drive → Booth. Nothing travels in a circle.
  - **The Drive is the studio.** Scripts, episodes, clips and strategy live there. Episode production data lives in one
    Google Sheet (the Production Board), one row per episode, separate from the station's other planning.
  - **The WUFR project is the clerk.** It is the only thing that reads the Drive. A nightly scheduled sync writes each
    episode's status (number, title, stage, record and release dates, whether the release date is committed, aired,
    songs played with their licences) into the Booth, matched by the episode's permanent ID, never by its number.
  - **Licences start in the Booth.** The crate's licence log stays the first record of each song's licence. Songs sent
    with a starter carry their licence; the Sheet keeps it per song through production; the Booth re-checks the synced
    songs (share-alike clashes, missing licences) before release.
  - **The Study never reads the Drive.** It only creates files in one Inbox folder.
  - **Alfred** reads the Booth's episode status and plans blocks backwards from release dates. He is not in the handoff loop.
- What:
  - **Writing Desk:** a "could be WUFR" mark on an idea, so it can sit undecided between fiction and radio. On a marked
    idea, "Send to WUFR" creates an *episode starter* Google Doc in the Newsroom's Inbox folder (title, the idea, its
    notes, any crate songs James picks to go with it) and marks the idea "pitched" with the doc's link and date. Sending
    again asks first. The Desk never reads anything back. If the send fails, the idea stays unpitched and says why.
    - **Several ideas, one episode, at any time.** Tick several ideas and send them together as one starter. A send also
      asks "New episode, or one already in the Booth?" (the list comes from the Booth's synced `episodes/*`, so the Desk
      still never reads the Drive). Sending to an existing episode creates another doc in the Inbox, titled
      "For Ep N · idea title" and carrying the episode ID, which the WUFR side files into that episode. Create-only, always.
    - The idea shows "Pitched to Ep N · date"; the Booth's episode card lists the Desk ideas sent to it (a join inside the
      Study, from the pitched marks). An episode with no ID yet (a fresh starter) can only be sent as new.
  - **Recording Booth:** keeps the crate (songs and links, licence log), the soundboard and the run sheet. Its own episode
    planning (stages, ticks, dates typed in the Booth) gives way to status written by the WUFR sync: the Booth shows each
    episode read-only (stage, record and release dates, tentative or committed, aired), with "Open in the Drive" if the
    sync supplies a link, and the usual licence notes on its songs.
    "On air already" and the repeat warnings run from the synced songs played, matched to crate tracks by title and artist
    where they can be.
  - **Optional (James to say):** keep the run sheet and running order for recording day, with a jot box that stamps a note
    with the cue it was written on, and a "Copy notes" button to paste them into the episode's doc.
- Plumbing:
  - **Study → Drive:** a Supabase edge function using a Google service account that is shared only on the Newsroom's Inbox
    folder (Editor). The folder id and the account's key are Supabase secrets, never in the repo. Create-only: it never
    lists, reads, edits or deletes Drive files.
  - **WUFR project → Booth:** a write path scoped to the synced episode fields only (an edge function with its own secret,
    or a narrow RLS policy), never the general app key. It can't touch the crate, pads, the Desk or any other room. Every
    write carries `by: "wufr"` and `syncedAt`.
- Data: `desk` `pieces/<id>` gains `wufr` (the "could be WUFR" mark) and `pitched: [{ at, doc, ep? }]` (one entry per send; `ep` is the WUFR episode ID when sent to an existing episode). `podcast` `episodes/<id>`
  becomes the synced record, keyed by the WUFR permanent episode ID: `{ number, title, stage (plan|record|edit|publish|out),
  record, publish, publishFirm (true = committed, false = tentative), aired, songs: [{ title, artist, licence, track? }],
  doc?, by, syncedAt }`;
  decide what happens to the existing episode-planning fields and any rows already there (none were stored as of 12 Dec).
  DATA.md must name the WUFR sync as the only writer of those episode fields.
- For Alfred: read `podcast` `episodes/*` for stage and dates; plan firm writing and recording blocks back from a
  committed `publish` (`publishFirm`), and only pencil in work for a tentative one;
  treat an episode as moved on only when its stage says so, and as released only when `aired` is set. Never write episodes,
  pitched marks or anything in the Drive. Read `desk` ideas marked `wufr` only as context.
- Settled (12 Dec, with the producer): permanent episode IDs; the five stages Plan, Record, Edit, Publish, Out;
  tentative vs committed release dates; a Sheet for episode data; licences carried through production.
- Open questions:
  - Keep the run sheet and running order (with the jot box), or drop them now scripts live in the Drive?
  - Which crate songs travel with a starter: picked by hand per pitch, or none?
  - Does the Ledger tick anything when an episode airs?
  - The WUFR project needs a scheduled task for the nightly sync, set up on its side; until then the Booth shows the last
    sync's date so stale status is obvious.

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

## Done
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
