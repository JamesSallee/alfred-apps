// The Study's own reading of the rooms: today's note and greeting (index.html and console.html),
// the "This week" card (index.html), and the week's Focus Plan as filed by Alfred (console.html).
// Nothing personal lives here: the note's rules come from the "study" store, the rest from each room's store.

import { WORDS, EFFORT_WORDS } from "./fitness-core.js";
import { ymd, addDays, mondayOf, openTasks, workoutsOf, KIND } from "./rooms.js";
import { esc } from "./ui.js";
import { dayTotals, targetsOn } from "./food-core.js";

// ---------- Today's note ----------
// Rule fields in study/notes:
//   days: [0-6] weekdays (0 = Sunday) · dom: day of month · publish: "this" | "next"
//   (only in weeks whose Wednesday, this week's or next, is a publish day) · text

function isPublishWed(wed, cfg) {
  if (!cfg || !cfg.from) return false;
  const first = new Date(cfg.from + "T00:00");
  const weeks = Math.round((wed - first) / (7 * 864e5));
  return wed >= first && weeks % (cfg.everyWeeks || 1) === 0;
}

/** The Study's greeting for the hour. */
export function greeting(study, now = new Date()) {
  const N = study.get("notes") || {};
  const name = N.name ? ", " + N.name : "";
  const hr = now.getHours();
  return hr < 5 ? `Still up${name}? Bed by eleven was the agreement.`
    : hr < 12 ? `Good morning${name}. The kettle's on.`
    : hr < 17 ? `Good afternoon${name}. Steady as she goes.`
    : hr < 22 ? `Good evening${name}. Mind the unplanned hour.`
    : `Nearly eleven${name}. The study is closing.`;
}

/** Today's note as HTML list items' contents: the study rules, then lines from the Desk, the Wardrobe and the Errand Book. */
export function todaysNote({ study, desk, wardrobe, todo }, now = new Date()) {
  const N = study.get("notes") || {};
  const day = now.getDay(), date = now.getDate();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const wed = new Date(today0); wed.setDate(today0.getDate() + (3 - day));
  const nextWed = new Date(wed); nextWed.setDate(wed.getDate() + 7);
  const pub = { this: isPublishWed(wed, N.publish), next: isPublishWed(nextWed, N.publish) };
  const notes = (N.rules || []).filter((r) =>
    (!r.days || r.days.includes(day)) && (r.dom == null || r.dom === date) && (!r.publish || pub[r.publish]))
    .map((r) => esc(r.text).replace("{shutdown}", "Sunday plan"));
  const t = ymd(today0);
  notes.push(...deskNotes(desk, t, day), ...wardrobeNotes(wardrobe, t, day), ...todoNotes(todo, t));
  if (!notes.length) notes.push(esc(N.fallback || (N.rules ? "Nothing pressing today." : "Sign in to see today's note.")));
  return notes;
}

// The Writing Desk adds its own lines: publish day, draft day, and an empty bank (Sundays and Mondays).
function deskNotes(deskStore, t, day) {
  const ps = deskStore.list("pieces/").map((x) => x.value);
  const last = { ilkwim: "Out", fiction: "Done", comedy: "Done" };
  const open = ps.filter((p) => p.stage !== last[p.track]);
  const next = open.filter((p) => p.track === "ilkwim" && p.publish && p.publish >= t).sort((a, b) => a.publish.localeCompare(b.publish))[0];
  const desk = '<a href="desk.html">Writing Desk</a>';
  const out = [];
  if (next && next.publish === t) out.push("Publish day: " + esc(next.title) + ". Final pass at the " + desk + ".");
  else if (next && next.draft === t) out.push("Draft day: " + esc(next.title) + ". The link's on the " + desk + ".");
  if ((day === 0 || day === 1) && ps.length && !open.some((p) => p.banked)) out.push("The bank is empty. One finished post in reserve, when you can.");
  return out;
}

// The Wardrobe adds a line when an occasion is close, the tailor is ready, or it's time to measure.
function wardrobeNotes(wardrobeStore, t, day) {
  const days = (s) => Math.round((new Date(s + "T12:00") - new Date(t + "T12:00")) / 864e5);
  const w = '<a href="wardrobe.html">Wardrobe</a>';
  const out = [];
  const occ = wardrobeStore.list("occasions/").map((x) => x.value).filter((o) => o.date >= t && days(o.date) <= 3).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (occ) out.push((occ.kind === "trip" ? "A trip" : esc(occ.level) + " occasion") + (days(occ.date) === 0 ? " today" : days(occ.date) === 1 ? " tomorrow" : " in " + days(occ.date) + " days") + (occ.plan ? ". The outfit's in the " : ". Plan it in the ") + w + ".");
  if (wardrobeStore.list("tailoring/").some((x) => x.value.status === "At the tailor" && x.value.ready && x.value.ready <= t)) out.push("The tailor should have your things ready. See the " + w + ".");
  const ms = wardrobeStore.list("measures/").map((x) => x.key.slice(9)).sort();
  const every = (wardrobeStore.get("settings") || {}).remeasureDays || 30;
  if (ms.length && days(ms.at(-1)) <= -every && day === 0) out.push("Time for the tape measure. Log it in the " + w + ".");
  return out;
}

