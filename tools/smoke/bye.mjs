// The BridgeScore and the bye (the user, 2026-12-14, before Alanya's 4½-table Howell): the pair whose phone holds a table's
// BridgeScore sits out the next round. Two phones (separate browsers, each signed in with a player's name):
//   phone A (a player of pair X) holds table T in round r; X sits out round r+1, then plays again in round r+2;
//   phone B (a player of pair Y, coming to table T in round r+1) opens table T there.
// Checked: A's round-end screen says it sits out; in round r+1 A holds no table and shows "sits out"; B takes table T
// and enters its scores; in round r+2 A goes to X's new table and takes its BridgeScore.
// Run: node tools/smoke/bye.mjs   (BYE_TOURN="Howell 4½ masa 3x24" by default)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
if (!chrome) { console.error('bye test: no Chrome found (set CHROME)'); process.exit(1); }

const tree = { gate: { clubs: { tst: { info: { name: 'Test kulübü', owner: 'tester' }, bm: {} } } } };
const segs = u => decodeURIComponent(new URL(u).pathname).replace(/\.json$/, '').split('/').filter(Boolean).filter((x, i) => !(i < 2 && (x === 'test' || x === 'dev')));
const getP = s => s.reduce((o, k) => o && typeof o === 'object' ? o[k] : undefined, tree);
const setP = (s, v) => { let o = tree; for (let i = 0; i < s.length - 1; i++) { if (!o[s[i]] || typeof o[s[i]] !== 'object') o[s[i]] = {}; o = o[s[i]]; } if (v === null) delete o[s[s.length - 1]]; else o[s[s.length - 1]] = v; };
const BM = () => tree.gate.clubs.tst.bm;
const wait = ms => new Promise(r => setTimeout(r, ms));
const problems = [], fail = m => { throw new Error(m); }, log = m => console.log('bye test: ' + m);

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 300000, args: ['--no-sandbox', '--disable-gpu'] });
async function phone(name) {
  const ctx = await browser.createBrowserContext();   // its own storage: its own device id and seat record
  const page = await ctx.newPage(); await page.setViewport({ width: 412, height: 860 });
  await page.evaluateOnNewDocument(n => {
    window.EventSource = undefined;
    const def = (k, v) => Object.defineProperty(window, k, { get() { return v; }, set() {}, configurable: true });
    def('bridgeUser', () => ({ key: n.toLowerCase().replace(/\W/g, ''), name: n })); def('bridgeSession', async () => true); def('_getAuthToken', async () => 'tok');
    try { localStorage.setItem('bricskor_language', 'tr'); } catch (e) {}
  }, name);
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
  page.on('pageerror', e => problems.push(name + ': page error: ' + (e.message || e)));
  await page.goto(base + 'frame.html', { waitUntil: 'load', timeout: 60000 });
  const P = { name, page, f: null };
  P.frame = async () => { for (let i = 0; i < 80; i++) { const f = page.frames().find(f => f.url().includes('/kulupler/')); if (f) { try { await f.waitForFunction(() => typeof bgPlayerEntry === 'function' && typeof DB !== 'undefined', { timeout: 15000 }); P.f = f; return f; } catch (e) {} } await wait(250); } fail(name + ': the club page did not open'); };
  P.text = async () => { try { return await (await P.frame()).evaluate(() => document.body.innerText); } catch (e) { return ''; } };
  await P.frame();
  return P;
}
const myLock = (R, t, P) => { const l = (BM().tableLocks || {})[R + '_' + t]; return l && l.n === P.name ? l : null; };
const lockOf = P => Object.entries(BM().tableLocks || {}).filter(([, l]) => l && l.n === P.name).map(([k]) => k);

