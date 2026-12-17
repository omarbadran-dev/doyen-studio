// Runs the site effects in Chrome set up as a slow phone (390 px wide, its
// processor four times slower) and prints frame times and long tasks for each
// one. Add "still" to run it as a visitor who asked for less motion.
// Run with: DOYEN_CHROME=/path/to/chrome npm run effects-phone [-- still]
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rolldown } from 'rolldown'

const dir = mkdtempSync(join(tmpdir(), 'doyen-effects-phone-'))
const bundle = await rolldown({ input: new URL('./effects-page.tsx', import.meta.url).pathname, transform: { define: { 'process.env.NODE_ENV': '"production"' } } })
writeFileSync(join(dir, 'app.js'), (await bundle.generate({ format: 'iife', minify: true })).output[0].code)
writeFileSync(join(dir, 'index.html'), '<!doctype html><meta name=viewport content="width=device-width"><div id=root></div><script src=app.js></script>')
const chrome = spawn(process.env.DOYEN_CHROME, ['--headless=new', '--remote-debugging-port=9333', '--no-first-run', `--user-data-dir=${join(dir, 'profile')}`, 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find((t) => t.type === 'page') } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let id = 0; const waiting = new Map()
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id) } })
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })) })
const run = async (code) => { const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log('ERR', JSON.stringify(r.result.exceptionDetails).slice(0,300)); return r.result?.result?.value }
const still = process.argv[2] === 'still'
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
await send('Emulation.setCPUThrottlingRate', { rate: 4 })
if (still) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await send('Page.enable')
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__long=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>__long.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true});window.__frames=[];(function f(t){__frames.push(t);requestAnimationFrame(f)})(performance.now())` })
await send('Page.navigate', { url: `file://${join(dir, 'index.html')}` })
await sleep(2500)
const window_ = async (name, from, to) => {
  const r = await run(`(()=>{const f=__frames.filter(t=>t>=${from}&&t<=${to});const d=f.slice(1).map((t,i)=>t-f[i]);d.sort((a,b)=>a-b);const l=__long.filter(([s])=>s>=${from}&&s<=${to});return {frames:d.length,median:d[d.length>>1]||0,worst:d[d.length-1]||0,over50:d.filter(x=>x>50).length,longTasks:l.length,longest:Math.max(0,...l.map(x=>x[1]))}})()`)
  console.log(name.padEnd(28), JSON.stringify(r, (k, v) => (typeof v === 'number' ? Math.round(v) : v)))
}
const nav = await run(`(()=>{const n=performance.getEntriesByType('navigation')[0];return {load:n.loadEventEnd,dcl:n.domContentLoadedEventEnd}})()`)
console.log('load (ms)'.padEnd(28), JSON.stringify(nav, (k, v) => (typeof v === 'number' ? Math.round(v) : v)))
await window_('load + ParticleText', 0, 2400)
let t0 = await run('performance.now()')
await run(`new Promise(r=>{const y=document.getElementById('grain').getBoundingClientRect().top+scrollY-200;const s=scrollY,start=performance.now();(function f(n){const k=Math.min(1,(n-start)/1500);scrollTo(0,s+(y-s)*k);k<1?requestAnimationFrame(f):r()})(start)})`)
await sleep(1600)
let t1 = await run('performance.now()')
await window_('scroll + GrainDissolve', t0, t1)
await run(`document.getElementById('reveal').scrollIntoView({block:'center'})`)
await sleep(400)
const box = await run(`(()=>{const b=document.getElementById('reveal').getBoundingClientRect();return {x:b.left,y:b.top,w:b.width,h:b.height}})()`)
t0 = await run('performance.now()')
for (let i = 0; i <= 40; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + 20 + (box.w - 40) * (i / 40), y: box.y + box.h / 2 + 60 * Math.sin(i / 5) }); await sleep(25) }
await sleep(800)
t1 = await run('performance.now()')
await window_('CursorReveal (moving)', t0, t1)
await run(`document.getElementById('flood').scrollIntoView({block:'center'})`)
await sleep(300)
const b2 = await run(`(()=>{const b=document.getElementById('flood').getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2}})()`)
t0 = await run('performance.now()')
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: b2.x, y: b2.y, button: 'left', clickCount: 1 })
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b2.x, y: b2.y, button: 'left', clickCount: 1 })
await sleep(1500)
t1 = await run('performance.now()')
await window_('useColorFlood', t0, t1)
console.log('page changed'.padEnd(28), await run('document.title'))
ws.close(); chrome.kill()
