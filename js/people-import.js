// The Address Book's Instagram import. The export (a .zip from Instagram's "Download your information", JSON format)
// is read here, in James's own browser. Only who and when leave this page: for each conversation, the other person's
// name and the days you exchanged messages. The messages themselves are never read, kept or sent anywhere.
import { ymd } from "./dates.js";

// Instagram writes UTF-8 bytes as separate characters ("JosÃ©"); put them back together.
export function fixText(s) {
  s = String(s ?? "");
  if (![...s].every((c) => c.charCodeAt(0) < 256)) return s;
  try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return s; }
}

/**
 * From the conversations (each { participants: [{ name }], messages: [{ sender_name, timestamp_ms }] }),
 * the months to write: { "YYYY-MM": { "<name>": { "YYYY-MM-DD": { dm, group } } } }, plus who "me" is.
 * Only sender_name and timestamp_ms are looked at.
 */
export function summarise(threads) {
  const seen = new Map();
  for (const t of threads) for (const n of new Set((t.participants || []).map((p) => fixText(p.name)))) seen.set(n, (seen.get(n) || 0) + 1);
  const me = [...seen].sort((a, z) => z[1] - a[1])[0]?.[0] || "";
  const months = {};
  const bump = (name, ms, field) => {
    if (!name || name === me || !Number.isFinite(ms)) return;
    const day = ymd(new Date(ms)), m = day.slice(0, 7);
    const rec = ((months[m] ||= {})[name] ||= {})[day] ||= {};
    rec[field] = (rec[field] || 0) + 1;
  };
  for (const t of threads) {
    const names = [...new Set((t.participants || []).map((p) => fixText(p.name)))].filter(Boolean);
    const others = names.filter((n) => n !== me);
    if (!others.length) continue;
    if (names.length <= 2) {
      // One-to-one: every message either way is a touch with the other person.
      for (const msg of t.messages || []) bump(others[0], Number(msg.timestamp_ms), "dm");
    } else {
      for (const msg of t.messages || []) bump(fixText(msg.sender_name), Number(msg.timestamp_ms), "group");
    }
  }
  return { me, months, conversations: threads.length };
}

// ---------- A small .zip reader (only what an Instagram export needs) ----------

async function bytes(file, start, end) { return new Uint8Array(await file.slice(start, end).arrayBuffer()); }
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const u64 = (b, o) => u32(b, o) + u32(b, o + 4) * 2 ** 32;

