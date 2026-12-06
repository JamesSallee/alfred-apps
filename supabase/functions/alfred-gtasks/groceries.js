// Spoken shopping items -> Larder list items. Plain JS with no imports, so the edge function (Deno) and the
// tests (node --test) share it.
//
// "milk and eggs", "2 lemons, a bag of rice", "CVS toothpaste", "Groceries: oat milk" all work:
//   - a "groceries:" / "shopping list" lead-in is dropped;
//   - naming a Larder list ("CVS", "Home Depot") sends the items there, otherwise the first list (Weekly shop);
//   - commas, semicolons and "and" split items, except pairs that are one thing ("mac and cheese");
//   - a number at the front becomes the quantity, as in the Larder's own add box;
//   - the aisle comes from the Larder's remembered moves, then its built-in guess, through the household's
//     categories.
// The word lists below are copied from larder.html (AISLES, AISLE_ORDER, norm, nameKey, QTY): keep them in step.

export const AISLES = [
  ["Produce", /\b(apple|banana|lemon|lime|orange|berr|grape|melon|mango|pear|peach|plum|avocado|tomato|potato|onion|shallot|garlic|ginger|chilli|chili|pepper(?!corn)|courgette|zucchini|aubergine|eggplant|spinach|kale|lettuce|rocket|arugula|salad|cabbage|broccoli|cauliflower|carrot|celery|cucumber|mushroom|leek|pea(s|\b)|bean sprout|asparagus|squash|pumpkin|herb|coriander|cilantro|parsley|basil|mint|dill|thyme|rosemary|spring onion|scallion|pak choi|bok choy|beet|radish|corn on|fennel|sweet potato)/i],
  ["Meat & fish", /\b(chicken|beef|steak|mince|pork|bacon|ham|sausage|lamb|turkey|duck|chorizo|salmon|cod|tuna|prawn|shrimp|fish|haddock|mackerel|sardine|anchov|crab|mussel|tofu|tempeh)/i],
  ["Dairy & eggs", /\b(milk|cream|yog(h)?urt|cheese|feta|cheddar|mozzarella|parmesan|halloumi|ricotta|cottage|butter|egg|skyr|kefir|creme|crème)/i],
  ["Bakery", /\b(bread|loaf|bagel|wrap|tortilla|pitta|pita|naan|bun|roll|croissant|muffin|sourdough)/i],
  ["Frozen", /\b(frozen|ice cream|ice)/i],
  ["Drinks", /\b(coffee|tea\b|juice|water|soda|wine|beer|kombucha|squash drink)/i],
  ["Household", /\b(soap|detergent|bin bag|foil|cling|paper towel|kitchen roll|toilet|tissue|sponge|washing|dog food|treats)/i],
  ["Cupboard", /\b(rice|pasta|noodle|oat|flour|sugar|honey|oil|vinegar|sauce|soy|miso|stock|broth|tin|can|bean|chickpea|lentil|quinoa|couscous|spice|paprika|cumin|curry|harissa|pesto|mustard|ketchup|mayo|nut|seed|peanut|almond|cereal|granola|crisp|cracker|chocolate|jam|salt|pepper)/i],
];
export const AISLE_ORDER = ["Produce", "Meat & fish", "Dairy & eggs", "Bakery", "Cupboard", "Frozen", "Drinks", "Household", "Other"];
const guessAisle = (name) => (AISLES.find(([, re]) => re.test(name)) || ["Other"])[0];

export const norm = (s) => String(s).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z\s]/g, " ").split(/\s+/)
  .filter((w) => w.length > 1).map((w) => w.replace(/(oes|ies|es|s)$/, (m) => m === "ies" ? "y" : m === "oes" ? "o" : m === "es" && /(ch|sh|x|ss)es$/.test(w) ? "" : m === "s" && !/ss$/.test(w) ? "" : m));
export const nameKey = (name) => norm(String(name).replace(/\s*[×x]\s*\d+$/, "")).join(" ");

