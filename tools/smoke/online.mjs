// The online tournament test (clubtour.js, as the club's members' tournament: Pazar Online): a real Chrome opens the app
// from this folder in several phones (pages) with one fake database in memory. A members' evening is ready to play:
// ONLINE_PAIRS pairs (default 2, one table), each human seat a phone, the empty seats robots. Every phone sits down
// (ctSit) and bids/plays its own seat with the robot's choice; the robots are played by whichever phone is at the table.
// Checks: every board is finished on every phone with the same result, the table never stands still longer than
// ONLINE_STALL seconds, and when the phone that plays the robots closes in the middle of a board (ONLINE_DROP=1, default)
// the others go on. Exit code 0 = fine. Run: node tools/smoke/online.mjs   (Chrome from CHROME, as smoke.mjs)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
// STALL: a closed phone keeps its seat 45 s (CT_AWAY) when its last move reached the database late, so 60 s
// ONLINE_REAL=<file>: a copy of a real tournament (ot/<club>.json as read from the database, e.g. Pazar Online): its own
// info (movement, boards, conventions, hand file), two pairs registered as members would, the plan made by the app itself
const REAL = process.env.ONLINE_REAL ? JSON.parse(fs.readFileSync(process.env.ONLINE_REAL, 'utf8')) : null, REAL_ID = REAL && Object.keys(REAL).find(k => REAL[k] && REAL[k].info && REAL[k].info.mem);
const BPR = REAL ? +REAL[REAL_ID].info.bpr : +process.env.ONLINE_BPR || 2, ROUNDS = +process.env.ONLINE_ROUNDS || 2, STALL = +process.env.ONLINE_STALL || 60, DROP = process.env.ONLINE_DROP !== '0';
const LOSS = +process.env.ONLINE_LOSS || 0;   // a share of the writes that never arrive (a bad mobile network)
const LAT = +process.env.ONLINE_LAT || 0;   // ms a table's action takes to reach the database
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const chrome = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/opt/pw-browsers/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => fs.existsSync(p) && !fs.statSync(p).isDirectory());
if (!chrome) { console.error('online test: no Chrome found (set CHROME)'); process.exit(1); }

// ONLINE_BO=1: 🌐 Bridge Online (ot/_bo, js/clubtour.js boJoin): Ayse taps Bridge Online and sits South, Bora takes
// North with 🤝 Be the partner on the home page, Cem East; the first BO_BOARDS boards (default 4) are played
const BO = process.env.ONLINE_BO === '1', BO_N = +process.env.BO_BOARDS || 4;
// ONLINE_PR=1: a convention-practice table on the database (js/clubtour.js prInvite/prWatch): Ayse practises Stayman at
// home, Bora taps Sit down at her (partner): Ayse's app deals Stayman boards, both sit; Cem takes East; BO_BOARDS are played
const PR = process.env.ONLINE_PR === '1' || process.env.ONLINE_PRO === '1', PRO = process.env.ONLINE_PRO === '1';
// the players: a pair of two phones and a pair of one phone with a robot partner
const HUM = [['ayse', 'Ayse'], ['bora', 'Bora'], ['cem', 'Cem']];
const CLUB = REAL ? (process.env.ONLINE_CLUB || 'alanya-bric-w6n4') : 'tstclub', TID = REAL ? REAL_ID : 'pazar', AT = Date.now() - 60e3;
const tree = {
  users: Object.fromEntries(HUM.map(([k, n]) => [k, { name: n, pin: 'p1', ts: 1 }])),
  ot: { [CLUB]: { [TID]: { info: { n: 'Test Online', cn: 'Test', mem: 1, at: AT, b: BPR * ROUNDS, bpr: BPR, mov: 'howell', sys: 'twoone', sc: 'mp' }, run: {} } } },
};
const P = [{ a: 'Ayse', b: 'Bora', ka: 'ayse', kb: 'bora' }, { a: 'Cem', b: 'Rasim', ka: 'cem', kb: '' }];
const rounds = [...Array(ROUNDS)].map(() => [[0, 1]]);
if (REAL) {
  const i = { ...REAL[TID].info, at: AT }; delete i.ts; if (process.env.ONLINE_TO) i.bt = 3;   // ONLINE_TO=1: 3 minutes a board, the players hold board 2 until its time runs out
  tree.ot = { [CLUB]: { [TID]: { info: i, run: {}, pairs: { pA: { a: 'Ayse', b: 'Bora', ka: 'ayse', kb: 'bora', d: AT, ts: 1, cs: 'sayc', cc: ['stayman', 'texas', 'gerber'], ds: 'twoone', dc: ['stayman', 'j2nt'] } }, seek: { cem: { n: 'Cem', m: 'Cem', d: AT, ts: 2, cs: 'acol', cc: ['stayman', 'bwk'] } } } } };
  tree.gate = { clubs: { [CLUB]: { bm: { playerdb: ['Ayse', 'Bora', 'Cem', 'Deniz'] } } } };
  console.log(`online: copy of ${CLUB}/${TID}: ${i.n}, ${i.mov}, ${i.b} boards, ${i.bpr} a round, ${(i.deals || []).length} deals from the file, ${(i.conv || []).length} conventions`);
} else
tree.ot[CLUB][TID].run[AT] = { plan: { pairs: P, rounds, mov: 'howell', bpr: BPR, sys: 'twoone', conv: [], sc: 'mp', seed: 12345, at: AT } };
if (PR) tree.ot = {};   // no members' tournament (its players would be seated there)
const segs = u => decodeURIComponent(new URL(u).pathname).replace(/\.json$/, '').split('/').filter(Boolean).filter((x, i) => !(i < 2 && (x === 'test' || x === 'dev')));
const getP = s => s.reduce((o, k) => o && typeof o === 'object' ? o[k] : undefined, tree);
const setP = (s, v) => { let o = tree; for (let i = 0; i < s.length - 1; i++) { if (!o[s[i]] || typeof o[s[i]] !== 'object') o[s[i]] = {}; o = o[s[i]]; } if (v === null) delete o[s[s.length - 1]]; else o[s[s.length - 1]] = v; };
let writes = 0, lost = 0, refused = 0; const gets = { q: 0, full: 0, bytes: 0 };

