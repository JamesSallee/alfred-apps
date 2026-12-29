# Whimsy: the rules

The Study has small flourishes: the window that follows the clock, doors that open, an inked tick, a marble jar,
a wax seal, a tank that keeps what you've earned. These rules keep them delightful
for years rather than tiresome in a month. Check every change against them.

The guiding line: **somewhere you want to come back to, and that's easy to be in.**

1. **Every flourish has a trigger.** It marks arriving, finishing something, or the passing of time. Nothing
   moves just to look busy.
2. **Never in the way.** Under a second, never blocks a tap (`pointer-events: none` on anything that overlays),
   and the page is usable straight away. Never hold up a link: a tap must navigate at once (delaying it broke the
   rooms on 4 Dec). The doors play on arrival, not on leaving.
3. **Rarity keeps it special.** One surprise a day. Weekly and monthly moments stay weekly and monthly. Small
   rewards can repeat; big ones can't.
4. **Nothing is ever taken away.** Misses are neutral. Nothing wilts, dies, empties or turns red. The tank's
   keepsakes and the marble jar only ever gain (a visiting fish may leave; a plant never does).
5. **One home in the code.** Switches and sound in `js/whimsy.js`; words and seasons in `js/whimsy-data.js`;
   drawings in `js/fx-*.js`. Rooms call them by name. No room keeps its own copy.
6. **Rooms differ through a few settings, not their own code.** A ground, an accent, a lettering face, set
   under `html.w-<touch>` in the room's stylesheet (that class prefix is reserved for switches: name a touch's own elements something else, or a switch class will match them). Buttons, sheets and layout stay shared.
7. **Content lives in data.** Surprises, sprigs and stamps are in `js/whimsy-data.js`, each with its months.
   Add lines there; nothing else needs touching. There must be at least 14 surprises for every month so none
   repeats within a fortnight (a test checks this).
8. **Alfred sounds like Alfred.** Short, dry, British. Never guilt, never a score. His lines carry
   `class="voice"` and appear in Literata italic. Nothing personal in the data: this repo is public.
9. **Light on the phone.** Animate only `transform` and `opacity`; never animate a filter. Pause with the tab
   hidden. Everything works offline with nothing loaded from elsewhere (the italic face falls back to Georgia).
10. **Quiet is respected.** `prefers-reduced-motion` stills everything (use `moves(id)`, not `isOn(id)`, for
    anything that moves). Sounds are off until turned on, and there is one switch for them all.
11. **Shared rooms stay shared.** In the Larder, the Clubhouse, the Garage and Maggie's Study, touches are general:
    nothing James-only, no scores, no surprises meant for him.
12. **Every touch can be retracted.** Each has a switch in **Touches** (the Study's footer, or the account
    sheet in any room). A new touch must be added to `TOUCHES` in `js/whimsy.js` with its switch, and its
    room must look right with it off.
13. **Checked every time.** Screenshot every changed room on phone and tablet, light and dark, with the touch on
    and off. Once a month, Alfred may suggest retiring one tired touch.

## The touches

| Switch | Where | What |
| --- | --- | --- |
| `scene` | Study | The window, lamp, cup and month's sprig drawn for the hour (`js/fx-study-scene.js`) |
| `surprise` | Study | One line a day from `js/whimsy-data.js`; a Dolphins game on the calendar wins |
| `tank-front` | Study | Today's aquarium under the note; tap it for the Ledger |
| `room-colours` | Every room, the Study's doors | Each room's header is a banner in its own colour with a line drawing and one brass accent (`js/fx-banner.js`, colours in `css/base.css`); a slim bar in the same colour keeps the title once you scroll. The Study's and Maggie's doors take the colour on their tile and left edge. In the Reading Room's Library, each case (office shelves, NAS, Kindle, records, Goodreads) gets a band in its own colour with its own drawing (`SHELF_ART`). Off: the shared green header and plain doors |
| `doors` | Study → every room | Arriving from the Study, a small brass doorway opens on warm light and fades while a paper veil lifts (0.85 s). The full-screen doors were too jarring (4 Dec) |
| `voice` | Every room | Alfred's lines in Literata italic |
| `pen` | Ledger | The tick draws itself in ink |
| `keepsakes` | Ledger, Study | A plant for every seven active days (up to 12); a rare fish after 24 of 30 days |
| `focus-dark` | Focus Room | Dark whatever the hour, with a brass clock face |
| `marbles` | Focus Room | A marble for each focus session today |
| `desk-paper` | Writing Desk | Ruled cream paper with a red margin |
| `seal` | Writing Desk | A wax seal when a draft is done or a piece goes out |
| `chalk` | Larder | Category names on a chalk slate; items unchanged |
| `hangers` | Wardrobe | The rail sways as you scroll |
| `odometer` | Garage | A car's odometer rolls on from the last reading this device saw (0.8 s), only when the car has gone further |
| `stamps` | Garage | The service book as ink stamps, a fresh one pressed when a service is logged; round 10,000s get a round brass stamp |
| `sound` | Ledger, Focus, Desk | A bell, a marble, a seal. Off by default |
