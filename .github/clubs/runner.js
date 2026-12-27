// Online club tournaments (BridgePlay → Clubs → Online): a table everyone has left goes on with its robots.
// There is no server: every few minutes .github/workflows/clubs.yml starts this script; while an evening is being
// played it stays (up to almost six hours) and, at each table of the round where none of the players' apps has been
// seen for 90 seconds, adds the robots' next call or card to the table's list (the same list the apps read), and the
// board's result when it is over. A player who comes back is seated at the same point (the app waits for the robot to
// finish the board). Nothing is written where something already is.
// The database is written with FIREBASE_DB_SECRET (a GitHub Actions secret: Firebase console → Project settings →
// Service accounts → Database secrets).
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.resolve(__dirname, '../..') + '/';
const DB = 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app';
const SECRET = process.env.FIREBASE_DB_SECRET || '';
if (!SECRET) { console.log('::warning::No FIREBASE_DB_SECRET secret: nothing to do.'); process.exit(0); }
const LIMIT = Date.now() + (+process.env.RUN_MIN || 345) * 60e3;   // GitHub stops a job after six hours
const AWAY = 90e3, LIVE = 6 * 3600e3;

// the engine, as in the page
const ctx = { window: {}, console, performance, setTimeout, clearTimeout, WebAssembly, TextDecoder, TextEncoder, URL, crypto: globalThis.crypto, atob: globalThis.atob };
ctx.window.window = ctx.window; ctx.self = ctx.window; vm.createContext(ctx);
for (const file of ['dds.js', 'core.js', 'bidding.js', 'play.js', 'clubswiss.js', 'clubmirror.js']) vm.runInContext(fs.readFileSync(root + 'js/' + file, 'utf8'), ctx, { filename: file });
const E = {}; for (const fn of ctx.window.BRIDGE) fn(E);
const ctFill = (plan, tmap) => plan && plan.mov === 'swiss' ? ctx.window.CTSW.fill(plan, tmap, E, (L, p, r, ti) => ctLine(ctActs(L), p, r, ti)) : plan;   // the Swiss rounds made so far

const url = p => DB + '/' + p.split('/').map(encodeURIComponent).join('/') + '.json?auth=' + encodeURIComponent(SECRET);
async function get(p) { const r = await fetch(url(p)); if (!r.ok) throw new Error('GET ' + r.status); return r.json(); }
async function put(p, v) { const r = await fetch(url(p), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) }); if (!r.ok) throw new Error('PUT ' + r.status); }
const wait = ms => new Promise(r => setTimeout(r, ms));

