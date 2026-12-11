// The link reader's parsing (supabase/functions/reading-peek/page.js). Edge functions get about 2 s of CPU a
// request; the old regex passes took several seconds on a big news page, so these check speed as well as answers.
// Every page here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleaned, copyOf, countWords, imageOf, isArticle, isRecipe, minutesFor, pageFacts, priceOf, publicUrl, refreshTo, strip,
  titleOf, wordsOf, MAX_PARSE,
} from "../supabase/functions/reading-peek/page.js";

const WORDS = "the quick brown fox jumps over a lazy dog while reading about tides and gardens".split(" ");
const para = (n) => "<p>" + Array.from({ length: n }, (_, i) => WORDS[i % WORDS.length]).join(" ") + "</p>";

// About 3 MB: big inline scripts, hundreds of svgs, eighty metas, custom elements, and one 2,400-word article.
function bigPage() {
  const metas = Array.from({ length: 80 }, (_, i) => `<meta name="x-thing-${i}" content="value ${i} &quot;quoted&quot; and 'others'">`).join("\n");
  const script = "<script>" + "var a={\"k\":\"<div class='x'>\",b:[1,2,3]};".repeat(4000) + "</script>";
  const svg = '<svg viewBox="0 0 10 10"><path d="' + "M1 1L2 2".repeat(300) + '"/></svg>';
  const cards = Array.from({ length: 400 }, (_, i) => `<div><header-tag>Card ${i}</header-tag>${svg}<a href="/s/${i}">Story ${i}</a></div>`).join("");
  const ld = '<script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"A made-up piece"}</script>';
  const head = `<head><title>A made-up piece | The Daily Example</title>${metas}
    <meta property="og:title" content="A made-up piece about tides | The Daily Example">
    <meta content="The Daily Example" property="og:site_name">
    <meta property="og:image" content="https://example.com/p.jpg">${ld}${script.repeat(8)}</head>`;
  const article = `<article><h1>A made-up piece</h1>${Array.from({ length: 60 }, () => para(40)).join("")}<aside>${svg}</aside></article>`;
  return `<!doctype html><html>${head}<body><nav>${cards}</nav>${script.repeat(4)}${article}<footer>${cards}</footer>${script.repeat(6)}</body></html>`;
}

test("a 3 MB page is read well inside a second, with the right answers", () => {
  const html = bigPage();
  assert.ok(html.length > 2_500_000, "the made-up page is big");
  const t = performance.now();
  const facts = pageFacts(html), clean = cleaned(html), words = wordsOf(clean), copy = copyOf(clean);
  const ms = performance.now() - t;
  assert.ok(ms < 500, `took ${Math.round(ms)} ms`);
  assert.equal(titleOf(facts), "A made-up piece about tides");
  assert.equal(isArticle(facts), true);
  assert.equal(isRecipe(facts, html), false);
  assert.equal(imageOf(facts, "https://example.com/a"), "https://example.com/p.jpg");
  assert.equal(words, 2403);
  assert.equal(minutesFor(words), 10);
  assert.ok(clean.length <= MAX_PARSE);
  assert.ok(copy.startsWith("<article>") && !/<svg|<script|<aside/i.test(copy));
});

test("a page that never closes its tags doesn't slow things down", () => {
  const html = "<html><body>" + "<script>x".repeat(20000) + "<header-x><nav-y>" + "<article>".repeat(20000) + para(500);
  const t = performance.now();
  const clean = cleaned(html);
  wordsOf(clean); copyOf(clean); pageFacts(html);
  assert.ok(performance.now() - t < 500);
});

