// The Training Room's food log (private to the owner, like the Wardrobe: index.ts refuses f_* calls from household
// members). Nothing is stored here; the page shows every answer for a person to check before it is logged.
// Photos are read and dropped.
//
//   f_search  { q }                                  -> USDA FoodData Central matches, per 100 g (free: no Claude)
//   f_words   { text, image?, media_type?, left? }   -> the foods in a meal described in words and/or a photo, each with
//                                                      its grams and figures; USDA figures where USDA has the food, else
//                                                      Claude's estimate (soft). One optional question ("cooked in oil?")
//                                                      whose answers each carry their own extra item.
//   f_label   { image, media_type }                  -> a nutrition facts panel read as printed, per serving
//   f_menu    { image?, media_type?, text?, left, targets } -> the dishes on a menu that fit what's left today
//   f_recipe  { title, servings, ingredients }       -> one portion's figures for a Larder cookbook recipe
//
// Photo estimates under-count: a July 2026 test of four apps' photo features found them about a third low, mostly
// missed fat. So the prompts count cooking fat and sauces as their own items, and lean to the generous portion.
// Secret: USDA_API_KEY (free, fdc.nal.usda.gov). Without it, figures fall back to Claude's estimate, marked soft.

type Usage = { input: number; output: number; searches: number };
type Result = { result: Record<string, unknown>; usage?: Usage };
type Handler = (b: Record<string, unknown>, guard: () => void) => Promise<Result>;
type Tools = {
  // deno-lint-ignore no-explicit-any
  ask: (p: { content: any; schema?: Record<string, unknown>; tools?: any[]; effort?: "low" | "medium" | "high"; system?: string; maxTokens?: number }) =>
    Promise<{ text: string; usage: Usage }>;
  // deno-lint-ignore no-explicit-any
  parseJson: (t: string) => any;
  photoOf: (b: Record<string, unknown>) => { data: string; media: "image/jpeg" | "image/png" | "image/webp" | "image/gif" };
  fail: (status: number, msg: string) => Error;
};

const str = { type: "string" };
const num = { type: "number" };
const bool = { type: "boolean" };
const obj = (properties: Record<string, unknown>) =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items: unknown) => ({ type: "array", items });
const clip = (x: unknown, n: number) => String(x ?? "").slice(0, n);
const r0 = (x: unknown) => Math.max(0, Math.round(Number(x) || 0));

const SYSTEM = `You are a careful nutrition assistant keeping one man's food log. Use British spelling, but US food
names and portions. Be realistic rather than flattering: people under-count, and photo estimates are known to come
out about a third low, mostly by missing fat. So:
- List cooking oil, butter, dressings, sauces, cheese and sugary drinks as their own items whenever they are likely.
- When a portion is unclear, assume a typical restaurant or home portion for an adult man, not a diet portion.
- Never invent precision: grams are your best estimate of the edible amount.`;

const MACRO = { kcal: num, protein: num, carbs: num, fat: num };
const ITEM = obj({
  name: str,            // everyday name, e.g. "Grilled chicken breast"
  grams: num,           // edible amount eaten
  usda_query: str,      // a USDA FoodData Central search for a whole or generic food ("chicken breast, grilled"), or "" for branded or chain food
  chain: str,           // the restaurant chain or brand when the entry names one, else ""
  qty_given: bool,      // true when he said how much ("2 eggs", "a 12 oz steak")
  ...MACRO,             // your own estimate for this amount
});

// ---------- USDA ----------

type Per100 = { kcal: number; protein: number; carbs: number; fat: number };
// deno-lint-ignore no-explicit-any
function per100Of(food: any): Per100 | null {
  // deno-lint-ignore no-explicit-any
  const ns: any[] = food?.foodNutrients || [];
  const v = (...ids: number[]) => {
    for (const id of ids) {
      const n = ns.find((x) => (x.nutrientId ?? x.nutrient?.id) === id && (x.unitName ?? x.nutrient?.unitName ?? "KCAL") !== "kJ");
      const val = n?.value ?? n?.amount;
      if (val != null && Number.isFinite(+val)) return +val;
    }
    return null;
  };
  const kcal = v(1008, 2047, 2048);
  if (kcal == null) return null;
  return { kcal, protein: v(1003) ?? 0, carbs: v(1005) ?? 0, fat: v(1004) ?? 0 };
}

