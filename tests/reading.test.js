import "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeStore } from "./setup.js";

const { shelfOf, findUrl, siteOf, placeOf, suggestDrawer, archiveUrl, fmtTotal, clearsIn, dueForClearing } = await import("../js/reading.js");

const NOW = Date.parse("2026-11-12T15:00:00Z");
const ago = (d) => new Date(NOW - d * 864e5).toISOString();

test("pieces go on the shelf for their length; unmeasured ones wait with 'An evening'", () => {
  assert.equal(shelfOf(4), "quick");
  assert.equal(shelfOf(10), "evening");
  assert.equal(shelfOf(30), "evening");
  assert.equal(shelfOf(31), "long");
  assert.equal(shelfOf(null), "evening");
});

test("a shared link is found in the url or in the text, without trailing punctuation", () => {
  assert.equal(findUrl("", "Worth a read: https://example.com/a?b=1)."), "https://example.com/a?b=1");
  assert.equal(findUrl("https://x.org/p", "other"), "https://x.org/p");
  assert.equal(findUrl("no link here"), "");
  assert.equal(siteOf("https://www.newyorker.com/x"), "newyorker.com");
  assert.equal(archiveUrl("https://a.com/b"), "https://archive.ph/newest/https://a.com/b");
});

test("untouched for 60 days goes to the attic; opening one brings it back; read is read", () => {
  assert.equal(placeOf({ kind: "read", savedAt: ago(10) }, NOW), "shelf");
  assert.equal(placeOf({ kind: "curio", savedAt: ago(10) }, NOW), "cabinet");
  assert.equal(placeOf({ kind: "read", savedAt: ago(61) }, NOW), "attic");
  assert.equal(placeOf({ kind: "read", savedAt: ago(90), openedAt: ago(2) }, NOW), "shelf");
  assert.equal(placeOf({ kind: "read", savedAt: ago(90), readAt: ago(1) }, NOW), "read");
  assert.equal(placeOf({ kind: "read", savedAt: ago(40) }, NOW, 30), "attic");
});

test("a curiosity's drawer is guessed from its words, or left loose", () => {
  assert.equal(suggestDrawer("Hilma af Klint, the painter"), "Art & design");
  assert.equal(suggestDrawer("an article about bees"), null, "'article' isn't art");
  assert.equal(suggestDrawer("That ramen place in Huntington"), "Places & outings");
  assert.equal(suggestDrawer("Kit, an AI tool"), "Tools & code");
  assert.equal(suggestDrawer("something"), null);
});

test("totals read in hours and minutes", () => {
  assert.equal(fmtTotal(110), "1 hr 50 min");
});

test("shared links find their room", async () => {
  const { routeFor, looksLikeRecipeUrl } = await import("../js/reading.js");
  assert.equal(looksLikeRecipeUrl("https://www.seriouseats.com/the-best-chili"), true);
  assert.equal(looksLikeRecipeUrl("https://cooking.nytimes.com/recipes/1017518-pasta"), true);
  assert.equal(looksLikeRecipeUrl("https://someblog.net/recipes/braised-leeks"), true);
  assert.equal(looksLikeRecipeUrl("https://www.newyorker.com/magazine/2026/11/01/a-long-read"), false);
  assert.equal(routeFor("https://example.com/x", { recipe: true }), "larder");
  assert.equal(routeFor("https://www.bonappetit.com/story/whatever", null), "larder");
  assert.equal(routeFor("https://www.nytimes.com/2026/11/01/a.html", { article: true, minutes: null }), "shelf");
  assert.equal(routeFor("https://example.com/essay", { minutes: 14 }), "shelf");
  assert.equal(routeFor("https://www.leatherman.com/products/surge", { minutes: null }), "ask");
  assert.equal(routeFor("https://example.com/", null), "site", "a front door asks too, with Good sites first");
});