let ok = false;
try {
  const spec = process.env.BYE_TOURN || 'Howell 4½ masa 3x24';
  const m0 = /(\d+)\s*(½)?/.exec(spec), mx = /(\d+)\s*[x×]\s*(\d+)/.exec(spec);
  const T0 = +m0[1], half = !!m0[2], bpr = mx ? +mx[1] : 3, tot = mx ? +mx[2] : 24;
  // a phone that only builds the movement
  const A0 = await phone('Builder');
  const r0 = await A0.f.evaluate((T, bpr, tot, half) => { const r = generateHowell(T, bpr, tot, half, false); return { mv: r.movements, pairs: r.pairs, rounds: r.rounds, tc: r.tableCount || T }; }, T0, bpr, tot, half);
  await A0.page.browserContext().close();
  const NM = ['Ali Kaya', 'Veli Can', 'Can Öz', 'Ece Su', 'Deniz Ay', 'Emre Tan', 'Gül Ak', 'Hakan Er', 'İpek Su', 'Jale Kar', 'Kemal Ün', 'Leyla Ok', 'Mert Al', 'Nil Su', 'Oya Er', 'Pelin Ak', 'Rıza Tan', 'Selin Ay', 'Tuna Öz', 'Ufuk Can', 'Vedat Su', 'Yeşim Ok'];
  let ni = 0; for (const id in r0.pairs) if (!r0.pairs[id].isPhantom) { r0.pairs[id].name = NM[ni] + ' & ' + NM[ni + 1]; ni += 2; }
  const ph = id => !id || r0.pairs[id].isPhantom, mvOf = (R, id) => { for (const k in r0.mv) { const m = r0.mv[k]; if (+k.split('_')[0] === R && (m.ns === id || m.ew === id)) return { t: +k.split('_')[1], m, sd: m.ns === id ? 'ns' : 'ew' }; } return null; };
  const byeIn = (R, id) => { const x = mvOf(R, id); return !x || ph(x.m.ns) || ph(x.m.ew); };
  // pair X: plays a real table in round r, sits out round r+1, plays again in round r+2
  let X = null, r = 0, T = 0;
  for (let R = 1; R + 2 <= r0.rounds && !X; R++) for (const id in r0.pairs) { if (ph(id)) continue; const a = mvOf(R, id); if (a && !byeIn(R, id) && byeIn(R + 1, id) && !byeIn(R + 2, id)) { X = id; r = R; T = a.t; break; } }
  if (!X) fail(spec + ': no pair sits out between two played rounds');
  const T2 = mvOf(r + 2, X).t, mT = r0.mv[(r + 1) + '_' + T];
  const Y = [mT.ns, mT.ew].find(id => !ph(id) && id !== X && mvOf(r, id) && mvOf(r, id).t !== T) || [mT.ns, mT.ew].find(id => !ph(id));
  const nameA = r0.pairs[X].name.split(' & ')[0], nameB = r0.pairs[Y].name.split(' & ')[0];
  log(`${spec}: ${r0.rounds} rounds; ${nameA}'s pair ${X} at table ${T} in round ${r}, sits out round ${r + 1}, table ${T2} in round ${r + 2}; ${nameB}'s pair ${Y} comes to table ${T} in round ${r + 1}`);

  const started = new Date(Date.now() - 3600e3).toISOString();
  tree.gate.clubs.tst.bm = { state: { status: 'running', currentRound: 1, tableCount: r0.tc, roundCount: r0.rounds, boardsPerRound: bpr, movement: 'howell', phantom: half, _startedAt: started, name: 'Test ' + spec }, movements: r0.mv, pairs: r0.pairs, boards: {}, opt: { fed: 'none' } };
  const score = (t, R, b) => ({ status: 'done', contract: '4S', declarer: 'N', result: '=', nsScore: [420, 450, -50, 170, 620, -100][(t * 7 + R * 3 + b) % 6], boardNo: b });
  const real = m => m && !ph(m.ns) && !ph(m.ew);
  const writeRound = (R, skip) => { for (let t = 1; t <= r0.tc; t++) { if (skip.includes(t)) continue; const m = r0.mv[R + '_' + t]; if (!real(m)) continue; for (let b = m.boardStart; b <= m.boardEnd; b++) BM().boards[t + '_' + R + '_' + b] = score(t, R, b); } };
  // a phone enters its table's scores through its BridgeScore's confirmation
  const phoneScores = async (P, t, R) => { const m = r0.mv[R + '_' + t]; for (let b = m.boardStart; b <= m.boardEnd; b++) { const key = t + '_' + R + '_' + b; await P.f.evaluate(async (key, v, t) => { await DB.get('approvals'); const A = getApprovals(); A[key] = { ...v, status: 'pending' }; setApprovals(A); bmTableNo = t; bmSelfApprove(key, t); }, key, score(t, R, b), t); await wait(300); }
    for (let i = 0; i < 20 && !BM().boards[`${t}_${R}_${m.boardEnd}`]; i++) await wait(300);
    if (!BM().boards[`${t}_${R}_${m.boardEnd}`]) fail(`${P.name}: table ${t}'s scores of round ${R} were not saved`); };
  const nextRound = async (P, R) => { for (let i = 0; i < 67 && BM().state.currentRound === R; i++) { if (i % 10 === 0) await P.f.evaluate(() => bgAutoNextRound()).catch(() => {}); await wait(300); } if (BM().state.currentRound !== R + 1) fail(`round ${R + 1} did not start`); };

  const A = await phone(nameA), B = await phone(nameB);
  for (let R = 1; R < r; R++) { writeRound(R, []); await nextRound(A, R); }
  // round r: phone A takes table T (its pair's table) and its names
  await A.f.evaluate(() => DB.get('state'));
  await A.f.evaluate(T => bgPlayerNames('00', T), T); await wait(2500);
  if (!(await A.f.evaluate(T => !!(window._bgEntry && window._bgEntry.n === T), T))) fail(`${nameA}: table ${T}'s names screen did not open: ` + (await A.text()).slice(0, 200));
  await A.f.evaluate(n => bgOwnSet(n), nameA);   // the phone's owner: the name chosen on its first opening (BridgeScore knows its phone by it, not by the BridgePlay name)
  await A.f.evaluate(async () => { await bgPlayerSit(); }); await wait(2000);
  if (!myLock(r, T, A)) fail(`${nameA}: table ${T}'s BridgeScore was not taken in round ${r} (locks ${JSON.stringify(BM().tableLocks)})`);
  log(`round ${r}: ${nameA}'s phone holds table ${T}'s BridgeScore`);
  writeRound(r, [T]); await phoneScores(A, T, r);
  // the end of round r on phone A: the guide says this pair sits out
  await A.f.evaluate((T, r) => bmShowRoundOver(T, r), T, r); await wait(1500);
  const end = await A.text();
  if (!/dinleniyorsunuz/i.test(end)) fail(`${nameA}: the round-end screen does not say the pair sits out:\n` + end.slice(0, 600));
  log(`round ${r} end on ${nameA}'s phone: "${(end.match(/[^\n]*dinleniyorsunuz[^\n]*/i) || [''])[0].trim()}"`);
  const okBtn = await A.f.evaluateHandle(() => [...document.querySelectorAll('button')].find(b => /^OK/.test(b.textContent.trim())));
  if (!okBtn || !(await okBtn.evaluate(b => !!b))) fail(nameA + ': no OK on the round-end screen');
  log(`${nameA}'s OK button: "${(await okBtn.evaluate(b => b.textContent.trim()))}"`);
  await okBtn.evaluate(b => b.click()); await wait(3500); await A.frame();
  await nextRound(B, r);
  // round r+1: phone A holds no table and shows the bye
  await A.f.evaluate(() => bgPlayerEntry('00')); await wait(2500);
  const byeTxt = await A.text();
  log(`round ${r + 1} on ${nameA}'s phone: ${byeTxt.replace(/\s+/g, ' ').slice(0, 160)}`);
  if (!/dinleniyorsunuz/i.test(byeTxt)) fail(`${nameA}: in round ${r + 1} the phone does not say the pair sits out`);
  if (lockOf(A).some(k => +k.split('_')[0] === r + 1)) fail(`${nameA}: holds a table in its bye round: ${lockOf(A)}`);
  // round r+1: phone B takes table T
  await B.f.evaluate(T => bgPlayerNames('00', T), T); await wait(2500);
  await B.f.evaluate(n => bgOwnSet(n), nameB);
  const bTxt = await B.text();
  if (/başka bir telefonda/i.test(bTxt)) fail(`${nameB}: table ${T} is still on another phone in round ${r + 1}:\n` + bTxt.slice(0, 300));
  await B.f.evaluate(async () => { if (window._bgEntry) await bgPlayerSit(); }); await wait(2000);
  if (!myLock(r + 1, T, B)) fail(`${nameB}: did not get table ${T}'s BridgeScore in round ${r + 1} (locks ${JSON.stringify(BM().tableLocks)})`);
  log(`round ${r + 1}: ${nameB}'s phone took table ${T}'s BridgeScore`);
  writeRound(r + 1, [T]); await phoneScores(B, T, r + 1);
  await nextRound(B, r + 1);
  // round r+2: phone A goes to its pair's table T2 and takes its BridgeScore
  for (let i = 0; i < 12 && !myLock(r + 2, T2, A); i++) { await A.f.evaluate(() => bgPlayerEntry('00')).catch(() => {}); await wait(2500);
    const tx = await A.text(); if (i === 0) log(`round ${r + 2} on ${nameA}'s phone: ${tx.replace(/\s+/g, ' ').slice(0, 160)}`);
    if (myLock(r + 2, T2, A)) break;
    // the screen shows its table: the player taps it
    await A.f.evaluate(T2 => { const b = [...document.querySelectorAll('button')].find(b => b.getAttribute('onclick') && b.getAttribute('onclick').includes("bgPlayerNames('00'," + T2 + ")")); if (b) b.click(); }, T2); await wait(2500);
    await A.f.evaluate(async () => { if (window._bgEntry) await bgPlayerSit(); }).catch(() => {}); await wait(1500); }
  if (!myLock(r + 2, T2, A)) fail(`${nameA}: did not get table ${T2}'s BridgeScore in round ${r + 2} (locks ${JSON.stringify(BM().tableLocks)}):\n` + (await A.text()).slice(0, 300));
  log(`round ${r + 2}: ${nameA}'s phone took table ${T2}'s BridgeScore`);
  writeRound(r + 2, [T2]); await phoneScores(A, T2, r + 2);
  ok = true;
} catch (e) {
  problems.unshift(e.message || String(e));
} finally {
  await browser.close(); server.close();
}
const realP = problems.filter(p => !/favicon/i.test(p));
if (!ok || realP.length) { console.error('bye test FAILED:\n  ' + realP.join('\n  ')); process.exit(1); }
console.log('bye test: OK');
