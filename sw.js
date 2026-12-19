// Offline support: always fetch the latest pages when online, fall back to the cache when not.
// Database traffic (supabase.co) is never cached; the sync layer handles offline edits.
const CACHE = "alfred-v156";
// The Reading Room keeps offline copies in its own caches (js/reading-offline.js), and the Journal keeps its sealed
// photos in "alfred-journal-photos" (js/journal.js), and the Booth its clips in "alfred-booth-clips" (js/booth-board.js);
// a new version mustn't wipe them.
const PICS = "alfred-reading-pics";
const SHELL = ["./", "index.html", "alfred.html", "js/alfred-page.js", "supabase/functions/alfred-gtasks/pose.js", "js/alfred-scene.js", "img/alfred/armchair-blink.png", "img/alfred/armchair.png", "img/alfred/bedtime-blink.png", "img/alfred/bedtime.png", "img/alfred/chores-blink.png", "img/alfred/chores.png", "img/alfred/dolphins-blink.png", "img/alfred/dolphins.png", "img/alfred/leave-blink.png", "img/alfred/leave.png", "img/alfred/mara-games-blink.png", "img/alfred/mara-games.png", "img/alfred/meeting-blink.png", "img/alfred/meeting.png", "img/alfred/off-duty-mara.png", "img/alfred/off-duty.png", "img/alfred/piano-mara.png", "img/alfred/piano.png", "img/alfred/planning-blink.png", "img/alfred/planning.png", "img/alfred/podcast-blink.png", "img/alfred/podcast.png", "img/alfred/reading-blink.png", "img/alfred/reading.png", "img/alfred/room-evening.png", "img/alfred/room-nohat-evening.png", "img/alfred/room-nohat.png", "img/alfred/room.png", "img/alfred/standby-blink.png", "img/alfred/standby.png", "img/alfred/tea-blink.png", "img/alfred/tea.png", "img/alfred/texts-blink.png", "img/alfred/texts.png", "img/alfred/tinkering-blink.png", "img/alfred/tinkering.png", "img/alfred/umbrella-blink.png", "img/alfred/umbrella.png", "img/alfred/walk-0-blink.png", "img/alfred/walk-0.png", "img/alfred/walk-1-blink.png", "img/alfred/walk-1.png", "img/alfred/well-done-blink.png", "img/alfred/well-done.png", "img/alfred/workout-blink.png", "img/alfred/workout.png", "img/alfred/writing-blink.png", "img/alfred/writing-club-blink.png", "img/alfred/writing-club.png", "img/alfred/writing.png", "console.html", "console.webmanifest", "ledger.html", "focus.html", "larder.html", "larder.webmanifest", "desk.html", "journal.webmanifest", "wardrobe.html", "wardrobe.webmanifest", "clubhouse.html", "clubhouse.webmanifest", "garage.html", "garage.webmanifest", "maggie.html", "maggie.webmanifest", "training.html", "todo.html", "podcast.html", "reading.html", "followup.html", "wend.html",
  "css/base.css", "fonts/permanent-marker.woff2", "js/sync.js", "js/registry.js", "js/ui.js", "js/dates.js", "js/shell.js", "js/icons.js", "js/compat-db.js", "js/rooms.js", "js/study.js", "js/breather.js", "js/breather-data.js", "js/fx-breather.js", "js/push.js", "js/focus-core.js", "js/money.js", "js/fx-sky.js", "js/fx-aquarium.js", "js/vendor/study-aquarium.js", "js/fx-automaton.js", "js/fx-motion.js", "js/whimsy.js", "js/whimsy-data.js", "js/fx-study-scene.js", "js/fx-banner.js", "js/reading.js", "js/reading-offline.js", "js/library-core.js", "js/library-room.js", "js/people.js", "js/people-import.js", "js/mara.js", "js/clubhouse.js", "js/garage.js", "js/wardrobe-variety.js", "js/food-core.js", "js/food-room.js", "js/body-core.js", "js/body-room.js", "js/sleep-core.js", "js/sleep-room.js", "js/month-core.js", "js/month-room.js", "js/fitness-core.js", "js/fitness-room.js", "js/goals-core.js", "js/goals-room.js", "js/repeats-core.js", "js/repeats-room.js", "js/year-core.js", "js/year-room.js", "js/strava-import.js", "js/fit.js", "supabase/functions/google-health/shape.js", "supabase/functions/alfred-gtasks/repeat.js", "js/manual.js", "js/manual-file.js", "js/car-help.js", "js/calendar.js", "js/calendar-ticks.js", "js/console-day.js", "js/search.js", "js/shelf.js", "js/journal.js", "js/journal-core.js", "js/journal-import.js", "js/journal-export.js", "js/booth-board.js", "js/booth-sounds.js", "js/booth-cover.js", "js/booth-played.js", "js/booth-runsheet.js", "js/wufr.js", "js/config.js", "js/vendor/supabase-2.45.4.js", "js/vendor/pdfjs-4.10.38.min.mjs", "js/vendor/pdfjs-4.10.38.worker.min.mjs", "manifest.webmanifest", "icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith("alfred-wardrobe-") && !k.startsWith("alfred-reading-") && !k.startsWith("alfred-journal-") && !k.startsWith("alfred-booth-")).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Android's Share menu posts to the Reading Room (manifest.webmanifest, share_target), so a screenshot can come too.
// The picture waits in a cache for the page to collect; the words go on in the address, as they always did.
const SHARE = "alfred-reading-share";
async function takeShare(req) {
  const form = await req.formData();
  const q = new URLSearchParams();
  for (const k of ["title", "text", "url"]) { const v = form.get(k); if (v) q.set(k, String(v)); }
  const shot = form.getAll("shot").find((f) => f && f.size && /^image\//.test(f.type));
  if (shot) {
    const c = await caches.open(SHARE);
    await c.put("__share/shot", new Response(shot, { headers: { "Content-Type": shot.type } }));
    q.set("shot", "1");
  }
  return Response.redirect("reading.html?" + q.toString(), 303);
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/reading.html")) {
    e.respondWith(takeShare(e.request).catch(() => Response.redirect("reading.html", 303)));
    return;
  }
  // A picture from another site that the Reading Room kept for offline reading: from the cache, so it shows on a plane.
  if (e.request.method === "GET" && url.origin !== location.origin && e.request.destination === "image") {
    e.respondWith(caches.open(PICS).then((c) => c.match(e.request.url)).then((hit) => hit || fetch(e.request)));
    return;
  }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/__wardrobe-photo/")) return; // the Wardrobe keeps its own photo cache
  // Network first, so a new version shows up straight away; the cache is only the offline fallback.
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    try {
      const res = await fetch(e.request, { cache: "no-cache" });
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  }));
});

// Taps (js/push.js): the server sends a ready-made notice, { title, options } from payloadToNotice. A tap opens
// where it says (the Breather: index.html#breather?m=14); "Not today" opens the page that quietens the rest of the day.
self.addEventListener("push", (e) => {
  let n = null;
  try { n = e.data?.json(); } catch {}
  if (!n?.title) return;
  e.waitUntil(self.registration.showNotification(n.title, n.options || {}));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = new URL((e.action === "not-today" && d.notToday) || d.open || "index.html", self.registration.scope).href;
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const page = (u) => new URL(u).pathname.replace(/\/$/, "/index.html");
    const tab = tabs.find((t) => page(t.url) === page(url));
    if (tab) { try { await tab.focus(); return await tab.navigate(url); } catch {} }
    return self.clients.openWindow(url);
  })());
});
