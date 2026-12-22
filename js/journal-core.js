// The Journal's sums and its lock, with no page attached, so the tests can run them under Node.
// Everything James writes is encrypted here, in the browser, before it reaches the sync layer:
//   • A random 256-bit journal key encrypts each entry (AES-GCM, a fresh 96-bit IV every time).
//   • The journal key is kept only "wrapped": encrypted by a key made from the passphrase (PBKDF2-SHA-256,
//     600,000 rounds, random salt), and a second time by a key made from the printed recovery code.
//   • The passphrase, the recovery code and the journal key itself are never stored, logged or sent.
// Readable on the server: an entry's id, its date and when it changed. Nothing else.

import { addDays, parse, ymd } from "./dates.js";

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
export const ITERATIONS = 600_000; // OWASP's advice for PBKDF2-SHA-256 (2023 onwards)
export const VERSION = 1;

// ---------- bytes ----------

export const rand = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
export const b64 = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
export const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

// ---------- the recovery code ----------
// 130 random bits written as 26 letters and digits (Crockford's base 32: no I, L, O or U), in groups of four,
// so it can be printed and typed back without ambiguity. "0" and "O", "1" and "I" or "L" are read as the same.

const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newRecoveryCode(bytes = rand(17)) {
  let bits = "", out = "";
  for (const b of bytes) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length && out.length < 26; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out.match(/.{1,4}/g).join("-");
}
/** What James typed, as the code it means: capitals, no spaces or dashes, look-alike letters mended. */
export const normaliseCode = (s) => String(s || "").toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
export const looksLikeCode = (s) => /^[0-9A-HJKMNP-TV-Z]{26}$/.test(normaliseCode(s));

// ---------- keys ----------

async function stretch(secret, salt, iterations) {
  const base = await subtle.importKey("raw", enc.encode(secret.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function wrap(raw, secret, iterations) {
  const salt = rand(16), iv = rand(12);
  const k = await stretch(secret, salt, iterations);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode("journal-key") }, k, raw));
  return { salt: b64(salt), iterations, iv: b64(iv), ct: b64(ct) };
}
async function unwrap(w, secret) {
  const k = await stretch(secret, unb64(w.salt), w.iterations);
  return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: unb64(w.iv), additionalData: enc.encode("journal-key") }, k, unb64(w.ct)));
}
const importJournalKey = (raw) => subtle.importKey("raw", raw, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);

/** Set up a new journal. Returns { keys (the row to store), key (in memory only), code (show once, then forget) }. */
export async function createJournal(passphrase, { iterations = ITERATIONS, code = newRecoveryCode() } = {}) {
  const raw = rand(32);
  const key = await importJournalKey(raw);
  const keys = { v: VERSION, kdf: "PBKDF2-SHA-256", wrapped: await wrap(raw, passphrase, iterations), recovery: await wrap(raw, normaliseCode(code), iterations), drop: await makeDropBox(key) };
  raw.fill(0);
  return { keys, key, code };
}

/** Open the journal with the passphrase or the recovery code. Returns { key, by: "passphrase"|"code" }, or null if neither fits. */
export async function unlock(keys, secret) {
  const tries = [["passphrase", keys.wrapped, secret]];
  if (keys.recovery && looksLikeCode(secret)) tries.push(["code", keys.recovery, normaliseCode(secret)]);
  for (const [by, w, s] of tries) {
    try { const raw = await unwrap(w, s); const key = await importJournalKey(raw); raw.fill(0); return { key, by }; }
    catch { /* not this one */ }
  }
  return null;
}

/** A new passphrase for the same journal key: nothing needs re-encrypting. */
export async function changePassphrase(keys, key, passphrase, { iterations = ITERATIONS } = {}) {
  const raw = new Uint8Array(await subtle.exportKey("raw", key));
  const wrapped = await wrap(raw, passphrase, iterations); raw.fill(0);
  return { ...keys, wrapped };
}
/** A new recovery code; the old one stops working. Returns { keys, code }. */
export async function newRecovery(keys, key, { iterations = ITERATIONS, code = newRecoveryCode() } = {}) {
  const raw = new Uint8Array(await subtle.exportKey("raw", key));
  const recovery = await wrap(raw, normaliseCode(code), iterations); raw.fill(0);
  return { keys: { ...keys, recovery }, code };
}

