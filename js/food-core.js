// The Training Room's food log, without the page: targets, totals, what's left, the usual list and portions.
// Pure functions over plain rows (training `food/<date>`, `food-usual/<id>`, `settings.food`), so they can be tested.
// Figures are per entry as logged; `portion` (default 1) scales an entry without retyping it ("ate about half").

export const MACROS = ["kcal", "protein", "carbs", "fat"];
export const MEALS = ["breakfast", "lunch", "dinner", "snack"];

const num = (x) => (Number.isFinite(+x) ? +x : 0);
const round = (x) => Math.round(x);

/** The targets in force on a day: the latest `targets` entry whose `since` is on or before it. Old days keep old targets. */
export function targetsOn(foodSettings, date) {
  const list = (foodSettings?.targets || []).filter((t) => t?.since && t.since <= date).sort((a, b) => a.since.localeCompare(b.since));
  return list.at(-1) || null;
}

/** Add or replace the targets from a date on. Earlier entries stay, so past days are judged by their own targets. */
export function setTargets(foodSettings, since, t) {
  const keep = (foodSettings?.targets || []).filter((x) => x.since !== since);
  const row = { since, ...Object.fromEntries(MACROS.map((k) => [k, Math.max(0, round(num(t[k])))])) };
  return { ...(foodSettings || {}), targets: [...keep, row].sort((a, b) => a.since.localeCompare(b.since)) };
}

/** One entry's figures with its portion applied. */
export function figures(e) {
  const p = e?.portion == null ? 1 : num(e.portion);
  return Object.fromEntries(MACROS.map((k) => [k, num(e?.[k]) * p]));
}

/** A day's totals. `soft` counts entries that are still estimates (shown with "≈"). */
export function dayTotals(entries = []) {
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, n: 0, soft: 0 };
  for (const e of entries) {
    const f = figures(e);
    for (const k of MACROS) t[k] += f[k];
    t.n += 1;
    if (e.soft) t.soft += 1;
  }
  for (const k of MACROS) t[k] = round(t[k]);
  return t;
}

/** What's left of each target today (negative when over). Null without targets. */
export function left(totals, targets) {
  if (!targets) return null;
  return Object.fromEntries(MACROS.map((k) => [k, round(num(targets[k]) - num(totals[k]))]));
}

/** "540 kcal and 38 g protein left" / "120 kcal over": plain words, neutral either way. */
export function leftWords(l) {
  if (!l) return "";
  const kcal = l.kcal >= 0 ? `${l.kcal.toLocaleString("en-GB")} kcal` : `${(-l.kcal).toLocaleString("en-GB")} kcal over`;
  if (l.kcal < 0) return kcal;
  return l.protein > 0 ? `${kcal} and ${l.protein} g protein left` : `${kcal} left, protein done`;
}

/** The same thing logged often is the same name, ignoring case, spaces and brackets. */
export const normName = (s) => String(s || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Update the usual list after logging an entry (or a combo of entries): one row per name, counting uses. */
export function bumpUsual(usual, entry, at = Date.now()) {
  const id = normName(entry.name).replace(/ /g, "-").slice(0, 60) || "item";
  const prev = usual[id];
  const keep = { name: entry.name, source: entry.source, ref: entry.ref ?? null, soft: !!entry.soft, unit: entry.unit || "", qty: entry.qty ?? null };
  for (const k of MACROS) keep[k] = round(figures(entry)[k]);
  if (entry.items) keep.items = entry.items;
  return { id, row: { ...prev, ...keep, uses: (prev?.uses || 0) + 1, lastAt: at } };
}

/** The usual list: most used first, then most recent. Combos (meals saved as one) come first among equals. */
export function usualList(rows, n = 12) {
  return rows.slice().sort((a, b) => (b.uses || 0) - (a.uses || 0) || (b.lastAt || 0) - (a.lastAt || 0)).slice(0, n);
}

/** A combo ("Weekday breakfast") is one usual row with `items`; its figures are the items' sum. */
export function combo(name, entries) {
  const items = entries.map((e) => ({ name: e.name, qty: e.qty ?? null, unit: e.unit || "", source: e.source, ref: e.ref ?? null, soft: !!e.soft,
    ...Object.fromEntries(MACROS.map((k) => [k, round(figures(e)[k])])) }));
  const t = dayTotals(items);
  return { name, items, soft: items.some((i) => i.soft), source: "combo", kcal: t.kcal, protein: t.protein, carbs: t.carbs, fat: t.fat };
}

/** Per-100 g figures to a portion of `grams`. */
export function per100ToPortion(per100, grams) {
  const g = num(grams);
  return Object.fromEntries(MACROS.map((k) => [k, round((num(per100[k]) * g) / 100)]));
}

/** Open Food Facts product -> { name, per100, serving: { label, grams } | null }. Null when it has no calories. */
export function fromOpenFoodFacts(p) {
  if (!p) return null;
  const n = p.nutriments || {};
  const kcal100 = n["energy-kcal_100g"] ?? (n.energy_100g != null ? n.energy_100g / 4.184 : null);
  if (kcal100 == null) return null;
  const per100 = { kcal: num(kcal100), protein: num(n.proteins_100g), carbs: num(n.carbohydrates_100g), fat: num(n.fat_100g) };
  const grams = num(p.serving_quantity);
  const name = [p.brands?.split(",")[0]?.trim(), p.product_name].filter(Boolean).join(" ") || "Unnamed product";
  return { name, per100, serving: grams > 0 ? { label: p.serving_size || `${grams} g`, grams } : null };
}

/** A photo or words estimate offers one question ("cooked in oil?"); each answer adds its own figures. */
export function applyAnswer(items, option) {
  if (!option?.add) return items;
  return [...items, { name: option.add.name, qty: null, unit: "", ...Object.fromEntries(MACROS.map((k) => [k, round(num(option.add[k]))])), soft: true, source: "estimate" }];
}

/** Seven days to `today` for the week strip: eaten against that day's own target. Unlogged days are null, not zero. */
export function weekRows(foodOn, foodSettings, today, addDays) {
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i);
    const entries = foodOn(date)?.entries || [];
    const t = targetsOn(foodSettings, date);
    out.push({ date, kcal: entries.length ? dayTotals(entries).kcal : null, protein: entries.length ? dayTotals(entries).protein : null,
      target: t?.kcal ?? null, proteinTarget: t?.protein ?? null, soft: entries.filter((e) => e.soft).length });
  }
  return out;
}

