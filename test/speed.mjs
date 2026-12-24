// How long each model takes for a phrase, with fewer threads standing in for a slower laptop.
import {chromium} from 'playwright'; import {readFileSync, mkdtempSync} from 'fs'; import {tmpdir} from 'os';
const ext = new URL('../ext', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext(mkdtempSync(tmpdir() + '/st-'), {executablePath: process.env.CHROME_BIN, headless: false, args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`]});
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'); const page = await ctx.newPage(); await page.goto(`chrome-extension://${sw.url().split('/')[2]}/app.html`);
for (const model of (process.argv[2] || 'whisper-base.en,moonshine-base').split(',')) console.log(model, await page.evaluate(async ([model, b]) => {
  const c = new OfflineAudioContext(1, 16000, 16000), a = (await c.decodeAudioData(Uint8Array.from(atob(b), x => x.charCodeAt(0)).buffer)).getChannelData(0);
  const w = new Worker('worker.js', {type: 'module'}), ask = m => new Promise(r => { w.onmessage = e => r(e.data); w.postMessage(m); });
  const t = performance.now(), ready = await ask({load: model}), load = Math.round(performance.now() - t), r = {load, threads: ready.threads, err: ready.error};
  for (const s of [3, 8, 15]) r[s + 's'] = Math.round((await ask({id: 1, audio: a.slice(0, s * 16000)})).ms); w.terminate(); return r;
}, [model, readFileSync('test/them.wav').toString('base64')]));
await ctx.close();
