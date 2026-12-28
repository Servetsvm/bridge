// The club program's test (kulupler/): a real Chrome (headless) opens the club page from this folder with a fake database
// in memory, then
//   1. checks the movements: Howell (2–10 tables, with and without a half table), its shortened form, Mitchell — no pair at
//      two tables in a round, no pair meets the same opponents twice, nor plays the same boards twice;
//   2. plays whole tournaments (CLUB_TOURN, default "Howell 3½ masa"; "Hepsi" = Howell 2/3½/4/5½, Mitchell 4/5½/7): a phone takes table 1, its players' names are entered and saved,
//      its scores go through the BridgeScore's confirmation, the other tables' scores are written as other phones would,
//      the rounds advance by themselves, the last board finishes and archives the tournament, and its results add up.
// Exit code 0 = fine, 1 = something is broken. Run: node tools/smoke/club.mjs   (Chrome from CHROME, as smoke.mjs)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const FRAME = '<body style="margin:0"><iframe src="/kulupler/index.html?embed=1&lang=tr&club=tst&role=table&p=00" style="width:412px;height:860px;border:0"></iframe></body>';
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/frame.html') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(FRAME); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p) && !fs.statSync(p).isDirectory());
if (!chrome) { console.error('club test: no Chrome found (set CHROME)'); process.exit(1); }

// the fake database: the club program's REST reads and writes (GET/PUT/PATCH/DELETE …/x.json) on one object
const tree = { gate: { clubs: { tst: { info: { name: 'Test kulübü', owner: 'tester' }, bm: {} } } } };
const segs = u => decodeURIComponent(new URL(u).pathname).replace(/\.json$/, '').split('/').filter(Boolean).filter((x, i) => !(i < 2 && (x === 'test' || x === 'dev')));   // the program's test/dev prefix
const getP = s => s.reduce((o, k) => o && typeof o === 'object' ? o[k] : undefined, tree);
const setP = (s, v) => { let o = tree; for (let i = 0; i < s.length - 1; i++) { if (!o[s[i]] || typeof o[s[i]] !== 'object') o[s[i]] = {}; o = o[s[i]]; } if (v === null) delete o[s[s.length - 1]]; else o[s[s.length - 1]] = v; };
const BM = () => tree.gate.clubs.tst.bm;