async function usdaSearch(query: string, n = 5) {
  const key = Deno.env.get("USDA_API_KEY");
  if (!key || !query.trim()) return [];
  const u = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  u.searchParams.set("api_key", key);
  u.searchParams.set("query", query.slice(0, 120));
  u.searchParams.set("pageSize", String(n));
  u.searchParams.set("dataType", "Survey (FNDDS),Foundation,SR Legacy");
  try {
    const res = await fetch(u, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const j = await res.json();
    // deno-lint-ignore no-explicit-any
    return (j.foods || []).map((f: any) => {
      const per100 = per100Of(f);
      if (!per100) return null;
      // deno-lint-ignore no-explicit-any
      const portions = (f.foodMeasures || []).filter((m: any) => m.gramWeight > 0 && m.disseminationText)
        // deno-lint-ignore no-explicit-any
        .slice(0, 6).map((m: any) => ({ label: clip(m.disseminationText, 60), grams: Math.round(m.gramWeight) }));
      return { fdcId: f.fdcId, name: clip(f.description, 120), per100, portions };
    }).filter(Boolean);
  } catch { return []; }
}

const scale = (p: Per100, g: number) => ({ kcal: r0((p.kcal * g) / 100), protein: r0((p.protein * g) / 100), carbs: r0((p.carbs * g) / 100), fat: r0((p.fat * g) / 100) });

/** Claude's items -> logged entries: USDA figures for the grams where USDA has the food, else Claude's own (soft). */
// deno-lint-ignore no-explicit-any
async function withUsda(items: any[], photo: boolean) {
  return await Promise.all(items.slice(0, 12).map(async (it) => {
    const grams = r0(it.grams);
    const own = { kcal: r0(it.kcal), protein: r0(it.protein), carbs: r0(it.carbs), fat: r0(it.fat) };
    const base = { name: clip(it.name, 80), qty: grams || null, unit: grams ? "g" : "" };
    if (it.chain) return { ...base, ...own, source: "chain", ref: clip(it.chain, 80), soft: true };
    const hit = it.usda_query && grams ? (await usdaSearch(String(it.usda_query), 1))[0] : null;
    if (hit) {
      const f = scale(hit.per100, grams);
      // USDA is right per gram; the grams are still a guess unless he said how much.
      return { ...base, ...f, source: "usda", ref: String(hit.fdcId), soft: photo || !it.qty_given };
    }
    return { ...base, ...own, source: "estimate", ref: null, soft: true };
  }));
}

const QUESTION = obj({
  ask: str,             // one short question that would change the figures most, e.g. "Cooked in oil or butter?", or "" if none
  options: arr(obj({ label: str, add: obj({ name: str, ...MACRO }) })), // each answer's extra item; an answer adding nothing has zeros
});

export function foodHandlers({ ask, parseJson, photoOf, fail }: Tools): Record<string, Handler> {
  return {
    // Free: no Claude, just USDA.
    async f_search(b) {
      const q = clip(b.q, 120).trim();
      if (!q) throw fail(400, "Type a food first.");
      if (!Deno.env.get("USDA_API_KEY")) throw fail(503, "The USDA key isn't set up yet (USDA_API_KEY).");
      return { result: { foods: await usdaSearch(q, 8) } };
    },

    async f_words(b, guard) {
      const text = clip(b.text, 500).trim();
      if (!text && !b.image) throw fail(400, "Say what you ate, or add a photo.");
      guard();
      const content: unknown[] = [];
      const photo = !!b.image;
      if (photo) {
        const { data, media } = photoOf(b);
        content.push({ type: "image", source: { type: "base64", media_type: media, data } });
      }
      content.push({ type: "text", text: `${photo ? "This photo shows a meal he is eating." : ""}
${text ? `He says: "${text}"` : ""}
List each food as an item with the grams eaten and your own figures for that amount. Split mixed dishes into their
parts only when that helps accuracy (a burrito bowl: rice, chicken, beans, salsa, cheese, guacamole); a packaged or
chain item stays whole with "chain" set. Then, if one question would change the total most (usually cooking fat or a
sauce on a photo, or the portion size), ask it with two or three answers, each with the extra item it implies.
Don't ask about anything he already said.` });
      const { text: out, usage } = await ask({ system: SYSTEM, content, effort: "low", maxTokens: 4000,
        schema: obj({ items: arr(ITEM), question: QUESTION }) });
      const r = parseJson(out);
      const items = await withUsda(r.items || [], photo);
      const q = r.question?.ask ? { ask: clip(r.question.ask, 120), options: (r.question.options || []).slice(0, 3).map((o: { label: string; add: Record<string, unknown> }) => ({
        label: clip(o.label, 40), add: o.add && r0(o.add.kcal) ? { name: clip(o.add.name, 60), kcal: r0(o.add.kcal), protein: r0(o.add.protein), carbs: r0(o.add.carbs), fat: r0(o.add.fat) } : null })) } : null;
      return { result: { items, question: q }, usage };
    },

    async f_label(b, guard) {
      guard();
      const { data, media } = photoOf(b);
      const { text, usage } = await ask({ system: SYSTEM, effort: "low", maxTokens: 1500,
        content: [
          { type: "image", source: { type: "base64", media_type: media, data } },
          { type: "text", text: `Read this nutrition facts label exactly as printed, per serving. If it isn't a nutrition label, found=false.
"name" is the product's name if the photo shows it, else "". "serving" is the serving size as printed ("2/3 cup (55g)"),
"serving_g" its grams if printed, else 0. Copy numbers; never estimate.` },
        ],
        schema: obj({ found: bool, name: str, serving: str, serving_g: num, ...MACRO }) });
      const r = parseJson(text);
      if (!r.found) throw fail(422, "That doesn't look like a nutrition label. Try again with the panel filling the frame.");
      return { result: { name: clip(r.name, 80), serving: clip(r.serving, 60), serving_g: r0(r.serving_g),
        kcal: r0(r.kcal), protein: r0(r.protein), carbs: r0(r.carbs), fat: r0(r.fat) }, usage };
    },

    async f_menu(b, guard) {
      if (!b.image && !clip(b.text, 10)) throw fail(400, "Add a photo of the menu.");
      guard();
      const content: unknown[] = [];
      if (b.image) {
        const { data, media } = photoOf(b);
        content.push({ type: "image", source: { type: "base64", media_type: media, data } });
      }
      // deno-lint-ignore no-explicit-any
      const l = (b.left || {}) as any;
      content.push({ type: "text", text: `${clip(b.text, 2000)}
He has about ${r0(l.kcal)} kcal and ${r0(l.protein)} g protein left today.
Estimate each main dish on this menu as it would arrive (restaurant portions run large and come with butter, oil and
sauce; lean generous). Then pick the two or three dishes that best fit what he has left, favouring protein, and say
in "note" one plain sentence of advice ("ask for the dressing on the side" is the kind of thing). "fits" is true when
the dish is within his calories left. List at most 8 dishes, best fits first.` });
      const { text, usage } = await ask({ system: SYSTEM, content, effort: "low", maxTokens: 3000,
        schema: obj({ note: str, dishes: arr(obj({ name: str, fits: bool, why: str, ...MACRO })) }) });
      const r = parseJson(text);
      r.dishes = (r.dishes || []).slice(0, 8).map((d: Record<string, unknown>) => ({ name: clip(d.name, 80), fits: d.fits === true, why: clip(d.why, 140),
        kcal: r0(d.kcal), protein: r0(d.protein), carbs: r0(d.carbs), fat: r0(d.fat), soft: true }));
      r.note = clip(r.note, 200);
      return { result: r, usage };
    },

    async f_recipe(b, guard) {
      const ingredients = (Array.isArray(b.ingredients) ? b.ingredients : []).slice(0, 40).map((x) => clip(x, 160)).filter(Boolean);
      if (!ingredients.length) throw fail(400, "That recipe has no ingredients to work from.");
      const servings = Math.max(1, r0(b.servings) || 2);
      guard();
      const { text, usage } = await ask({ system: SYSTEM, effort: "low", maxTokens: 4000,
        content: `Recipe: ${clip(b.title, 120)} (serves ${servings}).
Ingredients:
${ingredients.join("\n")}

Give each ingredient as an item with the grams used in the whole recipe (convert cups, spoons and "1 onion" to grams)
and your own figures for that amount. Skip water, salt and pepper. Use usda_query for whole and generic foods.`,
        schema: obj({ items: arr(ITEM) }) });
      const r = parseJson(text);
      // deno-lint-ignore no-explicit-any
      const items: any[] = await withUsda((r.items || []).map((i: Record<string, unknown>) => ({ ...i, qty_given: true })), false);
      const sum = (k: string) => r0(items.reduce((a, i) => a + (Number(i[k]) || 0), 0) / servings);
      const estimated = items.filter((i) => i.source !== "usda").length;
      return { result: { kcal: sum("kcal"), protein: sum("protein"), carbs: sum("carbs"), fat: sum("fat"), servings,
        soft: estimated > 0, estimated, items: items.map((i) => ({ name: i.name, grams: i.qty, source: i.source })) }, usage };
    },
  };
}
