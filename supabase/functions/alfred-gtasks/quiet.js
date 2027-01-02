// Keeping the 5-minute sync quiet (Jan 2027). Supabase's free plan counts every request in its logs, and the sync
// used to rewrite every calendar day, the launcher row and its own state on every run, changed or not: rows read
// back from jsonb have their keys re-sorted, so comparing them with JSON.stringify never matched. These helpers
// decide what is really worth writing. Pure functions, no imports, so node --test can check them.
// Tests: tests/gtasks-quiet.test.js.

/** Same value, whatever order the keys are in (jsonb re-sorts them). Undefined keys count as missing.
 *  A copy of sameData in js/ui.js, kept here so the edge function deploys without the site's files. */
export function sameData(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => sameData(x, b[i]));
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && sameData(a[k], b[k]));
}

/** The calendar days that need writing: those with no row yet, or whose events changed.
 *  saved: { "<date>": row value } as read; byDay: { "<date>": events }. */
export function calendarDaysToWrite(saved, byDay) {
  return Object.keys(byDay).filter((d) => !saved[d] || !sameData(saved[d].events, byDay[d]));
}

// gtasks/state is saved at least this often while the sync runs, so lastSync stays a fair sign that it's alive.
export const STATE_HEARTBEAT_MIN = 60;

/** Is the new sync state worth saving? When anything but the timestamps changed, or lastSync is an hour old. */
export function stateWorthSaving(was, next, now = new Date()) {
  if (!was) return true;
  const bare = (s) => ({ ...s, lastSync: undefined, calendar: s.calendar && { ...s.calendar, at: undefined } });
  if (!sameData(bare(was), bare(next))) return true;
  return !(Date.parse(was.lastSync) > new Date(now).getTime() - STATE_HEARTBEAT_MIN * 60e3);
}