// ---------- entries ----------
// The row: entries/<id> = { date, updated, v, iv, ct }. Inside ct: { text, tags, place, weather, day, oneLine, created }.
// The id and date are bound into the ciphertext, so a row can't be passed off as another day's.

const aad = (id, date) => enc.encode(`journal-entry|${id}|${date}`);
export async function sealEntry(key, id, date, body, updated = Date.now()) {
  const iv = rand(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(id, date) }, key, enc.encode(JSON.stringify(body))));
  return { date, updated, v: VERSION, iv: b64(iv), ct: b64(ct) };
}
export async function openEntry(key, id, row) {
  const pt = await subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv), additionalData: aad(id, row.date) }, key, unb64(row.ct));
  return { id, date: row.date, updated: row.updated, ...JSON.parse(dec.decode(pt)) };
}
export const newEntryId = (now = Date.now()) => now.toString(36) + b64(rand(3)).replace(/[+/=]/g, "x");

// ---------- the passphrase ----------
// Simple, picturable words. Five drawn at random from these 256 make about 40 bits; with 600,000 rounds a
// guesser would need centuries. James may use his own words instead.

export const WORDS = (
  "acorn almond anchor apple apron arrow attic badge badger bagel bakery banjo barn basket beacon beaver beetle " +
  "bell bench berry bicycle biscuit bison blanket blossom bluebell boat bonfire boot bottle bramble bread brick " +
  "bridge broom bucket button cabin cactus camel candle canoe canyon carrot castle cedar cellar chalk cherry " +
  "chimney cider cinnamon cliff clock cloud clover cobble coconut comet compass copper cottage crayon cricket " +
  "crown crumpet cup curtain daisy desert dolphin donkey door dragon drum dune eagle easel elbow ember emerald " +
  "engine falafel falcon feather fern ferry fiddle fig flag flute fog forest fossil fountain fox garden garlic " +
  "gate gecko glacier glove goat gondola goose grape gravel guitar hammer hamster harbour harp harvest hat hazel " +
  "hedge helmet heron hill honey horse igloo island ivy jacket jam jasmine jelly jigsaw juniper kayak kettle key " +
  "kite kitten koala ladder lagoon lantern lemon lemur library lighthouse lily lobster locket magnet mango map " +
  "maple marble meadow melon mirror mitten moon moss mountain mushroom napkin needle nest nutmeg oak oar olive " +
  "onion orange orchard otter owl paddle palace pancake parrot peach peanut pebble pelican pencil pepper piano " +
  "pickle pigeon pillow pine planet plum pocket pony postcard puddle pumpkin quill rabbit radish raft rainbow " +
  "raven ribbon river robin rocket rope saddle sail salmon sandal satchel scarf seagull shell shovel silver sled " +
  "snail spoon squirrel stable star stove straw sundial swan teacup tent thimble thistle tiger toast tortoise " +
  "tower tractor trumpet tulip tunnel turnip umbrella valley velvet violin wagon walnut walrus wand wheel whistle " +
  "willow window wizard wool yacht yarn yoghurt zebra zipper"
).split(" ");

/** n random words, chosen fairly (no modulo bias: 256 words, one byte each). */
export function suggestWords(n = 5, bytes = rand(n)) {
  return Array.from(bytes.slice(0, n), (b) => WORDS[b % WORDS.length]);
}

// ---------- looking back (all on decrypted entries, in memory) ----------

const byNewest = (a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0);

/** Entries from this day and month in earlier years, newest year first. 29 Feb shows on 28 Feb in other years. */
export function onThisDay(entries, day) {
  const md = day.slice(5), leapless = md === "02-28" && !isLeap(+day.slice(0, 4));
  return entries.filter((e) => e.date < day.slice(0, 4) && (e.date.slice(5) === md || (leapless && e.date.slice(5) === "02-29")))
    .sort(byNewest);
}
const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Every entry whose words, tags or place hold all of the query's words, newest first. */
export function search(entries, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries.filter((e) => {
    const hay = fold([e.title, e.text, e.place, ...(e.tags || [])].join(" "));
    return words.every((w) => hay.includes(w));
  }).sort(byNewest);
}

/** An entry brought in from the old journal kept its headline as a first line "# Like this". Give it back as
 *  `title` and take it off the words. Entries that already have a `title` (even "") are left alone. */
