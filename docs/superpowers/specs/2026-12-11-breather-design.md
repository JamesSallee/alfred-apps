# The Breather: ten minutes away from the desk

Status: approved by James, 11 Dec 2026.

## Why

James asked what the Study is missing. His answer: **healthy dopamine.** Not a new area of life, but something good
to reach for at the moments enthusiasm dips on a working day: late morning before lunch, and around 3pm. By then
he's usually been heads-down solving problems for hours and has stopped noticing the world: that cartoons exist,
that there are beautiful fish and art, that he's breathing clearly. What has worked before: a quick workout, a
chance to shift his mindset, and sometimes an ice-cream sandwich. The examples stand for **delight, surprise and
perspective**, and getting up from the desk is part of it.

He works from home almost every day, so the garden, the freezer, the piano and Mara are a few steps away.

## Goals

- At a real gap in his day, near the two dips, one quiet tap on his phone and Pixel Watch offers about ten minutes.
- Tapping it opens one thing to go and do away from the desk, plus one small wonder to carry with him.
- He comes back topped up, not drained the way a scroll leaves him.

## Non-goals

- Not a focus timer or a Pomodoro. The Focus Room already does that.
- No new room. The Breather lives in the Study (`index.html#breather`).
- No history page, statistics or charts.

## Anti-goals (a failure even if it works)

- **Interrupting deep work.** "I'm heads down for a reason." If it ever taps him in the middle of a problem, it has failed.
- **Becoming a chore.** No streaks, ticks, points, scores or "you skipped" lines. Ignoring it costs nothing and is never mentioned.
- **Going stale.** If he sees the same errand or fact twice in a fortnight, it'll stop delighting him (WHIMSY rule 3 and rule 7).
- **Guilt about the treat.** The ice-cream sandwich is a treat. Nothing here comments on food, and the food log is untouched.
- **Anything about work** in the repo, the data or the notification text. Meetings are only times.

## Approaches considered

| | How it reaches him | Trade-off |
|---|---|---|
| A | Alfred books a 10-minute ◆ block in a gap; the calendar's own reminder taps phone and watch | Uses existing wiring, but depends on Alfred placing it each day, and the Study's Google scope is read-only so the page can't book it itself |
| **B (chosen)** | **A server job finds the gap live and sends a Web Push notification** | New plumbing (push keys, a function, a cron), but it reacts to the real day and reaches phone and watch directly |
| C | A door he opens himself | Simplest, but he won't think of it five hours deep |

**James chose B** ("maybe the push notifications, or on my watch"). On Android, a notification from the installed
Study shows on the Pixel Watch without extra work, so one build covers both.

## How it works

### 1. Finding the gap (server, every 5 minutes)

A new edge function, `breather`, run by pg_cron every 5 minutes on weekdays between 11:00 and 16:00 New York time.

- **Busy times** come from `shutdown` `plans/<Monday>` `blocks` (the week's meetings, times only, as Alfred booked
  them) and `alfred` `calendar/<today>` (James's own timed events; all-day events don't count).
