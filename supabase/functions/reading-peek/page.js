// Pure helpers for the reading-peek function: a fetched page -> its title, length, kind, picture, price and article.
// Plain JS so `node --test` can check them (tests/reading-peek.test.js).
//
// Edge functions get about 2 s of CPU a request, so everything here is one linear pass or a jump with indexOf:
// no regex that can wander back over the page. The page is read once for its <meta> tags, JSON-LD and title
// (pageFacts), scripts and the like are cut out once (strip), and the cleaned text is reused for the word count
// and the offline copy.

export const WPM = 230;
export const MAX_PARSE = 600_000; // characters of cleaned page we look at for words and the copy
export const MAX_COPY = 1_500_000;

export const decode = (s) => String(s)
  .replace(/&#(\d+);/g, (_, n) => { try { return String.fromCodePoint(Number(n)); } catch { return " "; } })
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return " "; } })
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");

// A tag with its attributes, quotes respected (a content="…" can hold a ">").
const META = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
const ATTR = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
const LD = /<script\b[^>]*application\/ld\+json[^>]*>/gi;
const SCRIPT_END = /<\/script\s*>/gi;

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(ATTR)) {
    const k = m[1].toLowerCase();
    if (!(k in out)) out[k] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return out;
}

/**
 * Everything the head (and the odd tag in the body) says about the page, in one pass each:
 * { meta: Map<key, content>, refresh: { delay, url } | null, ld: [json text], title }
 */
