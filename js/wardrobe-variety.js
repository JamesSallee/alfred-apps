// The variety rule for outfit suggestions, shared by "Dress me" and (in words) the morning note.
// Since 29 Dec 2026 it also takes turns: James wants to wear everything he owns, so every outfit brings in at least
// one piece whose turn it is (never seen first, then whatever has waited longest), and shoes, belts and coats take
// turns too. Some pieces wait for their moment instead (suits, ties, jerseys, formal and out-of-season pieces).
// Wears are rarely logged, so a piece counts as "seen" on a day it was worn, or on a day Alfred suggested it and it
// plausibly went on: the first outfit of a "Dress me", any other outfit he wore, rated 👍 or put on the board, and the
// morning note's outfit. Pure functions: pieces and days in, plain lists out.
import { addDays, daysBetween } from "./dates.js";

/** Days a piece must rest after being seen, by category. Anything not listed (shoes, belt, coat, ties…) may repeat. */
export const REST = {
  "Dress shirt": 7, "Casual shirt": 7, Polo: 7, "T-shirt": 7,
  Knitwear: 4, Blazer: 4, Jacket: 4, Suit: 4,
  Trousers: 3, Chinos: 3, Jeans: 3, Shorts: 3,
};
const TOPS = new Set(["Dress shirt", "Casual shirt", "Polo", "T-shirt", "Knitwear"]);
const BOTTOMS = new Set(["Trousers", "Chinos", "Jeans", "Shorts"]);
// Look back far enough to tell whether something brought in this week had been unseen for a month before it.
export const PAIR_DAYS = 14, UNSEEN_DAYS = 30, LOOKBACK = UNSEEN_DAYS + 7;

/** Outfits from one day that count as having gone on: the first, plus any he wore, liked or boarded. */
export function countedOutfits(day) {
  const list = day?.outfits || [];
  return list.filter((o, n) => n === 0 || o.rated === 1 || o.boarded || o.worn);
}

/**
 * Every sighting in the last `LOOKBACK` days, today's earlier suggestions included:
 * [{ date, ids, via }] where via is "worn", "dress me" or "note".
 * `outfitsOn(date)` returns the stored `outfits/<date>` row; `noteOn(date)` returns the morning note's piece ids.
 */