export function withHeadline(e) {
  if (!e || e.title != null || !e.importedFrom) return e;
  const m = /^#{1,6}[ \t]+(.+?)[ \t#]*(?:\n+|$)/.exec(String(e.text || ""));
  if (!m) return e;
  return { ...e, title: m[1].trim().slice(0, HEADLINE_MAX), text: String(e.text).slice(m[0].length).trim() };
}
export const HEADLINE_MAX = 140;

/** Places used before, most recent first, without repeats (case ignored). */
export function recentPlaces(entries, n = 6) {
  const seen = new Set(), out = [];
  for (const e of [...entries].sort(byNewest)) {
    const p = String(e.place || "").trim(), k = p.toLowerCase();
    if (p && !seen.has(k)) { seen.add(k); out.push(p); if (out.length >= n) break; }
  }
  return out;
}

/** A month's calendar, Monday first: weeks of 7 cells, each a date string or null for the padding. */
export function monthGrid(ym) {
  const first = parse(ym + "-01"), lead = (first.getDay() + 6) % 7;
  const cells = Array(lead).fill(null);
  for (let d = ym + "-01"; d.startsWith(ym); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}
export const shiftMonth = (ym, n) => { const d = parse(ym + "-01"); d.setMonth(d.getMonth() + n); return ymd(d).slice(0, 7); };

// ---------- the day's context strip ----------

/** James's own events for the day, as "10:00 Dentist". Alfred's ◆ blocks and all-day markers aside, nothing else. */
export function stripEvents(calDoc) {
  return (calDoc?.events || [])
    .filter((e) => e && e.title && !e.alfred && !String(e.title).trim().startsWith("◆"))
    .sort((a, b) => String(a.start || "").localeCompare(String(b.start || "")))
    .map((e) => ({ time: e.allDay || !e.start ? "" : String(e.start).slice(11, 16), title: String(e.title).trim() }));
}
/** The Ledger habits ticked that day, by name, in the Ledger's order. */
export function stripTicks(dayRec, habits) {
  const done = dayRec?.done || {};
  return habits.filter((h) => done[h.id]).map((h) => h.name || h.id);
}
/** WMO weather code -> a word, as the Wardrobe says it. */
export const sky = (c) => c == null ? "" : c === 0 ? "Clear" : c <= 2 ? "Partly cloudy" : c === 3 ? "Overcast" : c <= 48 ? "Fog" : c <= 57 ? "Drizzle"
  : c <= 67 ? "Rain" : c <= 77 ? "Snow" : c <= 82 ? "Showers" : c <= 86 ? "Snow showers" : "Thunderstorms";

// ---------- prompts (only when asked) ----------

/** One prompt: sometimes about something in the day's strip, otherwise from the list. Never the one just shown. */
export function pickPrompt(list, ctx = {}, last = null, r = Math.random) {
  const fromDay = [
    ...(ctx.events || []).map((e) => `${e.title}: how did it go, and what surprised you?`),
    ...(ctx.place ? [`What did ${ctx.place} look and sound like today?`] : []),
  ];
  const pool = (fromDay.length && r() < 0.35 ? fromDay : list).filter((p) => p !== last);
  return pool.length ? pool[Math.floor(r() * pool.length)] : list[0];
}

/** Which days in a list of entry rows have something written: a Set of dates. Readable without the key. */
export const writtenDays = (rows) => new Set(rows.map((r) => r.date));

// ---------- photos ----------
// A photo is shrunk in the page (about 1600 px on the long edge, plus a 400 px thumbnail), which also drops its
// location and camera details, then each copy is sealed: the stored file is the 12-byte IV and the ciphertext,
// bound to the photo's id and which copy it is. The bucket only ever holds these files.

export const PHOTO_EDGE = 1600, THUMB_EDGE = 400;
const photoAad = (id, kind) => enc.encode(`journal-photo|${id}|${kind}`);
export async function sealPhoto(key, id, kind, bytes) {
  const iv = rand(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: photoAad(id, kind) }, key, bytes));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return out;
}
export async function openPhoto(key, id, kind, sealed) {
  const b = new Uint8Array(sealed);
  return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: b.slice(0, 12), additionalData: photoAad(id, kind) }, key, b.slice(12)));
}
/** The size to draw a w × h picture at so its long edge is at most max (never enlarged). */
export function fitSize(w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}
export const newPhotoId = () => "p" + Date.now().toString(36) + b64(rand(4)).replace(/[+/=]/g, "x");

