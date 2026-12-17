import {chromium} from '../../bench/node_modules/playwright/index.mjs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const p=await b.newPage();
await p.goto(pathToFileURL(path.resolve('output/doyen-visuals/readme-review/preview.html')).href);
for(const width of [360,390,430,1280]){
 await p.setViewportSize({width,height:1000});await p.waitForTimeout(100);
 const result=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,images:[...document.images].every(i=>i.complete&&i.naturalWidth>0),mobilePanel:document.querySelector('img[src$="workflow-screen.png"]').currentSrc.includes('-mobile')}));
 console.log(JSON.stringify({width,...result}));
 if(result.overflow||!result.images)throw new Error('Layout or image failure');
 await p.screenshot({path:`output/doyen-visuals/readme-review/animated-${width}.png`,fullPage:true});
}
await p.emulateMedia({reducedMotion:'reduce'});await p.waitForTimeout(100);
const reduced=await p.locator('picture img').first().evaluate(i=>i.currentSrc.endsWith('doyen-hero-static.png'));
console.log('Reduced motion uses static banner:',reduced);
if(!reduced)throw new Error('Reduced motion fallback failed');
await b.close();
