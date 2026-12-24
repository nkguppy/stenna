// The pen line. Quiet runs flat; speech writes cursive loops, taller when louder. Dark ink is You, light ink is Them.
export const INK = {You: '#1e5481', Them: '#4b93d1', none: '#a9c8e3'};
function setup(canvas) {
  const d = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h); c.lineCap = c.lineJoin = 'round';
  return {c, w, h};
}
// One loop, as two curves: up and over to the top, then back down to the line. Leans right like handwriting.
const curves = (x, y, w, h) => [[x, y, x + w * .62, y, x + w * 1.22, y - h * .72, x + w * .86, y - h], [x + w * .86, y - h, x + w * .5, y - h * 1.2, x + w * .3, y, x + w, y]];
const mix = (a, b, t) => a + (b - a) * t;
function part([x0, y0, x1, y1, x2, y2, x3, y3], t) { // the first t of a curve
  const f = (a, b, c, d) => { const p = mix(a, b, t), q = mix(b, c, t), r = mix(c, d, t), s = mix(p, q, t), u = mix(q, r, t); return [a, p, s, mix(s, u, t)]; };
  const X = f(x0, x1, x2, x3), Y = f(y0, y1, y2, y3); return [X[0], Y[0], X[1], Y[1], X[2], Y[2], X[3], Y[3]];
}
function cell(c, x, y, w, max, s, t = 1) {
  c.strokeStyle = INK[s.r > 0 ? s.who : 'none']; c.beginPath(); c.moveTo(x, y);
  if (!(s.r > 0)) { c.lineTo(x + w * t, y); c.stroke(); return [x + w * t, y]; }
  let end; curves(x, y, w, max * s.r).forEach((k, i) => { const u = Math.min(1, Math.max(0, t * 2 - i)); if (u > 0) { const p = part(k, u); c.bezierCurveTo(...p.slice(2)); end = p.slice(6); } });
  c.stroke(); return end || [x, y];
}
// cells: finished moments. next: the one being written, t of the way through.
export function drawLive(canvas, cells, next, t) {
  const {c, w, h} = setup(canvas), dx = 15, y = h - 8, max = (h - 14) / 1.05; c.lineWidth = 2;
  const room = w - 16, shift = Math.min(0, room - (cells.length + t) * dx), from = Math.max(0, Math.floor(-shift / dx) - 1);
  for (let i = from; i < cells.length; i++) cell(c, 2 + shift + i * dx, y, dx, max, cells[i]);
  const [px, py] = cell(c, 2 + shift + cells.length * dx, y, dx, max, next, Math.max(.02, t));
  c.fillStyle = INK[next.r > 0 ? next.who : 'You']; c.beginPath(); c.arc(px, py, 3.5, 0, 7); c.fill();
}
export function drawSaved(canvas, lines, seconds, dx = 9, width = 1.6) {
  const {c, w, h} = setup(canvas), n = Math.max(1, Math.floor((w - 6) / dx)), step = seconds / n; c.lineWidth = width;
  const cells = Array.from({length: n}, (_, i) => {
    const a = i * step, b = a + step, by = {You: 0, Them: 0}; let words = 0;
    for (const l of lines) { const o = Math.min(b, l.end) - Math.max(a, l.start); if (o > 0) { by[l.who] += o; words += o / (l.end - l.start) * l.text.split(' ').length; } }
    return {who: by.You > by.Them ? 'You' : 'Them', words, on: by.You + by.Them > step * .2};
  });
  const most = Math.max(1, ...cells.map(x => x.words));
  cells.forEach((x, i) => cell(c, 3 + i * dx, h - 4, dx, (h - 7) / 1.05, {who: x.who, r: x.on ? .3 + .7 * (x.words / most) ** 1.5 : 0}));
}
