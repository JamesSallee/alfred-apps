// The words and seasons behind the Study's touches (js/whimsy.js). Add a surprise or change a month's sprig here;
// no other code needs touching. Rules for what belongs here are in WHIMSY.md: short, dry, British, never guilt,
// nothing personal (this repo is public), and nothing about anyone but James.

/**
 * One line a day on the Study's front page. `icon` is a key of the drawings in js/fx-study-scene.js (ICONS).
 * `months` (1–12) limits a line to part of the year. The order cycles, so with more than 14 lines that fit a
 * month nothing comes round again within a fortnight.
 */
export const SURPRISES = [
  { icon: "fish", text: "A new fish arrived in the night. Small, orange, and very pleased with herself." },
  { icon: "note", text: "A note under the door: “The unplanned hour is still unplanned. Keep it that way.”" },
  { icon: "tea", text: "A fresh pot. Assam, for once. Don't tell the Earl Grey." },
  { icon: "book", text: "A bookmark has moved itself three chapters on. Someone's been reading." },
  { icon: "key", text: "Found: the small brass key to the cupboard in the footer. It was there all along." },
  { icon: "moth", text: "A moth spent the night by the lamp. It has been shown out, politely." },
  { icon: "pen", text: "The fountain pen has been refilled. Blue-black, as is proper." },
  { icon: "fish", text: "The fish have rearranged the pebbles. Alfred has decided not to ask." },
  { icon: "clock", text: "The study clock was a minute fast. It has been spoken to." },
  { icon: "note", text: "A note on the desk: “One good sentence counts.”" },
  { icon: "record", text: "A record left on the turntable. Something with a horn section." },
  { icon: "paw", text: "Paw prints on the rug. The culprit is asleep and unrepentant." },
  { icon: "tea", text: "A biscuit tin, newly restocked. Digestives on the left, ginger nuts on the right." },
  { icon: "book", text: "The atlas fell open at the Isle of Wend. Coincidence, surely." },
  { icon: "pen", text: "The blotter has been changed. A clean page for the day." },
  { icon: "clock", text: "The barometer says “Change”. It usually does." },
  { icon: "snow", text: "Frost on the window this morning. The tea is a touch stronger.", months: [12, 1, 2] },
  { icon: "sprig", text: "A sprig of holly on the mantel. December has been let in.", months: [12] },
  { icon: "snow", text: "Snowdrops in the window box. Early, and rather brave.", months: [1, 2] },
  { icon: "sprig", text: "The first crocus by the step. Spring is negotiating.", months: [3] },
  { icon: "sprig", text: "Daffodils on the desk. Yellow enough to count as a habit.", months: [4] },
  { icon: "sprig", text: "The window's open an inch. Bluebell weather.", months: [5] },
  { icon: "sprig", text: "A rose from the garden, in the good glass.", months: [6] },
  { icon: "sprig", text: "Lavender by the lamp. Moths disapprove.", months: [7] },
  { icon: "sprig", text: "A sunflower has taken over the corner. It is not taking questions.", months: [8] },
  { icon: "sprig", text: "An apple on the windowsill. Purely decorative, until about four.", months: [9] },
  { icon: "sprig", text: "Oak leaves on the step. Alfred has left them; they're doing no harm.", months: [10] },
  { icon: "sprig", text: "Conkers on the mantel. For luck, apparently.", months: [11] },
];

/** On a day with a Dolphins game on the calendar, this line wins. */
export const GAME_DAY = { icon: "pennant", text: "Game day. A pennant is up on the bookcase. Fins up." };

/** Each month's sprig in the Study's vase. */
export const MONTHS = [
  null,
  { sprig: "snowdrop", bloom: "#f4f6f2", stem: "#4b7a52" },   // January
  { sprig: "snowdrop", bloom: "#f4f6f2", stem: "#4b7a52" },
  { sprig: "crocus", bloom: "#8a63b8", stem: "#4b7a52" },
  { sprig: "daffodil", bloom: "#f2c230", stem: "#4b7a52" },
  { sprig: "bluebell", bloom: "#5b6fc4", stem: "#4b7a52" },
  { sprig: "rose", bloom: "#c4384a", stem: "#3f6a45" },
  { sprig: "lavender", bloom: "#9a7cc8", stem: "#5d7f5a" },
  { sprig: "sunflower", bloom: "#f0b21e", stem: "#4b7a3a" },
  { sprig: "apple", bloom: "#c8402e", stem: "#6a5236" },
  { sprig: "oak", bloom: "#b8622a", stem: "#6a5236" },
  { sprig: "oak", bloom: "#8a4a22", stem: "#6a5236" },
  { sprig: "holly", bloom: "#b3261e", stem: "#2f5646" },        // December
];

/** Days since 1 Jan 2000 for a local date, so the day's pick is the same on every device. */
const dayNumber = (d) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2000, 0, 1)) / 864e5);

/** The day's surprise: a game-day line if there's a game, else the next line that fits the month. */
export function pickSurprise(date = new Date(), { gameDay = false } = {}) {
  if (gameDay) return GAME_DAY;
  const m = date.getMonth() + 1;
  const fits = SURPRISES.filter((s) => !s.months || s.months.includes(m));
  return fits[dayNumber(date) % fits.length];
}

/** Whether a calendar day ({ events: [{ title }] }) has a Dolphins game. All Dolphins games are James's. */
export const isGameDay = (calDoc) => !!calDoc?.events?.some((e) => /\bdolphins\b/i.test(e.title || ""));

/** The Garage's opening line (shared with the household: general, never a score). Picked by what's waiting. */
export const GARAGE_LINES = {
  empty: "Two cars, no history yet. Start with what the odometers say.",
  quiet: ["Both cars in good order. Nothing needs a spanner this month.", "All quiet in the Garage. The kettle's on.", "Nothing due. The tyres are pleased with themselves."],
  soon: ["One or two things coming up. No rush, just on the radar.", "A little something on the horizon. Plenty of time."],
  due: ["Something's waiting on the bench. Whenever suits.", "A job or two ready when you are. The car won't mind a weekend."],
};
/** Stamped in the service book when a car passes a round number (js/garage.js milestone). */
export const MILESTONE_LINES = {
  small: (name, miles) => `${name} passed ${miles.toLocaleString("en-US")} miles. Noted in the book.`,
  big: (name, miles) => `${name} passed ${miles.toLocaleString("en-US")} miles. A respectable innings, and still going.`,
};

/** The Journal's prompts, shown one at a time and only when James presses "Give me a prompt" (js/journal.js).
 *  Made in the page, never by an AI, so nothing he writes leaves the device. Plain questions, no homework. */
export const JOURNAL_PROMPTS = [
  "What's one thing from today you'd like to remember in a year?",
  "What made you laugh today?",
  "What took longer than it should have, and why?",
  "Who did you talk to today, and what stayed with you?",
  "What did you eat today that was worth writing down?",
  "What are you looking forward to this week?",
  "What's been on your mind that you haven't said out loud?",
  "Describe the room you're sitting in, as if to a stranger.",
  "What went better than you expected?",
  "What would you tell yourself from this morning?",
  "What did you notice on a walk or a drive today?",
  "What are you reading, watching or listening to, and is it any good?",
  "What's a small thing that went right?",
  "What would make tomorrow a good day?",
  "What did Mara get up to today?",
  "What's something you changed your mind about recently?",
  "What were you doing a year ago, as far as you can remember?",
  "What's one thing you'd do differently today?",
  "Write about the weather, and how it suited the day.",
  "What are you grateful for that you usually forget?",
];