// as js/clubtour.js has them
function ctCardOf(sys, conv, ex) { const k = E.sysOf(sys).k, c = ex ? {} : { ...E.sysOf(k).conv }; for (const x of conv || []) c[x] = true; return { conv: c, agg: 0, sys: k }; }
function ctCardsOf(plan, r, ti) {
  const t = r != null && plan.rounds[r] && plan.rounds[r][ti], P = t ? [plan.pairs[t[0]], plan.pairs[t[1]]] : [];
  const side = k => P[k] && P[k].sys ? ctCardOf(P[k].sys, P[k].conv || [], P[k].cx) : ctCardOf(plan.sys, plan.conv), two = [0, 1].map(side);
  if (!P.some(p => p && p.sys2)) return two;
  // each player's own card (the user: "my partner's card may be different"): South/East = the pair's first player (a), North/West = the partner (b)
  const b = k => P[k] && P[k].sys2 ? ctCardOf(P[k].sys2, P[k].conv2 || [], 1) : two[k];
  return [b(0), two[1], two[0], b(1)];
}
const ctSetOf = (plan, r, ti) => ti != null && plan.bs && plan.bs[r] && plan.bs[r][ti] != null && plan.bs[r][ti] >= 0 ? plan.bs[r][ti] : r;
const ctBoards = (plan, r, ti) => { const s = ctSetOf(plan, r, ti); return [...Array(plan.bpr).keys()].map(i => s * plan.bpr + i + 1); };
function ctPbnDeal(str) { const m = /^([NESW]):\s*(.+)$/.exec(String(str || '').trim()); if (!m) return null; const first = 'NESW'.indexOf(m[1]), hs = m[2].trim().split(/\s+/); if (hs.length !== 4) return null; const out = [[], [], [], []], RK = '23456789TJQKA'; hs.forEach((h, k) => { const ss = h.split('.'); if (ss.length !== 4) return; ss.forEach((cs, j) => { for (const ch of cs.toUpperCase().replace('10', 'T')) { const r = RK.indexOf(ch); if (r >= 0) out[(first + k) % 4].push((3 - j) * 13 + r); } }); }); return out.every(h => h.length === 13) ? out.map(h => h.sort((a, b) => b - a)) : null; }
function ctDeal(plan, board) { const f = plan.deals && ctPbnDeal(plan.deals[board - 1]); if (f) return f; E.seed(((plan.seed >>> 0) + board * 7919) >>> 0 || 1); const d = E.shuffle([...Array(52).keys()]); E.seed(null); return [0, 1, 2, 3].map(s => d.slice(s * 13, s * 13 + 13).sort((a, b) => b - a)); }
function ctSeatKeys(plan, r, ti) { const [ns, ew] = plan.rounds[r][ti], A = plan.pairs[ns], B = plan.pairs[ew], k = (p, w) => p.robot ? '' : (w ? p.kb : p.ka) || ''; return [k(A, 1), k(B, 0), k(A, 0), k(B, 1)]; }
const ctActs = raw => { const L = []; if (Array.isArray(raw)) raw.forEach((a, i) => { if (a) L[i] = a; }); else for (const k of Object.keys(raw || {})) if (/^\d+$/.test(k) && raw[k]) L[+k] = raw[k]; return L; };   // as the app reads it (js/clubtour.js)
// the seats players took in an open evening (run/seats), on the plan's empty pairs
function ctSeatsApply(plan, seats) {
  if (!plan || !seats) return plan;
  const P = plan.pairs.map(p => ({ ...p }));
  for (const [id, v] of Object.entries(seats)) { const m = /^(\d+)_([ab])$/.exec(id), p = m && P[+m[1]]; if (!p || !v || !v.k) continue; p[m[2]] = String(v.n || '').slice(0, 20); p['k' + m[2]] = v.k; if (typeof v.sys === 'string' && !p.sys) { p.sys = v.sys.slice(0, 12); p.conv = Array.isArray(v.conv) ? v.conv.slice(0, 80) : []; } }
  return { ...plan, pairs: P, ...(+seats._end ? { end: +seats._end } : {}) };   // the TD ended the evening (seats/_end): over, what was played counts
}
// an open evening's table where no player sits: not played, and the round does not wait for it
const ctIdle = (plan, r, ti) => !!(plan.pairs || []).some(p => p && p.open) && ctSeatKeys(plan, r, ti).every(k => !k);
function ctCurRound(plan, tmap) {
  if (plan.end) return -1;
  for (let r = 0; r < plan.rounds.length; r++) {
    const T = plan.rounds[r].map((x, ti) => ti).filter(ti => !ctIdle(plan, r, ti));
    if (!T.length || T.some(ti => Object.values(((tmap || {})[r + '_' + ti] || {}).res || {}).filter(Boolean).length < plan.bpr)) return r;
  }
  return -1;
}
const ctTableEmpty = (plan, r, ti, hb) => ctSeatKeys(plan, r, ti).every(k => !k || Date.now() - (+(hb || {})[k] || 0) > AWAY);
function ctNsScore(bn, level, strain, dbl, decl, tr) { const sc = E.scoreOf(level, strain, dbl, E.vulOf(bn, decl), tr); return E.sideOf(decl) === 0 ? sc : -sc; }
// the deal fixed the robots' dice: each decision gets fresh ones (otherwise every empty table plays the same)
const ctFresh = () => E.seed(null);   // true chance again (a deal sets the dice)
/* the board clock (the user, 2026-12-26: "6 minutes a board, the TD may change it; the pair that held the game up gets
   average minus"). Every action is written with the server's time (ts). A board's clock starts with the last action of
   the board before it (the first board: with its first action). When the time is up a phone at the table writes a
   time-out (to: 1, lim: the minutes) into the list; it counts if the server's time shows the board really was over its
   time. Then the board ends: the side that used more of its time (the time from one action to the next is its mover's)
   gets average minus (40%), the other average plus (60%). Every app (and the robots' runner) reads the list the same way. */
