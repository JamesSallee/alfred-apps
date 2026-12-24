// What James says to his watch, without the network: checking what arrived, the row it becomes, and the tap that says
// what Alfred did with it. Pure and import-free, so index.ts (Deno) and tests/heard.test.js (Node) share it.

export const MAX_WORDS = 1000; // characters: a long ramble, not a recording
export const KEEP_DAYS = 30;
const ID = /^[a-z0-9-]{8,40}$/;

/** A sentence from the watch: { id, text }, or an error in plain words. The id is made on the watch, so a resend after
 *  a lost signal is the same sentence, never a second one. */
export function cleanSay(body) {
  const id = String(body?.id ?? "").toLowerCase(), text = String(body?.text ?? "").replace(/\s+/g, " ").trim();
  if (!ID.test(id)) throw new Error("That needs an id.");
  if (!text) throw new Error("Nothing was said.");
  return { id, text: text.slice(0, MAX_WORDS) };
}

/** The row a sentence starts as (app "alfred", key heard/<id>). It is saved before Alfred is woken. */
export const newRow = (text, at) => ({ text, at, status: "waiting", by: "watch" });

/** Whether the Study has a "Pair a watch" window open. */
export const pairingOpen = (row, now) => !!row?.until && new Date(row.until).getTime() > now;

/** What the watch may see of a sentence: how it's getting on and Alfred's short answer, nothing else. */
export const forWatch = (row) => ({ status: row?.status || "gone", reply: row?.status === "filed" ? String(row.reply || "") : "" });

/** The tap once a sentence is filed: Alfred's short answer, opening the list with Undo in the Study. */
export function heardTap(row, key) {
  return { title: "Alfred", body: String(row?.reply || "").trim() || "Filed. It's in the Study.",
    open: `index.html#heard?i=${encodeURIComponent(String(key).slice("heard/".length))}` };
}

/** Only Anthropic's own address for starting a scheduled task, so a mistyped setting can't send the key elsewhere. */
export const goodFireUrl = (u) => /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/trig_[A-Za-z0-9]+\/fire$/.test(String(u || ""));