const summary = [], problems = [], fail = m => { throw new Error(m); };
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 300000, args: ['--no-sandbox', '--disable-gpu'] });
let ok = false;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 412, height: 860 });
  await page.evaluateOnNewDocument(() => {
    window.EventSource = undefined;   // no live stream: the program reads every few seconds instead
    const def = (k, v) => Object.defineProperty(window, k, { get() { return v; }, set() {}, configurable: true });
    def('bridgeUser', () => ({ key: 'tester', name: 'Tester' })); def('bridgeSession', async () => true); def('_getAuthToken', async () => 'tok');
    try { localStorage.setItem('bricskor_language', 'tr'); } catch (e) {}
  });
  await page.setRequestInterception(true);
  page.on('request', r => {
    const u = r.url();
    if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
    if (/\.json$/.test(new URL(u).pathname)) {
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,PATCH,DELETE,POST,OPTIONS', 'Access-Control-Allow-Headers': '*' };
      if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
      const s = segs(u), m = r.method(), v = r.postData() ? JSON.parse(r.postData()) : null;
      if (m === 'PUT') setP(s, v); else if (m === 'DELETE') setP(s, null);
      else if (m === 'PATCH') { const o = getP(s) || {}; for (const k in v) { if (v[k] === null) delete o[k]; else o[k] = v[k]; } setP(s, o); }
      return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(m === 'GET' ? getP(s) ?? null : v) });
    }
    r.abort();
  });
  page.on('pageerror', e => problems.push('page error: ' + (e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/i.test(m.text())) problems.push('console: ' + m.text()); });
  await page.goto(base + 'frame.html', { waitUntil: 'load', timeout: 60000 });
  const fr = () => page.frames().find(f => f.url().includes('/kulupler/'));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let f; for (let i = 0; i < 60 && !(f = fr()); i++) await wait(250);
  await f.waitForFunction(() => typeof generateHowell === 'function' && typeof DB !== 'undefined', { timeout: 30000 });

  // 1. the movements
  const mv = await f.evaluate(() => {
    const bad = [];
    const check = (name, r, full) => {
      const M = r.movements, P = r.pairs, met = {}, sets = {};
      for (let k = 1; k <= r.rounds; k++) {
        const here = {};
        for (const key in M) { if (+key.split('_')[0] !== k) continue; const m = M[key];
          for (const p of [m.ns, m.ew]) { if (here[p]) bad.push(`${name}: ${p} at two tables in round ${k}`); here[p] = 1; }
          if (!(m.boardStart >= 1 && m.boardEnd >= m.boardStart)) bad.push(`${name}: boards ${m.boardStart}-${m.boardEnd} at ${key}`);
          const pair = [m.ns, m.ew].sort().join('|'); if (met[pair] && !(P[m.ns] || {}).isPhantom && !(P[m.ew] || {}).isPhantom) bad.push(`${name}: ${pair} meet twice`); met[pair] = 1;
          for (const p of [m.ns, m.ew]) { if ((P[p] || {}).isPhantom) continue; const s = p + '#' + m.boardStart; if (sets[s]) bad.push(`${name}: ${p} plays boards ${m.boardStart} twice`); sets[s] = 1; } } }
      if (full) { const real = Object.keys(P).filter(p => !P[p].isPhantom); for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) if (!met[[real[i], real[j]].sort().join('|')]) bad.push(`${name}: ${real[i]} never meets ${real[j]}`); }
    };
    let n = 0;
    for (let t = 2; t <= 10; t++) for (const ph of [false, true]) { if (t === 2 && ph) continue; check(`Howell ${t}${ph ? '½' : ''}`, generateHowell(t, 2, 999, ph, false), true); n++; }
    for (const [t, R] of [[4, 5], [5, 4], [6, 6], [8, 7], [10, 6]]) { check(`Howell ${t} tables ${R} rounds`, generateHowell(t, 3, R * 3, false, false), false); n++; }
    for (const t of [3, 4, 5, 6, 7, 8]) { check(`Mitchell ${t}`, generateMitchell(t, 3, false), false); n++; }
    return { bad: bad.slice(0, 10), n };
  });
  if (mv.bad.length) fail('movements:\n  ' + mv.bad.join('\n  '));
  console.log(`club test: ${mv.n} movements checked`);

  // 2. whole tournaments (CLUB_TOURN: "Howell 3½ masa" by default; a list with commas, or "Hepsi" = every one below)
  const ALL = ['Howell 2 masa', 'Howell 3½ masa', 'Howell 4 masa', 'Howell 4½ masa 3x24', 'Howell 5½ masa', 'Mitchell 4 masa', 'Mitchell 5½ masa', 'Mitchell 7 masa'];
  const want = (process.env.CLUB_TOURN || 'Howell 3½ masa').trim();
  const specs = /^(hepsi|all)$/i.test(want) ? ALL : want.split(',').map(x => x.trim()).filter(Boolean);
  const NM = ['Ali Kaya & Veli Can', 'Can Öz & Ece Su', 'Deniz Ay & Emre Tan', 'Gül Ak & Hakan Er', 'İpek Su & Jale Kar', 'Kemal Ün & Leyla Ok', 'Mert Al & Nil Su',
    'Oya Er & Pelin Ak', 'Rıza Tan & Selin Ay', 'Tuna Öz & Ufuk Can', 'Vedat Su & Yeşim Ok', 'Zeki Al & Aslı Er', 'Burak Ün & Cem Kar', 'Derya Ak & Ebru Tan'];
  let first = true;
  for (const spec of specs) {
    const m0 = /(howell|mitchell)\D*(\d+)\s*(½|\.5|,5)?/i.exec(spec);
    if (!m0) fail('unknown tournament: ' + spec);
    const mx = /(\d+)\s*[x×]\s*(\d+)/i.exec(spec);   // "Howell 4 masa 3x24": 3 boards a round, 24 boards in all (the shortened Howell the TD sets up)
    const kind = m0[1].toLowerCase(), T = +m0[2], half = !!m0[3], bpr = mx ? +mx[1] : 2, tot = mx ? +mx[2] : 999;
    if (!first) { await page.reload({ waitUntil: 'load' }); f = null; for (let i = 0; i < 60 && !(f = fr()); i++) await wait(250); await f.waitForFunction(() => typeof generateHowell === 'function' && typeof DB !== 'undefined', { timeout: 30000 }); }
    first = false;
    const r0 = await f.evaluate((kind, T, half, bpr, tot) => { const r = kind === 'howell' ? generateHowell(T, bpr, tot, half, false) : generateMitchell(T, bpr, half); return { mv: r.movements, pairs: r.pairs, rounds: r.rounds, tc: r.tableCount || T }; }, kind, T, half, bpr, tot);
    let ni = 0; for (const id in r0.pairs) if (!r0.pairs[id].isPhantom) r0.pairs[id].name = NM[ni++ % NM.length];
    const tables = Math.max(...Object.keys(r0.mv).map(k => +k.split('_')[1]));
    const m11 = r0.mv['1_1']; if (!m11 || r0.pairs[m11.ns].isPhantom || r0.pairs[m11.ew].isPhantom) fail(spec + ': table 1 sits out in round 1');
    const p1 = m11.ns; r0.pairs[p1].name = 'Pair ' + p1;   // table 1's NS pair has no names yet: the phone enters them
    const started = new Date(Date.now() - 3600e3).toISOString();
    tree.gate.clubs.tst.bm = { archives: BM().archives || [], state: { status: 'running', currentRound: 1, tableCount: r0.tc, roundCount: r0.rounds, boardsPerRound: bpr, movement: kind, phantom: half, _startedAt: started, name: 'Test ' + spec }, movements: r0.mv, pairs: r0.pairs, boards: {}, playerdb: ['Yasin Yeni', 'Ayla Kaya'] };
    await f.evaluate(async () => { for (const k of ['state', 'movements', 'pairs', 'boards', 'approvals', 'tableLocks']) await DB.get(k); });

    // a table whose own boards are played goes on to the next round at once, the other tables still playing (the user, 2026-12-16)
    const early = await f.evaluate((mv, P) => { const m = mv['1_1'], B = {}; for (let b = m.boardStart; b <= m.boardEnd; b++) B['1_1_' + b] = { status: 'done' }; return bmEarlyOk(1, 2, mv, B, P) && !bmEarlyOk(2, 2, mv, B, P); }, r0.mv, r0.pairs);
    if (r0.rounds > 1 && !early) fail(spec + ': table 1 finished round 1 but cannot start round 2 before the others (or table 2 can)');
    // the phone takes table 1 (a roaming BridgeScore) and enters the NS names
    await f.evaluate(() => { bgPlayerNames('00', 1); }); await wait(2500);
    const seated = await f.evaluate(() => !!(window._bgEntry && window._bgEntry.n === 1));
    if (!seated) fail(spec + ', table 1: the names screen did not open — ' + (await f.evaluate(() => document.body.innerText.slice(0, 200))));
    if (BM().tableLocks && BM().tableLocks['1_1']) fail(spec + ', table 1: taken before South chose a club name');
    // the club's member list: South first chooses their own name from it, a new player (North) is added by the TD
    const sm = await f.evaluate(async () => {
      const b = [...document.querySelectorAll('#peFound .pe-pick')].find(x => /Yasin Yeni/.test(x.textContent)); if (!b) return 'South is not shown the member list first: ' + document.body.innerText.slice(0, 160);
      b.click(); await new Promise(r => setTimeout(r, 300)); if (window._bgEntry.seats.S !== 'Yasin Yeni') return 'South did not sit';
      bgSeatEdit('N'); await new Promise(r => setTimeout(r, 300)); startSession = async () => true; const askPw = async () => { for (let i = 0; i < 30 && !document.getElementById('tdPw'); i++) await new Promise(r => setTimeout(r, 100)); const i = document.getElementById('tdPw'); if (!i) return false; i.value = 'pw'; _tdPwRes('pw'); return true; }; const sn = bgSeatNew('N'); if (!await askPw()) return 'the new player button did not ask the club password'; await sn; await new Promise(r => setTimeout(r, 200));
      const i = document.getElementById('peNew'); if (!i) return 'the TD has no new member box'; i.value = 'zafer yeni'; await bgSeatNewOk('N');
      if (!(window._bgEntry && window._bgEntry.seats.N === 'Zafer Yeni')) return 'the new member did not sit: ' + JSON.stringify(window._bgEntry && window._bgEntry.seats);
      // a federation's club: the member number finds the federation's member, who sits and joins the club list
      if (fedNone()) return ''; _members['4711'] = 'Ola Nordmann'; bgSeatEdit('E'); await new Promise(r => setTimeout(r, 200));
      const pi = document.getElementById('peInput'); pi.value = '4711'; bgMemDraw(); let fb; for (let i = 0; i < 20 && !fb; i++) { await new Promise(r => setTimeout(r, 100)); fb = document.querySelector('#peFound .pe-pick[onclick^="bgSeatPick"]'); }
      if (!fb) return 'the federation member number found nobody: ' + document.getElementById('peFound').innerText; fb.click(); for (let i = 0; i < 20 && window._bgEntry.seats.E !== 'Ola Nordmann'; i++) await new Promise(r => setTimeout(r, 100));
      if (window._bgEntry.seats.E !== 'Ola Nordmann') return 'the federation member did not sit'; window._bgEntry.seats.E = ''; return ''; });
    if (sm) fail(spec + ', table 1: ' + sm);
    for (let i = 0; i < 20 && !(BM().playerdb || []).includes('Zafer Yeni'); i++) await wait(200);
    if (!(BM().playerdb || []).includes('Zafer Yeni')) fail(spec + ', table 1: the new member is not in the club list');
    await f.evaluate(async () => { await bgPlayerSit(); });
    for (let i = 0; i < 20 && !/Zafer/.test(BM().pairs[p1].name); i++) await wait(300);
    if (!/Zafer Yeni/.test(BM().pairs[p1].name) || !/Yasin Yeni/.test(BM().pairs[p1].name)) fail(spec + ', table 1: the names were not saved: ' + BM().pairs[p1].name);
    if (!BM().tableLocks || !BM().tableLocks['1_1']) fail(spec + ', table 1: its BridgeScore was not locked to this phone');
    for (let i = 0; i < 15 && BM().tableLocks['1_1'].s !== 'Yasin Yeni'; i++) await wait(200);
    if (BM().tableLocks['1_1'].s !== 'Yasin Yeni') fail(spec + ', table 1: the table number does not show South\'s club name: ' + JSON.stringify(BM().tableLocks['1_1']));
    // the tournament being played: its results only for the TD (club password), who can correct them there
    const run = await f.evaluate(async () => { startSession = async () => true; await ccResultsIndex(); const bt = document.querySelectorAll('#ccLayer button[onclick^="ccRunOpen"]'); if (bt.length !== 2) return 'the running tournament has no separate name / score buttons for the TD';
      const mb = document.getElementById('modalBg'); const p = ccRunOpen('n'); for (let i = 0; i < 30 && !document.getElementById('tdPw'); i++) await new Promise(r => setTimeout(r, 100)); if (!document.getElementById('tdPw')) return 'the running results did not ask the club password'; _tdPwRes('pw'); await p;
      if (mb && +getComputedStyle(mb).zIndex < 9000) return 'the password box is behind the results';
      const L1 = document.getElementById('ccLayer'); if (!L1.querySelector('.nedsave') || !L1.querySelector('input')) return 'names correction did not open on the running results';
      if (L1.querySelector('.bd') || L1.querySelector('.rank td.n') || L1.querySelector('.wab')) return 'names correction on the running tournament shows the scores';
      ccNamesCancel(); await new Promise(r => setTimeout(r, 300)); const back = !!document.querySelector('#ccLayer button[onclick^="ccRunOpen"]');
      const p2 = ccRunOpen('s'); for (let i = 0; i < 30 && !document.getElementById('tdPw'); i++) await new Promise(r => setTimeout(r, 100)); _tdPwRes('pw'); await p2;
      // the score: no results seen, the table number, then the board number, then an empty BridgeScore screen
      const Ly = document.getElementById('ccLayer'); if (!back || !Ly.querySelector('.scp') || Ly.querySelector('.rank') || Ly.querySelector('.bd')) return 'the score correction on the running tournament does not start with the table numbers (or shows the scores)';
      const keep = _cache['boards']; _cache['boards'] = { ...(keep || {}), '1_1_1': { contract: '3NT S =', level: 3, suit: 'NT', declarer: 'S', result: 0, nsScore: 400, ewScore: -400, status: 'done' } }; const k = '1_1_1'; scePickBoard(+k.split('_')[0]); if (!document.querySelector('#ccLayer .scp button[onclick^="ccScoreEdit"]')) return 'no boards to choose at the table';
      ccScoreEdit(k, 1); await new Promise(r => setTimeout(r, 300)); const box = document.getElementById('sceBox'); const empty = box && boardForm.level == null && !boardForm.isPass; sceClose(); _cache['boards'] = keep; ccResultsClose && ccResultsClose();
      return empty ? '' : 'the score correction did not open an empty BridgeScore screen'; });
    if (run) fail(spec + ': ' + run);
    // the movement page: every table row has ✏️ → the club password → that table's boards of that round (the user, 2026-12-26)
    const mvf = await f.evaluate(async () => { startSession = async () => true; await ccMovementPage(); const bt = document.querySelector('#ccLayer button[onclick^="ccMoveFix(1,1)"]'); if (!bt) return 'the movement page has no ✏️ score correction';
      const keep = _cache['boards']; const p = ccMoveFix(1, 1); for (let i = 0; i < 30 && !document.getElementById('tdPw'); i++) await new Promise(r => setTimeout(r, 100)); if (!document.getElementById('tdPw')) return 'the movement ✏️ did not ask the club password'; _tdPwRes('pw'); await p;
      _cache['boards'] = { ...(_cache['boards'] || {}), '1_1_1': { contract: '3NT S =', level: 3, suit: 'NT', declarer: 'S', result: 0, nsScore: 400, ewScore: -400, status: 'done' }, '1_2_9': { contract: '1NT N =', status: 'done', nsScore: 90, ewScore: -90 } }; scePickBoard(1, 1);
      const bs = [...document.querySelectorAll('#ccLayer .scp button[onclick^="ccScoreEdit"]')].map(b => b.getAttribute('onclick'));
      const back = document.querySelector('#ccLayer .scp .bk'); const ok = bs.length && bs.every(x => x.includes("'1_1_")) && back && /ccMoveBack/.test(back.getAttribute('onclick'));
      ccMoveBack(); await new Promise(r => setTimeout(r, 300)); const again = !!document.querySelector('#ccLayer button[onclick^="ccMoveFix"]'); _cache['boards'] = keep; ccResultsClose && ccResultsClose();
      return !ok ? 'the movement ✏️ did not list only that round\'s boards of the table' : again ? '' : 'Back did not return to the movement page'; });
    if (mvf) fail(spec + ': ' + mvf);
    // ⏱ the round timer (default 7 minutes a board): table 1's phone shows the time left and writes the round's start once
    let tmr = ''; for (let i = 0; i < 20 && !/⏱ \d+:\d\d/.test(tmr); i++) { await wait(300); tmr = await f.evaluate(() => { const e = document.querySelector('.bm3-tm') || document.getElementById('bmTimer'); return e && e.style.display !== 'none' ? e.textContent : ''; }); }
    if (!/⏱ \d+:\d\d/.test(tmr)) fail(spec + ', table 1: the round timer is not shown');
    if (typeof (BM().ready || {}).rt1_1 !== 'number') fail(spec + ', table 1: the round timer did not write its start');
    if (process.env.CLUB_SHOT) await page.screenshot({ path: process.env.CLUB_SHOT });
    // the TD turns it off (Club settings → Round timer → Off): it goes from the screen
    await f.evaluate(async () => { await tdcOpt('tm'); }); await wait(500);
    if (!/⏱/.test(await f.evaluate(() => (document.getElementById('modalBox') || document.body).innerText))) fail(spec + ': the Round timer setting did not open');
    await f.evaluate(async () => { await tdcOptSave('tm', '0'); }); await wait(1500);
    if (await f.evaluate(() => !!document.querySelector('.bm3-tm'))) fail(spec + ': the round timer stayed after the TD turned it off');
    if ((BM().opt || {}).tm !== 0) fail(spec + ': the Round timer setting was not saved');
    await f.evaluate(async () => { await tdcOptSave('tm', '7'); });
    // TD menu → Log (Kayıtlar): a redraw from the live data keeps that section, never the old panel's "Tournament Setup" form
    const oldForm = await f.evaluate(async () => { const r0 = role; role = 'admin'; try { renderAdminPanel(); await new Promise(r => setTimeout(r, 300)); tdcPick('log'); await new Promise(r => setTimeout(r, 300)); renderAdminTab(); await new Promise(r => setTimeout(r, 300)); const t = (document.getElementById('adminContent') || {}).innerText || ''; return /Tournament Setup|Turnuva Kurulumu|Round Control/i.test(t) ? t.slice(0, 120) : ''; } finally { TDC.tab = null; role = r0; } });
    if (oldForm) fail(spec + ': the old setup form came under the TD menu: ' + oldForm);

    // every round: table 1's boards through the BridgeScore's confirmation, the others as other phones write them
    const score = (t, r, b) => ({ status: 'done', contract: '4S', declarer: 'N', result: '=', nsScore: [420, 450, -50, 170, 620, -100][(t * 7 + r * 3 + b) % 6], boardNo: b });
    const real = m => m && !r0.pairs[m.ns].isPhantom && !r0.pairs[m.ew].isPhantom;
    for (let r = 1; r <= r0.rounds; r++) {
      for (let t = 1; t <= tables; t++) {
        const m = r0.mv[r + '_' + t]; if (!real(m)) continue;
        for (let b = m.boardStart; b <= m.boardEnd; b++) {
          const key = t + '_' + r + '_' + b, v = score(t, r, b);
          if (t === 1) { await f.evaluate(async (key, v) => { await DB.get('approvals'); const A = getApprovals(); A[key] = { ...v, status: 'pending' }; setApprovals(A); bmTableNo = 1; bmSelfApprove(key, 1); }, key, v); await wait(300); }
          else { BM().boards = BM().boards || {}; BM().boards[key] = v; }
        }
      }
      for (let i = 0; i < 20; i++) { const m = r0.mv[r + '_1']; if (!real(m) || BM().boards[`1_${r}_${m.boardEnd}`]) break; await wait(300); }
      if (real(r0.mv[r + '_1']) && !BM().boards[`1_${r}_${r0.mv[r + '_1'].boardEnd}`]) fail(`${spec}, round ${r}: table 1's confirmed score was not saved`);
      if (r === r0.rounds - 1 && r > 1) {
        // the last round played ahead (a table may play one round ahead: Alanya, 2026-12-16 — every board of the last round
        // was in while the tournament still said the round before, and it never finished): the round change finishes it
        for (const [k, m] of Object.entries(r0.mv)) { const [rr, t] = k.split('_').map(Number); if (rr !== r0.rounds || !real(m)) continue; for (let b = m.boardStart; b <= m.boardEnd; b++) BM().boards[t + '_' + rr + '_' + b] = score(t, rr, b); }
        for (let i = 0; i < 67 && BM().state.status === 'running'; i++) { if (i % 10 === 0) await f.evaluate(() => bgAutoNextRound()); await wait(300); }
        if (BM().state.status !== 'finished') fail(`${spec}: the last round was played ahead of round ${r}; when round ${r} finished, the tournament did not end (round ${BM().state.currentRound})`);
        break;
      } else if (r < r0.rounds) {
        // a slow machine (GitHub's): try the round change again now and then, up to 20 s
        for (let i = 0; i < 67 && BM().state.currentRound === r; i++) { if (i % 10 === 0) await f.evaluate(() => bgAutoNextRound()); await wait(300); }
        if (BM().state.currentRound !== r + 1) fail(`${spec}: every table finished round ${r}, round ${r + 1} did not start`);
      } else {
        await f.evaluate(() => bgQuickFinish()); for (let i = 0; i < 20 && BM().state.status === 'running'; i++) await wait(300);
      }
    }
    const st = BM().state, arc = BM().archives;
    if (st.status !== 'finished') fail(spec + ': the last board was played, the tournament did not finish');
    const rec = Array.isArray(arc) ? arc.find(a => a && a.state && a.state._startedAt === started) : null;
    if (!rec) fail(spec + ': the finished tournament is not in the archive');
    const played = Object.values(rec.boards).filter(b => b.status === 'done').length;
    const expect = Object.values(r0.mv).filter(real).reduce((n, m) => n + m.boardEnd - m.boardStart + 1, 0);
    if (played !== expect) fail(`${spec}, archive: ${played} boards, ${expect} were played`);
    // the results: matchpoints on every board add up to top × results; every pair has a score
    const res = await f.evaluate((B, M, P) => {
      const r = calcMP(B, M), bad = []; let mp = 0, top = 0;
      for (const p of Object.keys(P).filter(p => !P[p].isPhantom)) { const x = r[p]; if (!x || !x.boards) bad.push(p + ' has no score'); else if (x.mp < 0 || x.mp > x.top) bad.push(p + ' ' + x.mp + '/' + x.top); }
      for (const p in r) { mp += r[p].mp; top += r[p].top; }
      if (Math.abs(mp * 2 - top) > 1e-9) bad.push(`match points ${mp} of ${top}: not half`);
      return bad;
    }, rec.boards, rec.movements, rec.pairs);
    if (res.length) fail(spec + ', results: ' + res.join(', '));
    // the TD corrects a score on the results page (✏️ İsim / skor düzelt): 3NT by North, 10 tricks, ♠A lead
    const k1 = Object.keys(rec.boards).find(k => k.startsWith('1_1_') && !rec.boards[k].notPlayed), b1 = +k1.split('_')[2];
    const fx = await f.evaluate(async (k1) => { startSession = async () => true; const askPw = async () => { for (let i = 0; i < 30 && !document.getElementById('tdPw'); i++) await new Promise(r => setTimeout(r, 100)); const i = document.getElementById('tdPw'); if (!i) return false; i.value = 'pw'; _tdPwRes('pw'); return true; }; await ccResultsPage(); const pe = ccNamesEdit('s'); if (!await askPw()) return 'Skoru düzelt did not ask the club password'; await pe; if (!document.querySelector('#ccLayer .sced')) return 'no ✏️ on the board rows';
      const cd0 = confirmDialog; confirmDialog = async () => true; await ccScoreEdit(k1); confirmDialog = cd0; if (getBoards()[k1]) return 'the old score was not deleted first'; if (!document.querySelector('#sceBox .bm3 .bm3-keys')) return 'the BridgeScore screen did not open'; if (boardForm.level != null) return 'the score screen was not empty'; bmSet('lvl', 3); bmSet('suit', 'NT'); bmGo(1); bmSet('decl', 'N'); await new Promise(r => setTimeout(r, 400)); bmSet('ls', '♠'); bmSet('lr', 'A'); await new Promise(r => setTimeout(r, 400)); bmSet('tr', 10); await new Promise(r => setTimeout(r, 400)); if (!document.querySelector('#sceBox .bm3-actions [onclick^="sceSave"]')) return 'no OK on the last step: ' + bmStepNo; await sceSave(); if (document.getElementById('sceBox')) return 'the score screen stayed open'; ccResultsClose && ccResultsClose(); return ''; }, k1);
    if (fx) fail(spec + ', results page: ' + fx);
    const want = await f.evaluate(b => calcScore(3, 'NT', 'N', 1, getVuln(b), ''), b1);
    const ab = (BM().archives.find(a => a && a.state && a.state._startedAt === started) || { boards: {} }).boards[k1], cb = BM().boards[k1];
    if (!ab || !cb || ab.nsScore !== want || cb.nsScore !== want || cb.contract !== '3NT N +1' || cb.lead !== '♠A') fail(`${spec}, results page: the TD's corrected score was not saved (${JSON.stringify(cb && [cb.contract, cb.nsScore, cb.lead])}, archive ${ab && ab.nsScore}, want ${want})`);
    // the TD's screen after the end (the user, 2026-12-19): a correction reaches the archive (the results) too; ✏️ deletes the old score first
    { const k2 = Object.keys(rec.boards).find(k => k !== k1 && !rec.boards[k].notPlayed);
      const r2 = await f.evaluate(async k2 => { await bmTdPut(k2, { contract: 'ADJ(A+/A-)', nsScore: 'A+', ewScore: 'A-', status: 'done', adjusted: true, td: true, time: new Date().toISOString() });
        window.confirmDialog = async () => true; if (typeof TDC !== 'undefined') TDC.arc = null; await tdcEdit(k2); for (let i = 0; i < 30 && !document.querySelector('.bm3 .bm3-keys'); i++) await new Promise(r => setTimeout(r, 100));
        return !!document.querySelector('.bm3 .bm3-keys') ? '' : 'no empty BridgeScore screen'; }, k2);
      const a2 = (BM().archives.find(a => a && a.state && a.state._startedAt === started) || { boards: {} }).boards;
      if (r2 || k2 in a2 || k2 in BM().boards) fail(`${spec}, TD screen after the end: ${r2 || 'the old score is still there (' + (k2 in a2 ? 'archive' : 'boards') + ')'}`); }
    // the federation's file (TD → Kayıtlar → 📤): a PBN with every board's results and the ranking
    const fed = await f.evaluate(async (nb, np, want) => { let txt = null; navigator.canShare = () => true; navigator.share = async o => { txt = await o.files[0].text(); };
      await ccFedFile(0); if (!txt) return 'no federation file';
      if (!/^% PBN 2\.1/.test(txt)) return 'not a PBN file';
      const boards = (txt.match(/^\[Board /gm) || []).length, st = (txt.match(/^\[ScoreTable /gm) || []).length, tot = txt.split('[TotalScoreTable')[1] || '';
      const rows = tot.split('\n\n')[0].split('\n').slice(1).filter(l => /^\d+ \d+ /.test(l)).length;
      if (boards !== nb || st !== nb) return `boards ${boards}/${st} of ${nb}`; if (rows !== np) return `ranking rows ${rows} of ${np}`;
      if (!txt.includes(' 3NT N 10 SA ' + want + ' ')) return 'the corrected result is not in it'; return ''; }, new Set(Object.keys(rec.boards).filter(k => !rec.boards[k].notPlayed).map(k => k.split('_')[2])).size, Object.values(rec.pairs).filter(p => !p.isPhantom).length, want);
    if (fed) fail(spec + ', federation file: ' + fed);
    // ⚖️ A · Average on the results page's correction screen (the user, 2026-12-19)
    { const ax = await f.evaluate(async k1 => { await ccResultsPage(); const cd0 = confirmDialog; confirmDialog = async () => true; await ccScoreEdit(k1); confirmDialog = cd0; if (!document.querySelector('#sceBox [onclick="bmSet(\'adj\')"]')) return 'no Average key on the correction screen'; bmSet('adj'); if (!document.querySelector('#sceBox .adjk')) return 'the Average screen did not open'; bmAdjSet('ns', 'A+'); bmAdjSet('ew', 'A-'); bmAdjOk(); for (let i = 0; i < 30 && document.getElementById('sceBox'); i++) await new Promise(r => setTimeout(r, 100)); if (document.getElementById('sceBox')) return 'the screen stayed open'; ccResultsClose && ccResultsClose(); return ''; }, k1);
      if (ax) fail(spec + ', results page Average: ' + ax);
      const ab2 = (BM().archives.find(a => a && a.state && a.state._startedAt === started) || { boards: {} }).boards[k1], cb2 = BM().boards[k1];
      if (!ab2 || !cb2 || cb2.contract !== 'ADJ(A+/A-)' || ab2.nsScore !== 'A+' || !cb2.adjusted) fail(`${spec}, results page Average was not saved (${JSON.stringify(cb2)}, archive ${ab2 && ab2.nsScore})`); }
    // 📅 Monthly ranking (the user, 2026-12-26): this tournament's month, a row per player
    { const mx = await f.evaluate(async () => { await ccMonthPage(); const t = document.querySelector('#ccLayer .rtabs a.on'); const n = document.querySelectorAll('#ccLayer table.rtg tbody tr').length;
        if (!document.querySelector('#ccLayer .mtn + div .wab')) return 'no WhatsApp button'; try { const c = ccShareImg(window._ccShare); if (!(c.height > 400)) return 'no picture'; } catch (e) { return 'picture: ' + e.message; } return (!t || !/📅/.test(t.textContent)) ? 'no monthly tab' : n ? '' : 'no players in the monthly ranking'; }).catch(e => e.message);
      if (mx) fail(spec + ', monthly ranking: ' + mx);
      if (process.env.CLUB_SHOT) { await page.screenshot({ path: process.env.CLUB_SHOT }); const u = await f.evaluate(() => ccShareImg(window._ccShare).toDataURL('image/png')); (await import('fs')).writeFileSync(process.env.CLUB_SHOT.replace(/\.png$/, '-wa.png'), Buffer.from(u.split(',')[1], 'base64')); } }
    // Neuberg: board 1 at three tables, board 2 at two → board 2's top 2 scaled to 4: (2+1)·3/2 − 1 = 3.5
    const nbx = await f.evaluate(() => { const M = { '1_1': { ns: 'a', ew: 'x' }, '1_2': { ns: 'b', ew: 'y' }, '1_3': { ns: 'c', ew: 'z' } };
      const B = { '1_1_1': { status: 'done', nsScore: 100 }, '2_1_1': { status: 'done', nsScore: 50 }, '3_1_1': { status: 'done', nsScore: 0 }, '1_1_2': { status: 'done', nsScore: 10 }, '2_1_2': { status: 'done', nsScore: 0 } };
      const r = calcMP(B, M), a = r.a || {}, y = r.y || {}; return a.mp === 7.5 && a.top === 8 && Math.abs(y.mp - 5.5) < 1e-9 && y.top === 8 ? '' : JSON.stringify([a, y]); });
    if (nbx) fail(spec + ', Neuberg: ' + nbx);
    console.log(`club test: ${spec}: ${r0.rounds} rounds, ${played} boards played, finished and archived`);
    summary.push(`${spec}: ${r0.rounds} tur, ${played} board ✓`);
  }
  ok = true;
} catch (e) {
  problems.unshift(e.message || String(e));
} finally {
  await browser.close(); server.close();
}
const real = problems.filter(p => !/favicon/i.test(p));
if (!ok || real.length) { console.error('club test FAILED:\n  ' + real.join('\n  ')); process.exit(1); }
console.log('club test: OK');
try { if (process.env.GITHUB_STEP_SUMMARY || process.env.CLUB_SUMMARY) fs.writeFileSync(process.env.CLUB_SUMMARY || 'club-summary.txt', summary.join('\n')); } catch (e) {}