/** Larder recipes that fit what's left: one portion within the calories left, most protein first. */
export function recipesThatFit(recipes, macrosOf, l, n = 3) {
  if (!l || l.kcal <= 0) return [];
  return recipes.map((r) => ({ r, m: macrosOf(r.id) })).filter((x) => x.m && x.m.kcal > 0 && x.m.kcal <= l.kcal)
    .sort((a, b) => b.m.protein - a.m.protein || a.m.kcal - b.m.kcal).slice(0, n);
}

// ---------- units ----------
// Food is priced per 100 g; people pour by the cup. A food's own portions (USDA's "1 cup", a packet's "240 ml"
// serving) give its density, so a cup of almond milk weighs what a cup of almond milk weighs. Without one, liquids
// are taken as water (1 g per ml), which is close for drinks and marked as a guess.
const ML = { cup: 240, tbsp: 15, tsp: 5, "fl oz": 29.57, ml: 1 };
const UNIT_RE = [["fl oz", /\bfl\.?\s*oz\b/i], ["cup", /\bcups?\b/i], ["tbsp", /\b(tbsp|tablespoons?)\b/i], ["tsp", /\b(tsp|teaspoons?)\b/i], ["ml", /\bml\b/i]];
function leadingQty(label) {
  const m = /^\s*(\d+)\s+(\d+)\/(\d+)|^\s*(\d+)\/(\d+)|^\s*(\d*\.?\d+)/.exec(label);
  if (!m) return 1;
  if (m[1]) return +m[1] + m[2] / m[3];
  if (m[4]) return m[4] / m[5];
  return +m[6] || 1;
}
/** Grams per ml, from the first portion that names a volume ("1 cup", "2 tbsp", "240 ml"). Null when none does. */
export function densityOf(portions = []) {
  for (const p of portions) {
    if (!(p?.grams > 0) || !p.label) continue;
    // "1 cup (240ml)": the ml in brackets is the most exact volume on a packet.
    const ml = /(\d*\.?\d+)\s*ml\b/i.exec(p.label);
    if (ml && +ml[1] > 0) return p.grams / +ml[1];
    const hit = UNIT_RE.find(([, re]) => re.test(p.label));
    if (hit) return p.grams / (leadingQty(p.label) * ML[hit[0]]);
  }
  return null;
}
/** The units a food can be logged in: its own portions first, then cups and spoons, then weight. */
export function unitsFor(portions = []) {
  const own = portions.filter((p) => p?.grams > 0).slice(0, 6).map((p, i) => ({ id: `p${i}`, label: p.label, grams: p.grams, own: true }));
  const d = densityOf(portions);
  const vol = Object.entries(ML).map(([id, ml]) => ({ id, label: id, grams: ml * (d || 1), guess: !d }));
  return [...own, ...vol, { id: "oz", label: "oz", grams: 28.35 }, { id: "g", label: "g", grams: 1 }];
}
