// Getting the Journal out again, on James's device after unlock (js/journal.js):
//   • "Download my journal": a zip of every entry (journal.json) and every photo (photos/<id>.jpg), readable,
//     so he is never locked in. Made in memory and handed straight to the browser's download; nothing is uploaded.
//   • "Print this year": the year's entries laid out as a book (a title page, then a page or more per day written,
//     photos in place), for the browser's own Save as PDF. Nothing is kept anywhere.
// Pure functions, so the tests can run them under Node.

import { esc } from "./ui.js";
import { formatHtml } from "./journal-core.js";

// ---------- a small zip writer (files stored as they are: photos are already compressed) ----------

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** [{ name, bytes }] -> the bytes of a zip that any computer can open. Every file is dated `at`. */
export function writeZip(files, at = new Date()) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.bytes, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true); // UTF-8 names
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    parts.push(new Uint8Array(lh.buffer), name, data); central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}

// ---------- the download ----------

const byTime = (a, b) => a.date.localeCompare(b.date) || (a.created || 0) - (b.created || 0);

/** The decrypted entries as a plain, readable JSON document. Photo keys are left out; photos are files beside it. */
export function exportJson(entries, at = new Date()) {
  return {
    exported: at.toISOString(),
    about: "The Journal from Alfred's Study. Photos are in photos/, named as listed under each entry.",
    entries: [...entries].sort(byTime).map((e) => ({
      date: e.date, created: e.created ? new Date(e.created).toISOString() : null,
      title: e.title || "", text: e.text || "", tags: e.tags || [], place: e.place || "", weather: e.weather || null,
      day: e.day || null, prompt: e.prompt || "", oneLine: !!e.oneLine,
      photos: (e.photos || []).map((p) => `photos/${p.id}.jpg`),
    })),
  };
}

// ---------- the printed year ----------

const longDay = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const monthName = (d) => new Date(d + "T12:00").toLocaleDateString("en-GB", { month: "long" });
const paras = (t) => formatHtml(t); // the same light formatting as on screen

/** The years that have entries, newest first. */
export const yearsWritten = (entries) => [...new Set(entries.map((e) => e.date.slice(0, 4)))].sort().reverse();

/** The year as a book: a title page, a page for each month's start, then each day written on its own page.
 *  photoSrc(id) gives each photo's address (an object URL in the page). */
export function bookHtml(year, entries, photoSrc = () => "") {
  const list = entries.filter((e) => e.date.startsWith(String(year))).sort(byTime);
  const days = [...new Set(list.map((e) => e.date))];
  let lastMonth = "";
  const pages = days.map((d) => {
    const mine = list.filter((e) => e.date === d), m = d.slice(0, 7);
    const head = m !== lastMonth ? `<h2 class="b-month">${esc(monthName(d))}</h2>` : "";
    lastMonth = m;
    return `<section class="b-day">${head}<h3>${esc(longDay(d))}</h3>${mine.map((e) => {
      const meta = [e.place, e.weather ? `${e.weather.temp}°F${e.weather.sky ? ", " + e.weather.sky : ""}` : ""].filter(Boolean).join(" · ");
      return `<article class="b-entry">${e.title ? `<h4 class="b-headline">${esc(e.title)}</h4>` : ""}${meta ? `<p class="b-meta">${esc(meta)}</p>` : ""}${e.prompt ? `<p class="b-prompt">${esc(e.prompt)}</p>` : ""}${paras(e.text)}
        ${(e.photos || []).map((p) => `<figure><img src="${esc(photoSrc(p.id))}" alt=""></figure>`).join("")}</article>`;
    }).join("")}</section>`;
  }).join("");
  return `<section class="b-title"><p class="b-small">The Journal</p><h1>${esc(year)}</h1><p class="b-small">${days.length} ${days.length === 1 ? "day" : "days"} written</p></section>${pages}`;
}

/** Whether to offer the year's book on the Today page: in December, once a year, until printed or put aside. */
export const offerBook = (today, offeredFor) => today.slice(5, 7) === "12" && offeredFor !== today.slice(0, 4);
