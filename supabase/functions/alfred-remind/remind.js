// Daily reminders James asked for (29 Dec 2026): meditate in the morning, journal at night; and (30 Dec 2026) one
// at 8 am that opens Start on the Writing Desk; and (31 Dec 2026) a second 20-minute sitting at 5:30 pm. One quiet tap each,
// no second tap, nothing said about a skip. Pure, so the tests can check it; ./index.ts sends the taps.

/** The reminders and their defaults. `habit` is the Ledger habit id: once it's ticked that day, no tap. The afternoon
 *  sitting has none, because the Ledger's one Meditate tick can't tell a second sitting from the first. */
export const REMINDERS = [
  { id: "meditate", at: "06:30", habit: "meditate", title: "Meditate", body: "Twenty minutes, sitting quietly. The kettle can wait.", open: "focus.html" },
  { id: "meditate-pm", at: "17:30", habit: null, title: "Meditate", body: "Twenty minutes before the evening starts.", open: "focus.html" },
  { id: "write", at: "08:00", habit: "write", title: "Writing", body: "Press Start. Two minutes counts.", open: "desk.html" },
  { id: "journal", at: "22:00", habit: "journal", title: "The journal", body: "Five minutes. One sentence counts.", open: "desk.html#journal" },
];

/** How long after its time a reminder may still go (the check runs every 5 minutes; a late run still counts). */
export const LATE_MIN = 20;

const toMin = (hhmm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

/** The reminders with James's settings laid over the defaults: `study` reminders/settings { <id>: { at?, off? } }. */
export function withSettings(settings = {}) {
  return REMINDERS.map((r) => {
    const s = settings?.[r.id] || {};
    return { ...r, at: toMin(s.at) != null ? s.at : r.at, off: !!s.off };
  });
}

/** Which reminders tap now: switched on, due within the last LATE_MIN minutes, not tapped today, habit not yet ticked. */
export function dueReminders({ nowMin, settings = {}, taps = [], done = {} }) {
  const sent = new Set(taps.map((t) => t.id));
  return withSettings(settings).filter((r) => {
    const at = toMin(r.at);
    return !r.off && at != null && nowMin >= at && nowMin < at + LATE_MIN && !sent.has(r.id) && !(r.habit && done?.[r.habit]);
  });
}

/** What the tap carries (sent with ../breather/push.ts, kind "reminders"). */
export const reminderTap = (r) => ({ title: r.title, body: r.body, open: r.open });
