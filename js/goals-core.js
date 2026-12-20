// Training goals: monthly or yearly targets James sets (minutes, distance or sessions), and what they pay out in the
// Ledger. Pure functions, so `node --test` can check them (tests/goals.test.js). The Training Room keeps each goal's
// `progress` and `reached`; the Ledger reads them for the goal bonus and to open a prize on the Store shelf.

import { addDays, mondayOf, daysBetween } from "./dates.js";

export const KINDS = ["strength", "cardio", "yoga", "walk"];
export const MEASURES = { minutes: "minutes", distance: "distance", sessions: "sessions" };
export const DEFAULT_BONUS = { month: 25, year: 100 };
export const DEFAULT_MIN_MINUTES = 20;
export const LIGHT_FACTOR = 0.6; // the Ledger's light week: targets shrink to 60%

/** First and last day of a goal's period. */
export function periodOf(goal) {
  const [y, m] = goal.start.split("-").map(Number);
  if (goal.period === "year") return { first: `${y}-01-01`, last: `${y}-12-31` };
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { first: `${y}-${String(m).padStart(2, "0")}-01`, last: addDays(next, -1) };
}

/** Whether a session is a full one for a session goal. At least `min` minutes of it; or a class at least `min`
 *  minutes long that was at least half done (Peloton's clock often reads a 20-minute class as 18, and a class
 *  finished early is still the class). A five-minute warm-up never counts, however long it ran. */
export function fullSession(s, min = DEFAULT_MIN_MINUTES) {
  const did = Number(s.minutes) || 0, cls = Number(s.classMinutes) || 0;
  return did >= min || (cls >= min && did >= cls / 2);
}

/** What one session adds to a goal (0 when it doesn't count). Minutes and distance count everything of the kind;
 *  a session goal counts only full sessions (see fullSession). Distance in metres. */
export function counts(goal, s) {
  if (goal.kind && s.kind !== goal.kind) return 0;
  if (goal.measure === "minutes") return Number(s.minutes) || 0;
  if (goal.measure === "distance") return Number(s.distanceM) || 0;
  return fullSession(s, goal.minMinutes ?? DEFAULT_MIN_MINUTES) ? 1 : 0;
}

/** The target after light weeks: each light day in the period takes its share of 40% off. Says by how much. */
export function trimmedTarget(goal, lightWeeks) {
  const { first, last } = periodOf(goal);
  const total = daysBetween(first, last) + 1;
  let lightDays = 0;
  for (let d = first; d <= last; d = addDays(d, 1)) if (lightWeeks.has(mondayOf(d))) lightDays++;
  const target = Number(goal.target) || 0;
  if (!lightDays) return { target, trimmed: 0 };
  const t = Math.max(1, Math.ceil(target * (1 - (lightDays / total) * (1 - LIGHT_FACTOR))));
  return { target: t, trimmed: target - t };
}

/**
 * Where a goal stands. byDay: { "YYYY-MM-DD": [session] } (sessions counted once, as in fitness-core.js);
 * lightWeeks: Set of Ledger Mondays marked light; today: "YYYY-MM-DD".
 * -> { value, target, trimmed, reachedDay, pace: reached | on | behind | closed, left, first, last }
 */
export function progressOf({ goal, byDay, lightWeeks = new Set(), today }) {
  const { first, last } = periodOf(goal);
  const { target, trimmed } = trimmedTarget(goal, lightWeeks);
  let value = 0, reachedDay = null;
  const upTo = today < last ? today : last;
  for (let d = first; d <= upTo; d = addDays(d, 1)) {
    for (const s of byDay[d] || []) value += counts(goal, s);
    if (!reachedDay && target && value >= target) reachedDay = d;
  }
  const total = daysBetween(first, last) + 1;
  const done = Math.max(0, Math.min(total, daysBetween(first, today) + 1));
  let pace;
  if (reachedDay) pace = "reached";
  else if (today > last) pace = "closed";
  else pace = value >= target * (done / total) * 0.9 ? "on" : "behind";
  return { value, target, trimmed, reachedDay, pace, left: total - done, first, last };
}

const fmt = (goal, v) => goal.measure === "distance" ? `${(v / 1609.344).toFixed(v >= 16093 ? 0 : 1)} mi`
  : goal.measure === "minutes" ? `${Math.round(v)} min` : `${v}`;
export const amount = fmt;

/** One calm line: never a streak, never red. */
export function paceLine(goal, p) {
  const span = goal.period === "year" ? "year" : "month";
  const of = `${fmt(goal, p.value)} of ${fmt(goal, p.target)}${goal.measure === "sessions" ? " sessions" : ""}`;
  if (p.pace === "reached") return `${of}. Reached.`;
  if (p.pace === "closed") return `${fmt(goal, p.value)} of ${fmt(goal, p.target)}. Noted.`;
  if (p.pace === "on") return `${of}, on pace`;
  return p.left > 5 ? `${of}, a little behind, plenty of ${span} left` : `${of}, a little behind`;
}

/** A short name when James doesn't give one: "December strength", "2027 walking distance". */
export function autoName(goal) {
  const [y, m] = goal.start.split("-").map(Number);
  const when = goal.period === "year" ? String(y) : new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long" });
  const what = goal.measure === "sessions" ? (goal.kind || "sessions") : `${goal.kind ? goal.kind + " " : ""}${goal.measure}`;
  return `${when} ${what}`;
}

/** Goal bonus lines for the Ledger, by the Monday of the week each goal was reached in.
 *  goals: training goals/* values with ids. -> { "<Monday>": [{ habit, amount, why }] } */
export function goalBonuses(goals) {
  const out = {};
  for (const g of goals) {
    const pts = Number(g?.reward?.points) || 0;
    if (!pts || !g.reached?.day) continue;
    (out[mondayOf(g.reached.day)] ||= []).push({ habit: g.name, amount: pts, why: `${fmt(g, g.reached.value)} of ${fmt(g, g.reached.target ?? g.target)}` });
  }
  return out;
}

/** The goal a Store item is the prize for, while it still locks the item: active, not reached, not closed.
 *  A goal that closes short lets go of its prize, so nothing that was open before stays locked. */
export function lockingGoal(goals, itemId) {
  return goals.find((g) => g?.reward?.storeId === itemId && g.active !== false && !g.reached && !g.closed) || null;
}
/** A reached goal's prize skips the 48-hour wait: the decision was made when the goal was set. */
export const prizeReached = (goals, itemId) => goals.some((g) => g?.reward?.storeId === itemId && g.reached);
