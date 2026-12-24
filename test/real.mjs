// Real screen share, real system sound: afplay is a separate Mac app, as Teams is.
import {chromium} from 'playwright'; import {mkdtempSync} from 'fs'; import {tmpdir} from 'os'; import {spawn} from 'child_process';
const ext = new URL('../ext', import.meta.url).pathname;
const ctx = await chromium.launchPersistentContext(mkdtempSync(tmpdir() + '/st-'), {executablePath: process.env.CHROME_BIN, headless: false, viewport: null, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen', '--window-size=960,780']});
const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'); const page = await ctx.newPage(); page.on('console', c => console.log('console:', c.text()));
await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('off', 'NotAllowedError')); const g = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getDisplayMedia = async o => { const s = await g(o); console.log('tracks', s.getTracks().map(t => t.kind + ':' + t.label).join(' | ')); return s; }; });
await page.goto(`chrome-extension://${sw.url().split('/')[2]}/app.html`); await page.waitForSelector('#go:enabled'); await page.click('#go'); await page.waitForTimeout(3500);
console.log('status:', await page.textContent('.meeting .say'));
if (await page.evaluate(() => document.body.classList.contains('live'))) { spawn('afplay', ['test/them.wav']); await page.waitForTimeout(19000); await page.click('#stop'); await page.waitForTimeout(3000); await page.screenshot({path: 'test/out/real.png'}); }
console.log('status:', await page.textContent('.meeting .say'), '\nlines:', await page.$$eval('#lines p', e => e.map(x => x.className + ': ' + x.textContent)));
await ctx.close();
