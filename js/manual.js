// The owner's manuals in the Garage: where to get each car's PDF, the quick facts, and the search.
// The PDFs themselves never come into this repo (it's public, and they're Honda's and Subaru's): one copy lives in the
// Study's private Storage and each device keeps its own for offline search (js/manual-file.js). Bookmarks are shared: `manual/<car>/<page>` in `garage`.
//
// The search is the old Accord app's (accord-garage, ManualImporter.kt): plain questions become words, everyday
// phrases become the manual's own words, each word may match a synonym or the start of a longer word, a misspelling
// is put right from the manual's own vocabulary, and pages are ranked so the one that answers comes first.
// Pure functions over [{ page, text }], so the tests run under Node.

/** Where to get each car's manual. `pdf` is a direct download; `page` is the maker's own page for owners. */
export const SOURCES = {
  accord: {
    title: "2008 Accord Coupe Owner's Manual",
    pdf: "https://techinfo.honda.com/rjanisis/pubs/om/AAD080/AAD0808OM.pdf",
    how: "Honda's PDF, about 400 pages. Download it, then add it here.",
  },
  forester: {
    title: "2015 Forester Owner's Manual",
    page: "https://www.subaru.com/owners",
    how: "On subaru.com: Owners, Vehicle Resources, then 2015 Forester. Download the owner's manual PDF, then add it here.",
  },
};

/**
 * Quick facts. `value` only where it was read from the manual: the Accord's by the old app (printed page numbers), the
 * Forester's from the 2015 manual's Specifications chapter ("Specs", non-turbo 2.5i). The rest are a search away. `q` is the search a tap runs.
 */
const F = (label, q, value = "", src = "") => ({ label, q, value, src });
export const FACTS = {
  accord: [
    F("Engine oil", "engine oil", "SAE 5W-20", "p. 306"),
    F("Oil with filter", "engine oil capacity", "4.4 US qt (4.2 L)", "p. 309"),
    F("Drain plug torque", "drain plug", "29 lbf·ft (39 N·m)", "p. 309"),
    F("Transmission fluid", "automatic transmission fluid", "Honda ATF-Z1 (now ATF DW-1)", "p. 314"),
    F("Coolant", "coolant", "Honda Long-Life Type 2"),
    F("Brake fluid", "brake fluid", "Honda DOT 3"),
    F("Tyre pressure, cold", "tire pressure", "32 psi front and rear", "p. 336"),
    F("Tyre size", "tire size", "P225/50R17 93V", "p. 336"),
    F("Spare", "spare tire", "60 psi, T135/80D16", "p. 336"),
    F("Wheel nut torque", "wheel nut", "80 lbf·ft (108 N·m)", "p. 352"),
    F("Headlight bulbs", "headlight bulb", "H11 low, 9005 high", "p. 377"),
    F("Warning lights", "indicator lights"),
    F("Fuses", "fuse"),
    F("Maintenance Minder", "maintenance minder"),
  ],
  forester: [
    F("Engine oil", "engine oil", "0W-20 synthetic", "Specs"),
    F("Oil with filter", "engine oil capacity", "5.1 US qt (4.8 L)", "Specs"),
    F("Fuel", "fuel octane", "Regular 87, 15.9 gal tank", "Specs"),
    F("CVT fluid", "cvt fluid", "Subaru's own (ask the dealer)", "Specs"),
    F("Rear differential oil", "differential gear oil", "75W-90, GL-5", "Specs"),
    F("Coolant", "coolant", "Subaru Super Coolant", "Specs"),
    F("Brake fluid", "brake fluid", "DOT 3 or DOT 4", "Specs"),
    F("Tyre pressure, cold", "tire inflation pressure", "On the driver's door-jamb label"),
    F("Tyre size", "tire size", "P225/60R17 98H", "Specs"),
    F("Spare", "temporary spare tire", "60 psi, T145/80D17", "Specs"),
    F("Wheel nut torque", "wheel nut tightening torque", "89 lbf·ft (120 N·m)", "Specs"),
    F("Spark plugs", "spark plug", "NGK SILZKAR7B11", "Specs"),
    F("Battery", "battery", "55D23L", "Specs"),
    F("Maintenance schedule", "maintenance schedule"),
    F("Fuses", "fuse"),
  ],
};