// ---------- checking a backup (the NAS copy made by nas/photo-backup.sh, agreed 21 Dec 2026) ----------
// The copy holds the bucket's files as they are: "<photo id>-f" and "-t", sealed. Checking one opens each picked
// file with the key, here on the device, and writes nothing anywhere.

/** A backup file's name ("p…-f" or "p…-t", any folder in front) -> { id, kind }, or null for anything else. */
export function backupPhotoName(name) {
  const m = /^(p[0-9A-Za-z]+)-([ft])$/.exec(String(name || "").split("/").pop());
  return m ? { id: m[1], kind: m[2] } : null;
}

/** outcomes: [{ id, kind, ok }] with ok true (opened), false (wouldn't open) or null (no entry lists that photo).
 *  knownIds: the photo ids the entries list. -> { opened, failed, strangers, missing, others } */
export function backupCheckSummary(outcomes, knownIds, others = 0) {
  const seen = new Set(outcomes.map((o) => o.id));
  return {
    opened: outcomes.filter((o) => o.ok === true).length,
    failed: outcomes.filter((o) => o.ok === false).length,
    strangers: outcomes.filter((o) => o.ok === null).length,
    missing: [...new Set(knownIds)].filter((id) => !seen.has(id)).length,
    others,
  };
}

/** The check's result in a few plain sentences. */
export function backupCheckLine(s) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const out = [];
  if (!s.opened && !s.failed && !s.strangers) out.push("None of those files were journal photos. Pick the files inside the copy's journal folder.");
  else if (!s.failed) out.push(`All ${n(s.opened, "copy", "copies")} opened with your key. The backup would bring them back.`);
  else out.push(`${n(s.opened, "copy", "copies")} opened; ${n(s.failed, "copy", "copies")} wouldn't. Let the NAS copy run again, and if they still won't open, tell Alfred.`);
  if (s.opened && s.missing) out.push(`${n(s.missing, "photo", "photos")} in your entries ${s.missing === 1 ? "wasn't" : "weren't"} among the files picked (fine if you picked only some).`);
  if (s.strangers) out.push(`${n(s.strangers, "file belongs", "files belong")} to photos since taken out of entries; the copy keeps them, sealed.`);
  if (s.others) out.push(`${n(s.others, "other file was", "other files were")} skipped.`);
  out.push("Nothing was uploaded, saved or changed.");
  return out.join(" ");
}

// ---------- the drop box: writing without the passphrase (James, 9 Dec 2026) ----------
// Like a letterbox: anyone holding the phone can post an entry in, only the passphrase opens it. The journal has
// a P-256 key pair. Its public half is stored readable (`keys.drop.pub`); its private half is sealed under the
// journal key. A new entry written while locked makes its own one-off key pair, meets the public key (ECDH, then
// HKDF-SHA-256) to get that entry's AES key, and stores its one-off public half (`epk`) on the row. Only the
// journal's private key, so only an unlocked journal, can make that AES key again. While locked the page can't
// read anything older, and the entry vanishes from the screen once James is done with it.

const ECDH = { name: "ECDH", namedCurve: "P-256" };
const pubOf = (j) => ({ kty: j.kty, crv: j.crv, x: j.x, y: j.y }); // the same fields, in the same order, every time

/** The journal's key pair: { pub (readable), iv, ct (the private half, sealed under the journal key) }. */
export async function makeDropBox(key) {
  const pair = await subtle.generateKey(ECDH, true, ["deriveBits"]);
  const pub = pubOf(await subtle.exportKey("jwk", pair.publicKey));
  const priv = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
  const iv = rand(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode("journal-drop") }, key, priv));
  priv.fill(0);
  return { pub, iv: b64(iv), ct: b64(ct) };
}

async function entryKeyFrom(bits, epk) {
  const base = await subtle.importKey("raw", bits, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode("journal-drop-v1"), info: enc.encode(JSON.stringify(pubOf(epk))) }, base, 256));
}
const importPub = (jwk) => subtle.importKey("jwk", { ...pubOf(jwk), ext: true }, ECDH, false, []);
export const aesKey = (raw) => subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

