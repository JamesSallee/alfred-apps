// The only shape the WUFR sync may write: one episode's status, checked field by field. Anything else is dropped.
// Used by index.ts and tests/wufr.test.js.

export const STAGES = ["plan", "record", "edit", "publish", "out"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const day = (v) => (typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v + "T12:00Z")) ? v : null);

/** A WUFR episode from the sync -> { id, value } for podcast/episodes/<id>, or throws with a plain reason. */
export function cleanEpisode(x, now = new Date()) {
  if (!x || typeof x !== "object") throw new Error("An episode must be an object.");
  const id = str(x.id, 64);
  if (!ID.test(id)) throw new Error(`Episode id "${id}" isn't a permanent WUFR id (letters, digits, - _ .).`);
  const stage = str(x.stage, 10).toLowerCase();
  if (!STAGES.includes(stage)) throw new Error(`Episode ${id}: stage must be one of ${STAGES.join(", ")}.`);
  const number = x.number === null || x.number === undefined || x.number === "" ? null : Number(x.number);
  if (number !== null && !Number.isFinite(number)) throw new Error(`Episode ${id}: number must be a number.`);
  const songs = Array.isArray(x.songs) ? x.songs.slice(0, 40).map((s) => ({
    title: str(s?.title, 200), artist: str(s?.artist, 200), licence: str(s?.licence, 60),
    ...(str(s?.track, 40) ? { track: str(s.track, 40) } : {}),
  })).filter((s) => s.title) : [];
  const doc = str(x.doc, 500);
  return {
    id,
    value: {
      number, title: str(x.title, 200), stage,
      record: day(x.record), publish: day(x.publish), publishFirm: x.publishFirm === true,
      aired: day(x.aired), songs,
      ...(/^https:\/\/(docs|drive)\.google\.com\//.test(doc) ? { doc } : {}),
      by: "wufr", syncedAt: now.toISOString(),
    },
  };
}