- **Windows:** 11:15 to 12:30 and 14:30 to 15:45 (my call; changeable in settings, see below).
- **It fires only just after a meeting ends** (James's choice, 11 Dec): a busy block ended in the last 10 minutes,
  now is inside a window, and the next busy thing is at least 10 minutes away. A meeting ending is a natural break,
  so he's already out of the problem. A quiet stretch with no meetings gets no tap at all: heads-down time isn't on
  the calendar, and an empty slot is not a sign he's free. A meeting that ends just before a window opens counts if
  the gap reaches into the window. The text says how long he has: *"Fourteen minutes before your next thing. Want them?"*
- **Don't tap during a focus session:** if a Focus Room session is running, it waits. The Focus Room is the clearest
  sign he's heads down on purpose. Today `focus` only logs *finished* sessions (`log/<epoch ms>`), so the Focus Room
  gains a `running` row (`{ start, minutes }`, written at start, deleted at the end or after `start + minutes + 15`).
- **At most one tap per window per day.** It records the tap so a gap that persists doesn't tap again.
- **No gap, no tap**, and no mention of it anywhere.
- Only James's account gets taps. The shared rooms and Maggie are untouched.
- **Not a working day, no taps:** weekends, and any day with an all-day event whose title says Off, Holiday, Away
  or Vacation (my call). The notification also has a **"Not today"** action that silences the rest of the day.
- **The server only finds the gap and sends the tap.** The page picks the errand and the wonder on the device, from
  rooms it already syncs (the Clubhouse included), so the server never reads shared rows (my call).

### 2. The tap (Web Push)

- The Study (an installed PWA on Android Chrome) asks for notification permission once, from a "Breather" switch
  in the Study's settings, and saves its push subscription. The switch is **per device** (my call): the phone
  subscribes; the tablet console doesn't unless turned on there. The watch gets the phone's notification.
- `sw.js` gains a `push` handler (show the notification) and a `notificationclick` handler (open
  `index.html#breather`, or focus an open Study tab).
- The notification is quiet: no sound or vibration beyond Android's default for the channel, and it's tagged so a
  second one replaces the first rather than stacking.
- The VAPID key pair lives in Supabase secrets; the public half is safe to ship in `js/config.js`.

### 3. The ten minutes (`index.html#breather`)

```
  14 minutes. The desk will keep.

  ┌──────────────────────────────┐
  │  Go and find something red   │
  │  that isn't a screen.        │
  │  Take the long way back.     │
  └──────────────────────────────┘
  Carry this with you:
  "A mantis shrimp sees colours
   we have no names for."
         [ Off I go ]   [ Another ]
```

- **One errand, chosen for him.** No menu. Always something done on his feet, away from the screen. Kinds, rotated so
  the same kind rarely comes twice running:
  - *Move:* a short set built from his own moves in the Training Room (`training` `log/*`), e.g. "Ten goblet squats
    with the 35s, then the stairs twice."
  - *Look:* outside, the sky, three things he's never noticed, something red.
  - *Home:* a game with Mara (today's skill from the Clubhouse, read only, never ticked), five minutes at the piano,
    water the plants.
  - *Treat* (now and then, at most once a week): "The freezer has an ice-cream sandwich with your name on it."
- **One small wonder to carry.** A strange true fact from a list in `js/whimsy-data.js`. Now and then (about one in
  four), a piece from the Reading Room's cabinet of curiosities (`reading` items with `kind: "curio"`) by its title,
  because that cabinet is his own collection of surprises.
- **"Off I go"** closes the page (or returns to the Study). **"Another"** draws a fresh errand and wonder; no limit.
- The page also works when opened by hand, with no tap. A small "Ten minutes" link on the Study opens it any time.
- Look: the Study's warm paper and Literata, Alfred's voice in italics (`class="voice"`). It should feel like a
  postcard, not a dashboard. Phone first; fine on the tablet console.

### 4. Content rules

- At least 40 errands and 60 wonders to start, so nothing repeats inside a fortnight. A test checks the counts and
  that the last 14 days' picks aren't repeated.
- Content is general and public-safe: no personal details, nothing about work.
- Errands can carry months (no "sit in the garden" in January), as the surprises already do.

## Data (lands in DATA.md and CHANGES.md in the build PR)

All in the existing `study` app; no new tables.

| Key | Shape | Why |
|---|---|---|
| `breather/settings` | `{ on, windows: [{ from, to }], minMinutes }` | James's switch and windows. Defaults: off until he turns it on; 11:15 to 12:30 and 14:30 to 15:45; 10 minutes. |
| `push/<device>` | `{ endpoint, keys, ua, at, kinds: { breather } }` | The device's push subscription, shared by any kind of tap (James, 11 Dec: build the wiring so other rooms can use it), each kind with its own switch. Only `breather` to start. |
| `breather/day/<date>` | `{ seen: { errand, wonder, kind, at }[], notToday? }` | Written by the page: what was shown, so picks don't repeat, and "Not today". Cleared after 30 days. |
| `breather/taps/<date>` | `{ taps: [{ window, at, minutes }] }` | Written by the server only, so a window taps once. Kept apart from the page's row so the two never overwrite each other. |

Plus, in `focus`: `running` `{ start, minutes }` while a session is on (see above).

**For Alfred:** he may read `breather/day/*` to know a breather was offered, but never comments on whether it was
taken. He never writes these rows. If he books a ◆ block that covers a dip, the gap-finder treats it like any other
event.

## Live steps (each needs James's OK in the session)

1. Generate VAPID keys and add them as Supabase secrets (James types the private one in, as with earlier secrets).
2. Deploy `breather` (verify_jwt off, cron secret checked, as `alfred-gtasks` does).
3. Run `supabase/breather.sql` to schedule the cron job.
4. James turns the switch on in the Study and allows notifications.

## Builds as

Probably two PRs: (1) the page, content and the "Ten minutes" link, usable by hand; (2) push, the gap-finder and the
cron. This lets him try the ten minutes before anything taps him.

## Decided by James

- Push to phone and watch (approach B).
- Tap only just after a meeting ends; quiet days get nothing.

## Calls I made (James to check)

- The brief goes into BACKLOG.md and moves to Done in the build PR, as the contract asks.
- Per-device switch; the phone only to start.
- Days off (all-day Off/Holiday/Away/Vacation) and a "Not today" action.
- The page, not the server, picks errands and wonders.

- The windows (11:15 to 12:30, 14:30 to 15:45) and the 10-minute minimum, all changeable.
- A running Focus Room session holds the tap back.
- The treat at most once a week.
- Lives in the Study rather than as a room of its own.
- No record of whether he went: only what was offered, so picks don't repeat.

## Left to the builder

- Which Web Push library works in Supabase's Deno runtime (or hand-rolled VAPID signing).
- Exact wording of the errands and wonders, within the voice rules.
- How the errand picker weights the kinds.
