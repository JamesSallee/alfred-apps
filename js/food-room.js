// The Training Room's Today and Food tabs: the food log against James's own targets, with every way of adding food
// (barcode, words or a photo, a USDA search, a label photo, a menu, quick calories, the usual list, a Larder recipe).
// The maths lives in food-core.js; this file only draws and asks. Writes only to `training` (food/*, food-usual/*,
// foods/*, recipe-macros/*, settings.food). Reads Larder recipes but never writes to the shared Larder.
import { esc } from "./ui.js";
import { today, addDays, parse } from "./dates.js";
import { supabase, currentUser } from "./sync.js";
import * as F from "./food-core.js";

const MEAL_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };
const UNIT = { kcal: "kcal", protein: "g", carbs: "g", fat: "g" };
const NAME = { kcal: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat" };
const n0 = (x) => Math.round(Number(x) || 0).toLocaleString("en-GB");
const uid = () => (crypto.randomUUID?.() || String(Math.random()).slice(2)).replace(/-/g, "").slice(0, 10);
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? "breakfast" : h < 16 ? "lunch" : h < 21 ? "dinner" : "snack"; };
const dayWords = (d) => d === today() ? "Today" : d === addDays(today(), -1) ? "Yesterday"
  : parse(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
const portionWords = (p) => ({ 0.25: "¼", 0.5: "½", 0.75: "¾", 1.5: "1½", 2: "2", 1.25: "1¼", 1.75: "1¾" }[p] || String(p));

/** Wire the food log into the page. `ctx`: { store, larder, $, openSheet(html), closeSheet(), workoutsOn(date), show(tab) }. */
export function foodRoom(ctx) {
  const { store, $ } = ctx;
  let viewDay = today();
  let stopCam = null;

  // ---------- data ----------
  const foodSettings = () => (store.get("settings") || {}).food || {};
  const dayRow = (d) => store.get(`food/${d}`) || { date: d, entries: [] };
  const entriesOn = (d) => dayRow(d).entries || [];
  const usualRows = () => store.list("food-usual/").map((x) => ({ id: x.key.slice(11), ...x.value }));
  const recipes = () => (ctx.larder?.list("recipes/") || []).map((x) => ({ id: x.key.slice(8), ...x.value })).filter((r) => r?.title);
  const macrosOf = (id) => store.get(`recipe-macros/${id}`) || null;

  function addEntries(date, list, usual) {
    const at = new Date().toISOString();
    const rows = list.map((e) => ({ id: uid(), at, meal: e.meal || mealNow(), name: e.name, qty: e.qty ?? null, unit: e.unit || "",
      portion: e.portion ?? 1, kcal: Math.round(e.kcal || 0), protein: Math.round(e.protein || 0), carbs: Math.round(e.carbs || 0),
      fat: Math.round(e.fat || 0), source: e.source || "manual", ref: e.ref ?? null, soft: !!e.soft, ...(e.from ? { from: e.from } : {}) }));
    store.set(`food/${date}`, { date, entries: [...entriesOn(date), ...rows] });
    if (usual) {
      const map = Object.fromEntries(usualRows().map((r) => [r.id, r]));
      const { id, row } = F.bumpUsual(map, usual);
      store.set(`food-usual/${id}`, row);
    }
    return rows;
  }
  function saveEntry(date, id, patch) {
    store.set(`food/${date}`, { date, entries: entriesOn(date).map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  }
  function removeEntry(date, id) {
    const left = entriesOn(date).filter((e) => e.id !== id);
    if (left.length) store.set(`food/${date}`, { date, entries: left }); else store.remove(`food/${date}`);
  }

  async function ai(action, body) {
    if (!navigator.onLine) throw new Error("You're offline. Alfred needs a connection for this.");
    if (!(await currentUser().catch(() => null))) throw new Error("Sign in first (tap the status pill at the bottom).");
    const { data, error } = await supabase.functions.invoke("larder-ai", { body: { action, ...body } });
    if (error) {
      let msg = "Alfred couldn't be reached. Try again in a moment.";
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep the plain message */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function photoPayload(file, longEdge = 1400) {
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) throw new Error("That photo wouldn't open.");
    const k = Math.min(1, longEdge / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return { image: c.toDataURL("image/jpeg", 0.82).split(",")[1], media_type: "image/jpeg" };
  }

  // ---------- small drawings ----------
  const figs = (e) => `${n0(e.kcal)} kcal · ${n0(e.protein)} g protein`;
  const soft = (on) => (on ? `<span class="approx" title="An estimate: correct a figure to firm it up">≈</span>` : "");
  function bars(totals, t) {
    return `<div class="fbars">${F.MACROS.map((k) => {
      const pct = t?.[k] ? Math.min(100, Math.round((totals[k] / t[k]) * 100)) : 0;
      return `<div class="fbar"><span>${NAME[k]}</span><span class="ftrack"><span style="width:${pct}%"></span></span>
        <span class="fv">${n0(totals[k])}${t?.[k] ? ` of ${n0(t[k])}` : ""} ${UNIT[k]}</span></div>`;
    }).join("")}</div>`;
  }
  function weekStrip() {
    const rows = F.weekRows(dayRow, foodSettings(), today(), addDays);
    const top = Math.max(1, ...rows.map((r) => Math.max(r.kcal || 0, r.target || 0)));
    return `<div class="fweek" role="group" aria-label="Calories eaten each day this past week. Tap a day to see or change it.">${rows.map((r) => {
      const h = r.kcal == null ? 0 : Math.max(4, Math.round((r.kcal / top) * 100));
      const line = r.target ? Math.round((r.target / top) * 100) : null;
      return `<button class="fday${r.date === today() ? " today" : ""}" type="button" data-food-goto="${r.date}" title="${dayWords(r.date)}: ${r.kcal == null ? "not logged" : `${n0(r.kcal)} kcal${r.target ? ` of ${n0(r.target)}` : ""}`}">
        <span class="fcol">${line != null ? `<i style="bottom:${line}%"></i>` : ""}${r.kcal == null ? "" : `<b style="height:${h}%"></b>`}</span>
        <span class="d">${parse(r.date).toLocaleDateString("en-GB", { weekday: "narrow" })}</span>
        <span class="k">${r.kcal == null ? "–" : `${r.soft ? "≈" : ""}${n0(r.kcal)}`}</span></button>`;
    }).join("")}</div>`;
  }

  // ---------- Today tab ----------
  function renderToday() {
    const d = today();
    const t = F.targetsOn(foodSettings(), d);
    const tot = F.dayTotals(entriesOn(d));
    const l = F.left(tot, t);
    const fits = F.recipesThatFit(recipes(), macrosOf, l);
    const ws = ctx.workoutsOn(d);
    $("today-food").innerHTML = `
      <div class="head"><h2>Food today</h2><button class="btn solid" type="button" data-food-add>Add food</button></div>
      <div class="fbig">${tot.soft ? "≈" : ""}${n0(tot.kcal)}<small>${t ? ` of ${n0(t.kcal)} kcal` : " kcal"}</small></div>
      ${t ? bars(tot, t) : `<p class="empty">Set your daily targets and this shows what's left. <button class="btn quiet" type="button" data-food-targets>Set targets</button></p>`}
      ${l ? `<p class="voice">${esc(F.leftWords(l))}.${tot.soft ? ` ${tot.soft} ${tot.soft === 1 ? "entry is an estimate" : "entries are estimates"}.` : ""}</p>` : ""}
      ${fits.length ? `<div class="fits"><span class="label">One portion fits from the Larder</span>
        ${fits.map(({ r, m }) => `<button class="fit" type="button" data-recipe-log="${esc(r.id)}"><span>${esc(r.title)}</span>
          <span class="muted">${m.soft ? "≈" : ""}${n0(m.kcal)} kcal · ${n0(m.protein)} g protein</span></button>`).join("")}</div>` : ""}
      <span class="label">The last seven days · tap one to change it</span>${weekStrip()}`;
    $("today-train").innerHTML = `<div class="head"><h2>Training today</h2></div>
      ${ws.length ? `<ul class="list">${ws.map((w) => `<li><span class="txt"><span class="ttl">${esc(w.title)}</span>
        <span class="muted">${esc(w.instructor || "")}${w.minutes ? ` · ${w.minutes} min` : ""}</span></span></li>`).join("")}</ul>`
        : `<p class="muted">No class yet today.</p>`}`;
  }

  // ---------- Food tab ----------
  function renderFood() {
    const d = viewDay;
    const es = entriesOn(d);
    const t = F.targetsOn(foodSettings(), d);
    const tot = F.dayTotals(es);
    const l = F.left(tot, t);
    const yest = entriesOn(addDays(d, -1));
    const copyMeals = F.MEALS.filter((m) => yest.some((e) => e.meal === m) && !es.some((e) => e.meal === m));
    const usual = F.usualList(usualRows(), 8);
    const rs = recipes();
    const larderOpen = !!$("tab-food").querySelector("details.larder[open]");
    $("tab-food").innerHTML = `
      <div class="head">
        <div class="row daynav"><button class="btn quiet" type="button" data-food-day="-1" aria-label="Day before">‹</button>
          <label class="daypick"><h2>${esc(dayWords(d))}</h2><input type="date" id="f-date" value="${d}" max="${today()}" aria-label="Go to a day"></label>
          <button class="btn quiet" type="button" data-food-day="1" aria-label="Day after"${d >= today() ? " disabled" : ""}>›</button></div>
        <button class="btn quiet" type="button" data-food-targets>Targets</button>
      </div>
      ${d !== today() ? `<p class="fon">Anything you add or change goes on this day. <button class="link" type="button" data-food-goto="${today()}">Back to today</button></p>` : ""}
      <p class="ftotal"><b>${tot.soft ? "≈" : ""}${n0(tot.kcal)} kcal</b> · ${n0(tot.protein)} g protein · ${n0(tot.carbs)} g carbs · ${n0(tot.fat)} g fat</p>
      ${l ? `<p class="voice">${esc(F.leftWords(l))}.</p>` : ""}
      <div class="addrow">
        <button class="btn solid" type="button" data-food-how="scan">Scan a barcode</button>
        <button class="btn" type="button" data-food-how="words">Say or snap it</button>
        <button class="btn" type="button" data-food-how="search">Search</button>
        <button class="btn" type="button" data-food-how="quick">Quick calories</button>
        <button class="btn" type="button" data-food-how="menu">Check a menu</button>
      </div>
      ${usual.length ? `<div class="usual"><span class="label">Your usual · one tap adds it</span>
        <div class="row">${usual.map((u) => `<button class="chip" type="button" data-usual="${esc(u.id)}">${u.items ? "✦ " : ""}${esc(u.name)}
          <span class="muted">${u.soft ? "≈" : ""}${n0(u.kcal)}</span></button>`).join("")}</div></div>` : ""}
      ${copyMeals.length ? `<div class="row"><span class="muted">Same as the day before:</span>${copyMeals.map((m) =>
        `<button class="chip" type="button" data-copy-meal="${m}">${MEAL_LABEL[m]}</button>`).join("")}</div>` : ""}
      ${es.length ? F.MEALS.filter((m) => es.some((e) => e.meal === m)).map((m) => {
        const me = es.filter((e) => e.meal === m);
        const mt = F.dayTotals(me);
        return `<div class="meal"><div class="head"><h3>${MEAL_LABEL[m]}</h3>
            <span class="muted">${mt.soft ? "≈" : ""}${n0(mt.kcal)} kcal${me.length > 1 ? ` · <button class="link" type="button" data-combo="${m}">Save as a combo</button>` : ""}</span></div>
          <ul class="list">${me.map((e) => {
            const f = F.figures(e);
            return `<li><button class="entry" type="button" data-entry="${esc(e.id)}"><span class="txt"><span class="ttl">${soft(e.soft)}${esc(e.name)}</span>
              <span class="muted">${[e.qty ? `${e.qty}${e.unit ? ` ${esc(e.unit)}` : ""}` : e.unit ? esc(e.unit) : "", e.portion !== 1 && e.portion != null ? `× ${portionWords(e.portion)}` : "", `${n0(f.protein)} g protein`].filter(Boolean).join(" · ")}</span></span>
              <span class="kc">${n0(f.kcal)}</span></button></li>`;
          }).join("")}</ul></div>`;
      }).join("") : `<p class="empty">Nothing logged ${d === today() ? "yet today" : "this day"}.</p>`}
      ${rs.length ? `<details class="larder"${larderOpen ? " open" : ""}><summary>Larder recipes (${rs.length})</summary>
        <p class="muted">One portion each, worked out from USDA figures where it can. Tap a recipe with figures to log a portion.</p>
        <ul class="list">${rs.slice().sort((a, b) => a.title.localeCompare(b.title)).map((r) => {
          const m = macrosOf(r.id);
          return `<li><span class="txt"><span class="ttl">${esc(r.title)}</span>
            <span class="muted">${m ? `${m.soft ? "≈" : ""}${n0(m.kcal)} kcal · ${n0(m.protein)} g protein · ${n0(m.carbs)} g carbs · ${n0(m.fat)} g fat` : `serves ${r.servings || "?"}`}</span></span>
            ${m ? `<button class="btn" type="button" data-recipe-log="${esc(r.id)}">Log a portion</button>`
              : (r.ingredients || []).length ? `<button class="btn quiet" type="button" data-recipe-work="${esc(r.id)}">Work it out</button>` : `<span class="muted">no ingredients</span>`}</li>`;
        }).join("")}</ul></details>` : ""}`;
  }

  // ---------- sheets ----------
  /** Every sheet but Targets works on the day showing in the Food tab: say which, when it isn't today. */
  const sheetHead = (title, verb = "Adding to") => `<div class="head"><h2>${esc(title)}</h2><button class="btn quiet" data-close type="button">Close</button></div>
    ${verb && viewDay !== today() ? `<p class="fon">${verb} ${esc(dayWords(viewDay).replace(/^Yesterday$/, "yesterday"))}</p>` : ""}`;
  const mealPick = (sel) => `<label class="fmeal">Meal <select id="f-meal">${F.MEALS.map((m) => `<option value="${m}"${m === sel ? " selected" : ""}>${MEAL_LABEL[m]}</option>`).join("")}</select></label>`;
  const busy = (el, on, txt) => { el.disabled = on; if (txt) el.textContent = txt; };
  const says = (msg) => { const s = document.getElementById("f-msg"); if (s) { s.textContent = msg; s.hidden = !msg; } };

  function openAdd() {
    ctx.openSheet(`${sheetHead("Add food")}
      ${mealPick(mealNow())}
      <div class="addgrid">
        <button class="btn solid" type="button" data-food-how="scan">Scan a barcode</button>
        <button class="btn" type="button" data-food-how="words">Say or snap it</button>
        <button class="btn" type="button" data-food-how="search">Search USDA</button>
        <button class="btn" type="button" data-food-how="label">Photo a label</button>
        <button class="btn" type="button" data-food-how="quick">Quick calories</button>
        <button class="btn" type="button" data-food-how="menu">Check a menu</button>
      </div>
      ${F.usualList(usualRows(), 8).length ? `<span class="label">Your usual</span><div class="row">${F.usualList(usualRows(), 8).map((u) =>
        `<button class="chip" type="button" data-usual="${esc(u.id)}">${u.items ? "✦ " : ""}${esc(u.name)} <span class="muted">${n0(u.kcal)}</span></button>`).join("")}</div>` : ""}`);
  }
  const chosenMeal = () => document.getElementById("f-meal")?.value || mealNow();

  /** Pick an amount of a food known per 100 g (USDA, Open Food Facts, a label with its grams) or only per serving.
   *  The unit list comes from the food's own portions plus cups, spoons and weight; the last unit used for a food
   *  is remembered on this device, so almond milk opens on "1 cup" next time. */
  function pickAmount(food, meal = chosenMeal()) {
    let per100 = food.per100 || null;
    let portions = [...(food.serving ? [food.serving] : []), ...(food.portions || [])];
    const perServing = food.perServing || null;
    if (!per100 && perServing && food.servingGrams > 0) {
      per100 = Object.fromEntries(F.MACROS.map((m) => [m, (perServing[m] * 100) / food.servingGrams]));
      portions = [{ label: food.servingLabel || "serving", grams: food.servingGrams }];
    }
    const memKey = `alfred:food:unit:${F.normName(food.name)}`;
    let mem = null; try { mem = JSON.parse(localStorage.getItem(memKey) || "null"); } catch { /* none */ }
    const units = per100 ? F.unitsFor(portions) : [];
    const start = (per100 && mem && units.find((u) => u.id === mem.unit)) ? mem : { unit: units[0]?.id === "p0" ? "p0" : "g", amount: units[0]?.id === "p0" ? 1 : 100 };
    ctx.openSheet(`${sheetHead(food.name)}
      ${food.note ? `<p class="muted">${esc(food.note)}</p>` : ""}
      ${!per100 ? `<p class="muted">Per serving${food.servingLabel ? ` (${esc(food.servingLabel)})` : ""}: ${figs(perServing)}.</p>
        <label class="fnum">Servings <input id="f-n" type="number" inputmode="decimal" min="0.25" step="0.25" value="1"></label>`
      : `<div class="amount"><input id="f-amt" type="number" inputmode="decimal" min="0" step="any" value="${start.amount}" aria-label="How much">
          <select id="f-unit" aria-label="Unit">${units.map((u) => `<option value="${u.id}"${u.id === start.unit ? " selected" : ""}>${esc(u.own ? `× ${u.label} (${Math.round(u.grams)} g)` : u.label)}</option>`).join("")}</select></div>
        <div class="row">${[["0.5", "½"], ["1", "1"], ["1.5", "1½"], ["2", "2"]].map(([v, l]) => `<button class="chip" type="button" data-amt="${v}">${l}</button>`).join("")}</div>
        <p class="muted" id="f-guess" hidden>A cup of this is taken as water's weight; pick grams if the packet says otherwise.</p>`}
      ${mealPick(meal)}
      <p class="ftotal" id="f-live"></p>
      <div class="row"><button class="btn solid" type="button" id="f-add">Add</button></div>`);
    const live = () => {
      if (!per100) { const k = Number($("f-n").value) || 0; return { ...Object.fromEntries(F.MACROS.map((m) => [m, perServing[m] * k])), qty: k, unit: k === 1 ? "serving" : "servings" }; }
      const u = units.find((x) => x.id === $("f-unit").value) || units.at(-1);
      const amt = Number($("f-amt").value) || 0;
      const g = amt * u.grams;
      const own1 = u.own && amt === 1; // "1 cup" rather than "1 × 1 cup"
      const unit = u.own ? (own1 ? u.label : `× ${u.label}`) : u.id;
      return { ...F.per100ToPortion(per100, g), qty: own1 ? null : Math.round(amt * 100) / 100, unit, grams: Math.round(g), guess: !!u.guess, uid: u.id, amt };
    };
    const draw = () => {
      const v = live();
      $("f-live").innerHTML = `<b>${n0(v.kcal)} kcal</b> · ${n0(v.protein)} g protein · ${n0(v.carbs)} g carbs · ${n0(v.fat)} g fat${v.grams && v.unit !== "g" ? ` <span class="muted">(${n0(v.grams)} g)</span>` : ""}`;
      const gs = document.getElementById("f-guess"); if (gs) gs.hidden = !v.guess;
    };
    $("panel").querySelectorAll("input,select").forEach((i) => i.addEventListener("input", draw));
    $("panel").querySelectorAll("[data-amt]").forEach((b) => b.addEventListener("click", () => { $("f-amt").value = b.dataset.amt; draw(); }));
    draw();
    $("f-add").addEventListener("click", () => {
      const v = live();
      if (!v.kcal && !v.protein) return;
      if (per100) try { localStorage.setItem(memKey, JSON.stringify({ unit: v.uid, amount: v.amt })); } catch { /* full */ }
      const e = { name: food.name, kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, qty: v.qty, unit: v.unit,
        source: food.source, ref: food.ref ?? null, soft: !!food.soft || !!v.guess, meal: chosenMeal() };
      addEntries(viewDay, [e], e);
      ctx.closeSheet();
    });
  }

  // Barcode: the camera reads it (Chrome's built-in BarcodeDetector), Open Food Facts names it, else a label photo.
  function openScan() {
    const can = "BarcodeDetector" in window && navigator.mediaDevices?.getUserMedia;
    ctx.openSheet(`${sheetHead("Scan a barcode")}
      ${can ? `<div class="cam"><video id="f-video" playsinline muted></video><span class="aim"></span></div>` : `<p class="muted">This browser can't read barcodes from the camera. Type the numbers under the bars instead.</p>`}
      <form class="row" id="f-codeform"><input id="f-code" inputmode="numeric" placeholder="Or type the barcode" autocomplete="off"><button class="btn" type="submit">Look up</button></form>
      <p class="muted">No barcode? <button class="link" type="button" data-food-how="label">Photo the nutrition label instead</button>.</p>
      <p class="muted" id="f-msg" hidden></p>${mealPick(mealNow())}`);
    $("f-codeform").addEventListener("submit", (e) => { e.preventDefault(); const c = $("f-code").value.replace(/\D/g, ""); if (c) lookup(c); });
    if (can) startCam();
  }
  async function startCam() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
    catch { says("The camera didn't open. Allow it in the browser, or type the barcode."); return; }
    const video = document.getElementById("f-video");
    if (!video) { stream.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = stream; await video.play().catch(() => {});
    const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    let on = true;
    stopCam = () => { on = false; stream.getTracks().forEach((t) => t.stop()); stopCam = null; };
    const tick = async () => {
      if (!on) return;
      try { const [hit] = await det.detect(video); if (hit?.rawValue) { stopCam?.(); navigator.vibrate?.(40); lookup(hit.rawValue); return; } } catch { /* next frame */ }
      setTimeout(tick, 200);
    };
    tick();
  }
  async function lookup(code) {
    stopCam?.();
    const meal = chosenMeal();
    const saved = store.get(`foods/${code}`);
    if (saved) return pickAmount({ ...saved, ref: code, source: "barcode" }, meal);
    says(`Looking up ${code}…`);
    let p = null;
    try { p = JSON.parse(localStorage.getItem(`alfred:off:${code}`) || "null"); } catch { /* not cached */ }
    if (!p) {
      try {
        const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments,serving_quantity,serving_size`);
        const j = r.ok ? await r.json() : null;
        p = j?.status === 1 ? F.fromOpenFoodFacts(j.product) : null;
        if (p) try { localStorage.setItem(`alfred:off:${code}`, JSON.stringify(p)); } catch { /* full */ }
      } catch { says("Open Food Facts didn't answer. Check the connection, or photo the label."); }
    }
    if (p) return pickAmount({ ...p, ref: code, source: "barcode" }, meal);
    openLabel(code, "Open Food Facts doesn't know this one. Photo the nutrition label and Alfred will read it, once; after that this barcode is instant.");
  }

  function openLabel(code = null, why = "") {
    ctx.openSheet(`${sheetHead("Photo a label")}
      <p class="muted">${esc(why || "Fill the frame with the nutrition facts panel. Alfred copies the figures as printed.")}</p>
      <label class="btn solid filebtn">Take the photo<input id="f-photo" type="file" accept="image/*" capture="environment" hidden></label>
      <label class="fnum">Name <input id="f-name" placeholder="What is it? (optional)"></label>
      <p class="muted" id="f-msg" hidden></p>${mealPick(mealNow())}`);
    $("f-photo").addEventListener("change", async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      const meal = chosenMeal();
      says("Reading the label…");
      try {
        const r = await ai("f_label", await photoPayload(file, 1600));
        const food = { name: $("f-name").value.trim() || r.name || "Labelled food", servingLabel: r.serving, servingGrams: r.serving_g || 0,
          perServing: { kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat }, source: "label", ref: code, at: new Date().toISOString() };
        if (code) store.set(`foods/${code}`, food);
        pickAmount({ ...food, source: code ? "barcode" : "label" }, meal);
      } catch (err) { says(err.message); }
    });
  }

  function openQuick() {
    ctx.openSheet(`${sheetHead("Quick calories")}
      <p class="muted">For when you know the figures, or near enough.</p>
      <form id="f-quick" class="qgrid">
        <label class="wide">Name <input name="name" placeholder="Quick calories"></label>
        ${F.MACROS.map((k) => `<label>${NAME[k]} (${UNIT[k]})<input name="${k}" type="number" inputmode="numeric" min="0"></label>`).join("")}
        <div class="wide">${mealPick(mealNow())}</div>
        <div class="row wide"><button class="btn solid" type="submit">Add</button></div>
      </form>`);
    $("f-quick").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const v = Object.fromEntries(F.MACROS.map((k) => [k, Number(f.get(k)) || 0]));
      if (!v.kcal) return;
      const entry = { name: String(f.get("name") || "").trim() || "Quick calories", ...v, source: "manual", meal: chosenMeal() };
      addEntries(viewDay, [entry], entry.name !== "Quick calories" ? entry : null);
      ctx.closeSheet();
    });
  }

  function openSearch() {
    ctx.openSheet(`${sheetHead("Search USDA")}
      <p class="muted">Fresh and whole foods: chicken breast, banana, rice. Free.</p>
      <form class="row" id="f-sform"><input id="f-q" placeholder="e.g. Greek yogurt, plain" autocomplete="off" enterkeyhint="search"><button class="btn solid" type="submit">Search</button></form>
      <p class="muted" id="f-msg" hidden></p><ul class="list" id="f-results"></ul>${mealPick(mealNow())}`);
    $("f-q").focus();
    $("f-sform").addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = $("f-q").value.trim(); if (!q) return;
      says("Searching…");
      try {
        const { foods } = await ai("f_search", { q });
        says(foods.length ? "" : "Nothing found. Try fewer words.");
        $("f-results").innerHTML = foods.map((f, i) => `<li><button class="entry" type="button" data-pick="${i}"><span class="txt"><span class="ttl">${esc(f.name)}</span>
          <span class="muted">per 100 g: ${n0(f.per100.kcal)} kcal · ${n0(f.per100.protein)} g protein</span></span></button></li>`).join("");
        $("f-results").querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
          const f = foods[Number(b.dataset.pick)];
          pickAmount({ name: f.name, per100: f.per100, portions: f.portions, source: "usda", ref: String(f.fdcId) });
        }));
      } catch (err) { says(err.message); }
    });
  }

  // Words or a photo: Claude lists the parts, USDA prices the ones it knows, one question catches the hidden oil.
  function openWords() {
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    ctx.openSheet(`${sheetHead("Say or snap it")}
      <p class="muted">"Chicken burrito bowl, no sour cream", "two eggs and toast with butter", or a photo of the plate. Estimates lean generous on purpose.</p>
      <div class="words"><textarea id="f-text" rows="3" placeholder="What did you eat?"></textarea>
        ${Rec ? `<button class="btn quiet mic" type="button" id="f-mic" aria-label="Speak it">🎙</button>` : ""}</div>
      <div class="row"><label class="btn filebtn">Add a photo<input id="f-photo" type="file" accept="image/*" capture="environment" hidden></label>
        <span class="muted" id="f-photoname"></span></div>
      ${mealPick(mealNow())}
      <div class="row"><button class="btn solid" type="button" id="f-go">Work it out</button></div>
      <p class="muted" id="f-msg" hidden></p><div id="f-review"></div>`);
    let photo = null;
    $("f-photo").addEventListener("change", async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      try { photo = await photoPayload(file); $("f-photoname").textContent = "Photo added."; } catch (err) { says(err.message); }
    });
    if (Rec) $("f-mic").addEventListener("click", () => {
      const r = new Rec(); r.lang = "en-US"; r.interimResults = false;
      $("f-mic").setAttribute("aria-pressed", "true");
      r.onresult = (ev) => { const t = ev.results[0]?.[0]?.transcript || ""; $("f-text").value = [$("f-text").value.trim(), t].filter(Boolean).join(", "); };
      r.onend = () => $("f-mic")?.setAttribute("aria-pressed", "false");
      r.onerror = () => says("The mic didn't catch that. Type it instead.");
      r.start();
    });
    $("f-go").addEventListener("click", async () => {
      const text = $("f-text").value.trim();
      if (!text && !photo) return says("Say what you ate, or add a photo.");
      busy($("f-go"), true, "Working it out…"); says("");
      try {
        const res = await ai("f_words", { text, ...(photo || {}) });
        review(res.items || [], res.question, text);
      } catch (err) { says(err.message); }
      busy($("f-go"), false, "Work it out again");
    });
  }
  function review(items, question, text) {
    const draw = () => {
      const t = F.dayTotals(items);
      $("f-review").innerHTML = `
        ${question?.ask && question.options?.length ? `<div class="note"><span>${esc(question.ask)}</span><div class="row">${question.options.map((o, i) =>
          `<button class="chip" type="button" data-answer="${i}">${esc(o.label)}</button>`).join("")}</div></div>` : ""}
        <ul class="list">${items.map((it, i) => `<li><span class="txt"><span class="ttl">${soft(it.soft)}${esc(it.name)}</span>
          <span class="muted">${figs(it)} · ${{ usda: "USDA", chain: esc(it.ref || "chain"), estimate: "estimate" }[it.source] || ""}</span></span>
          <span class="row nowrap">${it.qty ? `<input class="grams" type="number" inputmode="numeric" min="1" value="${it.qty}" data-grams-of="${i}" aria-label="Grams of ${esc(it.name)}"> g` : ""}
          <button class="btn quiet" type="button" data-drop="${i}" aria-label="Remove ${esc(it.name)}">×</button></span></li>`).join("")}</ul>
        <p class="ftotal"><b>${t.soft ? "≈" : ""}${n0(t.kcal)} kcal</b> · ${n0(t.protein)} g protein · ${n0(t.carbs)} g carbs · ${n0(t.fat)} g fat</p>
        <div class="row"><button class="btn solid" type="button" id="f-addall"${items.length ? "" : " disabled"}>Add ${items.length === 1 ? "it" : `these ${items.length}`}</button></div>`;
      $("f-review").querySelectorAll("[data-answer]").forEach((b) => b.addEventListener("click", () => {
        items = F.applyAnswer(items, question.options[Number(b.dataset.answer)]); question = null; draw();
      }));
      $("f-review").querySelectorAll("[data-drop]").forEach((b) => b.addEventListener("click", () => { items.splice(Number(b.dataset.drop), 1); draw(); }));
      $("f-review").querySelectorAll("[data-grams-of]").forEach((inp) => inp.addEventListener("change", () => {
        const i = Number(inp.dataset.gramsOf), it = items[i], g = Number(inp.value);
        if (!(g > 0) || !it.qty) return;
        const k = g / it.qty;
        // USDA figures are right per gram, so a corrected weight makes them firm; an estimate stays an estimate.
        items[i] = { ...it, qty: Math.round(g), ...Object.fromEntries(F.MACROS.map((m) => [m, Math.round(it[m] * k)])), soft: it.source !== "usda" };
        draw();
      }));
      $("f-addall")?.addEventListener("click", () => {
        const meal = chosenMeal();
        const list = items.map((it) => ({ ...it, meal }));
        const name = text ? text.charAt(0).toUpperCase() + text.slice(1, 60) : list[0]?.name;
        addEntries(viewDay, list, list.length > 1 ? F.combo(name, list) : list[0]);
        ctx.closeSheet();
      });
    };
    draw();
  }

  function openMenu() {
    const t = F.targetsOn(foodSettings(), viewDay);
    const l = F.left(F.dayTotals(entriesOn(viewDay)), t);
    ctx.openSheet(`${sheetHead("Check a menu")}
      <p class="muted">${l ? `You have ${esc(F.leftWords(l))}. ` : ""}Photo the menu and Alfred picks what fits. Restaurant estimates lean generous.</p>
      <label class="btn solid filebtn">Photo the menu<input id="f-photo" type="file" accept="image/*" capture="environment" hidden></label>
      <textarea id="f-text" rows="2" placeholder="Or paste or type the dishes"></textarea>
      <div class="row"><button class="btn" type="button" id="f-go">Check these</button></div>
      ${mealPick(mealNow())}<p class="muted" id="f-msg" hidden></p><div id="f-dishes"></div>`);
    const run = async (photo) => {
      says("Reading the menu…");
      try {
        const res = await ai("f_menu", { ...(photo || {}), text: $("f-text").value.trim(), left: l || { kcal: 0, protein: 0 } });
        says("");
        $("f-dishes").innerHTML = `${res.note ? `<p class="voice">${esc(res.note)}</p>` : ""}<ul class="list">${res.dishes.map((d, i) => `<li><span class="txt">
          <span class="ttl">≈ ${esc(d.name)} ${d.fits ? `<span class="badge done">fits</span>` : ""}</span><span class="muted">${figs(d)}${d.why ? ` · ${esc(d.why)}` : ""}</span></span>
          <button class="btn" type="button" data-dish="${i}">I'll have this</button></li>`).join("")}</ul>`;
        $("f-dishes").querySelectorAll("[data-dish]").forEach((b) => b.addEventListener("click", () => {
          const d = res.dishes[Number(b.dataset.dish)];
          const e = { name: d.name, kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat, source: "estimate", soft: true, meal: chosenMeal() };
          addEntries(viewDay, [e], e);
          ctx.closeSheet();
        }));
      } catch (err) { says(err.message); }
    };
    $("f-photo").addEventListener("change", async (e) => { const f = e.target.files?.[0]; if (f) run(await photoPayload(f, 1800)); });
    $("f-go").addEventListener("click", () => { if ($("f-text").value.trim()) run(null); });
  }

  function openEntry(id) {
    const d = viewDay;
    const e = entriesOn(d).find((x) => x.id === id);
    if (!e) return;
    const steps = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
    const at = Math.max(0, steps.indexOf(e.portion ?? 1));
    ctx.openSheet(`${sheetHead(e.name, "On")}
      <p class="muted">${e.soft ? "An estimate. Correct any figure and the ≈ goes. " : ""}${e.source === "usda" ? "Figures from USDA." : e.source === "barcode" ? "Figures from the packet." : ""}</p>
      <label class="fnum">How much of it <input id="f-portion" type="range" min="0" max="${steps.length - 1}" step="1" value="${at}"> <b id="f-pw"></b></label>
      <form id="f-edit" class="qgrid">
        <label class="wide">Name <input name="name" value="${esc(e.name)}"></label>
        ${F.MACROS.map((k) => `<label>${NAME[k]} (${UNIT[k]}), whole entry<input name="${k}" type="number" inputmode="numeric" min="0" value="${e[k]}"></label>`).join("")}
        <div class="wide">${mealPick(e.meal)}</div>
        <p class="ftotal wide" id="f-live"></p>
        <div class="row wide"><button class="btn solid" type="submit">Save</button>
          <button class="btn" type="button" id="f-again">Have it again today</button>
          <button class="btn quiet" type="button" id="f-del">Remove</button></div>
      </form>`);
    const form = $("f-edit");
    const cur = () => ({ ...Object.fromEntries(F.MACROS.map((k) => [k, Number(form.elements[k].value) || 0])), portion: steps[Number($("f-portion").value)] });
    const draw = () => { const v = cur(); const f = F.figures(v); $("f-pw").textContent = `× ${portionWords(v.portion)}`;
      $("f-live").innerHTML = `Counts as <b>${n0(f.kcal)} kcal</b> · ${n0(f.protein)} g protein · ${n0(f.carbs)} g carbs · ${n0(f.fat)} g fat`; };
    form.addEventListener("input", draw); $("f-portion").addEventListener("input", draw); draw();
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = cur();
      const changed = F.MACROS.some((k) => v[k] !== e[k]);
      saveEntry(d, id, { ...v, name: form.elements.name.value.trim() || e.name, meal: chosenMeal(), soft: changed ? false : e.soft });
      ctx.closeSheet();
    });
    $("f-again").addEventListener("click", () => {
      addEntries(today(), [{ ...e, ...cur(), meal: mealNow(), source: e.source, from: d }], null);
      ctx.closeSheet();
    });
    $("f-del").addEventListener("click", () => { removeEntry(d, id); ctx.closeSheet(); });
  }

  function openTargets() {
    const t = F.targetsOn(foodSettings(), today()) || {};
    ctx.openSheet(`${sheetHead("Daily targets", null)}
      <p class="muted">Your own numbers. They apply from today; earlier days keep the targets they had.</p>
      <form id="f-targets" class="qgrid">
        ${F.MACROS.map((k) => `<label>${NAME[k]} (${UNIT[k]})<input name="${k}" type="number" inputmode="numeric" min="0" value="${t[k] ?? ""}" required></label>`).join("")}
        <div class="row wide"><button class="btn solid" type="submit">Save</button></div>
      </form>`);
    $("f-targets").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const s = store.get("settings") || {};
      store.set("settings", { ...s, food: F.setTargets(s.food, today(), Object.fromEntries(F.MACROS.map((k) => [k, f.get(k)]))) });
      ctx.closeSheet();
    });
  }

  function logUsual(id) {
    const u = usualRows().find((r) => r.id === id);
    if (!u) return;
    const meal = document.getElementById("f-meal")?.value || mealNow();
    const list = u.items ? u.items.map((i) => ({ ...i, meal, source: i.source || "repeat" })) : [{ ...u, meal, source: u.source || "repeat" }];
    addEntries(viewDay, list, u);
    ctx.closeSheet();
    ctx.toast?.(`${u.name} added${viewDay === today() ? "" : ` to ${dayWords(viewDay)}`}.`);
  }
  function copyMeal(meal) {
    const from = addDays(viewDay, -1);
    addEntries(viewDay, entriesOn(from).filter((e) => e.meal === meal).map((e) => ({ ...e, from })), null);
  }
  function saveCombo(meal) {
    const me = entriesOn(viewDay).filter((e) => e.meal === meal);
    ctx.openSheet(`${sheetHead("Save as a combo", null)}
      <p class="muted">${me.map((e) => esc(e.name)).join(", ")}: one tap in your usual list from now on.</p>
      <form class="row" id="f-cform"><input id="f-cname" value="Usual ${MEAL_LABEL[meal].toLowerCase()}" aria-label="Combo name"><button class="btn solid" type="submit">Save</button></form>`);
    $("f-cform").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const name = $("f-cname").value.trim(); if (!name) return;
      const map = Object.fromEntries(usualRows().map((r) => [r.id, r]));
      const { id, row } = F.bumpUsual(map, F.combo(name, me));
      store.set(`food-usual/${id}`, row);
      ctx.closeSheet();
      ctx.toast?.(`Saved "${name}". It's in your usual list now.`);
    });
  }
  async function workRecipe(id, btn) {
    const r = recipes().find((x) => x.id === id);
    if (!r) return;
    busy(btn, true, "Working…");
    try {
      const m = await ai("f_recipe", { title: r.title, servings: r.servings || 2, ingredients: (r.ingredients || []).map(String) });
      store.set(`recipe-macros/${id}`, { title: r.title, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat,
        servings: m.servings, soft: m.soft, estimated: m.estimated, at: new Date().toISOString() });
    } catch (err) { busy(btn, false, "Try again"); alertLine(err.message); }
  }
  const alertLine = (msg) => ctx.toast?.(msg);
  let pendingAte = null;
  async function tryAte() {
    const id = pendingAte;
    if (!id || !recipes().some((x) => x.id === id)) return;
    pendingAte = null;
    if (!macrosOf(id)) {
      ctx.toast?.("Working out the figures for one portion…");
      await workRecipe(id, document.createElement("button"));
    }
    if (macrosOf(id)) logRecipe(id);
  }
  function logRecipe(id) {
    const r = recipes().find((x) => x.id === id), m = macrosOf(id);
    if (!r || !m) return;
    pickAmount({ name: r.title, perServing: m, servingLabel: "one portion", source: "recipe", ref: id, soft: m.soft,
      note: m.soft ? `≈ Some of the ${m.estimated} ingredients USDA didn't know were estimated.` : "From USDA figures for its ingredients." });
  }

  // ---------- events ----------
  function goTo(d) { viewDay = !/^\d{4}-\d{2}-\d{2}$/.test(d || "") || d > today() ? today() : d; renderFood(); }
  document.addEventListener("change", (e) => { if (e.target.id === "f-date" && e.target.value) goTo(e.target.value); });
  document.addEventListener("click", (e) => { if (e.target.id === "f-date") try { e.target.showPicker(); } catch { /* the browser opens its own */ } });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-food-goto],[data-food-add],[data-food-targets],[data-food-how],[data-food-day],[data-usual],[data-entry],[data-copy-meal],[data-combo],[data-recipe-work],[data-recipe-log]");
    if (!b) return;
    const ds = b.dataset;
    // The Today tab always works on today, whatever day the Food tab was last left on.
    if (b.closest("#today-food") && viewDay !== today()) { viewDay = today(); renderFood(); }
    if (ds.foodGoto) { goTo(ds.foodGoto); ctx.show("food"); }
    else if ("foodAdd" in ds) openAdd();
    else if ("foodTargets" in ds) openTargets();
    else if (ds.foodHow) ({ scan: openScan, words: openWords, search: openSearch, quick: openQuick, menu: openMenu, label: () => openLabel() })[ds.foodHow]?.();
    else if (ds.foodDay) goTo(addDays(viewDay, Number(ds.foodDay)));
    else if (ds.usual) logUsual(ds.usual);
    else if (ds.entry) openEntry(ds.entry);
    else if (ds.copyMeal) copyMeal(ds.copyMeal);
    else if (ds.combo) saveCombo(ds.combo);
    else if (ds.recipeWork) workRecipe(ds.recipeWork, b);
    else if (ds.recipeLog) logRecipe(ds.recipeLog);
  });

  return {
    renderToday, renderFood, openAdd,
    onClose() { stopCam?.(); },
    /** The home-screen shortcut lands on #add-food: open the Food tab with the Add sheet up.
     *  The Larder's "I ate this" lands on #ate=<recipe id>: one portion of that recipe, figures worked out first if needed. */
    fromHash() {
      if (location.hash === "#add-food") { viewDay = today(); ctx.show("food"); openAdd(); history.replaceState(null, "", location.pathname); }
      const m = location.hash.match(/^#ate=([\w-]+)$/);
      if (m) { pendingAte = m[1]; history.replaceState(null, "", location.pathname); viewDay = today(); ctx.show("food"); tryAte(); }
    },
    /** The Larder store may still be loading when the page opens: try again when it updates. */
    tryAte,
  };
}
