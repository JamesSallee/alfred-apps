// Pure helpers for reading-kindle: which shelf pieces go to the Kindle, how each looks to KOReader's Wallabag
// sync, and the EPUB it downloads. Plain JS so `node --test` can check them (tests/reading-kindle.test.js).
// Same CPU rule as reading-peek: one linear pass at a time, no regex that can wander back over a page.

import { decode } from "../reading-peek/page.js";

const DAY = 864e5;
export const ATTIC_DAYS = 60;
const last = (it) => Math.max(Date.parse(it.savedAt || 0) || 0, Date.parse(it.openedAt || 0) || 0);

/**
 * The unread shelf pieces KOReader should hold, newest first: the same rule as the room's shelf (js/reading.js
 * placeOf), minus links the reader can't turn into an article (sites, paywalls, no address).
 * rows: [{ key: "items/<id>", value }].
 */
export function shelfPieces(rows, now = Date.now(), atticDays = ATTIC_DAYS) {
  return rows
    .filter((r) => r.key.startsWith("items/"))
    .map((r) => ({ id: r.key.slice(6), ...r.value }))
    .filter((it) => it.kind === "read" && it.url && !it.readAt && !it.gotAt && !it.sentAt && !it.looksSite && !it.paywalled
      && now - last(it) <= atticDays * DAY)
    .sort((a, z) => last(z) - last(a));
}

const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** One piece as a Wallabag entry: only the fields KOReader's plugin reads. */
export function entryOf(it) {
  const at = new Date(last(it) || Date.now()).toISOString();
  return {
    id: it.id, title: it.title || host(it.url) || "Untitled", url: it.url, domain_name: it.site || host(it.url),
    reading_time: it.minutes || 0, is_archived: it.readAt ? 1 : 0, is_starred: 0, tags: [],
    mimetype: "text/html", created_at: at, updated_at: at,
  };
}

/** A page of entries in Wallabag's shape: { page, limit, pages, total, _embedded: { items } }. */
export function entriesPage(pieces, page = 1, perPage = 30) {
  const limit = Math.max(1, Math.min(100, perPage | 0 || 30));
  const pages = Math.max(1, Math.ceil(pieces.length / limit));
  const p = Math.max(1, page | 0 || 1);
  return { page: p, limit, pages, total: pieces.length, _embedded: { items: pieces.slice((p - 1) * limit, p * limit).map(entryOf) } };
}

// ---------- Article HTML -> tidy XHTML ----------
const KEEP = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "em", "i", "strong", "b", "a", "blockquote", "ul", "ol",
  "li", "pre", "code", "figcaption", "sup", "sub", "dl", "dt", "dd", "small", "cite", "q", "s", "u"]);
const VOID = new Set(["br", "hr"]);
const BLOCKISH = new Set(["div", "section", "figure", "table", "tr", "td", "th", "tbody", "thead", "main", "article"]);
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

/**
 * The article's HTML with only reading tags kept (no attributes but a link's href), text re-escaped and every
 * element closed, so the EPUB's XHTML parses. Pictures and tables are dropped; a table's cells stay as paragraphs.
 */
export function toXhtml(html, base = "") {
  const out = [], stack = [];
  let at = 0;
  const text = (s) => { const t = decode(s.replace(/<[^>]*$/, "")); if (t) out.push(esc(t)); };
  const close = (name) => {
    const i = stack.lastIndexOf(name);
    if (i < 0) return;
    while (stack.length > i) out.push(`</${stack.pop()}>`);
  };
  TAG.lastIndex = 0;
  for (let m; (m = TAG.exec(html));) {
    text(html.slice(at, m.index));
    at = TAG.lastIndex;
    const name = m[2].toLowerCase(), closing = m[1] === "/";
    if (VOID.has(name)) { if (!closing) out.push(`<${name}/>`); continue; }
    if (BLOCKISH.has(name)) {
      if (stack.includes("p")) close("p");
      out.push(" ");
      continue;
    }
    if (!KEEP.has(name)) continue;
    if (closing) { close(name); continue; }
    if (name === "p" && stack.includes("p")) close("p");
    if (name === "a") {
      const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3]);
      let url = href ? decode(href[1] ?? href[2] ?? href[3] ?? "") : "";
      try { url = url ? new URL(url, base || undefined).href : ""; } catch { url = ""; }
      if (/^https?:/i.test(url)) { out.push(`<a href="${esc(url)}">`); stack.push("a"); }
      continue;
    }
    out.push(`<${name}>`);
    stack.push(name);
  }
  text(html.slice(at));
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join("").replace(/\s{2,}/g, " ").replace(/<p>\s*<\/p>/g, "").trim();
}

