// Sketch only (10 Dec 2026): renders room-banners.png from banner-sketches.cjs. Run: node briefs/study-polish/render-sketches.cjs
const { chromium } = require('playwright'); const {D,R}=require('./banner-sketches.cjs');
const banner=([id,name,c],dark)=>`<header class="ban" style="--c:${c}"><div class="t"><a>← Alfred's Study</a><span class="eb">Thursday 10 December</span><h1>${name}</h1></div><svg viewBox="0 0 170 108" aria-hidden="true">${D[id]}</svg></header>`;
const css=`<link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Literata:opsz,wght@7..72,400..700&family=Figtree:wght@400;600&display=swap"><style>
body{margin:0;font-family:Figtree,sans-serif}
.ban{position:relative;overflow:hidden;display:flex;align-items:flex-end;justify-content:space-between;gap:8px;background:var(--c);background-image:linear-gradient(160deg,rgba(255,255,255,.10),rgba(0,0,0,.12));border-radius:16px;padding:14px 10px 12px 18px;min-height:118px;color:#fbf3e3;box-shadow:inset 0 -3px 0 rgba(0,0,0,.12)}
.ban .t{display:flex;flex-direction:column;gap:3px;min-width:0;align-self:stretch;justify-content:flex-end}
.ban a{font-size:13px;font-weight:600;opacity:.85;margin-bottom:auto}
.ban .eb{font-size:11px;letter-spacing:.1em;text-transform:uppercase;opacity:.75}
.ban h1{font-family:Literata,serif;font-weight:650;font-size:25px;line-height:1.1;margin:0;text-wrap:balance}
.ban svg{flex:none;width:132px;height:84px}
.dark .ban{filter:brightness(.82) saturate(.9)}
</style>`;
(async()=>{const b=await chromium.launch();
const grid=`${css}<body style="background:#f3eee4;padding:16px;display:grid;grid-template-columns:repeat(3,370px);gap:16px;width:${370*3+16*4}px">`+R.map(r=>banner(r)).join('')+`<div class="dark" style="background:#17140f;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px"><div style="color:#a89e8e;font-size:13px">At night (dark mode)</div>${banner(R[2])}</div>`;
let p=await b.newPage({viewport:{width:1200,height:800},deviceScaleFactor:2});await p.setContent(grid);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
await p.screenshot({path:require('path').join(__dirname,'room-banners.png'),fullPage:true});await p.close();
await b.close();})();
