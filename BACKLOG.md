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

### A private journal in the Writing Desk (replaces Day One)
- Status: idea (asked for by James, 9 Dec 2026; reworks a 10 Nov design that was shelved). James has settled the
  must-decide questions (recovery key, own `journal` app, import); the rest can be decided during the build.
- Why: James wants to stop paying for a separate journal app and keep his journal with his writing. What he values
  in the app he uses now, in his words: prompts only when he asks for them, photos, the day's context filled in for
  him (weather, place, calendar), and the same journal on every device. It must stay as private as a diary: nobody
  but James can read it, including Alfred, the database's admins and every backup.
- What:
  - **Where.** A Journal inside the Writing Desk (`desk.html`), not a new room: a tab or drawer beside the pieces,
    in the Desk's paper-and-serif feel (ruled page, like the Desk's "Touches"; check every flourish against
    WHIMSY.md). One tap from the phone home screen: a shortcut straight to the lock screen (a `shortcuts` entry in
    the manifest or a small `journal.webmanifest` that opens `desk.html#journal`). Never on the tablet console.
  - **Lock, every time.** The passphrase is asked each time the Journal is opened (James's choice: no "remember
    this device"). It locks again when he leaves the Journal, when the page is hidden (phone put down, tab switched)
    and after a few minutes idle. The key lives only in memory: never in localStorage, IndexedDB, the sync queue,
    the service worker cache or a URL.
  - **Encryption in the browser.** Web Crypto only, no new service. A random journal key encrypts everything
    (AES-GCM, a fresh 96-bit IV per item). That key is wrapped by a key derived from the passphrase (PBKDF2-SHA-256,
    600,000 iterations or more, per OWASP's current advice; random salt), so the passphrase can be changed without
    re-encrypting every entry, and a recovery key (open question) can wrap the same journal key. Text, tags, mood,
    place, weather, the calendar strip and photos are all inside the ciphertext. Readable on the server: the row's
    key, the entry's date and `updated`, nothing else. Supabase, the Export backup and the Sunday Notion backup only
    ever hold ciphertext.
  - **Writing.** Opens on today's page, ready to type; several entries a day allowed; saves as he types and works
    offline (encrypted before it reaches the offline queue). Light formatting at most.
  - **One-line days (James, 9 Dec 2026).** A quick mode for tired evenings: one sentence, saved with one tap, from
    the Journal's front or the home-screen shortcut. It is a full entry (encrypted, with the day's context strip)
    and counts for the day like any other: it gets a dot and ticks the Ledger. It can be grown into a longer entry
    later. No word minimums anywhere.
  - **The day's context, filled in.** A quiet strip above a new entry, editable and stored encrypted with it:
    the weather (Open-Meteo, as the console already uses), the place (open question), and the day itself: James's
    own events from `alfred` `calendar/<date>` (already synced; only events he created) plus what the Ledger ticked.
    Nothing from work calendars: the Work (Alfred) calendar isn't in `calendar/*` and must stay out.
  - **Prompts only when asked.** A "Give me a prompt" button; nothing appears unless he presses it. Prompts are
    made in the page (a short list in `whimsy-data.js`, or one drawn from the day's strip), never sent to an AI, so
    no words leave the device.
  - **Photos.** From the camera or library; shrunk in the browser (about 1600 px long edge), location metadata
    stripped, encrypted, then uploaded as opaque files. Thumbnails encrypted too.
  - **Looking back** (after unlock, all decrypted in memory on the device): On this day (this date in earlier
    years), a calm month calendar with a dot on days written (no streaks, no counts, empty days look like any
    other day).
  - **Private search (James, 9 Dec 2026).** Full-text search across every entry (words, tags, places), run on the
    device after unlock against entries decrypted in memory. No search index is stored or synced, nothing decrypted
    is written to disk or leaves the device, and the results vanish when the Journal locks.
  - **Ledger.** Saving any entry (a one-line day included) ticks the `journal` habit for that day, once, through `js/rooms.js`; an untick in
    the Ledger stays unticked, as the Training Room's tick does.
  - **Share with Alfred (optional, per entry, off by default).** Writes a readable copy to `shared/<id>`;
    unsharing deletes it. Otherwise Alfred sees nothing.
  - **Import from the old app (about 100 entries, James, 9 Dec 2026).** Its JSON export (a zip of one JSON file
    plus `photos`, `videos`, `audios` and `pdfs` folders) is read on his device, encrypted, then uploaded. Bring
    across text, dates, tags, places, weather and photos; skip video and audio (he doesn't use them). At about
    300 KB a photo, even a few hundred fit easily in the free 1 GB of Storage (shared with the Wardrobe and Garage).
  - **A printed year (James, 9 Dec 2026).** Each December the Journal offers "Print this year": the year's entries
    and photos laid out as a book-ready PDF (serif, a page or more per day written, photos in place, a title page
    with the year), made on the device after unlock and downloaded straight to it, ready to send for binding.
    Nothing is uploaded; the PDF isn't kept in Storage. Offered once in December in the Journal itself (no
    nudge elsewhere); available any time from the Journal's menu for any year.
  - **Export for James.** "Download my journal" decrypts on the device into a zip (JSON plus photos), so he is
    never locked in.
- Passphrase, in the setup screen and in plain words:
  - Advise four or five random words he can picture (the page can offer "suggest some words" from a word list with
    `crypto.getRandomValues`), not a lyric, a quote, a name or a date. Easy for him to remember, hard to guess.
  - **A forgotten passphrase means the entries are gone for good.** Nobody, not Alfred, not Supabase, can reset or
    read them. The setup screen says so and asks him to tick "I understand" before the first entry.
  - The passphrase is never stored, logged, synced or sent anywhere, and Alfred never asks for it.
  - **Recovery key (James chose this, 9 Dec 2026).** Setup shows one random recovery code, once, for James to print
    and keep with the house papers. It wraps the same journal key (`keys.recovery`), so either the passphrase or the
    code opens the journal and lets him set a new passphrase. Never stored readable, never shown again; he can make
    a new one (which retires the old) after unlocking. Lose both and the entries are gone.
- Data (lands in DATA.md with the build PR):
  - App: a new private app `journal` (James approved separate storage, 9 Dec 2026) rather than keys under `desk`. Its own app keeps it out of the Desk's Notion mirror (`alfred-notion` copies `desk`
    `pieces/*`) and out of Alfred's Sunday read of the Desk. Not in `SHARED_APPS`. In `DATA_APPS`, so backups carry
    the ciphertext.
  - `entries/<id>`: `{ date, updated, v, iv, ct }` (everything else is inside `ct`).
  - `keys`: `{ v, kdf, iterations, salt, wrapped, recovery? }`: the wrapped journal key and how to unwrap it. No
    passphrase, no hash of it.
  - `shared/<id>`: readable copy of an entry James chose to share: `{ date, text, sharedAt }`. Never photos.
  - `settings`: `{ lockMinutes, promptsFrom }` (readable; nothing personal).
  - Storage: a private bucket `journal`, `<owner id>/<photo id>`, owner only (policy like `wardrobe.sql`), holding
    encrypted files. The Notion backup doesn't copy photos (as with Wardrobe photos), so the bucket is their only
    home apart from James's own export.
- For Alfred: the journal is closed to him. `entries/*`, `keys` and the photos are ciphertext: never read, copy,
  summarise or try to open them, never ask for or keep the passphrase, and don't count entries as a signal of
  mood or effort. He may read `shared/*` when James has shared an entry, and the Ledger `journal` tick as before.
  He doesn't nudge James to write. Importing from the old app happens on James's device; it never passes through
  Alfred.
- Open questions:
  - Place: the browser's location turned into a town name (which service; it sends coordinates out), a place he
    types, or none?
  - Mood: wanted at all? It was in the old design; he didn't mention it.
  - Idle lock: how many minutes (suggest 5)?
  - Name: "the Journal", or something in Alfred's style?
  - Renewal of the old app (due 11 Dec 2026) is James's call and separate from this build. Its own help pages say
    entries and photos are kept and viewable if the subscription lapses, so turning off auto-renew loses nothing
    already written.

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