const CT_GAP = 10e3;   // the result shown, then the next board's hands
const CT_TO = (a, st) => !!(a && a.to === 1 && st && +a.ts && +a.ts - st >= Math.max(3, Math.min(30, +a.lim || 6)) * 60e3 - 15e3);
const ctClaimV = (g, a) => !!(a && a.ok === 1 && a.cl != null && (a.cs === 0 || a.cs === 1) && g && !g.trick.length && g.hands[g.turn] && a.l === g.hands[g.turn].length && a.l > 0 && a.cl >= 0 && a.cl <= a.l);   // an accepted claim (the user, 2026-12-26): every reader takes it the same way
const ctClaimDo = (g, a) => { g.tricks[a.cs] += a.cl; g.tricks[1 - a.cs] += a.l - a.cl; g.hands = g.hands.map(() => []); g.claimed = 1; };
// the list as it counts: a take-back the other side accepted ({s, uk: from, ok: 1}) cancels every action from 'from' up to it
// (the user, 2026-12-26: "Undo asks, if the opponent accepts"); the numbers stay, a cancelled action is read as empty
function ctEff(L) {
  const out = L.slice();
  for (let j = 0; j < out.length; j++) { const a = out[j]; if (a && a.uk != null && a.ok === 1) { const u = +a.uk; if (u >= 0 && u < j) for (let k = u; k < j; k++) out[k] = null; out[j] = null; } else if (a && (a.uq != null || a.ur)) out[j] = null; }
  return out;
}
function ctLine(L, plan, r, ti) {
  L = ctEff(L);
  const out = [], cards = ctCardsOf(plan, r, ti); let i = 0, last = 0;
  for (const bn of ctBoards(plan, r, ti)) {
    const deal = ctDeal(plan, bn), dl = E.dealerOf(bn), auc = [], b = { bn, st: last ? last + CT_GAP : 0, sum: [0, 0], to: null, over: false, auc, deal };   // the clock starts when the hands open: after the last board's 10-second result (the user, 2026-12-27), or at this board's first call if sooner
    out.push(b);
    let prev = b.st || last;
    const credit = (a, side) => { const ts = +a.ts || 0; if (!ts) return; if (!b.st) { b.st = ts; prev = ts; } else if (ts < b.st) { b.st = ts; prev = ts; } b.sum[side] += Math.max(0, ts - prev); prev = ts; last = ts; };
    const tout = (a, side) => { if (!CT_TO(a, b.st)) return false; b.sum[side] += Math.max(0, +a.ts - prev); const f = b.sum[0] > b.sum[1] ? 0 : b.sum[1] > b.sum[0] ? 1 : side; b.to = f === 0 ? ['A-', 'A+'] : ['A+', 'A-']; b.over = true; b.toI = i; last = +a.ts; return true; };
    for (; i < L.length && !E.auctionOver(auc); i++) { const a = L[i]; if (!a) continue; if (a.to === 1) { if (tout(a, (dl + auc.length) % 2)) { i++; break; } continue; } if (a.c != null && a.s === (dl + auc.length) % 4 && E.isLegal(auc, a.s, a.c)) { auc.push({ seat: a.s, call: a.c }); credit(a, a.s % 2); } }
    if (b.to) continue;
    if (!E.auctionOver(auc)) { b.ph = 'bid'; b.turn = (dl + auc.length) % 4; break; }
    const c = b.c = E.contractOf(auc);
    if (!c) { b.over = true; continue; }
    const g = b.g = E.newPlayState(deal, c, auc, cards);
    for (; i < L.length && !E.handsEmpty(g); i++) { const a = L[i]; if (!a) continue; if (a.to === 1) { if (tout(a, g.turn % 2)) { i++; break; } continue; } if (ctClaimV(g, a)) { ctClaimDo(g, a); credit(a, a.cs); continue; } if (a.k != null && a.s === g.turn && E.legalFor(g, a.s).includes(a.k)) { if (E.applyCard(g, a.s, a.k)) E.collect(g); credit(a, a.s % 2); } }
    if (b.to) continue;
    if (!E.handsEmpty(g)) { b.ph = 'play'; b.turn = g.turn; break; }
    b.over = true;
  }
  return out;
}
function ctHeadStep(plan, r, list, res, ti, opt) {
  // read as the players' apps read it (ctRebuild): an empty number is passed over, an action that does not fit is left out;
  // the next action goes after the last one written
  const L = ctActs(list), cards = ctCardsOf(plan, r, ti);
  for (const b of ctLine(L, plan, r, ti)) {
    if (b.over) {
      if ((res || {})[b.bn]) continue;
      if (b.to) return { res: b.bn, v: { to: b.to, ns: 0 } };
      if (!b.c) return { res: b.bn, v: { pass: 1, ns: 0 } };
      const c = b.c, tr = b.g.tricks[E.sideOf(c.decl)];
      return { res: b.bn, v: { c: [c.level, c.strain, c.dbl, c.decl], tr, ns: ctNsScore(b.bn, c.level, c.strain, c.dbl, c.decl, tr) } };
    }
    ctFresh();
    if (b.ph === 'bid') { const s = b.turn, x = E.aiBid(b.auc, s, b.deal[s], cards, b.bn); return { n: L.length, a: { s, c: x.call, ts: { '.sv': 'timestamp' } } }; }
    return { n: L.length, a: { s: b.turn, k: E.aiPlay(b.g, b.turn, opt), ts: { '.sv': 'timestamp' } } };
  }
  return null;
}

