// The phone goes with its pair (the user, 2026-12-17): a phone whose BridgePlay name is no player at the table goes with the
// pair of the player who opened its BridgeScore (North–South); a table left without a phone is taken by a new phone; a pair
// sitting out next round: its phone leaves BridgeScore. Whole tournament, every table, real scores.
// Run: node tools/smoke/follow.mjs   (FOLLOW_TOURN="Howell 4½ masa 3x24"; FOLLOW_OUT=file.json writes the data)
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
const problems = [], fail = m => { throw new Error(m); }, log = m => console.log('follow test: ' + m);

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
// FOLLOW_SHOTS=<folder>: pictures of the screens a phone shows (rounds 1–2)
const SHOTS = process.env.FOLLOW_SHOTS; let shotN = 0;
const shot = async (P, label) => { if (!SHOTS) return; try { fs.mkdirSync(SHOTS, { recursive: true }); await P.page.screenshot({ path: path.join(SHOTS, String(++shotN).padStart(2, '0') + '-' + label + '.png') }); } catch (e) {} };
const lockOf = P => Object.entries(BM().tableLocks || {}).filter(([, l]) => l && l.n === P.name).map(([k]) => k);


let ok = false;
const summary = [];
try {
  const spec = process.env.FOLLOW_TOURN || 'Howell 4½ masa 3x24';
  const m0 = /(\d+)\s*(½)?/.exec(spec), mx = /(\d+)\s*[x×]\s*(\d+)/.exec(spec);
  const T0 = +m0[1], half = !!m0[2], bpr = mx ? +mx[1] : 3, tot = mx ? +mx[2] : 24;
  const A0 = await phone('Builder');
  const r0 = await A0.f.evaluate((T, bpr, tot, half) => { const r = generateHowell(T, bpr, tot, half, false); return { mv: r.movements, pairs: r.pairs, rounds: r.rounds, tc: r.tableCount || T }; }, T0, bpr, tot, half);
  await A0.page.browserContext().close();
  const NM = ['Ahmet Yılmaz', 'Ayşe Demir', 'Mehmet Kaya', 'Fatma Şahin', 'Mustafa Çelik', 'Emine Aydın', 'Ali Öztürk', 'Hatice Arslan', 'Hüseyin Doğan', 'Zeynep Koç', 'İbrahim Kurt', 'Elif Özdemir', 'Hasan Polat', 'Meryem Yıldız', 'Osman Aksoy', 'Sultan Erdem', 'Yusuf Güneş', 'Hacer Bulut', 'Murat Tekin', 'Selin Uçar', 'Kemal Aslan', 'Derya Kılıç'];
  // FOLLOW_NAMES=names.json (a JSON list of names, e.g. a club's members): the pairs get these names, the club's member list too
  if (process.env.FOLLOW_NAMES) { const L2 = JSON.parse(fs.readFileSync(process.env.FOLLOW_NAMES, 'utf8')); NM.splice(0, NM.length, ...L2); }
  let ni = 0; for (const id in r0.pairs) if (!r0.pairs[id].isPhantom) { r0.pairs[id].name = NM[ni] + ' & ' + NM[ni + 1]; ni += 2; }
  const ph = id => !id || r0.pairs[id].isPhantom;
  const at = (R, id) => { for (const k in r0.mv) { const m = r0.mv[k]; if (+k.split('_')[0] === R && (m.ns === id || m.ew === id)) return (ph(m.ns) || ph(m.ew)) ? 0 : +k.split('_')[1]; } return 0; };
  const real = (R, t) => { const m = r0.mv[R + '_' + t]; return m && !ph(m.ns) && !ph(m.ew) ? m : null; };
  const started = new Date(Date.now() - 600e3).toISOString();
  tree.gate.clubs.tst.bm = { state: { status: 'running', currentRound: 1, tableCount: r0.tc, roundCount: r0.rounds, boardsPerRound: bpr, totalBoards: tot, movement: 'howell', phantom: half, scoring: 'BOTH', _startedAt: started, name: 'Test ' + spec }, movements: r0.mv, pairs: r0.pairs, boards: {}, opt: { fed: 'none' } };
  if (process.env.FOLLOW_NAMES) tree.gate.clubs.tst.bm.playerdb = NM.slice();
  log(`${spec}: ${r0.rounds} rounds, ${r0.tc} tables`);
  const C = [[4, 'S', 'N', 0], [3, 'NT', 'S', 1], [2, 'H', 'E', 0], [4, 'H', 'W', -1], [3, 'NT', 'N', -2], [1, 'NT', 'S', 1], [5, 'D', 'E', 0], [2, 'S', 'N', 2], [4, 'S', 'E', -1], [3, 'C', 'W', 1], [6, 'H', 'S', 0], [2, 'D', 'S', 0]];
  const phones = [];   // {P, pid, dev}
  let pn = 0;
  const newPhone = async () => { const P = await phone('Telefon ' + (++pn)); const o = { P, pid: null, dev: await P.f.evaluate(() => BM_DEV) }; phones.push(o); return o; };
  const lockAt = (R, t) => (BM().tableLocks || {})[R + '_' + t];
  const score = async (o, t, R) => { const m = real(R, t); if (R <= 2 && t === 1) { await shot(o.P, 'masa-r' + R); await o.P.f.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(b=>/Skoru gir|Board/.test(b.textContent)); b&&b.click(); }).catch(()=>{}); await wait(1200); await shot(o.P, 'skor-r' + R); } for (let b = m.boardStart; b <= m.boardEnd; b++) { const key = t + '_' + R + '_' + b, c = C[(t * 5 + R * 3 + b) % C.length];
      await o.P.f.evaluate(async (key, c, t, b) => { await DB.get('approvals'); const v = getVuln(b); const ns = calcScore(c[0], c[1], c[2], c[3], v, '');
        const A = getApprovals(); A[key] = { contract: c[0] + c[1] + ' ' + c[2] + (c[3] > 0 ? ' +' + c[3] : c[3] === 0 ? ' =' : ' ' + c[3]), level: c[0], suit: c[1], declarer: c[2], result: c[3], doubled: '', lead: '', vuln: v, nsScore: ns, ewScore: -ns, adjusted: false, status: 'pending', side: 'ns', sentTime: new Date().toISOString() };
        setApprovals(A); bmTableNo = t; bmSelfApprove(key, t); }, key, c, t, b); await wait(350); }
    for (let i = 0; i < 25 && !BM().boards[`${t}_${R}_${m.boardEnd}`]; i++) await wait(300);
    if (!BM().boards[`${t}_${R}_${m.boardEnd}`]) fail(`${o.P.name}: table ${t} round ${R}: scores not saved`); };
  const nextRound = async (R) => { for (let i = 0; i < 80 && BM().state.currentRound === R && BM().state.status === 'running'; i++) { if (i % 8 === 0) await phones[0].P.f.evaluate(() => bgAutoNextRound()).catch(() => {}); await wait(300); } };
  for (let R = 1; R <= r0.rounds; R++) {
    // the phones following a pair: each to its pair's table this round (opened by itself after OK)
    const follow = phones.filter(o => o.pid);
    for (let i = 0; i < 40; i++) {
      let left = 0;
      for (const o of follow) { const t = at(R, o.pid); const l = lockAt(R, t); const vw = await o.P.f.evaluate(() => !!document.querySelector('.bm3-viewer') || /başka bir telefonda/i.test(document.body.innerText)).catch(() => false);
        if (l && l.by === o.dev) { o.t = t; o.hold = 1; continue; } if (vw && l) { o.t = t; o.hold = 0; continue; }
        left++; await o.P.f.evaluate(async () => { if (window._bgEntry && document.getElementById('ns1inp') !== undefined) await bgPlayerSit(); }).catch(() => {}); if (i % 6 === 5) await o.P.f.evaluate(() => bgPlayerEntry('00')).catch(() => {}); if (i % 6 === 2) await o.P.f.evaluate(t => { const b = [...document.querySelectorAll('button')].find(b => (b.getAttribute('onclick') || '').includes("'00'," + t + ')')); if (b) b.click(); }, t).catch(() => {}); }
      if (!left) break; await wait(500);
    }
    for (const o of follow) { const t = at(R, o.pid); const l = lockAt(R, t);
      if (!(l && (l.by === o.dev || o.hold === 0))) fail(`round ${R}: ${o.P.name} (pair ${o.pid}) did not reach table ${t}: ` + (await o.P.text()).replace(/\s+/g, ' ').slice(0, 200) + ' | ' + JSON.stringify(await o.P.f.evaluate(async t => ({ mine: await bgMineNow(), rnd: bmRndOf(t), seat: localStorage.getItem('bg_seat:' + CLUB_ID), cr: getState().currentRound, locks: getTableLocks() }), t)));
      const mine = await o.P.f.evaluate(() => bgMineNow()); if (!mine || +mine.t !== t) fail(`round ${R}: ${o.P.name} thinks its table is ${JSON.stringify(mine)}, its pair ${o.pid} is at ${t}`); }
    // tables nobody's phone came to: a new person chooses the number (an idle phone, else a new one); it goes with that table's North–South
    for (let t = 1; t <= r0.tc; t++) { const m = real(R, t); if (!m || lockAt(R, t)) continue;
      let o = phones.find(x => !x.pid); if (!o) o = await newPhone();
      await o.P.f.evaluate(() => DB.get('state')); await o.P.f.evaluate(t => bgPlayerNames('00', t), t); await wait(2000); if (R <= 1) await shot(o.P, 'isimler-masa' + t);
      await o.P.f.evaluate(async () => { if (window._bgEntry) await bgPlayerSit(); }); await wait(1800);
      const l = lockAt(R, t); if (!(l && l.by === o.dev)) fail(`round ${R}: ${o.P.name} could not take free table ${t}: ` + (await o.P.text()).replace(/\s+/g, ' ').slice(0, 200));
      o.pid = m.ns; o.t = t; o.hold = 1; }
    const line = [];
    for (let t = 1; t <= r0.tc; t++) { const m = real(R, t); if (!m) continue; const hs = phones.filter(o => o.pid && o.t === t && at(R, o.pid) === t);
      line.push(`M${t}:` + hs.map(o => o.P.name.replace('Telefon ', 'T') + (o.hold ? '' : '(izl)') + '→' + o.pid).join(',')); }
    summary.push(`Tur ${R}: ` + line.join('  ')); log(summary[summary.length - 1]);
    // once: a phone that only views takes the table over with the TD password; the phone that held it must be sent off (one BridgeScore a table)
    if (!globalThis._tdOver) { for (const v of phones.filter(o => o.pid && !o.hold && o.t)) {
      const kind = await v.P.f.evaluate(() => document.querySelector('.bm3-viewer') ? 'v' : document.getElementById('bgTakenMark') ? 'n' : '').catch(() => '');
      if (!kind) continue;
      const h = phones.find(o => o.pid && o.hold && o.t === v.t); if (!h) continue; globalThis._tdOver = 1;
      if (kind === 'v') await v.P.f.evaluate(t => { window.bmTdAuth = async () => true; return bmViewerTd(t, 0); }, v.t);
      else { await v.P.f.evaluate(t => { window.bmTdAuth = async () => true; return bgTakenTd('00', t); }, v.t); await wait(2000); await v.P.f.evaluate(async () => { if (window._bgEntry) await bgPlayerSit(); }).catch(() => {}); }
      await wait(3000);
      const l = lockAt(R, v.t); if (!(l && l.by === v.dev)) fail(`round ${R}: TD takeover at table ${v.t}: lock not on ${v.P.name}`);
      const still = await h.P.f.evaluate(() => bmTableNo).catch(() => null); if (still) fail(`round ${R}: ${h.P.name} still holds table ${v.t} after the TD takeover`);
      await h.P.frame().catch(() => {}); h.hold = 0; v.hold = 1; summary.push(`  TD: ${v.P.name} Masa ${v.t}'i aldı, ${h.P.name} çıkarıldı`); log(summary[summary.length - 1]);
      // the old phone comes back to its pair's table: it only views now
      await h.P.f.evaluate(() => bgPlayerEntry('00')).catch(() => {}); break; } }
    // the holders enter the scores; then OK at the end of the round
    const hold = phones.filter(o => o.pid && o.hold && at(R, o.pid) === o.t);
    for (const o of hold) await score(o, o.t, R);
    if (R === r0.rounds) break;
    for (const o of hold) { await o.P.f.evaluate((t, R) => bmShowRoundOver(t, R), o.t, R); await wait(1200); if (R <= 2) await shot(o.P, 'tursonu-r' + R + '-m' + o.t);
      const b = await o.P.f.evaluateHandle(() => [...document.querySelectorAll('button')].find(b => /^OK/.test(b.textContent.trim())));
      const bt = await b.evaluate(b => b ? b.textContent.trim() : ''); if (!bt) fail(`${o.P.name}: no OK at the end of round ${R}`);
      const nt = at(R + 1, o.pid);
      if (nt ? !(bt.includes('Masa ' + nt)) : !bt.includes('Dinlenen')) fail(`${o.P.name} (pair ${o.pid}): OK says "${bt}", its pair goes to ${nt || 'bye'}`);
      await b.evaluate(b => b.click()); await wait(2500); await o.P.frame();
      if (!nt) { const sv = await o.P.f.evaluate(() => localStorage.getItem('bg_seat:' + CLUB_ID)); if (sv) fail(`${o.P.name}: still has a seat after its pair's bye: ${sv}`); o.pid = null; o.t = 0; summary.push(`  ${o.P.name}: çifti Bye → BridgeScore'dan çıktı`); } }
    // viewers whose pair sits out: out of BridgeScore as well
    for (const o of phones.filter(o => o.pid && !o.hold)) if (!at(R + 1, o.pid)) { o.pid = null; o.t = 0; }
    await nextRound(R);
    if (BM().state.currentRound !== R + 1) fail(`round ${R + 1} did not start`);
  }
  for (let i = 0; i < 30 && BM().state.status !== 'finished'; i++) { await phones[0].P.f.evaluate(() => bgQuickFinish && bgQuickFinish()).catch(() => {}); await wait(500); }
  if (BM().state.status !== 'finished') fail('the tournament did not finish');
  log(`finished: ${Object.keys(BM().boards).length} boards, ${phones.length} phones used`);
  if (process.env.FOLLOW_OUT) fs.writeFileSync(process.env.FOLLOW_OUT, JSON.stringify({ bm: BM(), summary }, null, 1));
  ok = true;
} catch (e) {
  problems.unshift(e.message || String(e));
} finally {
  await browser.close(); server.close();
}
const realP = problems.filter(p => !/favicon/i.test(p));
if (!ok || realP.length) { console.error('follow test FAILED:\n  ' + realP.join('\n  ')); process.exit(1); }
console.log('follow test: OK');
