import {Segmenter} from './segmenter.js';
import {clean, isEcho} from './clean.js';
import * as store from './store.js';
import {stamp, when, prompt, toDocx, transcript} from './export.js';
import {drawLive, drawSaved} from './trace.js';
import {render} from './md.js';
const $ = id => document.getElementById(id);
const MODEL = new URLSearchParams(location.search).get('model') || 'moonshine-base';
let m = null, live = null, finishing = false, loaded = false, worker = null, ready = null, waiting = new Map(), seq = 0, meetings = [];

function say(text) { for (const e of document.querySelectorAll('.say')) e.textContent = text; }
let toastTimer;
function toast(text, undo) {
  $('toast').textContent = text;
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { $('toast').classList.remove('on'); undo(); }; $('toast').append(b); }
  $('toast').classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), undo ? 9000 : 4500);
}
function warn(text) { $('warn').textContent = text || ''; }
function noSound(on) { $('nosound').hidden = !on; }
const length = x => x.seconds || (x.lines.length ? x.lines.at(-1).end : 0);
function failAll(error) { for (const j of waiting.values()) j.done({error}); waiting.clear(); }
let lastReply = 0;
function modelDied(why) {
  loaded = false; failAll(why);
  if (live) stop();
  warn('The speech model stopped working. Everything written so far is saved. Close Stenna and open it again.');
}
// A model that runs out of memory can go quiet without reporting an error.
setInterval(() => { if (loaded && waiting.size && Date.now() - lastReply > 90000) modelDied('no reply'); }, 10000);
function loadModel() {
  return ready ??= new Promise((ok, no) => {
    worker = new Worker('worker.js', {type: 'module'});
    worker.onerror = e => { no(new Error(e.message)); if (loaded) modelDied(e.message); };
    worker.onmessage = ({data: d}) => {
      if (d.ready) { loaded = true; return ok(d); }
      if (d.id === undefined) return no(new Error(d.error));
      lastReply = Date.now(); const job = waiting.get(d.id); waiting.delete(d.id);
      if (job) { job.done(d); lag(); }
    };
    worker.postMessage({load: MODEL});
  });
}
function lag() {
  if (!live) return;
  const s = [...waiting.values()].reduce((n, j) => n + j.seconds, 0);
  say(s > 30 ? `Catching up on ${Math.round(s)} seconds of speech` : 'Listening');
}
function heard(who, meeting, seg) {
  const id = seq++, seconds = seg.audio.length / 16000;
  if (!waiting.size) lastReply = Date.now();
  const p = new Promise(done => loaded ? waiting.set(id, {seconds, done}) : done({error: 'model stopped'}));
  if (loaded) worker.postMessage({id, audio: seg.audio}, [seg.audio.buffer]);
  lag();
  return p.then(async d => {
    if (d.error) { console.error(d.error); return loaded && warn('Some speech could not be written up, so there is a gap in this transcript.'); }
    const line = {who, start: seg.start, end: seg.end, text: clean(d.text, seconds)};
    if (!line.text) return;
    if (who === 'You' && meeting.lines.some(l => l.who === 'Them' && isEcho(line, l))) return;
    if (who === 'Them') meeting.lines = meeting.lines.filter(l => !(l.who === 'You' && isEcho(l, line)));
    meeting.lines.push(line); meeting.lines.sort((a, b) => a.start - b.start);
    if (m === meeting) draw();
    await keep(meeting);
  });
}
const BEAT = 10; // 0.32 seconds of sound makes one loop of the pen
function moment() {
  const {You = 0, Them = 0} = live.level, v = Math.max(You, Them); live.peak = Math.max(.03, v, live.peak * .995);
  return {who: You > Them * 1.2 ? 'You' : 'Them', r: v > .003 ? .25 + .75 * Math.min(1, v / live.peak) ** 1.4 : 0};
}
function pen() { if (!live) return; const t = live.beat % BEAT / BEAT, now = moment(); drawLive($('trace'), live.ink, now, t); requestAnimationFrame(pen); }
async function keep(x) {
  try { await store.save(x); } catch (e) { console.error(e); warn('This computer would not save the meeting. Copy the transcript before you close Stenna.'); }
}
async function tap(ctx, stream, who, meeting, jobs) {
  const node = new AudioWorkletNode(ctx, 'tap');
  const seg = new Segmenter(s => jobs.push(heard(who, meeting, s)), {gate: who === 'Them' ? 0.0015 : 0.004});
  node.port.onmessage = ({data}) => {
    const r = seg.push(data); if (live) { live.level[who] = (live.level[who] || 0) + r / BEAT; if (who === 'Them' && ++live.beat % BEAT === 0) { live.ink.push(moment()); live.level = {}; if (live.ink.length > 1000) live.ink.splice(0, 500); } }
    if (r > 0.001 && live) live.heardFrom[who] = true;
  };
  ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(node);
  node.connect(ctx.destination); // outputs silence; keeps the graph running
  return seg;
}
async function start() {
  $('go').disabled = true; warn('');
  let call, mic;
  try {
    // The share picker needs the click itself, so it comes before any other waiting.
    call = await navigator.mediaDevices.getDisplayMedia({
      video: {displaySurface: 'monitor', frameRate: 1},
      audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false},
      systemAudio: 'include', windowAudio: 'system', monitorTypeSurfaces: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude'});
    if (!call.getAudioTracks().length) throw new Error('nosound');
    try { mic = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true}}); }
    catch { mic = null; }
    const ctx = new AudioContext({sampleRate: 16000});
    await ctx.audioWorklet.addModule('worklet.js');
    const meeting = {id: Date.now(), title: $('newtitle').value.trim(), notes: '', summary: '', lines: []};
    m = meeting; const jobs = [];
    live = {ctx, call, mic, jobs, heardFrom: {}, level: {}, ink: [], beat: 0, peak: .04, segs: [], t0: Date.now()};
    live.segs.push(await tap(ctx, call, 'Them', meeting, jobs));
    if (mic) live.segs.push(await tap(ctx, mic, 'You', meeting, jobs));
    call.getTracks().forEach(t => t.addEventListener('ended', () => { if (!live) return; warn('Screen sharing ended, so Stenna stopped listening. Start a new meeting to carry on.'); stop(); }));
    mic?.getAudioTracks()[0].addEventListener('ended', () => live && warn('Your microphone was disconnected. The call is still being written up, but your side is not.'));
    if (!mic) warn('Your microphone is blocked, so your side of the call will be missing.');
    await keep(meeting); await list();
    live.timer = setInterval(tick, 250);
    $('newtitle').value = ''; show(meeting); $('notes').focus(); pen();
    lag();
  } catch (e) {
    call?.getTracks().forEach(t => t.stop()); mic?.getTracks().forEach(t => t.stop());
    live = null;
    if (e.message === 'nosound') warn('No sound was shared. Press Start again, choose Entire Screen and turn on system audio.');
    else if (e.name === 'NotAllowedError') warn(/system|policy/i.test(e.message) ? 'This computer does not let the browser share its screen, so Stenna cannot hear the call.' : 'Nothing was shared, so Stenna did not start.');
    else { console.error(e); warn(`Stenna could not start: ${e.message}`); }
  }
  draw();
}
function tick() {
  if (!live) return;
  const s = (Date.now() - live.t0) / 1000;
  $('clock').textContent = stamp(s);
  if (s > 20 && !live.heardFrom.Them && !live.warned) { live.warned = true; noSound(true); }
  if (live.warned && live.heardFrom.Them) { live.warned = false; noSound(false); }
}
async function stop() {
  if (!live) return;
  const l = live, meeting = m; clearInterval(l.timer);
  l.segs.forEach(s => s.flush()); live = null; finishing = true; noSound(false); meeting.seconds = (Date.now() - l.t0) / 1000;
  [l.call, l.mic].forEach(s => s?.getTracks().forEach(t => t.stop())); l.ctx.close();
  draw(); say('Writing up the last few words');
  await Promise.allSettled(l.jobs);
  meeting.end = Date.now(); await keep(meeting); finishing = false; await list().catch(() => {});
  say(''); if (!meeting.lines.length && !$('warn').textContent) warn('No speech was picked up in this meeting.'); draw(); if (document.activeElement === document.body) $('back').focus({preventScroll: true});
}
function draw() {
  const busy = !!live || finishing, has = !!m?.lines.length;
  document.body.dataset.view = m ? 'meeting' : 'home';
  document.body.classList.toggle('live', !!live); document.body.classList.toggle('busy', busy);
  $('go').disabled = busy || !loaded; $('stop').hidden = !live; $('back').hidden = busy; $('more').hidden = busy;
  for (const id of ['ask', 'word', 'copy']) $(id).disabled = busy || !has;
  $('del').disabled = busy;
  if (!m) return;
  const pad = $('lines'), stick = pad.scrollHeight - pad.scrollTop - pad.clientHeight < 90; let last = null;
  pad.replaceChildren(...m.lines.map(l => {
    const d = document.createElement('p'), same = last && last.who === l.who && l.start - last.end < 30; last = l;
    d.className = l.who; d.dataset.t = l.start;
    if (!same) { const h = document.createElement('b'), t = document.createElement('time'); h.textContent = l.who; t.textContent = stamp(l.start); h.append(t); d.append(h); }
    d.append(Object.assign(document.createElement('span'), {textContent: l.text})); return d;
  }));
  $('quiet').hidden = has; $('quiet').textContent = busy ? 'Words appear here a few seconds after they are said.' : 'No speech was picked up.';
  if (busy && stick) pad.scrollTop = pad.scrollHeight;
  $('sum').hidden = busy || !has;
  const editing = $('sum').classList.contains('edit');
  $('ask').parentElement.hidden = editing || !!m.summary; $('summary').hidden = !editing; $('summaryView').hidden = editing || !m.summary; $('edit').hidden = editing || !m.summary; $('again').hidden = !editing;
  if (!editing) render($('summaryView'), m.summary || '');
  if (!live) { $('clock').textContent = has ? stamp(length(m)) : ''; drawSaved($('trace'), m.lines, length(m) || 1, 14, 2); }
}
function editSummary(on) { $('sum').classList.toggle('edit', on); draw(); if (on) $('summary').focus(); }
function show(x) {
  m = x; $('sum').classList.remove('edit');
  if (x) { $('title').value = x.title || ''; $('notes').value = x.notes || ''; $('summary').value = x.summary || ''; $('date').textContent = when(x.id); }
  draw(); if (x) { $('lines').scrollTop = 0; $('back').focus({preventScroll: true}); }
}
const dayName = id => { const d = new Date(id), n = new Date(), k = Math.round((new Date(n.toDateString()) - new Date(d.toDateString())) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : d.toLocaleDateString('en-GB', {weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== n.getFullYear() && {year: 'numeric'})}); };
async function list() {
  meetings = await store.all();
  const q = $('find').value.trim().toLowerCase(); let day = '';
  const hits = q ? meetings.filter(x => [x.title, x.notes, x.summary, ...x.lines.map(l => l.text)].join(' ').toLowerCase().includes(q)) : meetings;
  $('find').parentElement.hidden = !meetings.length; $('none').hidden = !!hits.length;
  $('none').textContent = q ? `Nothing found for “${$('find').value.trim()}”` : 'Your meetings will be listed here. They are kept on this computer only.';
  $('list').replaceChildren(...hits.flatMap(x => {
    const out = []; if (dayName(x.id) !== day) { day = dayName(x.id); out.push(Object.assign(document.createElement('h2'), {textContent: day})); }
    const b = document.createElement('button'), t = document.createElement('span'), s = document.createElement('small'), c = document.createElement('canvas');
    t.textContent = x.title || 'Untitled meeting'; c.setAttribute('aria-hidden', 'true');
    const at = q && x.lines.find(l => l.text.toLowerCase().includes(q)), mins = Math.round(length(x) / 60);
    s.textContent = at ? `${at.who}: ${at.text}` : `${new Date(x.id).toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'})}, ${mins < 1 ? 'under a minute' : mins + ' min'}`;
    const w = document.createElement('div'); w.append(t, s); b.append(w, c); b.dataset.id = x.id;
    b.onclick = () => { if (!live && !finishing) { show(x); say(''); warn(''); } };
    out.push(b); return out;
  }));
  document.querySelectorAll('#list button').forEach(b => { const x = hits.find(h => h.id === +b.dataset.id); if (b.clientWidth) drawSaved(b.querySelector('canvas'), x.lines, length(x) || 1); });
}
for (const id of ['title', 'notes', 'summary']) $(id).addEventListener('input', () => { if (m) { m[id] = $(id).value; keep(m); } });
$('title').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('notes').focus(); } };
async function home(id) { show(null); warn(''); say(''); await list(); (document.querySelector(`#list button[data-id="${id}"]`) || $('newtitle')).focus(); }
$('go').onclick = start; $('stop').onclick = stop;
$('newtitle').onkeydown = e => { if (e.key === 'Enter' && !$('go').disabled) start(); };
$('back').onclick = () => home(m.id);
$('find').oninput = () => list();
$('tell').onclick = async () => { await navigator.clipboard.writeText("I'm using Stenna to write a transcript of this call on my computer. Tell me if you'd rather I didn't."); toast('Copied. Paste it into the meeting chat.'); };
$('copy').onclick = async () => { await navigator.clipboard.writeText(transcript(m)); $('menu').hidePopover(); toast('Transcript copied'); };
$('again').onclick = $('ask').onclick = async () => { await navigator.clipboard.writeText(prompt(m)); window.open('https://chatgpt.com/', '_blank', 'noopener'); editSummary(true); toast('Copied. Paste it into ChatGPT, then paste the answer back here.'); };
$('edit').onclick = () => editSummary(true);
$('summary').onblur = e => { if (m && document.hasFocus() && e.relatedTarget !== $('again')) editSummary(false); };
$('trace').onclick = e => {
  if (live || !m?.lines.length) return;
  const t = e.offsetX / $('trace').clientWidth * length(m), el = [...document.querySelectorAll('#lines p')].findLast(p => +p.dataset.t <= t) || document.querySelector('#lines p');
  el.scrollIntoView({block: 'center'}); el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 1200);
};
addEventListener('resize', () => { if (m) draw(); else list(); });
$('word').onclick = async () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(await toDocx(m));
  a.download = `${(m.title || 'Meeting').replace(/[^\p{L}\p{N} -]/gu, '').trim() || 'Meeting'} ${new Date(m.id).toISOString().slice(0, 10)}.docx`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('menu').hidePopover(); toast('Word document downloaded');
};
$('del').onclick = async () => {
  const gone = m; $('menu').hidePopover(); await store.remove(gone.id); await home();
  toast('Meeting deleted', async () => { await keep(gone); await list(); });
};
addEventListener('beforeunload', e => { if (live || finishing) e.preventDefault(); });
say('Getting ready'); draw();
list().then(draw).catch(() => warn('Past meetings could not be opened.'));
loadModel().then(() => { draw(); say(''); }, e => { console.error(e); say(''); warn('The speech model did not load, so Stenna cannot start. Close it and open it again.'); });