export function pageFacts(html) {
  const meta = new Map();
  let refresh = null;
  for (const m of html.matchAll(META)) {
    const a = attrs(m[0]);
    const key = (a.property || a.name || a.itemprop || "").toLowerCase();
    if (key && "content" in a && !meta.has(key)) meta.set(key, decode(a.content.trim()));
    if (!refresh && /^refresh$/i.test(a["http-equiv"] || "") && a.content) {
      const r = /^\s*(\d*)[^;]*;?\s*(?:url\s*=\s*)?(.*)$/i.exec(a.content);
      const url = (r?.[2] || "").trim().replace(/^['"]|['"]$/g, "");
      if (url) refresh = { delay: Number(r[1]) || 0, url: decode(url) };
    }
  }
  const ld = [];
  LD.lastIndex = 0;
  for (let m; (m = LD.exec(html));) {
    SCRIPT_END.lastIndex = LD.lastIndex;
    const end = SCRIPT_END.exec(html);
    if (!end) break;
    ld.push(html.slice(LD.lastIndex, end.index));
    LD.lastIndex = SCRIPT_END.lastIndex;
  }
  const t0 = html.search(/<title\b/i);
  let title = "";
  if (t0 >= 0) {
    const open = html.indexOf(">", t0), close = html.slice(open, open + 4000).search(/<\/title\s*>/i);
    if (open > 0 && close > 0) title = decode(html.slice(open + 1, open + close));
  }
  return { meta, refresh, ld, title };
}

/** A redirect stub (t.co sends one to anything that isn't a known browser): <meta http-equiv="refresh" content="0;URL=…">. */
export function refreshTo(facts, base) {
  if (!facts.refresh) return "";
  try { return new URL(facts.refresh.url, base).href; } catch { return ""; }
}

export function titleOf(facts) {
  const m = facts.meta;
  let t = (m.get("og:title") || m.get("twitter:title") || facts.title || "").replace(/\s+/g, " ").trim();
  if (/^https?:\/\/\S+$/i.test(t)) return ""; // a redirect stub titled with the address: no title at all
  const site = (m.get("og:site_name") || "").replace(/\s+/g, " ").trim();
  if (site && t.length > site.length + 3) {
    const end = new RegExp(`\\s+[|\\-–—:·]\\s+${site.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    t = t.replace(end, "");
  }
  return t.slice(0, 200);
}

/** Only public web addresses: never this server's own network. */
export function publicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return null;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.includes(":")) return null;
  return u;
}

export function imageOf(facts, base) {
  const m = facts.meta;
  const raw = m.get("og:image") || m.get("og:image:url") || m.get("twitter:image");
  if (!raw) return "";
  try {
    const u = new URL(raw, base);
    return u.protocol === "https:" && publicUrl(u.href) ? u.href.slice(0, 1000) : "";
  } catch { return ""; }
}

const SYMBOL = { USD: "$", GBP: "£", EUR: "€", CAD: "CA$", AUD: "A$", JPY: "¥" };
export function priceOf(facts) {
  const m = facts.meta;
  let amount = m.get("product:price:amount") || m.get("og:price:amount") || "";
  let cur = m.get("product:price:currency") || m.get("og:price:currency") || "";
  if (!amount) {
    for (const b of facts.ld) {
      const p = /"price"\s*:\s*"?([\d.,]+)"?/.exec(b);
      if (p) { amount = p[1]; cur = /"priceCurrency"\s*:\s*"([A-Z]{3})"/.exec(b)?.[1] || ""; break; }
    }
  }
  const n = Number(String(amount).replace(/,/g, ""));
  if (!n || !isFinite(n)) return "";
  const shown = n % 1 ? n.toFixed(2) : n.toLocaleString("en-US");
  cur = cur.toUpperCase();
  return SYMBOL[cur] ? SYMBOL[cur] + shown : cur ? `${shown} ${cur}` : shown;
}

// Pages describe themselves for search engines: JSON-LD ("@type": "Recipe"), microdata, or og:type.
const ldHas = (facts, types) => facts.ld.some((b) => new RegExp(`"@type"\\s*:\\s*(\\[[^\\]]*)?"(${types})"`).test(b));
export const isRecipe = (facts, html) => ldHas(facts, "Recipe") || /itemtype=["']https?:\/\/schema\.org\/Recipe["']/i.test(html);
export const isArticle = (facts) =>
  ldHas(facts, "Article|NewsArticle|BlogPosting|Report|ScholarlyArticle|OpinionNewsArticle") || facts.meta.get("og:type") === "article";

// ---------- Cutting tags out, linearly ----------
const openers = new Map(), closers = new Map();
const opener = (tags) => {
  const k = tags.join("|");
  if (!openers.has(k)) openers.set(k, new RegExp(`<!--|<(${k})(?=[\\s/>])`, "gi"));
  return openers.get(k);
};
const closer = (tag) => {
  if (!closers.has(tag)) closers.set(tag, new RegExp(`</${tag}\\s*>`, "gi"));
  return closers.get(tag);
};

/** The page without these elements (and without comments). An element that never closes runs to the end. */
export function strip(html, tags) {
  const open = opener(tags);
  open.lastIndex = 0;
  const out = [];
  let at = 0;
  for (let m; (m = open.exec(html));) {
    out.push(html.slice(at, m.index));
    let end;
    if (m[0] === "<!--") {
      const e = html.indexOf("-->", open.lastIndex);
      end = e < 0 ? html.length : e + 3;
    } else {
      const c = closer(m[1].toLowerCase());
      c.lastIndex = open.lastIndex;
      const e = c.exec(html);
      end = e ? c.lastIndex : html.length;
    }
    out.push(" ");
    at = open.lastIndex = end;
  }
  out.push(html.slice(at));
  return out.join("");
}

/** Each <tag>…</tag> in the page, the first close after each open (as the old lazy match did). */
export function spans(html, tag, max = 50) {
  const open = new RegExp(`<${tag}(?=[\\s/>])`, "gi"), close = closer(tag);
  const out = [];
  for (let m; out.length < max && (m = open.exec(html));) {
    close.lastIndex = open.lastIndex;
    const e = close.exec(html);
    if (!e) break;
    out.push(html.slice(m.index, close.lastIndex));
    open.lastIndex = close.lastIndex;
  }
  return out;
}

// Never part of the reading: gone before anything else is looked at.
export const JUNK = ["script", "style", "noscript", "svg", "template", "iframe", "object", "embed", "math", "canvas"];
// The page's furniture: not counted as words, not kept in the copy.
export const FURNITURE = ["nav", "header", "footer", "aside", "form", "button", "select", "dialog", "textarea"];

/** How many words a stretch of (already cleaned) page holds. */
export function countWords(html) {
  const text = decode(html.replace(/<[^>]*>/g, " "));
  let n = 0;
  for (const m of text.matchAll(/\S+/g)) if (/[a-z]/i.test(m[0])) n++;
  return n;
}

/** The page with its junk gone, cut to MAX_PARSE. Done once, then used for words and the copy. */
export const cleaned = (html) => strip(html, JUNK).slice(0, MAX_PARSE);

/** Reading words: the first <article>, else <main>, else the whole (cleaned) page, without its furniture. */
export function wordsOf(clean) {
  const body = spans(clean, "article", 1)[0] || spans(clean, "main", 1)[0] || clean;
  return countWords(strip(body, FURNITURE));
}

/**
 * The article's part of the page, with the obvious furniture taken out: the biggest of <article>, <main> or <body>
 * that has real words in it. The page's allow-list does the rest (js/reading-offline.js, cleanCopy).
 */
export function copyOf(clean) {
  const bits = [...spans(clean, "article"), spans(clean, "main", 1)[0] || "", spans(clean, "body", 1)[0] || clean]
    .filter(Boolean).map((b) => strip(b, FURNITURE));
  const scored = bits.map((b, i) => ({ b, w: countWords(b), body: i === bits.length - 1 }));
  const best = scored.filter((x) => !x.body && x.w > 300).sort((a, z) => z.w - a.w)[0] || scored[scored.length - 1];
  if (!best || best.w <= 300) return "";
  return best.b.replace(/<(link|meta|input|base)\b[^>]*>/gi, "").slice(0, MAX_COPY);
}

/** Minutes to read, or null when it's a paywall or sign-in page (a few hundred words of chrome). */
export const minutesFor = (words) => (words > 300 ? Math.max(1, Math.round(words / WPM)) : null);
