// usage: node tools/guide/convtable.js  (run after changing CONVS, CONV_T or the system cards)
// regenerates the convention table in every guide*.html from the app's own CONVS / CONV_T / SYSTEMS
const fs = require('fs'), vm = require('vm'), R = require('path').resolve(__dirname, '../..');
const ctx = { window: {}, console }; ctx.window.window = ctx.window; ctx.self = ctx.window; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(R + '/js/core.js', 'utf8'), ctx);
const E = {}; for (const fn of ctx.window.BRIDGE) fn(E);
vm.runInContext(fs.readFileSync(R + '/js/lang.js', 'utf8') + '\nthis.__L={I18N,CONV_T};', ctx);
const { I18N, CONV_T } = ctx.__L;
const app = fs.readFileSync(R + '/js/app.js', 'utf8');
const groups = eval(app.match(/const PRAC_GROUPS = (\[[\s\S]*?\n\]);/)[1]);
groups.push(['Defence', ['lav', 'roman', 'udca']]);
const seen = new Set(groups.flatMap(g => g[1])), rest = E.CONVS.map(c => c.k).filter(k => !seen.has(k));
if (rest.length) groups.push(['Responses and more', rest]);
const SYS = [['twoone', '2/1'], ['sayc', 'SAYC'], ['acol', 'Acol'], ['sef', 'SEF'], ['precision', 'Prec.'], ['polish', 'Polish']];
const H = { // header: convention, description, on by default in, intro
  en: ['Convention', 'What it means', 'On in', 'Every convention can be switched on or off in Our convention card; the base system switches its own ones on (column “On in”). Pairs marked ↔ exclude each other: switching one on switches the other off. The robot partner plays and explains exactly these meanings.'],
  tr: ['Konvansiyon', 'Anlamı', 'Açık olduğu sistem', 'Her konvansiyon Konvansiyon kartımız’da açılıp kapatılabilir; temel sistem kendi konvansiyonlarını açar (“Açık olduğu sistem” sütunu). ↔ ile işaretliler birbirini dışlar: biri açılınca diğeri kapanır. Robot partner tam olarak bu anlamlarla oynar ve açıklar.'],
  no: ['Konvensjon', 'Hva den betyr', 'På i', 'Hver konvensjon kan slås av og på i Vårt konvensjonskort; grunnsystemet slår på sine egne (kolonnen «På i»). Par merket ↔ utelukker hverandre: slår du på den ene, slås den andre av. Robotmakkeren spiller og forklarer akkurat disse betydningene.'],
  es: ['Convención', 'Qué significa', 'Activa en', 'Cada convención se activa o desactiva en Nuestra tarjeta de convenciones; el sistema base activa las suyas (columna «Activa en»). Las marcadas ↔ se excluyen: al activar una se desactiva la otra. El robot compañero juega y explica exactamente estos significados.'],
  fr: ['Convention', 'Signification', 'Active en', 'Chaque convention s’active ou se désactive dans Notre carte de conventions ; le système de base active les siennes (colonne « Active en »). Les paires marquées ↔ s’excluent : en activer une désactive l’autre. Le robot partenaire joue et explique exactement ces sens.'],
  it: ['Convenzione', 'Significato', 'Attiva in', 'Ogni convenzione si attiva o disattiva nella Nostra carta delle convenzioni; il sistema base attiva le sue (colonna «Attiva in»). Le coppie segnate ↔ si escludono: attivarne una disattiva l’altra. Il robot compagno gioca e spiega esattamente questi significati.'],
  de: ['Konvention', 'Bedeutung', 'An in', 'Jede Konvention lässt sich in Unserer Konventionskarte ein- und ausschalten; das Grundsystem schaltet seine eigenen ein (Spalte „An in“). Mit ↔ markierte Paare schließen sich aus: schaltest du eine ein, geht die andere aus. Der Roboterpartner spielt und erklärt genau diese Bedeutungen.'],
  ru: ['Конвенция', 'Значение', 'Включена в', 'Каждую конвенцию можно включить или выключить в нашей конвенционной карте; базовая система включает свои (столбец «Включена в»). Пары с ↔ исключают друг друга: включение одной выключает другую. Робот-партнёр играет и объясняет именно эти значения.'],
  pl: ['Konwencja', 'Znaczenie', 'Włączona w', 'Każdą konwencję można włączyć lub wyłączyć w Naszej karcie konwencyjnej; system bazowy włącza swoje (kolumna „Włączona w”). Pary oznaczone ↔ wykluczają się: włączenie jednej wyłącza drugą. Robot-partner gra i objaśnia dokładnie te znaczenia.'],
  zh: ['约定', '含义', '默认开启于', '每个约定都可以在我们的约定卡中开启或关闭;基本体系会开启自己的约定(“默认开启于”一栏)。标有 ↔ 的约定互相排斥:开启一个会关闭另一个。机器人同伴按这些含义叫牌并解释。'],
};
const GT = { Defence: { tr: 'Savunma işaretleri', no: 'Forsvarsmarkering', es: 'Señales en defensa', fr: 'Signalisation en défense', it: 'Segnali in difesa', de: 'Markierung in der Verteidigung', ru: 'Сигналы в защите', pl: 'Sygnalizacja w obronie', zh: '防守信号', en: 'Defensive signals' } };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function table(lang) {
  const h = H[lang], tr = (s) => (GT[s] && GT[s][lang]) || (lang !== 'en' && I18N[lang] && I18N[lang][s]) || s;
  let o = `<!--convtable-->\n<p>${esc(h[3])}</p>\n<table>\n<tr><th>${h[0]}</th><th>${h[1]}</th><th>${h[2]}</th></tr>\n`;
  for (const [g, ks] of groups) {
    o += `<tr><th colspan="3">${esc(tr(g))}</th></tr>\n`;
    for (const k of ks) {
      const c = E.CONVS.find(x => x.k === k); if (!c) continue;
      const t = lang !== 'en' && CONV_T[lang] && CONV_T[lang][k], name = t ? t[0] : c.n, d = t ? t[1] : c.d;
      const alt = E.convOff(k).map(x => { const y = E.CONVS.find(z => z.k === x); const ty = lang !== 'en' && CONV_T[lang] && CONV_T[lang][x]; return y ? (ty ? ty[0] : y.n) : x; });
      const on = SYS.filter(([s]) => E.sysOf(s).conv[k]).map(([, n]) => n).join(', ') || '—';
      o += `<tr><td><b>${esc(name)}</b>${alt.length ? '<br><small>↔ ' + esc(alt.join(', ')) + '</small>' : ''}</td><td>${esc(d)}</td><td>${on}</td></tr>\n`;
    }
  }
  return o + '</table>\n<!--/convtable-->\n';
}
const files = { en: 'guide-en.html', tr: 'guide.html', no: 'guide-no.html', es: 'guide-es.html', fr: 'guide-fr.html', it: 'guide-it.html', de: 'guide-de.html', ru: 'guide-ru.html', pl: 'guide-pl.html', zh: 'guide-zh.html' };
for (const [lang, f] of Object.entries(files)) {
  let s = fs.readFileSync(R + '/' + f, 'utf8'); const T = table(lang);
  if (s.includes('<!--convtable-->')) s = s.replace(/<!--convtable-->[\s\S]*?<!--\/convtable-->\n/, T);
  else {
    // the card section: after its heading and first paragraph, replacing an old table if there is one
    const m = s.match(/<h2[^>]*>[^<]*(?:convention card|konvansiyon kartı|konvensjonskort|tarjeta de convenciones|carte de conventions|carta delle convenzioni|Konventionskarte|конвенционная карта|karta konwencyjna|约定卡|Systemkortet|feuille de conventions)[^<]*<\/h2>\n<p>[\s\S]*?<\/p>\n/i);
    if (!m) { console.log('NO SECTION', f); continue; }
    const at = m.index + m[0].length, after = s.slice(at), tm = after.match(/^<table>[\s\S]*?<\/table>\n/);
    s = s.slice(0, at) + T + (tm ? after.slice(tm[0].length) : after);
  }
  fs.writeFileSync(R + '/' + f, s); console.log('ok', f, (T.match(/<tr><td>/g) || []).length);
}
