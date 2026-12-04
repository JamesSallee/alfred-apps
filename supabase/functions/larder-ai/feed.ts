// The Reading Room's "From the feed" drawer: what a Reel, Short, TikTok or screenshot is recommending.
// Private to the owner, like the Wardrobe (index.ts refuses r_* calls from household members). Nothing is stored here.
//
//   r_feed { url?, text?, image?, media_type? } -> { found, why, from, items: [{ kind, title, creator, year, quote }], recipe }
//     url: the shared link. This server gathers what the link gives away for free: YouTube's title, description and
//          captions; TikTok's caption; Instagram's caption when Instagram shows it (often it doesn't).
//     text: whatever the phone's share sheet sent alongside the link (sometimes the caption itself).
//     image: a screenshot, base64, when he shares one (the title is often on screen).
//   found=false (with "why") when nothing names a real title: the drawer says so rather than guess.
//   recipe: when the share is a recipe (items[0].kind "recipe"), what the caption, description or screenshot spells out:
//     { written, servings, minutes, ingredients, steps }. written=false when the recipe isn't there to read (a "comment
//     RECIPE" Reel, or one that points to a blog); the drawer then keeps the link and asks for a screenshot.

type Usage = { input: number; output: number; searches: number };
type Result = { result: Record<string, unknown>; usage?: Usage };
type Handler = (b: Record<string, unknown>, guard: () => void) => Promise<Result>;
type Tools = {
  // deno-lint-ignore no-explicit-any
  ask: (p: { content: any; schema?: Record<string, unknown>; effort?: "low" | "medium" | "high"; system?: string; maxTokens?: number }) =>
    Promise<{ text: string; usage: Usage }>;
  // deno-lint-ignore no-explicit-any
  parseJson: (t: string) => any;
  photoOf: (b: Record<string, unknown>) => { data: string; media: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
  fail: (status: number, msg: string) => Error;
};

const KINDS = ["book", "album", "song", "artist", "podcast", "film", "tv", "recipe", "other"];
const str = { type: "string" };
const int = { type: "integer" };
const obj = (properties: Record<string, unknown>) =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const SCHEMA = obj({
  found: { type: "boolean" },
  why: str,
  from: str,
  items: { type: "array", items: obj({ kind: { type: "string", enum: KINDS }, title: str, creator: str, year: str, quote: str }) },
  recipe: obj({ written: { type: "boolean" }, servings: int, minutes: int, ingredients: { type: "array", items: str }, steps: { type: "array", items: str } }),
});

const SYSTEM = `You are Alfred, a calm, dry butler, reading what a short video or a screenshot of one is recommending, so
your gentleman can find it later. Use British spelling.
Only report things that are actually named: in the captions, the description, the caption text or written on screen.
Never guess a title from the general mood, and never invent a creator or a year you can't see. If the material
doesn't name anything, set found=false and say in "why", in one short sentence, what was missing
(e.g. "Instagram didn't show the caption, and the title isn't in the link."). Otherwise found=true and "why" is "".
"items": each distinct book, album, song, artist, podcast, film or TV show being recommended (at most 5, the main one
first). "creator" is the author, band, artist, or director/network ("" if not given). "year" only if stated.
A cooking video or post is a recipe: give one item of kind "recipe" whose title is the dish ("Crispy gochujang
chicken thighs"), creator the cook or account, and fill "recipe": ingredients as written (with quantities), short plain
steps, servings and minutes (0 if not stated). Set recipe.written=true only when the ingredients are actually there
to read; if the caption says "comment RECIPE", points to a blog or link in bio, or only shows the finished dish, set
written=false with empty lists, and still name the dish if you can (found=true). For anything that isn't a recipe,
recipe is {written:false, servings:0, minutes:0, ingredients:[], steps:[]}.
"quote": the recommender's own pitch in at most 15 words, as said or written, or "" if there isn't one.
"from": the account or channel recommending it, e.g. "@shelfaware" ("" if unknown).
Ignore ads, sponsors and "follow for more".`;

const UA = "Mozilla/5.0 (compatible; facebookexternalhit/1.1; +http://www.facebook.com/externalhit_uatext.php)";
const privateHost = (h: string) => !h.includes(".") || h.includes(":") || h === "localhost" || h.endsWith(".local") ||
  h.endsWith(".internal") || /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
function publicUrl(raw: unknown): URL | null {
  try {
    const u = new URL(String(raw || ""));
    return /^https?:$/.test(u.protocol) && !u.username && !u.password && !privateHost(u.hostname.toLowerCase()) ? u : null;
  } catch { return null; }
}
async function get(url: string, ua = UA, ms = 6000): Promise<string> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(ms), headers: { "User-Agent": ua, "Accept-Language": "en-GB,en;q=0.8" } });
    if (!res.ok || privateHost(new URL(res.url).hostname.toLowerCase())) return "";
    return (await res.text()).slice(0, 2_000_000);
  } catch { return ""; }
}
const decode = (s: string) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function meta(html: string, key: string): string {
  const k = key.replace(/[.:]/g, "\\$&");
  const m = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']*)["']`, "i").exec(html)
    || new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${k}["']`, "i").exec(html);
  return decode(m?.[1] || "").trim();
}
const clip = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// What a link gives away without signing in. Every step is best effort; an empty answer is fine.
async function gather(u: URL): Promise<string[]> {
  const h = u.hostname.replace(/^(www|m)\./, "");
  const out: string[] = [];
  if (h === "youtube.com" || h === "youtu.be") {
    const o = await get(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u.toString())}`);
    try { const j = JSON.parse(o); out.push(`Video title: ${clip(j.title, 300)}`, `Channel: ${clip(j.author_name, 100)}`); } catch { /* none */ }
    const page = await get(u.toString(), "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36");
    const desc = /"shortDescription":"((?:[^"\\]|\\.)*)"/.exec(page)?.[1];
    if (desc) { try { out.push(`Description: ${clip(JSON.parse(`"${desc}"`), 3000)}`); } catch { /* none */ } }
    const cap = /"captionTracks":\[\{"baseUrl":"((?:[^"\\]|\\.)*)"/.exec(page)?.[1];
    if (cap) {
      try {
        const capUrl = publicUrl(JSON.parse(`"${cap}"`));
        const raw = capUrl && capUrl.hostname.endsWith("youtube.com") ? await get(capUrl.toString() + "&fmt=json3") : "";
        // deno-lint-ignore no-explicit-any
        const words = raw ? (JSON.parse(raw).events || []).flatMap((e: any) => (e.segs || []).map((s: any) => s.utf8 || "")).join("") : "";
        if (words.trim()) out.push(`Captions: ${clip(words, 6000)}`);
      } catch { /* no captions */ }
    }
  } else if (h === "tiktok.com" || h.endsWith(".tiktok.com")) {
    const o = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(u.toString())}`);
    try { const j = JSON.parse(o); out.push(`Caption: ${clip(j.title, 2000)}`, `Account: @${clip(j.author_unique_id || j.author_name, 100)}`); } catch { /* none */ }
  }
  if (!out.length) {
    const page = await get(u.toString());
    const bits = [["Title", meta(page, "og:title") || decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(page)?.[1] || "")],
      ["Caption", meta(page, "og:description") || meta(page, "description")]];
    for (const [k, v] of bits) if (clip(v, 10)) out.push(`${k}: ${clip(v, 2000)}`);
  }
  return out;
}

