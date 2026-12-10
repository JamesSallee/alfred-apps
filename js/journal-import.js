// Bringing the old journal app's JSON export into the Journal, on James's device (js/journal.js runs it after
// unlock). The export is a zip: one or more <journal name>.json files and a photos/ folder (videos, audio and PDFs
// are left behind). Nothing here sends anything anywhere; the page encrypts each entry before it is stored.
// Pure functions plus a small zip reader that uses the browser's own DecompressionStream, so Node can test it.

import { withHeadline } from "./journal-core.js";

// ---------- a small zip reader ----------

/** The files in a zip, as Map(name -> { size, read(): Promise<Uint8Array> }). Folders are left out. */
export function readZip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("That file isn't a zip.");
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  if (p === 0xffffffff) throw new Error("That zip is too big to read here. Export it without videos.");
  const files = new Map(), dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("That zip looks damaged.");
    const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (name.endsWith("/") || name.startsWith("__MACOSX/")) continue;
    files.set(name, {
      size,
      read: async () => {
        const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
        const data = b.subarray(start, start + csize);
        if (method === 0) return data.slice();
        if (method !== 8) throw new Error(`Can't unpack ${name}.`);
        return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
      },
    });
  }
  return files;
}

// ---------- the old app's entries ----------

/** The day an entry was written, where it was written: "YYYY-MM-DD". */
export function localDate(iso, tz = "America/New_York") {
  const d = new Date(iso);
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
  catch { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(d); }
}

/** The old app's Markdown as plain words: photo markers out, its backslash escapes undone, no runs of blank lines. */
export function plainText(md) {
  return String(md || "")
    .replace(/!\[[^\]]*\]\(dayone-moment:[^)]*\)/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** One old entry -> a Journal entry body (not yet encrypted), with the photos it needs from the zip. */
export function fromOldEntry(e) {
  const body = oldBody(e);
  return { title: "", ...withHeadline(body) };
}
function oldBody(e) {
  const loc = e.location || {}, w = e.weather || {};
  const photos = [...(e.photos || [])].sort((a, b) => (a.orderInEntry ?? 0) - (b.orderInEntry ?? 0))
    .map((p) => ({ file: `photos/${p.md5}.${p.type || "jpeg"}`, w: p.width, h: p.height }));
  return {
    date: localDate(e.creationDate, e.timeZone),
    created: Date.parse(e.creationDate) || Date.now(),
    text: plainText(e.text),
    tags: [...(e.tags || [])],
    place: String(loc.placeName || loc.localityName || "").trim(),
    weather: typeof w.temperatureCelsius === "number" ? { temp: Math.round(w.temperatureCelsius * 9 / 5 + 32), sky: String(w.conditionsDescription || "").trim() } : null,
    day: { events: [], ticks: [] },
    prompt: "", oneLine: false, shared: false,
    importedFrom: String(e.uuid || ""),
    photoFiles: photos,
  };
}

/** Every entry in the export's JSON files, oldest first, leaving out any already brought in (by the old app's id). */
export async function oldEntries(files, already = new Set()) {
  const out = [];
  for (const [name, f] of files) {
    if (name.includes("/") || !name.toLowerCase().endsWith(".json")) continue;
    let json;
    try { json = JSON.parse(new TextDecoder().decode(await f.read())); } catch { continue; }
    for (const e of json.entries || []) {
      if (!e || !e.creationDate) continue;
      const body = fromOldEntry(e);
      if (body.importedFrom && already.has(body.importedFrom)) continue;
      if (!body.text && !body.photoFiles.length) continue;
      out.push(body);
    }
  }
  return out.sort((a, b) => a.created - b.created);
}
