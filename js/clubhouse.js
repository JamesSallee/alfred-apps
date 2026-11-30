// The Good Girl Clubhouse: Mara's training, shared with the household (store "clubhouse", see js/sync.js).
// The games, the week-by-week syllabus, the three daily slots, the rep counter's sums and the post's
// usual time. Pure functions only, so they can be tested. The walk log's scale and phases live in js/mara.js.
//
// Rows: ticks/{day}/{slot} = { by, at } · reps/{id} = { day, game, where, results:[true,false,…], by, at }
//       log/{id} = a js/mara.js entry + by · post/{id} = { day, time:"HH:MM", by } · settings = { phase, since, start }

import { addDays, daysBetween, mondayOf } from "./dates.js";

/** Every game, with the steps that go on its card. Phase 2 games only show once she's there. */
export const GAMES = [
  { id: "name", name: "Name game", phase: 1, why: "Her name means \"look at me, good things happen\".",
    steps: ["Say \"Mara\" once, in a happy voice.", "The moment she looks at you, say \"yes\" and give a treat.", "Ten goes, then try another room."] },
  { id: "find", name: "Find it", phase: 1, why: "Sniffing calms her down. It's also the reset after any wobble.",
    steps: ["Say \"find it\" and drop a treat at your feet.", "Then scatter three or four a little further apart.", "Use it whenever she's had a moment, once she can eat again."] },
  { id: "mat", name: "Mat", phase: 1, why: "A place to settle: post time, guests, the café later on.",
    steps: ["Lay the mat down. Treat her for all four paws on it.", "Treat again when she lies down. Then wait a second or two between treats.", "Say \"free\" to let her off. Build up slowly to a minute."] },
  { id: "target", name: "Hand target", phase: 1, why: "A way to steer her past things without pulling.",
    steps: ["Hold a flat palm a few inches from her nose.", "Nose touches palm: \"yes\" and a treat.", "Move your hand around, then add the word \"touch\"."] },
  { id: "uturn", name: "U-turn", phase: 1, why: "The emergency exit, practised when nothing's there.",
    steps: ["On a walk, say \"Let's go!\" cheerfully.", "Turn right round and jog a few steps.", "Treat the moment she catches up. Practise when the street is empty."] },
  { id: "123", name: "1-2-3 walking", phase: 1, why: "Keeps her eyes up and close to you on a walk.",
    steps: ["Count \"one, two, three\" out loud as you walk.", "On three, treat right at her nose, by your leg.", "Keep the rhythm going for a block."] },
  { id: "openbar", name: "Open bar", phase: 2, why: "Strangers predict chicken. Stranger gone, chicken stops.",
    steps: ["Stand far enough away that she can still eat.", "A person appears: treats keep coming, one after another.", "Person gone: treats stop. Leave before she's tired."] },
  { id: "engage", name: "Engage-disengage", phase: 2, why: "She learns to look at a dog and choose you.",
    steps: ["Far from the dog, wait for her to look at it.", "Say \"yes\" as she looks. Treat when she turns back to you.", "If she won't turn back, you're too close: add distance."] },
];
export const game = (id) => GAMES.find((g) => g.id === id) || null;

/** Week by week, counted from the start date (7 Dec 2026 unless settings say otherwise). */
export const START = "2026-12-07";
export const SYLLABUS = [
  { focus: ["name", "find", "mat"], title: "Name, find it and mat", done: "Looks at you for her name 9 times in 10 indoors, and settles on the mat for a minute." },
  { focus: ["target", "uturn", "123"], title: "Hand target, U-turn and 1-2-3", done: "Targets and U-turns on cue 9 times in 10, indoors and in the garden." },
  { focus: ["name", "find", "mat", "target", "uturn", "123"], title: "All six, with small distractions", done: "Passes the foundation check: 9 in 10 at home, 8 in 10 in the garden." },
];
const BEFORE = { focus: ["name", "find"], title: "Getting ready", done: "Nothing to pass. Quiet walks, the name game and find-it." };
const PHASE2 = { focus: ["openbar", "engage", "uturn"], title: "Far away: open bar and engage-disengage", done: "Eats calmly at that distance 8 times in 10, then come a little closer." };

