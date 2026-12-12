// The Breather's picks (index.html#breather): one errand to do on your feet and one small wonder to carry.
// Pure sums, no page code. Words live in js/breather-data.js. Rules from the design
// (docs/superpowers/specs/2026-12-11-breather-design.md): nothing repeats within 14 days, the same kind never comes
// twice running, the treat at most once a week, about one wonder in four from his own cabinet of curiosities.
import { ERRANDS, WONDERS } from "./breather-data.js";
import { addDays, daysBetween } from "./dates.js";
import { isWants, isSites, isFeed } from "./reading.js";
import { weekOf, game } from "./clubhouse.js";

const SPAN = 14;
const TREAT_GAP = 7;
const CURIO_SHARE = 0.25;
const WEIGHT = { move: 1, look: 1, home: 1, treat: 0.5 };

/** What was shown lately, from `study` breather/day/<date> rows keyed by date. */
export function recentSeen(days, today, span = SPAN) {
  const from = addDays(today, -(span - 1));
  const errands = new Set(), wonders = new Set(), picks = [];
  let lastTreat = null;
  for (const [day, row] of Object.entries(days || {})) {
    if (day < from || day > today) continue;
    for (const s of row?.seen || []) {
      if (s.errand) errands.add(s.errand);
      if (s.wonder) wonders.add(s.wonder);
      picks.push({ ...s, day });
      if (s.kind === "treat" && (!lastTreat || day > lastTreat)) lastTreat = day;
    }
  }
  picks.sort((a, b) => String(b.at || b.day).localeCompare(String(a.at || a.day)));
  return { errands, wonders, kinds: picks.map((p) => p.kind).filter(Boolean), lastTreat };
}

const choose = (list, rand) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

function chooseWeighted(kinds, rand) {
  const total = kinds.reduce((t, k) => t + (WEIGHT[k] ?? 1), 0);
  let r = rand() * total;
  for (const k of kinds) { r -= WEIGHT[k] ?? 1; if (r < 0) return k; }
  return kinds[kinds.length - 1];
}

/** Fill an errand's blanks, or null when it can't be filled today. */
function fill(e, { moves, mara, rand }) {
  if (e.text.includes("{game}")) return mara ? e.text.replace("{game}", mara) : null;
  if (e.text.includes("{move}")) {
    if (!moves?.length) return null;
    const m = choose(moves, rand);
    return e.text.replace("{move}", m.name).replace("{lb}", String(m.lb));
  }
  return e.text;
}

/**
 * One errand and one wonder. `recent` from recentSeen; `moves` from liftsFrom; `curios` are Reading Room curios
 * ({ id, title }); `mara` is the name of this week's game, or null.
 */
export function pickBreather({ today, month, recent, moves = [], curios = [], mara = null, rand = Math.random }) {
  const treatOk = !recent.lastTreat || daysBetween(recent.lastTreat, today) >= TREAT_GAP;
  const fits = ERRANDS
    .filter((e) => !e.months || e.months.includes(month))
    .filter((e) => e.kind !== "treat" || treatOk)
    .map((e) => ({ e, text: fill(e, { moves, mara, rand }) }))
    .filter((x) => x.text);
  const fresh = fits.filter((x) => !recent.errands.has(x.e.id));
  const pool = fresh.length ? fresh : fits;
  let kinds = [...new Set(pool.map((x) => x.e.kind))];
  if (kinds.length > 1) kinds = kinds.filter((k) => k !== recent.kinds[0]);
  const kind = chooseWeighted(kinds, rand);
  const pick = choose(pool.filter((x) => x.e.kind === kind), rand);
  const errand = { id: pick.e.id, kind: pick.e.kind, text: pick.text };

  const freshCurios = curios.filter((c) => !recent.wonders.has("curio:" + c.id));
  let wonder;
  if (freshCurios.length && rand() < CURIO_SHARE) {
    const c = choose(freshCurios, rand);
    wonder = { id: "curio:" + c.id, text: `From your cabinet: “${c.title}”`, curio: true };
  } else {
    const freshW = WONDERS.filter((w) => !recent.wonders.has(w.id));
    const w = choose(freshW.length ? freshW : WONDERS, rand);
    wonder = { id: w.id, text: w.text };
  }
  return { errand, wonder };
}

/** The line at the top of the page. */
export const minutesLine = (minutes) =>
  `${Number.isFinite(minutes) && minutes > 0 ? `${Math.round(minutes)} minutes` : "Ten minutes"}. The desk will keep.`;

/** His latest weight per move from the Training Room's `log/*` rows (heaviest tier of the latest log). */
export function liftsFrom(rows) {
  const logs = Object.entries(rows || {})
    .filter(([k, v]) => k.startsWith("log/") && v?.moves && !v.skipped)
    .map(([, v]) => v)
    .sort((a, b) => String(a.saved_at).localeCompare(String(b.saved_at)));
  const latest = new Map();
  for (const log of logs) {
    for (const [name, tiers] of Object.entries(log.moves)) {
      const lb = Math.max(...Object.values(tiers || {}).map((t) => Number(t?.lb) || 0));
      if (lb > 0) latest.set(name, lb);
    }
  }
  return [...latest].map(([name, lb]) => ({ name, lb }));
}

/** The cabinet's curiosities from `reading` rows: kind curio, titled, not in Wants & gifts, Sites or the feed. */
export const curiosFrom = (rows) => Object.entries(rows || {})
  .filter(([k, v]) => k.startsWith("items/") && v?.kind === "curio" && v.title && !isWants(v.drawer) && !isSites(v.drawer) && !isFeed(v.drawer))
  .map(([k, v]) => ({ id: k.slice(6), title: v.title }));

/** One of this week's Clubhouse games by name (read only; nothing is ticked), or null. */
export function maraGame(day, settings = {}, rand = Math.random) {
  const names = (weekOf(day, settings).focus || []).map((id) => game(id)?.name).filter(Boolean);
  return names.length ? choose(names, rand) : null;
}

/** Where a wonder from the cabinet leads: its drawer in the Reading Room (reading.html?curio=<id>), or null. */
export const curioLink = (wonderId) => String(wonderId || "").startsWith("curio:") ? `reading.html?curio=${encodeURIComponent(wonderId.slice(6))}` : null;
