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
    slip: "Saying her name twice, or using it to tell her off. Once, cheerful, and only when you can pay.",
    trainer: { page: "Basic Skills › Name recognition", note: "Decide what her name means (for us, \"look at me\") and say it once. If she doesn't look, she isn't being stubborn: you asked for more than she could manage just then." } },
  { id: "find", name: "Find it", phase: 1, need: "A handful of treats",
    what: "Say \"find it\" and scatter treats on the ground for her to sniff out.",
    why: "Sniffing lowers her heart rate. After a scare it's the quickest way to bring her back down, and it gets her nose down and away from a trigger.",
    steps: ["Say \"find it\" and drop one treat right by your feet.", "When she's got that, say it again and scatter three or four a little further apart.", "Practise indoors first, then in the garden and on quiet walks.", "Use it on walks after any wobble, as soon as she can eat again."],
    good: "\"Find it\" makes her nose go straight to the ground, even outside.",
    slip: "Using it when she's still over the top. If she won't eat, add distance first.",
    trainer: { page: "Games and Fun › Find It", note: "Use it on walks whenever she's stressed or hesitant. Keep it easy and follow her to the treats." } },
  { id: "mat", name: "Mat", phase: 1, need: "Her mat and a chew",
    what: "Teach her that lying on her mat is the best place in the house to be.",
    why: "Gives her a settled job for post time, visitors and the doorbell, and later for cafés and pubs.",
    steps: ["Put the mat down. Treat her the moment all four paws are on it.", "Then wait for her to lie down, and treat between her front paws.", "Leave a second or two between treats, then longer. Say \"free\" to let her off.", "Build up slowly to a minute, then to a minute with you moving about."],
    good: "She trots to the mat and flops down without being asked.",
    slip: "Asking for too long too soon. End while she's still lying there happily.",
    trainer: { page: "Learning to Relax › Go to Mat, Relaxation", note: "Scatter crumbly, \"good enough\" treats slowly on the mat and watch for her relaxing: a sigh, a rolled hip, her chin going down. Feed generously each time she softens a bit more." } },
  { id: "target", name: "Hand target", phase: 1, need: "10 tiny treats",
    what: "She learns to bump her nose into your flat palm when you say \"touch\".",
    why: "A way to steer her past a parked car, a gate or a passer-by without pulling on the lead, and a quick job to keep her busy.",
    steps: ["Hold a flat palm a few inches from her nose. She'll sniff it.", "The instant her nose touches, say \"yes\" and give a treat from your other hand.", "Move your hand a little to the side, then lower, then higher.", "Once she's doing it every time, add the word \"touch\" just before you offer your hand."],
    good: "She'll follow your hand across the room or round a corner.",
    slip: "Pushing your hand into her face. Let her come to it.",
    trainer: { page: "Basic Skills › Hand Target, Ping Pong", note: "If she hesitates, give her a moment to think before you take your hand away. Ping Pong, with two of you taking turns to call her to your hand, is the fun version and helps her recall." } },
  { id: "uturn", name: "U-turn", phase: 1, need: "Treats, on the lead",
    what: "On a cheerful \"Let's go!\", you both turn round and jog away together.",
    why: "It's the emergency exit when a dog or stranger appears round a corner. It has to be practised when nothing's there, so it's automatic when something is.",
    steps: ["On a quiet street, say \"Let's go!\" in a happy voice.", "Turn right round and jog a few steps the other way.", "Treat her the moment she catches up with you.", "Do a few on every walk, always when nothing's about, until it's a game she loves."],
    good: "She spins round with you before the lead goes tight.",
    slip: "Only using it when there's a trigger. Then \"Let's go!\" starts to mean trouble.",
    trainer: { page: null, note: "The notebook promises an \"emergency U-turn\" but never writes it up. This is the standard version." } },
  { id: "123", name: "1-2-3 walking", phase: 1, need: "Treats, on the lead",
    what: "Count \"one, two, three\" out loud as you walk, with a treat at your leg on \"three\".",
    why: "The rhythm keeps her eyes up, close to you and relaxed, which is handy when you have to walk past something.",
    steps: ["Walk at a normal pace, counting \"one, two, three\" out loud.", "On \"three\", put a treat right at her nose, by your leg.", "Keep the rhythm going for a block or so, then let her sniff.", "Later, use it to walk past a parked car or a dog across the road."],
    good: "She's glued to your leg, waiting for \"three\".",
    slip: "Counting too slowly. Keep it brisk so she stays with you.",
    trainer: { page: "McDevitt's Pattern Games › 123 Treat", note: "Put the treat down by your foot on \"three\". If something catches her eye, wait and let her look before she comes back to the game." } },
  { id: "openbar", name: "Open bar", phase: 2, need: "The squeeze bottle, or lots of high-value treats",
    what: "While a stranger is in view, treats keep coming. When the stranger goes, the treats stop.",
    why: "It changes how she feels about people: strangers start to predict chicken instead of danger.",
    steps: ["Stand well back, far enough that she can still eat.", "A person comes into view: feed treats one after another.", "When the person's gone, the treats stop. Wait for the next one.", "Leave while she's still relaxed. Get a little closer only on another day."],
    good: "She sees a person and looks straight at you for chicken.",
    slip: "Getting too close. If she won't eat, stares or stiffens, add distance.",
    trainer: { page: "Leash Reactivity › Squeeze Bottle, How to Use It", note: "The trainer calls it \"Dogs = Meatballs\". Wait for Mara to see the trigger first, then feed towards it so she eats while she watches. Keep feeding even if she barks: you're changing the feeling, not paying the bark." } },
  { id: "engage", name: "Engage-disengage", phase: 2, need: "High-value treats",
    what: "She looks at a dog, then looks back at you, and gets paid for choosing you.",
    why: "It teaches her that she can notice a dog calmly and then turn away, instead of fixating and blowing up.",
    steps: ["Start a long way from the dog, past where she reacts.", "As she looks at the dog, say \"yes\" and treat when she turns back to you.", "After a few goes, wait for her to look away by herself before you say \"yes\".", "If she won't turn back to you, you're too close. Add distance."],
    good: "A glance at the dog, then she turns back to you without being asked.",
    slip: "Saying \"yes\" while she's staring hard. Pay the turn back, not the stare.",
    trainer: { page: "Leash Reactivity › Engage Disengage", note: "Play for 1 to 5 minutes, then take a break. Three to five good goes in a row before you move a step or two closer." } },
  // From the trainer's notebook: extras that aren't in the weekly syllabus, for walks and handling.
  { id: "magnet", name: "Magnet", phase: 1, extra: true, need: "A fistful of soft treats",
    what: "Her nose stays glued to a closed fist of treats while you steer her through a tight spot.",
    why: "For the places you can't back away from: a vet's waiting room, a narrow path, a dog coming the other way with no room to cross.",
    steps: ["At home, when nothing's happening, hold a closed fist of soft treats at her nose.", "When her nose touches your fist, open your fingers a little and let her nibble one.", "Move your hand a few inches at a time, letting her nibble as she follows. Build up to a few steps, then across a room.", "Out and about, use it to get her past something you can't avoid, feeding as you go."],
    good: "She follows your fist as if it's on a string, eyes on the food rather than the trigger.",
    slip: "Expecting it to teach her anything. It's for getting through. Practise on quiet days so it's easy when you need it.",
    trainer: { page: "Leash Reactivity › Magnet Technique", note: "The trainer is clear this is management only: Mara learns nothing from it, but it keeps her with you and feeling good." } },
  { id: "shadow", name: "Shadow handling", phase: 1, extra: true, need: "Lots of small treats, on the lead",
    what: "Circle a table or a bin with her at your side, paid at your hip, until next to you is the best place to be.",
    why: "It builds the habit of moving with you, and away from things, so passing a trigger becomes a dance you've already rehearsed.",
    steps: ["Walk a circle round the dining table with her on the outside, bringing each treat from your hip down to her mouth.", "At first, a treat for nearly every step. No treat if she jumps for it.", "If she surges ahead, slide your hand down the lead, take two steps back together, and pay her for coming back with you.", "Change direction, make the circles big and small, then try it faster, even at a jog."],
    good: "She sticks to your leg at every speed and every turn.",
    slip: "Long sessions. A couple of minutes a day, every day, even once she's good at it.",
    trainer: { page: "Leash Reactivity › Shadow Handling", note: "Practise every day for a couple of minutes, then in busier places, and only later near triggers." } },
  { id: "sniff", name: "Go sniff", phase: 1, extra: true, need: "A walk, and a few treats",
    what: "A good sniff becomes her reward for walking nicely beside you.",
    why: "Sniffing calms her, and it means you can pay her with the world rather than with a treat every few steps.",
    steps: ["Stop near something she'd love to sniff and wait for her to look at you.", "Say \"yes\", then \"go sniff\", and jog with her to the spot.", "Let her sniff for as long as she likes. When she looks up, treat her by your side and say \"let's go\".", "Later, after a stretch of nice walking, use \"go sniff\" in place of a treat."],
    good: "She checks in with you, gets sent off to sniff, and the lead stays slack.",
    slip: "Following her when she pulls. If the lead goes tight, stand still.",
    trainer: { page: "Leash Reactivity › Go Sniff", note: "Sniffing is how a dog reads her messages. It's good for her welfare, so she should get plenty of it." } },
  { id: "gotcha", name: "Gotcha collar", phase: 1, extra: true, need: "10 tiny treats",
    what: "Say \"gotcha\", hold her collar, treat, let go. Soon a hand at her collar means chicken.",
    why: "In an emergency you'll need to grab her collar. This makes that feel safe to her, and makes vet visits easier.",
    steps: ["Say \"gotcha\", then slowly reach for her collar and hold it. Treat, then let go.", "When she's relaxed about that, reach a little faster, still saying \"gotcha\" first.", "Take hold from the top and the sides, while standing, kneeling and sitting.", "After a few days, do surprise ones through the day: hold, treat, let go."],
    good: "She leans into your hand when you reach for her collar.",
    slip: "Moving on while she ducks, licks her lips or goes wide-eyed. Go back a step.",
    trainer: { page: "Handling Games › Collar Touches", note: "Say \"gotcha\" before your hand moves. If she's very wary, just reach towards the collar and treat, getting a little closer each day." } },
];

