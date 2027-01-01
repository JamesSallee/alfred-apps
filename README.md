# Alfred's apps

Personal habit apps, hosted on GitHub Pages with data synced through Supabase.

| Page | What it is | Store name |
| --- | --- | --- |
| `index.html` | Alfred's Study: the hub, a Today card (weather, the rest of the calendar, errands, tomorrow; no AI, `js/today.js`), today's note and a "This week" summary. Also the Breather (`#breather`, "Ten minutes away" in the footer): one errand to do away from the desk and one small wonder, picked by `js/breather.js` from `js/breather-data.js` | (reads the others) |
| `console.html` | The Study's tablet console: an always-on landscape view (clock, today's note, the next Focus Plan blocks, a Focus Room timer, today's Ledger, errands, the week, each car's next job under Outside, every room) | (reads the others; logs to `focus`, ticks `ledger`) |
| `ledger.html` | The Daily Ledger: habits, points, and the fun-money store (points unlock spending; sums in `js/money.js`, one-off data change in `supabase/ledger-money.sql`), a link to Mara's training in the Clubhouse, and today's calendar blocks as tickable items: a block for a habit replaces its row, a block for an errand ticks it in the Errand Book for job points, "+ …" events add a done task (rules in `js/calendar.js`; the calendar is read by `alfred-gtasks`) | `ledger` (reads `alfred` calendar/*, writes `todo` and `desk` on a tap) |
| `focus.html` | The Focus Room: timer, soundscapes, focus log | `focus` |
| `larder.html` | The Larder: shared grocery lists, pantry, cookbook and Claude's meal ideas | `larder` (shared with the household) |
| `desk.html` | The Writing Desk: Start (see "Start" below), Coming up (next post opened out; dates follow the publish date), bank, idea shelf, and a collapsed Everything list. Also **the Journal** (`desk.html#journal`, its own home-screen icon via `journal.webmanifest`): a diary encrypted on the device with a passphrase and a printed recovery code, written without the passphrase (entries are locked away the moment they're saved) and read only with it; reading locks again when the phone is put down and after 5 minutes idle. Today's page with one-line days, the day's strip (weather, own events, Ledger ticks), prompts only when asked, light formatting (bold, italic, lists and quotes; an earlier day opens formatted to read), photos (sealed before upload to the private `journal` bucket, `supabase/journal.sql`), a month calendar, On this day and search, all on the device, an import of the old journal app's JSON export (`js/journal-import.js`), Download my journal (a readable zip), Check a backup (opens the NAS copy's sealed photos with the key, as a trial restore that writes nothing) and Print a year (a 6 × 9 inch book through the browser's Save as PDF; offered once each December), both made on the device (`js/journal-export.js`) (`js/journal-core.js`, `js/journal.js`) | `desk`, `journal` (writes `ledger`'s journal tick) |
| `wardrobe.html` | The Wardrobe: today's outfit, the rail, a dressing board and saved looks, fit and tailoring, the buying plan, occasions and packing | `wardrobe` |
| `todo.html` | The Errand Book: to-dos by Today / This week / Later / Someday, snooze, waiting on, done shelf, slot requests | `todo` |
| `podcast.html` | The Recording Booth: each episode's status from the WUFR Newsroom (read-only), the running order and run sheet, the music licence log, the credits and a soundboard | `podcast` |
| `reading.html` | The Reading Room: a bookcase of things to read (shelves by length, swiping sideways), a cabinet of curiosities in broad drawers, the attic (untouched for 60 days), the read pile (cleared 14 days after reading) and Filed away (read pieces kept until binned). Saved from the Chrome extension in `extension/` or Android's Share menu. Three tabs: the reading room, the Address book (`#address-book`) and the Library (`#library`): the books James owns, added by barcode scan, Open Library search or by hand, with lending and "What I took from it", plus his Goodreads shelves from its library export (`js/library-core.js`, `js/library-room.js`), and his records: the crate he owns and the record cabinet of what he wants, in Need and Someday drawers (`js/records-core.js`, `js/records-room.js`). Share makes a QR code for `crate.html`, where guests browse the crate and ask for a record (`supabase/functions/records-share`). The NAS bookcase comes from Calibre-Web on James's NAS: `nas/` holds the nightly job that posts its titles to `supabase/functions/library-nas`. The Address book: who James has been in touch with (names, routes and dates only, never messages), with New names to sort (Person, Same as…, Business, Ignore), notes to follow up on, and an Instagram import read in the browser (`js/people.js`, `js/people-import.js`; the phone logs through `supabase/functions/people-log`) | `reading`, `people` |
| `crate.html` | The shared crate: what guests see from the QR code under Share in the Library. They browse the records James owns and ask for one; no sign-in, the link's key is checked by `supabase/functions/records-share` | `reading` (through the function) |
| `clubhouse.html` | The Good Girl Clubhouse: Mara's training. This week's skills, today's three slots (breakfast, walk, after dinner) with who ticked them, a 10-rep counter that says when she's ready to move on, the walk log (scale and phases in `js/mara.js`), progress, the post's usual time and the house rules. James's first tick of a day ticks the Ledger's `mara-games` habit. Sums in `js/clubhouse.js` | `clubhouse` (shared with the household; writes `ledger` on the owner's tick) |
| `garage.html` | The Garage: both cars (the Accord and the Forester), shared with Maggie. The odometers and each car's next job, one Log sheet (service, fill-up, mileage, oil top-up, with who logged it; a service can be read from a receipt photo by `larder-ai`'s `g_receipt`, which only fills the fields in), Coming up across both cars, "when were these last done?" for the jobs that matter at high mileage, the service book, and a page per car with its jobs (intervals can be changed, put off or marked "don't know"), recalls (NHTSA's list for the make, model and year, fetched weekly, each ticked done, plus a VIN check link), the last 12 months' costs, Keep or replace, warning lights, roadside steps and how-to guides for each car (`js/car-help.js`), the Accord's Maintenance Minder codes in the Log sheet, and the owner's manual (the PDF, from Honda's or Subaru's site, is added once into the private Storage bucket `garage` from `supabase/garage.sql`, and each signed-in household device fetches a copy into IndexedDB for offline search; search in plain words, a page viewer, quick facts, bookmarks shared in `garage`; `js/manual.js`, `js/manual-file.js`, pdf.js vendored). Anything due or soon shows in the Errand Book. Job lists and sums in `js/garage.js` | `garage` (shared with the household) |
| `maggie.html` | Maggie's Study: Maggie's own front door, with the rooms she shares (Larder, Clubhouse and Garage) and a line of today's news on each. Not in the registry, so James's Study doesn't show it; the shared rooms' back links go here for a household member (`homeFor` in `js/registry.js`) | (reads `larder` and `clubhouse`) |
| `training.html` | The Training Room: food against James's own targets (Today, Food and Sleep tabs; maths in `js/food-core.js`, page in `js/food-room.js`), Peloton classes, the weights per move, lift progress, rides and the 4/2/1 week | `training` (reads `larder` recipes) |

## Touches of whimsy

Small flourishes across the rooms, each with its own switch in **Touches** (the Study's footer, or the account
sheet in any room). Switches are kept in `study` / `whimsy`. The rules they keep, and the list of them, are in
[WHIMSY.md](WHIMSY.md).

## How the data works

Every app, key and field, who writes it and what Alfred may do with it: [DATA.md](DATA.md). Building rules: [CLAUDE.md](CLAUDE.md).
What changed for Alfred: [CHANGES.md](CHANGES.md). Someday ideas: [BACKLOG.md](BACKLOG.md).

- One Supabase table, `app_data` (see `supabase/schema.sql`): a row per item, keyed by app and key
  (e.g. `ledger` / `days/2026-11-02`), private to the signed-in owner by row-level security.
- `js/sync.js` keeps a copy of each app's items on the device, queues changes made offline,
  and syncs with Supabase (live updates via Realtime) once signed in.
- `js/compat-db.js` gives the Ledger the same small `collection` / `doc` API they were written against.
- `js/shell.js` adds the sync-status pill and the account sheet (email-code sign-in, backup export/restore, sign out).
- `sw.js` caches the pages so they open without a connection.

## Setup

1. Run `supabase/schema.sql` in the Supabase SQL editor (or via the Supabase connector).
2. Put the project URL and publishable key in `js/config.js`. Both are public by design; never commit the secret key.
3. Sign-in uses Supabase's standard magic-link email (editing the template needs custom SMTP; if added, include `{{ .Token }}` and the code box works too).
4. Supabase → Authentication → URL Configuration: Site URL `https://jamessallee.github.io/alfred-apps/`.
5. GitHub → Settings → Pages: deploy from `main`, root.
6. After the first sign-in, turn off "Allow new users to sign up".
7. After the Larder is set up (below), run `supabase/allow-list.sql` and redeploy `larder-ai` and `peloton`.

## Who can get in

The pages themselves are public (GitHub Pages), but they hold no data: everything lives in Supabase behind sign-in.

- **Per-owner rules.** Each account sees only its own rows; a Larder household member also sees the owner's `larder` rows.
- **The allow-list** (`supabase/allow-list.sql`). Only accounts in `allowed_users` can read or write any table or photo,
  or call `larder-ai` and `peloton` (`alfred-notion` is the owner's only already). It is keyed by account id, so no
  addresses live in this repo. A stranger who somehow made an account would see nothing and spend nothing.
- **No new accounts.** A trigger on `auth.users` refuses every sign-up unless that email is in `signup_passes` first.
  To add someone: insert their email (lower case) into `signup_passes`, invite them, add their id to `allowed_users`
  (and `household_members` if they share the Larder), then delete the pass.
- The Notion copies, the weekly backup and pg_cron use the service role and the cron secret, so the list doesn't touch them.

## The Larder

The one app shared with another person. Everything else stays private to its owner.

- **Sharing.** `supabase/larder.sql` adds `household_members` (owner, member, app). A member reads and writes the
  owner's `larder` rows, and nothing else of theirs. `js/sync.js` treats apps in `SHARED_APPS` this way.
- **Claude.** `supabase/functions/larder-ai` is the only thing that talks to Claude; the API key is a Supabase
  secret and never reaches the pages. Every call is logged in `ai_usage`, and calls stop once the month's cap is spent.
  Recipe links are read for free when the site publishes standard recipe data; Claude only reads the page when it doesn't.
- **Nothing runs on its own.** Claude is only called when someone presses a button.

### Setting it up

1. Run `supabase/larder.sql` in the SQL editor (after `schema.sql`).
2. Add the secrets (Supabase → Edge Functions → Secrets): `ANTHROPIC_API_KEY` (from console.anthropic.com).
   Optional: `LARDER_MONTHLY_CAP_USD` (default `10`, shared with the Wardrobe), `LARDER_MODEL` (default `claude-sonnet-5-5`; `claude-opus-5-5` is about twice the cost).
3. Deploy the function: `supabase functions deploy larder-ai` (or via the Supabase connector).
4. Open the Larder, tap **House rules** and write down tastes, goals and dislikes. They live in the database, not in this repo.

### Inviting a household member

1. Add a pass first (`insert into public.signup_passes (email) values ('member_email');`, lower case), then
   Supabase → Authentication → Users → **Invite user** with their email.
2. Once they've signed in once, link them (replace both emails):
   ```sql
   insert into public.household_members (owner_id, member_id, app)
   select o.id, m.id, 'larder' from auth.users o, auth.users m
   where o.email = 'OWNER_EMAIL' and m.email = 'MEMBER_EMAIL';
   ```
   One row per shared app: repeat with `'clubhouse'` and `'garage'` for the other shared rooms.
   Then put them on the allow-list and delete the pass:
   ```sql
   insert into public.allowed_users (user_id) select id from auth.users where email = 'MEMBER_EMAIL';
   delete from public.signup_passes where email = 'member_email';
   ```
3. They open `larder.html` and add it to the home screen. They'll see the owner's list from then on.

### Saving recipes from the Share menu

- **Android (Chrome):** open the Larder, then menu → **Install app**. "Larder" then appears in the Share menu;
  sharing a recipe page opens the Larder and saves it.
- **iPhone:** websites can't join the iOS Share menu, so use a Shortcut. In the Shortcuts app: new shortcut →
  turn on **Show in Share Sheet** (accepting URLs and Safari web pages) → add **URL** with
  `https://jamessallee.github.io/alfred-apps/larder.html?url=` followed by the **Shortcut Input** variable → add **Open URLs**.
  Name it "Save to Larder". It opens in Safari, so sign in to the Larder in Safari once as well; the recipe then
  syncs to the home-screen app.

## The Errand Book and the Notion copies

- **Alfred files tasks from chat** straight into `todo` / `tasks/<id>` and, once a slot is on the calendar, sets
  `booked: { start, end }`. Quick capture in the room flags a task `triage` and `wantsSlot` for him to pick up.
- **One-way copies to Notion.** `supabase/functions/alfred-notion` copies Errand Book changes to Notion Tasks and
  Writing Desk changes to the "Writing Desk" database under the ILKWIM Writing Plan. The rooms are the master; edits
  made in Notion are overwritten. Each page nudges a copy a few seconds after an edit, and pg_cron runs one hourly.
  Which Notion page belongs to which item is kept under the app `notion` (`todo/<id>`, `desk/<id>`, `state`).
- **Weekly backup.** Every Sunday 08:00 UTC the same function attaches the full Export JSON (all rooms, no photos)
  to the "Alfred backups" page in Notion. Restore it from any room's account sheet. The scheduled calls also keep the
  free Supabase project from pausing.

- **Home Projects' "Find a time".** Home Projects (salluebs.com, a separate project) posts a house task to
  `supabase/functions/home-projects`, which adds it as a Home errand (`tasks/home-<id>`, `wantsSlot`) for Alfred to slot
  on Sunday, reads back whether it's booked or done, and can close it. The same function takes Home Projects' short
  copy of the whole house list (nightly and Sunday afternoons) into `alfred` / `house` for the Sunday plan. It needs the secret `HOME_PROJECTS_KEY` and can
  touch nothing but its own rows. Set up: make a key (`openssl rand -hex 32`), save it as `HOME_PROJECTS_KEY` in
  Supabase → Edge Functions → Secrets, hand the same key to Home Projects (never into a repo), and deploy with
  `supabase functions deploy home-projects --no-verify-jwt`. The request and reply are at the top of its `index.ts`.

### Setting it up

1. Notion → Settings → Connections → Develop or manage integrations → new internal integration. Copy its secret.
2. Share Home with the integration (••• → Connections), so it reaches Tasks, the Writing Desk database and Alfred backups.
3. Supabase → Edge Functions → Secrets: `NOTION_TOKEN` = that secret.
4. Run `supabase/notion.sql` with its placeholders filled in, and deploy with `supabase functions deploy alfred-notion --no-verify-jwt`.

## The weekly photo copy on the NAS

The Notion backup holds every room's data but no files. The files live only in four private Storage buckets:
`journal` (sealed photos), `wardrobe` (piece photos), `booth` (soundboard clips, covers) and `garage` (owner's manuals).
So once a week a small container on James's NAS (`nas/photo-backup.sh`, `nas/photo-backup.compose.yml`) copies them:

- It asks `supabase/functions/photo-backup` for the list (owner's folders only), re-checks every copy it already has
  (size and MD5), and fetches only what's new, changed or damaged, through two-minute signed links.
- It never deletes. A copy about to be replaced moves to `.replaced/<date>/`; a file gone from the Study stays.
  `manifest.tsv` beside the copies is the list as it stood.
- Journal photos stay sealed on the NAS: only the passphrase or recovery code opens them.
- Each run reports its counts to `alfred` / `photos/backup`, so Alfred can tell when a copy is overdue.
- **Trial restore, without touching anything live:** the Journal's Settings → **Check a backup** opens picked files from
  the NAS copy with the key, on the device, and shows a few. Nothing is uploaded or saved. Wardrobe photos and Booth
  clips are ordinary JPEGs and audio: open one from the NAS.

### Setting it up

1. Make a token (`openssl rand -hex 32`). Save its SHA-256 (not the token) as `alfred` / `photos/token` `{ "hash": "…", "created": "YYYY-MM-DD" }`.
2. Deploy: `supabase functions deploy photo-backup --no-verify-jwt`.
3. On the NAS: a Compose project (for example `/volume1/docker/photo-backup/`) with `photo-backup.compose.yml` as
   `docker-compose.yml`, `photo-backup.sh` beside it, and a `.env` with `PHOTO_BACKUP_URL` and `PHOTO_BACKUP_TOKEN`.
   It runs once on start, then every Sunday at about 4:30 am.

### Bringing the files back (if Supabase loses them)

Upload each folder of the copy into its bucket under the owner's id (`<owner id>/<path>`), for example with the
Supabase CLI or the dashboard, after restoring the room data from the Notion backup. Journal photos then open as
before, since the entries hold their ids and the journal key. Do it only with James's go.

## The nightly data copy on the NAS

Supabase's free plan keeps no backups we can restore from, and the Notion copy above is weekly and holds only the
rooms' rows. So every night at about 2:30 am a small container on James's NAS (`nas/data-backup.sh`,
`nas/data-backup.compose.yml`) copies all of the Study's data, and the Notion copy carries on as a second home:

- It asks `supabase/functions/data-backup` for every table in its list (`tables.js`): `app_data` whole (deleted rows
  too), Pocket's `here_items` (sealed: copied as it is, never opened), who can get in, the chore board, `ai_usage` and
  the Isle of Wend. The function reads through two service-only functions (`supabase/data-backup.sql`) and never writes
  anything but its report.
- Each night is one file, `study-data-YYYY-MM-DD.tar.gz`: a manifest, one `.ndjson` per table, the sign-in ids and
  addresses, and `study-export.json` in the Study's own Export format. The newest 30 are kept; older ones of that name
  are removed, and only after a night with no problems. Nothing else in the folder is touched.
- Each run reports its counts to `alfred` / `data/backup`, so Alfred can tell when a night was missed.
- Not in it: the vault's secrets, cron jobs and Storage files (the weekly photo copy has those).

### Setting it up

1. Run `supabase/data-backup.sql` (nothing to fill in).
2. Make a token (`openssl rand -hex 32`). Save its SHA-256 (not the token) as `alfred` / `data/token` `{ "hash": "…", "created": "YYYY-MM-DD" }`.
3. Deploy: `supabase functions deploy data-backup --no-verify-jwt`.
4. On the NAS: a Compose project (for example `/volume1/docker/data-backup/`) with `data-backup.compose.yml` as
   `docker-compose.yml`, `data-backup.sh`, `data-restore.sh` and `data-restore-trial.sh` beside it, and a `.env`
   (chmod 600) with `DATA_BACKUP_URL` and `DATA_BACKUP_TOKEN`. It runs once on start, then nightly.

### Trying a restore, and bringing the data back

- **Trial, touching nothing live:** `sh data-restore-trial.sh` on the NAS brings the newest night into a throwaway
  Postgres in Docker, checks every table came back whole, prints the counts, and throws the database away.
- **Quickest, for the rooms only:** any room's account sheet → Restore backup, with `study-export.json` from a night.
- **Everything, into a new Supabase project** (only with James's go): run `supabase/*.sql` there, sign in to the Study
  once, then `DATABASE_URL=<the new project's connection string> MAP=<old id>=<new id> sh data-restore.sh <night>`
  (`users.json` in the night says which old id was whose). It only adds rows, runs in one transaction, and refuses a
  database whose `app_data` already has rows, so it can't be pointed at the live Study by mistake. Then bring the
  files back as above.

## The duty roster (for the Ministry game)

The Ministry of Public Works is a walking and workout game James plays on his phone and watch. It is its own project
and lives outside this repo; the Study only hands it this week's workouts, read-only (James's yes, 1 Jan 2027).
`supabase/functions/duty-roster` builds the roster fresh on each ask from rows the Study already keeps and stores nothing:

- **Planned:** Alfred's "◆ Workout: …" blocks (type, and the area when the title gives one, such as "strength (legs)"),
  their time and length, and the "◆ Walk Mara" times. Nothing else from the calendar.
- **Done:** a Peloton class or watch session that day (counted once), or the Ledger's Workout tick. A class stopped
  well short is "partly"; a different kind done instead is a swap, not a miss. Exercise names only, never weights.
- **No record** for a past session is "unknown", never "skipped". A rest day in the Ledger makes its sessions "rest".
- A moved block keeps its id, so the game sees a move, not a miss. The game never changes a workout; nothing comes back.

`GET /duty-roster` with the Ministry's token: this week. `?week=next`: next week, empty until the Sunday plan books it.

### Setting it up

1. Make a token (`openssl rand -hex 32`). Save its SHA-256 (not the token) as `alfred` / `ministry/token` `{ "hash": "…", "created": "YYYY-MM-DD" }`.
2. Deploy: `supabase functions deploy duty-roster --no-verify-jwt`.
3. Give the token to the Ministry's app (never in this repo). To switch the roster off, delete the token row.

## How the rooms connect

`js/rooms.js` holds the joins; each room still owns its own store.

- **Training Room → Ledger.** A Peloton class from the last 14 days ticks that day's workout habit
  (strength wins a day with two classes, then cardio, then yoga). A day already ticked by hand is left alone,
  and each class is marked `training` / `ticked/<workout id>`, so unticking it in the Ledger sticks.
  It runs in the Ledger and the Training Room, only after both have synced; the Ledger also fetches from
  Peloton on open (at most every 30 minutes).
- **Focus Room → Writing Desk.** A session labelled Writing is logged with the ILKWIM post it was for
  (`piece` on the focus log entry): the next post by default, or another chosen under the labels. The Desk adds it up per post.
  The same session ticks the Ledger's Write habit for its day, once (marked `focus` / `ticked/<t>`, so an untick sticks).
- **Start (Study + Writing Desk → Focus log).** The two minutes between meaning to write and writing (`js/start-core.js`,
  `js/start.js`). A card on the Study's front page from half an hour before the day's "◆ Writing: …" block until 90 minutes
  after it (gone once something's written), and always at the top of the Desk. It shows the step from the block's title,
  the line James left last time ("Stopped at") and Alfred's question for the morning (`desk` `start/<date>`). Start asks how
  much is in the tank: Plenty (30 min), Some (10), Fumes (2, one sentence typed on the spot). The clock runs on the device,
  the draft opens in its own tab, and "Done for now" logs a Writing session (any length ticks Write) then asks for one line
  for next time. On WUFR worksheet days it opens the Producer's worksheet instead; nothing is written to Drive.
- **Alfred → the console (the work week).** The Load Profile usually comes in on Thursday or Friday and Alfred books the week
  then, filing the Focus Plan at `plans/<Monday>` in the `shutdown` app: `{ week, focusPlan, plannedAt, afterHours?, by: "alfred", blocks }`
  (`focusPlan` must start `FOCUS PLAN`; `blocks` is `[{ day: "YYYY-MM-DD", id, start: "HH:MM", end: "HH:MM", overflow }]` in 24-hour time,
  and the console falls back to reading the text when it's missing: see `js/study.js`). The Sunday Shutdown room that once
  owned this app was retired in December 2026; its old `shutdowns/*` records stay in Supabase as history.
- **The Study.** Every door ends in its arrow; the numbers live in today's note and the "This week" card. Today's note and the greeting are built in `js/study.js`,
  shared by the Study and the console.
- **The console.** `console.html` is for a 10-inch tablet in landscape, kept on in a kiosk browser. It runs its own Focus Room
  timer (not synced live: a session belongs to the device it started on) with the Focus Room's sounds from `js/focus-core.js`,
  logs to the same focus log, and keeps a running session in local storage so a reload picks it up. Light from 7:00 to the day's
  hard stop (from the Focus Plan, else 17:00), dark after, a dim clock from 22:30 to 6:30 (a tap wakes it for 30 seconds).
  It nudges the layout a few pixels each hour against burn-in and reloads itself when `sw.js` changes, never mid-session.
  `console.webmanifest` makes Chrome's "Add to Home screen" open it full screen and landscape, with no address bar.
  To check it in a desktop browser at 1280×800: `console.html?at=2026-11-09T14:32&theme=light` (or `dark`, `night`).

## How the pages are put together

There is no build step: each page is plain HTML with its own `<style>` and `<script type="module">`, served as it is.

- `css/base.css` holds the palette (light and dark), the type and the handful of rules every room shares. Each page links it
  just before its own `<style>`, which keeps the room's layout and anything it does differently. A page that needs a colour
  of its own sets it in its own `:root` block.
- `js/registry.js` is the one list of rooms (name, page, store, the Study's blurb). The Study's doors, the console's room bar
  and Export backup read it.
- `js/ui.js` has the small helpers (`esc`, `byId`, `qs`); `js/dates.js` has the `YYYY-MM-DD` date helpers.

### Adding a room

1. Make `<room>.html`, linking `css/base.css` and mounting the shell with `mountShell("<store>")`.
2. Add it to `ROOMS` in `js/registry.js` (and `CONSOLE_ORDER` if it belongs on the console), and its icon to `js/icons.js`.
3. Add the page to `SHELL` in `sw.js`, bump `CACHE`, and add a row to the table at the top of this file.

`node --test` fails if step 2 or 3 is forgotten.

## Checks

`node --test` (Node 22, nothing to install) runs `tests/`: the fun-money sums, reading a Focus Plan, the Peloton and
Writing auto-ticks, the errand buckets, and that the registry, `sw.js` and this README agree. GitHub runs them on every
pull request, along with `scripts/check-cache-bump.js`, which fails if a cached file changed without a new `CACHE`.

## Updating

Bump `CACHE` in `sw.js` when changing files so devices pick up the new version on the next open (the pull request check reminds you).

## The Breather

Ten minutes away from the desk (`index.html#breather`): one errand on your feet and one small wonder, for the
late-morning and 3pm dips. Open it by hand from "Ten minutes away" in the Study's footer, or let it tap the phone
(and the Pixel Watch, which shows the phone's notifications) **only just after a meeting ends** with ten free
minutes ahead, inside 11:15–12:30 or 14:30–15:45 New York time. A quiet stretch with no meetings never gets a tap,
and nor does a running Focus Room session, a weekend, or a day with an all-day "Off", "Holiday", "Away",
"Vacation" or "Leave" event. One tap per window; "Not today" on the notification quietens the rest of the day.

- Picks: `js/breather.js`, words in `js/breather-data.js`, drawings in `js/fx-breather.js`.
- Taps: `js/push.js` (the device's switch, at the bottom of the Breather page), `sw.js` (shows the notice),
  `supabase/functions/breather` (`gap.js` the rule, `notice.js` the words, `push.ts` sending, shared by any kind of tap).

### Setting it up

1. Deploy the function with verify_jwt off: `supabase functions deploy breather --no-verify-jwt`. It makes its
   VAPID key pair on first use and keeps it in the vault (`alfred_breather_vapid`): nothing to type in.
2. Run `supabase/breather.sql` (after `gtasks.sql`) to schedule the 5-minute check.
3. On the phone, open the Breather and tap "Tap me after meetings, on this device", then allow notifications.
4. To check a device, POST `{ "a": "test" }` to the function with the cron secret.

## Meditate, write and journal reminders

James asked for them (29 Dec 2026): one quiet tap at 6:30 am to meditate (opens the Focus Room) and one at 10 pm to
journal (opens the Journal), New York time. On 30 Dec he added one at 8 am to write, which opens Start on the Writing
Desk. On 31 Dec meditation went to 20 minutes twice a day: a second tap at 5:30 pm, which goes even when Meditate
is ticked. Otherwise no tap when the Ledger already has that habit ticked, never a second
tap, and nothing kept about a skipped day. Times move, or one switches off, in `study` `reminders/settings`.

- Rule and words: `supabase/functions/alfred-remind/remind.js`; sending: `supabase/functions/alfred-remind/index.ts`
  (uses the Breather's `push.ts`).
- Setting up: deploy with `supabase functions deploy alfred-remind --no-verify-jwt`, run `supabase/remind.sql`, then
  on the phone open the morning note and tap "Remind me to meditate and journal, on this device".
- To check a device, POST `{ "a": "test", "id": "journal" }` to the function with the cron secret.

## Talk to Alfred from the watch

A small Wear OS app called Alfred (`watch/`). Tap the bell (on the watch face, the tile or the app list), say anything,
and Alfred files each part in the right room: food, groceries, errands, ideas, habit ticks, what you're wearing.

- The watch's own dictation turns speech into words. The app has no microphone permission and never sees the sound.
- `supabase/functions/alfred-heard` saves the words first (`alfred` `heard/<id>`), then starts a scheduled task in James's
  Claude project, where Alfred files them. With no signal the watch keeps them and sends later.
- His answer shows on the watch if you wait, and as a push if a device has "Tell me what you filed" on.
- Under his answer on the watch is **Undo**. "Undo that" and "make it two slices" work too, by voice. If a sentence needs a
  calendar change, the watch and the Study show exactly what would change with **Yes** and **No**; nothing moves until Yes.
  Swipe away the listening screen and the last answer is there again, for twelve hours.
- **From your watch**, in the Study's footer, has everything from the last month with Undo on each thing (`js/heard.js`),
  the push switch and pairing. The front page shows only a question you haven't answered, until you do or it runs out.
  If Alfred can't be woken, the sentence waits in From your watch with a button to put it in the Errand Book: no AI
  needed.

### Setting it up

1. Deploy: `supabase functions deploy alfred-heard --no-verify-jwt`, then run `supabase/heard.sql`.
2. On claude.ai, open the scheduled task that files these, add an **API** trigger and generate its token. Save the address
   and token as the Supabase secrets `HEARD_FIRE_URL` and `HEARD_FIRE_TOKEN`.
3. Get the app: the **Watch app** check on GitHub keeps `app-debug.apk` in its `alfred-watch` download.
4. On the watch: Settings → System → About → tap Build number seven times, then Developer options → Wireless debugging.
   From a computer on the same Wi-Fi: `adb pair <ip:port>`, `adb connect <ip:port>`, `adb install app-debug.apk`.
5. In the Study, **From your watch** → **Pair a watch**, tap Pair on the watch, and say yes if both show the same code.
   The watch makes its own token; only its hash is stored. **Unpair** stops a lost watch at once.
6. To update the app, install the new `app-debug.apk` the same way. GitHub signs each build with a fresh debug key, so the
   watch may refuse it: then `adb uninstall study.alfred.watch` first, and pair again.

Each GitHub build is signed with a fresh debug key, so a newer version means uninstalling the old one and pairing again.

## The morning note on the phone

Alfred's morning note (his `alfred` `outbox/<date>`) lives in the Study; it is no longer emailed. `alfred-mail` taps the
phone and watch once, when Alfred posts it, and the tap opens the note in the Study (`index.html#morning?d=<date>`). "Alfred's morning
note" at the bottom of Today's note opens it by hand; its own switch, "Tell me when it's ready, on this device", sits
at the bottom of that sheet, separate from the Breather's. The tap goes through the Breather's wiring (`push.ts`,
same VAPID key); `alfred-mail/tap.js` has the words. Set up: deploy `alfred-mail` (`--no-verify-jwt`, it bundles
`../breather/push.ts`), then turn the switch on.

## The Wardrobe

Private to its owner, like every room except the Larder. Built for a changing size: measurements once a month,
a fit verdict on every piece, a tailoring list, and a buying plan that waits on anything worth investing in.

- **Photos.** Each piece's 480 px thumbnail goes to a private Storage bucket (`wardrobe/<user id>/<piece id>.jpg`),
  readable only by its owner, and is cached on the device so the rail works offline. The bigger photo sent to
  Claude for tagging is not kept.
- **Photo round.** "Retake the photos" on the rail steps through every piece (or one kind) to replace its photo,
  over as many sittings as it takes. New photos overwrite the old ones in Storage.
- **This morning's note.** When Alfred's morning note names its outfit by piece id, Today and the dressing board
  show those pieces with a button to put them on the board.
- **Claude.** The `w_*` actions live in `supabase/functions/larder-ai/wardrobe.ts` and share the Larder's key,
  usage log and monthly cap. Household members can't call them.
- **Looks.** The dressing board lays pieces from the rail on a figure (coat, jacket, shirt, tie, trousers, belt,
  shoes); Alfred gives a verdict and one swap. Saved looks and 👍/👎 on his outfits feed back into every later suggestion.
- **Styles.** Tags, not buckets: a piece can carry several of twelve styles (casual, smart casual, business casual,
  formal, active & outdoor, lounge, travel, conference, game day, gig & record shop, yard & DIY, occasion). Picking a
  style on the rail shows its pieces, the looks saved for it and what its capsule still lacks. Alfred suggests styles
  when he tags a new piece.
- **Fit by photo.** A photo of him wearing a piece gets a fit verdict on the clothes (never the body); the photo isn't
  kept. Pieces are flagged for a re-check once he's 10 lb lighter than when they were last checked.
- **Weather** comes from Open-Meteo (no key), for the town chosen on the Today tab.
- **Work stays out.** Occasions are a date and a dress level (Casual, Family holiday, Business casual, Formal); nothing else is asked.

### Setting it up

1. Run `supabase/wardrobe.sql` in the SQL editor (it creates the private `wardrobe` bucket and its policies).
2. Redeploy the function: `supabase functions deploy larder-ai` (it now includes `wardrobe.ts`).
3. If `LARDER_MONTHLY_CAP_USD` is set as a secret, change it to `10`; if not, the new default is `10`.

## The Training Room

Peloton classes come in on their own; you only confirm the weights.

- **Peloton.** There's no public API, so `supabase/functions/peloton` uses the unofficial one (it may break
  without warning). It logs in with the `PELOTON_USERNAME` and `PELOTON_PASSWORD` secrets (a password used
  nowhere else), and only the owner can call it (Larder household members are refused). The password is never
  logged, returned or stored.
- **What's fetched.** Each new workout is saved as `training` / `workouts/<id>`: the class, and for strength
  classes every weighted move with its tier (light, medium, heavy) and time, from the class plan. Heart rate
  comes along when a monitor was connected (the Pixel Watch reaches Peloton, so no Strava). Cardio is kept only when it is a spin class (no walks, swims, runs or outdoor rides), and rides add total output, average watts and time in each power zone.
- **What you add.** `log/<workout id>`: the weight of one dumbbell (and, optionally, reps) per move and tier,
  pre-filled from last time, and whether he held one dumbbell or two (the One/Two switch; it remembers his last
  choice per move, and a move done the unusual way gets its own line in Lifts). `settings.kit` holds the dumbbells he owns.
- **Fetching.** On opening the page (at most every 30 minutes) or with **Fetch from Peloton**. Only the last
  14 days are fetched, and only those classes ask for weights; older history isn't worth remembering weights for.
- **Muscle balance.** Peloton scores how much each class worked each muscle group. The page folds those into
  legs, core, push and pull for the last 14 days, and Alfred mentions any region under 15%.
- **Today and Food (the food log, replacing MyFitnessPal).** Today shows food eaten against the day's targets
  (calories, protein, carbs, fat, typed by James under **Targets**; dated, so old days keep old targets), what's
  left, Larder recipes whose one portion fits, and the last seven days. Food adds by barcode (the phone's camera,
  then Open Food Facts, free; an unknown barcode asks for a label photo once and remembers it in `foods/<barcode>`),
  words or a photo (Claude lists the parts, USDA prices the ones it knows, one question catches hidden oil or
  sauce), a USDA search (free), a label photo, a menu photo against what's left, quick calories, the usual list,
  combos and "same as the day before". Estimates show "≈" until a figure is corrected. Larder recipes get
  per-portion figures on request (`recipe-macros/<id>`); nothing is written to the shared Larder. The home-screen
  icon has an **Add food** shortcut (long-press it) that opens `training.html#add-food`.
- **Weight.** The Withings scale (`supabase/functions/withings`) writes each day's first weigh-in to
  `weight/<date>`, within a minute through Withings' notification and twice a day as a backstop
  (`supabase/withings.sql`). Today shows the smoothed trend in lb, a chart (2 months, 6 months, a year or all; the first pull brings the
  scale's whole history), muscle mass and body fat when
  the scale reports them, and the **real burn**: average calories on logged days over three weeks, less what the
  trend's change stands for. It appears after 10 logged days and never changes the targets.
  An optional goal weight (set on the card) adds a faint chart line and "at this pace, around …".
- **Month by month.** Today shows this month so far and the last three: food, calories out, sleep, weight and
  workouts. Each finished month is kept as `month/<YYYY-MM>` for Alfred's longer plans.
- **Watch.** The Pixel Watch (through the Google Health API, `supabase/functions/google-health`, read-only) writes
  `body/<date>`: last night's sleep with its stages, calories out, active calories, steps, resting heart rate, HRV
  and workouts. It pulls six times a day (`supabase/google-health.sql`), re-reading the last three days. Today shows
  last night and calories out, plus **Seven days** (food in, out, sleep and workouts side by side); the **Sleep** tab
  shows fourteen nights, the week's average, and quiet 14-day lines for resting heart rate and HRV (no colours, no
  score). The Weight card adds **Watch vs scale**: the watch's average calories out over the same three weeks as the
  real burn, beside it. Watch workouts that aren't a Peloton class appear in Log marked
  "watch"; one that is the same class (starting within 15 minutes) is matched to it and not shown twice. Calories
  out never change the food target.
- **Freshness and effort.** Each session gets a load from its heart rate (minutes in five zones of maximum heart
  rate, the harder zones counting more; Peloton's own zones for a class the watch didn't catch; "≈" an estimate
  from minutes and kind when there's no heart rate). A six-week and a one-week average give one word on Today:
  **Fresh**, **Building**, **Rest earned** or **Easing back**, with a 12-week chart behind a tap. **Effort this
  week** puts the week's load as a dot on the middle half of the last 12 weeks (light weeks left out and never read
  as a dip). The page keeps `fitness/<date>` for Alfred. "Bring in 90 days" pulls Peloton and watch history once.
- **Strava archive.** In the Freshness sheet, James chooses the zip Strava emails him (`js/strava-import.js`). It's
  read on the device: each activity's totals, heart rate and a route fingerprint go into `strava/<year>`, never the
  GPS points. Those sessions count in freshness, goals, the year card and Repeats; one recorded within 15 minutes
  of a Peloton or watch session is the same outing and counts once. GPX, TCX and FIT files (`js/fit.js`) are all read, heart rate second by second where the file has it.
- **Goals.** Monthly or yearly targets for minutes, distance or sessions (any kind, or one), each with a calm bar
  and "on pace" or "a little behind". Only full sessions (20 minutes unless he says otherwise) count towards a
  session goal, and light weeks trim the target. A goal can carry a Ledger bonus (25 for a month and 100 for a year
  are suggested) that lands in the week it's reached, inside the cap, and a prize: a Store thing that stays locked
  until the goal is reached, then skips the 48-hour wait. A missed goal closes quietly, and its prize is let go.
- **Repeats.** A tab for the same effort over time. Peloton classes taken again line up (output, watts, heart rate).
  Walks, runs and rides outdoors over a route seen before line up too (time, distance, pace, heart rate), and James
  can name the route. Heart rate is compared only at about the same pace. Routes are matched by a fingerprint, never
  coordinates. Nothing is ranked.
- **Your year in training.** From December to mid-January, Today shows the year's sessions and days, minutes,
  kinds, miles walked, classes taken again and goals reached, with a quiet bar per month. Nothing is stored or ranked.
  The Study's **This week** card also shows the day's freshness word and the week's effort in plain words, once the
  room has stopped learning.
- **Food and AI.** Words, photos, labels, menus and recipes go through `larder-ai` (`f_*` actions, owner only) and
  count against its monthly cap; barcode and USDA lookups cost nothing. Photos are read and dropped.

### Setting it up

1. Add the secrets (Supabase → Edge Functions → Secrets): `PELOTON_USERNAME`, `PELOTON_PASSWORD`, and for the
   food log `USDA_API_KEY` (free from fdc.nal.usda.gov/api-key-signup; without it, food figures fall back to
   Claude's estimates, marked "≈", and Search says it isn't set up).
2. Deploy the functions: `supabase functions deploy peloton` and `larder-ai` (or via the Supabase connector).
3. The scale: create a "Public API integration" app at developer.withings.com with the callback
   `https://<project>.supabase.co/functions/v1/withings`, add `WITHINGS_CLIENT_ID` and `WITHINGS_CLIENT_SECRET` as
   secrets, deploy with `supabase functions deploy withings --no-verify-jwt`, run `supabase/withings.sql`, then press
   **Connect the scale** on the Today tab.
4. The watch: in the Google Cloud project that `alfred-gtasks` uses, enable the **Google Health API**, add the scopes
   `googlehealth.sleep.readonly`, `googlehealth.activity_and_fitness.readonly` and
   `googlehealth.health_metrics_and_measurements.readonly` (and `googlehealth.location.readonly`, for route
   fingerprints only), add `https://<project>.supabase.co/functions/v1/google-health`
   as a redirect URI, and make sure the app is **In production** (in Testing, Google ends the sign-in every 7 days).
   Deploy with `supabase functions deploy google-health --no-verify-jwt`, run `supabase/google-health.sql`, then press
   **Connect the watch** on the Today tab.

## Listening history (no room)

What James played, kept in app `music` for other rooms to read (see DATA.md). `supabase/functions/listening` copies
his public ListenBrainz listens each night; older years come once from Spotify's "Extended streaming history" export.

1. Make a ListenBrainz account, connect Spotify under Settings → Music services (reconnect every six months; Spotify's
   rule), and put the username in app `music` key `settings`: `{ "listenbrainz": "<name>" }`.
2. Deploy with `supabase functions deploy listening --no-verify-jwt` and run `supabase/listening.sql`.
3. For the history: request the export at spotify.com/account/privacy, then run
   `node scripts/import-spotify-history.js <folder> > rows.jsonl`, upsert the lines for the owner, set
   `settings.spotifyUntil` to the time it prints, and POST `{ "a": "rebuild" }` to the function.

## The Recording Booth

The podcast's workbench: a monthly radio half hour (four songs played whole, spoken links between them), published in ILKWIM.

- **Episodes** (`podcast` / `episodes/<WUFR id>`) are written only by the WUFR sync: the WUFR project reads the Newsroom's
  Production Board (a Google Sheet in the show's shared Drive) each night and posts every episode's stage (Plan, Record,
  Edit, Publish, Out), record and release dates (tentative or committed), aired date, songs played with their licences and a
  Drive link to `supabase/functions/wufr-sync`, which needs the secret `WUFR_SYNC_KEY` and can write nothing else. The Booth
  shows them read-only, with when the sync last ran; stages and dates are changed on the Board, never here.
- **The Booth's own half** of each episode (`prep/<WUFR id>`, `js/wufr.js`): the running order, beds, show-notes fields,
  cover, run-sheet takes and jots. Kept apart so a sync never overwrites it.
- **Songs played** (from the sync) are re-checked against the licence log: a song missing from the log, a licence the Sheet
  and the log disagree on, and the usual share-alike and NC rules.
- **Running order** (`slots`, the Booth's half): songs from the licence log and spoken links, each timed, with a total kept
  against the running time (30 minutes unless set). Music under or around the talking (theme, stings, beds) is `uses`.
- **The crate** holds songs found but not yet checked (`tracks/<id>` with `found: true`): a link and a note. "Log it" opens
  the track sheet; once saved it leaves the crate for the licence log.
- **The licence log** (`tracks/<id>`) holds each track once: title, artist, source link, licence and version, length, the date
  downloaded, and a link to proof of the licence as it was then.
- **Checks.** Songs in the running order play whole, so ND and SA are fine there. Theme, stings and beds are changes: ND tracks
  can't be used that way, SA tracks make the episode share-alike (two different SA licences can't be mixed), and NC tracks are
  flagged while the show might earn money (`settings.paid`, on by default).
- **Run sheet** (`js/booth-runsheet.js`, "Run sheet" on the episode): full screen and big type for the tablet by the mic.
  The Record checklist, then each cue in turn: a song with its back-announcement to read, a link with its notes and its
  script's link from the Writing Desk. A stopwatch per take (space starts and stops), "Take done" saves `takes`, arrows or
  the dots move between cues, and the screen stays awake. A jot box under each cue stamps a note with the cue (and the
  take's time if the stopwatch is running); "Copy notes" at the wrap, or on the episode, copies them for the episode's doc.
- **On air already** (`js/booth-played.js`): every aired episode with its date, published link (`url`) and songs (the
  synced songs played, else the running order's). A song
  played in the last year, or an artist from the last three episodes (or one already planned), is flagged in the running
  order, the song sheet and the crate.
- **Output.** Show notes (plain for Substack, or HTML), a cue sheet with start times and a back-announcement after each song,
  and a credits roll for the sign-off.
- **Soundboard** (`js/booth-board.js`, at the top; it folds away per device). Twelve house pads made in the page with Web
  Audio (`js/booth-sounds.js`: no sound files, nothing to license) and James's own clips, recorded in the page (a minute at
  most) or uploaded (10 MB at most). Tap to play, tap again to stop; pads overlap; Stop all (or Esc) and a volume kept per
  device, so it works for a grin at the dips and as live stingers while recording. Long-press, or "Edit pads", to rename,
  recolour or delete a clip, or put a house pad away. Clips are `pads/<id>` (name and colour) with the audio in the private
  Storage bucket `booth` (`supabase/booth.sql`); each device keeps a copy in Cache Storage and plays offline.
- **Cover** (`js/booth-cover.js`, on the episode). "Copy prompt for ChatGPT" writes a picture prompt from the title, summary,
  month and songs with a fixed style line; James pastes it into the ChatGPT app and adds the picture back. The Booth draws the
  show name, number and title on a strip of tape over it and offers a 1400 px PNG. The picture is in the `booth` bucket.

## How the Booth and the Desk connect

- **Ideas** stay in the Writing Desk. "Could be WUFR" marks one that might be a radio bit (`wufr`). "Send to WUFR" sends one
  or several together, to a new episode or one already in the Booth, as an *episode starter* Google Doc in the Newsroom's
  Inbox (`supabase/functions/wufr-pitch`, acting as a Google account linked for WUFR alone, separate from the one Tasks
  and the watch use; create-only). The send sheet says which account it's sending as, with "Use another account". The ideas are then marked
  `pitched` with the doc's link, and the Booth lists them on the episode they were sent to. The Desk never reads the Drive.
  Setup: Drive API enabled and the drive scope and the function's address added to the Google Cloud project alfred-gtasks
  uses (plus the WUFR account as a test user while the project is in Testing), the secret `WUFR_INBOX_FOLDER`, then
  "Connect the WUFR Google account" in the send sheet once (Google always shows the account chooser).
- **Link scripts** are Desk pieces too. Adding a link in the running order can create a comedy piece in the Desk, and the
  running order shows its stage and writing time.
- **The Desk** tags any piece an unfinished episode uses ("On air · Ep 3 link"), linking to `podcast.html?ep=<id>`.
- **The Focus Room** lists link scripts in its writing picker, so writing time lands on the right piece and ticks Write.
- The joins are `onAir` and `radioScripts` in `js/rooms.js`.