const STOP = new Set(["how", "do", "does", "i", "the", "a", "an", "to", "my", "is", "what", "where", "when", "of", "in", "on",
  "for", "and", "or", "can", "you", "it", "are", "should", "with", "set", "change", "check", "find", "get", "use", "why",
  "which", "there", "me", "this", "that", "car"]);

// Everyday phrases and the words the manuals use for them. Each keeps itself as an option too.
const PHRASES = [
  ["check engine", ["malfunction indicator", "check engine"]],
  ["engine light", ["malfunction indicator", "check engine"]],
  ["gas cap", ["fuel fill cap", "fuel filler cap"]],
  ["gas tank", ["fuel tank"]],
  ["gas door", ["fuel fill door", "fuel filler door", "fuel filler lid"]],
  ["oil life", ["maintenance minder"]],
  ["key fob", ["remote transmitter", "keyless"]],
  ["jump start", ["jump starting"]],
  ["flat tyre", ["flat tire"]],
  ["tyre pressure", ["tire pressure", "inflation pressure"]],
];

const SYN = {
  gas: ["fuel", "gasoline"], fuel: ["gasoline"], trunk: ["boot", "cargo"], boot: ["trunk", "cargo"],
  fob: ["remote", "transmitter", "keyless"], remote: ["transmitter"],
  tyre: ["tire"], tyres: ["tire"], tire: ["tyre"], tires: ["tire"],
  ac: ["air", "conditioning", "climate"], heater: ["heating", "climate"], wipers: ["wiper", "washer"],
  lights: ["light", "lamp", "bulb"], light: ["lamp", "indicator"], bulb: ["lamp"], radio: ["audio"],
  jump: ["jumpstart", "jumping", "booster"], flat: ["spare", "puncture"], maintenance: ["minder", "schedule"],
  clock: ["time"], coolant: ["antifreeze"], fuses: ["fuse"], fuse: ["fuses"],
  cvt: ["lineartronic", "continuously"], awd: ["wheel", "symmetrical"], diff: ["differential"],
  bonnet: ["hood"], windscreen: ["windshield"], petrol: ["fuel", "gasoline"],
};

