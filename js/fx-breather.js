// The Breather's drawings (index.html#breather; James, 11 Dec 2026): one small line drawing per kind of errand, and
// one beside a wonder from his cabinet, in the banners' standard (js/fx-banner.js) but inked for paper: a line at
// 2.2, a pale wash for solid shapes, and a single brass accent. Nothing moves (WHIMSY.md rule 1).
//
//   <svg viewBox="0 0 120 80">${BREATHER_ART[kind]}</svg>

const LINE = 'stroke="var(--ink)" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
const WASH = 'fill="var(--green-soft)"';
const BRASS = "var(--brass)";

/** The inside of an <svg viewBox="0 0 120 80">, by errand kind (plus "curio"). */
export const BREATHER_ART = {
  // A kettlebell beside a pair of trainers' laces: a quick set.
  move: `<g ${LINE}><path d="M34 34a14 14 0 1 1 28 0"/><circle cx="48" cy="50" r="19" ${WASH}/>
    <path d="M74 66h36M80 58v16M104 58v16M86 62v8M98 62v8"/><path d="M12 74h96" opacity=".45"/></g>
    <rect x="43" y="44" width="10" height="13" rx="2.5" fill="${BRASS}"/>`,
  // A sun over a low hill, a cloud passing, and a bird.
  look: `<g ${LINE}><path d="M8 70q30-26 60-8t44-6" ${WASH}/><path d="M8 70h104"/>
    <path d="M60 30h26a8 8 0 0 0 0-16a11 11 0 0 0-21-2a8 8 0 0 0-5 18z" fill="var(--paper)"/>
    <path d="M18 22q4-4 8 0q4-4 8 0"/></g><circle cx="94" cy="40" r="9" fill="${BRASS}"/>`,
  // A potted plant on a sill, with a dog's ball beside it.
  home: `<g ${LINE}><path d="M40 52h28l-4 22H44z" ${WASH}/><path d="M54 52V30M54 40q-12-2-16-14q12 0 16 14M54 34q10-4 18-16q-14 0-18 16"/>
    <path d="M10 74h100"/></g><circle cx="88" cy="67" r="7" fill="${BRASS}"/>`,
  // An ice-cream sandwich, a bite taken out of the corner.
  treat: `<g ${LINE}><path d="M30 30h52q8 0 8 8v4H22v-4q0-8 8-8z" ${WASH}/><path d="M22 54h68v4q0 8-8 8H30q-8 0-8-8z" ${WASH}/>
    <path d="M36 36h2M50 36h2M64 36h2M43 61h2M57 61h2M71 61h2"/></g>
    <path d="M22 42h68v12H22z" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.2"/><circle cx="90" cy="30" r="7" fill="var(--paper)"/>
    <path d="M34 48h44" stroke="${BRASS}" stroke-width="3" stroke-linecap="round"/>`,
  // A small cabinet with one drawer pulled out and a curio in it.
  curio: `<g ${LINE}><path d="M30 14h60v60H30z" ${WASH}/><path d="M30 34h60M30 54h60"/><path d="M24 40h72v14H24z" fill="var(--paper)"/>
    <path d="M56 24h8M56 64h8"/></g><circle cx="60" cy="47" r="4.5" fill="${BRASS}"/>`,
};
