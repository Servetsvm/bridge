// Rıfkı's table looks like BridgePlay's (the user, 2026-12-11): BridgePlay's own table rules (#app, #bar, #table,
// #pos0-3, #center, #status, #dock) copied for Rıfkı's screen (#rkView .rkA, .rkBar …) → rifki/bridge.css
// run: node tools/rifki/bridgecss.mjs (again whenever css/style.css changes the table)
import fs from 'fs';
const src = fs.readFileSync(new URL('../../css/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const MAP = { app: 'rkA', bar: 'rkBar', table: 'rkT', pos0: 'rkP0', pos1: 'rkP1', pos2: 'rkP2', pos3: 'rkP3', center: 'rkC', status: 'rkSt', dock: 'rkD', bHome: 'rkHome' };
const RX = new RegExp('#(' + Object.keys(MAP).join('|') + ')(?![\\w-])', 'g');
function conv(sel) {
  const keep = sel.split(',').map(s => s.trim()).filter(s => { RX.lastIndex = 0; return RX.test(s); }).map(s => {
    s = s.replace(RX, (m, id) => '.' + MAP[id]);
    // put #rkView in front of the first of our classes (after any body.x / html part)
    return s.replace(/(^|\s|>)(\.rk(?:A|Bar|T|P\d|C|St|D|Home))/, (m, a, b) => a + '#rkView ' + b);
  });
  // body classes: BridgePlay's own (classic look) are copied onto #rkView by ui.js; home/lobby ones never apply here
  return keep.map(s => s.replace(/body\.([\w-]+) #rkView /, '#rkView.$1 ')).filter(s => !/\.(athome|inlobby)\b/.test(s)).join(',');
}
let out = '', i = 0;
function block(text) {   // a list of rules (maybe inside @media)
  let o = '', p = 0;
  while (p < text.length) {
    const br = text.indexOf('{', p); if (br < 0) break;
    const head = text.slice(p, br).trim();
    // find the matching brace
    let d = 1, q = br + 1; while (q < text.length && d) { if (text[q] === '{') d++; else if (text[q] === '}') d--; q++; }
    const body = text.slice(br + 1, q - 1);
    if (head.startsWith('@media') || head.startsWith('@supports')) { const inner = block(body); if (inner.trim()) o += head + '{' + inner + '}\n'; }
    else if (head.startsWith('@')) { /* keyframes etc.: already global */ }
    else { const s = conv(head); if (s) o += s + '{' + body.trim() + '}\n'; }
    p = q;
  }
  return o;
}
out = '/* made by tools/rifki/bridgecss.mjs from css/style.css: do not edit by hand */\n' + block(src);
fs.writeFileSync(new URL('../../rifki/bridge.css', import.meta.url), out);
console.log('rifki/bridge.css', out.length, 'bytes', out.split('\n').length, 'rules');
