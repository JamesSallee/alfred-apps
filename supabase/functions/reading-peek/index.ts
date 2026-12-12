// The Reading Room's look at a page: its title and roughly how long it takes to read.
// A web page can't read another site (browsers forbid it), so a link pasted into the room, or shared from the phone,
// comes here once. Nothing is stored here and nothing is sent anywhere else; the page saves what comes back.
//
// POST { url } with the signed-in user's token (supabase.functions.invoke does this).
//   -> { title, words, minutes, recipe, article, image, price, url }
//      title: "" rather than a bare link (X's t.co stub pages are titled with the address); the site's name is
//      trimmed off the end ("… | Miami Herald") when the page names its site.
//      url: where the link really leads, after redirects (a t.co or bit.ly link becomes the article's address).
//      minutes is null when the page is behind a paywall or a sign-in.
//      recipe / article: the page says so itself (schema.org markup or og:type), which is how a shared link finds its room.
//      image: the page's own preview picture (og:image), for the Wants & gifts drawer; "" if none.
//      price: what a shop page says it costs (product meta or schema.org Offer), e.g. "$450"; "" if it doesn't say.
// POST { url, copy: true } -> the same, plus { html, base }: the article's part of the page, for reading offline.
//      html is "" when there's no real article (a paywall, a sign-in, a shop). The page cleans it again with an
//      allow-list before showing it (reading.html, cleanCopy), so nothing here has to be trusted.
//
// CPU is the limit (about 2 s a request; a 3 MB news page once used it all up): the parsing lives in page.js, one
// linear pass at a time. Shorteners are followed by their Location header before any HTML is read; the body is
// read as a stream and stops at MAX_BYTES; and if parsing runs long, what's known so far (title, url) goes back.

import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import {
  cleaned, copyOf, imageOf, isArticle, isRecipe, minutesFor, pageFacts, priceOf, publicUrl, refreshTo, titleOf, wordsOf,
} from "./page.js";

const MAX_BYTES = 2_000_000; // raw page read; scripts are cut out before the 600 KB parse cap (page.js MAX_PARSE)
const HOPS = 5;
const BUDGET_MS = 1200; // parsing time before we stop and send back what's known
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const EMPTY = { title: "", words: 0, minutes: null, recipe: false, article: false, image: "", price: "" };

// Tracking bits added by social shares; the address is the same piece without them.
function tidy(href: string): string {
  try {
    const u = new URL(href);
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_\w+|taid|fbclid|gclid|mc_cid|mc_eid|ref_src|ref_url|smid|smtyp|cmpid)$/i.test(k)) u.searchParams.delete(k);
    }
    return u.href;
  } catch { return href; }
}

const get = (to: URL) => fetch(to, {
  redirect: "manual",
  signal: AbortSignal.timeout(8000),
  headers: { "User-Agent": "Mozilla/5.0 (compatible; ReadingRoom/1.0)", "Accept": "text/html,application/xhtml+xml" },
});

// Follow redirects ourselves, a few hops, each to a public address only. A shortener (t.co, bit.ly) answers with a
// Location header, so its stub page is never read. Returns the final response and where it is, or null.
async function land(start: URL): Promise<{ res: Response; at: URL } | null> {
  let at = start;
  for (let hop = 0; hop <= HOPS; hop++) {
    const res = await get(at);
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!loc) return { res, at };
    await res.body?.cancel();
    let next: URL | null = null;
    try { next = publicUrl(new URL(loc, at).href); } catch { next = null; }
    if (!next) return null;
    at = next;
  }
  return null;
}

// The body as text, stopping at MAX_BYTES rather than taking a huge page whole.
async function readCapped(res: Response): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader(), dec = new TextDecoder();
  let out = "", got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.byteLength;
    out += dec.decode(value, { stream: true });
    if (got >= MAX_BYTES) { await reader.cancel().catch(() => {}); break; }
  }
  return out + dec.decode();
}

const isHtml = (res: Response) => /html/i.test(res.headers.get("content-type") || "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: { user } } = await db.auth.getUser();
  if (!user) return json({ error: "Please sign in first." }, 401);
  // Only accounts on the allow-list (supabase/allow-list.sql).
  const { data: allowed } = await db.rpc("is_allowed");
  if (!allowed) return json({ error: "This account isn't on the list." }, 403);

  const { url, copy } = await req.json().catch(() => ({}));
  const u = publicUrl(String(url || ""));
  if (!u) return json({ error: "That isn't a public web address." }, 400);
  let known: Record<string, unknown> = { ...EMPTY, url: tidy(u.href) };
  try {
    let landed = await land(u);
    if (!landed) return json({ error: "Redirected somewhere private." }, 400);
    known.url = tidy(landed.at.href);
    if (!isHtml(landed.res)) { await landed.res.body?.cancel(); return json({ ...known, html: "" }); }
    let html = await readCapped(landed.res);
    let facts = pageFacts(html);
    // A stub that sends you on with <meta http-equiv="refresh"> (t.co does this for some visitors): up to two more.
    for (let hop = 0; hop < 2 && facts.refresh && facts.refresh.delay < 10; hop++) {
      const to = publicUrl(refreshTo(facts, landed.at.href));
      if (!to || to.href === landed.at.href) break;
      const next = await land(to);
      if (!next || !isHtml(next.res)) { await next?.res.body?.cancel(); break; }
      landed = next;
      known.url = tidy(landed.at.href);
      html = await readCapped(landed.res);
      facts = pageFacts(html);
    }

    // Parsing: cheap facts first, so a page that runs long still gets its title.
    const t0 = performance.now();
    const late = () => performance.now() - t0 > BUDGET_MS;
    known = {
      ...known, title: titleOf(facts), recipe: isRecipe(facts, html), article: isArticle(facts),
      image: imageOf(facts, landed.at.href), price: priceOf(facts),
    };
    if (late()) return json(known);
    const clean = cleaned(html);
    html = ""; // let the raw page go
    if (late()) return json(known);
    const words = wordsOf(clean);
    known = { ...known, words, minutes: minutesFor(words) };
    if (!copy) return json(known);
    if (late()) return json({ ...known, html: "", base: landed.at.href });
    return json({ ...known, html: copyOf(clean), base: landed.at.href });
  } catch {
    return json(known);
  }
});