test("read pieces clear 14 days after reading; filed-away pieces and curiosities never do", () => {
  assert.equal(placeOf({ kind: "read", savedAt: ago(30), readAt: ago(3), filedAt: ago(1) }, NOW), "filed");
  assert.equal(clearsIn({ kind: "read", readAt: ago(3) }, NOW), 11);
  assert.equal(clearsIn({ kind: "read", readAt: ago(13.5) }, NOW), 1);
  assert.equal(clearsIn({ kind: "read", readAt: ago(15) }, NOW), 0);
  assert.equal(clearsIn({ kind: "read", readAt: ago(15), filedAt: ago(1) }, NOW), null);
  assert.equal(clearsIn({ kind: "curio", readAt: ago(90) }, NOW), null, "a curiosity is only ever binned by hand");
  assert.equal(clearsIn({ kind: "read", savedAt: ago(200) }, NOW), null, "unread pieces go to the attic, not the bin");
  assert.equal(clearsIn({ kind: "read", readAt: ago(5) }, NOW, 3), 0, "settings.clearDays changes the hold");
  assert.equal(clearsIn({ kind: "read", readAt: ago(60), unfiledAt: ago(1) }, NOW), 13, "unfiling starts a fresh 14 days");
  assert.equal(placeOf({ kind: "read", readAt: ago(60), unfiledAt: ago(1) }, NOW), "read");

  const rows = {
    "items/old": { kind: "read", savedAt: ago(40), readAt: ago(20) },
    "items/recent": { kind: "read", savedAt: ago(40), readAt: ago(10) },
    "items/kept": { kind: "read", savedAt: ago(40), readAt: ago(20), filedAt: ago(19) },
    "items/curio": { kind: "curio", savedAt: ago(200), readAt: ago(100) },
    "items/attic": { kind: "read", savedAt: ago(200) },
  };
  assert.deepEqual(dueForClearing(fakeStore(rows), NOW).map((it) => it.id), ["old"]);
});

test("nothing is cleared from a copy that hasn't just synced", () => {
  const rows = { "items/old": { kind: "read", savedAt: ago(40), readAt: ago(20) } };
  for (const status of ["starting", "syncing", "pending", "offline", "signed-out", "error"]) {
    assert.deepEqual(dueForClearing(fakeStore(rows, status), NOW), [], status);
  }
});

test("Wants & gifts: found by name, never drifts to the attic, and Got it takes a thing out", async () => {
  const { isWants } = await import("../js/reading.js");
  assert.ok(isWants("Wants & gifts"));
  assert.ok(isWants("Wish list"));
  assert.ok(isWants("Gift ideas"));
  assert.ok(!isWants("Art & design"));
  assert.ok(!isWants(null));
  assert.equal(placeOf({ kind: "curio", drawer: "Wants & gifts", savedAt: ago(200) }, NOW), "cabinet");
  assert.equal(placeOf({ kind: "curio", drawer: "Art & design", savedAt: ago(200) }, NOW), "attic");
  assert.equal(placeOf({ kind: "curio", drawer: "Wants & gifts", savedAt: ago(5), gotAt: ago(1) }, NOW), "got");
});

test("offline copies: unread shelf links get one, read or binned lose it, online-only waits a week", async () => {
  const { offlinePlan } = await import("../js/reading.js");
  const items = [
    { id: "a", kind: "read", url: "https://a.com" },
    { id: "b", kind: "read", url: "https://b.com" },
    { id: "c", kind: "read", url: "https://c.com", readAt: ago(1) },
    { id: "d", kind: "curio", url: "https://d.com" },
    { id: "e", kind: "read", url: "https://e.com" },
    { id: "f", kind: "read", url: "https://f-new.com" },
    { id: "g", kind: "read", url: "https://g.com", savedAt: ago(61) },
  ].map((it) => ({ savedAt: ago(1), ...it }));
  const saved = {
    b: { ok: true, at: ago(3), url: "https://b.com", picsTried: true },
    c: { ok: true, at: ago(3), url: "https://c.com" },
    e: { ok: false, at: ago(2), url: "https://e.com" },
    f: { ok: true, at: ago(2), url: "https://f-old.com" },
    g: { ok: true, at: ago(61), url: "https://g.com" },
    gone: { ok: true, at: ago(9), url: "https://x.com" },
  };
  assert.deepEqual(offlinePlan(items, saved, NOW), { fetch: ["a", "f"], drop: ["c", "g", "gone"] }, "the attic loses its copies");
  assert.deepEqual(offlinePlan(items, { ...saved, e: { ...saved.e, at: ago(8) } }, NOW).fetch, ["a", "e", "f"]);
  assert.deepEqual(offlinePlan(items, saved, NOW, { force: true }).fetch, ["a", "e", "f"]);
  assert.deepEqual(offlinePlan(items, { ...saved, b: { ...saved.b, picsTried: false } }, NOW, { force: true }).fetch, ["a", "b", "e", "f"]);
  assert.deepEqual(offlinePlan(items, { ...saved, b: { ...saved.b, picsTried: false } }, NOW, { force: true, pics: false }).fetch, ["a", "e", "f"]);
});

