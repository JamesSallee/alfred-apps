// How long food keeps once it's home, for the Larder's pantry dates.
// shelfLife(name) -> { where, days, type } for the first rule that matches, or null to fall back to the aisle guess.
//   where: fridge | cupboard | freezer, or null to leave it to the aisle guess (and the household's remembered moves).
//   days:  rough days until it should be used, counted from the day it comes home; null = no date (frozen, tins,
//          dry goods, condiments, unopened snacks). Rough on purpose: better a sensible nudge than a false alarm.
//   type:  the pantry group it belongs in, when the aisle guess would put it somewhere silly.
// Order matters: the first match wins, so the exceptions ("peanut butter", "bread and butter pickles",
// "white cheddar popcorn", "chicken broth", "egg noodles", "green beans") sit above the broad food words.

const R = (re, where, days, type = null) => ({ re, where, days, type });

const RULES = [
  // Frozen: no date. Anything sold frozen, whatever else its name says.
  R(/\b(frozen|ice cream|gelato|sorbet|popsicles?|ice pops?|ice lolly|nuggets|fish (fingers|sticks)|tater tots|hash browns|fries|potstickers|gyoza|dumplings|fried rice|frozen meal|pizza rolls)\b/i, "freezer", null, "Frozen"),

  // Fresh things whose names look like cupboard things.
  R(/\b(green|string|runner|french) beans\b|\bbean sprouts\b/i, "fridge", 5, "Produce"),
  R(/\b(tuna|salmon|swordfish) (steak|fillet)s?\b|\bfresh (tuna|pasta|salsa)\b|\b(ravioli|tortellini|gnocchi)\b/i, "fridge", 3),
  R(/\bcorn on the cob\b/i, "fridge", 3, "Produce"),
  R(/\b(hummus|houmous|tzatziki|guacamole|pesto|fresh salsa)\b/i, "fridge", 5),

  // Jars and condiments that live in the fridge once open: no date.
  R(/\b(pickles?|gherkins?|olives|capers|kimchi|sauerkraut|miso|mayo(nnaise)?|dressing|vinaigrette|hot sauce|sriracha|chilli crisp|chili crisp|(lemon|lime) juice|horseradish|tahini)\b/i, "fridge", null, "Sauces, oils & spices"),

  // Tins, dry goods, drinks, snacks and treats: no date.
  R(/\b(tins?|tinned|cans?|canned|tuna|sardines|anchovies|coconut milk|evaporated milk|condensed milk)\b/i, "cupboard", null, "Tins & jars"),
  R(/\b(rice|pasta|spaghetti|penne|lasagne|lasagna|noodles?|ramen|udon|soba|oats|porridge|flour|sugar|quinoa|couscous|cereal|granola|lentils|chickpeas|beans)\b/i, "cupboard", null, "Rice, pasta & grains"),
  R(/\b(stock|broth|bouillon|sauce|ketchup|mustard|vinegar|oil|honey|syrup|spices?|seasoning|extract|salt|peppercorns|paprika|cumin|cinnamon|oregano|baking (soda|powder)|yeast|cornstarch|cornflour|powder|dried)\b/i, "cupboard", null, "Sauces, oils & spices"),
  R(/\b(peanut|almond|cashew|nut|seed) butter\b|\b(jam|preserves?|marmalade|nutella|spread)\b/i, "cupboard", null, "Tins & jars"),
  R(/\b(popcorn|crisps|chips|pretzels|crackers|cookies|biscuits|candy|sweets|chocolate|marshmallows|pop-?tarts|trail mix|nuts|seeds|granola bars?|snack|tostadas|taco shells|rice cakes|dried fruit|raisins)\b/i, "cupboard", null, "Snacks & treats"),
  R(/\b(coffee|tea|cola|soda|seltzer|sparkling water|water|wine|beer|cider|spirits|whisky|whiskey|gin|vodka|rum|kombucha)\b/i, null, null, "Drinks"),

  // Bakery (above eggs, so "egg bagels" are bread).
  R(/\b(bagels?|bread|loaf|sourdough|rolls|buns|pitta|pita|naan|english muffins?)\b/i, "cupboard", 5, "Bakery"),
  R(/\b(tortillas?|wraps)\b/i, "cupboard", 14, "Bakery"),
  R(/\b(croissants?|pastries|danish|doughnuts?|donuts?|muffins?|cake)\b/i, "cupboard", 3, "Bakery"),

  // Dairy and eggs.
  R(/\beggs?\b/i, "fridge", 28, "Dairy & eggs"),
  R(/\bbutter\b(?! ?beans)|\bghee\b/i, "fridge", 60, "Dairy & eggs"),
  R(/\b(parmesan|parmigiano|pecorino|grana padano|gruy[eè]re|gouda|manchego|comt[eé]|aged|halloumi)\b/i, "fridge", 45, "Dairy & eggs"),
  R(/\b(cheddar|swiss|monterey|colby|provolone|string cheese|cheese sticks|low moisture|shredded|grated|sliced cheese)\b/i, "fridge", 21, "Dairy & eggs"),
  R(/\b(brie|camembert|ricotta|cottage|burrata|fresh mozzarella|mozzarella|feta|goat'?s? cheese|cream cheese|mascarpone)\b/i, "fridge", 7, "Dairy & eggs"),
  R(/\b(yog(h)?urt|skyr|kefir|sour cream|cr[eè]me fra[iî]che)\b/i, "fridge", 14, "Dairy & eggs"),
  R(/\bcreamer\b/i, "fridge", 14, "Dairy & eggs"),
  R(/\b(milk|cream|eggnog|buttermilk|half and half)\b/i, "fridge", 7, "Dairy & eggs"),
  R(/\bcheese\b/i, "fridge", 21, "Dairy & eggs"),

  // Meat and fish.
  R(/\b(bacon|pancetta|salami|pepperoni|chorizo|prosciutto)\b/i, "fridge", 7, "Meat & fish"),
  R(/\b(ham|turkey slices|deli|sliced turkey|cold cuts|hot dogs|smoked salmon)\b/i, "fridge", 5, "Meat & fish"),
  R(/\b(ground|mince|minced|chicken|turkey|fish|cod|salmon|haddock|shrimp|prawns|scallops|mussels|clams)\b/i, "fridge", 2, "Meat & fish"),
  R(/\b(beef|steak|pork|lamb|sausages?|veal|duck|belly)\b/i, "fridge", 3, "Meat & fish"),
  R(/\btofu\b/i, "fridge", 7, "Meat & fish"),
  R(/\btempeh\b/i, "fridge", 10, "Meat & fish"),

  // Fruit and veg.
  R(/\b(potato(es)?|sweet potato(es)?|yams?)\b/i, "cupboard", 21, "Produce"),
  R(/\b(onions?|shallots?|garlic)\b(?! (powder|salt|granules))/i, "cupboard", 30, "Produce"),
  R(/\b(butternut|squash|pumpkin)\b/i, "cupboard", 30, "Produce"),
  R(/\b(apples?|lemons?|limes?|oranges?|clementines?|satsumas?|mandarins?|grapefruit|carrots?|cabbage|beetroot|beets|parsnips?|turnips?|celeriac|ginger)\b/i, "fridge", 21, "Produce"),
  R(/\b(celery|leeks?|radish(es)?|scallions?|spring onions?|green onions?|peppers?|cucumbers?|grapes)\b/i, "fridge", 7, "Produce"),
  R(/\b(bananas?|tomato(es)?|pears?|melon|watermelon|pineapple|kiwis?|mangoes?|broccoli|cauliflower|courgettes?|zucchini|aubergines?|eggplants?|mushrooms?|kale|cabbage|brussels)\b/i, "fridge", 5, "Produce"),
  R(/\b(lettuce|salad|spinach|rocket|arugula|herbs?|basil|coriander|cilantro|parsley|mint|dill|chives|watercress)\b/i, "fridge", 5, "Produce"),
  R(/\b(berries|strawberries|raspberries|blueberries|blackberries|cherries|peaches|nectarines|plums|apricots|figs|avocados?|asparagus)\b/i, "fridge", 4, "Produce"),
];

/** The first rule that fits this name, or null. */
export function shelfLife(name) {
  const s = String(name || "").replace(/\(.*?\)/g, " ");
  const r = RULES.find((x) => x.re.test(s));
  return r ? { where: r.where, days: r.days, type: r.type } : null;
}

/** "Still good": how many more days to give something that has passed its date but isn't gone yet. */
export function moreDays(name) {
  const d = shelfLife(name)?.days;
  return d && d <= 5 ? 2 : 7;
}
