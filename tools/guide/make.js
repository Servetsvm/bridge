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
  .gsearch{position:sticky;top:0;z-index:5;background:#fff;padding:8px 0;margin:6px 0 4px;display:flex;gap:6px;align-items:center;border-bottom:1px solid var(--line)}
  .gsearch input{flex:1;min-width:0;font:inherit;font-size:17px;padding:9px 12px;border:2px solid var(--felt);border-radius:22px;outline:none}
  .gsearch button{font:inherit;font-size:17px;min-width:42px;height:42px;border:1px solid var(--line);border-radius:21px;background:var(--soft);cursor:pointer}
  .gsearch .gn{font-size:14px;color:var(--muted);white-space:nowrap}
  mark.gm{background:#ffe680;border-radius:3px;padding:0 1px}
  mark.gm.on{background:#ff9f1a;color:#000}
  @media print{nav,.gsearch{display:none}}
</style>`;
// the search box at the top of every guide (stays at the top while reading): the words are marked in the text, ▲ ▼ go between them
const SEARCH = { en: ['Search the guide…', 'Not found'], tr: ['Kılavuzda ara…', 'Bulunamadı'], no: ['Søk i veiledningen…', 'Ikke funnet'], es: ['Buscar en la guía…', 'No encontrado'], fr: ['Rechercher dans le guide…', 'Introuvable'], it: ['Cerca nella guida…', 'Non trovato'], de: ['In der Anleitung suchen…', 'Nicht gefunden'], ru: ['Поиск по руководству…', 'Не найдено'], pl: ['Szukaj w przewodniku…', 'Nie znaleziono'], zh: ['在指南中搜索…', '未找到'] };
const searchHtml = l => `<div class="gsearch" role="search"><input id="gq" type="search" placeholder="🔍 ${esc(SEARCH[l][0])}" aria-label="${esc(SEARCH[l][0])}" autocomplete="off"><span class="gn" id="gn"></span><button id="gp" type="button" aria-label="▲">▲</button><button id="gx" type="button" aria-label="▼">▼</button></div>
<script>(function(){var q=document.getElementById('gq'),n=document.getElementById('gn'),M=[],i=0,T=0,NF=${JSON.stringify(SEARCH[l][1])};
function clear(){M.forEach(function(m){var p=m.parentNode;if(!p)return;p.replaceChild(document.createTextNode(m.textContent),m);p.normalize();});M=[];}
function low(s){return s.toLocaleLowerCase(${JSON.stringify(HL[l])});}
function go(k){if(!M.length)return;M[i]&&M[i].classList.remove('on');i=(k+M.length)%M.length;var m=M[i];m.classList.add('on');n.textContent=(i+1)+'/'+M.length;var y=m.getBoundingClientRect().top+scrollY-110;scrollTo({top:y,behavior:'smooth'});}
function find(){clear();var w=low(q.value.trim());n.textContent='';if(w.length<2)return;
var tw=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT,{acceptNode:function(t){var e=t.parentNode;return e.closest('.gsearch,script,style,nav')?2:1;}}),ns=[],t;
while(t=tw.nextNode())ns.push(t);
ns.forEach(function(t){var s=t.nodeValue,ls=low(s),a=0,k=ls.indexOf(w);if(k<0)return;var f=document.createDocumentFragment();
while(k>=0){f.appendChild(document.createTextNode(s.slice(a,k)));var m=document.createElement('mark');m.className='gm';m.textContent=s.slice(k,k+w.length);f.appendChild(m);M.push(m);a=k+w.length;k=ls.indexOf(w,a);}
f.appendChild(document.createTextNode(s.slice(a)));t.parentNode.replaceChild(f,t);});
if(!M.length){n.textContent=NF;return;}i=0;go(0);}
q.addEventListener('input',function(){clearTimeout(T);T=setTimeout(find,250);});
q.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();go(i+(e.shiftKey?-1:1));q.blur();}});
document.getElementById('gp').onclick=function(){go(i-1);};document.getElementById('gx').onclick=function(){go(i+1);};})();</script>`;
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
${searchHtml(lang)}
${t.trim()}
</main>
</body>
</html>
`;
  fs.writeFileSync(R + '/' + f, out); console.log('ok', f, Math.round(out.length / 1024) + 'KB');
}
