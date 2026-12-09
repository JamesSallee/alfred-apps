// The Training Room's "Month by month" card (Today tab), and the `month/<YYYY-MM>` rows Alfred reads for longer plans.
// Maths in month-core.js. A finished month's row is written once it's over (and once more three days later, for
// a late watch sync); the current month is worked out live and never stored. Reads training food/*, body/*,
// weight/*, workouts/*, settings; writes only training month/*.
import { esc } from "./ui.js";
import { today, addDays } from "./dates.js";
import { monthSummary, prevMonth, daysOf } from "./month-core.js";
import { toLb } from "./body-core.js";
import { KIND, isSpin } from "./rooms.js";

const n0 = (x) => Math.round(Number(x) || 0).toLocaleString("en-GB");
const hm = (m) => `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}m` : ""}`;
const mname = (ym) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" }); };
const KEEP = 12; // months of rows kept up to date

export function monthRoom({ store, $ }) {
  const get = (k) => store.get(k);
  const weights = () => store.list("weight/").map(({ key, value }) => ({ date: key.slice(7), ...value }));
  /** Peloton classes (spin only for cardio, as elsewhere) plus watch sessions that weren't a Peloton class. */
  const workouts = () => [
    ...store.list("workouts/").map((x) => x.value).filter((w) => w?.start && (KIND(w.discipline) !== "cardio" || isSpin(w)))
      .map((w) => ({ start: w.start, kind: KIND(w.discipline) })),
    ...store.list("body/").flatMap((r) => (r.value?.workouts || []).filter((w) => !w.peloton && w.start).map((w) => ({ start: w.start, kind: w.kind }))),
  ];
  const summary = (month) => monthSummary({ month, get, weights: weights(), workouts: workouts() });

  /** Write finished months that are missing, or were written before the month had settled (three days after). */
  function keepRows() {
    const t = today(), ws = weights(), wo = workouts();
    let m = prevMonth(t.slice(0, 7));
    for (let i = 0; i < KEEP; i++, m = prevMonth(m)) {
      const settled = addDays(daysOf(m).at(-1), 4);
      const have = get(`month/${m}`);
      if (have && (have.final || t < settled)) continue;
      const s = monthSummary({ month: m, get, weights: ws, workouts: wo });
      if (!s) continue;
      const row = { ...s, at: new Date().toISOString(), final: t >= settled };
      const { at: _a, ...a } = have || {}, { at: _b, ...b } = row;
      if (JSON.stringify(a) !== JSON.stringify(b)) store.set(`month/${m}`, row);
    }
  }

  function block(s, live) {
    const lines = [];
    if (s.food) lines.push(`<span class="label">Food</span> ${n0(s.food.kcal)} kcal, ${s.food.protein} g protein a day <span class="muted">(${s.food.days} days logged${s.food.nearTarget ? `; ${s.food.nearTarget.near} of ${s.food.nearTarget.of} near target` : ""})</span>`);
    if (s.out) lines.push(`<span class="label">Out</span> ${n0(s.out.kcal)} kcal${s.out.steps ? `, ${n0(s.out.steps)} steps` : ""} a day${s.out.restingHr ? `, resting heart ${s.out.restingHr}` : ""}`);
    if (s.sleep) lines.push(`<span class="label">Sleep</span> ${hm(s.sleep.asleepMin)} a night <span class="muted">(${s.sleep.nights} nights)</span>`);
    if (s.weight?.startKg != null && s.weight?.endKg != null) {
      const d = Math.round((toLb(s.weight.endKg) - toLb(s.weight.startKg)) * 10) / 10;
      lines.push(`<span class="label">Weight</span> ${toLb(s.weight.startKg)} → ${toLb(s.weight.endKg)} lb <span class="muted">(${Math.abs(d) < 0.3 ? "level" : `${d < 0 ? "down" : "up"} ${Math.abs(d)}`}${s.weight.muscleChangeKg != null && Math.abs(toLb(s.weight.muscleChangeKg)) >= 0.1 ? `; muscle ${s.weight.muscleChangeKg >= 0 ? "+" : "−"}${Math.abs(toLb(s.weight.muscleChangeKg))} lb` : ""})</span>`);
    }
    const w = s.workouts, parts = [["strength", "strength"], ["cardio", "cardio"], ["yoga", "yoga or stretch"], ["walk", "walk"], ["other", "other"]]
      .filter(([k]) => w[k]).map(([k, l]) => `${w[k]} ${l}${k === "walk" && w[k] !== 1 ? "s" : ""}`);
    if (parts.length) lines.push(`<span class="label">Workouts</span> ${parts.join(", ")}`);
    return `<div class="month"><div class="mhead">${esc(mname(s.month))}${live ? ` <span class="muted">so far</span>` : ""}</div>${lines.map((l) => `<p class="wline">${l}</p>`).join("")}</div>`;
  }

  function render() {
    const el = $("today-months");
    if (!el) return;
    keepRows();
    const cur = today().slice(0, 7);
    const now = summary(cur);
    const past = []; let m = prevMonth(cur);
    for (let i = 0; i < 3; i++, m = prevMonth(m)) { const s = get(`month/${m}`) || summary(m); if (s) past.push(s); }
    if (!now && !past.length) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<div class="head"><h2>Month by month</h2><span class="muted">averages over the days with each figure</span></div>
      ${now ? block(now, true) : ""}${past.map((s) => block(s, false)).join("")}`;
  }

  return { render };
}