export function feedHandlers({ ask, parseJson, photoOf, fail }: Tools): Record<string, Handler> {
  return {
    async r_feed(b, guard) {
      const u = b.url ? publicUrl(b.url) : null;
      if (b.url && !u) throw fail(400, "That doesn't look like a public link.");
      const found = u ? await gather(u) : [];
      const shared = clip(b.text, 2000);
      if (!b.image && !found.length && !shared) {
        // Nothing to read: say so for free rather than ask Claude to guess.
        return { result: { found: false, why: "The link gave nothing away (no caption or title). Add a screenshot, or name it.", from: "", items: [] } };
      }
      guard();
      const content: unknown[] = [];
      if (b.image) {
        const { data, media } = photoOf(b);
        content.push({ type: "image", source: { type: "base64", media_type: media, data } });
      }
      content.push({ type: "text", text: [
        u ? `Shared link: ${u.toString()}` : "",
        shared ? `Text that came with the share: ${shared}` : "",
        found.length ? `What the link shows:\n${found.join("\n")}` : (u ? "The link itself showed nothing readable." : ""),
        b.image ? "The picture is a screenshot he took of the video or post." : "",
        "What is being recommended?",
      ].filter(Boolean).join("\n\n") });
      const { text, usage } = await ask({ content, schema: SCHEMA, effort: "low", system: SYSTEM, maxTokens: 4000 });
      const r = parseJson(text);
      r.items = (Array.isArray(r.items) ? r.items : []).filter((x: { title?: string }) => clip(x?.title, 1)).slice(0, 5);
      if (!r.items.length) r.found = false;
      const rc = r.recipe || {};
      const list = (x: unknown, n: number) => (Array.isArray(x) ? x : []).map((l) => clip(l, 300)).filter(Boolean).slice(0, n);
      r.recipe = r.items[0]?.kind === "recipe"
        ? { written: rc.written === true, servings: Number(rc.servings) || 0, minutes: Number(rc.minutes) || 0,
          ingredients: list(rc.ingredients, 60), steps: list(rc.steps, 40) }
        : null;
      if (r.recipe && !r.recipe.ingredients.length) r.recipe.written = false;
      return { result: r, usage };
    },
  };
}
