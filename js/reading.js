// The Reading Room's rules, kept apart from the page so they can be tested and so the Study can read them.
//
// Store "reading":
//   items/<id>  { kind: "read" | "curio", title, url, site, minutes (null = not measured yet), drawer (curios),
//                 tags: [..] (e.g. "MoMA", where an imported list came from), note, source: extension|share|paste|import,
//                 savedAt, openedAt, readAt, filedAt (read and kept: never cleared), unfiledAt (taken back out of
//                 Filed away: its 14 days start again from here), errands: [todo task ids],
//                 desk: [Writing Desk piece ids],
//                 Wants & gifts only: price (as written, e.g. "$450"), forWho ("me" or a name), gotAt (bought or given:
//                 out of the drawer, still remembered), image (the product photo the link reader found),
//                 From the feed only: rec { kind: book|album|song|artist|film|tv|podcast|other|unsure, creator, year,
//                 quote, from (the account or channel that recommended it), platform (Instagram, YouTube, TikTok,
//                 Screenshot) }, shot (a small JPEG data address of the screenshot, if one was shared),
//                 sentAt + sentTo (opened in Goodreads / Spotify / JustWatch and ticked Sent: out of the drawer, kept),
//                 looksSite (on the shelf: the link reader found a site, not an article; the open card offers Good sites) }
//   settings    { drawers: [..], archive: "https://archive.ph/newest/", atticDays: 60, clearDays: 14 }
// Read pieces from the shelf are cleared CLEAR_DAYS after they were read, unless filed away.
// Curiosities never clear themselves: they leave only when binned.
// Wants & gifts never drift to the attic (a wish is still a wish in March), and "Got it" moves one out of the drawer.
// From the feed: recommendations from Reels, Shorts and screenshots. Unsent ones drift to the attic after FEED_DAYS;
// "Sent" moves one out of the drawer into a folded list, kept so he remembers where he heard of it.
// Good sites: places to visit and play with, not pieces to finish. A tap opens the site; no reading time, never
// unread, never cleared, never off to the attic (a good site is still good in June). The drawer decides: whatever
// James files there is a site. Alfred only suggests it, when a link has no article to it.
// Nothing here is a to-do: Alfred reads the room for the Sunday picks and the Study door, and never counts it.

export const WPM = 230;
export const ATTIC_DAYS = 60;
export const CLEAR_DAYS = 14;
export const ARCHIVE = "https://archive.ph/newest/";
export const DRAWERS = ["Art & design", "Music & sound", "Words & ideas", "Tools & code", "Places & outings", "House & making"];

/** The three shelves of the bookcase, by reading time. Unmeasured pieces sit with "An evening" until they are. */
export const SHELVES = [
  { id: "quick", name: "Quick reads", sub: "under 10 min", fits: (m) => m != null && m < 10 },
  { id: "evening", name: "An evening", sub: "10–30 min", fits: (m) => m == null || (m >= 10 && m <= 30) },
  { id: "long", name: "Long reads", sub: "30 min +", fits: (m) => m != null && m > 30 },
];

export const minutesFor = (words) => (words > 0 ? Math.max(1, Math.round(words / WPM)) : null);
export const shelfOf = (m) => SHELVES.find((s) => s.fits(m)).id;

/** The first http(s) link in a piece of text (Android puts the shared link in "text" as often as in "url"). */
export function findUrl(...texts) {
  for (const t of texts) {
    const m = /https?:\/\/[^\s<>"']+/i.exec(t || "");
    if (m) return m[0].replace(/[).,;:!?]+$/, "");
  }
  return "";
}

export function siteOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/**
 * A "title" that is only a link. X (Twitter) shares send the tweet's shortened link as the title, broken over lines:
 * "https://\nmiamiherald.com/sports/nfl/mia\nmi-dolphins/article318038830.html\n…". Real titles have spaces in them.
 */
