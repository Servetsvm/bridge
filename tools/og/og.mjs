// The pictures shown when a page is shared or found (icons/og-<language>.png, 1200×630): the name, a title, three
// points, and a fan of cards, in each language. Run: node tools/og/og.mjs  (uses the Chrome driver of tools/smoke)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(ROOT, 'tools/smoke/package.json'));
const puppeteer = require('puppeteer-core');
const T = {
  tr: ["Ücretsiz online briç", ["Robotlar senin kartınla oynar", "Arkadaşlarınla online masa", "Kulübünü ücretsiz kur, turnuva yap"], "Ücretsiz · reklamsız · e-posta yok"],
  en: ["Free online bridge", ["Robots play your convention card", "Online tables with friends", "Start your club free, run tournaments"], "Free · no ads · no e-mail"],
  no: ["Gratis bridge på nett", ["Robotene spiller ditt systemkort", "Bord på nett med venner", "Start klubb gratis, lag turneringer"], "Gratis · uten reklame · ingen e-post"],
  es: ["Bridge online gratis", ["Los robots juegan tu tarjeta", "Mesas online con amigos", "Crea tu club gratis, organiza torneos"], "Gratis · sin anuncios · sin e-mail"],
  fr: ["Bridge en ligne gratuit", ["Les robots jouent votre fiche", "Tables en ligne entre amis", "Créez votre club, organisez des tournois"], "Gratuit · sans pub · sans e-mail"],
  it: ["Bridge online gratis", ["I robot giocano la tua carta", "Tavoli online con gli amici", "Crea il circolo gratis, fai tornei"], "Gratis · senza pubblicità · niente e-mail"],
  de: ["Kostenloses Online-Bridge", ["Roboter spielen deine Karte", "Online-Tische mit Freunden", "Club gratis gründen, Turniere spielen"], "Kostenlos · ohne Werbung · ohne E-Mail"],
  ru: ["Бесплатный онлайн-бридж", ["Роботы играют по вашей карте", "Столы онлайн с друзьями", "Создайте клуб и проводите турниры"], "Бесплатно · без рекламы · без e-mail"],
  pl: ["Darmowy brydż online", ["Roboty grają Twoją kartą", "Stoły online ze znajomymi", "Załóż klub, prowadź turnieje"], "Za darmo · bez reklam · bez e-maila"],
  zh: ["免费在线桥牌", ["机器人按你的约定卡打", "和朋友线上开桌", "免费创建俱乐部，举办比赛"], "免费 · 无广告 · 无需邮箱"],
};
// the club page's picture (icons/og-club-<language>.png): starting a club for free
const TC = {
  tr: ["Briç kulübünü ücretsiz kur", ["Kulüpte ya da online turnuva", "Skor masadan, sonuç anında", "Boş koltukta robot"], "Ücretsiz · reklamsız"],
  en: ["Start your bridge club free", ["Tournaments at the club or online", "Scores at the table, results at once", "Robots in empty seats"], "Free · no ads"],
  no: ["Start bridgeklubben gratis", ["Turnering i klubben eller på nett", "Score ved bordet, resultat med en gang", "Roboter på ledige plasser"], "Gratis · uten reklame"],
  es: ["Crea tu club de bridge gratis", ["Torneos en el club u online", "Resultados en la mesa, al instante", "Robots en los asientos libres"], "Gratis · sin anuncios"],
  fr: ["Créez votre club de bridge", ["Tournois au club ou en ligne", "Score à la table, résultats aussitôt", "Robots aux places libres"], "Gratuit · sans publicité"],
  it: ["Crea il tuo circolo di bridge", ["Tornei al circolo o online", "Punteggi al tavolo, risultati subito", "Robot ai posti liberi"], "Gratis · senza pubblicità"],
  de: ["Bridgeclub kostenlos gründen", ["Turniere im Club oder online", "Ergebnis am Tisch, sofort online", "Roboter auf freien Plätzen"], "Kostenlos · ohne Werbung"],
  ru: ["Создайте бридж-клуб бесплатно", ["Турниры в клубе или онлайн", "Результат за столом, сразу у всех", "Роботы на свободных местах"], "Бесплатно · без рекламы"],
  pl: ["Załóż klub brydżowy za darmo", ["Turnieje w klubie lub online", "Zapis przy stole, wyniki od razu", "Roboty na wolnych miejscach"], "Za darmo · bez reklam"],
  zh: ["免费创建桥牌俱乐部", ["俱乐部或线上比赛", "牌桌录入，成绩立现", "空位由机器人补上"], "免费 · 无广告"],
};
const card = (r, s, red, i) => `<div class="c" style="transform:rotate(${-24 + i * 12}deg) translateY(${Math.abs(i - 2) * 8}px);z-index:${i}"><b class="${red ? 'r' : ''}">${r}<br>${s}</b>${i === 4 ? `<i>${s}</i>` : ''}</div>`;
const html = (l, [title, pts, foot]) => `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;font-family:"Segoe UI",Roboto,"Noto Sans","Microsoft YaHei",Arial,sans-serif;color:#f7f1df;
background:radial-gradient(ellipse at 70% 45%,#248a46 0%,#16683a 45%,#0e3f24 100%);position:relative;overflow:hidden}
.brand{position:absolute;left:70px;top:78px;font-size:30px;font-weight:700;color:#f4c430;letter-spacing:.5px}.brand>span{color:#fff;margin-right:14px}.brand .rd{color:#e34b4b}
h1{position:absolute;left:70px;top:150px;width:600px;font-size:66px;line-height:1.08;font-weight:800}
ul{position:absolute;left:70px;top:${l === 'zh' ? 300 : 320}px;list-style:none;padding:0;width:620px}li{font-size:27px;margin:0 0 18px;display:flex;align-items:center;gap:14px}
li:before{content:"✓";flex:none;width:34px;height:34px;border-radius:50%;background:#f4c430;color:#2a2108;font-weight:900;font-size:21px;display:grid;place-items:center}
.foot{position:absolute;left:70px;bottom:46px;font-size:24px;opacity:.9}.url{position:absolute;right:60px;bottom:46px;font-size:24px;opacity:.9}
.fan{position:absolute;right:120px;top:120px;width:360px;height:360px}
.c{position:absolute;left:90px;top:10px;width:210px;height:300px;border-radius:18px;background:linear-gradient(160deg,#fffdf6,#efe8d6);box-shadow:0 14px 30px rgba(0,0,0,.35);transform-origin:50% 120%}
.c b{position:absolute;left:18px;top:14px;font:700 40px/1 Georgia,serif;color:#1b1b1b;text-align:center}.c b.r{color:#c4122f}.c i{position:absolute;left:50%;top:50%;transform:translate(-50%,-40%);font-style:normal;font-size:110px;color:#1b1b1b}
</style><div class="brand"><span>♠<span class="rd">♥♦</span>♣</span>BridgePlay</div><h1>${title}</h1><ul>${pts.map(p => `<li>${p}</li>`).join('')}</ul>
<div class="foot">${foot}</div><div class="url">servetsvm.github.io/bridge</div>
<div class="fan">${[['A', '♠', 0], ['K', '♥', 1], ['Q', '♦', 1], ['J', '♣', 0], ['10', '♠', 0]].map(([r, s, red], i) => card(r, s, red, i)).join('')}</div>`;
const chrome = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(p => fs.existsSync(p));
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1200, height: 630 });
for (const [pre, set] of [['og-', T], ['og-club-', TC]]) for (const [l, t] of Object.entries(set)) { await p.setContent(html(l, t), { waitUntil: 'load' }); await p.screenshot({ path: path.join(ROOT, 'icons', pre + l + '.png') }); console.log('icons/' + pre + l + '.png'); }
await b.close();