/** How the training works, in a few lines. Shown at the top of the games library. */
export const PRINCIPLES = [
  ["Below threshold", "She only learns when she's calm enough to eat. If she won't take a treat she normally loves, she's too close: add distance."],
  ["Short and often", "Three minutes, three times a day, beats a long session. Stop while she's still keen."],
  ["Pay well", "Tiny bits of chicken, cheese or hot dog. Kibble won't compete with a dog or a stranger."],
  ["The trainer's 5-go rule", "Look at her last 5 goes. 5 right: make it a little harder. 3 or 4: stay where you are. 1 or 2: make it easier. Going back a step is normal."],
  ["Never punish", "No telling off, no lead corrections. Fear and frustration only get worse with punishment."],
  ["Easy day after a big one", "After a lunge or a snap, her stress stays high for a day or two. Sniff walks and find-it only."],
];
/** The trainer's squeeze bottle: a steady trickle of the best food Mara ever gets, for trigger work. */
export const BOTTLE = {
  page: "Leash Reactivity › Squeeze Bottle",
  base: "Whipped cream cheese, blended with any of: liverwurst, sardines in water, cat- or dog-food pâté, low-salt deli meat, hot dogs, soaked kibble.",
  method: ["Blend for longer than seems necessary. One lump blocks the nozzle just when you need it.", "Aim for pancake batter: it shouldn't drip when upside down, but it should squeeze out with one hand. Thin with stock, thicken with more meat.", "Shake it nozzle-down before each squeeze, so it doesn't splutter in her face.", "Start indoors: a line on a plate, then straight from the bottle, around the house for a few days, before using it outside."],
  rules: [["Wait", "Let Mara see the trigger first. Don't fumble for the bottle or tighten the lead when you spot it."], ["Distance", "Feed as soon as she notices, towards the trigger, and move away before it gets closer than she can manage."], ["Value", "It has to beat how the trigger makes her feel. If she ignores it, find something better."]],
  buy: "Ready-made option: BarkPouch (variety pack).",
};

