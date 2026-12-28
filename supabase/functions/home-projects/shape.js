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

// ---------- The house list: Home Projects' short copy for Alfred ----------
// Sent nightly and on Sunday afternoons; each send replaces the last, whole, at alfred/house. Home Projects stays the
// source. Titles, dates, status, safety, who it's for and how often it repeats: no notes, costs or contractors.

export const HOUSE_KEY = "house";
const WHO = ["james", "maggie", "both"];
const UNITS = ["week", "month", "year"];

/** A target or due date: "YYYY-MM-DD" or a month "YYYY-MM". Anything else is null. */
const when = (v) => (realDay(v) ? v : typeof v === "string" && MONTH.test(v) && Number(v.slice(5)) >= 1 && Number(v.slice(5)) <= 12 ? v : null);

/** One project or upkeep job from the list -> its short copy, or throws with a plain reason. */
export function cleanProject(x) {
  if (!x || typeof x !== "object") throw new Error("A project must be an object.");
  const id = str(x.id, 64);
  if (!ID.test(id)) throw new Error(`Project id "${id}" isn't a Home Projects id (letters, digits, - _ .).`);
  const title = str(x.title, 200);
  if (!title) throw new Error(`Project ${id}: needs a title.`);
  const who = str(x.for, 10).toLowerCase();
  const n = Number(x.every?.n), unit = x.every?.unit;
  return {
    id, title,
    status: str(x.status, 40),
    due: when(x.due), target: when(x.target),
    safety: x.safety === true,
    for: WHO.includes(who) ? who : null,
    every: Number.isInteger(n) && n >= 1 && n <= 60 && UNITS.includes(unit) ? { n, unit } : null,
  };
}

/** The whole list -> { value, skipped } for alfred/house. Ids appear once (the first wins). */
export function cleanList(list, now = new Date()) {
  const projects = [], skipped = [], seen = new Set();
  for (const x of list) {
    try {
      const p = cleanProject(x);
      if (seen.has(p.id)) throw new Error(`Project ${p.id}: sent twice.`);
      seen.add(p.id); projects.push(p);
    } catch (e) { skipped.push({ id: String(x?.id ?? "?").slice(0, 64), why: e.message }); }
  }
  return { value: { projects, at: now.toISOString(), by: SOURCE }, skipped };
}

// ---------- Errands moving to Home Projects ("Move to Home Projects" in the Errand Book) ----------
// The page marks an errand with sendHome { to, at }. Home Projects collects ({"incoming":true}) and answers
// (received: [{ id, item, link } | { id, refused }]). Nothing is pushed out: salluebs.com opens nothing past its sign-in.

const ITEM = /^(task|project|upkeep)-[A-Za-z0-9_.-]{1,64}$/;
const ERRAND = /^[A-Za-z0-9_.-]{1,64}$/;

/** A send target as the page wrote it, checked; null if it isn't one. */
export function cleanTo(to) {
  if (!to || typeof to !== "object") return null;
  if (typeof to.project === "string" && /^project-[A-Za-z0-9_.-]{1,64}$/.test(to.project)) return { project: to.project };
  if (to.newProject === true) return { newProject: true };
  const u = to.upkeep;
  if (u && Number.isInteger(u.n) && u.n >= 1 && u.n <= 60 && UNITS.includes(u.unit))
    return { upkeep: { n: u.n, unit: u.unit, next: realDay(u.next) ? u.next : null } };
  return null;
}

/**
 * Rows ({ key, value, deleted }) -> what Home Projects collects: open errands marked to go and not refused, oldest
 * mark first, at most 50. Each is repeated on every ask until Home Projects answers it.
 */
export function outgoing(rows) {
  return rows
    .filter((r) => !r.deleted && r.key.startsWith("tasks/") && r.value?.sendHome && !r.value.sendHome.refused
      && r.value.status !== "done" && r.value.source !== SOURCE && cleanTo(r.value.sendHome.to))
    .sort((a, b) => String(a.value.sendHome.at || "").localeCompare(String(b.value.sendHome.at || "")))
    .slice(0, 50)
    .map((r) => {
      const v = r.value;
      return {
        id: r.key.slice(6), title: str(v.title, 200), to: cleanTo(v.sendHome.to),
        due: realDay(v.due) ? v.due : null, priority: PRIORITIES.includes(v.priority) ? v.priority : "Normal",
        for: "james", notes: typeof v.notes === "string" ? v.notes.trim().slice(0, 2000) : "",
      };
    });
}

/** The mark once Home Projects has collected it, so the page can say so. */
export const collected = (value, now = new Date()) =>
  value.sendHome?.collected ? value : { ...value, sendHome: { ...value.sendHome, collected: now.toISOString() } };

/** One answer from Home Projects, checked, or throws with a plain reason. */
export function cleanReceived(r) {
  if (!r || typeof r !== "object") throw new Error("An answer must be an object.");
  const id = typeof r.id === "string" ? r.id.trim() : "";
  if (!ERRAND.test(id)) throw new Error(`"${id}" isn't an errand id.`);
  if (typeof r.refused === "string" && r.refused.trim()) return { id, refused: str(r.refused, 300) };
  const item = typeof r.item === "string" ? r.item.trim() : "";
  if (!ITEM.test(item)) throw new Error(`Errand ${id}: item must be task-, project- or upkeep- and an id.`);
  const link = typeof r.link === "string" && /^https:\/\/\S{1,490}$/.test(r.link.trim()) ? r.link.trim() : null;
  return { id, item, link };
}

/**
 * What an answer does to the errand's row. Made: the errand leaves (deleted) with movedTo, even if James pressed Undo
 * after it was collected (the item already exists, so collection wins; `late` says so). Refused: the errand stays and
 * shows why. Returns { value, deleted } to write, or { skip: why }.
 */
export function applyReceived(row, r, now = new Date()) {
  if (!row) return { skip: "No such errand." };
  const v = row.value || {};
  if (r.refused) {
    if (row.deleted || !v.sendHome) return { skip: "Not waiting to go." };
    return { value: { ...v, sendHome: { ...v.sendHome, refused: r.refused } }, deleted: false };
  }
  if (v.movedTo) return v.movedTo.item === r.item ? { skip: "Already moved." } : { skip: `Already moved as ${v.movedTo.item}.` };
  if (row.deleted) return { skip: "Removed in the Errand Book." };
  return {
    value: { ...v, movedTo: { item: r.item, ...(r.link ? { link: r.link } : {}), at: now.toISOString(), ...(v.sendHome ? {} : { late: true }) } },
    deleted: true,
  };
}