// The Errand Book adds a line for anything overdue, or booked for today.
function todoNotes(todoStore, t) {
  const open = openTasks(todoStore, t);
  const b = '<a href="todo.html">Errand Book</a>';
  const out = [];
  const late = open.filter((x) => x.due && x.due < t);
  if (late.length) out.push((late.length === 1 ? esc(late[0].title) + " is" : late.length + " things are") + " overdue. See the " + b + ".");
  const booked = open.filter((x) => x.booked?.start && x.booked.start.slice(0, 10) === t)
    .sort((a, b2) => a.booked.start.localeCompare(b2.booked.start))[0];
  if (booked) out.push("Booked for today: " + esc(booked.title) + " at " + new Date(booked.booked.start).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) + ".");
  return out;
}

// ---------- The Focus Plan ----------
// Alfred files each week's plan at shutdown/plans/<Monday>: { week, focusPlan, plannedAt, afterHours, by, blocks? }.
// blocks: [{ day: "YYYY-MM-DD", id, start: "HH:MM", end: "HH:MM", overflow }], 24-hour times. Older filings have
// only the text, whose lines read "Mon W2 · 9:00–9:45 · overflow" with no am/pm: 1 to 6 o'clock is the afternoon.

const DOW = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };
const hhmm = (s) => {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(String(s).trim());
  if (!m) return null;
  let h = +m[1]; const min = +(m[2] || 0), ap = (m[3] || "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12; else if (ap === "am" && h === 12) h = 0; else if (!ap && h >= 1 && h <= 6) h += 12;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
};

/** Read a Focus Plan's text: { blocks, hardStops: { "YYYY-MM-DD": "HH:MM" } }. */
export function parseFocusPlan(text, monday) {
  const blocks = [], hardStops = {};
  let constraints = false;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^personal constraints/i.test(line)) { constraints = true; continue; }
    if (constraints) {
      const hs = /^hard stop:\s*(.+)$/i.exec(line);
      if (hs) for (const part of hs[1].split(",")) {
        const m = /([\d:]+\s*(?:am|pm)?)\s+on\s+(\w{3})/i.exec(part);
        if (m && DOW[m[2].toLowerCase()] != null) hardStops[addDays(monday, DOW[m[2].toLowerCase()])] = hhmm(m[1]);
      }
      continue;
    }
    const m = /^(\w{3})\s+(.+?)\s+·\s+([\d:]+\s*(?:am|pm)?)\s*[–-]\s*([\d:]+\s*(?:am|pm)?)(\s+·\s+overflow)?\s*$/i.exec(line);
    if (!m || DOW[m[1].toLowerCase()] == null) continue;
    const start = hhmm(m[3]), end = hhmm(m[4]);
    if (start && end) blocks.push({ day: addDays(monday, DOW[m[1].toLowerCase()]), id: m[2], start, end, overflow: !!m[5] });
  }
  return { blocks, hardStops };
}

/** This week's plan from the shutdown store: { blocks, hardStops }, empty when nothing is filed. */
export function weekPlan(shutdown, now = new Date()) {
  const monday = mondayOf(ymd(now));
  const rec = shutdown.get("plans/" + monday);
  if (!rec) return { blocks: [], hardStops: {} };
  const parsed = parseFocusPlan(rec.focusPlan, monday);
  const blocks = Array.isArray(rec.blocks) && rec.blocks.length ? rec.blocks : parsed.blocks;
  return { blocks: blocks.slice().sort((a, b) => (a.day + a.start).localeCompare(b.day + b.start)), hardStops: parsed.hardStops };
}

// ---------- This week, Monday to today ----------

/**
 * The Study's "This week" figures, Monday to today, from the rooms' own stores:
 *   ticks: Ledger habit ticks · per: ticks by habit id · days: days so far
 *   workouts: days with a Peloton class or a Workout tick in the Ledger (a day counts once)
 *   read: Reading Room pieces marked read · focus: all focus minutes · writing: minutes of Writing sessions
 *   food: { near, logged }: days whose calories came within 10% of that day's target, of the days with food logged
 *         (null when no target is set or nothing is logged) · sleep: average minutes asleep over this week's nights
 *         from the watch (null when none). Unlogged days and missing nights are unknown, never counted against.
 *   fresh: { word, effort } from the Training Room's fitness/<today> (null while it's still learning, or with no row):
 *         the day's word and the week's effort in plain words.
 */