/** Lower-case words of at least two letters or digits. */
export const tokens = (text) => String(text || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

/**
 * A question as word groups. Each group is met if any of its options is on the page: a phrase as written, a single
 * word as the start of a word ("brake" finds "brakes"). `label` is what the person typed.
 */
export function terms(raw) {
  let text = " " + String(raw || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ") + " ";
  const groups = [];
  for (const [from, alts] of PHRASES) {
    if (text.includes(` ${from} `)) { groups.push({ label: from, options: [...new Set([from, ...alts])] }); text = text.replace(` ${from} `, " "); }
  }
  for (const w of [...new Set(tokens(text))]) {
    if (STOP.has(w)) continue;
    groups.push({ label: w, options: [w, ...(SYN[w] || [])] });
  }
  return groups;
}

/** Every word worth highlighting for these groups. */
export const highlights = (groups) => [...new Set(groups.flatMap((g) => g.options.flatMap((o) => o.split(" "))))].filter((w) => w.length > 1 && !STOP.has(w));

/** A manual's pages made ready to search, once: tokens per page and the word counts across the manual. */
export function prepare(pages, sections = []) {
  const vocab = new Map();
  const list = pages.filter((p) => p && p.text).map((p) => {
    const lower = p.text.toLowerCase().replace(/\s+/g, " "), toks = tokens(lower);
    for (const t of toks) vocab.set(t, (vocab.get(t) || 0) + 1);
    return { page: p.page, text: p.text, lower, toks };
  });
  return { pages: list, vocab, sections };
}

function count(p, option) {
  if (option.includes(" ")) { let n = 0, i = p.lower.indexOf(option); while (i >= 0) { n++; i = p.lower.indexOf(option, i + option.length); } return n; }
  let n = 0; for (const t of p.toks) if (t.startsWith(option)) n++; return n;
}
const hits = (p, g) => g.options.reduce((n, o) => n + count(p, o), 0);

/** Edit distance, a swap of two neighbouring letters counting as one. */
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

/** The manual's closest word to a misspelling, or null. Short words and numbers are left alone. */
export function correct(word, vocab) {
  if (word.length < 4 || /\d/.test(word)) return null;
  const limit = word.length <= 5 ? 1 : 2;
  let best = null, bestD = limit + 1, bestN = 0;
  for (const [w, n] of vocab) {
    if (Math.abs(w.length - word.length) > limit) continue;
    const dd = distance(word, w);
    if (dd < bestD || (dd === bestD && n > bestN)) { best = w; bestD = dd; bestN = n; }
  }
  return bestD <= limit ? best : null;
}
const known = (word, vocab) => word in SYN || vocab.has(word) || [...vocab.keys()].some((k) => k.startsWith(word));

/** A short piece of the page around the first match, for the results list. */
export function snippet(text, words, width = 160) {
  const flat = String(text).replace(/\s+/g, " ").trim(), lower = flat.toLowerCase();
  let at = -1;
  for (const w of words) { const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`); const m = re.exec(lower); if (m && (at < 0 || m.index < at)) at = m.index + m[1].length; }
  if (at < 0) return flat.slice(0, width) + (flat.length > width ? "…" : "");
  const start = Math.max(0, at - Math.round(width / 3)), end = Math.min(flat.length, start + width);
  return (start > 0 ? "…" : "") + flat.slice(start, end).trim() + (end < flat.length ? "…" : "");
}

/**
 * Search a prepared manual. Every word must be on the page (or a synonym of it); if no page has them all, any will do.
 * Returns { hits: [{ page, score, snippet, heading }], words (to highlight), corrected (the question as fixed, or null) }.
 */
export function search(index, raw, max = 30) {
  let groups = terms(raw);
  if (!groups.length || !index?.pages?.length) return { hits: [], words: [], corrected: null };
  let fixed = false;
  groups = groups.map((g) => {
    if (g.options.length > 1 || g.label.includes(" ") || known(g.label, index.vocab)) return g;
    const c = correct(g.label, index.vocab);
    if (!c) return g;
    fixed = true;
    return { label: c, options: [c, ...(SYN[c] || [])] };
  });
  let found = index.pages.filter((p) => groups.every((g) => hits(p, g) > 0));
  if (!found.length) found = index.pages.filter((p) => groups.some((g) => hits(p, g) > 0));
  const n = found.length;
  const idf = groups.map((g) => Math.log(1 + n / Math.max(1, found.filter((p) => hits(p, g) > 0).length)));
  const phrase = groups.map((g) => g.label).join(" ");
  const words = highlights(groups);
  const ranked = found.map((p) => {
    let score = 0;
    groups.forEach((g, i) => { const tf = hits(p, g); if (tf) score += (1 + Math.log(tf)) * idf[i]; });
    if (groups.length > 1 && p.lower.includes(phrase)) score += 3;
    // A chapter or section that starts on this page and is named for the question.
    const heading = (index.sections || []).find((s) => s.page === p.page && groups.some((g) => g.options.some((o) => s.title.toLowerCase().includes(o))));
    if (heading) score += 2.5;
    // Contents and index pages list every topic: push them down.
    if (p.toks.length && p.toks.filter((t) => /^\d+$/.test(t)).length / p.toks.length > 0.2) score *= 0.4;
    return { page: p.page, score, snippet: snippet(p.text, words), heading: heading?.title || null };
  }).sort((a, b) => b.score - a.score || a.page - b.page).slice(0, max);
  return { hits: ranked, words, corrected: fixed ? groups.map((g) => g.label).join(" ") : null };
}

/** The chapter a page sits in: the last section starting on or before it. */
export function chapterOf(sections, page) {
  let best = null;
  for (const s of sections || []) if (s.page <= page && (!best || s.page >= best.page)) best = s;
  return best?.title || null;
}

/** Shared bookmarks for one car, by page: [{ page, label, by, at }]. */
export const bookmarks = (store, carId) => store.list(`manual/${carId}/`)
  .map((x) => ({ page: Number(x.key.split("/").pop()), ...x.value })).filter((b) => Number.isFinite(b.page)).sort((a, b) => a.page - b.page);
