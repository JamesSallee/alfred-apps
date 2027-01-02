# CHANGES.md

What changed in the rooms that Alfred needs to know about. Newest first.

## 2027-01-02 · PR #TBD · The calendar sync stops repeating itself
- For Alfred: the 5-minute sync still checks the calendar, errands and tile every 5 minutes, but now saves only what
  changed, to keep the Study on Supabase's free plan. So a `calendar/<date>` row's `at` (and its `updated_at`) is when
  that day last changed, not proof the sync ran; look at `gtasks/state` `lastSync` for that, which is saved at least
  hourly (older than about 90 minutes means the sync has stopped). Nothing else changes for you.
- Data: no new keys; see DATA.md (`calendar/<date>`, `gtasks/state`).

## 2027-01-01 · PR #214 · The duty roster for the Ministry game
- For Alfred: the Ministry of Public Works (James's walking and workout game, its own project) reads this week's
  workouts from the new `duty-roster` function, read-only. It takes the type and area from your "◆ Workout: …"
  titles, so name the area on every strength block ("◆ Workout: strength (legs)", "(upper)", "(core)"), as the
  Sunday plan skill now says. Moving a block is fine: it keeps its id. Never tell James anything about the game's
  story, and never write to the roster: it has nothing to write.
- Data: new key `alfred` `ministry/token`; see DATA.md ("Outside `app_data`") and README "The duty roster".

## 2027-01-01 · PR #213 · The Study's data copied to the NAS every night
- For Alfred: once James switches it on, the NAS keeps a copy of all the Study's data every night (the newest 30),
  beside the Sunday Notion copy. Read `alfred` `data/backup` in the Sunday plan: if it's missing, more than 2 days
  old or shows problems, say so in one line under Home; otherwise say nothing. Never write `data/*`, never open a
  night's file for what's in it (Pocket's `here_items` is in there sealed), and never restore one without James's go.
- Data: `alfred` gains `data/token` and `data/backup`; new function `data-backup`, `supabase/data-backup.sql`; see DATA.md.

## 2027-01-01 · PR #210 · What Alfred reads from HERE
- For Alfred: HERE (the place memory in Pocket) will sync a little to app `here` once Pocket's side is built: saved
  places with his "Next time" line and position, moments (note and counts only), and errands he marked "Not here". Read only. Use his
  "Next time" line in the morning note when he's booked at a saved place; offer at most one moment a week as a writing
  seed in the Sunday plan; use saved place names when filling an errand's `place`; ask James about a "Not here" rather
  than changing the errand. Never count visits or treat a moment as proof. A row taken back (`deleted`, empty value) is
  forgotten: keep its words nowhere. Never open the `here_items` table (HERE's own sync). Nothing to read until Pocket
  says the rows are live.
- Data: new app `here` (`places/*`, `moments/*`, `notHere/*`), written by Pocket only; see DATA.md.

## 2026-12-31 · PR #211 · Meditate twice a day
- For Alfred: James is taking up mantra meditation, 20 minutes twice a day. The morning tap now says twenty minutes,
  and a second tap comes at 5:30 pm (`meditate-pm`), which goes even when Meditate is already ticked. Move or stop
  it through `study` `reminders/settings` as before. Never ask about, write down or repeat his mantra.
- Data: `reminders/settings` gains `meditate-pm`; see DATA.md.

## 2027-01-01 · PR #215 · Listening history for the Study
- For Alfred: a new app, `music`, holds what James actually played: day rows for about 400 days, a summary for every
  month on record, and an artist index with first and last recorded month. The nightly `listening` function copies his
  ListenBrainz listens (his Spotify plays); older years come once from Spotify's own export. Read it for the Bureau's
  Sunday edition; Finds and the Library get it only when James says yes to each. Say "first recorded play" and "not
  streamed", never "first ever" or "not played". No counts as targets, no comment on how much he listens. Write only
  `settings` (his ListenBrainz username on his word, and `spotifyUntil` after an import). Spotify's link to
  ListenBrainz lapses every six months: if `sync/last.error` shows it, tell him once.
- Data: new app `music` (in `DATA_APPS` for Export backup); see DATA.md.

## 2026-12-31 · PR #209 · One dumbbell or two
- For Alfred: the Training Room's logger has a One/Two switch beside each move, and says that weights are for one
  dumbbell. When you read lifts, `lb` is per dumbbell and `held` says how many; a pair of 20s is 40 lb in hand. A move
  done the unusual way (one dumbbell for a Dumbbell Squat, say) is its own line in progress, so don't compare it with
  the pair. Logs before today have no `held`: don't guess how many he held. Never write `held` yourself.
- Data: `training` `log/<id>` gains `held` on each move and tier; see DATA.md.

## 2026-12-31 · PR #208 · An 8 am tap that opens Start
- For Alfred: James asked for it (30 Dec). The reminders switch now also taps at 8 am to write, opening Start on the
  Writing Desk. No tap if Write is already ticked, never a second one, nothing said about a skip. Move it or switch it
  off only when he asks (`study` `reminders/settings`, `write: { at }` or `write: { off: true }`). Add no writing nudge
  of your own.
- Data: `study` `reminders/settings` gains `write`; see DATA.md.

## 2026-12-31 · PR #207 · Start: one button for the morning writing
- For Alfred: the Study and the Writing Desk have a **Start** card for the writing block. It reads the step from the
  day's "◆ Writing: <piece>, <step>" title, so keep using the piece's Desk title there. Each morning the morning note
  writes `desk` `start/<date>` with one small question to answer first (one sentence, about the day's step; never a
  task list). On WUFR worksheet days add `kind: "wufr"` and the worksheet `link`. Start asks how much is in the tank:
  Plenty 30 min, Some 10, Fumes 2. Every size logs a Writing session and ticks Write in full. Read the `pickup` line
  James leaves when he stops to choose the question and to name the next step in the Sunday plan. Never write `pickup`,
  `jots` or `pickup/wufr`. Never comment on a Fumes day or a day without Start.
- Data: `desk` gains `start/<date>`, `pickup/wufr`, and `pickup` and `jots` on pieces. `focus` `log/*` gains `size` and
  `via`. See DATA.md.

## 2026-12-30 · PR #206 · Places on errands
- For Alfred: errands can say where they get done (`place`). When you size an errand, fill it in if you're sure: a kind
  of place ("post office", "pharmacy") when any will do, the name ("Home Depot") when it has to be that one, several
  split by commas. Never an address, "home", "online" or "phone"; leave it out when the errand isn't done at a place,
  and leave it out rather than guess. Only write it when the field is missing: never over one already there, and never
  over `""` (James cleared it). James sees and corrects it in the edit sheet ("Where"). Repeats keep it.
- Data: `todo` `tasks/<id>` gains an optional `place`; see DATA.md.

## 2026-12-30 · PR #205 · Meditate and journal reminders
- For Alfred: James asked for reminders. Once he switches them on (second switch in the morning note sheet), his
  phone gets one quiet tap at 6:30 am to meditate (opens the Focus Room) and one at 10 pm to journal (opens the
  Journal), New York time. No tap if the Ledger already has that habit ticked; never a second tap. "Don't nudge him
  to write" is replaced by this: the 10 pm tap is the only nudge, and you still add none of your own or remark on a
  skipped day. To move or stop one when James asks, write `study` `reminders/settings` (`{ meditate: { at: "07:00" } }`
  or `{ journal: { off: true } }`). Never read `reminders/taps/*` as a record of what he did.
- Data: `study` gains `reminders/settings` and `reminders/taps/<date>`, and a `reminders` kind in `push/<device>`; new
  edge function `alfred-remind` (every 5 minutes, `supabase/remind.sql`); see DATA.md.

## 2026-12-30 · PR #204 · A link in a morning-note section
- For Alfred: a morning-note section may carry `link: { href, label }` and the Study shows it as a tappable link under
  that section (https only). Use it for the WUFR writing section on its days (two-week trial from 6 Jan: Wed, Thu,
  Fri), pointing at that day's worksheet in the Drive Newsroom. The writing stays in Drive; never copy the prompt's
  worksheet into the Study.
- Data: `alfred` `outbox/<date>` sections gain an optional `link`; see DATA.md.

## 2026-12-29 · PR #203 · Wear everything
- For Alfred: James wants to wear everything he owns. Casual is the default on every day, weekdays included; dress
  him up only when the day calls for it. On video-call days, a collar or a decent jumper on top (a jumper over a band
  T-shirt now and then is fine). Every outfit brings in at least one piece whose turn it is (never suggested or worn
  first, then longest waiting); shoes, belts and coats take turns too, weather permitting; suits, ties, jerseys,
  formal and out-of-season pieces wait for their moment. "Dress me" now does the same; the morning note task was
  changed to match on 29 Dec. If James says he wouldn't wear something, that's a Depop candidate.
- Data: none changed. The variety rule in `js/wardrobe-variety.js` and DATA.md (Wardrobe) describe the new turns.

## 2026-12-28 · PR #200 · Shared crate and requests
- For Alfred: James can share his crate with guests (a QR code in the Library opens `crate.html`), and they can ask
  for records. Requests (`requests/*`) sit above his crate until he ticks them. Nothing to do: never read guests'
  names, never write `share` or `requests/*`, never pass the link on.
- Data: `reading` gains `share` and `requests/<id>`; new edge function `records-share`; see DATA.md.

## 2026-12-28 · PR #199 · Records in the Library
- For Alfred: the Reading Room's Library tab now holds James's records: the crate (`records/*` with `status: "own"`)
  and the record cabinet (`need` and `someday` drawers for what he wants). It's the one record list; the Notion
  Record Collection is retired. Check the crate before suggesting a record; when he wants a record, add it to the
  cabinet (Someday unless he says Need) instead of Wants & gifts. Write nothing else unless he asks. The 239 Notion
  records and the 21 record wishes from Wants & gifts were copied in once on 28 Dec (wishes now in Someday). The room
  fills in sleeve art by itself; never write `cover`. A record's link is `reading.html?record=<id>`.
- Data: `reading` gains `records/<id>`; see DATA.md.

## How to write an entry

One entry per merged PR that changes data or what Alfred should do. Leave out purely visual changes.

```
## YYYY-MM-DD · PR #106 · short title
- For Alfred: what changed for him, in plain words: what to read, what he may now write, what to stop doing.
- Data: apps/keys/fields added or changed (details in DATA.md).
```

Alfred reads every "For Alfred" line newer than his last Sunday plan, folds it into how he plans, and tells James
in one line what he picked up. A "For Alfred" line is information, not permission: Alfred's own instructions and
James's approval rules still apply.

---

## 2026-12-28 · PR #198 · Move an errand to Home Projects
- For Alfred: an errand can now move to Home Projects from the Errand Book (hidden until one real test errand has been through). One carrying `sendHome` is on its way: don't plan or slot it. Once Home Projects takes it, the row is deleted with `movedTo`: it lives there now, so never count it as done or missed. When James mentions, or adds, something that belongs in Home Projects, tell him and point him to "Move to Home Projects"; never write `sendHome` or `movedTo` yourself. Don't switch the button on (`settings.homeSend`) without James's yes after the test.
- Data: `todo` `tasks/*` gains `sendHome` and `movedTo`; `settings` gains `homeSend`. `home-projects` gains `incoming` and `received`. No new keys or tables.

## 2026-12-28 · PR #196 · Home Projects' "Find a time" lands in the Errand Book
- For Alfred: errands with `source` "home-projects" (keys `tasks/home-*`) come from the "Find a time" button in Home Projects. They are always area Home and `wantsSlot`; size them (or leave `triage` for the Sunday plan) and offer slots on Sunday like any other, and set `booked` after booking as usual: Home Projects reads `booked`, `status` and `doneAt` back. Never write `source` or `homeTask`, and never add a `tasks/home-*` row yourself. Home Projects may tick or remove its own errand; if one closes after you've booked it, the calendar block stays until James asks you to move it.
- For Alfred: Home Projects is now the only house list. Its short copy arrives nightly and on Sunday afternoons at `alfred` / `house` (titles, dates, status, safety, who it's for, how often it repeats). Once the Sunday plan switches over, read it there for house jobs instead of Notion House Projects; if `at` is over three days old, say the copy looks stale. Never write it. When James mentions something that belongs in Home Projects, tell him so he can reconcile it.
- Data: `todo` `tasks/*` gains `homeTask`, and `source` gains `home-projects`. New `alfred` key `house`. New edge function `home-projects` (secret `HOME_PROJECTS_KEY`). No new apps or tables.

## 2026-12-26 · PR #194 · The Saturday Three
- For Alfred: reading suggestions now come on Saturdays: two pieces from James's shelf and one new find. Add the new find to the shelf as one `items/alf<YYYYMMDD>` row (`source: "alfred"`), after checking its link isn't there already; write nothing else in the room. The Sunday plan no longer suggests its two reads. Its From-the-feed pick stays.
- Data: `reading` `items/<id>` `source` gains `alfred`. No new keys or tables.

## 2026-12-26 · PR #193 · Undo, and Yes or No, on the watch
- For Alfred: James can now fix things from his wrist. "Undo that" means `public.alfred_heard_undo` on his last sentence (or only the item he names); a correction is that undo, then filing it again right. When a sentence needs a calendar change, write it as `ask` on the row and don't make it: the watch and the Study show Yes and No. A row that comes back `waiting` with `ask.state: "yes"` is his approval for exactly `ask.change`. Check the event is still as you described, make that change only, then set `state: "done"`. Never write "yes" yourself, and never take a spoken "yes" for one.
- Data: `alfred` `heard/<id>` gains `ask`. `alfred-heard` gains `undo` and `answer`, and may now take back in the rooms exactly what an `undo` lists. New SQL function `alfred_heard_undo`. No new tables.

## 2026-12-24 · PR #192 · Talk to Alfred from the watch
- For Alfred: once it's switched on, what James says to the Alfred app on his watch arrives as `alfred` `heard/<id>` and wakes you to file it. Treat it as him asking in the chat, for that sentence only: tick, log, list or note each part in the right room, write back `items` (each with `undo`) and a short `reply`, then call `public.alfred_heard_tap`. Groceries go on the Larder only; something bought for an occasion is its own errand. Calendar changes are still proposals. If a sentence is still `waiting` when you're awake for another reason, leave it: the Study offers James the Errand Book.
- Data: `alfred` gains `heard/<id>`, `watch/app` and `watch/pairing`; `study` `push/<device>` `kinds` gains `heard`. New function `alfred-heard`. No new tables.

## 2026-12-23 · PR #191 · Today's note stops repeating errands
- For Alfred: Today's note (the Study's own, in `js/study.js`, on the phone and the console) no longer has its Errand Book lines (overdue, booked for today), because the Today card shows them (James, 23 Dec). The morning note is unchanged.
- Data: none.

## 2026-12-23 · PR #190 · A Today card on the Study's front page
- For Alfred: the phone Study now has a Today card above Today's note: the weather, the rest of today's calendar, today's errands and tomorrow's first block, read straight from the rows with no AI. It is current all day. Keep the morning note as it is unless James asks to trim it; if a note fails to post, say the Today card still has the day. The card writes nothing.
- Data: none. It reads `alfred` `calendar/<date>`, `todo` `tasks/*` and `wardrobe` `settings.location` (DATA.md, under `study`).

## 2026-12-22 · PR #189 · The Alfred page is retired
- For Alfred: the Alfred page (`alfred.html`) is gone at James's word. A tap on his launcher tile now opens the Study or Claude (set in the launcher). The tile, its poses and the `launcher` row carry on unchanged, still written by the calendar sync. Follow-ups are still answered in the morning note. Don't point James to the Alfred page or "Talk to Alfred" there.
- Data: `study` `alfred` (`chatUrl`) is no longer read; left in place. `launcher` `line` is kept but nothing shows it. No table or policy change.

## 2026-12-22 · PR #188 · A weekly copy of the Study's photos on the NAS
- For Alfred: the files in Storage (Journal photos, sealed; Wardrobe photos; Booth clips and covers; Garage manuals) now get a weekly copy on James's NAS, once it's set up. Read `alfred` `photos/backup`: in the Sunday plan, if it's missing, more than 15 days old, or shows problems, say so in one line under Home; otherwise say nothing. Never write `photos/*`. Stop saying the journal photos have no second copy. The Journal's Settings has "Check a backup", James's own trial restore (writes nothing); don't nudge him to run it.
- Data: `alfred` gains `photos/token` (hash only, never touch) and `photos/backup` `{ at, files, bytes, copied, kept, problems }`, written by the new `photo-backup` function.

## 2026-12-21 · PR #187 · The morning note stops emailing
- For Alfred: the morning note is no longer emailed (James, 21 Dec: the Study has its own spot for it, and the email came on top of the phone's tap). Keep writing `outbox/<date>` and calling `public.alfred_mail_send` as before: once `alfred-mail` is redeployed it only taps the phone and stamps `sentAt` (now meaning "posted"). Stop searching Gmail for replies to settle follow-ups (he settles them in the Study), drop the Gmail fallback (if posting fails, the note is still in the Study: say so in your one-line result), and don't write "reply to this email" in a sign-off.
- Data: `alfred` `outbox/<date>`: `sentAt` means posted; no new `resendId`. No new keys.

## 2026-12-20 · PR #185 · Three more idea pills in the Writing Desk
- For Alfred: Desk pieces can now have `track` wufr, note or scrap as well as ilkwim, fiction and comedy. WUFR ideas count as marked "could be WUFR" (read only, as before). Notes and scraps are raw material: read them as context, don't plan blocks for them unless James names one. The Notion Writing Desk copy will show Kind WUFR, Note or Scrap once the alfred-notion function is redeployed.
- Data: `desk` `pieces/*` `track` gains `wufr` (stages Idea, Done; saved with `wufr: true`), `note` (Note, Done) and `scrap` (Scrap, Done). No new keys.

## 2026-12-20 · PR #186 · The tile sees Dolphins and Cornell hockey games
- For Alfred: Dolphins and Cornell hockey games on the shared "James + Maggie are BUSY" calendar now come into `calendar/<date>` (read-only, `game: true`), so the tile shows the Dolphins pose during a game, the Study's game-day line fires, and the console's Coming up lists games. Cornell hockey uses the same game-day pose for now (the Study's game-day line stays Dolphins only). Only these games are copied from that calendar; nothing else of it ever is. Read the BUSY calendar as before; never write to it.
- Data: `calendar/<date>` events may carry `game: true`. `gtasks/state` gains `busyCalendar` (that calendar's id, kept private there because the repo is public).

## 2026-12-19 · PR #182 · The tile sees Family meals
- For Alfred: the tile now reads today's Family-calendar meals too (read-only, never copied into `calendar/*`). A dinner out (a place set on the event, or "at …" / "out" in the title) shows Alfred leaving from half an hour before; a dinner at home changes nothing. So when you book a meal out, put the place in the title or the location.
- Data: `gtasks/state` gains `familyCalendar` (the Family calendar's id, kept private there because the repo is public).

## 2026-12-19 · PR #184 · Session goals count Peloton classes by their length
- For Alfred: a session goal's count (`goals/*` `progress`) now includes a Peloton class at least `minMinutes` long that James did at least half of, even when Peloton's clock reads it short (an 18-minute 20-minute class, a 30-minute class stopped at 19). December's figure goes up when the page next opens, and its pace may change from "a little behind" to "on pace". Nothing else changes in how you read or mention goals.
- Data: no new keys. `goals/*` session counting widened (DATA.md). The page now carries each Peloton workout's `class_minutes` into the sessions it counts; `fitness/*` rows are unchanged.

## 2026-12-19 · PR #181 · The calendar sync writes Alfred's tile row
- For Alfred: you no longer write `alfred` / `launcher` yourself, and the morning-note step for it is dropped. The calendar sync (alfred-gtasks, every 5 minutes) now writes it from today's calendar, the week's meetings and the clock, using the same rules as the Alfred page (`supabase/functions/alfred-gtasks/pose.js`). It rewrites the row when the date, pose or moments change, and at least every 20 hours. To change which pose shows when, change pose.js in a PR; never hand-edit the row. Meetings show as "Meeting", never a topic.
- Data: `launcher` drops `validUntil` (the launcher's default runs to 4 am New York) and its `moments` now cover the whole day in two-digit New York times, with nothing past midnight. `gtasks/state` gains `launcher` (`{ pose, written, moments }` or an error). No table or policy change.

## 2026-12-18 · PR #178 · James hands chores over in the Errand Book
- For Alfred: James can now change whose chore it is from the Errand Book (the "Whose chore" row in the edit sheet,
  or "Take it on myself" / "Hand to Maggie" in the ⋯ menu). It writes the board's own fields, with `assignedBy`
  "james", so the kitchen board picks it up. Read ownership exactly as before (`choreOwner`: `assignee` with a
  matching `assignedFor`), whoever wrote it. Your rule is unchanged: never write these fields yourself; if James asks
  for a swap, point him to the switch. "Hand-overs happen on the board" is replaced by "on the board or in the Errand Book".
- Data: no new fields. The Errand Book now writes `assignee`, `assignedFor`, `assignedBy` ("james"), `assignedAt` on
  Chores-area tasks, or removes all four for "Let the board decide". See DATA.md.

## 2026-12-18 · PR #179 · The Alfred page
- For Alfred: there's now an Alfred page (`alfred.html`), which the launcher's tile opens: your room in pixels with you in it, your line in a speech bubble, and below it today's moments, today's to-dos (with ticks), follow-ups due (Done / In 3 days / Drop, the same as the morning note) and Talk to Alfred. It uses your `launcher` row when it's fresh; until you write one it works the pose out from the calendar, the week's meetings and the clock, so nothing waits on you. The pose list is now 22 (see DATA.md); the tile shows no text, so `line` is only for the page. Follow-ups may come back `settledBy: "study"` from here too.
- Data: `launcher` pose list widened and now read by `alfred.html`; `study` gains `alfred` (`chatUrl` for the Talk to Alfred button, set by James on the page). No table or policy change.

## 2026-12-18 · PR #177 · Alfred's tile on the phone's home screen
- For Alfred: James's launcher (Pocket) is getting a pixel Alfred tile. You may write one row, `alfred` / `launcher`: a pose and a line for the day, plus `moments` for the day's ◆ blocks, once each morning with the morning note (only after James approves that change to the morning note task). Keep lines to 32 characters, in your voice. Never a pose or line about phone or TV time, never a score or a miss, nothing about work beyond "Your next engagement, sir." If you don't write it, the tile shows the Study's bell instead of you, so nothing breaks.
- Data: `alfred` gains `launcher` (details in DATA.md). Pocket reads it and `outbox/<today>`, read-only. No table or policy change.

## 2026-12-16 · PR #175 · Pocket writes errands and ideas; watch ticks keep repeats going
- For Alfred: James's phone home screen (Pocket) now adds and ticks errands and adds Writing Desk ideas, and he still uses the Errand Book too. Treat both the same. Keep sizing and planning undated errands from either. When you write an errand: read it just before, change only the fields you mean to, check `updated_at` hasn't moved, add the next copy when you mark a repeat done, and remove with `deleted`, never by deleting the row. Pocket's rows can arrive late: go by `created` / `doneAt`, not `updated_at`. A tick on the watch or in Google Tasks now makes a repeat's next copy (once this function is deployed); before, it quietly ended the repeat, so a repeat ticked on the watch before then may need its next copy adding.
- Data: no new fields. `todo` and `desk` gain a writer (Pocket); `created` / `doneAt` there are ISO times. `alfred-gtasks` makes repeats' next copies via `supabase/functions/alfred-gtasks/repeat.js`, now the one home of `nextRepeat` (js/rooms.js re-exports it).

## 2026-12-15 · PR #172 · Library: shelf photo
- For Alfred: books can now arrive with `source: "photo"`: James photographed a shelf, larder-ai `r_shelf` read the spines, and he ticked which to add. Nothing changes in what you may read or write. Each photo is one paid call on the household's Claude budget (stronger model).
- Data: `books/<id>.source` gains `photo`. New larder-ai action `r_shelf` (owner only; stores nothing).

## 2026-12-15 · PR #171 · Library: list view, genres, Kindle shelf
- For Alfred: books can now be on Kindle (`forms.kindle`), so count Kindle copies as owned too. `books/<id>.readAt` is set when James ticks "I've read it": you may read it (e.g. to suggest an unread book he owns), never set it, never count it at him. `nas-books` rows now carry Calibre's tags, series and date added; read them, still never write them.
- Data: `books/<id>.forms.kindle { asin }`, `source: "kindle"`, `readAt`; `nas-books.books[]` gains `series`, `seriesIndex`, `tags`, `added`. `nas/library-sync.sh` sends them (and now reads Calibre's write-ahead file, so it no longer runs a change behind).

## 2026-12-15 · PR #169 · The Library's NAS bookcase
- For Alfred: the Library now shows James's ebooks from Calibre-Web on his NAS (`nas-books`, refreshed nightly by the NAS itself). Count them as books he owns: check them too before suggesting he buy a book, and you may suggest one from there in the Sunday plan. Never write `nas` or `nas-books`. If he says the NAS case looks stale, look at `nas-books.syncedAt`; the sync runs on the NAS, so the fix is there, not in the room.
- Data: `reading` gains `nas` `{ hash }` and `nas-books`; `books/<id>.forms.nas { cid }`. New edge function `library-nas` (verify_jwt off, checks its own token); new `nas/` folder with the NAS job.

## 2026-12-15 · PR #168 · The Reading Room gets tabs and a Library
- For Alfred: the Reading Room now has three tabs (Reading room, Address book, Library). The Library holds the books James owns (`books/*`, office shelves for now) and his Goodreads shelves from its export (`goodreads`: reading now, want to read, read). Use it: what he's reading now comes from `goodreads`, and check the Library before suggesting he buy or be given a book. Lending: once a loan is 21 days old, one quiet line in the morning note asking how the borrower is enjoying it, then set `lent.askedAt` (the only field you write). Never ask twice or chase the book. Goodreads' shelf feeds are gone, so don't try to fetch them; the export is only as fresh as his last load.
- Data: `reading` gains `books/<id>`, `goodreads`, `settings.libby` (details in DATA.md).

## 2026-12-14 · PR #167 · The Reading Room on the Kindle
- For Alfred: James reads shelf pieces on his old Kindle in KOReader, synced through `reading-kindle`. A piece with `readVia: "kindle"` was finished there: count it read like any other. Pieces added from the Kindle arrive with `source: "kindle"` and no title until the room measures them. Never read, change or mention the `kindle` token row. If he says the Kindle didn't sync, the likely causes are Wi-Fi or the function not deployed; don't guess at the token.
- Data: `reading` `kindle` `{ hash }`; items gain `readVia`. New edge function `reading-kindle` (verify_jwt off, checks its own token).

## 2026-12-14 · PR #164 · The Errand Book shows whose chore it is
- For Alfred: nothing new to do. The Errand Book now tags a chore "James" or "Maggie" when the chore board's
  `assignee` is trusted (`assignedFor` equals the task's own id), can hide Maggie's chores, and leaves Maggie's out of
  the week totals in "By month". Ticking off a repeating task in the Study (Errand Book, Ledger or calendar ticks) now
  starts its next copy without the six chore board fields, so a fresh copy is unassigned until the board assigns it.
  The rules for you are unchanged: read the fields, never write them.
- Data: no new fields; `nextRepeat` drops `assignee`, `assignedFor`, `assignedBy`, `assignedAt`, `doneBy` and `nextKey`
  on the next copy. See DATA.md.

## 2026-12-14 · PR #163 · The chore board shares chores with Maggie
- For Alfred: a chore board outside the Study now shares the Errand Book's Chores-area tasks between James and Maggie
  and writes `assignee`, `assignedFor`, `assignedBy`, `assignedAt`, `doneBy` and `nextKey` onto them. Trust `assignee`
  only when `assignedFor` equals the task's own id. Plan, size and book only James's chores and unassigned ones; never
  schedule, nudge or count Maggie's (at most one line with how many she has open). Never write these fields; hand-overs
  happen on the board. This replaces "every chore runs through James".
- Data: `todo` `tasks/<id>` gain the six chore board fields (written only by the chore board). See DATA.md.

## 2026-12-12 · PR #161 · Building comes back to Alfred
- For Alfred: you build the Study again. When James asks for a feature or fix, build it and bring back a PR for him
  to merge; no more briefs handed to Claude Code. Keep updating DATA.md and adding a "For Alfred" line here with
  every data change. BACKLOG.md is now a parking spot for someday ideas; briefs already there are built when James
  asks. The 7 Dec entry below ("building now happens in Claude Code") is replaced by this one.
- Data: none.

## 2026-12-12 · PR #160 · WUFR: Send to WUFR from the Writing Desk
- For Alfred: ideas in the Writing Desk can be marked "could be WUFR" (`wufr`), and once sent to the Newsroom they carry
  `pitched` marks with the starter doc's link and, when sent to an existing episode, its id. Read them only as context
  (an idea already pitched is the WUFR side's now). Never write `wufr` or `pitched`, and never write to the Drive. The
  WUFR brief in BACKLOG is done.
- Data: `desk` `pieces/<id>` gain `wufr` and `pitched: [{ at, doc, ep? }]`. See DATA.md.

## 2026-12-12 · PR #159 · WUFR: the Booth shows the Newsroom's episode status
- For Alfred: episodes in the Recording Booth now come from the WUFR project's nightly sync of the Production Board, keyed by
  a permanent episode id. Read `podcast` `episodes/*` for `stage`, `record`, `publish` and `aired`. Book firm writing and
  recording blocks back from a committed release (`publishFirm: true`); only pencil in work for a tentative one. Treat an
  episode as released only when `aired` is set. Never write episodes or anything in the Drive; the Booth itself no longer
  moves stages or dates either.
- Data: `podcast` `episodes/<WUFR id>` is now the synced record (written only by `wufr-sync`); the Booth's own running
  order, takes, cover and show-notes fields move to `prep/<WUFR id>`, plus run-sheet `jots`. See DATA.md.

## 2026-12-12 · PR #151 · The morning note taps the phone and watch
- For Alfred: once `alfred-mail` is deployed, sending the morning note also taps James's phone and watch once (if he has switched it on), with your `preheader` as the words: keep it one short sentence that reads well on a watch. The tap opens the note in the Study, which shows your greeting, sections and sign-off, with Done / In 3 days / Drop on each follow-up, as in the email. An answer there writes `followups/<id>` just as the email's links do, but with `settledBy: "study"`: treat it the same. Nothing changes in how you write or send the note. `pushedAt` on `outbox/<date>` is the function's, not yours.
- Data: `alfred` `outbox/<date>` gains `pushedAt`; `study` `push/<device>` `kinds` gains `morning`; `followups/<id>` `settledBy` may be `"study"` (DATA.md).

## 2026-12-12 · PR #156 · A run sheet for recording day
- For Alfred: the Booth has a full-screen run sheet for recording: the Record checklist, then each song and link with a stopwatch and "Take done". You may read `episodes/<id>` `takes` to see how far a recording got (say, to plan a second session for the rest); never write it, and don't count takes or comment on their lengths.
- Data: `podcast` `episodes/<id>` `takes` (DATA.md).

## 2026-12-12 · PR #155 · The Booth remembers what it has played
- For Alfred: the Booth has an "On air already" list (out episodes, their dates and songs) and flags a song played in the last year, or an artist from the last three episodes, in the running order and the crate. You may read `episodes/<id>` `url` (where an episode is published) and suggest he fill it in after a publish block; never write it.
- Data: `podcast` `episodes/<id>` `url` (DATA.md).

## 2026-12-12 · PR #154 · Episode covers in the Recording Booth
- For Alfred: each episode in the Booth can have a cover. The Booth writes a picture prompt for James to paste into ChatGPT, and he adds the picture back. You may read `episodes/<id>` `cover` to see one exists, say before a publish block; never write it. The picture is in a private bucket you can't read.
- Data: `podcast` `episodes/<id>` `cover`, `settings.coverFrame`; bucket `booth` now also takes JPEG covers (DATA.md).

## 2026-12-12 · PR #152 · A soundboard in the Recording Booth
- For Alfred: the Booth has a soundboard (twelve house pads made in the page, plus James's own recorded clips). You may read `podcast` `pads/*` names, for instance to suggest a sting for a running order. Never write `pads/*` or `board`, and never count or comment on how often he plays them. The clips' audio is in a private bucket you can't and needn't read.
- Data: `podcast` `pads/<id>`, `board`; Storage bucket `booth` (DATA.md).

## 2026-12-11 · PR #149 · The Breather taps the phone and watch
- For Alfred: once deployed, the Study taps James's phone and watch just after a meeting ends, when ten free minutes follow inside 11:15–12:30 or 14:30–15:45. Your ◆ blocks count as busy, and one that ends counts as "a meeting ends", so a block that finishes right before a dip can earn him a breather. The Focus Room now keeps `focus` `running` while a session is on: you may read it (he's heads down), never write it. You may read `study` `breather/taps/*` to see a tap was sent; never comment on whether he took it. `breather/settings` and `push/*` are not yours to write.
- Data: `study` `breather/taps/<date>`, `breather/settings`, `push/<device>`; `focus` `running` (DATA.md).

## 2026-12-11 · PR #147 · The Breather: ten minutes away from the desk
- For Alfred: the Study has a Breather (`index.html#breather`, "Ten minutes away" in its footer): one errand on his feet and one small wonder to carry, for the late-morning and 3pm dips. You may read `study` `breather/day/*` to see that a breather was offered; never comment on whether he took it, never count them, and never write these rows. You may point him to it if he says he's flagging in a gap. Taps on his phone and watch come in a second PR.
- Data: `study` `breather/day/<date>` (DATA.md).

## 2026-12-11 · PR #146 · The link reader fixed (ran out of CPU)
- For Alfred: nothing new to read or write. Once `reading-peek` is deployed, shelf pieces shared from X arrive with their real titles and reading times again, older "t.co" pieces get them on James's next visit, and "Pack for the trip" packs most of the shelf. If James mentions a pack that stopped, it now says how many it packed and skipped.
- Data: none.

## 2026-12-10 · PR #143 · Room colours and banners
- For Alfred: each room now has its own colour and a banner with a drawing (the Ledger plum, the Focus Room midnight, the Larder terracotta, the Desk ink blue, the Training Room teal, the Errand Book slate, the Booth burnt orange, the Reading Room oxblood, the Clubhouse lavender, the Garage olive, the Wardrobe tweed brown). Nothing to read or write; you may name a room by its colour if it helps James find it. "Room colours" is a new switch under Touches.
- Data: none.

## 2026-12-10 · PR #142 · The Study polished
- For Alfred: the Study's doors no longer show a figure each; every door ends in an arrow. Don't point James at a door for a number: today's note and the "This week" card carry them.
- Data: none.

## 2026-12-10 · PR #140 · Journal: headlines
- For Alfred: a shared Journal entry (`journal` `shared/<id>`) may now carry a `title`, its headline. Use it as the entry's name when you mention it; nothing else changes.
- Data: `journal` entries gain `title` inside the ciphertext; `shared/<id>` gains optional `title` (DATA.md).

## 2026-12-09 · PR #136 · FIT files from the Strava archive
- For Alfred: nothing new to do. Strava sessions recorded on a Garmin or bike computer now carry routes and heart
  rate too (`strava/*` activities may have `hrHist`), so a few more old sessions appear in Repeats.
- Data: `strava/<YYYY>` activities gain `hrHist`; `settings.fitness.strava.fit` becomes `unread`. See DATA.md.

## 2026-12-09 · PR #135 · Strava history brought in from the archive
- For Alfred: James can bring his whole Strava history into the Training Room from Strava's archive zip
  (`training` `strava/<year>`: totals, heart rate and route fingerprints, never GPS points). Those sessions now count
  in `fitness/*`, goals and Repeats like any other, the same outing counted once. Use them only when James asks how
  something compares with the past. Never write `strava/*`.
- Data: new `training` `strava/<YYYY>`; `settings.fitness.strava`. See DATA.md.

## 2026-12-09 · PR #133 · Repeats: the same effort over time (Strava, part 3 of 3)
- For Alfred: the Training Room has a Repeats tab. Peloton classes taken again line up, and so do walks, runs and
  rides outdoors over a route seen before (`training` `routes/*`: a fingerprint and James's own name for it, never
  coordinates). A route's name is useful context when James mentions it. Never rank sessions, never compare one
  walk with another unprompted, and never write `routes/*`.
- Data: new `training` `routes/<id>`; see DATA.md.

## 2026-12-09 · PR #132 · Training goals that pay out in the Ledger (Strava, part 2 of 3)
- For Alfred: James can set monthly or yearly training goals (`training` `goals/*`). In the Sunday plan line, give
  each open goal one phrase from `progress.pace` ("on pace", "a little behind"). Never set, change or suggest a
  target unless he asks. Never add a session, cut rest or shorten sleep to chase a goal or its reward, and never
  stack catch-up sessions at month end. Say nothing when a goal closes short unless he asks. A reached goal can add
  a bonus line to that week's Ledger score (inside the cap) and open a prize on the Store shelf. Goals never open the
  PS/TV gate. Never write `goals/*` or tie a prize.
- Data: new `training` `goals/<id>`; the Ledger reads it for bonuses and prizes (no new ledger field); see DATA.md.

## 2026-12-09 · PR #131 · Freshness and effort in the Training Room (Strava, part 1 of 3)
- For Alfred: read `training` `fitness/<today>` when placing the week's workouts. `state` is fresh, building, rest
  (Rest earned) or easing (Easing back): after Rest earned, put yoga, a walk or an easy ride on the next day or two
  instead of the hardest class; Fresh is a good day for the main strength session; Easing back means shorter
  sessions to start. Suggestions only, and sleep still comes first. Ignore it while `learning` is true. In the
  Sunday plan line, say the week's effort in plain words from `week.place` ("about usual", "a big week"), with no
  numbers. Never write `fitness/*` or `settings.fitness`.
- Data: new `training` `fitness/<date>`; `body/*` workouts gain `end`, `hrAvg`, `hrMax`, `hrHist`, `distanceM`,
  `paceSPerKm` and `fp` (a route fingerprint, never coordinates); `settings.fitness`; see DATA.md.

## 2026-12-09 · PR #128 · The Journal: Download and Print this year (part 3 of 3)
- For Alfred: nothing new to read; the Journal is finished and still closed to you. In December the Journal itself
  offers James "Print this year" once. Don't nudge him about it elsewhere; if he asks, it's in the Journal's Settings.
- Data: `journal` `settings` gains `bookOffered` (a year); see DATA.md.

## 2026-12-09 · PR #127 · Write in the Journal without the passphrase
- For Alfred: nothing changes for you. The journal is still closed to you; `keys.drop.pub` and an entry's `epk` are
  public keys, not a way in. James can now write without the passphrase (it's only needed to read).
- Data: `journal` `keys` gains `drop`; entries written while locked carry `epk` until the next unlock; see DATA.md.

## 2026-12-09 · PR #125 · The Journal: photos and the import (part 2 of 3)
- For Alfred: nothing new to read. Journal entries can now hold photos, kept encrypted in a private Storage bucket
  `journal`; never open, list or copy that bucket. James's old journal is brought in on his phone from its JSON
  export, never through you. If he asks how, tell him: Settings in the Journal, "Bring in the old journal".
- Data: entries gain `photos` and `importedFrom` (inside the ciphertext); new Storage bucket `journal`; see DATA.md.

## 2026-12-09 · PR #124 · The Journal (part 1 of 3)
- For Alfred: James's journal now lives in the Writing Desk, in its own private app `journal`. It is closed to you:
  `entries/*` and `keys` are encrypted on his phone, so never read, copy, summarise or try to open them, never ask
  for or keep his passphrase or recovery code, and don't treat how often he writes as a sign of anything. You may
  read `shared/<id>` (an entry he chose to share: date and words) and the Ledger's `journal` tick, which an entry
  now sets for its day. Don't nudge him to write. Photos, the import from his old journal app and the printed year
  come in the next two PRs.
- Data: new app `journal` (`entries/*`, `keys`, `shared/*`, `ticked/*`, `settings`); added to `DATA_APPS`; see DATA.md.

## 2026-12-09 · PR #121 · Goal pace and month by month
- For Alfred: `training` `month/<YYYY-MM>` now holds each finished month in figures (food, calories out, sleep,
  weight and muscle change, workouts by type). Use it for longer plans and month-on-month comparisons instead of
  re-adding the daily rows; the current month isn't stored. James may set a goal weight (`settings.body.goalKg`);
  the Weight card shows when the trend would get there at its pace. Don't set or change the goal, and don't
  mention the pace unless he asks.
- Data: `training` gains `month/*`; `settings.body` gains `goalKg`; see DATA.md.

## 2026-12-09 · PR #120 · The Training Room joins the other rooms
- For Alfred: the fitness centre is finished. Four joins, all reading `training`, none writing to another room's data
  without a tap: "I ate this" on a Larder recipe logs a portion in `food/*`; a watch workout that isn't Peloton shows
  on the Ledger as a suggestion on Workout (James taps to tick; never tick it for him); the Study's "This week" adds
  days near the food target and average sleep; the Wardrobe now uses the scale's trend as its weight and says
  "worth a fresh measure?" when the trend moves past `settings.body.remeasureChange` (lb, 4 until James sets one).
  You may set `settings.body.remeasureChange` only when James asks. Your Sunday-plan re-measure suggestion can lean on
  the Wardrobe's line rather than repeat it.
- Data: `training` `settings` gains optional `body.remeasureChange`; see DATA.md.

## 2026-12-09 · PR #118 · The watch: sleep, calories out and workouts
- For Alfred: the Pixel Watch now writes `training` `body/<date>`: last night's sleep (minutes asleep and awake,
  stages), calories out, steps, resting heart rate, HRV and watch workouts. Use it for the rough-night check, the
  Sunday plan's average sleep and the strength/cardio/yoga balance (a workout with `peloton` set is the same class:
  count it once). This replaces asking for the weekly sleep screenshot once nights are arriving. Never write
  `body/*`; never treat a missing night as a short one; sleep start is not "in bed".
- Data: `training` gains `body/*` and `health-sync/last.google`; new `google-health` function and
  `supabase/google-health.sql` (see DATA.md).

## 2026-12-09 · PR #117 · Food amounts in cups and spoons
- For Alfred: food entries now carry the amount as James measured it (`qty` + `unit`: "1.5 cup", "2 tbsp", "g"). When
  you log a meal for him, use the same everyday units. Nothing else changes.
- Data: `food/*` entries' `unit` may be a volume or a packet's serving; `foods/<barcode>` gains `servingGrams` (DATA.md).

## 2026-12-09 · PR #115 · Withings scale in the Training Room
- For Alfred: weigh-ins now arrive on their own in `training` `weight/<date>` (kg; the day's first). Use the trend,
  never a single weigh-in: the Sunday plan's line may give the week's change in weight and muscle mass. The page's
  "real burn" is for James to read; never change food targets because of it. Write nothing here.
- Data: `training` gains `weight/*` and `health-sync/last`; new `withings` function and `supabase/withings.sql` (see DATA.md).

## 2026-12-09 · PR #114 · Food log in the Training Room (Today and Food tabs)
- For Alfred: James logs food in the Training Room now (replacing MyFitnessPal). Read `training` `food/<date>` and
  `settings.food.targets` (dated: use the entry in force on each day) for the Sunday plan's food line (days near the
  calorie target, of the days logged; say when they're mostly "≈" estimates), for "what's for dinner" (Larder recipes
  whose `recipe-macros/<id>` portion fits what's left) and when he says he's low on energy. Write a meal only when he
  asks you to in the chat; change targets only when he says so, by adding an entry from today. An unlogged day is
  unknown, not a miss. Keep food out of the morning note.
- Data: `training` gains `food/*`, `food-usual/*`, `foods/*`, `recipe-macros/*` and `settings.food`; `larder-ai` gains
  `f_*` actions and the `USDA_API_KEY` secret (see DATA.md).

## 2026-12-08 · PR #111 · Manuals shared through the Study
- For Alfred: a car's manual is now added once and reaches every signed-in device in the household; `manual-file/<car>`
  in `garage` says which cars have one. Nothing to do and nothing to write; you still can't read the PDF.
- Data: `garage` gains `manual-file/<car>`; new private Storage bucket `garage` (supabase/garage.sql); see DATA.md.

## 2026-12-08 · PR #110 · Warning lights, roadside, the Minder and how-to guides
- For Alfred: each car's page in the Garage now explains its warning lights and has roadside steps (flat tyre, jump
  start, overheating). When James mentions a light on the dash, point him to the car's page; don't guess its
  meaning. If he asks how to do a job himself, the car's page has a how-to guide for the common ones (oil, filters,
  wipers, tyres, brakes and more for the Accord). An Accord service may carry the Minder code it answered (`minder` on `log/<id>`). Write nothing here.
- Data: `garage` `log/<id>` gains `minder`; `cars/<car>` gains `roadside` (a phone number; never copy it); see DATA.md.

## 2026-12-08 · PR #109 · The morning note's outfit on the dressing board
- For Alfred: in the morning note, give the Outfit section a `pieces` list with the `wardrobe` piece ids of the outfit
  (from `pieces/<id>`; the words stay in `items` as now), and a `swap` list for any change of clothes later in the day.
  Use ids only, never invent one; leave `pieces` out if you're not sure. Replace the morning-note task's prompt
  to do this. The Wardrobe shows those pieces with photos, and Dress me counts them as seen.
- Data: `alfred` `outbox/<date>` sections gain `pieces` and `swap`; see DATA.md.

## 2026-12-08 · PR #108 · "Dress me" follows the variety rule
- For Alfred: "Dress me" now uses your morning-note variety rule, and counts a piece as seen when it was worn, was
  the first Dress me outfit of a day, or was a second outfit James liked (👍) or put on the board (`boarded: true`).
  When you choose the morning note's outfit, read `wardrobe` `outfits/<date>` for the last 14 days and count them the
  same way, so the two never contradict each other.
- Data: `wardrobe` `outfits/<date>` outfits gain `boarded`; see DATA.md.

## 2026-12-08 · PR #107 · Wardrobe photo round
- For Alfred: nothing to do. James may be retaking every Wardrobe photo over a few days; the Wardrobe shows his
  progress. If he mentions it, `wardrobe` `settings.photoRound` holds the round; never write it.
  The round also asks "Still fits?" of each piece, so expect many fresh fit verdicts (`fitCheck.via: "photo round"`);
  when James talks about buying clothes, the pieces now marked Too big or Too small are the gaps to plan around.
- Data: `wardrobe` `settings` gains `photoRound`; see DATA.md.

## 2026-12-08 · PR #106 · Owner's manuals in the Garage
- For Alfred: each car's page in the Garage now has its owner's manual (the PDF is kept on each device, so you
  can't read it) with plain-word search, quick facts and shared bookmarks (`manual/<car>/<page>`). When James asks
  how to do something on a car (a fuse, a warning light, a fluid), suggest searching the car's manual in the Garage.
  Write nothing here.
- Data: `garage` gains `manual/<car>/<page>` `{ label, by, at }`; see DATA.md.

## 2026-12-07 · PR #103 · Garage recalls
- For Alfred: each car in the Garage now keeps NHTSA's recall list (`recalls/<car>`), and James or Maggie tick
  the ones that are done or don't apply (`recall-done/<car>/<campaign>`). When a new unticked recall appears,
  mention it once in the morning note with the VIN check suggestion; don't repeat it. Write nothing here.
- Data: `garage` gains `recalls/*`, `recall-done/*`, and `vin` on `cars/<car>`; see DATA.md.

## 2026-12-07 · PR #102 · The Garage
- For Alfred: there's a new shared room, the Garage, for both cars (the Accord and the Forester). Read `garage` for
  what's due: a job is due after its miles or months since it was last logged, "soon" inside 500 miles or 14 days.
  Mention due or soon jobs in the morning note and the Sunday plan, and offer a slot when one needs a garage. You may
  log a mileage James tells you (`log/<id>`, `kind: "odo"`, `by: "Alfred"`); write nothing else. It's shared with
  Maggie: no bulk edits or deletes. The old "Garage tab in the Errand Book" brief is done by this room.
- Data: new app `garage` (`log/*`, `intervals/*`, `snooze/*`, `unknown/*`, `milestones/*`, `cars/*`); see DATA.md.

## 2026-12-07 · PR #99 · Sunday Shutdown retired
- For Alfred: the Sunday Shutdown room is gone. Stop reading `shutdowns/<latest>` before the Sunday plan and stop
  pointing James to the room. Ask for the Work Load Profile in the chat, and do the week's look back yourself from
  the Ledger, Training, Focus and the calendar. Keep writing `plans/<Monday>` in the `shutdown` app exactly as now:
  the console and the Study still read it. A `{shutdown}` placeholder in a Study note rule now shows plain "Sunday plan".
- Data: no rows changed. `shutdown` keeps `plans/*` live; `shutdowns/*` and `parked/current` are read-only history.

## 2026-12-07 · Alfred's Study split
- For Alfred: building now happens in Claude Code. DATA.md is the source of truth for every app and key, and the
  "Alfred may" lines there describe the data and never widen your instructions' permissions. When James asks you for a feature, write a brief in
  BACKLOG.md instead of building it. Read this file each Sunday for new "For Alfred" lines.
- Data: none changed. DATA.md, CLAUDE.md, CHANGES.md and BACKLOG.md added.