export function isLinkTitle(t) {
  const s = String(t || "").trim();
  if (!s) return false;
  const joined = s.replace(/\s+/g, "").replace(/(…|\.\.\.)$/, "");
  if (/^https?:\/\//i.test(joined)) return true;
  return !/ /.test(s.replace(/\s*\n\s*/g, "")) && /^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(joined);
}

/** Link shorteners (X's t.co and friends): the real address is wherever they lead, which the link reader finds. */
const SHORTENERS = new Set(["t.co", "bit.ly", "buff.ly", "ow.ly", "tinyurl.com", "trib.al", "dlvr.it", "lnkd.in", "flip.it",
  "fb.me", "goo.gl", "is.gd", "shorturl.at", "wapo.st", "nyti.ms", "bloom.bg", "reut.rs", "apne.ws", "cnn.it", "on.wsj.com", "s.id", "t.ly", "rb.gy"]);
// Newsletter click trackers lead to the article the same way (Ten Tabs from Firefox sends every headline through one).
const TRACKERS = new Set(["clicks.mozilla.org"]);
export const isShortLink = (url) => SHORTENERS.has(siteOf(url)) || TRACKERS.has(siteOf(url));

const PICTURE = /\.(jpe?g|png|gif|webp|avif|heic|heif|bmp|svg)$/i;
/**
 * A link that is only a picture, not a page. Pressing on a picture in an email (the Gmail app especially) shares the
 * picture's address: Gmail's image proxy (googleusercontent.com/meips/… or /proxy/…, the picture's own address after
 * the #), or a plain .jpg/.png. Nothing in such a link leads back to the article, so the room says so instead of shelving it.
 */
export function isPictureLink(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  const host = u.hostname.replace(/^www\./, "");
  if (/(^|\.)googleusercontent\.com$/.test(host) && /^\/(meips|proxy)\//.test(u.pathname)) return true;
  if (PICTURE.test(u.pathname)) return true;
  const inner = decodeURIComponent(u.hash.slice(1)); // Gmail keeps the picture's own address after the #
  return /^https?:\/\//i.test(inner) && PICTURE.test(inner.replace(/[?#].*$/, ""));
}

/** A piece that came in with a link for a title or a shortener for an address, so the link reader should look again. */
export const needsBetterLook = (it) => !!it?.url && (isLinkTitle(it.title) || isShortLink(it.url));

/** The archived copy's address: the archive's newest snapshot, or its "archive this page" screen if there is none. */
export const archiveUrl = (url, base = ARCHIVE) => base + url;

const DAY = 864e5;
const last = (it) => Math.max(Date.parse(it.savedAt || 0) || 0, Date.parse(it.openedAt || 0) || 0);

/** The wish-list drawer, whatever James calls it: it takes a price, who it's for and a "Got it" tick. */
export const isWants = (drawer) => /\b(wants?|wish|gifts?)\b/i.test(drawer || "");

// ---------- From the feed ----------
export const FEED = "From the feed";
export const FEED_DAYS = 90;
/** The recommendations drawer, whatever James renames it to, as long as "feed" stays in the name. */
export const isFeed = (drawer) => /\bfeed\b/i.test(drawer || "");

// ---------- Good sites ----------
export const SITES = "Good sites";
/** The sites drawer, whatever James renames it to, as long as "site" stays in the name. */
export const isSites = (drawer) => /\b(web)?sites?\b/i.test(drawer || "");

/** A site's front door: no path to speak of (a query string or a #fragment doesn't count). */
export function isHomepage(url) {
  try { return new URL(url).pathname.replace(/\/+$/, "") === ""; } catch { return false; }
}
/**
 * Does this link look like a site to visit rather than a piece to read? Only a suggestion, never a move.
 * Yes when the page doesn't call itself an article or a recipe, and either it's a front door or the link
 * reader found no article-sized text on it. `look` is what the link reader said, or null if it couldn't look
 * (then only a front door counts). Short-video links are recommendations, not sites.
 */
export function looksLikeSite(url, look) {
  if (!url || isFeedLink(url) || looksLikeRecipeUrl(url)) return false;
  if (look?.article || look?.recipe) return false;
  if (isHomepage(url)) return true;
  return !!look && !look.minutes && !!look.title;
}

/** Links from the short-video apps: these are recommendations, not reading. */
export function isFeedLink(url) {
  try {
    const u = new URL(url), h = u.hostname.replace(/^(www|m)\./, "");
    return (h === "instagram.com" && /^\/(reels?|p|tv)\//.test(u.pathname)) || (h === "youtube.com" && u.pathname.startsWith("/shorts/"))
      || h === "tiktok.com" || h.endsWith(".tiktok.com");
  } catch { return false; }
}
export function platformOf(url) {
  const h = siteOf(url);
  return /instagram/.test(h) ? "Instagram" : /youtube|youtu\.be/.test(h) ? "YouTube" : /tiktok/.test(h) ? "TikTok" : h;
}

/** The chips across the top of the drawer. */
export const REC_GROUPS = [["books", "Books"], ["music", "Music"], ["watch", "Watch"], ["cook", "Recipes"], ["other", "Other"]];
const GROUP = { book: "books", album: "music", song: "music", artist: "music", podcast: "music", film: "watch", tv: "watch", recipe: "cook" };
export const recGroup = (kind) => GROUP[kind] || "other";
export const REC_LABEL = { book: "Book", album: "Album", song: "Song", artist: "Artist", podcast: "Podcast", film: "Film", tv: "TV", recipe: "Recipe", other: "Other", unsure: "Not sure yet" };

/** Where a recommendation goes on to: a search in the app where he'll actually read, listen or watch. Null for "other",
 * and for recipes, which go to the Larder cookbook instead (reading.html, recipeToLarder). */
export function sendOn(it) {
  const k = it.rec?.kind, q = [it.title, k === "artist" ? "" : it.rec?.creator].filter(Boolean).join(" ").trim();
  if (!q || !k || k === "unsure") return null;
  const g = recGroup(k), e = encodeURIComponent(q);
  if (g === "books") return { to: "Goodreads", url: "https://www.goodreads.com/search?q=" + e };
  if (g === "music") return { to: "Spotify", url: "https://open.spotify.com/search/" + e };
  if (g === "watch") return { to: "JustWatch", url: "https://www.justwatch.com/us/search?q=" + encodeURIComponent(it.title) };
  return null;
}

/** Where an item lives now: "shelf" (to read), "cabinet" (curiosities), "attic", "read", "filed" (read and kept) or "got". */
export function placeOf(it, now = Date.now(), atticDays = ATTIC_DAYS) {
  if (it.readAt) return it.filedAt ? "filed" : "read";
  if (it.gotAt || it.sentAt) return "got";
  if (it.kind === "curio" && (isWants(it.drawer) || isSites(it.drawer))) return "cabinet";
  const days = it.kind === "curio" && isFeed(it.drawer) ? FEED_DAYS : atticDays;
  if (now - last(it) > days * DAY) return "attic";
  return it.kind === "curio" ? "cabinet" : "shelf";
}

/** Whole days left before a read piece is cleared (0 = due now), or null if it never will be. */
export function clearsIn(it, now = Date.now(), clearDays = CLEAR_DAYS) {
  if (!it.readAt || it.filedAt || it.kind === "curio") return null;
  const from = Math.max(Date.parse(it.readAt) || 0, Date.parse(it.unfiledAt || 0) || 0);
  if (!from) return null;
  return Math.max(0, Math.ceil((from + clearDays * DAY - now) / DAY));
}

/**
 * The read pieces due to be cleared, as { id, ...value }. Only shelf pieces that were read more than
 * clearDays ago and weren't filed away; never curiosities, never anything unread.
 * The page only clears once the store has just synced ("saved"): a device working from an old copy
 * mustn't bin a piece that was filed away or put back on another one.
 */
export function dueForClearing(store, now = Date.now(), clearDays = CLEAR_DAYS) {
  if (store.status !== "saved") return [];
  return itemsOf(store).filter((it) => clearsIn(it, now, clearDays) === 0);
}

/** Every item as { id, ...value }, newest first. */
export const itemsOf = (store) => store.list("items/").map((x) => ({ id: x.key.slice(6), ...x.value }))
  .sort((a, b) => last(b) - last(a));

// A first guess at a curiosity's drawer from its words; anything unclear waits in Loose ends.
const HINTS = [
  ["Art & design", /\b(art\b|arts\b|artist|painter|paint|gallery|museum|moma|exhibit|sculpt|photo|design|typeface|font|illustrat|print)/i],
  ["Music & sound", /\b(music|band|album|record|vinyl|song|playlist|spotify|bandcamp|gig|concert|podcast|mic\b|microphone|synth|guitar|piano)/i],
  ["Words & ideas", /\b(book|novel|author|writer|essay|poem|poet|newsletter|substack|idea|philosoph|history)/i],
  ["Tools & code", /\b(app\b|apps\b|tool\b|tools\b|software|code|coding|github|api|ai\b|claude|plugin|extension|javascript|css|html|bootcamp)/i],
  ["Places & outings", /\b(restaurant|cafe|café|bar\b|ramen|pizza|trip|hike|beach|park\b|show\b|shows\b|theatre|theater|museum visit|day out|weekend away|hotel)/i],
  ["House & making", /\b(house|home|garden|diy|wiring|electric|plumb|paint the|repair|fix|build|woodwork|tool kit|furniture)/i],
];
export function suggestDrawer(text, drawers = DRAWERS) {
  for (const [d, re] of HINTS) if (drawers.includes(d) && re.test(text || "")) return d;
  return null;
}

/** "1 hr 50 min" style totals. */
export function fmtTotal(m) {
  if (!m) return "";
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h} hr${r ? ` ${r} min` : ""}` : `${r} min`;
}

// ---------- Which room a shared link belongs in ----------
// Recipe sites James is likely to share from, for when a site turns the link-reader away.
const RECIPE_SITES = /(^|\.)(cooking\.nytimes\.com|seriouseats\.com|bonappetit\.com|epicurious\.com|allrecipes\.com|smittenkitchen\.com|bbcgoodfood\.com|food52\.com|budgetbytes\.com|thekitchn\.com|foodnetwork\.com|delish\.com|halfbakedharvest\.com|minimalistbaker\.com|recipetineats\.com|kingarthurbaking\.com|ottolenghi\.co\.uk|nigella\.com|jamieoliver\.com|bbc\.co\.uk\/food)$/i;

/** A recipe by its address alone: a known recipe site, or "/recipe(s)/" in the path. */
export function looksLikeRecipeUrl(url) {
  try {
    const u = new URL(url), host = u.hostname.replace(/^www\./, "");
    return RECIPE_SITES.test(host) || (host === "bbc.co.uk" && u.pathname.startsWith("/food/")) || /\/recipes?\//i.test(u.pathname);
  } catch { return false; }
}

/**
 * Where a shared link goes: "larder" (a recipe, to the cookbook), "site" (asks, with Good sites first),
 * "shelf" (something to read) or "ask". `look` is what the link-reader said ({ recipe, article, minutes }), or null if it couldn't look.
 */
export function routeFor(url, look) {
  if (look?.recipe || looksLikeRecipeUrl(url)) return "larder";
  if (looksLikeSite(url, look)) return "site";
  if (look?.article || look?.minutes) return "shelf";
  return "ask";
}

// ---------- Offline copies (kept on each device, never in the database: see js/reading-offline.js) ----------
// saved: { <item id>: { ok, at, url, pics: [..], picsTried } }  ok false = "online only" (a paywall, a sign-in, or a
// page the link reader couldn't manage).
export const RETRY_DAYS = 7;

/**
 * Which copies to fetch and which to throw away. Every unread shelf piece with a link gets a copy; read, binned
 * or attic ones lose theirs (bringing one back from the attic saves it again). "Online only" pieces are tried again after RETRY_DAYS, or now when packing.
 * force (Pack for the trip) also fetches pictures for copies saved while pictures were off.
 */
export function offlinePlan(items, saved = {}, now = Date.now(), { force = false, pics = true, atticDays = ATTIC_DAYS } = {}) {
  const wanted = items.filter((it) => it.kind === "read" && it.url && placeOf(it, now, atticDays) === "shelf");
  const ids = new Set(wanted.map((it) => it.id));
  const fetch = wanted.filter((it) => {
    const s = saved[it.id];
    if (!s || s.url !== it.url) return true;
    if (!s.ok) return force || now - (Date.parse(s.at) || 0) > RETRY_DAYS * DAY;
    return force && pics && !s.picsTried;
  }).map((it) => it.id);
  const drop = Object.keys(saved).filter((id) => !ids.has(id));
  return { fetch, drop };
}

/**
 * What "Pack for the trip" says when it's done. r is syncCopies' answer; t is the shelf's tally afterwards.
 * Packed 40, skipped 2, then the reader went quiet with 143 to go:
 *   "Packed 40 and skipped 2, then the link reader stopped answering with 143 still to go. Try again in a bit."
 */
export function packToast(r, t) {
  if (r.stopped) {
    if (!r.done) return "The link reader isn't answering, so nothing was packed. Try again in a bit.";
    return `Packed ${r.packed}${r.skipped ? ` and skipped ${r.skipped}` : ""}, then the link reader stopped answering`
      + ` with ${r.total - r.done} still to go. Try again in a bit.`;
  }
  return `Packed: ${t.ready} ready offline${t.online ? `, ${t.online} online only` : ""}`
    + (r.skipped ? ` (${r.skipped} the reader couldn't manage).` : ".");
}