test("From the feed: found by name, links from the video apps, send-on searches, Sent folds away, attic after 90 days", async () => {
  const { isFeed, isFeedLink, sendOn, recGroup, platformOf } = await import("../js/reading.js");
  assert.ok(isFeed("From the feed"));
  assert.ok(!isFeed("Wants & gifts"));
  assert.ok(isFeedLink("https://www.instagram.com/reel/C9xAbC/?igsh=1"));
  assert.ok(isFeedLink("https://youtube.com/shorts/abc123"));
  assert.ok(isFeedLink("https://vm.tiktok.com/ZM123/"));
  assert.ok(!isFeedLink("https://www.youtube.com/watch?v=abc"));
  assert.ok(!isFeedLink("https://www.newyorker.com/piece"));
  assert.equal(platformOf("https://www.instagram.com/reel/x/"), "Instagram");
  assert.equal(recGroup("album"), "music");
  assert.equal(recGroup("tv"), "watch");
  assert.equal(recGroup("unsure"), "other");
  assert.deepEqual(sendOn({ title: "Piranesi", rec: { kind: "book", creator: "Susanna Clarke" } }),
    { to: "Goodreads", url: "https://www.goodreads.com/search?q=Piranesi%20Susanna%20Clarke" });
  assert.equal(sendOn({ title: "Os Mutantes", rec: { kind: "artist", creator: "Os Mutantes" } }).url, "https://open.spotify.com/search/Os%20Mutantes");
  assert.equal(sendOn({ title: "Perfect Days", rec: { kind: "film", creator: "Wim Wenders" } }).url, "https://www.justwatch.com/us/search?q=Perfect%20Days");
  assert.equal(sendOn({ title: "Instagram link", rec: { kind: "unsure" } }), null);
  assert.equal(sendOn({ title: "A café", rec: { kind: "other" } }), null);
  assert.equal(recGroup("recipe"), "cook");
  assert.equal(sendOn({ title: "Gochujang chicken", rec: { kind: "recipe" } }), null); // recipes go to the Larder instead
  const feed = { kind: "curio", drawer: "From the feed" };
  assert.equal(placeOf({ ...feed, savedAt: ago(80) }, NOW), "cabinet");
  assert.equal(placeOf({ ...feed, savedAt: ago(91) }, NOW), "attic");
  assert.equal(placeOf({ ...feed, savedAt: ago(5), sentAt: ago(1) }, NOW), "got");
});

test("Good sites: a site to visit stays put, never unread, never cleared, never off to the attic", async () => {
  const { isSites, SITES } = await import("../js/reading.js");
  assert.equal(isSites(SITES), true);
  assert.equal(isSites("Websites I like"), true);
  assert.equal(isSites("Art & design"), false);
  const site = { kind: "curio", drawer: SITES, url: "https://neal.fun/", savedAt: ago(400) };
  assert.equal(placeOf(site, NOW), "cabinet", "a good site is still good a year on");
  assert.equal(placeOf({ ...site, drawer: "Art & design" }, NOW), "attic", "other drawers still drift");
  assert.equal(clearsIn({ ...site, readAt: ago(30) }, NOW), null);
  const store = fakeStore({ "items/s": site, "items/r": { kind: "read", savedAt: ago(40), readAt: ago(20) } });
  store.status = "saved";
  assert.deepEqual(dueForClearing(store, NOW).map((x) => x.id), ["r"]);
  assert.equal(placeOf({ ...site, savedAt: new Date().toISOString() }), "cabinet", "never counted as to read");
});

