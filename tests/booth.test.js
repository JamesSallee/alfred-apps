// The Recording Booth's soundboard: the house pads play without error, and the board's sums. Made-up rows only.
import { fakeStore } from "./setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOUSE } from "../js/booth-sounds.js";
import { padList, firstSound, fileTrouble, fmtSecs, COLOURS } from "../js/booth-board.js";
import * as booth from "../js/booth-board.js";

/** Just enough of an AudioContext to run the recipes, noting what they schedule. */
function fakeAudio() {
  const log = { nodes: 0, latest: 0, gains: [] };
  const param = (v = 0) => {
    const p = { value: v };
    for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime", "cancelScheduledValues"]) {
      p[m] = (val, t) => {
        if (m === "exponentialRampToValueAtTime") assert.ok(val > 0, "an exponential ramp can't reach zero");
        if (Number.isFinite(t)) log.latest = Math.max(log.latest, t);
        if (p.isGain) p.peak = Math.max(p.peak || 0, val);
        return p;
      };
    }
    return p;
  };
  // A gain feeding an AudioParam is a wobble (its "gain" is in Hz), not a volume: leave it out of the loudness check.
  const node = (extra = {}) => {
    log.nodes++;
    const n = { disconnect() {}, ...extra };
    n.connect = (to) => { if (to.setValueAtTime && n.gain) n.gain.wobble = true; return to; };
    return n;
  };
  const ac = {
    currentTime: 0, sampleRate: 8000, destination: node(),
    createOscillator: () => node({ type: "sine", frequency: param(440), detune: param(), start() {}, stop(t) { log.latest = Math.max(log.latest, t); } }),
    createGain: () => { const g = param(1); g.isGain = true; log.gains.push(g); return node({ gain: g }); },
    createBiquadFilter: () => node({ type: "lowpass", frequency: param(350), Q: param(1) }),
    createBufferSource: () => node({ buffer: null, loop: false, start() {}, stop(t) { log.latest = Math.max(log.latest, t); } }),
    createBuffer: (ch, len) => { const d = new Float32Array(len); return { getChannelData: () => d }; },
  };
  log.loudest = () => Math.max(0, ...log.gains.filter((g) => !g.wobble).map((g) => g.peak || 0));
  return { ac, log };
}

test("every house pad plays, says how long it lasts, and stays within it", () => {
  assert.equal(new Set(HOUSE.map((p) => p.id)).size, HOUSE.length, "ids are unique");
  const colours = new Set(COLOURS.map(([c]) => c));
  for (const pad of HOUSE) {
    const { ac, log } = fakeAudio();
    const secs = pad.play(ac, ac.destination, 1);
    assert.ok(secs > 0.3 && secs <= 6, `${pad.id} lasts ${secs}s`);
    assert.ok(log.nodes > 1, `${pad.id} makes some sound`);
    assert.ok(log.latest <= 1 + secs + 0.1, `${pad.id} runs past its length (${log.latest - 1}s vs ${secs}s)`);
    assert.ok(log.loudest() <= 0.8, `${pad.id} is too loud (${log.loudest()})`);
    assert.ok(pad.name && colours.has(pad.colour), `${pad.id} needs a name and a known colour`);
  }
});

test("pads: house first, put-away ones left out, then the clips, oldest first", () => {
  const store = fakeStore({
    board: { hide: ["gong"] },
    "pads/b": { name: "Second", colour: "rose", created: "2026-12-02T10:00:00Z" },
    "pads/a": { name: "First", colour: "teal", created: "2026-12-01T10:00:00Z" },
  });
  const pads = padList(store);
  assert.equal(pads.length, HOUSE.length - 1 + 2);
  assert.ok(!pads.some((p) => p.id === "h:gong"));
  assert.equal(pads[0].id, "h:" + HOUSE[0].id);
  assert.deepEqual(pads.slice(-2).map((p) => p.name), ["First", "Second"]);
  assert.equal(pads.at(-1).kind, "clip");
});

test("the quiet before a clip is skipped, with a short run-up", () => {
  const rate = 1000, s = new Float32Array(2000);
  s[1500] = 0.5;
  assert.equal(firstSound(s, rate), 1.47);
  assert.equal(firstSound(new Float32Array(100), rate), 0, "all quiet: play from the start");
  const early = new Float32Array(100); early[10] = 0.2;
  assert.equal(firstSound(early, rate), 0, "never before the start");
});

test("only sound files up to 10 MB can be a pad", () => {
  assert.equal(fileTrouble({ type: "audio/mpeg", size: 2e6 }), "");
  assert.equal(fileTrouble({ type: "", size: 2e6 }), "", "an unlabelled file gets a try");
  assert.match(fileTrouble({ type: "image/png", size: 10 }), /sound/);
  assert.match(fileTrouble({ type: "audio/wav", size: 11 * 1024 * 1024 }), /10 MB/);
});

test("lengths read as seconds, then minutes", () => {
  assert.equal(fmtSecs(1.234), "1.2 s");
  assert.equal(fmtSecs(65), "1:05");
  assert.equal(fmtSecs(0), "");
});

test("the VU needle rests hard left, reads 0 VU at the reference level, and stops just past +3", () => {
  const { vuAngle, vuFace } = booth;
  assert.equal(vuAngle(0), -48);
  assert.ok(Math.abs(vuAngle(0.2) - 19.9) < 0.5, "0 VU is about +20 degrees");
  assert.equal(vuAngle(5), vuAngle(50), "pinned, not wrapped round");
  assert.ok(vuAngle(5) < 52);
  assert.ok(vuAngle(0.1) < vuAngle(0.2));
  assert.match(vuFace(), /^<svg[^>]*>.*<\/svg>$/s);
});