// ---------- A small EPUB (zip, stored) ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A zip with every file stored (no compression): [{ name, data: Uint8Array | string }] -> Uint8Array. */
export function zip(files) {
  const enc = new TextEncoder(), locals = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === "string" ? enc.encode(f.data) : f.data, crc = crc32(data);
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true); head.setUint16(4, 20, true); head.setUint16(6, 0x0800, true);
    head.setUint16(8, 0, true); head.setUint32(14, crc, true); head.setUint32(18, data.length, true);
    head.setUint32(22, data.length, true); head.setUint16(26, name.length, true);
    locals.push(new Uint8Array(head.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    centrals.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cenSize = centrals.reduce((n, b) => n + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true); end.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of parts) { out.set(b, at); at += b.length; }
  return out;
}

const CSS = "body{font-family:serif;line-height:1.45;margin:0 0.4em}h1{font-size:1.4em;line-height:1.2;margin:0 0 0.3em}" +
  ".by{font-size:0.85em;color:#444;margin:0 0 1.2em}p{margin:0 0 0.8em;text-indent:0}blockquote{margin:0.6em 1.2em;font-style:italic}" +
  ".end{margin-top:2em;font-size:0.85em;color:#444;border-top:1px solid #999;padding-top:0.6em}";

/**
 * The EPUB for one piece. body is tidy XHTML from toXhtml, or "" when the page gave no article (then the book
 * says so and gives the link, rather than failing the download and retrying every sync).
 */
export function epubFor(it, body, now = new Date()) {
  const title = it.title || host(it.url) || "Untitled", site = it.site || host(it.url);
  const by = [site, it.minutes ? `${it.minutes} min` : "", "from the Reading Room"].filter(Boolean).join(" · ");
  const main = body || `<p>The page didn't give up a readable copy (a paywall or a sign-in, most likely). It's still on your shelf to read on the phone:</p><p>${esc(it.url)}</p>`;
  const xhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en"><head><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body><h1>${esc(title)}</h1><p class="by">${esc(by)}</p>
${main}
<p class="end">${esc(it.url)}<br/>Finished? Mark it finished in KOReader and the Reading Room ticks it off at the next sync.</p>
</body></html>`;
  const uid = `urn:alfred-reading:${it.id}`;
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="uid">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">${esc(uid)}</dc:identifier><dc:title>${esc(title)}</dc:title>
<dc:creator>${esc(site || "Reading Room")}</dc:creator><dc:language>en</dc:language><dc:date>${now.toISOString().slice(0, 10)}</dc:date><dc:source>${esc(it.url)}</dc:source></metadata>
<manifest><item id="text" href="text.xhtml" media-type="application/xhtml+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/></manifest>
<spine toc="ncx"><itemref idref="text"/></spine></package>`;
  const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(uid)}"/></head>
<docTitle><text>${esc(title)}</text></docTitle><navMap><navPoint id="p1" playOrder="1"><navLabel><text>${esc(title)}</text></navLabel><content src="text.xhtml"/></navPoint></navMap></ncx>`;
  return zip([
    { name: "mimetype", data: "application/epub+zip" },
    { name: "META-INF/container.xml", data: `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>` },
    { name: "OEBPS/content.opf", data: opf },
    { name: "OEBPS/toc.ncx", data: ncx },
    { name: "OEBPS/style.css", data: CSS },
    { name: "OEBPS/text.xhtml", data: xhtml },
  ]);
}

/** A Reading Room id, as the room makes them. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