test("a t.co-style stub: no title, and where it leads", () => {
  const stub = '<head><meta name="referrer" content="always"><noscript><META http-equiv="refresh" content="0;URL=https://example.com/story?utm_source=x"></noscript>'
    + "<title>https://example.com/story?utm_source=x</title></head><script>window.opener = null; location.replace(\"https:\\/\\/example.com\\/story\")</script>";
  const f = pageFacts(stub);
  assert.equal(refreshTo(f, "https://t.co/abc"), "https://example.com/story?utm_source=x");
  assert.equal(f.refresh.delay, 0);
  assert.equal(titleOf(f), "");
  assert.equal(minutesFor(wordsOf(cleaned(stub))), null);
});

test("meta tags in either order, with the other kind of quote inside", () => {
  const f = pageFacts(`<meta content='The "Fins" kicker > yes' property="og:title"><meta property="product:price:amount" content="1450"><meta property="product:price:currency" content="usd"><meta property="og:type" content="article">`);
  assert.equal(titleOf(f), 'The "Fins" kicker > yes');
  assert.equal(priceOf(f), "$1,450");
  assert.equal(isArticle(f), true);
});

test("price and recipe from JSON-LD", () => {
  const html = '<script type="application/ld+json">{"@type":["Recipe"],"offers":{"price":"12.5","priceCurrency":"GBP"}}</script>';
  const f = pageFacts(html);
  assert.equal(isRecipe(f, html), true);
  assert.equal(priceOf(f), "£12.50");
});

test("a paywall's few hundred words get no reading time", () => {
  const clean = cleaned(`<body><nav>${para(900)}</nav><main>${para(120)}</main></body>`);
  assert.equal(wordsOf(clean), 120);
  assert.equal(minutesFor(wordsOf(clean)), null);
  assert.equal(copyOf(clean), "");
});

test("strip cuts whole elements and comments, but not look-alike tags", () => {
  assert.equal(countWords(strip("a <nav>b c</nav> d <!-- e f --> g <navigation>h</navigation>", ["nav"])), 4);
});

test("only public addresses", () => {
  assert.ok(publicUrl("https://example.com/a"));
  for (const bad of ["http://localhost/", "http://10.0.0.1/", "http://192.168.1.1/x", "ftp://example.com", "http://u:p@example.com", "http://intranet/"]) {
    assert.equal(publicUrl(bad), null, bad);
  }
});

// ---------- The page's side: "Pack for the trip" carries on past a piece the reader can't manage ----------
test("packing skips a piece the reader can't manage, and stops only when it goes quiet", async () => {
  await import("./setup.js");
  if (!("onLine" in navigator)) Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  const kept = new Map();
  globalThis.caches = { open: async () => ({ put: async (k, v) => kept.set(k, v), match: async () => null, delete: async () => true }) };
  globalThis.location = { href: "https://example.org/reading.html" };
  const { syncCopies, savedState, tally } = await import("../js/reading-offline.js");
  const { packToast } = await import("../js/reading.js");
  const at = new Date().toISOString();
  const items = Array.from({ length: 8 }, (_, i) => ({ id: "p" + i, kind: "read", url: `https://example.com/${i}`, savedAt: at }));
  // p0 the reader can't manage; p1 answers (a paywall: no copy); then the reader goes quiet.
  const answers = [null, { html: "" }, null, null, null, { html: "" }];
  const r = await syncCopies(items, async () => answers.shift(), { force: true });
  assert.deepEqual(r, { done: 2, total: 8, packed: 0, skipped: 1, stopped: true });
  assert.equal(savedState().p0.ok, false); // skipped: online only
  assert.equal(savedState().p2, undefined); // the reader was down: not held against it
  assert.equal(packToast(r, tally(items)), "Packed 0 and skipped 1, then the link reader stopped answering with 6 still to go. Try again in a bit.");
  assert.equal(packToast({ done: 0, total: 5, packed: 0, skipped: 0, stopped: true }, {}), "The link reader isn't answering, so nothing was packed. Try again in a bit.");
  assert.equal(packToast({ done: 5, total: 5, packed: 3, skipped: 2, stopped: false }, { ready: 21, online: 4 }),
    "Packed: 21 ready offline, 4 online only (2 the reader couldn't manage).");
});
