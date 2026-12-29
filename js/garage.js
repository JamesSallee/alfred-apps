// The Garage: two cars, the log, and what each one needs next. Shared with Maggie (see DATA.md, `garage`).
// Pure functions over a store (get/list), so the page, the Study's door, the Errand Book and the tests agree.
//
// The rule is the Accord app's: a job is due after so many miles or so many months since it was last done,
// whichever comes first; it is "soon" inside 500 miles or 14 days. Miles a day come from the past year's readings.

import { ymd, addDays } from "./dates.js";

/** The cars. Odometer and history live in the store; colours are for the dots. */
export const CARS = [
  { id: "accord", name: "Accord", full: "2008 Honda Accord coupe", colour: "#b3261e" },
  { id: "forester", name: "Forester", full: "2015 Subaru Forester, AWD", colour: "#4f6d8a" },
];
export const car = (id) => CARS.find((c) => c.id === id);

// Each job: [id, name, miles, months, catchUp]. Intervals are starting points to check against the manual,
// and every one can be changed in the room (intervals/<car>/<job>). catchUp: ask when it was last done.
const J = (id, name, miles = null, months = null, catchUp = false) => ({ id, name, miles, months, catchUp });

export const JOBS = {
  // From the Accord app's catalogue (2.4 automatic). Rear pads get a shorter check: this model wears them early.
  accord: [
    J("oil_change", "Engine oil", 5000, 6),
    J("oil_filter", "Oil filter", 10000, 12),
    J("tire_rotation", "Tyre rotation", 7500, 12),
    J("rear_brakes", "Rear brake pads (inspect)", 7500, 6, true),
    J("front_brakes", "Front brake pads (inspect)", 15000, 12),
    J("engine_air_filter", "Engine air filter", 15000, 24),
    J("cabin_filter", "Cabin air filter", 15000, 12),
    J("drive_belt", "Drive belt (inspect)", 15000, 24),
    J("atf", "Transmission fluid", 30000, 36, true),
    J("brake_fluid", "Brake fluid", null, 36),
    J("coolant", "Engine coolant", 60000, 60, true),
    J("spark_plugs", "Spark plugs", 105000, null, true),
    J("valve_clearance", "Valve clearance (inspect)", 105000, null, true),
    J("battery", "Battery (test)", null, 12),
    J("wipers", "Wiper blades", null, 12),
    J("tires", "Tyres"),
    J("other", "Something else"),
  ],
  // 2015 Forester 2.5i, CVT, AWD: Subaru's normal schedule where it gives one. Subaru only says "inspect" for
  // the CVT and differentials; at this mileage a change every 30,000 is the usual advice. Check the manual.
  forester: [
    J("oil_change", "Engine oil + filter", 6000, 6),
    J("tire_rotation", "Tyre rotation", 6000, 6),
    J("cabin_filter", "Cabin air filter", null, 12),
    J("engine_air_filter", "Engine air filter", 30000, 30),
    J("brake_fluid", "Brake fluid", 30000, 30, true),
    J("brakes", "Brake pads (inspect)", 15000, 12),
    J("cvt_fluid", "CVT fluid", 30000, null, true),
    J("front_diff", "Front differential oil", 30000, null, true),
    J("rear_diff", "Rear differential oil", 30000, null, true),
    J("spark_plugs", "Spark plugs", 60000, null, true),
    J("coolant", "Engine coolant", 75000, 72, true),
    J("drive_belt", "Drive belt (inspect)", 30000, 30),
    J("battery", "Battery (test)", null, 12),
    J("wipers", "Wiper blades", null, 12),
    J("tires", "Tyres"),
    J("other", "Something else"),
  ],
};
/** Shown first in the Log sheet. */
export const COMMON = {
  accord: ["oil_change", "oil_filter", "tire_rotation", "rear_brakes", "engine_air_filter", "cabin_filter"],
  forester: ["oil_change", "tire_rotation", "cabin_filter", "engine_air_filter", "brakes", "cvt_fluid"],
};
export const jobName = (carId, jobId) => JOBS[carId]?.find((j) => j.id === jobId)?.name || jobId;

const SOON_MILES = 500, SOON_DAYS = 14, DEFAULT_PER_DAY = 30;
const days = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const addMonths = (day, n) => {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
};

/** A car's log, oldest first: [{ id, car, kind: service|fuel|odo, date, odo, jobs, where, cost, gallons, full, by, note }]. */
export function entries(store, carId) {
  return store.list("log/").map((x) => ({ id: x.key.slice(4), ...x.value }))
    .filter((e) => e.car === carId && e.date && Number.isFinite(e.odo))
    .sort((a, b) => a.date.localeCompare(b.date) || a.odo - b.odo);
}