/** The week holding `day`: its number (1 = first syllabus week, 0 = before), focus games and the bar to pass. */
export function weekOf(day, settings = {}) {
  const start = mondayOf(settings.start || START);
  const n = Math.floor(daysBetween(start, mondayOf(day)) / 7) + 1;
  const phase = Number(settings.phase) || 1;
  if (phase >= 2) return { n, phase, ...PHASE2 };
  if (n < 1) return { n: 0, phase, ...BEFORE };
  // Past the three weeks and still in Phase 1: keep polishing all six, which is normal.
  return { n, phase, ...SYLLABUS[Math.min(n, SYLLABUS.length) - 1] };
}

/** The three moments a day. What each one asks for depends on the week. */
export const SLOTS = [
  { id: "breakfast", name: "Breakfast", mins: 3 },
  { id: "walk", name: "Midday walk", mins: 0 },
  { id: "evening", name: "After dinner", mins: 5 },
];
export function slotPlan(slot, week) {
  const names = week.focus.map((id) => game(id)?.name).filter(Boolean);
  if (week.phase >= 2) {
    if (slot === "walk") return "Mon, Wed, Fri: a 40-minute walk with a session at a distance. Other days: an easy sniff walk.";
    if (slot === "breakfast") return "Name game and hand target, using part of her breakfast.";
    return "Mat with a chew, and a round of find-it.";
  }
  if (slot === "breakfast") return `${names.slice(0, 2).join(" and ")}, using part of her breakfast.`;
  if (slot === "walk") return "1-2-3 walking, two practice U-turns with nothing about, and one find-it.";
  return `This week's games (${names.join(", ")}), then the mat with a chew.`;
}

/** Which slots are ticked on a day: { breakfast: {by, at}, … }. `rows` is an object of rows by key, or a getter (store.get). */
export function ticksFor(rows, day) {
  const get = typeof rows === "function" ? rows : (k) => rows[k];
  const out = {};
  for (const s of SLOTS) { const v = get(`ticks/${day}/${s.id}`); if (v) out[s.id] = v; }
  return out;
}

/** Days in the week holding `day` (Monday on, up to `day`) with at least one slot ticked, and slots in all. */
export function weekTicks(rows, day) {
  const mon = mondayOf(day);
  let days = 0, slots = 0;
  for (let d = mon; d <= day; d = addDays(d, 1)) {
    const n = Object.keys(ticksFor(rows, d)).length;
    if (n) days++;
    slots += n;
  }
  return { days, slots };
}

/** A set of reps as a rate: hits out of tries. */
export function rate(results) {
  const r = (results || []).filter((x) => typeof x === "boolean");
  return { hits: r.filter(Boolean).length, tries: r.length };
}

/**
 * Where a game stands from its sets (newest last): the latest rate, and whether she's ready to move on:
 * the last two sets of at least 8 tries each at 90% or better, in the same place.
 */
export function readiness(sets, where = null) {
  const s = sets.filter((x) => (!where || x.where === where) && rate(x.results).tries > 0)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!s.length) return null;
  const last = rate(s.at(-1).results);
  const two = s.slice(-2).map((x) => rate(x.results));
  const ready = two.length === 2 && two.every((r) => r.tries >= 8 && r.hits / r.tries >= 0.9);
  return { last, pct: Math.round((last.hits / last.tries) * 100), sets: s.length, ready, day: s.at(-1).day };
}

/** The post's usual window from logged arrivals (the last 20 weekdays' worth): earliest, typical and when to set up. */
export function postWindow(posts) {
  const mins = posts.map((p) => /^(\d{1,2}):(\d{2})$/.exec(p.time || "")).filter(Boolean)
    .map((m) => Number(m[1]) * 60 + Number(m[2])).filter((m) => m >= 6 * 60 && m <= 21 * 60);
  if (mins.length < 3) return null;
  const recent = mins.slice(-20).sort((a, b) => a - b);
  const earliest = recent[0];
  const typical = recent[Math.floor(recent.length / 2)];
  const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  return { n: recent.length, earliest: hhmm(earliest), typical: hhmm(typical), setUp: hhmm(Math.max(0, earliest - 10)) };
}

/** Who someone is, for "ticked by": the owner is James and a household member is Maggie, unless the device says otherwise. */
export const whoFrom = ({ userId, ownerId, saved }) => saved || (userId && ownerId ? (userId === ownerId ? "James" : "Maggie") : null);
