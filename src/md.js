// Shows a pasted write-up as headings, bullets and paragraphs. Builds nodes, never HTML strings.
export const plain = s => s.replace(/\*\*|__|`/g, '').trim();
export function parse(text) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    let m;
    if ((m = l.match(/^#{1,6}\s+(.*)/)) || (m = l.match(/^\*\*([^*]+)\*\*:?$/)) || (m = l.match(/^(?:\d+[.)]\s*)?((?:Summary|Decisions|Actions|Open questions)):?$/i))) return ['h', plain(m[1])];
    if ((m = l.match(/^(?:[-*•]|\d+[.)])\s+(.*)/))) return ['li', plain(m[1])];
    return ['p', plain(l)];
  });
}
export function render(box, text) {
  let ul = null; box.replaceChildren(); const parts = parse(text);
  if (parts[0]?.[0] === 'h' && /^summary$/i.test(parts[0][1])) parts.shift(); // the section already has this heading
  for (const [k, t] of parts) {
    if (k === 'li') { if (!ul) box.append(ul = document.createElement('ul')); const li = document.createElement('li'); li.textContent = t; ul.append(li); }
    else { ul = null; const e = document.createElement(k === 'h' ? 'h3' : 'p'); e.textContent = t; box.append(e); }
  }
}