export function weekFigures({ ledger, focus, training, reading }, now = new Date()) {
  const today = ymd(now), from = mondayOf(today);
  const days = []; for (let d = from; d <= today; d = addDays(d, 1)) days.push(d);
  let ticks = 0; const per = {};
  days.forEach((d) => Object.keys(ledger?.get("days/" + d)?.done || {}).forEach((id) => { ticks++; per[id] = (per[id] || 0) + 1; }));
  const inWeek = (t) => { const d = ymd(new Date(t)); return d >= from && d <= today; };
  const sessions = (focus?.list("log/") || []).map((x) => x.value).filter((e) => e?.k === "focus" && inWeek(e.t));
  const sum = (list) => list.reduce((a, e) => a + (Number(e.m) || 0), 0);
  const workoutDays = new Set((training ? workoutsOf(training) : []).filter((w) => KIND(w.discipline) !== "other" && inWeek(w.start))
    .map((w) => ymd(new Date(w.start))));
  days.forEach((d) => { if (ledger?.get("days/" + d)?.done?.workout) workoutDays.add(d); }); // a hand tick counts too
  const workouts = workoutDays.size;
  const read = (reading?.list("items/") || []).map((x) => x.value).filter((it) => it?.readAt && inWeek(it.readAt)).length;
  let near = 0, logged = 0;
  const foodSet = training?.get("settings")?.food;
  days.forEach((d) => {
    const es = training?.get("food/" + d)?.entries || [];
    const target = targetsOn(foodSet, d)?.kcal;
    if (!es.length || !target) return;
    logged++;
    if (Math.abs(dayTotals(es).kcal - target) <= target * 0.1) near++;
  });
  const nights = days.map((d) => training?.get("body/" + d)?.sleep?.asleepMin).filter((m) => m > 0);
  const fx = training?.get("fitness/" + today);
  const fresh = fx?.state && !fx.learning ? { word: WORDS[fx.state]?.word || null, effort: fx.week?.place ? EFFORT_WORDS[fx.week.place] : null } : null;
  return { days: days.length, ticks, per, workouts, read, focus: Math.round(sum(sessions)), writing: Math.round(sum(sessions.filter((e) => e.label === "Writing"))),
    food: logged ? { near, logged } : null, sleep: nights.length ? Math.round(nights.reduce((a, b) => a + b, 0) / nights.length) : null,
    fresh: fresh?.word ? fresh : null };
}

/** Minutes from midnight for "HH:MM". */
export const mins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

// ---------- Alfred's morning note, read in the Study (index.html#morning) ----------
// The note is Alfred's own `alfred` outbox/<date> row, the same one alfred-mail emails. Its push tap opens it here.

/** The patch for a follow-up answered in the Study (the same as the email's links, settledBy "study"). */
export function settleFollowup(a, today) {
  return a === "done" ? { status: "done", settledAt: today, settledBy: "study" }
    : a === "drop" ? { status: "dropped", settledAt: today, settledBy: "study" }
    : { status: "open", checkOn: addDays(today, 3) };
}

const SHORT = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
/** A follow-up's answer line: buttons while it's open and due, or what was settled. */
function followupHtml(id, fu, today) {
  if (fu?.status === "done") return `<span class="m-said voice">Done. I'll stop asking.</span>`;
  if (fu?.status === "dropped") return `<span class="m-said voice">Dropped. I'll stop asking.</span>`;
  if (fu?.checkOn && fu.checkOn > today) return `<span class="m-said voice">I'll ask again on ${esc(SHORT.format(new Date(fu.checkOn + "T12:00")))}.</span>`;
  if (!fu) return "";
  const b = (a, label, solid) => `<button type="button" class="m-fu${solid ? " solid" : ""}" data-f="${esc(id)}" data-a="${a}">${label}</button>`;
  return `<span class="m-acts">${b("done", "Done", true)}${b("later", "In 3 days")}${b("drop", "Drop")}</span>`;
}

/** The morning note as HTML for the sheet: greeting, sections, sign-off. An outfit section links to the Wardrobe;
 *  a follow-up gets Done / In 3 days / Drop (`followup(id)` returns its `alfred` followups/<id> row). */
export function morningNoteHtml(n, { followup = () => null, today = ymd(new Date()) } = {}) {
  if (!n?.subject) return "";
  const text = (it) => esc(typeof it === "string" ? it : it?.text || "");
  const fu = (it) => typeof it === "object" && it?.followup ? followupHtml(it.followup, followup(it.followup), today) : "";
  const secs = (n.sections || []).filter((s) => s?.items?.length).map((s) => `
    <section class="m-sec"><span class="label">${esc(s.heading || "")}</span>
      <ul>${s.items.map((it) => `<li>${text(it)}${fu(it)}</li>`).join("")}</ul>
      ${Array.isArray(s.pieces) && s.pieces.length ? `<a class="m-link" href="wardrobe.html#looks">See the pieces</a>` : ""}
    </section>`).join("");
  return `${n.greeting ? `<p class="m-greet">${esc(n.greeting)}</p>` : ""}${secs}${n.signoff ? `<p class="m-off voice">${esc(n.signoff)}</p>` : ""}`;
}
