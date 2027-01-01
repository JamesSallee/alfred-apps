#!/usr/bin/env node
// One-off: turns Spotify's Extended Streaming History (the Streaming_History_Audio_*.json files from
// spotify.com/account/privacy > Download your data) into rows for app "music" (see DATA.md), as JSON lines on
// stdout: { key, value }. Nothing is sent anywhere: whoever imports upserts the lines for the owner, then sets
// music/settings.spotifyUntil to the printed time and calls the listening function with { a: "rebuild" }.
// Songs of at least 30 seconds only; IP addresses, devices and everything else are dropped here.
//
//   node scripts/import-spotify-history.js <folder with the JSON files> [--today YYYY-MM-DD] > rows.jsonl

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSpotifyExport, byDay, summariseMonth, nyDay, KEEP_DAYS } from "../supabase/functions/listening/plays.js";

const [dir, ...rest] = process.argv.slice(2);
if (!dir) { console.error("Usage: node scripts/import-spotify-history.js <folder> [--today YYYY-MM-DD]"); process.exit(1); }
const i = rest.indexOf("--today");
const today = i >= 0 && rest[i + 1] ? rest[i + 1] : nyDay(new Date());

const files = readdirSync(dir).filter((f) => /^Streaming_History_Audio.*\.json$/i.test(f));
if (!files.length) { console.error("No Streaming_History_Audio_*.json files in that folder."); process.exit(1); }
const raw = files.flatMap((f) => JSON.parse(readFileSync(join(dir, f), "utf8")));
const plays = parseSpotifyExport(raw);
// Where the export stops: the end of its last stream. ListenBrainz supplies everything after this.
const until = raw.map((r) => r?.ts).filter(Boolean).sort().at(-1);

const at = new Date().toISOString();
const keepFrom = new Date(Date.parse(today + "T12:00:00Z") - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
const months = {};
for (const [d, list] of Object.entries(byDay(plays))) {
  (months[d.slice(0, 7)] ||= []).push(...list);
  if (d >= keepFrom) console.log(JSON.stringify({ key: `plays/${d}`, value: { date: d, plays: list, source: "spotify", at } }));
}
for (const [ym, list] of Object.entries(months)) console.log(JSON.stringify({ key: `months/${ym}`, value: { ...summariseMonth(ym, list), at } }));
console.error(`${plays.length} plays, ${Object.keys(months).length} months. spotifyUntil = ${until ? new Date(until).toISOString() : "(none)"}`);
