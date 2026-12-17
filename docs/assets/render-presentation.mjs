// Run from the repository root. Uses the existing bench Playwright installation and ffmpeg.
import { chromium } from '../../bench/node_modules/playwright/index.mjs';
import { readFile, writeFile, mkdtemp, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root=path.resolve(import.meta.dirname);
const scratch=await mkdtemp(path.join(tmpdir(),'doyen-motion-'));
const logo=(await readFile(path.join(root,'doyen-banner.png'))).toString('base64');
const browser=await chromium.launch({executablePath:process.env.DOYEN_BENCH_CHROME||'/usr/bin/chromium',args:['--no-sandbox']});
const page=await browser.newPage({viewport:{width:960,height:720},deviceScaleFactor:1});
const css=`*{box-sizing:border-box}body{margin:0;background:white;color:#211e1c;font-family:'Noto Sans',sans-serif}.panel{width:960px;overflow:hidden;padding:56px;background:#fcfaf6}h1,h2,p{margin:0}h1{font-size:59px;line-height:1.14;letter-spacing:-2px}h2{font-size:38px;line-height:1.2}p{font-size:29px;line-height:1.45}.muted{color:#665e58}.eyebrow{font-size:25px;margin-bottom:24px}.red{color:#be351c}.line{height:1px;background:#dbd3c9;margin:30px 0}.pill{display:inline-block;padding:9px 17px;border:1px solid #c9c0b5;border-radius:30px;font-size:23px}.mono{font-family:'DejaVu Sans Mono',monospace;font-size:26px}.screen{background:#242320;color:#faf7f0;border-radius:18px;padding:28px 32px;margin-top:30px}.screen p{font-size:27px}.row{display:flex;justify-content:space-between;gap:20px}.step{display:flex;gap:24px;align-items:start;margin-top:30px}.num{font-size:24px;background:#211e1c;color:#fff;flex-shrink:0;width:48px;height:48px;border-radius:50%;display:grid;place-items:center}.green{color:#b4ddc3}.screen .muted{color:#c8c1b8}.hero{padding:0;background:#fcfaf6}.hero img{display:block;width:100%}.rail{display:flex;justify-content:space-between;gap:20px;padding:30px 50px 40px}.stage{font-size:28px;position:relative;padding-top:18px}.stage:before{content:'';position:absolute;left:0;top:0;width:100%;height:3px;background:#d9d0c6}.stage:after{content:'';position:absolute;left:0;top:0;height:3px;width:calc(var(--p,0)*100%);background:#be351c}.footer{font-size:24px;margin-top:26px}`;
async function set(content){await page.setContent(`<html><meta charset="utf-8"><style>${css}</style>${content}</html>`);await page.evaluate(()=>document.fonts.ready);}
async function shot(name){
 const el=page.locator('.panel');await el.screenshot({path:path.join(root,name)});
 if(name==='doyen-hero-static.png')return;
 await page.setViewportSize({width:600,height:1000});
 const style=await page.addStyleTag({content:'.panel{width:600px;padding:32px}h1{font-size:46px}h2{font-size:30px}p{font-size:25px}.row{flex-wrap:wrap}.screen{padding:24px 20px}.screen p{font-size:22px}.mono{font-size:20px}.step{gap:16px}.eyebrow{font-size:22px}.pill{font-size:20px}'});
 await el.screenshot({path:path.join(root,name.replace('.png','-mobile.png'))});
 await style.evaluate(e=>e.remove());await page.setViewportSize({width:960,height:720});
}
await set(`<div class="panel hero"><img src="data:image/png;base64,${logo}"/><div class="rail"><div class="stage">Discover</div><div class="stage">Decide</div><div class="stage">Build</div><div class="stage">Verify</div></div></div>`);
for(let i=0;i<48;i++){
 await page.evaluate(t=>document.querySelectorAll('.stage').forEach((e,j)=>e.style.setProperty('--p',Math.min(1,Math.max(0,t*4-j)))),i/35);
 await page.locator('.panel').screenshot({path:path.join(scratch,`frame-${String(i).padStart(3,'0')}.png`)});
}
await shot('doyen-hero-static.png');
execFileSync('ffmpeg',['-y','-framerate','12','-i',path.join(scratch,'frame-%03d.png'),'-filter_complex','[0:v]split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4','-loop','-1',path.join(root,'doyen-hero.gif')],{stdio:'ignore'});
await set(`<div class="panel"><div class="row"><span class="eyebrow">The benchmark</span><span class="pill">Available today</span></div><h1>Evidence before<br>extra machinery.</h1><p class="muted" style="margin-top:20px">Seven real tasks. The same checks.<br>Different agent setups.</p><div class="screen"><div class="row"><span class="mono">doyen-bench</span><span class="muted" style="font-size:22px">Illustrative view</span></div><div class="line" style="background:#504c46"></div><p class="mono">$ npm run bench -- verify</p><div class="line" style="background:#504c46"></div><p><span class="green">No-op</span> &nbsp; Does no work score low?</p><p style="margin-top:14px"><span class="green">Reference</span> &nbsp; Does good work pass?</p></div><p class="footer muted">Quality · cost · tokens · time<br>No invented scores. No victory claims.</p></div>`);
await shot('benchmark-screen.png');
await set(`<div class="panel"><div class="row"><span class="eyebrow">The intended experience</span><span class="pill">Concept · not shipped</span></div><h1>Notice the details.<br>Keep the change small.</h1><div class="step"><span class="num">1</span><div><h2>Understand</h2><p class="muted">Read the brief and existing code.</p></div></div><div class="step"><span class="num">2</span><div><h2>Choose deliberately</h2><p class="muted">Reuse what fits. Review major choices.</p></div></div><div class="step"><span class="num">3</span><div><h2>Prove the outcome</h2><p class="muted">Try the journey, especially on a phone.</p></div></div><div class="line"></div><div class="screen" style="margin:0"><span class="mono green">Proposed optional wait message</span><p style="margin-top:20px">A moment for Gaza: may its people<br>find safety, dignity, and peace.</p></div></div>`);
await shot('workflow-screen.png');
await set(`<div class="panel" style="background:#f1f5ef"><div class="row"><span class="eyebrow">Egyptian roots. Shared humanity.</span><svg width="100" height="58" viewBox="0 0 100 60" aria-label="Palestinian flag"><path fill="#151515" d="M0 0h100v20H0z"/><path fill="white" d="M0 20h100v20H0z"/><path fill="#168252" d="M0 40h100v20H0z"/><path fill="#c63632" d="M0 0l34 30L0 60z"/></svg></div><h1>Made in Egypt.<br>In solidarity<br>with Palestine.</h1><div class="line"></div><p>For the people of Gaza —<br>dignity, safety, freedom, and hope.</p><p lang="ar" dir="rtl" style="font-family:'Noto Naskh Arabic';font-size:40px;margin-top:32px;text-align:left">اللهم احفظ أهل غزة، وآمِن خوفهم، واشفِ جرحاهم.</p><p class="muted" style="margin-top:18px;font-size:26px">O Allah, protect the people of Gaza,<br>grant them safety, and heal their wounded.</p></div>`);
await shot('solidarity-panel.png');
await browser.close();
console.log('Rendered hero GIF, static fallback and three presentation panels.');
