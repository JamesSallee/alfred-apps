// The records in the Library tab of the Reading Room: the crate (records James owns, flipped through by artist, genre
// or seen live) and the record cabinet (what he wants: a Need drawer and a Someday drawer; "Got it" files a record in
// the crate). The rules live in records-core.js. Writes only `reading` records/*, and removes Wants & gifts record
// wishes when James brings them across.
import { esc } from "./ui.js";
import { ymd } from "./dates.js";
import * as R from "./records-core.js";

const uid = () => "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const nowIso = () => new Date().toISOString();
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const line = (r) => [r.artist, r.album].filter(Boolean).join(" · ");

/** ctx: { store, $, openSheet(html), closeSheet(), toast(msg, undo), query() } */
export function recordsRoom(ctx) {
  const { store, $ } = ctx;
  let mode = (() => { try { return localStorage.getItem("rec-browse") || "letter"; } catch { return "letter"; } })();
  let crateOpen = false;

  const all = () => store.list("records/").map((x) => ({ id: x.key.slice(8), ...x.value })).filter((r) => r && r.album);
  const rec = (id) => all().find((r) => r.id === id) || null;
  const put = (r) => { const { id, ...v } = r; store.set("records/" + id, v); };
  const wishes = () => store.list("items/").map((x) => ({ id: x.key.slice(6), ...x.value })).filter((it) => it && R.isRecordWish(it));

  // ---------- The page ----------
  function render() {
    const q = ctx.query(), list = all();
    const crate = list.filter((r) => r.status === "own"), shown = crate.filter((r) => R.matchesQuery(r, q));
    const live = crate.filter((r) => r.seenLive).length;
    $("recSub").textContent = crate.length ? `${plural(crate.length, "record")}${live ? ` · ${live} by bands you've seen live` : ""}` : "The records you own. Add the first, or load a file of them.";

    const modes = [["letter", "A–Z"], ["genre", "Genre"], ["live", "Seen live"]];
    const chips = q ? "" : `<div class="chips" role="group" aria-label="Flip through by">${modes.map(([k, n]) =>
      `<button type="button" class="chip" data-recmode="${k}" aria-pressed="${k === mode}">${n}</button>`).join("")}</div>`;
    const groups = R.groupRecords(shown, q ? "letter" : mode);
    const body = !crate.length ? '<p class="empty">An empty crate.</p>' : !shown.length ? '<p class="empty">No records match.</p>'
      : chips + (mode === "letter" || q
        ? `<nav class="abc" aria-label="Jump to letter">${groups.map((g) => `<button type="button" data-jump="rec-${esc(g.key)}">${esc(g.label)}</button>`).join("")}</nav>`
          + groups.map((g) => `<h4 class="lgroup" id="rec-${esc(g.key)}">${esc(g.label)}<span class="s"> · ${g.records.length}</span></h4><ul class="rlist">${g.records.map(row).join("")}</ul>`).join("")
        : groups.map((g, i) => `<details class="lgroupbox"${groups.length === 1 || (mode === "live" && i === 0) ? " open" : ""}><summary class="lgroup">${esc(g.label)}<span class="s"> · ${g.records.length}</span></summary>
            <ul class="rlist">${g.records.map(row).join("")}</ul></details>`).join(""));
    // Hundreds of records stay in the crate until it's opened or searched, as the NAS case does.
    const big = shown.length > 40 && !q;
    $("recCrate").innerHTML = big ? `<details class="crate" id="crateBox"${crateOpen ? " open" : ""}><summary><span class="flip" aria-hidden="true">${crateFront(shown)}</span>
        <span class="s tapnote">Tap to flip through</span></summary>${body}</details>` : body;
    $("crateBox")?.addEventListener("toggle", (e) => (crateOpen = e.target.open));

    // The record cabinet: two drawers.
    const wanted = list.filter((r) => r.status !== "own" && R.matchesQuery(r, q));
    const ws = wishes();
    $("recCab").innerHTML = R.WANTS.map((d) => {
      const inside = R.sortRecords(wanted.filter((r) => r.status === d.id));
      return `<section class="rdrawer" aria-label="${esc(d.name)}"><div class="rdh"><b>${esc(d.name)}</b><span class="s">${esc(d.sub)} · ${inside.length}</span></div>
        <ul class="rlist want">${inside.map((r) => wantRow(r, d.id)).join("") || `<li class="muted">${q ? "Nothing matches." : "Empty."}</li>`}</ul></section>`;
    }).join("") + (ws.length ? `<p class="bring">${plural(ws.length, "record wish", "record wishes")} in Wants & gifts. <button class="btn" type="button" id="recBring">Move them into the cabinet</button></p>` : "");
    $("recBring")?.addEventListener("click", bringWishes);
  }

  // A few sleeves standing up at the front of the shut crate.
  const crateFront = (list) => list.slice(0, 6).map((r, i) => `<i style="--c:${R.sleeveOf(r)};--n:${i}"></i>`).join("");

  const row = (r) => `<li><button class="rrow" type="button" data-rec="${esc(r.id)}">
      <span class="sleeve" style="--c:${R.sleeveOf(r)}" aria-hidden="true">${esc(R.sortName(r.artist).slice(0, 1))}</span>
      <span><span class="t">${esc(r.album)}</span><span class="s">${esc([r.artist, r.year].filter(Boolean).join(" · "))}${r.seenLive ? ' <span class="live" title="Seen them live">live</span>' : ""}</span></span></button></li>`;

  const wantRow = (r, d) => `<li><button class="rrow" type="button" data-rec="${esc(r.id)}">
      <span class="sleeve" style="--c:${R.sleeveOf(r)}" aria-hidden="true">${esc(R.sortName(r.artist || r.album).slice(0, 1))}</span>
      <span><span class="t">${esc(r.album)}</span><span class="s">${esc([r.artist, r.year, r.price].filter(Boolean).join(" · "))}${r.note ? " · " + esc(r.note) : ""}</span></span></button>
      <span class="row"><button class="btn quiet" type="button" data-recmove="${esc(r.id)}" title="Move to ${d === "need" ? "Someday" : "Need"}">${d === "need" ? "Someday" : "Need it"}</button>
      <button class="btn" type="button" data-recgot="${esc(r.id)}">Got it</button></span></li>`;

  // ---------- One record ----------
  function openRecord(id) {
    const r = rec(id); if (!r) return;
    ctx.openSheet(`<div class="rcard"><span class="sleeve big" style="--c:${R.sleeveOf(r)}" aria-hidden="true">${esc(R.sortName(r.artist || r.album).slice(0, 1))}</span>
        <div><h2>${esc(r.album)}</h2><p class="muted">${esc([r.artist, r.year].filter(Boolean).join(" · "))}</p>
          <p class="muted">${r.status === "own" ? `In the crate${r.gotAt ? " since " + esc(new Date(r.gotAt + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })) : ""}` : `In the cabinet: ${esc(R.STATUS.find((s) => s.id === r.status)?.name || "")}`}</p></div></div>
      <div class="blinks"><a class="btn" href="${esc(R.spotifyUrl(r))}" target="_blank" rel="noopener">Spotify ↗</a><a class="btn quiet" href="${esc(R.discogsUrl(r))}" target="_blank" rel="noopener">Discogs ↗</a></div>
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

  // Wants & gifts record wishes move into the cabinet's Someday drawer (the Wants & gifts row is removed), unless already there.
  function bringWishes() {
    const now = nowIso(), idx = R.recordIndex(all()), undo = [];
    let moved = 0, owned = 0;
    for (const it of wishes()) {
      const r = R.fromWish(it, { now, newId: uid });
      const have = idx.find(r);
      if (!have) { put(r); undo.push(() => store.remove("records/" + r.id)); moved++; }
      else if (have.status === "own") owned++;
      const was = store.get("items/" + it.id);
      store.remove("items/" + it.id); undo.push(() => store.set("items/" + it.id, was));
    }
    ctx.toast(`${plural(moved, "record")} moved into the cabinet's Someday drawer${owned ? `; ${owned} you already own, so dropped` : ""}.`, () => undo.forEach((f) => f()));
  }

  // ---------- Wiring ----------
  $("recAdd").onclick = () => openAdd("own");
  $("recWant").onclick = () => openAdd("someday");
  $("records").addEventListener("click", (e) => {
    const t = e.target.closest("[data-recmode],[data-rec],[data-recgot],[data-recmove],[data-jump]"); if (!t) return;
    if (t.dataset.jump) { document.getElementById(t.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (t.dataset.recmode) { mode = t.dataset.recmode; crateOpen = true; try { localStorage.setItem("rec-browse", mode); } catch { /* private mode */ } render(); return; }
    if (t.dataset.recgot) { const r = rec(t.dataset.recgot); if (r) got(r); return; }
    if (t.dataset.recmove) { const r = rec(t.dataset.recmove); if (r) put({ ...r, status: r.status === "need" ? "someday" : "need" }); return; }
    openRecord(t.dataset.rec);
  });
  store.subscribe(render);

  return {
    render,
    /** For Wants & gifts and anyone asking "do I own it?": a record already in the crate, by its "Artist: Album" text. */
    owned(text) { const p = R.parseWant(text); const r = p.artist && R.recordIndex(all()).find(p); return r && r.status === "own" ? r : null; },
    openRecord,
  };
}