test("a link with no article to it is offered to Good sites, never moved", async () => {
  const { looksLikeSite, isHomepage, routeFor } = await import("../js/reading.js");
  assert.equal(isHomepage("https://daftmusic.app/?ref=DenseDiscovery-414"), true);
  assert.equal(isHomepage("https://buildplans.diy"), true);
  assert.equal(isHomepage("https://www.wired.com/story/wish-list-2026/"), false);
  assert.equal(looksLikeSite("https://staticradio.app/", null), true, "a front door, even unlooked");
  assert.equal(looksLikeSite("https://example.com/toy", { title: "A toy", minutes: null, article: false }), true, "no article-sized text");
  assert.equal(looksLikeSite("https://example.com/toy", null), false, "couldn't look: say nothing");
  assert.equal(looksLikeSite("https://ft.com/content/x", { title: "Paywalled", minutes: null, article: true }), false, "an article behind a paywall is still a read");
  assert.equal(looksLikeSite("https://example.com/essay", { title: "Essay", minutes: 12, article: false }), false);
  assert.equal(looksLikeSite("https://www.instagram.com/reel/abc/", null), false);
  assert.equal(routeFor("https://neal.fun/", { title: "neal.fun", minutes: 2 }), "site");
  assert.equal(routeFor("https://www.seriouseats.com/", null), "larder");
  assert.equal(routeFor("https://example.com/essay", { minutes: 12 }), "shelf");
});

test("a link sent as a title isn't a title (X shares), and shorteners are spotted", async () => {
  const { isLinkTitle, isShortLink, needsBetterLook } = await import("../js/reading.js");
  assert.equal(isLinkTitle("https://\nmiamiherald.com/sports/nfl/mia\nmi-dolphins/article318038830.html\n…"), true);
  assert.equal(isLinkTitle("https://\nthelowredzone.substack.com/p/the-four-act\ns-of-russell-wilson?r=6wf7or\n…"), true);
  assert.equal(isLinkTitle("miamiherald.com/sports/nfl/article1.html"), true);
  assert.equal(isLinkTitle("Dolphins GM re-emphasizes draft philosophy | Miami Herald"), false);
  assert.equal(isLinkTitle("Kit"), false);
  assert.equal(isLinkTitle(""), false);
  assert.equal(isShortLink("https://t.co/pOWnaS5FA2"), true);
  assert.equal(isShortLink("https://www.miamiherald.com/a.html"), false);
  assert.equal(needsBetterLook({ url: "https://t.co/x", title: "A real title" }), true);
  assert.equal(needsBetterLook({ url: "https://example.com/a", title: "https://example.com/a" }), true);
  assert.equal(needsBetterLook({ url: "https://example.com/a", title: "A real title" }), false);
  assert.equal(needsBetterLook({ title: "No link" }), false);
});

test("a picture's address from an email is spotted, and newsletter click trackers are followed", async () => {
  const { isPictureLink, isShortLink } = await import("../js/reading.js");
  const gmail = "https://ci3.googleusercontent.com/meips/ADKq_Nmadeup=s0-d-e1-ft#https://pocket-image-cache.com/150x150/filters:format(jpeg)/https%3A%2F%2Fexample-bucket.s3.amazonaws.com%2Fimages%2F0000-made-up.jpeg";
  assert.equal(isPictureLink(gmail), true);
  assert.equal(isPictureLink("https://ci5.googleusercontent.com/proxy/abc123=s0-d-e1-ft"), true);
  assert.equal(isPictureLink("https://example.com/photos/cat.JPG"), true);
  assert.equal(isPictureLink("https://example.com/feed#https://example.com/a.png"), true);
  assert.equal(isPictureLink("https://www.bbc.com/culture/article/20261204-a-made-up-story"), false);
  assert.equal(isPictureLink("https://example.com/jpeg-guide"), false);
  assert.equal(isPictureLink("https://lh3.googleusercontent.com/a/profile"), false);
  assert.equal(isPictureLink("not a link"), false);
  assert.equal(isShortLink("https://clicks.mozilla.org/f/a/madeup~~/AAQ~/xyz"), true);
});