async function entries(file) {
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = await bytes(file, file.size - tailLen, file.size);
  let e = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("That isn't a .zip file.");
  let count = u16(tail, e + 10), size = u32(tail, e + 12), offset = u32(tail, e + 16);
  if (offset === 0xffffffff || count === 0xffff) { // zip64
    const loc = e - 20;
    if (loc >= 0 && u32(tail, loc) === 0x07064b50) {
      const z = await bytes(file, u64(tail, loc + 8), u64(tail, loc + 8) + 56);
      count = u64(z, 32); size = u64(z, 40); offset = u64(z, 48);
    }
  }
  const cd = await bytes(file, offset, offset + size);
  const out = [];
  for (let p = 0, i = 0; i < count && p < cd.length; i++) {
    if (u32(cd, p) !== 0x02014b50) break;
    const method = u16(cd, p + 10), nameLen = u16(cd, p + 28), extraLen = u16(cd, p + 30), commentLen = u16(cd, p + 32);
    let csize = u32(cd, p + 20), local = u32(cd, p + 42);
    const name = new TextDecoder().decode(cd.subarray(p + 46, p + 46 + nameLen));
    if (csize === 0xffffffff || local === 0xffffffff) { // zip64 extra field
      const ex = cd.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen);
      for (let q = 0; q + 4 <= ex.length;) {
        const id = u16(ex, q), len = u16(ex, q + 2);
        if (id === 1) {
          let r = q + 4;
          if (u32(cd, p + 24) === 0xffffffff) r += 8; // uncompressed size comes first
          if (csize === 0xffffffff) { csize = u64(ex, r); r += 8; }
          if (local === 0xffffffff) local = u64(ex, r);
        }
        q += 4 + len;
      }
    }
    out.push({ name, method, csize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function readEntry(file, ent) {
  const h = await bytes(file, ent.local, ent.local + 30);
  const start = ent.local + 30 + u16(h, 26) + u16(h, 28);
  const raw = file.slice(start, start + ent.csize);
  if (ent.method === 0) return raw.text();
  if (ent.method !== 8) throw new Error("This zip uses a kind of compression the page can't read.");
  return new Response(raw.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
}

/** Reads an Instagram export .zip (or a single message_1.json) and returns summarise()'s result. */
export async function readInstagram(file, onProgress = () => {}) {
  const threads = [];
  if (/\.json$/i.test(file.name)) {
    threads.push(JSON.parse(await file.text()));
  } else {
    const list = (await entries(file)).filter((e) => /(^|\/)messages\/inbox\/[^/]+\/message_\d+\.json$/.test(e.name));
    if (!list.length) throw new Error("No Instagram messages in that file. Ask for the export in JSON format with Messages ticked.");
    // A long conversation is split over message_1.json, message_2.json…; join them back up.
    const byThread = new Map();
    for (let i = 0; i < list.length; i++) {
      onProgress(i + 1, list.length);
      const j = JSON.parse(await readEntry(file, list[i]));
      const k = list[i].name.replace(/message_\d+\.json$/, "");
      const t = byThread.get(k) || { participants: j.participants || [], messages: [] };
      // Keep only who and when; drop everything else straight away.
      for (const m of j.messages || []) t.messages.push({ sender_name: m.sender_name, timestamp_ms: m.timestamp_ms });
      byThread.set(k, t);
    }
    threads.push(...byThread.values());
  }
  return summarise(threads);
}

// ---------- Texts: an SMS Backup & Restore file (.xml, or the .zip it can make) ----------
// Each message is a tag like <sms date="…" type="1" contact_name="Ana Montano" body="…"/>. Only date, contact_name
// and whether it was a group message are looked at; the body is passed over as the file streams by and never kept.

/** One tag's attributes, read with the XML's own escaping (a quote inside a message is always &quot;). */
const attrsOf = (tag) => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const unescapeXml = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Adds one text to months: { "YYYY-MM": { name: { day: { sms | group: n } } } }. Unknown numbers are skipped. */
export function countText(months, attrs) {
  const ms = Number(attrs.date);
  const names = unescapeXml(attrs.contact_name || "").split(",").map((n) => n.trim()).filter((n) => n && n !== "(Unknown)");
  if (!Number.isFinite(ms) || !names.length) return;
  const field = names.length > 1 ? "group" : "sms";
  const day = ymd(new Date(ms)), m = day.slice(0, 7);
  for (const name of names) {
    const rec = ((months[m] ||= {})[name] ||= {})[day] ||= {};
    rec[field] = (rec[field] || 0) + 1;
  }
}

/** Finds the end of a tag that starts at i, skipping any ">" inside quotes. -1 if the tag isn't all here yet. */
function tagEnd(s, i) {
  let q = false;
  for (let j = i; j < s.length; j++) {
    const c = s.charCodeAt(j);
    if (c === 34) q = !q;
    else if (c === 62 && !q) return j;
  }
  return -1;
}

/** Reads the texts backup as a stream (they can be hundreds of MB) and returns { months, texts }. */
export async function readTexts(file, onProgress = () => {}) {
  let src = file;
  if (/\.zip$/i.test(file.name)) {
    const xml = (await entries(file)).find((e) => /\.xml$/i.test(e.name));
    if (!xml) throw new Error("No backup .xml in that zip.");
    src = new Blob([await readEntry(file, xml)]);
  }
  const months = {};
  let buf = "", read = 0, texts = 0;
  const reader = src.stream().pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (value) { buf += value; read += value.length; }
    let from = 0;
    for (;;) {
      const a = buf.indexOf("<sms ", from), b = buf.indexOf("<mms ", from);
      const i = a < 0 ? b : b < 0 ? a : Math.min(a, b);
      if (i < 0) { from = Math.max(from, buf.length - 4); break; }
      const end = tagEnd(buf, i);
      if (end < 0) { from = i; break; }
      const attrs = attrsOf(buf.slice(i, end));
      countText(months, { date: attrs.date, contact_name: attrs.contact_name });
      texts++;
      from = end + 1;
    }
    buf = buf.slice(from);
    onProgress(texts, Math.min(99, Math.round((read / (src.size || 1)) * 100)));
    if (done) break;
  }
  if (!texts) throw new Error("No texts in that file. Make the backup with SMS Backup & Restore, then pick the .xml.");
  return { months, texts };
}

// ---------- WhatsApp: one chat's export ("Export chat" → Without media), a .txt or a .zip ----------
// Lines look like "12/31/25, 9:41 PM - Ana Montano: …" (Android) or "[31/12/2025, 21:41:05] Ana Montano: …" (iPhone).
// Only the date and the name before the first colon are read; the rest of the line is skipped.

const WA_LINE = /^‎?\[?(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4}),? (\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s?([AaPp]\.?[Mm]\.?)?\]?(?: -|:)? ([^:]{1,60}): /;

/** The chat's name from WhatsApp's file name: "WhatsApp Chat with Ana Montano.txt" -> "Ana Montano". */
export const chatNameOf = (fileName) => String(fileName || "").replace(/\.(txt|zip)$/i, "").replace(/^WhatsApp Chat (with|-)\s*/i, "").trim();

/**
 * From a chat's text: { chat, kind: "one" | "group", me, people: { name: { day: { whatsapp | group: n } } } }.
 * me: James's own name in WhatsApp, learnt from his first one-to-one chat (pass it back for groups).
 */
export function summariseChat(text, fileName, knownMe = "") {
  const chat = chatNameOf(fileName);
  const rows = [];
  let dayFirst = false, sure = false;
  for (const line of String(text).split(/\r?\n/)) {
    const m = WA_LINE.exec(line.replace(/^[‎‏]+/, ""));
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2]);
    if (!sure && a > 12) { dayFirst = true; sure = true; }
    if (!sure && b > 12) { dayFirst = false; sure = true; }
    rows.push({ a, b, y: Number(m[3]), who: m[7].replace(/^[~ \s]+/, "").trim() });
  }
  if (!rows.length) throw new Error("That doesn't look like a WhatsApp chat export.");
  const senders = [...new Set(rows.map((r) => r.who))];
  const one = senders.length <= 2 && (senders.includes(chat) || (knownMe && senders.includes(knownMe)));
  let me = knownMe;
  if (one && !me) me = senders.find((s) => s !== chat) || "";
  if (!one && !me) throw new Error("Import a one-to-one chat first, so the page knows which name is you; then this group.");
  const people = {};
  for (const r of rows) {
    const y = r.y < 100 ? 2000 + r.y : r.y;
    const [mo, d] = dayFirst ? [r.b, r.a] : [r.a, r.b];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const day = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const name = one ? (senders.includes(chat) ? chat : senders.find((s) => s !== me)) : r.who;
    if (!name || (!one && name === me)) continue;
    const rec = (people[name] ||= {})[day] ||= {};
    const f = one ? "whatsapp" : "group";
    rec[f] = (rec[f] || 0) + 1;
  }
  return { chat, kind: one ? "one" : "group", me, people };
}

/** Reads a WhatsApp chat export (.txt, or the .zip WhatsApp makes) and returns summariseChat()'s result. */
export async function readWhatsApp(file, knownMe = "") {
  let text;
  if (/\.zip$/i.test(file.name)) {
    const txt = (await entries(file)).find((e) => /\.txt$/i.test(e.name));
    if (!txt) throw new Error("No chat .txt in that zip.");
    text = await readEntry(file, txt);
  } else text = await file.text();
  return summariseChat(text, file.name, knownMe);
}
