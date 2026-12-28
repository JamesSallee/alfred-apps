// The shared crate's rules, kept apart from the function so they can be tested under Node (tests/records-share.test.js).
// Guests see only what's needed to pick a record; they can leave a request, nothing else.

export const MAX_OPEN = 40;   // requests waiting at once; past this, guests are asked to wait
export const MAX_NAME = 40;
export const MAX_NOTE = 140;

const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

/** reading rows (records/*) -> what a guest sees: owned records only, with no notes, prices or dates. */
export function crateFor(rows) {
  return rows
    .filter((r) => r.key.startsWith("records/") && r.value && r.value.status === "own" && r.value.album)
    .map((r) => ({ id: r.key.slice(8), artist: r.value.artist || "", album: r.value.album, year: r.value.year || "",
      genres: Array.isArray(r.value.genres) ? r.value.genres : [], cover: /^https:\/\//.test(r.value.cover || "") ? r.value.cover : "", live: !!r.value.seenLive }));
}

/** The record ids with a request waiting, so the page can mark them. */
export const requestedIds = (rows) => [...new Set(rows.filter((r) => r.key.startsWith("requests/") && r.value?.record).map((r) => r.value.record))];

/** A guest's request -> the row to write, or an Error with a message fit to show them. */
export function requestFrom(body, rows, { now, newId }) {
  const name = clean(body?.name, MAX_NAME), note = clean(body?.note, MAX_NOTE), id = String(body?.id || "");
  if (!name) throw new Error("Put your name, so the host knows who asked.");
  const rec = rows.find((r) => r.key === "records/" + id && r.value?.status === "own");
  if (!rec) throw new Error("That record isn't in the crate.");
  const open = rows.filter((r) => r.key.startsWith("requests/"));
  if (open.some((r) => r.value?.record === id && String(r.value?.name).toLowerCase() === name.toLowerCase())) return null; // asked already: fine
  if (open.length >= MAX_OPEN) throw new Error("The host has plenty of requests waiting. Try again in a while.");
  return { key: "requests/" + newId(), value: { record: id, artist: rec.value.artist || "", album: rec.value.album, name, note, at: now } };
}

/** Same length, compared all the way through. */
export function sameToken(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