// the evening as the club's own tournament (as the director's Clubs page does it): pairs, tables, boards, hands, archive
async function mirror(x, L) {
  if (await get(x.p + '/plan/bpr') == null) return;   // deleted meanwhile
  if ((await get('gate/clubs/' + x.club + '/bm/otGone/' + x.tid))) return;   // the director deleted it at the club: never copied again
  const bm = 'gate/clubs/' + x.club + '/bm', tmap = await get(x.p + '/t') || {}, plan = ctFill(x.plan, tmap);
  const M = ctx.window.CTMIR.build(E, plan, x.info, tmap, x.d, x.tid); if (!M) return;   // not for the club (a continuous tournament with fewer than two tables of club players)
  const s = await get(bm + '/state') || {};
  const mine = !!(s.online && s.online.tid === x.tid && +s.online.d === x.d);
  if (!mine && s.status === 'running') {
    if (!s.online) return;   // a tournament at the club
    const cur = (L || []).find(y => y.club === x.club && y.tid === s.online.tid && y.d === +s.online.d);   // that evening still played
    if (cur && !(cur.info && cur.info.test && !(x.info && x.info.test))) return;   // its copy stays (a test gives way to a real one)
  }
  if (x.info && x.info.test && (L || []).some(y => y.club === x.club && !(y.info && y.info.test))) return;   // a real evening at this club: the copy is its
  if (!mine) for (const k of ['approvals', 'tableLocks', 'dd']) await put(bm + '/' + k, {});
  for (const k of ['pairs', 'movements', 'hands']) await put(bm + '/' + k, M[k]);
  const cb = mine ? await get(bm + '/boards') || {} : {};
  for (const [k, v] of Object.entries(cb)) if (v && (v.manualEdit || (v.adjusted && !v.online))) M.boards[k] = v;   // the director's corrections stay (the page sends them to the evening)
  await put(bm + '/boards', M.boards);
  const ns = mine ? { ...s, ...M.state } : M.state;
  await put(bm + '/state', ns);
  if (M.state.status === 'finished' && !(mine && s.status === 'finished')) {
    const arc = await get(bm + '/archives') || [];
    if (!arc.some(a => a && a.state && a.state.online && a.state.online.tid === x.tid && +a.state.online.d === x.d)) { arc.unshift({ state: { ...ns, _finishedAt: new Date().toISOString() }, boards: M.boards, pairs: M.pairs, movements: M.movements, hands: M.hands, dd: {}, finished: new Date().toISOString() }); await put(bm + '/archives', arc); }
  }
}
// the evenings being played now: [{ p: 'ot/<club>/<tid>/run/<d>', plan }]
let WHY = {};   // what the last look found (said in the run's notice)
async function evenings() {
  const out = [], ot = await get('ot') || {}; WHY = { tournaments: 0, evenings: 0, noTables: 0, coming: 0, old: 0, finished: 0 };
  for (const [club, T] of Object.entries(ot)) for (const [tid, t] of Object.entries(club === '_bo' ? {} : T || {})) { WHY.tournaments++;   // not the Bridge Online trial tables (nobody there: nothing to play, no club to copy to)
    for (const [d, run] of Object.entries((t && t.run) || {})) {
    WHY.evenings++;
    if (!run || !run.plan) { WHY.noTables++; continue; }
    if (+d > Date.now()) { WHY.coming++; continue; }
    if (Date.now() - +d > LIVE) { WHY.old++; continue; }
    const plan = ctSeatsApply(run.plan, run.seats);
    if (ctCurRound(ctFill(plan, run.t), run.t) < 0) { WHY.finished++; continue; }   // finished (or an open evening nobody sits at)
    if (t.info && t.info.lobby && !run.go) continue;   // a Team match still in its lobby: not started
    out.push({ p: 'ot/' + club + '/' + tid + '/run/' + d, plan, name: (t.info && t.info.n) || tid, club, tid, d: +d, info: t.info || {} });
  } }
  return out;
}
(async () => {
  let L = await evenings(), seen = Date.now(), look = Date.now(), steps = 0;
  if (!L.length) { console.log('::notice::Database reached; no online club evening being played now. Found: ' + Object.entries(WHY).map(([k, v]) => k + ' ' + v).join(', ')); return; }
  console.log('::notice::Playing on: ' + L.map(x => x.name).join(', '));
  let beat = 0, mirAt = 0;
  while (Date.now() < LIMIT) {
    if (Date.now() - look > 60e3) { L = await evenings().catch(() => L); look = Date.now(); if (L.length) seen = Date.now(); }
    if (!L.length && Date.now() - seen > 10 * 60e3) break;   // nothing for ten minutes: the next run looks again
    let moved = false;
    if (Date.now() - (mirAt || 0) > 10e3) { mirAt = Date.now(); for (const x of L) await mirror(x, L).catch(e => console.log('mirror', e.message)); }
    if (Date.now() - beat > 30e3) { beat = Date.now(); for (const x of L) await put(x.p + '/bot', Date.now()).catch(() => {}); }   // the director sees the server's robots at work
    for (const x of L) {
      try {
        if (await get(x.p + '/plan/bpr') == null) continue;   // deleted meanwhile: nothing written
        const tmap = await get(x.p + '/t') || {}, seats = await get(x.p + '/seats'), plan = ctFill(ctSeatsApply(x.plan, seats), tmap), r = ctCurRound(plan, tmap); if (r < 0) continue;
        const hb = await get(x.p + '/hb') || {};
        for (const k of Object.keys(await get(x.p + '/kick') || {})) delete hb[k];   // a player taken off the table: the robots play the seat
        if (x.info && x.info.wait && !hb[x.info.wait]) continue;
        if ((seats && +seats._pause) || Object.values(hb).some(v => v === -1)) continue;   // the director paused his test (⏸ while watching)   // Servet's test: nothing played before he sits down
        for (let ti = 0; ti < plan.rounds[r].length; ti++) {
          if (!ctTableEmpty(plan, r, ti, hb) || ctIdle(plan, r, ti)) continue;   // a table nobody sat at: not played
          const tb = tmap[r + '_' + ti] || {}, st = ctHeadStep(plan, r, tb.a, tb.res, ti); if (!st) continue;
          const q = x.p + '/t/' + r + '_' + ti + (st.res ? '/res/' + st.res : '/a/' + st.n);
          if (await get(q) != null) continue;   // an app was quicker
          await put(q, st.v || st.a); moved = true; steps++;
        }
      } catch (e) { console.log(x.name, e.message); }
    }
    await wait(moved ? 1000 : 4000);
  }
  console.log('Steps played:', steps);
  // stopped by the time limit with an evening still being played: the next run at once
  if (L.length && Date.now() >= LIMIT && process.env.GH_TOKEN && process.env.GITHUB_REPOSITORY) {
    const r = await fetch('https://api.github.com/repos/' + process.env.GITHUB_REPOSITORY + '/actions/workflows/clubs.yml/dispatches', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.GH_TOKEN, Accept: 'application/vnd.github+json' }, body: JSON.stringify({ ref: 'main' }) }).catch(() => null);
    console.log('::notice::Next run started: ' + (r && r.status));
  }
})().catch(e => { console.log('::error::' + e.message); process.exit(0); });
