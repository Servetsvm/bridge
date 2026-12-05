// usage: node tools/guide/make.js && node tools/guide/convtable.js
// Builds every guide*.html from tools/guide/text/<lang>.html (the guide's text, edited there).
// The first two lines of a text file are <!--title: …--> and <!--desc: …-->; the rest is what goes in <main>.
// <!--convtable--><!--/convtable--> marks where convtable.js puts the convention table (made from the app itself).
const fs = require('fs'), R = require('path').resolve(__dirname, '../..');
const files = { en: 'guide-en.html', tr: 'guide.html', no: 'guide-no.html', es: 'guide-es.html', fr: 'guide-fr.html', it: 'guide-it.html', de: 'guide-de.html', ru: 'guide-ru.html', pl: 'guide-pl.html', zh: 'guide-zh.html' };
const HL = { en: 'en', tr: 'tr', no: 'nb', es: 'es', fr: 'fr', it: 'it', de: 'de', ru: 'ru', pl: 'pl', zh: 'zh' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const STYLE = `<style>
  :root{--ink:#1d241f;--muted:#5d6a60;--felt:#1f7a2e;--line:#dcdccf;--soft:#f3f6f1;--red:#c4122f;--gold:#f2c230}
  *{box-sizing:border-box}
  body{margin:0;background:#fff;color:var(--ink);font:16px/1.55 "Segoe UI",Roboto,Arial,sans-serif}
  main{max-width:760px;margin:0 auto;padding:24px 16px 48px}
  h1{font-size:28px;margin:0 0 4px}
  h2{font-size:21px;margin:34px 0 8px;padding-top:12px;border-top:2px solid var(--felt)}
  h3{font-size:17px;margin:20px 0 4px}
  p{margin:6px 0}
  .lead{color:var(--muted)}
  code,.k{font-family:Consolas,ui-monospace,monospace;background:var(--soft);border:1px solid var(--line);border-radius:4px;padding:1px 5px;font-size:14px}
  .k{font-family:inherit;font-weight:600;white-space:nowrap}
  table{width:100%;border-collapse:collapse;margin:8px 0;font-size:15px}
  th,td{border-bottom:1px solid var(--line);padding:7px 6px;text-align:left;vertical-align:top}
  th{background:var(--soft)}
  .note{background:#fff8dc;border-left:4px solid var(--gold);padding:8px 12px;border-radius:4px;margin:10px 0}
  nav{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:10px 14px;margin:16px 0}
  nav a{color:var(--felt);text-decoration:none}
  nav ol{margin:4px 0;padding-left:20px}
  ol li,ul li{margin:3px 0}
  .langs{font-size:14px;color:var(--muted);margin:4px 0 0}
  .langs a{color:var(--felt);text-decoration:none;margin-right:8px}
  @media print{nav{display:none}}
</style>`;
const LANGS = [['en', 'English'], ['tr', 'Türkçe'], ['no', 'Norsk'], ['es', 'Español'], ['fr', 'Français'], ['it', 'Italiano'], ['de', 'Deutsch'], ['ru', 'Русский'], ['pl', 'Polski'], ['zh', '中文']];
for (const [lang, f] of Object.entries(files)) {
  const src = R + '/tools/guide/text/' + lang + '.html';
  if (!fs.existsSync(src)) { console.log('no text', lang); continue; }
  let t = fs.readFileSync(src, 'utf8');
  const title = (t.match(/^<!--title: (.*?)-->/m) || [])[1] || 'BridgePlay', desc = (t.match(/^<!--desc: (.*?)-->/m) || [])[1] || '';
  t = t.replace(/^<!--(title|desc): .*?-->\n/gm, '');
  // the convention table already in the old file is kept until convtable.js makes it again
  const old = fs.existsSync(R + '/' + f) ? fs.readFileSync(R + '/' + f, 'utf8') : '', tb = (old.match(/<!--convtable-->[\s\S]*?<!--\/convtable-->\n?/) || [])[0];
  if (tb) t = t.replace(/<!--convtable--><!--\/convtable-->\n?/, tb);
  const alt = Object.entries(files).map(([l, g]) => `<link rel="alternate" hreflang="${HL[l]}" href="https://servetsvm.github.io/bridge/${g}">`).join('\n');
  const langs = `<p class="langs">🌐 ${LANGS.map(([l, n]) => l === lang ? `<b>${n}</b>` : `<a href="${files[l]}">${n}</a>`).join(' ')}</p>`;
  const out = `<!doctype html>
<html lang="${HL[lang]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="https://servetsvm.github.io/bridge/${f}">
${alt}
<link rel="alternate" hreflang="x-default" href="https://servetsvm.github.io/bridge/guide-en.html">
${STYLE}
</head>
<body>
<main>
${langs}
${t.trim()}
</main>
</body>
</html>
`;
  fs.writeFileSync(R + '/' + f, out); console.log('ok', f, Math.round(out.length / 1024) + 'KB');
}
