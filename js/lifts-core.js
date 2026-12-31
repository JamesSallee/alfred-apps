// How many dumbbells a move was done with (the Training Room's logger). Weights are always one dumbbell's weight;
// `held` (1 or 2) says how many were in hand. Peloton's class plan names the move and its weight tier, never a count,
// so the count is James's, remembered per move. Logs from before this have no `held`: they are left unmarked, never guessed.

// Moves done with one dumbbell by their nature. Anything else is taken to be a pair until James says otherwise.
const ONE = /goblet|single[- ]arm|one[- ]arm|\bswing|halo|windmill|turkish|suitcase|russian twist|weighted sit.?up/i;

/** The usual count for a move, from its name: 1 or 2. */
export const usualHeld = (move) => (ONE.test(move || "") ? 1 : 2);

/** The line a lift belongs to in progress: the move itself when done the usual way (or unmarked),
 *  its own line when done the other way, so one 20 lb dumbbell is never compared with a pair of them. */
export function liftLine(move, held) {
  if (held !== 1 && held !== 2) return move;
  if (held === usualHeld(move)) return move;
  return `${move} · ${held === 1 ? "one dumbbell" : "two dumbbells"}`;
}

/** What the switch starts on: this class's saved count, else the last count James chose for the move, else the usual. */
export function heldFor(move, { saved, hist = [] } = {}) {
  const fromSaved = Object.values(saved || {}).map((v) => v?.held).find((h) => h === 1 || h === 2);
  if (fromSaved) return fromSaved;
  const last = hist.filter((h) => h.move === move && (h.held === 1 || h.held === 2)).at(-1);
  return last ? last.held : usualHeld(move);
}
