// Whisper invents short stock phrases over near-silence. Drop those, and sound labels like [MUSIC].
const STOCK = /^(you|thank you|thanks for watching|bye|\.+)[.!]?$/i;
export function clean(text, seconds) {
  const t = text.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, '').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return '';
  if (seconds < 1.2 && STOCK.test(t)) return '';
  return t;
}
const words = s => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
// On loudspeakers the microphone also hears the call. An echo sits inside the other line's time and repeats its words
// in order. A reply that reuses the question's words starts after it, so it is kept.
export function isEcho(you, them) {
  const shared = Math.min(you.end, them.end) - Math.max(you.start, them.start);
  if (shared < 0.6 * (you.end - you.start)) return false;
  const a = words(you.text), b = words(them.text); if (a.length < 3) return false;
  let row = Array(b.length + 1).fill(0);
  for (const w of a) { const next = [0]; b.forEach((v, j) => next.push(w === v ? row[j] + 1 : Math.max(row[j + 1], next[j]))); row = next; }
  return row[b.length] / a.length > 0.75;
}