/** The highest reading logged, or null before anything is logged. */
export const odometer = (log) => log.length ? Math.max(...log.map((e) => e.odo)) : null;

/** Average miles a day across the past year's readings; 30 until there are two weeks of them. */
export function milesPerDay(log, t = ymd(new Date())) {
  const recent = log.filter((e) => days(e.date, t) <= 365);
  if (recent.length < 2) return DEFAULT_PER_DAY;
  const first = recent[0], last = recent[recent.length - 1];
  const span = days(first.date, last.date), miles = Math.max(...recent.map((e) => e.odo)) - first.odo;
  return span >= 14 && miles > 0 ? miles / span : DEFAULT_PER_DAY;
}

/** Every job with an interval, and where it stands. Sorted soonest first; jobs never logged at the end. */
export function jobStatus(store, carId, t = ymd(new Date())) {
  const log = entries(store, carId), odo = odometer(log), perDay = milesPerDay(log, t);
  return (JOBS[carId] || []).filter((j) => j.miles || j.months).map((job) => {
    const o = store.get(`intervals/${carId}/${job.id}`);
    const miles = o ? o.miles ?? null : job.miles, months = o ? o.months ?? null : job.months;
    const last = log.filter((e) => e.kind === "service" && e.jobs?.includes(job.id)).pop() || null;
    const snooze = store.get(`snooze/${carId}/${job.id}`)?.until;
    const unknown = !!store.get(`unknown/${carId}/${job.id}`);
    const s = { car: carId, job, miles, months, custom: !!o, last, snoozed: snooze && snooze > t ? snooze : null };
    if (!last) return { ...s, state: job.catchUp && !unknown ? "ask" : "new", away: Infinity };
    const dueOdo = miles ? last.odo + miles : null;
    const milesLeft = dueOdo != null && odo != null ? dueOdo - odo : null;
    const dueDate = months ? addMonths(last.date, months) : null;
    const byMiles = milesLeft != null ? Math.round(Math.max(milesLeft, 0) / perDay) : Infinity;
    const byDate = dueDate ? Math.max(days(t, dueDate), 0) : Infinity;
    const due = (milesLeft != null && milesLeft <= 0) || (dueDate && dueDate <= t);
    const soon = (milesLeft != null && milesLeft <= SOON_MILES) || (dueDate && days(t, dueDate) <= SOON_DAYS);
    return { ...s, dueOdo, milesLeft, dueDate, away: Math.min(byMiles, byDate), byMiles: byMiles <= byDate,
      state: due ? "due" : soon ? "soon" : "ok" };
  }).sort((a, b) => a.away - b.away);
}

