// The Breather's gap rule (supabase/functions/breather/gap.js): when to tap James's phone and watch. Pure sums, no imports, so the `breather` edge
// function (Deno) and the tests (Node) share it. James's choice (11 Dec 2026): tap ONLY just after a meeting ends,
// never in a quiet stretch, because heads-down time isn't on the calendar and an empty slot is not a break.
// Busy times are the week's meetings (`shutdown` plans/<Monday> blocks, times only) and his own timed events
// (`alfred` calendar/<date>). Everything is New York time.

export const WINDOWS = [{ from: "11:15", to: "12:30" }, { from: "14:30", to: "15:45" }];
export const MIN_MINUTES = 10;
const JUST_ENDED = 10;   // a meeting that ended this many minutes ago or less counts as "just"
const CAP = 30;          // never promise more than half an hour
const STALE = 15;        // a Focus Room session this long past its end is forgotten
const OFF = /\b(day[- ]?off|holidays?|vacation|leave|pto|ooo|away)\b/i;
const NOT_OFF = /\b(kick-?off|away game|away match)\b/i;

const mins = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + (m || 0); };

/** New York's date, weekday (1 = Monday … 7 = Sunday) and minutes since midnight for a moment. */
export function nyClock(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit",
    day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((p) => [p.type, p.value]));
  const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(parts.weekday) + 1;
  return { day: `${parts.year}-${parts.month}-${parts.day}`, weekday, nowMin: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** The day's busy blocks in minutes since midnight, merged and sorted. All-day events don't count. */
export function busyBlocks({ planBlocks = [], events = [], day }) {
  const raw = [];
  for (const b of planBlocks) if (b?.day === day && b.start && b.end) raw.push({ start: mins(b.start), end: mins(b.end) });
  for (const e of events) {
    if (!e || e.allDay || !e.start || !e.end) continue;
    const s = nyClock(new Date(e.start)), f = nyClock(new Date(e.end));
    if (s.day !== day) continue;
    raw.push({ start: s.nowMin, end: f.day === day ? f.nowMin : 24 * 60 });
  }
  raw.sort((a, b) => a.start - b.start);
  const out = [];
  for (const b of raw) {
    const last = out[out.length - 1];
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else out.push({ ...b });
  }
  return out;
}

/** A day off: an all-day event covering `day` called Day off, Holiday(s), Away, Vacation, Leave, PTO or OOO.
 *  All-day events are filed under their first day only, so pass the last fortnight's (`allDay` in shouldTap);
 *  their `end` date is exclusive, as Google gives it. With no `day`, every event passed counts. */
export const isDayOff = (events = [], day = null) => events.some((e) => e?.allDay && OFF.test(e.title || "") && !NOT_OFF.test(e.title || "")
  && (!day || !e.start || (String(e.start).slice(0, 10) <= day && (e.end ? day < String(e.end).slice(0, 10) : String(e.start).slice(0, 10) === day))));

/**
 * Whether to tap now: { window, minutes } or null. `windows` and `minMinutes` come from `study` breather/settings.
 * `allDay` holds all-day events from the last fortnight's calendar rows (a week away began earlier).
 * `running` is the Focus Room's `running` row; `taps` today's taps from breather/taps/<date>.
 * @param {{ nowMin: number, weekday: number, day: string, planBlocks?: object[], events?: object[], allDay?: object[],
 *   running?: { start: string, minutes: number } | null, nowMs?: number, settings?: object, taps?: { window: number }[], notToday?: boolean }} o
 */
export function shouldTap({ nowMin, weekday, day, planBlocks = [], events = [], allDay = [], running = null, nowMs = Date.now(), settings = {}, taps = [], notToday = false }) {
  if (notToday || weekday > 5 || isDayOff([...events, ...allDay], day)) return null;
  const windows = settings.windows?.length ? settings.windows : WINDOWS;
  const min = Number(settings.minMinutes) || MIN_MINUTES;
  const window = windows.findIndex((w) => nowMin >= mins(w.from) && nowMin <= mins(w.to));
  if (window < 0 || taps.some((t) => t.window === window)) return null;
  if (running?.start && nowMs < Date.parse(running.start) + ((Number(running.minutes) || 0) + STALE) * 60000) return null;
  const busy = busyBlocks({ planBlocks, events, day });
  if (busy.some((b) => nowMin >= b.start && nowMin < b.end)) return null;
  const ended = busy.filter((b) => b.end <= nowMin).pop();
  if (!ended || nowMin - ended.end > JUST_ENDED) return null;
  const next = busy.find((b) => b.start > nowMin);
  const free = next ? next.start - nowMin : CAP;
  if (free < min) return null;
  return { window, minutes: Math.min(free, CAP) };
}