/** Reading her, Grisha Stewart's "rising water" chart from the trainer's notebook: what you see, and what to do. */
export const WATER = [
  { zone: "Dry land", see: "Curious. Loose body, soft mouth, sniffing the ground, easy glances.", act: "Let her be. No help needed." },
  { zone: "Paddling", see: "Gathering information. Ears up, focused eyes, curving towards it, but looks away easily.", act: "Fine. Slow to a stop and wait for her to look away." },
  { zone: "Waist deep", see: "Intent. Takes more than 2 seconds to look away on her own.", act: "Small hints: shift your weight away, a quiet \"done?\" once she looks away, then lead her back." },
  { zone: "Out of her depth", see: "Can't look away. Stiff face and tail, mouth shut, breathing faster, fussier about food.", act: "Call her away, get to dry land and treat." },
  { zone: "Under", see: "Barking, lunging, beyond listening.", act: "Get away: U-turn and go, then find-it once she can eat." },
];
export const STACKING = "Several triggers at once add up: a dog after a jogger after a bin lorry. If she's worse some days, it's usually not random.";
export const game = (id) => GAMES.find((g) => g.id === id) || null;

/** Week by week, counted from the start date (7 Dec 2026 unless settings say otherwise). */
export const START = "2026-12-07";
export const SYLLABUS = [
  { focus: ["name", "find", "mat"], title: "Name, find it and mat", done: "Looks at you for her name 5 goes out of 5 indoors, and settles on the mat for a minute." },
  { focus: ["target", "uturn", "123"], title: "Hand target, U-turn and 1-2-3", done: "Targets and U-turns on cue 5 out of 5, indoors and in the garden." },
  { focus: ["name", "find", "mat", "target", "uturn", "123"], title: "All six, with small distractions", done: "Passes the foundation check: 5 out of 5 at home, at least 4 out of 5 in the garden." },
];
const BEFORE = { focus: ["name", "find"], title: "Getting ready", done: "Nothing to pass. Quiet walks, the name game and find-it." };
const PHASE2 = { focus: ["openbar", "engage", "uturn"], title: "Far away: open bar and engage-disengage", done: "Eats calmly at that distance 5 goes out of 5, then come a little closer." };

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
 * The trainer's pace rule, from a game's sets (any order): look at her last 5 goes in the same place.
 * 5 out of 5: make it a little harder. 3 or 4: stay. 1 or 2 (or none): make it easier.
 * `verdict` is null until there have been 5 goes; `ready` means "harder".
 */
export function readiness(sets, where = null) {
  const s = sets.filter((x) => (!where || x.where === where) && rate(x.results).tries > 0)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!s.length) return null;
  const goes = s.flatMap((x) => x.results.filter((r) => typeof r === "boolean")).slice(-5);
  const last = rate(goes);
  const verdict = last.tries < 5 ? null : last.hits === 5 ? "harder" : last.hits >= 3 ? "stay" : "easier";
  return { last, pct: Math.round((last.hits / last.tries) * 100), sets: s.length, verdict, ready: verdict === "harder", day: s.at(-1).day };
}
export const VERDICT = { harder: "Make it a little harder", stay: "Stay at this step", easier: "Make it easier" };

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