export function sightings(pieces, today, outfitsOn, noteOn = () => []) {
  const out = [];
  const from = addDays(today, -LOOKBACK);
  const worn = new Map();
  for (const p of pieces) for (const d of p.wears || []) if (d >= from && d <= today) (worn.get(d) || worn.set(d, []).get(d)).push(p.id);
  for (const [date, ids] of worn) out.push({ date, ids, via: "worn" });
  for (let d = from; d <= today; d = addDays(d, 1)) {
    for (const o of countedOutfits(outfitsOn(d))) if (o.piece_ids?.length) out.push({ date: d, ids: o.piece_ids, via: "dress me" });
    const n = noteOn(d) || [];
    if (n.length) out.push({ date: d, ids: n, via: "note" });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The last day each piece was seen, worn or suggested, looking back as far as its wears go. */
export function lastSeen(pieces, seen) {
  const m = new Map();
  for (const p of pieces) { const w = (p.wears || []).at(-1); if (w) m.set(p.id, w); }
  for (const s of seen) for (const id of s.ids) if (!m.has(id) || m.get(id) < s.date) m.set(id, s.date);
  return m;
}

/** Categories where the seasons tag matters. T-shirts, shirts and polos go under a layer in any season. */
const SEASONAL = new Set(["Coat", "Jacket", "Shorts", "Shoes", "Knitwear", "Swimwear"]);
/** Shoes, belts and coats take turns: one seen in the last two days is asked to make way, if the weather allows. */
export const CHANGE = { Shoes: 2, Belt: 2, Coat: 2 };
const MOMENT_CATS = new Set(["Suit", "Tie", "Activewear", "Swimwear"]);

/** The season of a YYYY-MM-DD date (northern hemisphere, by month). */
export function seasonOf(date) {
  const m = +date.slice(5, 7);
  return m <= 2 || m === 12 ? "Winter" : m <= 5 ? "Spring" : m <= 8 ? "Summer" : "Autumn";
}

/** Pieces that wait for their moment rather than their turn: suits, ties, activewear, formal pieces, sports jerseys
 * and game-day kit, and seasonal pieces out of season. */
export function waitsForMoment(p, today) {
  if (MOMENT_CATS.has(p.category) || p.formality === "Formal") return true;
  if (/jersey/i.test(p.name || "")) return true;
  const st = p.styles || [];
  if (st.length && st.every((s) => ["gameday", "formal", "occasion", "active"].includes(s))) return true;
  if (SEASONAL.has(p.category) && Array.isArray(p.seasons) && p.seasons.length && !p.seasons.includes(seasonOf(today))) return true;
  return false;
}

/**
 * Whose turn it is: every piece not waiting for its moment, never-seen first, then longest waiting.
 * `dates` is every day with a stored outfit or morning note (any age); wears count too. [{ id, last }] (last null = never).
 */
export function turnQueue(pieces, today, dates, outfitsOn, noteOn = () => []) {
  const last = new Map();
  const see = (id, d) => { if (d <= today && (!last.has(id) || last.get(id) < d)) last.set(id, d); };
  for (const p of pieces) for (const d of p.wears || []) see(p.id, d);
  for (const d of new Set(dates)) {
    for (const o of countedOutfits(outfitsOn(d))) for (const id of o.piece_ids || []) see(id, d);
    for (const id of noteOn(d) || []) see(id, d);
  }
  return pieces.filter((p) => !waitsForMoment(p, today))
    .map((p) => ({ id: p.id, last: last.get(p.id) || null }))
    .sort((a, b) => (a.last === b.last ? 0 : a.last === null ? -1 : b.last === null ? 1 : a.last.localeCompare(b.last)));
}

/**
 * What "Dress me" should know: pieces still resting (with the day they're free), top-and-bottom pairings from the
 * last 14 days, and whether to bring in a piece unseen for a month (about once a week).
 */
export function varietyBrief(pieces, today, outfitsOn, noteOn) {
  const seen = sightings(pieces, today, outfitsOn, noteOn);
  const last = lastSeen(pieces, seen);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const resting = [];
  for (const p of pieces) {
    const rest = REST[p.category], d = last.get(p.id);
    if (!rest || !d) continue;
    const ago = daysBetween(d, today);
    if (ago < rest) resting.push({ id: p.id, seen: d, free: addDays(d, rest) });
  }
  const pairs = new Set();
  for (const s of seen) {
    if (daysBetween(s.date, today) >= PAIR_DAYS) continue;
    const ps = s.ids.map((id) => byId.get(id)).filter(Boolean);
    for (const t of ps.filter((p) => TOPS.has(p.category))) for (const b of ps.filter((p) => BOTTOMS.has(p.category))) pairs.add(`${t.id}+${b.id}`);
  }
  const unseen = pieces.filter((p) => REST[p.category] && (!last.get(p.id) || daysBetween(last.get(p.id), today) >= UNSEEN_DAYS)).map((p) => p.id);
  // Has a long-unseen piece been brought in during the last week? If not, today asks for one.
  const weekAgo = addDays(today, -7);
  const freshlyBack = seen.some((s) => s.date >= weekAgo && s.via !== "worn" && s.ids.some((id) => {
    if (!REST[byId.get(id)?.category]) return false;
    const before = seen.filter((x) => x.date < s.date && x.ids.includes(id)).at(-1)?.date || byId.get(id)?.wears?.filter((w) => w < s.date).at(-1);
    return !before || daysBetween(before, s.date) >= UNSEEN_DAYS;
  }));
  // Shoes, belts and coats seen in the last couple of days: take a turn with another, weather permitting.
  const change = pieces.filter((p) => CHANGE[p.category] && last.get(p.id) && daysBetween(last.get(p.id), today) < CHANGE[p.category]).map((p) => p.id);
  return { resting, pairs: [...pairs], unseen, wantUnseen: !freshlyBack && unseen.length > 0, change };
}