/** A new entry written while locked: { epk (goes on the row), raw (its AES key, kept in memory while writing) }. */
export async function dropKeyFor(pub) {
  const eph = await subtle.generateKey(ECDH, true, ["deriveBits"]);
  const bits = await subtle.deriveBits({ name: "ECDH", public: await importPub(pub) }, eph.privateKey, 256);
  const epk = pubOf(await subtle.exportKey("jwk", eph.publicKey));
  return { epk, raw: await entryKeyFrom(bits, epk) };
}
/** Seal an entry written while locked. The row is an ordinary entry row plus `epk`. */
export async function sealDropped(drop, id, date, body, updated = Date.now()) {
  return { ...(await sealEntry(await aesKey(drop.raw), id, date, body, updated)), epk: drop.epk };
}
/** Open a locked-written row with the unlocked journal: { entry, raw }. */
export async function openDropped(key, keys, id, row) {
  const pkcs8 = await subtle.decrypt({ name: "AES-GCM", iv: unb64(keys.drop.iv), additionalData: enc.encode("journal-drop") }, key, unb64(keys.drop.ct));
  const priv = await subtle.importKey("pkcs8", pkcs8, ECDH, false, ["deriveBits"]);
  const bits = await subtle.deriveBits({ name: "ECDH", public: await importPub(row.epk) }, priv, 256);
  const raw = await entryKeyFrom(bits, row.epk);
  return { entry: await openEntry(await aesKey(raw), id, row), raw };
}

// ---------- light formatting (James, 9 Dec 2026) ----------
// Entries stay plain text with a few marks, so they read fine anywhere (the download, a plain editor):
//   **bold**   *italic*   "- " starts a list item   "> " starts a quote   a blank line starts a paragraph.

const escHtml = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inline = (s) => escHtml(s)
  .replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*\w])\*(?=\S)(.+?)(?<=\S)\*(?!\*)/g, "$1<em>$2</em>");

/** An entry's text as safe HTML: paragraphs, line breaks, lists, quotes, bold and italic. Nothing else gets through. */
export function formatHtml(text) {
  const out = [];
  let para = [], list = [], quote = [];
  const flush = () => {
    if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    if (list.length) out.push(`<ul>${list.map((l) => `<li>${inline(l)}</li>`).join("")}</ul>`);
    if (quote.length) out.push(`<blockquote>${quote.map(inline).join("<br>")}</blockquote>`);
    para = []; list = []; quote = [];
  };
  for (const line of String(text || "").replace(/\r/g, "").split("\n")) {
    const li = /^\s*[-•]\s+(.*)$/.exec(line), q = /^\s*>\s?(.*)$/.exec(line);
    if (!line.trim()) { flush(); continue; }
    if (li) { if (para.length || quote.length) flush(); list.push(li[1]); }
    else if (q) { if (para.length || list.length) flush(); quote.push(q[1]); }
    else { if (list.length || quote.length) flush(); para.push(line); }
  }
  flush();
  return out.join("");
}
/** The words without the marks, for a one-line preview. */
export const plainOf = (text) => String(text || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/(^|[^*\w])\*(.+?)\*/g, "$1$2").replace(/^\s*(?:[-•]|>)\s?/gm, "");

/** A toolbar press on a textarea's text: { text, start, end } after it. `kind`: b, i, ul or q.
 *  Bold and italic wrap the selection (or drop the marks in, with the cursor between); a list or quote marks each
 *  selected line (or the line the cursor is on), and takes the marks off again if every line already has them. */
export function applyMark(text, start, end, kind) {
  if (kind === "b" || kind === "i") {
    const m = kind === "b" ? "**" : "*", sel = text.slice(start, end);
    return { text: text.slice(0, start) + m + sel + m + text.slice(end), start: start + m.length, end: end + m.length };
  }
  const mark = kind === "ul" ? "- " : "> ", re = kind === "ul" ? /^\s*[-•]\s+/ : /^\s*>\s?/;
  const from = text.lastIndexOf("\n", start - 1) + 1;
  let to = text.indexOf("\n", Math.max(end - (end > start && text[end - 1] === "\n" ? 1 : 0), start));
  if (to < 0) to = text.length;
  const lines = text.slice(from, to).split("\n");
  const off = lines.every((l) => re.test(l));
  const next = lines.map((l) => off ? l.replace(re, "") : mark + l).join("\n");
  return { text: text.slice(0, from) + next + text.slice(to), start: from, end: from + next.length };
}