// the server's time ({".sv":"timestamp"}) as Firebase writes it
const svT = v => Array.isArray(v) ? v.map(svT) : v && typeof v === 'object' ? (v['.sv'] === 'timestamp' ? Date.now() : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, svT(x)]))) : v;
const problems = [], wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--disable-gpu'] });
let ok = false;
async function phone(k, n) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();   // each phone its own storage
  await page.setViewport(process.env.ONLINE_VP ? { width: +process.env.ONLINE_VP.split('x')[0], height: +process.env.ONLINE_VP.split('x')[1] } : { width: 412, height: 860 });   // ONLINE_VP=1000x625: a tablet
  if (process.env.ONLINE_NEW) await page.evaluateOnNewDocument(() => { try { localStorage.setItem('bp-ctnew', '1'); } catch (e) {} });   // ONLINE_NEW=1: the new table look (ctNewLook)
  if (process.env.ONLINE_ES === '0') await page.evaluateOnNewDocument(() => { window.__noES = 1; });
  await page.evaluateOnNewDocument((k, n) => {
    // the live stream (Net.Cloud.listen): a stand-in that reads the path every 250 ms and says 'put' when it changed
    // (ONLINE_ES=0: no stream, polling only)
    if (window.__noES) window.EventSource = undefined;
    else window.EventSource = class { constructor(u) { this.u = u; this.h = {}; this.readyState = 1; let last = null; const go = async () => { if (this.readyState === 2) return; try { const t = await (await fetch(this.u + (this.u.includes('?') ? '&' : '?') + 'es=1')).text(); if (t !== last) { last = t; (this.h.put || []).forEach(f => f({ data: JSON.stringify({ path: '/', data: JSON.parse(t) }) })); } } catch (e) {} this.tm = setTimeout(go, 250); }; setTimeout(() => { this.onopen && this.onopen(); go(); }, 50); } addEventListener(e, f) { (this.h[e] = this.h[e] || []).push(f); } close() { this.readyState = 2; clearTimeout(this.tm); } };
    try { localStorage.setItem('bridge-table-name', n); localStorage.setItem('bric-masasi-v2', JSON.stringify({ pinH: 'p1', lang: 'tr', speed: 2, seen: 1, welcome: 1 })); localStorage.setItem('bridge-auth-rt', 'rt-' + k); } catch (e) {}
  }, k, n);
  await page.setRequestInterception(true);
  page.on('request', r => {
    const u = r.url(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,PUT,PATCH,DELETE,POST,OPTIONS', 'Access-Control-Allow-Headers': '*' };
    if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
    if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors });
    if (/securetoken|identitytoolkit/.test(u)) return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ id_token: 't-' + k, refresh_token: 'rt-' + k, user_id: 'u-' + k, expires_in: '3600', idToken: 't-' + k, refreshToken: 'rt-' + k, localId: 'u-' + k, expiresIn: '3600' }) });
    if (/firebasedatabase\.app/.test(u)) {
      const s = segs(u), m = r.method(), v = r.postData() ? svT(JSON.parse(r.postData())) : null;
      if (m !== 'GET') {
        writes++;
        // a table's action is written once (the rule !data.exists()): a second copy is refused
        if (m === 'PUT' && s[0] === 'ot' && s[s.length - 2] === 'a' && getP(s) != null) { refused++; return r.respond({ status: 401, headers: cors, contentType: 'application/json', body: '{"error":"Permission denied"}' }); }
        if (LOSS && s[0] === 'ot' && s[s.length - 2] === 'a' && Math.random() < LOSS) { lost++; return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(v) }); }   // said fine, never stored
      }
      // ONLINE_LAT=<ms>: a table's action reaches the database late (a slow mobile network)
      if (LAT && m === 'PUT' && s[0] === 'ot' && s[s.length - 2] === 'a') return setTimeout(() => { if (getP(s) != null) return r.respond({ status: 401, headers: cors, contentType: 'application/json', body: '{"error":"Permission denied"}' }); setP(s, v); r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(v) }); }, LAT);
      if (m === 'PUT') setP(s, v); else if (m === 'DELETE') setP(s, null);
      else if (m === 'PATCH') { const o = getP(s) || {}; for (const x in v) { if (v[x] === null) delete o[x]; else o[x] = v[x]; } setP(s, o); }
      // a query as Firebase answers it: orderBy "$key" + startAt "n" → only the numbers from n, as an object
      let out = m === 'GET' ? getP(s) ?? null : v; const q = new URL(u).searchParams;
      if (q.get('es')) return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(out) });   // the stand-in stream
      if (m === 'GET' && q.get('shallow') === 'true' && out && typeof out === 'object') { const o = {}; for (const kk of Object.keys(out)) o[kk] = true; out = o; }
      if (m === 'GET' && q.get('orderBy') === '"$key"' && q.get('startAt') && out && typeof out === 'object') { gets.q++; const from = +JSON.parse(q.get('startAt')); const o = {}; for (const [kk, vv] of Object.entries(out)) if (vv != null && +kk >= from) o[kk] = vv; out = Object.keys(o).length ? o : null; }
      else if (m === 'GET' && s[0] === 'ot' && s[s.length - 1] === 'a') gets.full++;
      if (m === 'GET') gets.bytes += JSON.stringify(out).length;
      return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(out) });
    }
    r.abort();
  });
  page.on('pageerror', e => problems.push(n + ' page error: ' + (e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/i.test(m.text())) problems.push(n + ' console: ' + m.text()); });
  await page.goto(base + '?lang=tr', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => typeof G !== 'undefined' && typeof ctSit === 'function' && typeof Net !== 'undefined', { timeout: 30000 });
  await page.evaluate(async () => {
    try { closeOv(); } catch (e) {} SET.speed = 2; SET.pinH = 'p1';
    if (typeof BOT_OPT !== 'undefined') Object.assign(BOT_OPT, { budget: 80, maxSamples: 10, minSamples: 4, cap: 400 });
    await ctLoad(true);
  });
  return { page, k, n };
}
// each phone plays its own seat (the robot's choice, as a player would) and reports where its table is
const step = p => p.page.evaluate(() => {
  try { if (ui.overlay && ui.overlay !== 'ctbm') closeOv(); } catch (e) {}
  const t = CT.tbl; if (!t || !G || !G.ct) return { none: 1 };
  if (window.__hold && G.ct.i === 1 && G.phase !== 'done') return { i: G.ct.i, r: t.r, step: ctStep(), phase: G.phase, res: null, n: t.n, runner: ctRunner(), hold: 1 };
  if (G.phase === 'bid') { const s = bidTurn(); if (ctControls(s)) { const r = E.aiBid(G.auction, s, G.deal[s], G.cards); makeCall(s, r.call, r.m); } }
  else if (G.phase === 'play') { const g = G.play; if (g.trick.length < 4 && ctControls(g.turn) && g.hands[g.turn].length) playCard(g.turn, E.aiPlay(g, g.turn, { budget: 60, maxSamples: 10, cap: 400 })); }
  return { i: G.ct.i, r: t.r, step: ctStep(), phase: G.phase, res: G.result ? (G.result.to ? 'TO:' + G.result.to.join('') : G.result.passed ? 'P' : G.result.ns) : null, n: t.n, runner: ctRunner() };
});
try {
  const phones = [];
  for (const [k, n] of HUM) phones.push(await phone(k, n));
  if (PR) {
    await phones[0].page.evaluate(() => { SET.practice = 'stayman'; SET.conv.stayman = true; });
    if (PRO) {   // ONLINE_PRO=1: Ayse's ▶ Start opens the table on the database by itself; Bora sits down at once (no answer from Ayse's phone)
      await phones[0].page.evaluate(async () => { resume(); for (let i = 0; i < 80 && !CT.tbl; i++) await new Promise(r => setTimeout(r, 250)); });
      const id0 = Object.keys(tree.ot._bo || {})[0]; if (!id0) throw new Error('▶ Start did not open a practice table');
      await phones[0].page.evaluate(() => { document.hidden; });
      const ok = await phones[1].page.evaluate(async id => { await boLoad(true); const h = Net.tablesHtml(); await ctTakeSeat('_bo|' + id + '|0|b|0'); for (let i = 0; i < 40 && !CT.tbl; i++) await new Promise(r => setTimeout(r, 250)); return { tbl: !!CT.tbl, listed: h.includes('data-boopen="' + id + '"') }; }, id0);
      if (!ok.tbl) throw new Error('Bora could not sit: ' + JSON.stringify(ok));
      if (!ok.listed) problems.push('the practice table is not in Open tables');
    } else {
    await phones[1].page.evaluate(() => { prInvite('Ayse', 'p', 'stayman'); });
    for (let i = 0; i < 120; i++) { await wait(500); const a = await Promise.all(phones.slice(0, 2).map(p => p.page.evaluate(() => !!CT.tbl))); if (a.every(Boolean)) break; }
    }
    const id = Object.keys(tree.ot._bo || {})[0]; if (!id) throw new Error('no practice table');
    const d = await phones[2].page.evaluate(async id => { await boLoad(true); const h = Net.tablesHtml ? '' : ''; await ctTakeSeat('_bo|' + id + '|1|a|0'); for (let i = 0; i < 40 && !CT.tbl; i++) await new Promise(r => setTimeout(r, 250)); return !!CT.tbl; }, id);
    const st = await Promise.all(phones.map(p => p.page.evaluate(() => CT.tbl ? CT.tbl.seat : null)));
    const rr = tree.ot._bo[id].run || {}, pl = (rr[Object.keys(rr)[0]] || {}).plan || {};
    if (!pl.deals) console.log('practice debug', JSON.stringify(tree.ot._bo).slice(0, 600), JSON.stringify(await phones[0].page.evaluate(() => ({ busy: PR.busy, seen: [...PR.seen], prac: pracList(), me: ctMe(), on: Net.Cloud.on, nst: Net.st.on, tbl: !!CT.tbl, hid: document.hidden, nm: myNm() }))));
    console.log(`online: practice table ${id}: seats ${st.join(',')}, ${(pl.deals || []).length} Stayman deals in the plan`);
    if (!d || st[0] !== 2 || st[1] !== 0 || st[2] !== 1 || !(pl.deals || []).length) throw new Error('practice table: ' + JSON.stringify({ d, st, n: (pl.deals || []).length }));
    const b1 = await phones[1].page.evaluate(() => G && G.deal && E.dealKey(G.deal));
    const want = await phones[1].page.evaluate(dl => E.dealKey(ctPbnDeal(dl)), pl.deals[0]);
    if (b1 !== want) problems.push('board 1 is not the practice deal');
  } else
  if (BO) {
    await phones[0].page.evaluate(async () => { SET.boCard = Date.now(); await boJoin(); for (let i = 0; i < 40 && !CT.tbl; i++) await new Promise(r => setTimeout(r, 250)); });
    const id = Object.keys((tree.ot._bo) || {})[0]; if (!id) throw new Error('the trial table was not opened');
    const seatsOf = { bora: '0|b', cem: '1|a' };
    for (const p of phones.slice(1)) {
      if (process.env.ONLINE_JUMP && p.k === 'cem') await p.page.evaluate(() => { localStorage.setItem('bp-bo', JSON.stringify({ d: boDay(), n: 40 })); });   // Cem had the day's first 40 deals: the table jumps on
      const d = await p.page.evaluate(async (id, sv) => { SET.boCard = Date.now(); await boLoad(true); const h = boHomeHtml(), pa = h.includes('data-boseat="' + id + '|0_b"');
        if (sv === '0|b') await boPartner(id + '|0_b'); else await ctTakeSeat('_bo|' + id + '|' + sv + '|0');
        for (let i = 0; i < 40 && !CT.tbl; i++) await new Promise(r => setTimeout(r, 250)); return { listed: sv !== '0|b' || pa, home: h.slice(0, 600), tbl: !!CT.tbl, seat: CT.tbl && CT.tbl.seat }; }, id, seatsOf[p.k]);
      if (!d.listed) throw new Error(p.n + ': no Be the partner on the home page: ' + d.home);
      if (!d.tbl) throw new Error(p.n + ' could not sit: ' + JSON.stringify(d));
    }
    const s0 = await phones[0].page.evaluate(() => ({ tbl: !!CT.tbl, seat: CT.tbl && CT.tbl.seat })); if (!s0.tbl || s0.seat !== 2) throw new Error('Ayse is not South at her table: ' + JSON.stringify(s0));
    if (process.env.ONLINE_BACK) {   // the phone reopens the app (no Home pressed): Bora is seated at his table again by itself
      await wait(6000); await phones[1].page.reload(); await phones[1].page.waitForFunction(() => typeof SET !== 'undefined' && typeof ctSit === 'function'); await phones[1].page.evaluate(() => { SET.speed = 2; SET.pinH = 'p1'; }); const t0 = Date.now();
      let back = null; for (let i = 0; i < 60 && !back; i++) { await wait(1000); back = await phones[1].page.evaluate(() => CT.tbl && !CT.tbl.watch ? CT.tbl.seat : null).catch(() => null); }
      if (back == null) console.log('back debug', JSON.stringify(await phones[1].page.evaluate(async () => { let L = null; try { L = JSON.parse(localStorage.getItem('bp-bolast')); } catch (e) {} await boLoad(true); const x = L && ctFind(L.k); return { L, me: ctMe(), nm: myNm(), noAuto: CT.noAuto, busy: CT.autoBusy, wait: CT.waiting, on: Net.Cloud.on, vis: document.visibilityState, G: G && [G.id, G.phase], onl: typeof online === 'function' && online(), x: !!x, plan: !!(x && x.plan), pair: x && x.plan ? ctMyPair(x.plan) : null, cur: x && x.plan ? ctCurRound(x.plan, x.run && x.run.t) : null, kick: x && x.run && x.run.kick, tbl: CT.tbl ? { k: CT.tbl.key, w: CT.tbl.watch } : null, bb: await boBack().then(v => v, e => 'ERR ' + e), tbl2: !!CT.tbl }; })));
      console.log(`online: Bora's app reopened: ${back != null ? 'back at the table, seat ' + back + ', ' + Math.round((Date.now() - t0) / 1000) + ' s' : 'NOT back'}`);
      if (back !== 0) problems.push('Bora was not seated again after the app reopened');
    }
  } else
  for (const p of phones) { const d = await p.page.evaluate(async k => { const x = ctFind(k); let se = 'ok'; try { await ctSession(); } catch (e) { se = String(e); } await ctSit(k); return { found: !!x, plan: !!(x && x.plan), pair: x && x.plan ? ctMyPair(x.plan) : null, me: ctMe(), se, all: Object.keys(CT.all || {}), tbl: !!CT.tbl }; }, CLUB + '|' + TID); if (!d.tbl) throw new Error(p.n + ' could not sit: ' + JSON.stringify(d)); }
  if (REAL) {   // each pair's own convention card at the table (registration cs/cc)
    const c = await phones[0].page.evaluate(() => { const t = CT.tbl, P = t.plan.rounds[t.r][t.ti].map(i => t.plan.pairs[i]); return { names: P.map(p => p.a + '-' + p.b), sys: G.cards.map(x => x.sys), tx: G.cards.map(x => !!x.conv.texas), bwk: G.cards.map(x => !!x.conv.bwk), j2: G.cards.map(x => !!x.conv.j2nt) }; });
    console.log('online: cards at the table (N E S W): ' + JSON.stringify(c));
    const A = c.names.findIndex(n => n.startsWith('Ayse')), sa = A === 0 ? 2 : 1, sb = A === 0 ? 0 : 3, sc = A === 0 ? 1 : 2, sd = A === 0 ? 3 : 0;   // Ayse (a): South/East, Bora (b): North/West
    if (c.sys.length !== 4 || c.sys[sa] !== 'sayc' || !c.tx[sa] || c.sys[sb] !== 'twoone' || !c.j2[sb] || c.sys[sc] !== 'acol' || c.sys[sd] !== 'acol' || !c.bwk[sc]) problems.push('cards: ' + JSON.stringify(c));
  }
  if (!BO && !PR) {   // talking: the table's chat (a set phrase), calling the TD, the TD's announcement on every table
    await phones[2].page.evaluate(k => { localStorage.setItem('bp-cpw:' + k.split('|')[0], 'x'); }, CLUB + '|' + TID);
    const my = await Promise.all(phones.map(p => p.page.evaluate(() => CT.tbl && CT.tbl.tid)));
    const j = my.findIndex((v, i) => i > 0 && v === my[0]);
    await phones[0].page.evaluate(async () => { await ctChSay({ p: 1 }); closeOv(); });
    await wait(2500);
    const got = j < 0 ? 'none' : await phones[j].page.evaluate(() => (CT.chL || []).map(m => m.p).join(','));
    await phones[1].page.evaluate(async () => { await ctTdCall(0); });
    const calls = await phones[2].page.evaluate(async k => { await ctTdWatch(); return (CT.calls[k] || []).length; }, CLUB + '|' + TID);
    await phones[2].page.evaluate(async k => { await ctLoad(true); ctTdPanel(k); $('ctAnnIn').value = 'Round 2 in 5 minutes'; await ctAnnSend(k); closeOv(); }, CLUB + '|' + TID);
    const ann = await phones[0].page.evaluate(async () => { await ctAnnCheck(CT.tbl); const a = $('ctAnn'); const s = a ? a.textContent : ''; if (a) a.remove(); return s; });
    // the board clock: a made-up list with the server's times — North-South held the board up → NS A-, EW A+
    const clk = await phones[0].page.evaluate(() => {
      const t = CT.tbl, b0 = t.boards[0], dl = E.dealerOf(b0), T0 = 1e12, L = [];
      L.push({ s: dl, c: 'P', ts: T0 });   // the board starts with its first call
      for (let k = 1; k < 3; k++) { const s = (dl + k) % 4; L.push({ s, c: 'P', ts: T0 + k * (s % 2 ? 2e3 : 100e3) }); }
      const early = ctLine(L.concat([{ s: 9, to: 1, lim: 6, ts: T0 + 3 * 60e3 }]), t.plan, t.r, t.ti)[0];
      const late = ctLine(L.concat([{ s: 9, to: 1, lim: 6, ts: T0 + 7 * 60e3 }]), t.plan, t.r, t.ti)[0];
      const hs = ctHeadStep(t.plan, t.r, L.concat([{ s: 9, to: 1, lim: 6, ts: T0 + 7 * 60e3 }]), {}, t.ti);
      const x = { plan: { pairs: [{}, {}, {}, {}], rounds: [[[0, 1], [2, 3]]], bpr: 1 }, i: {}, run: { t: { '0_0': { res: { 1: { to: ['A-', 'A+'], ns: 0 } } }, '0_1': { res: { 1: { c: [4, 3, 0, 0], tr: 10, ns: 420 } } } } } };
      const sc = ctScore(x, false).rank.map(r => r.k + ':' + Math.round(r.pct)).join(' ');
      return { early: early.to, late: late.to, ns: late.sum.map(v => Math.round(v / 1000)), hs: hs && hs.v && hs.v.to, sc };
    });
    console.log('online: clock: ' + JSON.stringify(clk));
    if (clk.early || !clk.late || clk.hs + '' !== clk.late + '' || (clk.late[0] !== (clk.ns[0] > clk.ns[1] ? 'A-' : 'A+'))) problems.push('clock: ' + JSON.stringify(clk));
    console.log(`online: talk: phrase seen ${got}, TD calls ${calls}, announcement "${ann}"`);
    if (!/1/.test(got) || calls < 1 || !/Round 2/.test(ann)) problems.push('talk: ' + JSON.stringify({ got, calls, ann }));
  }
  let alive = phones.slice(), last = Date.now(), lastStep = -1, maxGap = 0, dropped = false;
  const results = {};   // board → { phone: result }
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > 900e3) throw new Error('not over in 15 minutes');
    await wait(400);
    const S = await Promise.all(alive.map(p => step(p).catch(e => ({ err: String(e) }))));
    let top = -1, roundDone = true;
    S.forEach((s, j) => {
      if (s.err) problems.push(alive[j].n + ': ' + s.err);
      if (s.none) return;
      const g = s.r * 100000 + s.step; if (g > top) top = g;
      if (s.phase === 'done') { const key = s.r + '/' + s.i; (results[key] = results[key] || {})[alive[j].n] = s.res; }
    });
    if (process.env.ONLINE_LOG && Date.now() - (globalThis._lg || 0) > 15e3) { globalThis._lg = Date.now(); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s:`, S.map(s => s.none ? '-' : `r${s.r} b${s.i} ${s.phase} ${s.step} n${s.n}`).join(' | '), `lost ${lost} refused ${refused}`); }
    if (process.env.ONLINE_CLAIM) for (const q of alive) await q.page.evaluate(UNDO2 => {   // a claim at 4 cards and one take-back (each once, on the first phone able); the other side accepts
      if (window.__clI) return;
      if (UNDO2) window.__unMax = 2;   // ONLINE_UNDO2: Undo pressed twice in a row (the user, 2026-12-28: the game froze)
      window.__clI = setInterval(() => {
        for (const [sel, k] of [['[data-ctclq="1"]', '__clA'], ['[data-ctunq="1"]', '__unA']]) { const b = document.querySelector('#ov:not([hidden]) ' + sel); if (b) { b.click(); window[k] = (window[k] || 0) + 1; } }
        try {
          if ((window.__unDone || 0) < (window.__unMax || 1) && typeof ctUndoable === 'function' && G && G.phase === 'play' && G.play && G.play.history.length >= 2 && ctUndoable()) { window.__unDone = (window.__unDone || 0) + 1; ctUndoAsk(); }
          if (!window.__clDone && typeof ctClaimable === 'function' && ctClaimable() && G.play.hands[G.play.turn].length <= 5) { window.__clDone = 1; const g = G.play, v = E.ddFull(g.hands, g.leader, sideOf(g.turn), g.trump, 3e6); ctClaim(v == null ? 0 : v); }
        } catch (e) {}
      }, 60);
    }, !!process.env.ONLINE_UNDO2).catch(() => {});
    if (process.env.ONLINE_MINE && !globalThis._mine && Object.keys(results).length >= 1) { globalThis._mine = 1; await alive[0].page.evaluate(() => { const b = document.getElementById('bCtSc'); if (b) b.click(); }); await new Promise(r => setTimeout(r, 800)); await alive[0].page.screenshot({ path: process.env.ONLINE_MINE }); await alive[0].page.evaluate(() => { const b = document.getElementById('oClose'); if (b) b.click(); }); }
    if (process.env.ONLINE_SHOTS && Date.now() - (globalThis._shotAt || 0) > 4e3) { const ph = await alive[0].page.evaluate(() => G && G.phase).catch(() => ''), C = globalThis._shotN = globalThis._shotN || {}; if ((C[ph] || 0) < (ph === 'bid' ? 3 : ph === 'play' ? 4 : ph === 'done' ? 1 : 0)) { C[ph] = (C[ph] || 0) + 1; globalThis._shotAt = Date.now(); await alive[0].page.screenshot({ path: process.env.ONLINE_SHOTS + ph + C[ph] + '.png' }); } }   // ONLINE_SHOTS=<prefix>: pictures while bidding, playing, done
    if (process.env.ONLINE_SHOT && !globalThis._shot && Date.now() - t0 > 25e3) { globalThis._shot = 1; await alive[0].page.screenshot({ path: process.env.ONLINE_SHOT }); }
    if (process.env.ONLINE_TO && !globalThis._held && S.some(s => s.i === 1 && s.r === 0 && s.phase !== 'done')) { globalThis._held = Date.now(); for (const p of alive) await p.page.evaluate(() => { window.__hold = 1; }); console.log('online: everybody holds board 2 (3 minutes a board)'); }
    if (globalThis._held) { last = Date.now(); const r2 = results['0/1']; if (r2 && Object.keys(r2).length >= alive.length && !globalThis._hd) { globalThis._hd = 1; console.log(`online: board 2 ended after ${((Date.now() - globalThis._held) / 1000).toFixed(0)} s: ${JSON.stringify(r2)}`); if (!Object.values(r2).every(v => /^TO:/.test(v))) problems.push('time-out: ' + JSON.stringify(r2)); for (const p of alive) await p.page.evaluate(() => { window.__hold = 0; }); globalThis._held = 0; } if (Date.now() - (globalThis._held || Date.now()) > 330e3) throw new Error('board 2 did not end when its time ran out'); }
    if (top > lastStep) { maxGap = Math.max(maxGap, (Date.now() - last) / 1000); last = Date.now(); lastStep = top; }
    if ((Date.now() - last) / 1000 > STALL) {
      const info = await Promise.all(alive.map(p => p.page.evaluate(() => ({ phase: G && G.phase, st: G && G.ct ? ctStep() : null, turn: G && (G.phase === 'bid' ? bidTurn() : G.play && G.play.turn), who: G && G.ct ? ctWho(G.phase === 'bid' ? bidTurn() : G.play && G.play.turn) : null, runner: ctRunner(), stuck: ctStuck(), status: (document.getElementById('status') || {}).textContent, n: CT.tbl && CT.tbl.n, holes: CT.tbl && CT.tbl.holes, wait: CT.tbl && CT.tbl.wait, busy: CT.tbl && CT.tbl.busy, bk: CT.tbl && CT.tbl.bk, bot: [Bot.key, Bot.pend, Bot.at && Date.now() - Bot.at, !!Bot.w], es: !!(CT.es && CT.es.live()), trick: G && G.play && G.play.trick.map(x => x.s + ':' + x.c), hb: CT.tbl && CT.tbl.hb, acts: process.env.ONLINE_CLAIM ? JSON.stringify((CT.tbl && CT.tbl.acts || []).slice(-8).map(a => a && Object.fromEntries(Object.entries(a).filter(([k]) => k !== 'ts')))) + ' cq=' + JSON.stringify(CT.tbl && CT.tbl.cq) + ' uq=' + JSON.stringify(CT.tbl && CT.tbl.uq) + ' cards=' + (G && G.play ? G.play.hands.map(h => h.length).join('') : '') : '', ctl: G && G.play ? ctControls(G.play.turn) : null, uc: G && G.play ? userControls(G.play.turn) : null }))));
      const dg = await alive[alive.length - 1].page.evaluate(async () => { const g = G.play, t = g ? g.turn : bidTurn(); if (!g) return 'bid'; const pre = JSON.stringify({ hl: g.hands.map(h => h.length), h2: g.hands[t], trick: g.trick, hist: g.history.length, decl: g.contract && g.contract.decl, deal2: G.deal[t], key: Bot.key, cached: await Promise.race([Bot.p, new Promise(r => setTimeout(() => r('pending'), 500))]).catch(e => 'rej') }); const a = await Promise.race([robotCardAsync(g, t).then(c => 'card ' + c, e => 'err ' + (e && e.stack || e)), new Promise(r => setTimeout(() => r('timeout'), 15000))]); let b; try { b = 'rc ' + robotCard(g, t); } catch (e) { b = 'rc err ' + (e && e.stack || e); } let c; try { c = 'ai ' + E.aiPlay(g, t, { budget: 40, maxSamples: 6, cap: 200 }); } catch (e) { c = 'ai err ' + (e && e.stack || e); } return [pre, a, b, c, 'legal ' + E.legalFor(g, t).join(','), G.play === g].join(' | '); }).catch(e => 'eval ' + e.message);
      console.log('diag:', dg);
      const srv = getP(['ot', '_bo']); try { const id = Object.keys(srv)[0], r = srv[id].run, d = Object.keys(r)[0]; console.log('server actions:', Object.keys(r[d].t['0_0'].a || {}).length, JSON.stringify(Object.entries(r[d].t['0_0'].a || {}).slice(-3)), 'hb', JSON.stringify(r[d].hb)); } catch (e) {}
      throw new Error(`the table stood still ${STALL} s: ` + JSON.stringify(info));
    }
    // the phone that plays the robots closes in the middle of the first board's play
    if (DROP && !dropped && S.some(s => s.phase === 'play' && s.i === 0 && s.r === 0)) {
      const rk = S.find(s => s.runner).runner, j = alive.findIndex(p => p.k === rk);
      if (j >= 0 && alive.length > 2) { dropped = true; console.log(`online: ${alive[j].n} (plays the robots) closes the app`); await alive[j].page.close(); alive.splice(j, 1); last = Date.now(); continue; }
    }
    if (BO || PR) { if (Object.keys(results).length >= BO_N && S.every(s => s.phase === 'done' || s.i >= BO_N)) break; continue; }
    const fin = await alive[0].page.evaluate(() => !!(CT.tbl && G && G.ct && G.phase === 'done' && G.ct.i + 1 >= CT.tbl.boards.length));
    if (fin && S.every(s => s.phase === 'done' && s.i === S[0].i && s.r === S[0].r)) {
      const r = S[0].r;
      if (r + 1 >= ROUNDS) break;
      for (const p of alive) await p.page.evaluate((k, r) => { ctSit(k, r); }, CLUB + '|' + TID, r + 1).catch(() => {});
      await wait(3000); last = Date.now();
    }
  }
  if (process.env.ONLINE_CLAIM) { const c = await Promise.all(alive.map(q => q.page.evaluate(() => [window.__clDone || 0, window.__clA || 0, window.__unDone || 0, window.__unA || 0, (CT.tbl && (CT.tbl.acts || []).filter(a => a && (a.cq != null || a.ok === 1 || a.cr || a.uq != null || a.ur)).map(a => a.cq != null ? 'q' + a.cq : a.uq != null ? 'u' + a.uq : a.uk != null ? 'uok' + a.uk : a.ok ? 'ok' + a.cl : 'no').join(',')) || '']).catch(() => null))); console.log('online: claim', JSON.stringify(c)); }
  // every board: the same result on every phone that saw it end
  const bad = Object.entries(results).filter(([, v]) => new Set(Object.values(v).map(String)).size > 1);
  if (bad.length) throw new Error('different results: ' + JSON.stringify(bad));
  const nb = Object.keys(results).length;
  if (process.env.ONLINE_JUMP) { const bj = await Promise.all(alive.map(q => q.page.evaluate(() => JSON.stringify((CT.tbl && CT.tbl.plan && CT.tbl.plan.bj) || null)))); console.log('online: jump ' + bj.join(' ')); if (new Set(bj).size !== 1 || !/"2":48/.test(bj[0])) problems.push('jump: ' + bj.join(' ')); }
  if (nb < (BO || PR ? BO_N : ROUNDS * BPR)) throw new Error(`only ${nb} boards ended (${BO || PR ? BO_N : ROUNDS * BPR} expected)`);
  if (BO && !dropped) {   // closing the trial table: only its opener has the button; every other phone goes home
    const own = await Promise.all(phones.map(p => p.page.evaluate(() => boOwn(CT.tbl && CT.tbl.id))));
    const id = await phones[0].page.evaluate(() => CT.tbl && CT.tbl.id);
    await phones[0].page.evaluate(async id => { await boClose(id); }, id);
    await Promise.all(phones.slice(1).map(p => p.page.evaluate(async () => { await ctBeat(); })));
    const gone = await Promise.all(phones.map(p => p.page.evaluate(() => !CT.tbl)));
    const listed = await phones[1].page.evaluate(async () => { CT.boAt = 0; await boLoad(true); return /data-boseat|data-boback/.test(boHomeHtml()); });
    console.log(`online: close: owner ${own.join(',')}, gone ${gone.join(',')}, listed ${listed}`);
    if (!own[0] || own.slice(1).some(Boolean) || gone.some(g => !g) || listed) problems.push('close: ' + JSON.stringify({ own, gone, listed }));
  }
  if (PRO) { const id = Object.keys(tree.ot._bo || {})[0], rr = tree.ot._bo[id].run || {}, R0 = rr[Object.keys(rr)[0]] || {}, dl = ((R0.seats || {})._dl || {}).d || [];
    console.log(`online: practice deals dealt on the way (seats/_dl): ${dl.length}`);
    if (!dl.length) problems.push('no practice deals were dealt on the way');
    const k5 = await alive[0].page.evaluate(() => CT.tbl && CT.tbl.plan && (CT.tbl.plan.deals || []).filter(Boolean).length); if (!(k5 >= 4)) problems.push('the table does not see the later deals: ' + k5); }
  console.log(`online: ${nb} boards on ${alive.length} phones${dropped ? ' (one phone closed during board 1)' : ''}, the longest wait for a move ${maxGap.toFixed(1)} s, ${((Date.now() - t0) / 1000).toFixed(0)} s in all; writes ${writes}, refused copies ${refused}, lost ${lost}; reads: new-only ${gets.q}, whole list ${gets.full}, ${(gets.bytes / 1024).toFixed(0)} kB`);
  if (problems.length) throw new Error(problems.slice(0, 5).join(' | '));
  ok = true;
} catch (e) { console.error('online: FAILED — ' + (e.message || e), (e.stack || '').split('\n').slice(0, 4).join(' / ')); if (problems.length) console.error(problems.slice(0, 8).join('\n')); }
await browser.close(); server.close();
console.log(ok ? 'online: OK' : 'online: BROKEN');
process.exit(ok ? 0 : 1);
