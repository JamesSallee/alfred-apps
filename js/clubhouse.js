// The Good Girl Clubhouse: Mara's training, shared with the household (store "clubhouse", see js/sync.js).
// The games, the week-by-week syllabus, the three daily slots, the rep counter's sums and the post's
// usual time. Pure functions only, so they can be tested. The walk log's scale and phases live in js/mara.js.
//
// Rows: ticks/{day}/{slot} = { by, at } · reps/{id} = { day, game, where, results:[true,false,…], by, at }
//       log/{id} = a js/mara.js entry + by · post/{id} = { day, time:"HH:MM", by } · settings = { phase, since, start }

import { addDays, daysBetween, mondayOf } from "./dates.js";

/**
 * Every game: what it is in a sentence, why it matters for Mara, the steps, what good looks like and the usual
 * slip. Phase 2 games only show once she's there. `need` is what to have to hand.
 */
export const GAMES = [
  { id: "name", name: "Name game", phase: 1, need: "10 tiny treats",
    what: "Say her name; the instant she looks at you, she gets a treat. That's the whole game.",
    why: "Out on a walk, her name becomes a reliable \"look at me\" that pulls her eyes off a dog or a stranger before she gets wound up.",
    steps: ["Somewhere boring indoors, say \"Mara\" once, in a happy voice.", "The moment her eyes meet yours, say \"yes\" and hand her a treat.", "Wait until she looks away, then go again. Ten goes, then stop.", "When she's snapping round every time, try another room, then the garden."],
    good: "She whips her head round as soon as she hears her name.",
    slip: "Saying her name twice, or using it to tell her off. Once, cheerful, and only when you can pay." },
  { id: "find", name: "Find it", phase: 1, need: "A handful of treats",
    what: "Say \"find it\" and scatter treats on the ground for her to sniff out.",
    why: "Sniffing lowers her heart rate. After a scare it's the quickest way to bring her back down, and it gets her nose down and away from a trigger.",
    steps: ["Say \"find it\" and drop one treat right by your feet.", "When she's got that, say it again and scatter three or four a little further apart.", "Practise indoors first, then in the garden and on quiet walks.", "Use it on walks after any wobble, as soon as she can eat again."],
    good: "\"Find it\" makes her nose go straight to the ground, even outside.",
    slip: "Using it when she's still over the top. If she won't eat, add distance first." },
  { id: "mat", name: "Mat", phase: 1, need: "Her mat and a chew",
    what: "Teach her that lying on her mat is the best place in the house to be.",
    why: "Gives her a settled job for post time, visitors and the doorbell, and later for cafés and pubs.",
    steps: ["Put the mat down. Treat her the moment all four paws are on it.", "Then wait for her to lie down, and treat between her front paws.", "Leave a second or two between treats, then longer. Say \"free\" to let her off.", "Build up slowly to a minute, then to a minute with you moving about."],
    good: "She trots to the mat and flops down without being asked.",
    slip: "Asking for too long too soon. End while she's still lying there happily." },
  { id: "target", name: "Hand target", phase: 1, need: "10 tiny treats",
    what: "She learns to bump her nose into your flat palm when you say \"touch\".",
    why: "A way to steer her past a parked car, a gate or a passer-by without pulling on the lead, and a quick job to keep her busy.",
    steps: ["Hold a flat palm a few inches from her nose. She'll sniff it.", "The instant her nose touches, say \"yes\" and give a treat from your other hand.", "Move your hand a little to the side, then lower, then higher.", "Once she's doing it every time, add the word \"touch\" just before you offer your hand."],
    good: "She'll follow your hand across the room or round a corner.",
    slip: "Pushing your hand into her face. Let her come to it." },
  { id: "uturn", name: "U-turn", phase: 1, need: "Treats, on the lead",
    what: "On a cheerful \"Let's go!\", you both turn round and jog away together.",
    why: "It's the emergency exit when a dog or stranger appears round a corner. It has to be practised when nothing's there, so it's automatic when something is.",
    steps: ["On a quiet street, say \"Let's go!\" in a happy voice.", "Turn right round and jog a few steps the other way.", "Treat her the moment she catches up with you.", "Do a few on every walk, always when nothing's about, until it's a game she loves."],
    good: "She spins round with you before the lead goes tight.",
    slip: "Only using it when there's a trigger. Then \"Let's go!\" starts to mean trouble." },
  { id: "123", name: "1-2-3 walking", phase: 1, need: "Treats, on the lead",
    what: "Count \"one, two, three\" out loud as you walk, with a treat at your leg on \"three\".",
    why: "The rhythm keeps her eyes up, close to you and relaxed, which is handy when you have to walk past something.",
    steps: ["Walk at a normal pace, counting \"one, two, three\" out loud.", "On \"three\", put a treat right at her nose, by your leg.", "Keep the rhythm going for a block or so, then let her sniff.", "Later, use it to walk past a parked car or a dog across the road."],
    good: "She's glued to your leg, waiting for \"three\".",
    slip: "Counting too slowly. Keep it brisk so she stays with you." },
  { id: "openbar", name: "Open bar", phase: 2, need: "Lots of high-value treats",
    what: "While a stranger is in view, treats keep coming. When the stranger goes, the treats stop.",
    why: "It changes how she feels about people: strangers start to predict chicken instead of danger.",
    steps: ["Stand well back, far enough that she can still eat.", "A person comes into view: feed treats one after another.", "When the person's gone, the treats stop. Wait for the next one.", "Leave while she's still relaxed. Get a little closer only on another day."],
    good: "She sees a person and looks straight at you for chicken.",
    slip: "Getting too close. If she won't eat, stares or stiffens, add distance." },
  { id: "engage", name: "Engage-disengage", phase: 2, need: "High-value treats",
    what: "She looks at a dog, then looks back at you, and gets paid for choosing you.",
    why: "It teaches her that she can notice a dog calmly and then turn away, instead of fixating and blowing up.",
    steps: ["Start a long way from the dog, past where she reacts.", "As she looks at the dog, say \"yes\" and treat when she turns back to you.", "After a few goes, wait for her to look away by herself before you say \"yes\".", "If she won't turn back to you, you're too close. Add distance."],
    good: "A glance at the dog, then she turns back to you without being asked.",
    slip: "Saying \"yes\" while she's staring hard. Pay the turn back, not the stare." },
];

/** How the training works, in a few lines. Shown at the top of the games library. */
export const PRINCIPLES = [
  ["Below threshold", "She only learns when she's calm enough to eat. If she won't take a treat she normally loves, she's too close: add distance."],
  ["Short and often", "Three minutes, three times a day, beats a long session. Stop while she's still keen."],
  ["Pay well", "Tiny bits of chicken, cheese or hot dog. Kibble won't compete with a dog or a stranger."],
  ["Move on at 9 in 10", "Make it harder only when she gets it right 9 times in 10. If she slips, make it easier. Going back a step is normal."],
  ["Never punish", "No telling off, no lead corrections. Fear and frustration only get worse with punishment."],
  ["Easy day after a big one", "After a lunge or a snap, her stress stays high for a day or two. Sniff walks and find-it only."],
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
