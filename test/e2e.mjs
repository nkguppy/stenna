// Loads the real extension in Chromium. Only the share picker and microphone are replaced, by known recordings.
import {chromium} from 'playwright'; import {readFileSync, mkdtempSync, mkdirSync} from 'fs'; import {tmpdir} from 'os';
const model = process.argv[2] || 'moonshine-base', ext = new URL('../ext', import.meta.url).pathname; mkdirSync('test/out', {recursive: true});
const ctx = await chromium.launchPersistentContext(mkdtempSync(tmpdir() + '/st-'), {executablePath: process.env.CHROME_BIN, headless: false, viewport: {width: 960, height: 740}, acceptDownloads: true,
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--autoplay-policy=no-user-gesture-required']});
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'); const id = sw.url().split('/')[2];
const wav = f => readFileSync(`test/${f}.wav`).toString('base64');
const page = await ctx.newPage(); const outside = [], errors = [];
ctx.on('request', r => { if (!/^(chrome-extension|blob|data):/.test(r.url())) outside.push(r.url()); });
page.on('console', c => c.type() === 'error' && errors.push(c.text())); page.on('pageerror', e => errors.push(String(e)));
await page.addInitScript(([them, you]) => {
  const play = async (b64, delay) => { const c = new AudioContext(), d = c.createMediaStreamDestination(); const s = c.createBufferSource();
    s.buffer = await c.decodeAudioData(Uint8Array.from(atob(b64), x => x.charCodeAt(0)).buffer); s.connect(d); s.start(c.currentTime + delay); return d.stream; };
  navigator.mediaDevices.getDisplayMedia = () => play(them, 0.5); navigator.mediaDevices.getUserMedia = () => play(you, 16.5);
}, [wav('them'), wav('you')]);
const t0 = Date.now(); await page.goto(`chrome-extension://${id}/app.html?model=${model}`);
await page.screenshot({path: `test/out/empty.png`});
await page.fill('#newtitle', 'Review planning'); await page.waitForSelector('#go:enabled'); await page.click('#go'); await page.fill('#notes', 'Check who owns the travel overspend'); await page.waitForTimeout(23000); await page.screenshot({path: `test/out/live-${model}.png`});
const idle = () => page.waitForFunction(() => !document.body.classList.contains('busy'), null, {timeout: 60000});
const s0 = Date.now(); await page.click('#stop'); await idle();
const finish = Date.now() - s0; await page.waitForTimeout(200); await page.screenshot({path: `test/out/done-${model}.png`});
const again = async () => { await page.click('#back'); await page.click('#go'); await page.waitForTimeout(1200); const r = await page.evaluate(() => [document.getElementById('title').value, document.getElementById('notes').value, document.querySelectorAll('#lines p').length]); await page.click('#stop'); await idle(); return r; };
const lines = await page.$$eval('#lines p', e => e.map(x => [x.className, x.querySelector('span').textContent]));
const [dl] = await Promise.all([page.waitForEvent('download'), (async () => { await page.click('#more'); await page.click('#word'); })()]); await dl.saveAs('test/out/meeting.docx');
await page.reload(); await page.waitForSelector('#list button'); await page.click('#list button'); const kept = await page.locator('#lines p').count();
const norm = s => s.toLowerCase().replace(/14th/g, 'fourteenth').replace(/\b6\b/g, 'six').replace(/%/g, ' per cent').replace(/percent/g, 'per cent').match(/[a-z']+/g) || [];
const wer = (a, b) => { const d = [...Array(b.length + 1).keys()]; a.forEach((w, i) => { let p = d[0]; d[0] = i + 1; b.forEach((v, j) => { const q = d[j + 1]; d[j + 1] = Math.min(q + 1, d[j] + 1, p + (w !== v)); p = q; }); }); return (d[b.length] / a.length * 100).toFixed(1); };
const by = w => lines.filter(l => l[0] === w).map(l => l[1]).join(' ');
console.log(JSON.stringify({model, wordErrorPct: {Them: wer(norm(readFileSync('test/them.txt', 'utf8')), norm(by('Them'))), You: wer(norm(readFileSync('test/you.txt', 'utf8')), norm(by('You')))}, msAfterStop: finish, isolated: await page.evaluate(() => crossOriginIsolated), linesAfterReload: kept, outside, errors, lines}, null, 1));
console.log('second meeting starts blank:', JSON.stringify(await again())); await ctx.close();
