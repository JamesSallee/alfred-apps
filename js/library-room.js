// The Library tab of the Reading Room: the books James owns (office shelves, the NAS, Kindle; each case as spines or a
// browsable list), lending, "What I took from it", and his Goodreads shelves from its library export.
// The rules live in library-core.js; this file only draws and asks. Writes only to `reading` (books/*, goodreads,
// settings.libby). Looks books up at Open Library, then Google Books.
import { esc } from "./ui.js";
import { ymd } from "./dates.js";
import * as L from "./library-core.js";
import { shelfArt } from "./fx-banner.js";

const uid = () => "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const nowIso = () => new Date().toISOString();
const today = () => ymd(new Date());
const dayTxt = (d) => (d ? new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
const by = (b) => (b.authors || []).join(", ");

/** ctx: { store, $, openSheet(html), closeSheet(), toast(msg, undo), ai(body) } */
export function libraryRoom(ctx) {
  const { store, $ } = ctx;
  let q = "", sort = "author", stopCam = null, addForm = "paper";
  // How each case is shown: spines on planks, or a list you can browse (the NAS's hundreds read better as a list).
  const pref = (() => { try { return JSON.parse(localStorage.getItem("lib-view") || "{}"); } catch { return {}; } })();
  const view = { paper: "spines", nas: "list", kindle: "list", ...(pref.view || {}) };
  const browse = { paper: "all", nas: "all", kindle: "all", ...(pref.browse || {}) };
  // Which cases he has folded or opened (the records too); a case he hasn't touched follows its default.
  const opened = { ...(pref.open || {}) };
  const isOpen = (id, dflt) => (id in opened ? !!opened[id] : dflt);
  const keepPref = () => { try { localStorage.setItem("lib-view", JSON.stringify({ view, browse, open: opened })); } catch { /* private mode */ } };

  const own = () => store.list("books/").map((x) => ({ id: x.key.slice(6), ...x.value })).filter((b) => b && b.title);
  const nas = () => store.get("nas-books") || null;
  const books = () => L.withNas(own(), nas());
  const book = (id) => books().find((b) => b.id === id) || null;
  const put = (b) => { const { id, virtual, ...v } = b; store.set("books/" + id, v); }; // a NAS-only book gets a row of its own once something is saved on it
  const settings = () => store.get("settings") || {};
  const cards = () => (Array.isArray(settings().libby) ? settings().libby : []);
  const gr = () => store.get("goodreads") || null;

  // ---------- The page ----------
  /** A case's band: its drawing, its name and what's in it. The whole band folds the case. */
  const caseHead = (id, name, sub) => `<summary class="casehead"><span class="fold" aria-hidden="true"></span>
    <span class="cn"><b>${esc(name)}</b><span class="s">${esc(sub)}</span></span>${shelfArt(id)}</summary>`;

  function render() {
    const all = books(), idx = L.ownedIndex(all);
    const grRead = new Set((gr()?.books || []).filter((b) => b.shelf === "read").map((b) => idx.find(b)?.id).filter(Boolean));
    const isRead = (b) => !!b.readAt || grRead.has(b.id);
    const shown = L.sortBooks(all.filter((b) => L.matchesQuery(b, q)), sort);
    const lent = all.filter((b) => b.lent?.to);
    const paper = all.filter((b) => b.forms?.paper).length;
    const ebooks = all.filter((b) => b.forms?.nas).length;
    const kindle = all.filter((b) => b.forms?.kindle).length;
    $("libSub").textContent = all.length
      ? `${paper} on the office shelves${ebooks ? ` · ${ebooks} on the NAS` : ""}${kindle ? ` · ${kindle} on Kindle` : ""}${lent.length ? ` · ${lent.length} lent out` : ""}`
      : "The books you own. Scan the first one to begin.";

    $("libLent").hidden = !lent.length;
    $("libLent").innerHTML = lent.length ? `<h3>Lent out</h3><ul class="dl">${lent.map((b) =>
      `<li><span><button class="linkish" type="button" data-book="${esc(b.id)}">${esc(b.title)}</button><span class="s">with ${esc(b.lent.to)} since ${esc(dayTxt(b.lent.at))}</span></span>
        <button class="btn" type="button" data-back="${esc(b.id)}">Back</button></li>`).join("")}</ul>` : "";

    $("libCases").innerHTML = L.CASES.map((c) => {
      const mine = shown.filter(c.has);
      if (c.id !== "paper" && !all.some(c.has)) return ""; // the NAS and Kindle cases appear once they hold something
      const tools = `<div class="casetools"><span class="vseg" role="group" aria-label="Show ${esc(c.name)} as">${[["spines", "Spines"], ["list", "List"]].map(([k, n]) =>
          `<button type="button" data-view="${c.id}:${k}" aria-pressed="${view[c.id] === k}">${n}</button>`).join("")}</span></div>`;
      const body = !mine.length ? `<p class="empty">${q ? "Nothing here matches." : "An empty shelf. + Add a book, or scan one."}</p>`
        : view[c.id] === "list" ? listBody(c.id, mine, isRead) : `<div class="planks">${mine.map(spine).join("")}</div>`;
      // Every case folds. A search opens them all; otherwise each stays as he left it, and a big one (the NAS holds
      // hundreds) starts shut so the page doesn't become a wall.
      const open = q ? true : isOpen(c.id, mine.length <= 60);
      return `<details class="bcase shelfcase" data-case="${c.id}"${open ? " open" : ""}>${caseHead(c.id, c.name,
        `${c.sub} · ${mine.length}${c.id === "nas" && nas()?.syncedAt ? " · checked " + dayTxt(nas().syncedAt.slice(0, 10)) : ""}`)}${tools}${body}</details>`;
    }).join("");
    $("libCases").querySelectorAll(".brow img").forEach((img) => (img.onerror = () => img.replaceWith(Object.assign(document.createElement("span"), { className: "nocov" }))));

    const g = gr();
    $("libGrSub").textContent = g ? `want to read, reading, read · export of ${dayTxt(g.importedAt.slice(0, 10))}` : "not loaded yet";
    $("libGrNote").textContent = g ? "Load a newer export whenever you like."
      : "Goodreads keeps what you want to read and what you're reading. Load its library export to see them here.";
    $("libGr").innerHTML = g ? L.GR_SHELVES.map((s) => {
      const list = (g.books || []).filter((b) => b.shelf === s.id && (!q || L.matchesQuery({ title: b.title, authors: [b.author], isbn: b.isbn }, q)))
        .sort((a, b) => String(b.dateRead || b.dateAdded).localeCompare(String(a.dateRead || a.dateAdded)));
      const owned = list.filter((b) => idx.find(b)).length;
      const rows = list.map((b) => {
        const mine = idx.find(b);
        return `<li><span><span class="t">${esc(b.title)}</span><span class="s">${esc(b.author)}${b.dateRead ? " · read " + esc(dayTxt(b.dateRead)) : ""}</span></span>
          <span class="row">${mine ? `<button class="own" type="button" data-book="${esc(mine.id)}">You own this</button>` : ""}
          <a class="btn quiet" href="${esc(L.goodreadsUrl({ gid: b.gid, title: b.title, authors: [b.author] }))}" target="_blank" rel="noopener">Goodreads ↗</a></span></li>`;
      }).join("");
      return `<details class="grshelf"${s.id === "read" ? "" : " open"}><summary><b>${esc(s.name)}</b><span class="s"> · ${list.length}${owned ? `, ${owned} you own` : ""}</span></summary>
        <ul class="dl">${rows || '<li class="muted">Nothing on this shelf.</li>'}</ul></details>`;
    }).join("") : "";
  }

  // ---------- List view: browse by author, genre, series, date added, read ----------
  function listBody(caseId, mine, isRead) {
    const opts = L.BROWSE.filter((o) => o.id === "all" || o.id === "author" || o.id === "read"
      || (o.id === "genre" && mine.some((b) => b.tags?.length))
      || (o.id === "series" && mine.some((b) => b.series))
      || (o.id === "recent" && new Set(mine.map((b) => String(b.addedAt || "").slice(0, 10)).filter(Boolean)).size > 1));
    let mode = opts.some((o) => o.id === browse[caseId]) ? browse[caseId] : "all";
    if (q) mode = "all"; // a search shows one plain list of what matches
    const chips = q ? "" : `<div class="chips" role="group" aria-label="Browse">${opts.map((o) =>
      `<button type="button" class="chip" data-browse="${caseId}:${o.id}" aria-pressed="${o.id === mode}">${esc(o.name)}</button>`).join("")}</div>`;
    const groups = L.groupBooks(mine, mode, isRead);
    const row = (b) => `<li><button class="brow" type="button" data-book="${esc(b.id)}">
        ${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : '<span class="nocov"></span>'}
        <span><span class="t">${esc(b.title)}</span><span class="s">${esc([mode === "author" ? "" : by(b), b.series && mode === "series" ? `#${b.seriesIndex ?? "?"}` : "", b.year,
          b.lent?.to ? "with " + b.lent.to : "", isRead(b) ? "read" : ""].filter(Boolean).join(" · "))}</span></span></button></li>`;
    if (mode === "all") return chips + `<ul class="blist">${mine.map(row).join("")}</ul>`;
    const gid = (g) => `g-${caseId}-${String(g.key).replace(/[^a-z0-9]+/gi, "-")}`;
    if (mode === "author" || mode === "series") {
      const letters = [];
      for (const g of groups) if (!letters.some((l) => l.letter === g.letter)) letters.push({ letter: g.letter, id: gid(g) });
      return chips + `<nav class="abc" aria-label="Jump to letter">${letters.map((l) => `<button type="button" data-jump="${l.id}">${esc(l.letter)}</button>`).join("")}</nav>`
        + groups.map((g) => `<h4 class="lgroup" id="${gid(g)}">${esc(g.label)}<span class="s"> · ${g.books.length}</span></h4><ul class="blist">${g.books.map(row).join("")}</ul>`).join("");
    }
    // Genres, months and read/not yet: folded, so the shelf names are the index.
    return chips + groups.map((g, i) => `<details class="lgroupbox"${groups.length === 1 || (mode === "recent" && i === 0) ? " open" : ""}>
        <summary class="lgroup">${esc(g.label)}<span class="s"> · ${g.books.length}</span></summary><ul class="blist">${g.books.map(row).join("")}</ul></details>`).join("");
  }

  function spine(b) {
    const out = b.lent?.to ? " out" : "";
    let h = 0; for (const ch of b.title) h = (h * 17 + ch.charCodeAt(0)) % 997;
    const tall = 98 + (h % 23), wide = Math.min(40, 24 + Math.round(b.title.length / 3) + (h % 5));
    return `<button class="spine bspine${out}" type="button" data-book="${esc(b.id)}" style="--c:${L.clothOf(b.title)};--h:${tall}px;--w:${wide}px"
      title="${esc(b.title)}${by(b) ? " · " + esc(by(b)) : ""}${out ? " · lent to " + esc(b.lent.to) : ""}">
      <span class="st">${esc(b.title)}</span><span class="sm">${esc((((b.authors || [])[0] || "").split(" ").pop() || "").slice(0, 3))}</span></button>`;
  }

  // ---------- One book ----------
  function openBook(id) {
    const b = book(id); if (!b) return;
    const links = [
      ...cards().map((c) => `<a class="btn" href="${esc(L.libbyUrl(c.key, b))}" target="_blank" rel="noopener">Libby · ${esc(c.name)} ↗</a>`),
      ...(b.forms?.kindle ? [`<a class="btn" href="${esc(L.kindleUrl(b))}" target="_blank" rel="noopener">Open on Kindle ↗</a>`] : []),
      ...(L.nasUrl(nas()?.base, b) ? [`<a class="btn" href="${esc(L.nasUrl(nas().base, b))}" target="_blank" rel="noopener">On the NAS ↗</a>`] : []),
      `<a class="btn quiet" href="${esc(L.goodreadsUrl(b))}" target="_blank" rel="noopener">Goodreads ↗</a>`,
    ];
    ctx.openSheet(`<div class="bcard">
        ${b.cover ? `<img class="bcover" src="${esc(b.cover)}" alt="" loading="lazy">` : `<span class="bcover none" style="--cloth:${L.clothOf(b.title)}">${esc(b.title)}</span>`}
        <div><h2>${esc(b.title)}</h2><p class="muted">${esc(by(b))}${b.year ? " · " + esc(b.year) : ""}${b.isbn ? `<br>ISBN ${esc(b.isbn)}` : ""}</p>
          ${b.forms?.paper ? `<p class="muted">On the ${esc(b.forms.paper.where || "Office")} shelves${b.forms.paper.spot ? " · " + esc(b.forms.paper.spot) : ""}</p>` : ""}
          ${b.forms?.kindle ? '<p class="muted">On Kindle</p>' : ""}${b.series ? `<p class="muted">${esc(b.series)}${b.seriesIndex != null ? " #" + esc(b.seriesIndex) : ""}</p>` : ""}
          <p>${b.readAt ? `<span class="muted">Read ${esc(dayTxt(b.readAt))}</span> <button class="btn quiet" type="button" id="lbUnread">Not read after all</button>`
            : '<button class="btn" type="button" id="lbRead">I\'ve read it</button>'}</p></div></div>
      <div class="blinks">${links.join("")}</div>
      ${cards().length ? "" : '<p class="muted">Add your Libby cards (at the foot of the Library) and each book gets a borrow link.</p>'}
      ${b.forms?.nas ? '<p class="muted">On the old Kindle: KOReader › OPDS catalog › Calibre-Web, then search for it.</p>' : ""}
      ${b.forms?.paper ? `<div class="lendbox">` : "<div hidden>"}${b.lent?.to
        ? `<p><b>With ${esc(b.lent.to)}</b> since ${esc(dayTxt(b.lent.at))}.</p><button class="btn ox" type="button" id="lbBack">It's back</button>`
        : `<form class="row" id="lbLend"><label for="lbWho" hidden>Lent to</label><input id="lbWho" list="lbWhoList" autocomplete="off" placeholder="Lend it to…"><datalist id="lbWhoList">${whoOptions()}</datalist><button class="btn" type="submit">Lend</button></form>`}
        ${(b.lends || []).length ? `<p class="s">Lent before: ${(b.lends || []).map((l) => `${esc(l.to)} (${esc(dayTxt(l.at))})`).join(", ")}</p>` : ""}</div>
      <label class="f">What I took from it<textarea id="lbNote" placeholder="A line or two, for future you">${esc(b.note || "")}</textarea></label>
      <details class="more"><summary>Edit details</summary>
        <label class="f">Title<input id="lbTitle" value="${esc(b.title)}"></label>
        <label class="f">Author (comma between)<input id="lbBy" value="${esc(by(b))}"></label>
        <div class="grid2"><label class="f">ISBN<input id="lbIsbn" inputmode="numeric" value="${esc(b.isbn || "")}"></label>
          <label class="f">Spot on the shelf<input id="lbSpot" placeholder="e.g. top left" value="${esc(b.forms?.paper?.spot || "")}"></label></div>
        <p class="row"><label><input type="checkbox" id="lbHasPaper"${b.forms?.paper ? " checked" : ""}> On the office shelves</label>
          <label><input type="checkbox" id="lbHasKindle"${b.forms?.kindle ? " checked" : ""}> On Kindle</label></p>
      </details>
      <div class="foot">${b.virtual ? "<span></span>" : `<button class="btn quiet" type="button" id="lbBin">${b.forms?.paper ? "Take it off the shelf" : "Forget my notes"}</button>`}
        <span class="row"><button class="btn" type="button" data-close>Close</button><button class="btn ox" type="button" id="lbSave">Save</button></span></div>`);
    const img = document.querySelector(".bcard img.bcover"); if (img) img.onerror = () => img.remove();
    const save = () => {
      const cur = book(id); if (!cur) return;
      if (cur.virtual && !$("lbNote").value.trim() && $("lbTitle").value.trim() === cur.title
        && !$("lbHasPaper").checked && !$("lbHasKindle").checked) return; // nothing of his to keep yet
      const title = $("lbTitle").value.trim() || cur.title;
      let forms = L.formsFor($("lbHasPaper").checked && $("lbHasKindle").checked ? "both" : $("lbHasKindle").checked ? "kindle" : "paper", cur.forms);
      if (!$("lbHasPaper").checked && !$("lbHasKindle").checked) forms = cur.forms?.nas ? (({ paper, kindle, ...rest }) => rest)(cur.forms) : cur.forms; // a book needs a copy somewhere
      if (forms.paper) forms.paper = { ...forms.paper, spot: $("lbSpot").value.trim() || undefined };
      put({ ...cur, title, authors: $("lbBy").value.split(",").map((s) => s.trim()).filter(Boolean),
        isbn: L.isbn13($("lbIsbn").value) || (($("lbIsbn").value.trim()) ? cur.isbn : ""), note: $("lbNote").value.trim(), forms });
    };
    $("lbSave").onclick = () => { save(); ctx.closeSheet(); };
    $("lbRead")?.addEventListener("click", () => { save(); put({ ...book(id), readAt: today() }); openBook(id); });
    $("lbUnread")?.addEventListener("click", () => { save(); const { readAt, ...rest } = book(id); put(rest); openBook(id); });
    $("lbLend")?.addEventListener("submit", (e) => {
      e.preventDefault(); const who = $("lbWho").value.trim(); if (!who) return;
      save(); put(L.lend(book(id), who, today())); ctx.toast(`Lent to ${who}. Alfred will ask how they're finding it in three weeks.`); openBook(id);
    });
    $("lbBack")?.addEventListener("click", () => { save(); put(L.giveBack(book(id), today())); ctx.toast("Back on the shelf."); openBook(id); });
    $("lbBin")?.addEventListener("click", () => {
      const was = store.get("books/" + id); store.remove("books/" + id); ctx.closeSheet();
      ctx.toast(`${was?.title || "That book"} is off the shelf.`, () => was && store.set("books/" + id, was));
    });
  }
  const whoOptions = () => [...new Set(books().flatMap((b) => [b.lent?.to, ...(b.lends || []).map((l) => l.to)]).filter(Boolean))]
    .sort().map((n) => `<option value="${esc(n)}">`).join("");

  // ---------- Adding books ----------
  function openAdd(how = "scan") {
    stopCam?.();
    const can = "BarcodeDetector" in window && navigator.mediaDevices?.getUserMedia;
    ctx.openSheet(`<h2>Add a book</h2>
      <div class="seg" role="group" aria-label="How">${[["scan", "Scan"], ["photo", "Shelf photo"], ["search", "Search"], ["hand", "By hand"]]
        .map(([k, n]) => `<button type="button" data-add-how="${k}" aria-pressed="${k === how}">${n}</button>`).join("")}</div>
      <p class="row formpick"><span class="muted">I have it</span><span class="seg" role="group" aria-label="Which copy">${[["paper", "On paper"], ["kindle", "On Kindle"], ["both", "Both"]]
        .map(([k, n]) => `<button type="button" data-add-form="${k}" aria-pressed="${k === addForm}">${n}</button>`).join("")}</span></p>
      ${how === "scan" ? `${can ? `<div class="cam"><video id="lbVideo" playsinline muted></video><span class="aim"></span></div><p class="muted">Point it at the barcode on the back.</p>`
          : `<p class="muted">This browser can't read barcodes from the camera. Type the ISBN instead (the number over the barcode).</p>`}
        <form class="row" id="lbIsbnForm"><input id="lbIsbnIn" inputmode="numeric" placeholder="Or type the ISBN" autocomplete="off"><button class="btn" type="submit">Look up</button></form>`
      : how === "photo" ? `<p class="muted">Take a photo of a shelf, spines facing you, close enough to read them. Alfred lists what he can read; you tick what's right.</p>
          <label class="btn ox">Take or pick a photo<input type="file" id="lbShelfIn" accept="image/*" capture="environment" hidden></label>`
      : how === "search" ? `<form class="row" id="lbFind"><input id="lbFindIn" autocomplete="off" placeholder="Title, author, or both"><button class="btn" type="submit">Search</button></form>`
      : `<form class="col" id="lbHand"><label class="f">Title<input id="lbHTitle" required></label><label class="f">Author<input id="lbHBy"></label>
          <label class="f">ISBN (if it has one)<input id="lbHIsbn" inputmode="numeric"></label><button class="btn ox" type="submit">Put it on the shelf</button></form>`}
      <p class="muted" id="lbMsg" aria-live="polite"></p><ul class="dl picks" id="lbPicks"></ul>
      <div class="foot"><span></span><button class="btn" type="button" data-close>Done</button></div>`);
    document.querySelectorAll("[data-add-how]").forEach((b) => (b.onclick = () => openAdd(b.dataset.addHow)));
    document.querySelectorAll("[data-add-form]").forEach((b) => (b.onclick = () => {
      addForm = b.dataset.addForm; document.querySelectorAll("[data-add-form]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    }));
    $("lbIsbnForm")?.addEventListener("submit", (e) => { e.preventDefault(); const c = L.isbn13($("lbIsbnIn").value); c ? lookIsbn(c) : say("That isn't an ISBN. It's 10 or 13 digits, often starting 978."); });
    $("lbShelfIn")?.addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) readShelf(f); });
    $("lbFind")?.addEventListener("submit", (e) => { e.preventDefault(); const t = $("lbFindIn").value.trim(); if (t) search(t); });
    $("lbHand")?.addEventListener("submit", (e) => {
      e.preventDefault();
      add({ title: $("lbHTitle").value.trim(), authors: $("lbHBy").value.split(",").map((s) => s.trim()).filter(Boolean), isbn: L.isbn13($("lbHIsbn").value), year: "", cover: "" }, "hand");
      openAdd("hand");
    });
    if (how === "scan" && can) startCam();
    if (how === "search") $("lbFindIn").focus();
  }
  const say = (m) => { const el = $("lbMsg"); if (el) el.textContent = m; };

  async function startCam() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
    catch { say("The camera didn't open. Allow it in the browser, or type the ISBN."); return; }
    const video = $("lbVideo");
    if (!video) { stream.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = stream; await video.play().catch(() => {});
    const det = new window.BarcodeDetector({ formats: ["ean_13"] });
    let on = true, lastCode = "";
    stopCam = () => { on = false; stream.getTracks().forEach((t) => t.stop()); stopCam = null; };
    const tick = async () => {
      if (!on || !document.body.contains(video)) return stopCam?.();
      try {
        const [hit] = await det.detect(video);
        const code = L.isbn13(hit?.rawValue);
        if (code && code !== lastCode) { lastCode = code; navigator.vibrate?.(40); await lookIsbn(code); } // keeps scanning: one after another
      } catch { /* next frame */ }
      setTimeout(tick, 250);
    };
    tick();
  }

  async function lookIsbn(isbn) {
    const have = L.ownedIndex(own()).find({ isbn });
    if (have) { addCopy(have); return; }
    say(`Looking up ${isbn}…`);
    let b = null;
    try {
      const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
      b = r.ok ? L.fromOpenLibraryData(await r.json(), isbn) : null;
    } catch { /* try Google */ }
    if (!b) {
      try {
        const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`);
        b = r.ok ? L.fromGoogleBooks(await r.json())[0] || null : null;
        if (b) b.isbn = isbn;
      } catch { /* nothing */ }
    }
    if (!b) { say(`Nobody knows ${isbn}. Add it by hand.`); return; }
    if (!b.cover) b.cover = L.isbnCover(isbn);
    add(b, "scan");
  }

  // ---------- Shelf photo: Alfred reads the spines, James ticks what's right ----------
  async function photoPayload(file, longEdge = 2200) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new Error("That photo wouldn't open.");
    const k = Math.min(1, longEdge / Math.max(img.width, img.height));
    const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return { image: c.toDataURL("image/jpeg", 0.85).split(",")[1], media_type: "image/jpeg" };
  }
  async function readShelf(file) {
    say("Alfred is reading the spines…"); $("lbPicks").innerHTML = "";
    let got;
    try { got = await ctx.ai({ action: "r_shelf", ...(await photoPayload(file)) }); }
    catch (err) { say(err.message || "Alfred couldn't look just now."); return; }
    const idx = L.ownedIndex(own());
    const found = (got.books || []).map((b) => ({ ...b, have: idx.find({ title: b.title, author: b.author }) }));
    if (!found.length) { say("Alfred couldn't read any spines in that one. Try closer, with more light."); return; }
    const fresh = found.filter((b) => !b.have).length;
    say(`Alfred read ${found.length} spine${found.length === 1 ? "" : "s"}${got.unread ? ` (${got.unread} he couldn't make out)` : ""}. ${fresh ? "Untick any he got wrong." : "You have all of them already."}`);
    $("lbPicks").innerHTML = found.map((b, i) => `<li><label class="pick"><input type="checkbox" data-shelf="${i}"${b.have ? " disabled" : b.sure ? " checked" : ""}>
        <span><span class="t">${esc(b.title)}</span><span class="s">${esc(b.author)}${b.have ? " · already on the shelf" : b.sure ? "" : " · a guess"}</span></span></label></li>`).join("")
      + (fresh ? `<li><button class="btn ox" type="button" id="lbShelfAdd">Add the ticked books</button></li>` : "");
    $("lbShelfAdd")?.addEventListener("click", async (e) => {
      const picked = [...$("lbPicks").querySelectorAll("[data-shelf]:checked")].map((x) => found[+x.dataset.shelf]);
      if (!picked.length) return say("Nothing ticked.");
      e.target.disabled = true;
      let n = 0; const ids = [];
      for (const p of picked) {
        say(`Looking up ${++n} of ${picked.length}…`);
        let b = null;
        try {
          const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent([p.title, p.author].join(" "))}&fields=title,author_name,first_publish_year,isbn,cover_i&limit=1`);
          b = r.ok ? L.fromOpenLibrarySearch(await r.json())[0] || null : null;
        } catch { /* keep what Alfred read */ }
        // Open Library's match must agree on the title, or Alfred's reading stands.
        const ok = b && L.titleKey(b.title) === L.titleKey(p.title);
        const id = add(ok ? b : { title: p.title, authors: p.author ? [p.author] : [], isbn: "", year: "", cover: "" }, "photo", true);
        if (id) ids.push(id);
      }
      say(`${ids.length} added from the photo. Another shelf?`);
      ctx.toast(`${ids.length} book${ids.length === 1 ? "" : "s"} added from the photo.`, () => ids.forEach((id) => store.remove("books/" + id)));
    });
  }

  async function search(text) {
    say("Searching…"); $("lbPicks").innerHTML = "";
    let found = [];
    try {
      const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(text)}&fields=title,author_name,first_publish_year,isbn,cover_i&limit=8`);
      found = r.ok ? L.fromOpenLibrarySearch(await r.json()) : [];
    } catch { /* try Google */ }
    if (!found.length) {
      try { const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(text)}&maxResults=8`); found = r.ok ? L.fromGoogleBooks(await r.json()) : []; }
      catch { say("Neither Open Library nor Google Books answered. Check the connection, or add it by hand."); return; }
    }
    say(found.length ? "Tap the right one." : "Nothing found. Try fewer words, or add it by hand.");
    $("lbPicks").innerHTML = found.map((b, i) => `<li><span class="pick">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy">` : ""}
      <span><span class="t">${esc(b.title)}</span><span class="s">${esc(by(b))}${b.year ? " · " + esc(b.year) : ""}</span></span></span>
      <button class="btn" type="button" data-pick="${i}">Add</button></li>`).join("");
    $("lbPicks").querySelectorAll("img").forEach((img) => (img.onerror = () => img.remove()));
    $("lbPicks").querySelectorAll("[data-pick]").forEach((btn) => (btn.onclick = () => { add(found[+btn.dataset.pick], "search"); btn.disabled = true; btn.textContent = "Added"; }));
  }

  const whereTxt = (f) => (f.paper && f.kindle ? "on the office shelf and on Kindle" : f.kindle ? "on the Kindle shelf" : "on the office shelf");
  /** He already owns it: add the copy he picked (a Kindle copy of a paper book, say), or say it's there. */
  function addCopy(have) {
    const choice = addForm === "both" ? "both" : have.forms?.paper && addForm === "kindle" ? "both" : have.forms?.kindle && addForm === "paper" ? "both" : addForm;
    const forms = L.formsFor(choice, have.forms);
    if (!!forms.paper === !!have.forms?.paper && !!forms.kindle === !!have.forms?.kindle) { say(`${have.title} is already ${whereTxt(have.forms || {})}.`); return; }
    const was = store.get("books/" + have.id);
    put({ ...have, forms }); say(`${have.title} is now ${whereTxt(forms)}.`);
    ctx.toast(`${have.title} is now ${whereTxt(forms)}.`, () => was && store.set("books/" + have.id, was));
  }

  function add(b, source, quiet = false) {
    if (!b.title) return;
    const have = L.ownedIndex(own()).find({ isbn: b.isbn, title: b.title, author: (b.authors || [])[0] });
    if (have && (b.isbn && have.isbn ? have.isbn === b.isbn : true)) { addCopy(have); return; }
    const id = uid(), forms = L.formsFor(addForm);
    put({ id, title: b.title, authors: b.authors || [], isbn: b.isbn || "", year: b.year || "", cover: b.cover || "",
      forms, lent: null, lends: [], note: "", addedAt: nowIso(), source });
    if (quiet) return id;
    say(`${b.title} is ${whereTxt(forms)}.${source === "scan" ? " Next one?" : ""}`);
    ctx.toast(`${b.title} is ${whereTxt(forms)}.`, () => store.remove("books/" + id));
  }

  // ---------- Goodreads export ----------
  $("libGrIn").addEventListener("change", async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try {
      const list = L.fromGoodreadsCsv(await f.text());
      store.set("goodreads", { importedAt: nowIso(), books: list });
      const n = (s) => list.filter((b) => b.shelf === s).length;
      ctx.toast(`Goodreads loaded: ${n("currently-reading")} reading, ${n("to-read")} want to read, ${n("read")} read.`);
    } catch (err) { ctx.toast(err.message || "That file couldn't be read."); }
  });
  $("libGrHow").onclick = () => ctx.openSheet(`<h2>Load your Goodreads shelves</h2>
    <ol class="steps"><li>On Goodreads (the website, not the app): <b>My Books</b>, then <b>Import and export</b> in the left column.</li>
      <li>Tap <b>Export Library</b>, wait for the link, and download the file (goodreads_library_export.csv).</li>
      <li>Back here, <b>Load export</b> and pick that file. It replaces the last one; nothing goes back to Goodreads.</li></ol>
    <div class="foot"><a class="btn" href="https://www.goodreads.com/review/import" target="_blank" rel="noopener">Open Goodreads ↗</a><button class="btn" type="button" data-close>Close</button></div>`);

  // ---------- Kindle list ----------
  $("libKiIn").addEventListener("change", async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    try {
      const list = L.fromKindleExport(await f.text());
      const { changed, added } = L.mergeKindle(own(), list, { now: nowIso(), newId: uid });
      const before = [...changed, ...added].map((b) => [b.id, store.get("books/" + b.id)]);
      [...changed, ...added].forEach(put);
      ctx.toast(`Kindle list loaded: ${added.length} new on the Kindle shelf, ${changed.length} you already had on paper.`,
        () => before.forEach(([id, was]) => (was ? store.set("books/" + id, was) : store.remove("books/" + id))));
    } catch (err) { ctx.toast(err.message || "That file couldn't be read."); }
  });

  // ---------- Libby cards ----------
  $("libLibby").onclick = openCards;
  function openCards() {
    ctx.openSheet(`<h2>Libby cards</h2>
      <p class="muted">Each card gives every book a borrow link. In Libby, search that library for anything and copy the address; paste it here with the library's name.</p>
      <ul class="dl">${cards().map((c, i) => `<li><span>${esc(c.name)}<span class="s">${esc(c.key)}</span></span><button class="btn quiet" type="button" data-drop-card="${i}">Remove</button></li>`).join("") || '<li class="muted">No cards yet.</li>'}</ul>
      <form class="col" id="lbCard"><label class="f">Library<input id="lbCardName" placeholder="e.g. My library" required></label>
        <label class="f">Libby address<input id="lbCardKey" placeholder="https://libbyapp.com/search/…" required></label>
        <button class="btn ox" type="submit">Add card</button></form>
      <div class="foot"><span></span><button class="btn" type="button" data-close>Done</button></div>`);
    const setCards = (list) => store.set("settings", { ...settings(), libby: list });
    document.querySelectorAll("[data-drop-card]").forEach((b) => (b.onclick = () => { setCards(cards().filter((_, i) => i !== +b.dataset.dropCard)); openCards(); }));
    $("lbCard").addEventListener("submit", (e) => {
      e.preventDefault();
      const key = L.libbyKey($("lbCardKey").value), name = $("lbCardName").value.trim();
      if (!key) return ctx.toast("That doesn't look like a Libby address.");
      setCards([...cards().filter((c) => c.key !== key), { name, key }]); openCards();
    });
  }

  // ---------- Wiring ----------
  $("libAdd").onclick = () => openAdd("scan");
  $("libQ").addEventListener("input", (e) => { q = e.target.value; render(); if (recBox) recBox.open = q ? true : isOpen("records", true); });
  $("libSort").addEventListener("change", (e) => { sort = e.target.value; render(); });
  $("library").addEventListener("click", (e) => {
    const v = e.target.closest("[data-view],[data-browse],[data-jump]");
    if (v) {
      e.preventDefault(); // a toggle inside a case's heading mustn't fold the case
      if (v.dataset.jump) { document.getElementById(v.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
      const [c, k] = (v.dataset.view || v.dataset.browse).split(":");
      (v.dataset.view ? view : browse)[c] = k; keepPref(); render(); return;
    }
    const t = e.target.closest("[data-book],[data-back]"); if (!t) return;
    if (t.dataset.back) { const b = book(t.dataset.back); if (b) { put(L.giveBack(b, today())); ctx.toast(`${b.title} is back.`); } return; }
    openBook(t.dataset.book);
  });
  $("library").addEventListener("toggle", (e) => {
    const d = e.target; if (!d.matches?.("details[data-case]") || q) return; // folding during a search isn't remembered
    if (opened[d.dataset.case] === d.open) return;
    opened[d.dataset.case] = d.open; keepPref();
  }, true);
  // The records' case is drawn once in the page; it gets its band here and keeps its fold like the others.
  const recBox = $("records");
  if (recBox?.matches("details")) { recBox.querySelector("summary").insertAdjacentHTML("beforeend", shelfArt("records")); recBox.open = isOpen("records", true); }
  const grBox = $("libGrCase"); // Goodreads folds the same way, under its lamp
  if (grBox) { grBox.querySelector("summary").insertAdjacentHTML("beforeend", shelfArt("goodreads")); grBox.open = isOpen("goodreads", true); }
  ctx.onSheetClose?.(() => stopCam?.());
  store.subscribe(render);

  return {
    /** For the Wants & gifts drawer: the owned book a wish matches, if any. */
    owned(text) { return L.ownedIndex(books()).find(L.guessTitleAuthor(text)); },
    openBook,
  };
}
