// "Heard from your watch" in the Study (index.html): what James said to Alfred from his wrist, what each part became,
// and Undo. The words arrive through supabase/functions/alfred-heard as `alfred` heard/<id>; Alfred files them and adds
// `reply` and `items`. Pure functions over stores, checked in tests/heard.test.js; the page only draws.
//
// Each item says how to take itself back, in `undo`: the steps are in supabase/functions/alfred-heard/undo.js, which the
// function shares, so Undo here and on the watch do the same. A sentence that needs James's yes carries `ask`.

import { esc } from "./ui.js";
import { ymd } from "./dates.js";
import { mayUndo, takeBack, undoSaid } from "../supabase/functions/alfred-heard/undo.js";
import { askOpen } from "../supabase/functions/alfred-heard/heard.js";

/** How long before James is offered the Errand Book instead: Alfred usually answers within a minute. */
export const SLOW_MS = 5 * 60e3;
const STUCK_MS = 20 * 60e3; // claimed by Alfred but never finished

/** Sentences, newest first: [{ id, ...row }]. */
export const heardList = (alfred) => alfred.list("heard/").filter((x) => x.value?.text)
  .map(({ key, value }) => ({ id: key.slice(6), ...value })).sort((a, b) => String(b.at).localeCompare(String(a.at)));

/** How long the question is left to the watch before the Study's front page asks it too. */
export const ASK_MS = 2 * 60e3;

/** Whether Alfred asked for a yes or no and James hasn't given one: the only thing the front page shows from the watch. */
export const unanswered = (h, now = Date.now()) => h.status === "filed" && askOpen(h, now) && !(now - new Date(h.filedAt || h.at).getTime() < ASK_MS);

/** Whether a sentence has waited long enough to offer the Errand Book instead. */
export function isStuck(h, now = Date.now()) {
  const age = now - new Date(h.ask?.answeredAt || h.at).getTime(); // a yes starts the clock again
  return h.status === "waiting" ? age > SLOW_MS || (!!h.trouble && age > 0) : h.status === "filing" ? age > STUCK_MS : false;
}

/** One step taken back in its synced store: "done", "gone" or "changed". */
function undoStep(s, storeOf) {
  if (!mayUndo(s)) return "changed";
  const store = storeOf(s.app), r = takeBack(s, store.get(s.key));
  if (r.remove) store.remove(s.key); else if (r.next) store.set(s.key, r.next);
  return r.did;
}

/** Take back one item of a sentence and mark it. Returns what to say. `storeOf(app)` opens a synced store. */
export function undoItem(alfred, storeOf, id, i, now = new Date()) {
  const row = alfred.get("heard/" + id), item = row?.items?.[i];
  if (!item || item.undone || !item.undo?.length) return "There's nothing to undo there.";
  const got = item.undo.slice().reverse().map((s) => undoStep(s, storeOf));
  const said = undoSaid(got);
  alfred.set("heard/" + id, { ...row, items: row.items.map((x, n) => (n === i ? { ...x, undone: now.toISOString(), said } : x)) });
  return said;
}

/** With no Alfred to ask: put the sentence in the Errand Book word for word, as a voice errand always was. */
export function toErrandBook(alfred, todo, id, { now = new Date(), newId = () => crypto.randomUUID() } = {}) {
  const row = alfred.get("heard/" + id);
  if (!row || !isStuck(row, now.getTime())) return false;
  const tid = newId(), title = row.text.charAt(0).toUpperCase() + row.text.slice(1);
  todo.set("tasks/" + tid, { id: tid, title, area: "", priority: "Normal", status: "todo", triage: true, wantsSlot: true, source: "watch", created: now.toISOString() });
  const { trouble, ask, ...rest } = row; // an errand now, so there's nothing left to say yes to
  alfred.set("heard/" + id, { ...rest, status: "filed", filedAt: now.toISOString(), reply: "It's in the Errand Book, word for word.",
    items: [{ room: "Errand Book", what: title, undo: [{ do: "row", app: "todo", key: "tasks/" + tid }] }] });
  return true;
}

// ---------- pairing ----------
// The watch makes its own token and keeps it. James opens "Pair a watch" here, the watch leaves the token's hash, and
// he says yes if both show the same six characters.

export const PAIR_MS = 10 * 60e3;
export const pairCode = (hash) => /^[0-9a-f]{64}$/.test(hash || "") ? `${hash.slice(0, 3)} ${hash.slice(3, 6)}`.toUpperCase() : "";
export const openPairing = (alfred, now = Date.now()) => alfred.set("watch/pairing", { until: new Date(now + PAIR_MS).toISOString() });
export const closePairing = (alfred) => alfred.remove("watch/pairing");
/** Say yes to the watch showing `code`. False if another watch's hash has arrived since the code was drawn. */
export function confirmPairing(alfred, code, now = new Date()) {
  const p = alfred.get("watch/pairing");
  if (!p?.hash || !(new Date(p.until) > now) || pairCode(p.hash) !== code) return false;
  alfred.set("watch/app", { hash: p.hash, created: ymd(now) });
  alfred.remove("watch/pairing");
  return true;
}

// ---------- drawing ----------

const time = (iso) => { const d = new Date(iso); return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() < 12 ? "am" : "pm"}`; };
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

/** A calendar change waiting for his yes, or what became of it. */
function askHtml(ask, now) {
  const text = `<p>${esc(ask.text)}</p>`;
  if (askOpen({ ask }, now.getTime())) return `<div class="h-ask">${text}<div class="row"><button type="button" class="h-btn" data-answer="yes">Yes, do it</button><button type="button" class="h-btn" data-answer="no">No</button></div></div>`;
  const end = ask.state === "no" ? "You said no." : ask.state === "open" ? "That offer ran out. Say it again if you still want it." : ask.state === "done" ? "" : "You said yes.";
  return `<div class="h-ask off">${text}${end ? `<small>${end}</small>` : ""}</div>`;
}

/** One sentence: his words, what each part became, and Undo. */
export function heardHtml(h, now = new Date()) {
  const when = ymd(new Date(h.at)) === ymd(now) ? time(h.at) : `${DAY.format(new Date(h.at))}, ${time(h.at)}`;
  let body = "";
  if (h.status === "filed") {
    const items = (h.items || []).map((it, i) => `<li${it.undone ? ' class="off"' : ""}><span><b>${esc(it.room)}</b> ${esc(it.what)}${it.undone ? `<small>${esc(it.said || "Undone.")}</small>` : ""}</span>${
      !it.undone && it.undo?.length ? `<button type="button" class="h-btn" data-undo="${i}" aria-label="Undo: ${esc(it.what)}">Undo</button>` : ""}</li>`).join("");
    body = items ? `<ul>${items}</ul>` : "";
    if (h.reply && (!items || h.say)) body = `<p class="h-say voice">${esc(h.reply)}</p>` + body;
    if (h.ask?.text) body += askHtml(h.ask, now);
  } else if (isStuck(h, now.getTime())) {
    body = `<p class="h-say voice">I haven't got to this one. It's safe here.</p><button type="button" class="h-btn" data-errand>Put it in the Errand Book</button>`;
  } else body = `<p class="h-say voice">Filing it now.</p>`;
  return `<article class="heard-one" data-id="${esc(h.id)}"><p class="h-words"><q>${esc(h.text)}</q><small>${esc(when)}</small></p>${body}</article>`;
}
