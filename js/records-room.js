// The records in the Library tab of the Reading Room: the crate (records James owns: flipped through sleeve by sleeve,
// or as a list by artist, genre or seen live) and the record cabinet (what he wants: a Need drawer and a Someday drawer;
// "Got it" files a record in the crate). Sleeve art comes from iTunes Search, a few a minute while the Library is open,
// and is kept on the record (`cover`, with `coverAt` once looked for). The rules live in records-core.js.
// Sharing: `share` { token, since } lets guests open crate.html?k=<token> (records-share edge function) and leave
// requests (`requests/<id>`), which show above the crate until James ticks them off. Writes `reading` records/*,
// share and removes requests/*.
import { esc } from "./ui.js";
import { ymd } from "./dates.js";
import * as R from "./records-core.js";
import qrcode from "./vendor/qrcode-generator-2.0.4.mjs";

const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const nowIso = () => new Date().toISOString();
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const initial = (r) => { const c = R.sortName(r.artist || r.album).charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "♪"; };
const FAN = 4; // sleeves drawn either side of the one at the front

/** ctx: { store, $, openSheet(html), closeSheet(), toast(msg, undo), query() } */
export function recordsRoom(ctx) {
  const { store, $ } = ctx;
  const pref = (() => { try { return JSON.parse(localStorage.getItem("rec-view") || "{}"); } catch { return {}; } })();
  let view = pref.view || "flip", mode = pref.mode || "letter", only = pref.only || "all";
  let at = 0, atId = null; // the sleeve at the front of the flip view
  const keep = () => { try { localStorage.setItem("rec-view", JSON.stringify({ view, mode, only })); } catch { /* private mode */ } };

  const all = () => store.list("records/").map((x) => ({ id: x.key.slice(8), ...x.value })).filter((r) => r && r.album);
  const rec = (id) => all().find((r) => r.id === id) || null;
  const put = (r) => { const { id, ...v } = r; store.set("records/" + id, v); };
  const crate = () => all().filter((r) => r.status === "own");
  const flipList = () => {
    const q = ctx.query();
    return R.sortRecords(crate().filter((r) => R.matchesQuery(r, q)
      && (only === "all" || (only === "live" ? r.seenLive : (r.genres || []).includes(only)))));
  };

  // ---------- Sleeves ----------
  const art = (r, cls = "") => r.cover
    ? `<span class="sleeve art ${cls}" style="--c:${R.sleeveOf(r)}"><img src="${esc(r.cover)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`
    : `<span class="sleeve ${cls}" style="--c:${R.sleeveOf(r)}" aria-hidden="true">${esc(initial(r))}</span>`;
  const dropBroken = (root) => root.querySelectorAll(".sleeve img").forEach((img) => img.addEventListener("error", () => img.remove(), { once: true }));

  // ---------- The page ----------
  function head() {
    const mine = crate(), live = mine.filter((r) => r.seenLive).length;
    $("recSub").textContent = mine.length ? `${plural(mine.length, "record")}${live ? ` · ${live} by bands you've seen live` : ""}` : "The records you own. Add the first, or load a file of them.";
  }
  function render() {
    const q = ctx.query(), mine = crate();
    head();
    $("recViews").innerHTML = [["flip", "Flip"], ["list", "List"]].map(([k, n]) => `<button type="button" data-recview="${k}" aria-pressed="${k === view}">${n}</button>`).join("");
    $("recCrate").innerHTML = !mine.length ? '<p class="empty">An empty crate.</p>' : view === "flip" ? flipShell() : listBody(mine.filter((r) => R.matchesQuery(r, q)), q);
    if (view === "flip" && mine.length) drawFlip(false);
    else dropBroken($("recCrate"));
    drawCabinet(q);
    drawRequests();
    wake();
  }

  // ---------- Guests' requests ----------
  const requests = () => store.list("requests/").map((x) => ({ id: x.key.slice(9), ...x.value })).filter((q) => q && q.record)
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  function drawRequests() {
    const list = requests(), box = $("recReqs");
    box.hidden = !list.length;
    if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML = `<h3>Requests <span class="s">${plural(list.length, "waiting", "waiting")}</span><button class="btn quiet" type="button" data-reqclear style="margin-left:auto">Clear all</button></h3>
      <ul class="rlist">${list.map((q) => { const r = rec(q.record) || { id: q.record, artist: q.artist, album: q.album };
        return `<li><button class="rrow" type="button" data-reqshow="${esc(q.record)}">${art(r)}
          <span><span class="t">${esc(r.album || q.album)}</span><span class="s">${esc(r.artist || q.artist || "")} · for ${esc(q.name)}${q.note ? " · “" + esc(q.note) + "”" : ""}</span></span></button>
          <span class="row"><button class="btn" type="button" data-reqdone="${esc(q.id)}">Played</button></span></li>`; }).join("")}</ul>`;
    dropBroken(box);
  }

  // ---------- Sharing the crate ----------
  const share = () => store.get("share") || null;
  const shareUrl = (t) => new URL(`crate.html?k=${encodeURIComponent(t)}`, location.href).href;
  const newToken = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  function qrSvg(text) {
    const q = qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = "";
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code for the shared crate"><path d="${d}" fill="#1a1410"/></svg>`;
  }
  function openShare() {
    const sh = share();
    ctx.openSheet(`<h2>Share the crate</h2>
      ${sh?.token ? `<p class="muted">Guests scan this, flip through what you own and ask for a record. Requests show above your crate. They see no notes, prices or the cabinet.</p>
        <div class="qrbox">${qrSvg(shareUrl(sh.token))}<span class="link">${esc(shareUrl(sh.token))}</span></div>
        <div class="row" style="justify-content:center"><button class="btn" type="button" id="shCopy">Copy the link</button><button class="btn quiet" type="button" id="shNew">New link</button><button class="btn quiet" type="button" id="shOff">Stop sharing</button></div>
        <p class="muted" style="font-size:var(--t-xs)">A new link switches the old one off, for when it's been passed round further than you'd like.</p>`
      : `<p class="muted">Make a link (and a QR code) that lets guests flip through the records you own and ask for one. They see no notes, prices or the cabinet, and can't change anything. Switch it off whenever you like.</p>
        <div class="row"><button class="btn ox" type="button" id="shMake">Make the link</button></div>`}
      <div class="foot"><span></span><button class="btn" type="button" data-close>Done</button></div>`);
    const make = () => { store.set("share", { token: newToken(), since: nowIso() }); openShare(); };
    $("shMake")?.addEventListener("click", make);
    $("shNew")?.addEventListener("click", make);
    $("shOff")?.addEventListener("click", () => { store.remove("share"); openShare(); ctx.toast("Sharing's off. The old link no longer opens."); });
    $("shCopy")?.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(shareUrl(share().token)); ctx.toast("Link copied."); } catch { ctx.toast("Couldn't copy. Press and hold the link instead."); }
    });
  }

  function listBody(shown, q) {
    if (!shown.length) return '<p class="empty">No records match.</p>';
    const modes = [["letter", "A–Z"], ["genre", "Genre"], ["live", "Seen live"]];
    const chips = q ? "" : `<div class="chips" role="group" aria-label="Divide by">${modes.map(([k, n]) =>
      `<button type="button" class="chip" data-recmode="${k}" aria-pressed="${k === mode}">${n}</button>`).join("")}</div>`;
    const m = q ? "letter" : mode, groups = R.groupRecords(shown, m);
    if (m === "letter") return chips + `<nav class="abc" aria-label="Jump to letter">${groups.map((g) => `<button type="button" data-jump="rec-${esc(g.key)}">${esc(g.label)}</button>`).join("")}</nav>`
      + groups.map((g) => `<h4 class="lgroup" id="rec-${esc(g.key)}">${esc(g.label)}<span class="s"> · ${g.records.length}</span></h4><ul class="rlist">${g.records.map(row).join("")}</ul>`).join("");
    return chips + groups.map((g, i) => `<details class="lgroupbox"${groups.length === 1 || (m === "live" && i === 0) ? " open" : ""}><summary class="lgroup">${esc(g.label)}<span class="s"> · ${g.records.length}</span></summary>
      <ul class="rlist">${g.records.map(row).join("")}</ul></details>`).join("");
  }

  const row = (r) => `<li><button class="rrow" type="button" data-rec="${esc(r.id)}">${art(r)}
      <span><span class="t">${esc(r.album)}</span><span class="s">${esc([r.artist, r.year].filter(Boolean).join(" · "))}${r.seenLive ? ' <span class="live" title="Seen them live">live</span>' : ""}</span></span></button></li>`;

  // ---------- Flip view: the crate, one sleeve at a time ----------
  function flipShell() {
    const genres = [...new Set(crate().flatMap((r) => r.genres || []))].sort();
    if (only !== "all" && only !== "live" && !genres.includes(only)) only = "all";
    return `<div class="fliptools"><label for="recOnly" hidden>Which records</label><select id="recOnly">
        <option value="all"${only === "all" ? " selected" : ""}>Every record</option><option value="live"${only === "live" ? " selected" : ""}>Seen them live</option>
        <optgroup label="Genre">${genres.map((g) => `<option value="${esc(g)}"${g === only ? " selected" : ""}>${esc(g)}</option>`).join("")}</optgroup></select>
        <nav class="abc" aria-label="Flip to letter" id="recAbc"></nav></div>
      <div class="flipper" id="flipper" tabindex="0" role="group" aria-roledescription="record crate" aria-label="Flip through your records (arrow keys)">
        <div class="stage" id="stage"></div>
        <button class="fnav prev" type="button" data-flip="-1" aria-label="Previous record">‹</button>
        <button class="fnav next" type="button" data-flip="1" aria-label="Next record">›</button>
      </div>
      <div class="fcap" id="fcap" aria-live="polite"></div>
      <label for="recScrub" hidden>Flip through</label><input type="range" class="scrub" id="recScrub" min="0" value="0">`;
  }

  /** Lays the sleeves out round the one at the front. Sleeves already on the stage glide to their new places
   *  (that's the flip); new ones slide in from the edge. */
  function drawFlip(animate = true) {
    const list = flipList(), stage = $("stage"); if (!stage) return;
    if (atId) { const i = list.findIndex((r) => r.id === atId); if (i >= 0) at = i; }
    at = Math.max(0, Math.min(at, list.length - 1)); atId = list[at]?.id || null;
    const scrub = $("recScrub");
    scrub.max = String(Math.max(0, list.length - 1)); if (document.activeElement !== scrub) scrub.value = String(at); scrub.hidden = list.length < 2;
    const letters = []; list.forEach((r, i) => { const l = R.letterOf(r.artist); if (!letters.some((x) => x.l === l)) letters.push({ l, i }); });
    const here = R.letterOf(list[at]?.artist);
    $("recAbc").innerHTML = letters.map((x) => `<button type="button" data-flipto="${x.i}"${here === x.l ? ' aria-current="true"' : ""}>${esc(x.l)}</button>`).join("");
    if (!list.length) { stage.innerHTML = '<p class="empty">No records match.</p>'; $("fcap").innerHTML = ""; return; }
    const had = new Map([...stage.querySelectorAll("[data-fid]")].map((el) => [el.dataset.fid, el]));
    const want = new Set();
    for (let d = -FAN; d <= FAN; d++) {
      const r = list[at + d]; if (!r) continue;
      want.add(r.id);
      let el = had.get(r.id);
      if (!el) {
        el = document.createElement("button");
        el.type = "button"; el.className = "fsleeve"; el.dataset.fid = r.id;
        el.style.setProperty("--d", String(animate ? (d > 0 ? FAN + 1 : -FAN - 1) : d)); // arrive from the edge
        stage.appendChild(el);
      }
      if (el.dataset.cover !== (r.cover || "")) { el.innerHTML = art(r, "big"); el.dataset.cover = r.cover || ""; dropBroken(el); }
      el.setAttribute("aria-label", `${r.album}${r.artist ? " by " + r.artist : ""}${d === 0 ? ", open it" : ""}`);
      el.tabIndex = -1;
      el.dataset.d = String(d);
    }
    had.forEach((el, id) => { if (!want.has(id)) el.remove(); });
    // Next frame, so a new sleeve starts at the edge: every sleeve slides to its place.
    requestAnimationFrame(() => stage.querySelectorAll("[data-fid]").forEach((el) => {
      const d = +el.dataset.d; el.style.setProperty("--d", String(d)); el.style.zIndex = String(50 - Math.abs(d)); el.classList.toggle("front", d === 0);
    }));
    const r = list[at];
    $("fcap").innerHTML = `<b>${esc(r.album)}</b><span class="s">${esc([r.artist, r.year].filter(Boolean).join(" · "))}${r.seenLive ? ' <span class="live">live</span>' : ""}</span><span class="s n">${at + 1} of ${list.length}</span>`;
    // The sleeves near the front go first in the queue for art.
    for (let d = FAN + 2; d >= 0; d--) [list[at + d], list[at - d]].forEach((x) => x && !x.cover && !x.coverAt && nudge(x.id));
  }
  function flip(by) { const list = flipList(); if (!list.length) return; at = Math.max(0, Math.min(list.length - 1, at + by)); atId = list[at].id; drawFlip(); }

  // ---------- The record cabinet ----------
  function drawCabinet(q) {
    const wanted = all().filter((r) => r.status !== "own" && R.matchesQuery(r, q));
    $("recCab").innerHTML = R.WANTS.map((d) => {
      const inside = R.sortRecords(wanted.filter((r) => r.status === d.id));
      return `<section class="rdrawer" aria-label="${esc(d.name)}"><div class="rdh"><b>${esc(d.name)}</b><span class="s">${esc(d.sub)} · ${inside.length}</span></div>
        <ul class="rlist want">${inside.map((r) => wantRow(r, d.id)).join("") || `<li class="muted">${q ? "Nothing matches." : "Empty."}</li>`}</ul></section>`;
    }).join("");
    dropBroken($("recCab"));
  }
  const wantRow = (r, d) => `<li><button class="rrow" type="button" data-rec="${esc(r.id)}">${art(r)}
      <span><span class="t">${esc(r.album)}</span><span class="s">${esc([r.artist, r.year, r.price].filter(Boolean).join(" · "))}${r.note ? " · " + esc(r.note) : ""}</span></span></button>
      <span class="row"><button class="btn quiet" type="button" data-recmove="${esc(r.id)}">${d === "need" ? "Someday" : "Need it"}</button>
      <button class="btn" type="button" data-recgot="${esc(r.id)}">Got it</button></span></li>`;

  // ---------- Sleeve art: a slow, polite queue (iTunes allows about 20 searches a minute) ----------
  const queue = []; let busy = false, timer = 0;
  const showing = () => !document.hidden && !!$("records").offsetParent;
  function nudge(id) { const i = queue.indexOf(id); if (i >= 0) queue.splice(i, 1); queue.unshift(id); wake(); }
  function wake(delay) {
    if (busy || !showing()) return;
    clearTimeout(timer);
    timer = setTimeout(fetchOne, delay ?? (queue.length ? 250 : 3500));
  }
  async function fetchOne() {
    if (busy || !navigator.onLine || !showing()) return;
    let id;
    while ((id = queue.shift())) { const r = rec(id); if (r && !r.cover && !r.coverAt) break; }
    id = id || all().find((r) => !r.cover && !r.coverAt)?.id; // then the rest of the crate and cabinet, one at a time
    const r = id && rec(id);
    if (!r) return;
    busy = true;
    try {
      const res = await fetch(R.itunesUrl(r));
      if (res.ok) {
        const hit = R.pickSleeve(r, R.fromItunes(await res.json()));
        const cur = rec(id);
        if (cur && !cur.cover) put({ ...cur, ...(hit ? { cover: hit.cover } : {}), coverAt: ymd(new Date()) });
      }
    } catch { /* offline or refused: another time */ }
    busy = false;
    wake(3200);
  }
  document.addEventListener("visibilitychange", () => wake());
  $("records").addEventListener("toggle", () => wake()); // the records' case folds (library-room.js); sleeves wait while it's shut

  // ---------- One record ----------
  function openRecord(id) {
    const r = rec(id); if (!r) return;
    ctx.openSheet(`<div class="rcard">${art(r, "big")}
        <div><h2>${esc(r.album)}</h2><p class="muted">${esc([r.artist, r.year].filter(Boolean).join(" · "))}</p>
          <p class="muted">${r.status === "own" ? `In the crate${r.gotAt ? " since " + esc(new Date(r.gotAt + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })) : ""}` : `In the cabinet: ${esc(R.STATUS.find((s) => s.id === r.status)?.name || "")}`}</p></div></div>
      <div class="blinks"><a class="btn" href="${esc(R.spotifyUrl(r))}" target="_blank" rel="noopener">Spotify ↗</a><a class="btn quiet" href="${esc(R.discogsUrl(r))}" target="_blank" rel="noopener">Discogs ↗</a>
        <button class="btn quiet" type="button" id="rcArt">${r.cover ? "A different sleeve" : "Find the sleeve"}</button></div>
      <ul class="sleevepicks" id="rcPicks" hidden></ul>
      <label class="f">Note<textarea id="rcNote" placeholder="Pressing, where you got it, a favourite side…">${esc(r.note || "")}</textarea></label>
      <p class="row"><label><input type="checkbox" id="rcLive"${r.seenLive ? " checked" : ""}> Seen them live</label></p>
      <details class="more"${r.album && r.artist ? "" : " open"}><summary>Edit details</summary>
        <label class="f">Artist<input id="rcArtist" value="${esc(r.artist || "")}"></label>
        <label class="f">Album<input id="rcAlbum" value="${esc(r.album)}"></label>
        <div class="grid2"><label class="f">Year<input id="rcYear" inputmode="numeric" value="${esc(r.year || "")}"></label>
          <label class="f">Genres (comma between)<input id="rcGenres" value="${esc((r.genres || []).join(", "))}"></label></div>
        ${r.status === "own" ? "" : `<label class="f">Price (optional)<input id="rcPrice" value="${esc(r.price || "")}"></label>`}
        <label class="f">Where it lives<select id="rcStatus">${R.STATUS.map((s) => `<option value="${s.id}"${s.id === r.status ? " selected" : ""}>${esc(s.id === "own" ? s.name : "Cabinet: " + s.name)}</option>`).join("")}</select></label>
      </details>
      <div class="foot"><button class="btn quiet" type="button" id="rcBin">${r.status === "own" ? "Take it out of the crate" : "Drop it from the cabinet"}</button>
        <span class="row"><button class="btn" type="button" data-close>Close</button>${r.status === "own" ? "" : '<button class="btn" type="button" id="rcGot">Got it</button>'}<button class="btn ox" type="button" id="rcSave">Save</button></span></div>`);
    dropBroken(document.querySelector(".rcard"));
    const read = () => {
      const cur = rec(id); if (!cur) return null;
      const status = $("rcStatus").value;
      const next = { ...cur, artist: $("rcArtist").value.trim(), album: $("rcAlbum").value.trim() || cur.album, year: ($("rcYear").value.match(/\d{4}/) || [""])[0],
        genres: $("rcGenres").value.split(",").map((s) => s.trim()).filter(Boolean), note: $("rcNote").value.trim(), seenLive: $("rcLive").checked, status };
      if ($("rcPrice")) { const p = $("rcPrice").value.trim(); if (p) next.price = p; else delete next.price; }
      if (status === "own" && cur.status !== "own") next.gotAt = ymd(new Date());
      return next;
    };
    $("rcSave").onclick = () => { const n = read(); if (n) put(n); ctx.closeSheet(); };
    $("rcGot")?.addEventListener("click", () => { const n = read(); if (n) got(n); ctx.closeSheet(); });
    $("rcBin").onclick = () => {
      const was = store.get("records/" + id); store.remove("records/" + id); ctx.closeSheet();
      ctx.toast(`${was?.album || "That record"} is gone.`, () => was && store.set("records/" + id, was));
    };
    // Pick a sleeve by eye: iTunes' best few, or none.
    $("rcArt").onclick = async () => {
      const box = $("rcPicks"); box.hidden = false; box.innerHTML = '<li class="muted">Looking…</li>';
      let found = [];
      try { const res = await fetch(R.itunesUrl(read() || r)); found = res.ok ? R.fromItunes(await res.json()) : []; } catch { /* offline */ }
      box.innerHTML = (found.length ? "" : '<li class="muted">iTunes has nothing for that one.</li>')
        + found.map((x, i) => `<li><button type="button" data-pickart="${i}" title="${esc(x.artist)} · ${esc(x.album)}"><img src="${esc(x.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span>${esc(x.album)}</span></button></li>`).join("")
        + `<li><button type="button" data-pickart="-1"><span class="sleeve" style="--c:${R.sleeveOf(r)}">${esc(initial(r))}</span><span>No sleeve</span></button></li>`;
      box.querySelectorAll("[data-pickart]").forEach((b) => (b.onclick = () => {
        const n = read(); if (!n) return;
        const x = found[+b.dataset.pickart];
        if (x) n.cover = x.cover; else delete n.cover;
        put({ ...n, coverAt: ymd(new Date()) }); openRecord(id);
      }));
    };
  }

  function got(r) {
    const was = store.get("records/" + r.id);
    put({ ...r, status: "own", gotAt: ymd(new Date()) });
    ctx.toast(`${r.album} is in the crate.`, () => was && store.set("records/" + r.id, was));
  }

  // ---------- Adding ----------
  function openAdd(where = "own") {
    ctx.openSheet(`<h2>Add a record</h2>
      <div class="seg" role="group" aria-label="Where">${R.STATUS.map((s) => `<button type="button" data-recwhere="${s.id}" aria-pressed="${s.id === where}">${esc(s.id === "own" ? "I have it" : s.name)}</button>`).join("")}</div>
      <form class="col" id="rcAdd"><label class="f">Artist<input id="raArtist" autocomplete="off" required></label>
        <label class="f">Album<input id="raAlbum" autocomplete="off" required></label>
        <div class="grid2"><label class="f">Year (if you know it)<input id="raYear" inputmode="numeric" autocomplete="off"></label>
          <label class="f">Genre<input id="raGenre" autocomplete="off" list="raGenres"></label></div>
        <datalist id="raGenres">${[...new Set(all().flatMap((r) => r.genres || []))].sort().map((g) => `<option value="${esc(g)}">`).join("")}</datalist>
        <button class="btn ox" type="submit">${where === "own" ? "Into the crate" : "Into the cabinet"}</button></form>
      <p class="muted" id="raMsg" aria-live="polite"></p>
      <div class="foot"><label class="btn quiet">Load a file of records<input type="file" id="raFile" accept=".csv,text/csv" hidden></label><button class="btn" type="button" data-close>Done</button></div>`);
    document.querySelectorAll("[data-recwhere]").forEach((b) => (b.onclick = () => openAdd(b.dataset.recwhere)));
    $("raFile").addEventListener("change", loadFile);
    $("rcAdd").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = { artist: $("raArtist").value.trim(), album: $("raAlbum").value.trim(), year: ($("raYear").value.match(/\d{4}/) || [""])[0],
        genres: $("raGenre").value.trim() ? [$("raGenre").value.trim()] : [] };
      const have = R.recordIndex(all()).find(r), msg = $("raMsg");
      if (have && have.status === "own") { msg.textContent = `You already have ${have.album}. It's in the crate.`; return; }
      if (have && where !== "own") { msg.textContent = `${have.album} is already in the cabinet (${R.STATUS.find((s) => s.id === have.status).name}).`; return; }
      if (have) { got(have); msg.textContent = `${have.album} was in the cabinet. Moved to the crate.`; }
      else {
        const id = uid();
        put({ id, ...r, status: where, seenLive: false, note: "", addedAt: nowIso(), ...(where === "own" ? { gotAt: ymd(new Date()) } : {}), source: "hand" });
        nudge(id);
        msg.textContent = `${r.album} is ${where === "own" ? "in the crate" : "in the cabinet"}. Another?`;
        ctx.toast(`${r.album} added.`, () => store.remove("records/" + id));
      }
      $("raAlbum").value = ""; $("raYear").value = ""; $("raAlbum").focus();
    });
    $("raArtist").focus();
  }

  async function loadFile(e) {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try {
      const { added, got: nowGot, same } = R.mergeFile(all(), R.fromCsv(await f.text()), { now: nowIso(), newId: uid });
      const before = [...added, ...nowGot].map((r) => [r.id, store.get("records/" + r.id)]);
      [...added, ...nowGot].forEach(put);
      ctx.closeSheet();
      ctx.toast(`${plural(added.length, "record")} added${nowGot.length ? `, ${nowGot.length} from the cabinet now got` : ""}${same ? `, ${same} already in the crate` : ""}.`,
        () => before.forEach(([id, was]) => (was ? store.set("records/" + id, was) : store.remove("records/" + id))));
    } catch (err) { ctx.toast(err.message || "That file couldn't be read."); }
  }

  // ---------- Wiring ----------
  const box = $("records");
  $("recAdd").onclick = () => openAdd("own");
  $("recShare").onclick = openShare;
  $("recWant").onclick = () => openAdd("someday");
  let swiped = false;
  box.addEventListener("click", (e) => {
    if (swiped) { swiped = false; return; } // the end of a swipe isn't a tap
    const t = e.target.closest("[data-recview],[data-recmode],[data-rec],[data-recgot],[data-recmove],[data-jump],[data-flip],[data-flipto],[data-fid],[data-reqshow],[data-reqdone],[data-reqclear]"); if (!t) return;
    if (t.dataset.reqdone) { const was = store.get("requests/" + t.dataset.reqdone); store.remove("requests/" + t.dataset.reqdone); ctx.toast("Ticked off.", () => was && store.set("requests/" + t.dataset.reqdone, was)); return; }
    if (t.hasAttribute("data-reqclear")) { const was = store.list("requests/"); was.forEach((x) => store.remove(x.key)); ctx.toast("Requests cleared.", () => was.forEach((x) => store.set(x.key, x.value))); return; }
    if (t.dataset.reqshow) {
      const r = rec(t.dataset.reqshow); if (!r) return;
      if (view === "flip" && r.status === "own") { only = "all"; if ($("recOnly")) $("recOnly").value = "all"; atId = r.id; drawFlip(); $("flipper")?.scrollIntoView({ behavior: "smooth", block: "center" }); }
      else openRecord(r.id);
      return;
    }
    if (t.dataset.jump) { document.getElementById(t.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (t.dataset.recview) { view = t.dataset.recview; keep(); render(); return; }
    if (t.dataset.recmode) { mode = t.dataset.recmode; keep(); render(); return; }
    if (t.dataset.flip) { flip(+t.dataset.flip); return; }
    if (t.dataset.flipto) { at = +t.dataset.flipto; atId = flipList()[at]?.id || null; drawFlip(); return; }
    if (t.dataset.fid) { const d = +t.dataset.d; d === 0 ? openRecord(t.dataset.fid) : flip(d); return; }
    if (t.dataset.recgot) { const r = rec(t.dataset.recgot); if (r) got(r); return; }
    if (t.dataset.recmove) { const r = rec(t.dataset.recmove); if (r) put({ ...r, status: r.status === "need" ? "someday" : "need" }); return; }
    openRecord(t.dataset.rec);
  });
  box.addEventListener("change", (e) => { if (e.target.id === "recOnly") { only = e.target.value; at = 0; atId = null; keep(); drawFlip(); } });
  box.addEventListener("input", (e) => { if (e.target.id === "recScrub") { at = +e.target.value; atId = flipList()[at]?.id || null; drawFlip(); } });
  box.addEventListener("keydown", (e) => {
    if (!e.target.closest?.("#flipper")) return;
    if (e.key === "ArrowRight") { e.preventDefault(); flip(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); flip(-1); }
    else if (e.key === "Enter" && atId) { e.preventDefault(); openRecord(atId); }
  });
  // Swipe the crate: a drag of a sleeve's width flips one; a quick fling flips a handful.
  let x0 = null, t0 = 0;
  box.addEventListener("pointerdown", (e) => { if (e.target.closest("#stage")) { x0 = e.clientX; t0 = performance.now(); } });
  box.addEventListener("pointerup", (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0, speed = Math.abs(dx) / Math.max(1, performance.now() - t0); x0 = null;
    if (Math.abs(dx) < 30) return;
    swiped = true; setTimeout(() => (swiped = false), 400);
    flip(-Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / 90) + (speed > 1 ? 3 : 0)));
  });
  box.addEventListener("pointercancel", () => (x0 = null));
  store.subscribe(() => {
    // A sleeve arriving mustn't rebuild the flip view (it would cut the animation short): redraw in place.
    if (view === "flip" && $("stage") && crate().length) { head(); drawFlip(false); drawCabinet(ctx.query()); drawRequests(); return; }
    render();
  });

  return {
    render,
    /** For Wants & gifts and anyone asking "do I own it?": a record already in the crate, by its "Artist: Album" text. */
    owned(text) { const p = R.parseWant(text); const r = p.artist && R.recordIndex(all()).find(p); return r && r.status === "own" ? r : null; },
    openRecord,
  };
}
