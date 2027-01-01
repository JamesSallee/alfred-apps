// The one list of Alfred's rooms. Add a room here (and its icon in js/icons.js), and the Study's doors,
// the console's room bar and the account sheet's Export backup all pick it up. Also add the page to SHELL
// in sw.js and a row to the README table; `node --test` checks that neither has been forgotten.

/** In the order of the Study's doors. `store` is the app name its rows use in Supabase (app_data.app). */
export const ROOMS = [
  { id: "ledger",   store: "ledger",   href: "ledger.html",   name: "The Daily Ledger",    short: "Ledger",   desc: "Tick off today's habits and keep the balance honest." },
  { id: "focus",    store: "focus",    href: "focus.html",    name: "The Focus Room",      short: "Focus",    desc: "A timer and a soundscape for writing, piano or code." },
  { id: "larder",   store: "larder",   href: "larder.html",   name: "The Larder",          short: "Larder",   desc: "The shared grocery list, the pantry, the cookbook and dinner ideas." },
  { id: "desk",     store: "desk",     href: "desk.html",     name: "The Writing Desk",    short: "Desk",     desc: "The next post, the bank, draft links and the idea shelf." },
  { id: "training", store: "training", href: "training.html", name: "The Training Room",   short: "Training", desc: "Peloton classes, the weights you lifted, and whether they're going up." },
  { id: "todo",     store: "todo",     href: "todo.html",     name: "The Errand Book",     short: "Errands",  desc: "Everything that needs doing, when it's booked, and what's waiting." },
  { id: "podcast",  store: "podcast",  href: "podcast.html",  name: "The Recording Booth", short: "Booth",    desc: "Podcast episodes from plan to publish, the music licences, the credits and a soundboard." },
  { id: "reading",  store: "reading",  href: "reading.html",  name: "The Reading Room",    short: "Reading",  desc: "The shelf of things to read, the cabinet of curiosities, the attic, and the library of books you own." },
  { id: "clubhouse", store: "clubhouse", href: "clubhouse.html", name: "The Good Girl Clubhouse", short: "Mara", desc: "Mara's training, shared with Maggie: today's games, the walk log and how she's coming on." },
  { id: "garage",   store: "garage",   href: "garage.html",   name: "The Garage",          short: "Garage",   desc: "Both cars, shared with Maggie: the log, what's due, and keep or replace." },
  { id: "wardrobe", store: "wardrobe", href: "wardrobe.html", name: "The Wardrobe",        short: "Wardrobe", desc: "What to wear today, what still fits, the tailor and the formal kit." },
];

/** The console's room bar, busiest first. Rooms not listed here go on the end. */
export const CONSOLE_ORDER = ["ledger", "focus", "todo", "desk", "training", "larder", "podcast", "reading", "clubhouse", "garage", "wardrobe"];

/** Every app whose rows the pages keep: the rooms, the Study's own notes, the Isle of Wend's years (read-only copies),
 *  "journal" (the Writing Desk's Journal: its own private app, ciphertext only, so backups never hold it readable)
 *  and "shutdown", the retired Sunday Shutdown's app, which still holds Alfred's weekly plans (plans/<Monday>). Used for Export backup. */
export const DATA_APPS = [...ROOMS.map((r) => r.store), "study", "wend", "journal", "shutdown", "music"];

/** Where a shared room's back link goes: the owner's Study, or Maggie's Study for a household member. null until both ids are known. */
export const homeFor = (userId, ownerId) => !userId || !ownerId ? null
  : userId === ownerId ? { href: "./", label: "← Alfred's Study" } : { href: "maggie.html", label: "← Maggie's Study" };

/** The shared rooms on Maggie's Study, in order. */
export const HOUSEHOLD = ["larder", "clubhouse", "garage"];

export const room = (id) => ROOMS.find((r) => r.id === id);
