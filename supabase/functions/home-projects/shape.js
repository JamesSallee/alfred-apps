// What Home Projects (salluebs.com) may put in the Errand Book, and what it may read back. Pure functions, no imports:
// used by index.ts and tests/home-projects.test.js. Anything not named here is dropped.
//
// A task is James's errand from a "Find a time" press: always area Home (never Chores, which the chore board shares
// out), always wantsSlot, never booked, calEvent, repeats or any chore-board field. Maggie's tasks never come here.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const PRIORITIES = ["High", "Normal", "Low"];
const str = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const realDay = (v) => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v + "T12:00Z"))
  && new Date(v + "T12:00Z").toISOString().slice(0, 10) === v;

export const SOURCE = "home-projects";
/** The Errand Book key for a Home Projects task id. One id, one row: a second press can't make a second errand. */
export const keyFor = (id) => `tasks/home-${id}`;

/** A Monday as "YYYY-MM-DD", or a month as "YYYY-MM": the Errand Book's planFor. Anything else is dropped. */
function planFor(v) {
  if (typeof v !== "string") return null;
  if (MONTH.test(v)) { const m = Number(v.slice(5)); return m >= 1 && m <= 12 ? v : null; }
  return realDay(v) && new Date(v + "T12:00Z").getUTCDay() === 1 ? v : null;
}

/** One task from Home Projects -> { id, key, value } for todo/tasks/home-<id>, or throws with a plain reason. */
export function cleanTask(x, now = new Date()) {
  if (!x || typeof x !== "object") throw new Error("A task must be an object.");
  const hid = str(x.id, 64);
  if (!ID.test(hid)) throw new Error(`Task id "${hid}" isn't a Home Projects id (letters, digits, - _ .).`);
  if (x.for !== undefined && x.for !== "james") throw new Error(`Task ${hid}: "Find a time" is only for James's tasks.`);
  const title = str(x.title, 200);
  if (!title) throw new Error(`Task ${hid}: needs a title.`);
  const size = Number(x.size);
  const sized = Number.isInteger(size) && size >= 5 && size <= 600;
  const link = str(x.link, 500);
  const note = str(x.notes, 1000);
  const notes = [note, /^https:\/\/\S+$/.test(link) ? link : ""].filter(Boolean).join(" — ");
  const id = "home-" + hid;
  const plan = planFor(x.planFor);
  return {
    id, key: keyFor(hid),
    value: {
      id, title, area: "Home",
      priority: PRIORITIES.includes(x.priority) ? x.priority : "Normal",
      status: "todo",
      ...(realDay(x.due) ? { due: x.due } : {}),
      ...(sized ? { size } : { triage: true }),
      ...(plan ? { planFor: plan } : {}),
      ...(notes ? { notes } : {}),
      wantsSlot: true,
      source: SOURCE, homeTask: hid,
      created: now.toISOString(),
    },
  };
}

/** Whether a row is one this endpoint may touch: written by Home Projects for that very task. */
export const ours = (value, hid) => !!value && value.source === SOURCE && value.homeTask === hid;

/** An open row stays as James left it; a done or removed one can be asked for again. */
export const isOpen = (row) => !!row && !row.deleted && row.value?.status !== "done";

/** What Home Projects may read back about its task: whether it's booked, done or removed. Nothing else. */
export function readBack(row) {
  if (!row) return { state: "missing" };
  const v = row.value || {};
  const booked = v.booked && typeof v.booked === "object" && v.booked.start ? { start: v.booked.start, end: v.booked.end ?? null } : null;
  return {
    state: row.deleted ? "removed" : v.status === "done" ? "done" : booked ? "booked" : "waiting",
    status: v.status ?? null, booked, doneAt: v.doneAt ?? null,
  };
}

/**
 * Closing from Home Projects: "done" ticks it (status, doneAt, wantsSlot false; booked and calEvent untouched, so a
 * calendar block already made stays), "remove" sets deleted. Returns { value, deleted } to write, or { skip: why }.
 */
export function closeRow(row, how, now = new Date()) {
  if (!isOpen(row)) return { skip: "Already done or removed." };
  if (row.value.repeats) return { skip: "James made it repeat in the Errand Book; tick it there." };
  if (how === "remove") return { value: row.value, deleted: true };
  if (how === "done") return { value: { ...row.value, status: "done", doneAt: now.toISOString(), wantsSlot: false }, deleted: false };
  throw new Error('how must be "done" or "remove".');
}