const QTY = /^((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s*[¼½¾⅓⅔⅛])?|[¼½¾⅓⅔⅛])(?:\s*-\s*\d+)?\s*(?:x\s*)?(?:(?:g|kg|ml|l|lbs?|oz|tbsp|tbs|tsp|c|cups?|box(?:es)?|bags?|packs?|packets?|tins?|cans?|jars?|bottles?|bunch(?:es)?|dozen|loaf|loaves|heads?|cloves?|pints?|quarts?|gallons?|sticks?|cartons?|pcs?|pieces?)\b\.?)?)\s+(?:of\s+)?(.+)$/i;
function splitQty(text) {
  const m = String(text).trim().match(QTY);
  return m && /[a-z]/i.test(m[2]) ? { qty: m[1].trim(), name: m[2].trim() } : { qty: "", name: String(text).trim() };
}

// Said as one thing, so "and" doesn't split them.
const PAIRS = /\b(mac(aroni)? and cheese|salt and (vinegar|pepper)|half and half|fish and chips|sour cream and onion|peanut butter and jelly|bread and butter|ham and cheese|pork and beans|rice and beans|chips and salsa|oil and vinegar|cookies and cream|sweet and sour|bangers and mash)\b/gi;
// "Shopping" alone needs "list" or a colon after it, so "Shopping for Maggie's present" stays an errand.
const LEAD = /^(?:(?:please\s+)?(?:add\s+)?)?(?:(?:my\s+)?(?:(?:groceries|grocery)(?:\s+list)?|shopping\s+list|shopping\s*(?=:)|larder)\b)\s*[:,.\-]?\s*/i;
// What Gemini or the speaker sometimes wraps round the item.
const FILLER = /^(?:(?:some|a|an|more|another|the)\s+)+/i;
const TAIL = /\s+(?:to|on|for)\s+(?:my|the)\s+(?:groceries|grocery|shopping)(?:\s+list)?$/i;

/** Does this My Tasks title start with a groceries lead-in ("Groceries: milk", "shopping list eggs")? */
export const isGroceryLine = (title) => LEAD.test(String(title).trim()) && String(title).trim().replace(LEAD, "").length > 0;

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Turn one spoken line into Larder items.
 * lists: the Larder's lists ([{ id, name }]); categories: [{ name, base }] or null; aisles: { nameKey: category }.
 * Returns [{ name, qty, list, aisle }].
 */
export function parseSpoken(text, { lists = [], categories = null, aisles = {} } = {}) {
  let s = String(text ?? "").replace(/\s+/g, " ").trim().replace(LEAD, "").replace(TAIL, "").trim();
  if (!s) return [];
  const all = lists.length ? lists : [{ id: "weekly", name: "Weekly shop" }];
  // A named list, as a whole word, anywhere in the line ("CVS toothpaste", "toothpaste from CVS").
  let list = all[0].id;
  for (const l of all.slice(1)) {
    const re = new RegExp(`(?:\\b(?:from|at|for|to|on)\\s+(?:the\\s+)?)?\\b${escape(l.name)}\\b(?:\\s+list)?\\s*[:,\\-]?`, "i");
    if (l.name && re.test(s)) { list = l.id; s = s.replace(re, " ").replace(/\s+/g, " ").trim(); break; }
  }
  // Protect the pairs, split, then put them back.
  const kept = [];
  s = s.replace(PAIRS, (m) => { kept.push(m); return `\u0000${kept.length - 1}\u0000`; });
  const parts = s.split(/\s*(?:[,;]|\s&\s|\band\b|\bplus\b)\s*/i)
    .map((p) => p.replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]).replace(FILLER, "").replace(/[.!?]+$/, "").trim())
    .filter((p) => /[a-z]/i.test(p));

  const cats = categories?.length ? categories : AISLE_ORDER.map((name) => ({ name, base: name }));
  const resolve = (a) => !a ? null : cats.find((c) => c.name === a)?.name || cats.find((c) => c.base === a)?.name || null;
  const other = cats.find((c) => c.base === "Other")?.name || "Other";

  const out = [], seen = new Set();
  for (const p of parts) {
    const { qty, name: raw } = splitQty(p);
    const name = cap(raw.slice(0, 120));
    const k = norm(name).join(" ");
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push({ name, qty, list, aisle: resolve(aisles[nameKey(name)]) || resolve(guessAisle(name)) || other });
  }
  return out;
}