const fmt = (n) => Math.round(n).toLocaleString("en-US");
const short = (day) => new Date(day + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
function weeks(d) { return d < 1 ? "today" : d < 10 ? `${d} day${d === 1 ? "" : "s"}` : d < 60 ? `~${Math.round(d / 7)} weeks` : `~${Math.round(d / 30)} months`; }

/** Plain words for where a job stands: "about 590 mi · ~3 weeks", "by 1 Feb", "was due at 199,200". */
export function whenText(s) {
  if (s.state === "ask") return "when was it last done?";
  if (s.state === "new") return "not logged yet";
  if (s.state === "due") return s.milesLeft != null && s.milesLeft <= 0 ? `was due at ${fmt(s.dueOdo)}` : `was due ${short(s.dueDate)}`;
  const parts = [];
  if (s.milesLeft != null && s.byMiles) parts.push(`about ${fmt(s.milesLeft)} mi`);
  else if (s.dueDate) parts.push(`by ${short(s.dueDate)}`);
  parts.push(weeks(s.away));
  if (s.milesLeft != null && s.dueDate && s.byMiles) parts[0] += `, or by ${short(s.dueDate)}`;
  return parts.join(" · ");
}

/** Both cars' next jobs within ~2 months (or due), snoozed ones left out, soonest first. */
export function comingUp(store, t = ymd(new Date()), within = 60) {
  return CARS.flatMap((c) => jobStatus(store, c.id, t)).filter((s) => !s.snoozed && (s.state === "due" || s.state === "soon" || s.away <= within))
    .sort((a, b) => a.away - b.away);
}

/** What the Errand Book shows: anything due or soon, not snoozed. */
export const errands = (store, t = ymd(new Date())) => comingUp(store, t, 0).filter((s) => s.state === "due" || s.state === "soon")
  .map((s) => ({ car: s.car, job: s.job.id, title: `${car(s.car).name}: ${s.job.name.replace(/ \(.+\)$/, "")}`, when: whenText(s), state: s.state }));

/** Maggie's Study's one-line summary of the Garage: the next job, or "All well". { v, c } or null. */
export function doorFigure(store, t = ymd(new Date())) {
  const next = comingUp(store, t, 3650)[0];
  if (!next) return store.list("log/").length ? { v: "All well", c: "nothing due" } : null;
  return { v: next.state === "due" ? "Due" : next.away < 1 ? "Today" : weeks(next.away).replace("~", ""), c: `${car(next.car).name} ${next.job.name.replace(/ \(.+\)$/, "").toLowerCase()}` };
}

/** MPG for each full fill-up against the previous full one: { entryId: mpg }. */
export function mpg(log) {
  const out = {};
  let lastFull = null, gallons = 0;
  for (const e of log.filter((x) => x.kind === "fuel")) {
    if (lastFull == null) { if (e.full !== false) lastFull = e.odo; continue; }
    gallons += Number(e.gallons) || 0;
    if (e.full !== false) {
      if (e.odo > lastFull && gallons > 0) out[e.id] = (e.odo - lastFull) / gallons;
      lastFull = e.odo; gallons = 0;
    }
  }
  return out;
}

/** The last 12 months for one car: repairs and services, fuel, and average mpg. */
export function yearCosts(log, t = ymd(new Date())) {
  const from = addDays(t, -365), recent = log.filter((e) => e.date > from);
  const sum = (k) => recent.filter((e) => e.kind === k).reduce((a, e) => a + (Number(e.cost) || 0), 0);
  const m = mpg(log), ids = recent.map((e) => e.id).filter((id) => m[id]);
  return { repairs: sum("service"), fuel: sum("fuel"), mpg: ids.length ? ids.reduce((a, id) => a + m[id], 0) / ids.length : null };
}

/** Keep or replace: repairs a month (last 12 months, or since the first log if that's shorter) beside what
 *  a replacement would cost a month. No verdict and no score: just the two numbers and how much data is behind them. */
export function keepOrReplace(log, monthly, t = ymd(new Date())) {
  if (!log.length) return null;
  const from = addDays(t, -365);
  const span = Math.min(365, Math.max(30, days(log[0].date, t)));
  const repairs = log.filter((e) => e.kind === "service" && e.date > from).reduce((a, e) => a + (Number(e.cost) || 0), 0);
  const perMonth = repairs / (span / 30.4);
  return { repairs, perMonth, months: Math.round(span / 30.4), monthly: Number(monthly) || null,
    share: monthly ? perMonth / Number(monthly) : null };
}

/** A round number crossed between two readings (every 10,000; every 50,000 is a big one), or null. */
export function milestone(before, after) {
  if (!Number.isFinite(before) || !Number.isFinite(after) || after <= before) return null;
  const mark = Math.floor(after / 10000) * 10000;
  return mark > before ? { miles: mark, big: mark % 50000 === 0 } : null;
}

// ---------- Recalls ----------
// NHTSA's public recall list, by make, model and year (it answers a web page directly; no key). It covers every car
// of that model year, so some won't apply to ours: each can be ticked done, and the VIN check on nhtsa.gov gives
// the answer for this exact car. The list is kept in the store (recalls/<car>) and fetched again after a week.
export const RECALL_QUERY = {
  accord: { make: "honda", model: "accord", modelYear: 2008 },
  forester: { make: "subaru", model: "forester", modelYear: 2015 },
};
export const recallUrl = (carId) => `https://api.nhtsa.gov/recalls/recallsByVehicle?${new URLSearchParams(RECALL_QUERY[carId])}`;
export const RECALL_DAYS = 7;

const tidy = (s) => String(s || "").toLowerCase().replace(/(^|[:\s/])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/:/g, ": ");
/** NHTSA's answer as [{ campaign, component, summary, consequence, remedy, date, parkIt }], newest first. */
export function parseRecalls(json) {
  return (json?.results || []).map((r) => {
    const [d, m, y] = String(r.ReportReceivedDate || "").split("/");
    return { campaign: r.NHTSACampaignNumber, component: tidy(r.Component), summary: r.Summary || "", consequence: r.Consequence || "",
      remedy: r.Remedy || "", date: y && m && d ? `${y}-${m}-${d}` : "", parkIt: !!r.parkIt };
  }).filter((r) => r.campaign).sort((a, b) => b.date.localeCompare(a.date));
}
/** A car's recalls with whether each is ticked done; `stale` when the list is over a week old (or missing). */
export function recalls(store, carId, t = ymd(new Date())) {
  const cache = store.get(`recalls/${carId}`);
  const items = (cache?.items || []).map((r) => ({ ...r, done: store.get(`recall-done/${carId}/${r.campaign}`) || null }));
  return { items, open: items.filter((r) => !r.done), at: cache?.at || null, stale: !cache?.at || days(cache.at.slice(0, 10), t) >= RECALL_DAYS };
}
