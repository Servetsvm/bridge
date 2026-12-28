/* BridgePlay — online club tournaments (set up by a club's director in the Clubs program, played here by pairs
   against each other). This part: the tournaments coming up on the home page with a countdown, registering as a pair
   (with a partner who has a name here), the "looking for a partner" list, cancelling, and a reminder 15 minutes before
   the start. Kept in the database at ot/<club>/<id>: info, pairs/<pair> { a, b, ka, kb, d }, seek/<player key> { n, d }
   (d = the start registered for; a weekly tournament has a new one each week). */
'use strict';
const CT = { all: null, at: 0, busy: false, told: {} };
window.CT = CT;   // the clubs program (in its frame) reads and sets it
// the next start: the date, or for a weekly tournament the first week whose start is not more than 4 hours ago
const ctNext = i => { let t = +i.at || 0; if (i.rep) while (t + 4 * 3600e3 < Date.now()) t += 7 * 864e5; return t; };
const ctWhen = t => new Date(t).toLocaleString(SET.lang || undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
function ctLeft(t) {
  const m = Math.max(0, Math.round((t - Date.now()) / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60;
  return d ? T('{0} d {1} h', d, h) : h ? T('{0} h {1} min', h, mm) : T('{0} min', mm);
}
async function ctLoad(force) {
  if (typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on) return;
  if (!force && Date.now() - CT.at < 4 * 60e3) return;
  CT.at = Date.now();
  try { await Net.Cloud.uid(); CT.all = await Net.Cloud.get('ot') || {}; } catch (e) { CT.all = CT.all || {}; }
  ctRemind(); if (typeof render === 'function') render();
  for (const x of ctList()) if (x.i.mem && !x.plan && x.d <= Date.now() && Date.now() - x.d < 3 * 3600e3) ctEnsurePlan(x);
}
/* a continuous members' tournament (info.cont; the user, 2026-12-27: "always open, starts 15 minutes after two members
   became partners"): no time of its own. The first pair that registers sets the start (d = then + 15 minutes); the pairs
   of that start play it (and whoever looks for a partner, with a robot partner), the others watch the robots in empty
   seats as usual; when it is over (or never made its tables) the next one waits for its first pair. */
const CT_CONT = 15 * 60e3;
function ctContD(t) {
  const now = Date.now(), run = t.run || {};
  const ds = [...new Set(Object.values(t.pairs || {}).map(p => p && +p.d).filter(d => d > 0))].sort((a, b) => a - b);
  let done = 0;
  for (const d of ds) {
    const r = run[d];
    if (r && r.plan) { if (now - d > 5 * 3600e3 || ctCurRound(ctFill(ctSeatsApply(r.plan, r.seats), r.t), r.t) < 0) { done = d; continue; } return { d, done }; }
    if (now - d > 3 * 3600e3) { done = d; continue; }   // nobody's app made its tables
    return { d, done };
  }
  return { d: Math.ceil((now + CT_CONT) / 60e3) * 60e3, done, wait: 1 };
}
// the tournaments coming up (the next two weeks; one that started less than 4 hours ago is still shown)
function ctList() {
  const out = [];
  for (const [club, L] of Object.entries(CT.all || {})) for (const [id, t] of Object.entries(L || {})) {
    if (!t || !t.info) continue; const ct = t.info.cont ? ctContD(t) : null, d = ct ? ct.d : ctNext(t.info);
    if (t.info.test && ctMe() !== 'servet') continue;   // Servet's robot test
    if (d + 4 * 3600e3 < Date.now() || d - Date.now() > 14 * 864e5) continue;
    const pairs = Object.entries(t.pairs || {}).filter(([, p]) => p && p.d === d).map(([pid, p]) => ({ pid, ...p }));
    let seek = Object.entries(t.seek || {}).filter(([, p]) => p && (p.d === d || (ct && p.d > ct.done && p.d > 0 && p.d <= d && d - p.d < 2 * 3600e3))).map(([k, p]) => ({ k, ...p }));   // continuous: whoever started looking while it waited
    const links = {}; for (const [k, p] of Object.entries(t.seek || {}).sort((a, b) => ((a[1] || {}).ts || 0) - ((b[1] || {}).ts || 0))) if (p && typeof p.m === 'string' && p.m && !Object.values(links).some(m => ctNK(m) === ctNK(p.m))) links[k] = p.m;   // a member taken by two accounts: the first keeps it
    if (t.info.mem) seek = seek.filter(s => !pairs.some(p => p.ka === s.k || p.kb === s.k || (links[s.k] && (ctNK(p.a) === ctNK(links[s.k]) || ctNK(p.b) === ctNK(links[s.k])))));   // chosen as someone's partner: no longer looking
    const run = (t.run || {})[d] || null;
    out.push({ club, id, i: t.info, d, wait: !!(ct && ct.wait), pairs, seek, links, myM: links[ctMe()] || '', run, plan0: run && run.plan || null, plan: run && run.plan ? ctFill(ctSeatsApply(run.plan, run.seats), run.t) : null });
  }
  return out.sort((a, b) => a.d - b.d);
}
const ctMe = () => Net.ruleKey(myNm() || '');
// a name as a key: no case, dots, spaces or Turkish letters ("C.Karadağ" = "c karadag")
const ctNK = n => String(n || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
// a Team match waits in its lobby until the one who opened it starts it: the players sit down, the opener sees who has, empty seats get robots
const ctLobby = x => !!(x && x.i && x.i.lobby && !(x.run && x.run.go));
const ctOpener = x => !!(x && x.i && (x.i.byk ? x.i.byk === ctMe() : Net.ruleKey(x.i.by || '') === ctMe()));
/* an open evening (🌐 Online, started at once by the club's director): no registration — every pair of the plan starts
   empty (the robots play it) and a player takes an empty seat (run/<d>/seats/<pair>_<a|b> = { n, k, ts }); the seat stays
   theirs, and a seat whose player has been away for 10 minutes is free again. The plan's pairs with the seats on them: */
/* Bridge Online: a player who already had the table's next deals may still sit down (the user, 2026-12-28: "I saw that
   board and sat down: a board I have not played opens"): from the board after the one being played the table jumps on
   in the day's deals (a multiple of 16, the dealer and vulnerability stay the board's). The jumps {from board: offset}
   ride in the seat records (every new seat carries all of them), so every phone of the table reads the same deals. */
function boBj(seats) { const J = {}; for (const v of Object.values(seats || {})) if (v && v.j && typeof v.j === 'object') for (const [f, o] of Object.entries(v.j)) if (+f > 0 && +o >= 0) J[f] = Math.max(+J[f] || 0, +o); return J; }
function boOffAt(p, b) { let o = +(p && p.boff) || 0, f = 0; const J = (p && p.bj) || {}; for (const k of Object.keys(J)) if (+k <= b && +k > f) { f = +k; o = Math.max(o, +J[k]); } return o; }
const boPlanOf = x => { const i = x.info || {}, run = (x.run || {})[i.at] || {}; return { boff: +i.boff || 0, bj: boBj(run.seats) }; };
function ctSeatsApply(plan, seats) {
  if (!plan || !seats) return plan;
  const P = plan.pairs.map(p => ({ ...p }));
  for (const [id, v] of Object.entries(seats)) { const m = /^(\d+)_([ab])$/.exec(id), p = m && P[+m[1]]; if (!p || !v || !v.k) continue; p[m[2]] = String(v.n || '').slice(0, 20); p['k' + m[2]] = v.k; if (typeof v.sys === 'string' && (!p.sys || (+v.ts || 0) < (p._ts || 0))) { p.sys = v.sys.slice(0, 12); p.conv = Array.isArray(v.conv) ? v.conv.slice(0, 80) : []; p.cx = 1; p._ts = +v.ts || 0; } }   // the pair bids the card of the player who sat first (the partner who joins plays it)
  // a practice table's later deals (seats/_dl, written by the practising player's app as the table goes on: js prTopUp)
  const dl = seats._dl, deals = Array.isArray(plan.deals) && dl && Array.isArray(dl.d) ? plan.deals.slice() : null;
  if (deals) dl.d.forEach((v, j) => { const i = (+dl.o || 0) + j; if (v && !deals[i]) deals[i] = v; });
  return { ...plan, pairs: P, ...(+seats._end ? { end: +seats._end } : {}), ...(plan.bo ? { bj: boBj(seats) } : {}), ...(deals ? { deals } : {}) };   // the TD ended the evening (seats/_end): over, what was played counts
}
const ctMine = x => x.pairs.find(p => p.ka === ctMe() || p.kb === ctMe() || (x.myM && (ctNK(p.a) === ctNK(x.myM) || ctNK(p.b) === ctNK(x.myM))));   // a members' tournament: also the member this player is
/* the plan of the evening, made once when the start time has come (by the first app of a registered player that sees
   it; the database keeps only the first): the pairs in the order they registered (an odd number gets a robot pair), and
   the rounds by the circle method — every pair meets another pair each round, every table of a round plays the same
   boards (so each board is compared across all the tables). m: who sits at each table (the database lets only them
   write that table). The deals come from the plan's seed, the same on every device. */
function ctSeed(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
// the board sets of a Howell or Mitchell evening: bs[round][table] = its set (boards set*bpr+1 …). No pair meets a set
// twice; the tables of a round play different sets where they can.
// Each table of the evening is an edge between its two pairs. Every pair plays every set once, so a set is a perfect
// matching of the pairs: the sets are taken one by one, each a perfect matching of the tables still free, its tables
// from rounds that do not have it yet where it can; a dead end starts again in another order. Then two sets are swapped
// along chains of tables (Kempe chains: no pair meets a set twice still) while fewer tables of a round share one.
// Seeded: every app finds the same sets
function ctBoardSets(rounds, n, seed) {
  const R = rounds.length;
  let h = (seed >>> 0) || 1; const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clashes = bs => bs.reduce((k, row) => k + row.length - new Set(row).size, 0);
  const E0 = []; rounds.forEach((tb, r) => tb.forEach(([a, b], ti) => E0.push({ r, ti, a, b })));
  // the sets as perfect matchings, one after the other
  const build = () => {
    const free = new Set(E0), bs = rounds.map(tb => tb.map(() => -1));
    for (let s = 0; s < R; s++) {
      const inc = [...Array(n)].map(() => []); for (const e of free) { inc[e.a].push(e); inc[e.b].push(e); }
      const taken = new Array(n).fill(false), rUsed = new Map(), pick = []; let steps = 0;
      const go = () => {
        let v = -1, best = null;   // the pair with the fewest tables left first
        for (let p = 0; p < n; p++) if (!taken[p]) { const o = inc[p].filter(e => !taken[e.a === p ? e.b : e.a]); if (!best || o.length < best.length) { v = p; best = o; if (!o.length) break; } }
        if (v < 0) return true;
        if (!best.length || ++steps > 4000) return false;
        shuffle(best).sort((x, y) => (rUsed.get(x.r) || 0) - (rUsed.get(y.r) || 0));   // a round without this set first
        for (const e of best) {
          const w = e.a === v ? e.b : e.a; taken[v] = taken[w] = true; rUsed.set(e.r, (rUsed.get(e.r) || 0) + 1); pick.push(e);
          if (go()) return true;
          taken[v] = taken[w] = false; rUsed.set(e.r, rUsed.get(e.r) - 1); pick.pop();
        }
        return false;
      };
      if (!go()) return null;
      for (const e of pick) { free.delete(e); bs[e.r][e.ti] = s; }
    }
    return bs;
  };
  // fewer tables of a round sharing a set: Kempe chains of two sets swapped
  const improve = bs0 => {
    const E = E0.map(e => ({ ...e, c: bs0[e.r][e.ti] }));
    const at = [...Array(n)].map(() => new Map()); for (const e of E) { at[e.a].set(e.c, e); at[e.b].set(e.c, e); }
    const cnt = rounds.map(() => new Map()); for (const e of E) cnt[e.r].set(e.c, (cnt[e.r].get(e.c) || 0) + 1);
    const share = (r, c) => Math.max(0, (cnt[r].get(c) || 0) - 1), move = (x, from, to) => { cnt[x.r].set(from, cnt[x.r].get(from) - 1); cnt[x.r].set(to, (cnt[x.r].get(to) || 0) + 1); };
    let cost = clashes(bs0);
    for (let it = 0; it < 6000 && cost > 0; it++) {
      const e = E[Math.floor(rnd() * E.length)], d = Math.floor(rnd() * R), c = e.c; if (d === c) continue;
      const chain = new Set([e]), todo = [e];
      while (todo.length) { const x = todo.pop(); for (const p of [x.a, x.b]) for (const k of [c, d]) { const y = at[p].get(k); if (y && !chain.has(y)) { chain.add(y); todo.push(y); } } }
      const rs = new Set([...chain].map(x => x.r)); let before = 0, after = 0;
      for (const r of rs) before += share(r, c) + share(r, d);
      for (const x of chain) move(x, x.c, x.c === c ? d : c);
      for (const r of rs) after += share(r, c) + share(r, d);
      if (after <= before) {
        for (const x of chain) { at[x.a].delete(x.c); at[x.b].delete(x.c); }
        for (const x of chain) { x.c = x.c === c ? d : c; at[x.a].set(x.c, x); at[x.b].set(x.c, x); }
        cost += after - before;
      } else for (const x of chain) move(x, x.c === c ? d : c, x.c);
    }
    const bs = rounds.map(tb => tb.map(() => -1)); for (const e of E) bs[e.r][e.ti] = e.c; return bs;
  };
  const floor = rounds.reduce((k, tb) => k + Math.max(0, tb.length - R), 0);   // more tables than sets: some must share
  let best = null;
  for (let a = 0; a < 12 && !(best && clashes(best) <= floor); a++) { const b = build(); if (b) { const v = improve(b); if (!best || clashes(v) < clashes(best)) best = v; } }
  return best || improve(rounds.map((tb, r) => tb.map(() => r)));   // none found: from every round on one set
}
// a table's boards: its own set (Howell, Mitchell), else the round's
const ctSetOf = (plan, r, ti) => ti != null && plan.bs && plan.bs[r] && plan.bs[r][ti] != null && plan.bs[r][ti] >= 0 ? plan.bs[r][ti] : r;
function ctMakePlan(x) {
  const P = x.pairs.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0) || String(a.pid).localeCompare(String(b.pid))).map(p => ({ a: p.a, b: p.b, ka: p.ka, kb: p.kb, ...(p.rb ? { rb: 1 } : {}), ...(p.cs ? { sys: p.cs, conv: p.cc || [], cx: 1 } : p.sys ? { sys: p.sys } : {}), ...(p.ds ? { sys2: p.ds, conv2: p.dc || [] } : {}) }));
  // an open evening: as many empty pairs as the players asked for (an even number), the players sit down later
  if (x.i && x.i.open) { P.length = 0; const n0 = Math.max(2, Math.ceil((+x.i.np || 8) / 2)); for (let k = 0; k < n0 + (n0 % 2); k++) P.push({ a: '', b: '', ka: '', kb: '', open: 1 }); }
  if (x.i && x.i.mem) ctMemPlan(x, P);
  if (P.length < 1) return null;   // one pair plays the robot pair
  if (P.length % 2 && x.i && x.i.mem) { const rp = { a: ctBotPick(x, P), b: '', ka: '', kb: '', robot: 1 }; P.push(rp); rp.b = ctBotPick(x, P); }
  if (P.length % 2) P.push(x.i && x.i.mem ? null : { a: 'Robot', b: 'Robot', ka: '', kb: '', robot: 1 });
  const n = P.length, R = Math.max(1, Math.floor((+x.i.b || 18) / (+x.i.bpr || 3)));   // after everyone has met everyone the circle goes on (the same opponents, other boards)
  const rounds = []; let arr = [...Array(n).keys()];
  if (x.i.mov === 'mitchell') { const tn = n / 2; for (let r = 0; r < R; r++) rounds.push([...Array(tn).keys()].map(i => [i, tn + (i + r) % tn])); }
  else for (let r = 0; r < R; r++) {
    const tb = []; for (let i = 0; i < n / 2; i++) { let a = arr[i], b = arr[n - 1 - i]; if (i > 0 && (r + i) % 2) [a, b] = [b, a]; tb.push([a, b]); }   // table 1: the first pair North-South every round (it never moves)
    rounds.push(tb); arr = [arr[0], arr[n - 1], ...arr.slice(1, n - 1)];
  }
  const m = {}; rounds.forEach((tb, r) => tb.forEach(([a, b], ti) => { const id = r + '_' + ti; m[id] = {}; for (const k of [P[a].ka, P[a].kb, P[b].ka, P[b].kb]) if (k) m[id][k] = 1; }));
  // Servet's test: whoever plays in it may write at every table (his app plays the robots of the empty ones)
  if (x.i && x.i.test) { const ks = P.flatMap(p => [p.ka, p.kb]).filter(Boolean); for (const id of Object.keys(m)) for (const k of ks) m[id][k] = 1; }
  let nr;
  if (x.i.mov === 'swiss') {   // Swiss: the first round drawn, the others made from the standings; every player may write at any table
    E.seed(ctSeed(x.id + ':' + x.d + ':swiss') || 1); const o = E.shuffle([...Array(n).keys()]); E.seed(null); nr = rounds.length;
    rounds.length = 0; rounds.push([...Array(n / 2).keys()].map(i => [o[2 * i], o[2 * i + 1]]));
    const all = {}; for (const p of P) for (const k of [p.ka, p.kb]) if (k) all[k] = 1;
    for (const k of Object.keys(m)) delete m[k]; for (let r = 0; r < nr; r++) for (let ti = 0; ti < n / 2; ti++) m[r + '_' + ti] = { ...all };
  }
  const bs = !nr && rounds.length > 1 && rounds[0].length > 1 && ['howell', 'mitchell'].includes(x.i.mov || 'howell') ? ctBoardSets(rounds, n, ctSeed(x.id + ':' + x.d + ':sets')) : null;
  return { plan: { pairs: P, rounds, ...(nr ? { nr } : {}), ...(bs ? { bs } : {}), mov: x.i.mov || 'howell', bpr: +x.i.bpr || 3, sys: x.i.sys, conv: x.i.conv || [], sc: x.i.sc, seed: ctSeed(x.id + ':' + x.d), ...(Array.isArray(x.i.deals) && x.i.deals.length ? { deals: x.i.deals } : {}), at: Date.now() }, m };
}
// the plan with the Swiss rounds that can be made now (from what the tables played)
// an online evening as the club's own tournament (the Clubs admin's tabs)
function ctMirror(plan, info, tmap, at, tid) { return window.CTMIR ? CTMIR.build(E, plan, info, tmap, at, tid) : null; }
function ctFill(plan, tmap) { return plan && plan.mov === 'swiss' && window.CTSW ? CTSW.fill(plan, tmap, E, (L, p, r, ti) => ctLine(ctActs(L), p, r, ti)) : plan; }
async function ctEnsurePlan(x) {
  if (x.plan || x.d > Date.now() || !(ctMine(x) || (x.i.mem && x.seek.some(s => s.k === ctMe())) || (x.i.test && typeof Net !== 'undefined' && Net.isAdmin())) || CT.planning) return;   // a test: the director's app writes it too (robots only, he watches)
  if (x.i.mem) x.mlist = await ctMembers(x.club);
  const p = ctMakePlan(x); if (!p) return;
  CT.planning = true;
  try { await ctSession(); await Net.Cloud.patch(ctPath(x, '/run/' + x.d), p); } catch (e) {}   // another app was first: its plan stays
  finally { CT.planning = false; await ctLoad(true); }
}
// a board of the evening: the deal from the plan's seed (board 1, 2 … with the usual dealer and vulnerability)
function ctPbnDeal(str) { const m = /^([NESW]):\s*(.+)$/.exec(String(str || '').trim()); if (!m) return null; const first = 'NESW'.indexOf(m[1]), hs = m[2].trim().split(/\s+/); if (hs.length !== 4) return null; const out = [[], [], [], []], RK = '23456789TJQKA'; hs.forEach((h, k) => { const ss = h.split('.'); if (ss.length !== 4) return; ss.forEach((cs, j) => { for (const ch of cs.toUpperCase().replace('10', 'T')) { const r = RK.indexOf(ch); if (r >= 0) out[(first + k) % 4].push((3 - j) * 13 + r); } }); }); return out.every(h => h.length === 13) ? out.map(h => h.sort((a, b) => b - a)) : null; }
// a board: from the club's hand file when the evening has one (a dealing machine's set), else from the evening's seed
function ctDeal(plan, board) { const f = plan.deals && ctPbnDeal(plan.deals[board - 1]); if (f) return f; E.seed(((plan.seed >>> 0) + (board + boOffAt(plan, board)) * 7919) >>> 0 || 1); const d = E.shuffle([...Array(52).keys()]); E.seed(null); return [0, 1, 2, 3].map(s => d.slice(s * 13, s * 13 + 13).sort((a, b) => b - a)); }
// where a pair plays: each round its table, direction, opponents and boards
function ctSched(plan, pi) {
  const out = [];
  plan.rounds.forEach((tb, r) => tb.forEach(([a, b], ti) => {
    if (a !== pi && b !== pi) return;
    const ns = a === pi, opp = plan.pairs[ns ? b : a];
    const s = ctSetOf(plan, r, ti); out.push({ r, ti, ns, opp, from: s * plan.bpr + 1, to: s * plan.bpr + plan.bpr });
  }));
  return out;
}
const ctMyPair = plan => { const me = ctMe(); return me ? plan.pairs.findIndex(p => p.ka === me || p.kb === me) : -1; };   // a robot's empty key is nobody's
const ctPairTxt = p => (p.robot && (!p.a || p.a === 'Robot')) || (!p.ka && !p.kb && !p.a && !p.b) ? '🤖 ' + T('Robot pair') : esc(p.a || '🤖') + ' – ' + esc(p.b || '🤖');
// the home page card: each tournament coming up, its countdown and whether you are registered
// a club's evening to show: the one being played, else the soonest
const ctFirst = L => L.slice().sort((a, b) => (b.d <= Date.now()) - (a.d <= Date.now()) || a.d - b.d)[0];
const nameKeyEq = n => Net.ruleKey(n || '') === ctMe();
// the new table look (a column on the left, name strips; the user, 2026-12-27): for now only at a test tournament's
// table on a tablet or a computer, to be tried before it goes to everyone
function ctNewLook() { return false; }   // back to the old table look everywhere (the user 2026-12-28)   // the new table look at every online tournament table (the user liked it at the test tournament, v1124)
const ctFind = key => { const [club, id] = String(key).split('|'); return ctList().find(x => x.club === club && x.id === id); };
// the tournament's window: what is played, the pairs, and register / look for a partner / cancel
function ctShow(key, err) {
  const x = ctFind(key); if (!x) { closeOv(); return; }
  ui.ctKey = key; if (x.i.mem) ctHomeAdd(x.club);
  if (x.i.open && x.plan) return ctShowOpen(key, x, err);
  if (x.i.mem && !x.plan) return ctShowMem(key, x, err);
  const i = x.i, mine = ctMine(x), seeking = x.seek.some(s => s.k === ctMe());
  const convs = (i.conv || []).map(k => typeof pracName === 'function' ? pracName(k) : k).join(', ');
  const sys = E.sysOf(i.sys) ? E.sysOf(i.sys).n : i.sys;
  const names = typeof Net.knownNames === 'function' ? Net.knownNames() : [];
  openOv('ctour', `<h2>🏛 ${esc(i.cn || x.club)}</h2><div class="big">${esc(i.n)}</div>
    <div class="grp"><span>${T('When')}</span><b>${esc(ctWhen(x.d))}</b><div>${[i.rep ? '🔁 ' + T('every week') : '', x.d > Date.now() ? '⏳ ' + ctLeft(x.d) : '🟢 ' + T('Started')].filter(Boolean).join(' · ')}</div></div>
    <div class="grp"><span>${T('What is played')}</span>${T('{0} boards', i.b)} · ${T('{0} boards a round', i.bpr)} · ${(i.sc === 'imp' ? 'IMP' : i.sc === 'both' ? 'IMP - MP' : 'MP')} · ${T('pairs against each other')}
      <div><b>${esc(sys)}</b>${convs ? ' · ' + esc(convs) : ''}</div>${x.i.mem ? '' : `<div class="muted">${T('Always played')}: ${esc(PRAC_BASICS.map(pracName).join(', '))}</div><div class="muted">${T('Everyone bids with this card, the robots too.')}</div>`}</div>
    <div class="grp"><span>${T('Pairs registered')} (${x.pairs.length}${i.np ? ' / ' + Math.floor(i.np / 2) : ''})</span>${x.pairs.length ? x.pairs.map((p, k) => `<div>${k + 1}. ${esc(p.a)} – ${esc(p.b)}</div>`).join('') : `<div class="muted">${T('Nobody yet.')}</div>`}</div>
    ${x.seek.length && !x.plan ? `<div class="grp"><span>🔎 ${T('Looking for a partner')}</span>${x.seek.map(s => esc(s.n)).join(', ')}<div class="muted">${T('Write to one of them, or the director pairs you.')}</div></div>` : ''}
    ${x.plan ? ctPlanHtml(x) : x.d <= Date.now() ? `<div class="grp"><span>🪑 ${T('Tables')}</span><div class="muted">${!x.pairs.length ? T('Nobody yet.') : '⏳ ' + T('The tables are being made…')}</div></div>` : ''}
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    ${x.d <= Date.now() && !mine ? `<div class="row2">` : mine ? `<div class="okmsg">✅ ${T('You are registered with {0}', esc(nameKeyEq(mine.a) ? mine.b : mine.a))}</div><div class="row2">${x.d > Date.now() ? `<button class="btn" data-ctcancel="${esc(key)}">${T('Cancel the registration')}</button>` : ''}`
      : `<div class="grp"><span>✍️ ${T('Register as a pair')}</span><input id="ctPartner" class="tok wide" list="ctNames" maxlength="20" placeholder="${T('Your partner\'s name')}"><datalist id="ctNames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="muted">${T('Your partner needs a name in BridgePlay (the same name they sign in with).')}</div></div>
        <div class="row2"><button class="btn new" data-ctreg="${esc(key)}">✍️ ${T('Register')}</button><button class="btn" data-ctrobot="${esc(key)}">🤖 ${T('Register with a robot partner')}</button><button class="btn" data-ctseek="${esc(key)}">${seeking ? '✖ ' + T('I no longer look for a partner') : '🔎 ' + T('I am looking for a partner')}</button>`}
      <button class="btn" data-ctadmin="${esc(key)}">⚙️ ${T('Admin')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
async function ctSession() { const n = myNm(); if (!n || !SET.pinH) throw new Error('signin'); if (!(await Net.Cloud.session(n, SET.pinH))) throw new Error('signin'); }
const ctPath = (x, p) => 'ot/' + encodeURIComponent(x.club) + '/' + encodeURIComponent(x.id) + p;
// robot: a player who wants to play with a robot partner (it bids with the tournament's card)
async function ctRegister(key, robot) {
  const x = ctFind(key), inp = $('ctPartner'), b = robot ? T('Robot') : (inp && inp.value || '').trim().slice(0, 20); if (!x || CT.busy) return;
  if (!b) { ctShow(key, T('Write your partner\'s name')); return; }
  if (!robot && Net.ruleKey(b) === ctMe()) { ctShow(key, T('Your partner cannot be you')); return; }
  if (x.i.np && x.pairs.length * 2 >= x.i.np) { ctShow(key, T('The tournament is full ({0} players).', x.i.np)); return; }
  if (!robot && x.pairs.some(p => p.ka === Net.ruleKey(b) || p.kb === Net.ruleKey(b))) { ctShow(key, T('{0} is already registered with another partner', b)); return; }
  CT.busy = true;
  try {
    if (!robot && !(await Net.Cloud.exists(b))) { ctShow(key, T('There is no player called {0} in BridgePlay', b)); return; }
    await ctSession();
    const pid = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    await Net.Cloud.put(ctPath(x, '/pairs/' + pid), { a: myNm(), b, ka: ctMe(), kb: robot ? '' : Net.ruleKey(b), d: x.d, ts: Date.now() });
    try { await Net.Cloud.put(ctPath(x, '/seek/' + Net.fbKey(myNm())), null); } catch (e) {}
    await ctLoad(true); flash('✅ ' + T('Registered: {0} – {1}', myNm(), b), 2500); ctShow(key);
  } catch (e) { ctShow(key, e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('The online database could not be reached.')); }
  finally { CT.busy = false; }
}
async function ctCancel(key) {
  const x = ctFind(key), mine = x && ctMine(x); if (!mine) return;
  askYes(T('Cancel your registration for {0}?', esc(x.i.n)), async () => {
    try { await ctSession(); await Net.Cloud.put(ctPath(x, '/pairs/' + mine.pid), null); await ctLoad(true); ctShow(key); } catch (e) { ctShow(key, T('The online database could not be reached.')); }
  });
}
async function ctSeek(key) {
  const x = ctFind(key); if (!x) return; const on = x.seek.some(s => s.k === ctMe());
  try { await ctSession(); await Net.Cloud.put(ctPath(x, '/seek/' + Net.fbKey(myNm())), on ? null : { n: myNm(), d: x.d, ts: Date.now() }); await ctLoad(true); ctShow(key); }
  catch (e) { ctShow(key, T('The online database could not be reached.')); }
}
/* ---- a members-only tournament (info.mem; Alanya's Sunday Online, 2026-12-13) ----
   Only the club's members (its list: gate/clubs/<club>/bm/playerdb) play, under their names in that list. Each
   BridgePlay player picks once which member they are (kept as seek/<their key>.m: the only place in ot/ they may write
   for themselves; d 0 = not looking for a partner). A pair registers with the partner chosen from the list (kb = the
   partner's key when they have picked themselves, else found when the tables are made). Whoever is still looking for a
   partner at the start plays all the same, the robot partner under a first name (no member's name). Registration
   closes five minutes before the start. */
CT.mem = {}; CT.pick = {};
async function ctMembers(club) {
  const c = CT.mem[club]; if (c && Date.now() - c.at < 60e3) return c.list;
  let L; try { L = await Net.Cloud.get('gate/clubs/' + encodeURIComponent(club) + '/bm/playerdb'); } catch (e) { return c ? c.list : []; }
  const seen = {}, out = [];
  for (const n of (Array.isArray(L) ? L : Object.values(L || {}))) { if (typeof n !== 'string') continue; const v = n.replace(/\./g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20), k = ctNK(v); if (k && !seen[k]) { seen[k] = 1; out.push(v); } }
  out.sort((a, b) => a.localeCompare(b, 'tr')); CT.mem[club] = { at: Date.now(), list: out }; return out;
}
const ctBpName = (x, m) => { const k = ctMemKey(x, m); const e = k && ((CT.all[x.club] || {})[x.id] || {}).seek; const n = e && e[k] && e[k].n; return n && ctNK(n) !== ctNK(m) ? n : ''; };   // the member's BridgePlay user name, when another
const ctMemKey = (x, m) => Object.keys(x.links || {}).find(k => ctNK(x.links[k]) === ctNK(m)) || '';
const ctInPair = (x, m) => x.pairs.find(p => ctNK(p.a) === ctNK(m) || ctNK(p.b) === ctNK(m));
const ctClosed = x => !x.wait && x.d - Date.now() < 60e3;
const ctHM = t => new Date(t).toLocaleTimeString(SET.lang || undefined, { hour: '2-digit', minute: '2-digit' });
const ctLink = x => location.origin + location.pathname.replace(/[^/]*$/, '') + (/^[\w-]{1,40}\.html$/.test(x.i.page || '') ? x.i.page : '?ot=' + x.club + '.' + x.id);   // a page of its own: the WhatsApp preview shows the steps (pazar.html)
// a robot partner's name: a first name no member of the club has (the same plan on every device: picked in order)
function ctBotPick(x, P) {
  const L = Array.isArray(x.i.bots) && x.i.bots.length ? x.i.bots : ['Feride', 'Rasim', 'Nevin', 'Haldun', 'Leman', 'Nihat', 'Gönül', 'Turgut', 'Melek', 'Oktay', 'Nermin', 'Sabri', 'Hülya', 'Cevdet', 'Saadet', 'Rüştü'];   // uncommon first names (no player's)
  const words = new Set(); for (const m of (x.mlist || [])) for (const w of String(m).split(/\s+/)) words.add(ctNK(w));
  const used = new Set(P.flatMap(p => [ctNK(p.a), ctNK(p.b)]));
  return L.find(n => !words.has(ctNK(n)) && !used.has(ctNK(n))) || L.find(n => !used.has(ctNK(n))) || 'Robot';
}
// the plan's pairs: the partners' keys found, and everyone still looking for a partner with a robot partner
function ctMemPlan(x, P) {
  for (const p of P) { if (!p.kb && p.b) p.kb = ctMemKey(x, p.b); if (!p.ka && p.a) p.ka = ctMemKey(x, p.a); }
  for (const s of (x.seek || []).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0))) {
    if (P.some(p => p.ka === s.k || p.kb === s.k)) continue;
    P.push({ a: String((x.links || {})[s.k] || s.n || '').slice(0, 20), b: '', ka: s.k, kb: '', ...(s.cs ? { sys: s.cs, conv: s.cc || [], cx: 1 } : {}) });
    P[P.length - 1].b = ctBotPick(x, P); P[P.length - 1].rb = 1;   // a robot partner (not one of the club's players)
  }
}
async function ctShowMem(key, x, err) {
  if (!CT.mem[x.club]) { openOv('ctour', `<h2>🌐 ${esc(x.i.n)}</h2><div class="muted">${T('Loading…')}</div><div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`); await ctMembers(x.club); if (ui.overlay !== 'ctour') return; }
  if (Date.now() - CT.mem[x.club].at > 60e3) ctMembers(x.club).then(() => { if (ui.overlay === 'ctour' && ui.ctKey === key && !document.activeElement?.matches?.('input')) ctShow(key); });   // a name added since: on every phone within a minute
  const L = CT.mem[x.club].list, me = ctMe(), mine = ctMine(x), seeking = x.seek.some(s => s.k === me), closed = ctClosed(x);
  const col = n => { let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return ['#8e44ad', '#2980b9', '#16a085', '#d35400', '#27ae60', '#c0392b', '#2c3e50', '#7d6608'][h % 8]; };
  const ini = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toLocaleUpperCase('tr');
  const av = n => `<span class="ctmav" style="background:${col(n)}">${esc(ini(n))}</span>`;
  const head = `<div class="ctmhead"><b>${x.i.cont ? '🔁 ' + T('Always open') + (x.wait ? '' : ' · ' + esc(ctHM(x.d))) : esc(ctWhen(x.d))}</b><div>${esc(({ mitchell: 'Mitchell', barometer: T('Barometer'), swiss: T('Swiss') })[x.i.mov] || 'Howell')} · ${T('{0} boards', x.i.b)} · ${esc(E.sysOf(x.i.sys) ? E.sysOf(x.i.sys).n : x.i.sys || '')}</div><div class="ctmcd">${x.wait ? '⏳ ' + T('It starts 15 minutes after the first pair registers') : `⏰ ${x.d > Date.now() ? ctLeft(x.d) : T('Started')}${!closed ? ' · ' + T('Registration closes at {0}', ctHM(x.d - 60e3)) : ''}`}</div></div>`;
  const pairsH = `<div class="ctmsec">👥 ${T('Pairs registered')} (${x.pairs.length})</div><div class="ctmlist">${x.pairs.length ? x.pairs.map((p, k) => { const bp = [ctBpName(x, p.a), ctBpName(x, p.b)].filter(Boolean); return `<div class="ctmpair${p === mine ? ' me' : ''}">${k + 1}. ${esc(p.a)} – ${esc(p.b)}${p === mine ? ' ⭐' : ''}${bp.length ? `<small class="ctmbp">📱 ${esc(bp.join(', '))}</small>` : ''}</div>`; }).join('') : `<div class="ctmpair muted">${T('Nobody yet.')}</div>`}</div>`;
  const seekH = x.seek.length ? `<div class="ctmsec">🔎 ${T('Looking for a partner')}</div><div class="ctmlist">${x.seek.map(s => `<div class="ctmpair">${esc(x.links[s.k] || s.n)}</div>`).join('')}</div>` : '';
  const errH = err ? `<div class="err">${esc(err)}</div>` : '';
  const close = `<button class="btn closeb" id="oClose">${T('Close')}</button>`;
  if (x.i.test && typeof Net !== 'undefined' && Net.isAdmin()) {   // the director's robot test: watch it, nothing to register (the user, 2026-12-27: "no Watch here")
    const go = x.d <= Date.now();
    openOv('ctour', `<h2>🌐 ${esc(x.i.n)}</h2>${head}<div class="big">${go ? '🟢 ' + T('Started') : '⏳ ' + esc(ctLeft(x.d))}</div>${pairsH}
      <div class="row2"><button class="btn new" data-ctwatchgo="${esc(key)}" ${go ? '' : 'disabled'}>👁 ${T('Watch')}</button>${close}</div>`);
    if (!go) setTimeout(() => { if (ui.overlay === 'ctour' && ui.ctKey === key) ctShow(key); }, Math.min(30e3, x.d - Date.now() + 1500));
    return;
  }
  let body;
  if (!x.myM && !mine) {   // first: which member is this player
    const sel = CT.pick[key + ':me'] || '';
    const rows = L.map(n => { const k = ctMemKey(x, n), taken = k && k !== me;
      return `<button class="ctmit${sel === n ? ' sel' : ''}${taken ? ' off' : ''}" data-ctmme="${esc(n)}" data-n="${esc(ctNK(n))}"${taken ? ' disabled' : ''}>${av(n)}<span>${esc(n)}${ctBpName(x, n) ? `<small class="ctmbp">📱 ${esc(ctBpName(x, n))}</small>` : ''}</span>${taken ? `<em>🔗 ${T('another account')}</em>` : sel === n ? '<em>✓</em>' : ''}</button>`; }).join('');
    body = `<h3 class="ctmq">${T('Which one are you in the club\'s list?')}</h3><div class="muted">${T('Your BridgePlay name: {0}. You choose once; it is remembered.', '<b>' + esc(myNm() || '') + '</b>')}</div>
      <input id="ctMemQ" class="tok wide" placeholder="🔍 ${T('Type your name…')}" autocomplete="off"><div class="ctmlist ctmscroll">${rows || `<div class="ctmpair muted">${T('Nobody yet.')}</div>`}</div>${errH}
      <button class="btn ctmask" onclick="ctNotListed(${esc(JSON.stringify(String(x.i.n||'')))})">✉️ ${T('Not in the list? Write to the club\'s director.')}</button>${pairsH}${seekH}<div class="row2">${sel ? `<button class="btn new" data-ctmlink="${esc(key)}">✓ ${T('Yes, I am {0}', esc(sel))}</button><button class="btn red" data-ctmundo="${esc(key + ':me')}">✖ ${T('Wrong name')}</button>` : ''}${close}</div>`;
  } else if (mine && mine.kb === me && mine.ka !== me && !closed && !ctCardOk(key)) {   // registered by the partner: first his own card
    body = `<div class="ctmok"><b>✓ ${T('You are registered')}</b><div class="ctmokp">${esc(mine.a)} – ${esc(mine.b)}</div></div>${ctCardBox(x, mine, key)}${head}${pairsH}${seekH}${errH}<div class="row2"><button class="btn ctmwa" data-ctmwa="${esc(key)}">🟢 WhatsApp</button>${close}</div>`;
  } else if (mine) {   // registered
    const other = ctNK(mine.a) === ctNK(x.myM) || mine.ka === me ? mine.b : mine.a, canCancel = (mine.ka === me || mine.kb === me) && !closed;
    body = `<div class="ctmok"><b>✓ ${T('You are registered')}</b><div class="ctmokp">${esc(mine.a)} – ${esc(mine.b)}</div><div class="muted">${T('At the start time tap this card: you sit at your table.')}</div></div>${ctCardBox(x, mine)}${head}${pairsH}${seekH}${errH}
      <div class="row2">${canCancel ? `<button class="btn red" data-ctcancel="${esc(key)}">✖ ${T('Cancel the registration')}</button>` : ''}<button class="btn ctmwa" data-ctmwa="${esc(key)}">🟢 WhatsApp</button>${close}</div>`;
    void other;
  } else if (!closed && !ctCardOk(key)) {   // first the card (the user: "it went on without asking for my convention card")
    body = `${head}<div class="ctmme">👤 ${esc(x.myM)} · <button class="linkb" data-ctmunlink="${esc(key)}">${T('change')}</button></div>${ctCardBox(x, null, key)}${pairsH}${seekH}${errH}<div class="row2"><button class="btn ctmwa" data-ctmwa="${esc(key)}">🟢 WhatsApp</button>${close}</div>`;
  } else {   // choose a partner
    const sel = CT.pick[key] || '';
    const rows = L.filter(n => ctNK(n) !== ctNK(x.myM)).map(n => { const inP = ctInPair(x, n), sk = x.seek.some(s => ctNK(x.links[s.k] || s.n) === ctNK(n)), bp = ctBpName(x, n);
      return `<button class="ctmit${sel === n ? ' sel' : ''}${inP ? ' off' : ''}" data-ctmpick="${esc(key + '|' + n)}" data-n="${esc(ctNK(n) + ' ' + ctNK(bp))}"${inP || closed ? ' disabled' : ''}>${av(n)}<span>${esc(n)}${bp ? `<small class="ctmbp">📱 ${esc(bp)}</small>` : ''}</span>${inP ? `<em class="t2">${T('registered')}</em>` : sk ? `<em class="t1">🔎 ${T('looking for a partner')}</em>` : ''}</button>`; }).sort((a, b) => (b.includes('class="t1"') - a.includes('class="t1"'))).join('');
    body = `${head}<div class="ctmme">👤 ${esc(x.myM)} · <button class="linkb" data-ctmunlink="${esc(key)}">${T('change')}</button> · <button class="linkb" data-ctmcardre="${esc(key)}">📋 ${T('Your pair\'s convention card')}</button></div>
      ${closed ? `<div class="err">${T('Registration is closed')}</div>` : `<div class="ctmsec">🤝 ${T('Choose your partner')}</div><input id="ctMemQ" class="tok wide" placeholder="🔍 ${T('Type your name…')}" autocomplete="off"><div class="ctmlist ctmscroll">${rows}</div>
      ${sel ? `<div class="row2"><button class="btn new" data-ctmreg="${esc(key)}">✍️ ${T('Register with {0}', esc(sel))}</button><button class="btn red" data-ctmundo="${esc(key)}">✖ ${T('Wrong name')}</button></div>` : ''}
      <div class="row2"><button class="btn ctmseekb" data-ctmrobot="${esc(key)}">🤖 ${T('Register with a robot partner')}</button></div>
      <div class="row2"><button class="btn ctmseekb${seeking ? ' on' : ''}" data-ctmseek="${esc(key)}">${seeking ? '✖ ' + T('I no longer look for a partner') : '🔎 ' + T('I am looking for a partner')}</button></div>
`}
      ${pairsH}${seekH}${errH}<div class="row2"><button class="btn ctmwa" data-ctmwa="${esc(key)}">🟢 WhatsApp</button><button class="btn" data-ctadmin="${esc(key)}">⚙️ ${T('Admin')}</button>${close}</div>`;
  }
  const adm = typeof Net !== 'undefined' && Net.isAdmin();
  const two = n => String(n).padStart(2, '0'), dd = new Date(x.d), dv = dd.getFullYear() + '-' + two(dd.getMonth() + 1) + '-' + two(dd.getDate()), tv = two(dd.getHours()) + ':' + two(dd.getMinutes());
  let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {}
  const admH = !adm ? '' : CT.edit === key ? `<div class="ctmadm"><b>⏰ ${T('Day and time')}</b><div class="ctmadmr"><input type="date" id="ctmD" value="${dv}"><input type="time" id="ctmT" value="${tv}"></div>${pw ? '' : `<input id="ctmPw" class="tok wide" type="password" placeholder="🔑 ${T('Club password')}">`}<div class="row2"><button class="btn new" data-ctmat="${esc(key)}">💾 ${T('Save')}</button><button class="btn" data-ctmatx="1">${T('Cancel')}</button></div><div class="muted">🔁 ${T('Then every week on the same day and time.')}</div></div>`
    : `<button class="btn ctmadmb" data-ctmedit="${esc(key)}">⏰ ${T('Change the day and time')}</button>`;
  const td = adm || ctIsTd(x);
  const addH = td ? `<div class="ctmadd"><input id="ctmAddN" class="tok" maxlength="20" placeholder="➕ ${T('Add a member to the club list')}"><button class="btn new" data-ctmadd="${esc(key)}">➕ ${T('Add')}</button></div>` : '';
  const tdpH = td && x.d - Date.now() < 3 * 3600e3 ? `<button class="btn gold ctmadmb" data-cttdp="${esc(key)}">🧑‍⚖️ ${T('TD panel')}</button>` : '';
  openOv('ctour', `<div class="ctmem"><h2>🌐 ${esc(x.i.n)} <small>${esc(x.i.cn || '')}</small></h2>${tdpH}${admH}${body}${addH}</div>`);
  const q = $('ctMemQ'); if (q) { q.value = CT.q || ''; q.oninput = () => { CT.q = q.value; const v = ctNK(q.value); document.querySelectorAll('.ctmem .ctmit').forEach(b => { b.style.display = !v || b.dataset.n.includes(v) || b.dataset.n.split('').length && String(b.textContent).toLocaleLowerCase('tr').split(/\s+/).some(w => ctNK(w).startsWith(v)) ? '' : 'none'; }); }; if (CT.q) q.oninput(); }
}
async function ctMemSave(key, m, d) {   // this player's member (and whether looking for a partner: d = the start, else 0)
  const x = ctFind(key); if (!x) return; ctHomeAdd(x.club);
  try { await ctSession(); await Net.Cloud.put(ctPath(x, '/seek/' + Net.fbKey(myNm())), m ? { n: myNm(), d: d || 0, m: m.slice(0, 20), ts: Date.now(), ...ctMyCard() } : null); await ctLoad(true); CT.q = ''; ctShow(key); if (typeof clubDayCheck === 'function') clubDayCheck(); }
  catch (e) { ctShow(key, e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('The online database could not be reached.')); }
}
async function ctMemSetAt(key) {   // the administrator moves the tournament (the user): the start, and the sign-ups made for the old one
  const x = ctFind(key), d = $('ctmD'), tm = $('ctmT'); if (!x || !d || !tm || !d.value || !tm.value) return;
  const [Y, M, D] = d.value.split('-').map(Number), [h, mi] = tm.value.split(':').map(Number), at = new Date(Y, M - 1, D, h, mi).getTime();
  if (!(at > Date.now() - 60e3)) { ctShow(key, T('Choose a time in the future')); return; }
  let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {} const pe = $('ctmPw'); if (pe && pe.value.trim()) pw = pe.value.trim();
  if (!pw) { ctShow(key, T('Club password')); return; }
  try {
    const uid = await Net.Cloud.uid(); await Net.Cloud.put('gate/csess/' + uid, { club: x.club, pw });
    const t = (CT.all[x.club] || {})[x.id] || {}, base = ctPath(x, '');
    await Net.Cloud.put(base + '/info/at', at);
    for (const [k, p] of Object.entries(t.pairs || {})) if (p && p.d === x.d) await Net.Cloud.put(base + '/pairs/' + k + '/d', at);
    for (const [k, p] of Object.entries(t.seek || {})) if (p && p.d === x.d) await Net.Cloud.put(base + '/seek/' + k + '/d', at);
    try { localStorage.setItem('bp-cpw:' + x.club, pw); } catch (e) {}
    CT.edit = null; await ctLoad(true); flash('✅ ' + ctWhen(at), 2500); ctShow(key);
  } catch (e) { try { localStorage.removeItem('bp-cpw:' + x.club); } catch (q) {} ctShow(key, T('Wrong password') + ' / ' + T('The online database could not be reached.')); }
}
/* Adding members (the user, 2026-12-13): only the administrator and the club's TD — the owner, or a phone that gave the
   club password — never a player. Players' own names at BridgeScore tables no longer go into the list either. */
function ctIsTd(x) {
  let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {}
  if (pw) return true;
  CT.own = CT.own || {};
  if (!(x.club in CT.own)) { CT.own[x.club] = ''; Net.Cloud.get('gate/clubs/' + encodeURIComponent(x.club) + '/info/owner').then(o => { CT.own[x.club] = o || ''; if (o && ctOwnMe(o) && ui.ctKey) { const k = ui.ctKey, y = ctFind(k); if (y && y.club === x.club && document.querySelector('.ctmem') && !document.querySelector('.ctmem input:focus')) ctShow(k); } }).catch(() => {}); }
  return !!CT.own[x.club] && ctOwnMe(CT.own[x.club]);
}
function ctOwnMe(o) { const n = myNm() || ''; return !!n && (o === Net.nameKey(n) || o === Net.fbKey(n));
}
async function ctMemAdd(key) {   // the administrator or the TD adds a name to the club's member list (the user: a player missing from it)
  const x = ctFind(key), el = $('ctmAddN'); if (!x || !el) return;
  if (!(Net.isAdmin() || ctIsTd(x))) return;
  const n = el.value.replace(/\./g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20); if (!n) return;
  try {
    const p = 'gate/clubs/' + encodeURIComponent(x.club) + '/bm/playerdb', cur = await Net.Cloud.get(p), L = Array.isArray(cur) ? cur.filter(v => typeof v === 'string') : Object.values(cur || {}).filter(v => typeof v === 'string');
    if (L.some(v => ctNK(v) === ctNK(n))) { flash('ℹ️ ' + T('{0} is already in the list', n), 2500); return; }
    L.push(n); await Net.Cloud.put(p, L); delete CT.mem[x.club]; await ctMembers(x.club);
    flash('✅ ' + T('Added: {0}', n), 2500); ctShow(key);
  } catch (e) { ctShow(key, T('The online database could not be reached.')); }
}
async function ctMemRegister(key, robot) {   // robot: a robot partner under a first name no member has (the user, 2026-12-27)
  const x = ctFind(key); if (!x || CT.busy || !x.myM) return;
  if (robot) { x.mlist = CT.mem[x.club] ? CT.mem[x.club].list : []; CT.pick[key] = ctBotPick(x, x.pairs.concat([{ a: x.myM, b: '' }])); }
  const b = CT.pick[key]; if (!b) return;
  if (ctClosed(x)) { ctShow(key, T('Registration is closed')); return; }
  if (!robot && ctInPair(x, b)) { ctShow(key, T('{0} is already registered with another partner', b)); return; }
  if (ctMine(x)) { ctShow(key); return; }
  CT.busy = true;
  try {
    await ctSession();
    const pid = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    await Net.Cloud.put(ctPath(x, '/pairs/' + pid), { a: x.myM, b, ka: ctMe(), kb: robot ? '' : ctMemKey(x, b), na: String(myNm() || '').slice(0, 20), nb: robot ? '' : ctBpName(x, b).slice(0, 20), d: x.d, ts: Date.now(), ...(robot ? { rb: 1 } : {}), ...ctMyCard() });
    if (x.wait) ctOtPush(x, x.d);
    try { await Net.Cloud.put(ctPath(x, '/seek/' + Net.fbKey(myNm())), { n: myNm(), d: 0, m: x.myM, ts: Date.now() }); } catch (e) {}
    CT.pick[key] = ''; CT.q = ''; await ctLoad(true); flash('✅ ' + T('Registered: {0} – {1}', x.myM, b), 2500); ctShow(key); if (typeof clubDayCheck === 'function') clubDayCheck();
  } catch (e) { ctShow(key, e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('The online database could not be reached.')); }
  finally { CT.busy = false; }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ctmrobot],[data-ctmadd],[data-ctmedit],[data-ctmat],[data-ctmatx],[data-ctmundo],[data-ctmme],[data-ctmlink],[data-ctmpick],[data-ctmreg],[data-ctmseek],[data-ctmunlink],[data-ctmwa]'); if (!t) return;
  const ov = ui.ctKey;
  if (t.dataset.ctmadd) { ctMemAdd(t.dataset.ctmadd); return; }
  if (t.dataset.ctmedit) { CT.edit = t.dataset.ctmedit; ctShow(ov); return; }
  if (t.dataset.ctmatx) { CT.edit = null; ctShow(ov); return; }
  if (t.dataset.ctmat) { ctMemSetAt(t.dataset.ctmat); return; }
  if (t.dataset.ctmundo) { CT.pick[t.dataset.ctmundo] = ''; ctShow(ov); return; }
  if (t.dataset.ctmme != null) { CT.pick[ov + ':me'] = t.dataset.ctmme; ctShow(ov); return; }
  if (t.dataset.ctmlink) { const k = t.dataset.ctmlink, m = CT.pick[k + ':me']; if (m) { const x = ctFind(k); if (x && ctMemKey(x, m) && ctMemKey(x, m) !== ctMe()) { ctShow(k, T('This name belongs to another account. Ask the club\'s director.')); return; } ctMemSave(k, m, 0); } return; }
  if (t.dataset.ctmpick) { const i = t.dataset.ctmpick.indexOf('|', t.dataset.ctmpick.indexOf('|') + 1), k = t.dataset.ctmpick.slice(0, i); CT.pick[k] = t.dataset.ctmpick.slice(i + 1); ctShow(k); return; }
  // the reminder before the start comes as a notification (an app that is closed too): the browser's question with this tap
  if ((t.dataset.ctmreg || t.dataset.ctmrobot || t.dataset.ctmseek || t.dataset.ctmlink) && 'Notification' in window && Notification.permission === 'default' && SET.notify !== false) Notification.requestPermission().then(p => { if (p === 'granted') { SET.notify = true; Store.saveSettings(SET); save(); if (typeof pushSetup === 'function') pushSetup(true); } }).catch(() => {});
  if (t.dataset.ctmreg) { ctMemRegister(t.dataset.ctmreg); return; }
  if (t.dataset.ctmrobot) { ctMemRegister(t.dataset.ctmrobot, true); return; }
  if (t.dataset.ctmseek) { const x = ctFind(t.dataset.ctmseek); if (!x || ctClosed(x)) return; ctMemSave(t.dataset.ctmseek, x.myM, x.seek.some(s => s.k === ctMe()) ? 0 : x.d); return; }
  if (t.dataset.ctmunlink) { CT.pick[t.dataset.ctmunlink + ':me'] = ''; ctMemSave(t.dataset.ctmunlink, '', 0); return; }
  if (t.dataset.ctmwa) { const x = ctFind(t.dataset.ctmwa); if (!x) return; const txt = '🌐 ' + x.i.n + (x.i.cn ? ' · ' + x.i.cn : '') + '\n' + ctWhen(x.d) + (x.i.rep ? ' · 🔁' : '') + '\n' + ctLink(x); window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); }
});

/* the home page's card (the user: "from the home page too"): a members' tournament of the clubs this player plays at
   (a table taken there, or this tournament opened from its link: bp-otclubs). Only those clubs are read. */
// at a members' tournament's table nobody writes to other players (the user: partners must not message each other); the administrator's messages stay
function ctPushList(tz) {
  if (typeof ctList !== 'function') return [];
  return ctList().filter(x => x.i.mem && (x.myM || ctMine(x))).slice(0, 2).map(x => {
    if (x.i.cont) return { i: x.club, n: (x.i.n + (x.i.cn ? ' · ' + x.i.cn : '')).slice(0, 30), a: '', s: [], o: 1 };   // no time: only so the first pair's notification finds this phone
    let wd = 0, hm = '';
    try { const f = new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(x.d)), g = t => (f.find(q => q.type === t) || {}).value;
      wd = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(g('weekday')) + 1; hm = g('hour') + ':' + g('minute'); } catch (e) {}
    return wd && /^\d\d:\d\d$/.test(hm) ? { i: x.club, n: (x.i.n + (x.i.cn ? ' · ' + x.i.cn : '')).slice(0, 30), a: '', s: [[x.i.rep ? wd : wd, hm]] } : null;
  }).filter(Boolean);
}
function ctNoTalk() { const t = CT.tbl; return !!(t && !t.watch); }   // at any tournament table: no private messages (the user, 2026-12-27)
const ctHomeClubs = () => { let L = []; try { L = JSON.parse(localStorage.getItem('bp-otclubs') || '[]') || []; } catch (e) {} try { if (typeof myClubIds === 'function') L = L.concat(myClubIds()); } catch (e) {} return [...new Set(L.filter(c => /^[\w-]{1,40}$/.test(c)))].slice(0, 8); };
function ctHomeAdd(club) { try { const L = JSON.parse(localStorage.getItem('bp-otclubs') || '[]') || []; if (!L.includes(club)) { L.unshift(club); localStorage.setItem('bp-otclubs', JSON.stringify(L.slice(0, 6))); } } catch (e) {} }
async function ctHomeLoad() {
  if (typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on || ui.overlay === 'clubs') return;
  const C = ctHomeClubs();
  try { await Net.Cloud.uid(); } catch (e) { return; }
  CT.all = CT.all || {};
  for (const c of C) { try { const v = await Net.Cloud.get('ot/' + encodeURIComponent(c)); if (v) CT.all[c] = v; else delete CT.all[c]; } catch (e) {} }
  await ctContOthers(C);
  ctContSave();
  ctRemind(); if (typeof render === 'function' && !ui.overlay) render();
  for (const x of ctList()) if (x.i.mem && !x.plan && x.d <= Date.now() && Date.now() - x.d < 3 * 3600e3) ctEnsurePlan(x);
}
/* Every club's continuous tournament (Alanya Online) is on everyone's home page once a member has registered (the user, 2026-12-28:
   "it must not stay inside the club's page"): which clubs have one is looked up once an hour (shallow reads), then only its
   info, sign-ups and the runs of those sign-ups are read */
async function ctContOthers(C) {
  let L = null; try { const o = JSON.parse(localStorage.getItem('bp-otcl') || 'null'); if (o && Date.now() - o.at < 3600e3) L = o.L; } catch (e) {}
  if (!L) {
    L = [];
    try { for (const c of Object.keys(await Net.Cloud.get('ot?shallow=true') || {})) { if (c === '_bo' || !/^[\w-]{1,40}$/.test(c)) continue;
      for (const id of Object.keys(await Net.Cloud.get('ot/' + c + '?shallow=true') || {})) { const i = await Net.Cloud.get('ot/' + c + '/' + id + '/info').catch(() => null); if (i && i.cont && i.mem && !i.test) L.push([c, id]); } } } catch (e) { return; }
    try { localStorage.setItem('bp-otcl', JSON.stringify({ at: Date.now(), L })); } catch (e) {}
  }
  for (const [c, id] of L) {
    if (C.includes(c)) continue;
    try {
      const b = 'ot/' + c + '/' + id, info = await Net.Cloud.get(b + '/info'); if (!info) continue;
      const pairs = await Net.Cloud.get(b + '/pairs') || null, seek = await Net.Cloud.get(b + '/seek') || null, run = {};
      for (const d of new Set(Object.values(pairs || {}).map(p => p && +p.d).filter(d => d > 0 && Date.now() - d < 6 * 3600e3))) { const r = await Net.Cloud.get(b + '/run/' + d + '/plan').catch(() => null); if (r) run[d] = { plan: r, seats: await Net.Cloud.get(b + '/run/' + d + '/seats').catch(() => null), t: await Net.Cloud.get(b + '/run/' + d + '/t').catch(() => null) }; }
      (CT.all[c] = CT.all[c] || {})[id] = { info, pairs, seek, run };
    } catch (e) {}
  }
}
/* The always-open tournament's home tile is drawn at once from the last copy (the user, 2026-12-27: the old Bridge Online
   button showed first, then turned into Alanya Online): only the cont tournaments' info and sign-ups, refreshed on every load. */
function ctContSave() {
  const o = {};
  for (const [c, v] of Object.entries(CT.all || {})) for (const [id, t] of Object.entries(v || {})) if (t && t.info && t.info.cont) (o[c] = o[c] || {})[id] = { info: t.info, pairs: t.pairs || null, seek: t.seek || null };
  try { localStorage.setItem('bp-otcont', JSON.stringify(o)); } catch (e) {}
}
try { const o = JSON.parse(localStorage.getItem('bp-otcont') || '{}'); if (Object.keys(o).length) CT.all = CT.all || {}; for (const [c, v] of Object.entries(o)) if (!CT.all[c]) CT.all[c] = v; } catch (e) {}
setTimeout(ctHomeLoad, 1500); setInterval(ctHomeLoad, 4 * 60e3);
/* Back at your table by itself (the user, 2026-12-13): a members' tournament you are registered in is running and this phone
   is not at its table (the app was closed, the phone dropped, it just started): you sit down again — the robot that played
   your seat finishes the board it is on, then the seat is yours. Not after you left the table yourself (until the app is opened again). */
// Bridge Online: the table you were sitting at (the user, 2026-12-28: "the system took me off, I could not go back" — the phone
// had reopened the app): for 10 minutes after you were last there you are seated again by itself, even with nobody else at it.
// Leaving by choice (Home) forgets it.
const BO_LAST = 'bp-bolast';
function boLastSet(key) { try { localStorage.setItem(BO_LAST, JSON.stringify({ k: key, ts: Date.now() })); } catch (e) {} }
function boLastClear() { try { localStorage.removeItem(BO_LAST); } catch (e) {} }
async function boBack() {
  let L = null; try { L = JSON.parse(localStorage.getItem(BO_LAST) || 'null'); } catch (e) {}
  if (!L || !L.k || Date.now() - (+L.ts || 0) > 10 * 60e3) return false;
  if (CT.tbl || CT.noAuto || (typeof online === 'function' && online()) || (G && G.id !== 'idle' && (G.phase === 'bid' || G.phase === 'play'))) return false;
  if (window.RIFKI && window.RIFKI.isOpen && window.RIFKI.isOpen()) return false;
  CT.autoBusy = true;
  try {
    await boLoad(true);
    const x = ctFind(L.k);
    if (!x || !x.plan || (x.run && x.run.kick && (+x.run.kick._all || x.run.kick[ctMe()])) || ctMyPair(x.plan) < 0 || ctCurRound(x.plan, x.run && x.run.t) < 0) { boLastClear(); return false; }
    if (CT.tbl || CT.noAuto) return false;
    if (ui.overlay) closeOv();
    await ctSit(L.k, 0); if (!CT.tbl) return false;
    flash('🪑 ' + T('You are in your seat again.'), 3500);
    return true;
  } catch (e) { return false; } finally { CT.autoBusy = false; }
}
async function ctAutoSit() {
  if (CT.tbl || CT.noAuto || CT.waiting || CT.autoBusy || typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on || document.visibilityState === 'hidden') return;
  if (typeof ctList !== 'function') return;
  if (await boBack()) return;
  const now = Date.now(), L = ctList().filter(x => x.i.mem && x.d <= now + 5e3 && now - x.d < 5 * 3600e3);
  if (!L.length) return;
  CT.autoBusy = true;
  try {
    await ctLoad(true);
    for (const y of ctList().filter(x => x.i.mem && x.d <= now + 5e3 && now - x.d < 5 * 3600e3)) {
      if (!y.plan) { await ctEnsurePlan(y); await ctLoad(true); }
      const x = ctFind(y.club + '|' + y.id);
      if (!x || !x.plan || ctMyPair(x.plan) < 0 || ctCurRound(x.plan, x.run && x.run.t) < 0 || CT.tbl || CT.noAuto) continue;
      if (typeof online === 'function' && online() && !G.ct) { Net.tourLeave(); await new Promise(r => setTimeout(r, 800)); }   // at another online table (the user, 2026-12-27): the tournament comes first — leave it (the host hands it over), then sit down
      if (window.RIFKI && window.RIFKI.isOpen && window.RIFKI.isOpen()) { try { window.RIFKI.close(); } catch (e) {} }
      if (ui.overlay) closeOv();
      flash('🪑 ' + T('Back at your tournament table'), 3000);
      let r = ctCurRound(x.plan, x.run && x.run.t); try { r = Math.max(r, +(localStorage.getItem('ct-r-' + x.id + x.d) || 0)); } catch (e) {}
      await ctSit(x.club + '|' + x.id, r); break;
    }
  } catch (e) {} finally { CT.autoBusy = false; }
}
setInterval(ctAutoSit, 20e3); setTimeout(ctAutoSit, 4000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(ctAutoSit, 1500); });
function ctHomeHtml() {
  if (typeof ctList !== 'function') return '';
  const C = ctHomeClubs();
  // on the home page only from two hours before the start until it starts (the user, 2026-12-27: then it goes; registered players are seated by ctAutoSit); the club's page shows it always
  // a continuous one (Alanya Online) as soon as a pair has registered or someone looks for a partner, until it is over (the user, 2026-12-28)
  return ctList().filter(x => x.i.mem && (x.i.cont || C.includes(x.club)) && (x.i.cont ? (x.pairs.length || x.seek.length) && x.d + 4 * 3600e3 > Date.now() : x.d - Date.now() < 2 * 3600e3 && x.d > Date.now())).slice(0, 2).map(ctMemCard).join('');
}
// the home page's Bridge Online button gives its place to a continuous members' tournament of this player's clubs (the user, 2026-12-27)
function ctContTile() {
  if (typeof ctList !== 'function' || !CT.all) return '';
  const C = ctHomeClubs(), x = ctList().find(y => y.i.cont && y.i.mem && (C.includes(y.club) || (typeof Net !== 'undefined' && Net.isAdmin())));
  if (!x) return '';
  const mine = ctMine(x), sk = x.seek.some(s => s.k === ctMe()), go = x.plan && x.d <= Date.now();
  const st = go ? '🟢 ' + T('Started') + (mine || sk ? ' · 🪑 ' + T('Sit down') : '') : x.wait ? '✍️ ' + T('Choose your partner') + ' · ' + T('starts in 15 min') : (mine ? '✓ ' : '⏰ ') + ctHM(x.d) + ' · ⏳ ' + ctLeft(x.d) + ' · 👥 ' + T('{0} pairs', x.pairs.length);
  return `<button class="h2tile h2online h2cont" id="hOnline" type="button" data-ct="${esc(x.club + '|' + x.id)}"><span class="h2ti" aria-hidden="true">🌐</span><span class="h2ot"><b>${esc(x.i.n)}</b><small>${esc(st)}</small></span></button>`;
}
// a continuous tournament's first pair: the club's other players are told at once (a notification; the Worker checks the pair)
async function ctOtPush(x, d) {
  try { const t = await Net.Cloud.idToken(); if (!t || typeof pushBase !== 'function') return;
    fetch(pushBase() + '/push/ot', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Firebase ' + t }, body: JSON.stringify({ club: x.club, id: x.id, d }) }).catch(() => {}); } catch (e) {}
}
function ctMemCard(x) {
  {
    const mine = ctMine(x), sk = x.seek.some(s => s.k === ctMe()), key = x.club + '|' + x.id, go = x.plan && x.d <= Date.now();
    const st = go ? (mine || sk ? '🟢 ' + T('Started') + ' · 🪑 ' + T('Sit down') : '🟢 ' + T('Started')) : mine ? '✓ ' + T('You are registered') + ': ' + mine.a + ' – ' + mine.b : sk ? '🔎 ' + T('I am looking for a partner') : '✍️ ' + T('Choose your partner');
    const n = x.pairs.length, left = x.d > Date.now() ? ctLeft(x.d) : '';
    return `<button class="ctmhome${go ? ' live' : ''}${mine ? ' mine' : ''}" data-ct="${esc(key)}"><span class="ctmhi">🌐</span><span class="ctmht"><b>${esc(x.i.n)}</b><small>🏛 ${esc(x.i.cn || '')} · ${esc(({ mitchell: 'Mitchell', barometer: T('Barometer'), swiss: T('Swiss') })[x.i.mov] || 'Howell')}</small><span class="ctmhw">${x.wait ? '🔁 ' + esc(T('It starts 15 minutes after the first pair registers')) : `📅 ${esc(x.i.cont ? ctHM(x.d) : ctWhen(x.d))}${left ? ` · ⏳ ${esc(left)}` : ''}`}</span><span class="ctmhn">👥 ${T('Pairs registered')}: ${n}${x.seek.length ? ` · 🔎 ${x.seek.length}` : ''}</span></span><span class="ctmhb">${esc(st)}</span></button>`;
  }
}
function ctPlanHtml(x) {
  const P = x.plan, pi = ctMyPair(P), S = pi >= 0 ? ctSched(P, pi) : [];
  const mineH = S.length ? `<div class="grp"><span>🪑 ${T('Your rounds')}</span>${S.map(s => `<div>${T('Round {0} · table {1} · {2} against {3} · boards {4}-{5}', s.r + 1, s.ti + 1, s.ns ? T('North-South') : T('East-West'), ctPairTxt(s.opp), s.from, s.to)}</div>`).join('')}</div>` : '';
  const all = `<div class="grp"><span>${T('The tables, round {0}', 1)}</span>${P.rounds[0].map(([a, b], ti) => `<div>${T('Table {0}', ti + 1)}: ${ctPairTxt(P.pairs[a])} – ${ctPairTxt(P.pairs[b])}</div>`).join('')}</div>`;
  const sit = S.length ? `<div class="row2"><button class="btn new" data-ctsit="${esc(x.club + '|' + x.id)}">🪑 ${T('Sit down at your table')}</button></div>` : '';
  const res = `<div class="row2"><button class="btn gold" data-ctresopen="${esc(x.club + '|' + x.id)}" data-cttab="pair">${x.d <= Date.now() && ctCanWatch(x) ? '👁 ' + T('Watch') : '🔀 ' + T('Pairings')}</button></div>`;
  return sit + mineH + all + res + `<div class="muted">${T('{0} rounds of {1} boards; every table of a round plays the same boards.', P.nr || P.rounds.length, P.bpr)}${P.mov === 'swiss' ? ' ' + T('Swiss: each next round is made from the standings when every table has finished.') : ''}</div>`;
}
// an open evening: this round's tables, each seat its player or an empty seat (the robot plays it) to sit down at
function ctShowOpen(key, x, err) {
  const P = x.plan, r = Math.max(0, ctCurRound(P, x.run && x.run.t)), hb = (x.run && x.run.hb) || {}, me = ctMe(), pi = ctMyPair(P);
  const away = k => !k || Date.now() - (+hb[k] || 0) > 120e3;   // gone for 2 minutes: the seat is free (a robot plays it)
  const seat = (ti, pIdx, w, label) => { const p = P.pairs[pIdx], k = w ? p.kb : p.ka, n = w ? p.b : p.a;
    if (k && k === me) return `<div class="ctseat me"><small>${label}</small><b>${esc(n)}</b></div>`;
    if (k && !away(k)) return `<div class="ctseat"><small>${label}</small><b>${esc(n)}</b></div>`;
    return pi >= 0 ? `<div class="ctseat free"><small>${label}</small><b>${T('Free seat')}</b></div>` : `<button class="ctseat free" data-ctopen="${esc(key + '|' + pIdx + '|' + (w ? 'b' : 'a') + '|' + r)}"><small>${label}</small><b>🪑 ${T('Sit down')}</b></button>`; };
  const lobby = ctLobby(x), opener = ctOpener(x), nSit = P.pairs.reduce((n, p) => n + (p.ka && !away(p.ka) ? 1 : 0) + (p.kb && !away(p.kb) ? 1 : 0), 0);
  if (lobby) ctLobbyWatch(key, pi >= 0); else ctLobbyWatch(null);
  const tables = P.rounds[r].map(([a, b], ti) => `<div class="grp"><span>${T('Table {0}', ti + 1)}</span><div class="ctseats">${seat(ti, a, 1, SEAT[0])}${seat(ti, b, 0, SEAT[1])}${seat(ti, a, 0, SEAT[2])}${seat(ti, b, 1, SEAT[3])}</div></div>`).join('');
  openOv('ctour', `<h2>🏛 ${esc(x.i.cn || x.club)} <span class="ctonl">🟢 Online</span></h2><div class="big">${esc(x.i.n)}</div>
    <div class="muted">${lobby ? '⏳ ' + T('Not started yet') : T('Round {0} of {1}', r + 1, P.nr || P.rounds.length) + ' · ' + T('Empty seats are played by robots: tap one to take it.')}</div>
    ${lobby ? `<div class="ctlobby">${T('{0} of {1} players are sitting.', nSit, P.pairs.length * 2)} ${opener ? T('Start when everyone is here: the empty seats get robots, and anyone who comes later takes a robot\'s seat.') : T('{0} starts the game. Sit down and wait here.', esc(x.i.by || ''))}</div>
      ${opener ? `<div class="row2"><button class="btn new ctgo" data-ctgo="${esc(key)}">▶ ${T('Start the tournament')}</button></div>` : pi >= 0 ? `<div class="ctlobby ok">✅ ${T('You are sitting. The game starts by itself when it is started.')}</div>` : ''}`
    : pi >= 0 ? `<div class="row2"><button class="btn new" data-ctsit="${esc(key)}">🪑 ${T('Sit down at your table')}</button></div>` : ''}
    ${tables}${err ? `<div class="err">${esc(err)}</div>` : ''}
    <div class="row2"><button class="btn gold" data-ctresopen="${esc(key)}" data-cttab="pair">🔀 ${T('Pairings')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// the lobby is read again every 4 s (and a seated player says they are still here); when it is started, the seated go to their table
function ctLobbyWatch(key, seated) {
  if (CT.lobbyKey === key && (!key || CT.lobbyT)) { CT.lobbySeated = seated; return; }
  clearInterval(CT.lobbyT); CT.lobbyT = null; CT.lobbyKey = key; CT.lobbySeated = seated; if (!key) return;
  const tick = async () => {
    if (ui.overlay !== 'ctour' || CT.lobbyKey !== key) { clearInterval(CT.lobbyT); CT.lobbyT = null; CT.lobbyKey = null; return; }
    let x = ctFind(key);
    if (x && CT.lobbySeated) Net.Cloud.put(ctRunP(x) + '/hb/' + Net.fbKey(myNm()), Date.now()).catch(() => {});
    await ctLoad(true); x = ctFind(key); if (!x || ui.overlay !== 'ctour' || CT.lobbyKey !== key) return;
    if (!ctLobby(x)) { clearInterval(CT.lobbyT); CT.lobbyT = null; CT.lobbyKey = null; if (ctMyPair(x.plan) >= 0) { closeOv(); ctSit(key); } else ctShowOpen(key, x); return; }
    ctShowOpen(key, x);
  };
  CT.lobbyT = setInterval(tick, 4000);
}
async function ctGo(key) {
  const x = ctFind(key); if (!x) return;
  try { await ctSession(); await Net.Cloud.put(ctRunP(x) + '/go', Date.now()); } catch (e) { flash('❌ ' + T('Could not start'), 3000); return; }
  await ctLoad(true); const y = ctFind(key); if (!y) return;
  if (ctMyPair(y.plan) >= 0) { closeOv(); ctSit(key); } else ctShowOpen(key, y);
}
// a free seat taken: written as this player's (the database lets a seat be taken while it is empty, or its player has
// been away for 10 minutes), then the table of the round
async function ctTakeSeat(v) {
  const [club, id, pIdx, w, r] = v.split('|'), key = club + '|' + id, x = ctFind(key); if (!x) return;
  try {
    await ctSession();
    const p = ctRunP(x) + '/seats/' + pIdx + '_' + w, cur = await Net.Cloud.get(p), hb = await Net.Cloud.get(ctRunP(x) + '/hb') || {};
    if (cur && cur.k && cur.k !== ctMe() && Date.now() - (+hb[cur.k] || 0) < 120e3) { await ctLoad(true); return ctShow(key, T('Someone has just taken this seat.')); }
    // sitting down while a board is being played: the robot finishes that board, you play from the next (ctSit)
    CT.newSeat = Date.now() - (+hb[Net.fbKey(myNm())] || 0) > CT_AWAY;
    Net.Cloud.put(ctRunP(x) + '/hb/' + Net.fbKey(myNm()), Date.now()).catch(() => {});   // here now (the lobby shows you sitting)
    const rec = { n: String(myNm()).slice(0, 20), k: ctMe(), ts: Date.now(), sys: SET.sys || 'twoone', conv: Object.keys(SET.conv || {}).filter(c => SET.conv[c]) };
    if (club === BO) {   // the deals I had already: the table jumps past them from the board after the one being played
      const all = await Net.Cloud.get(ctRunP(x) + '/seats') || {}, J = boBj(all), n = Object.keys(await Net.Cloud.get(ctRunP(x) + '/t/0_0/res?shallow=true') || {}).length;
      const from = n + 2, cur = boOffAt({ boff: +x.i.boff || 0, bj: J }, from), reach = boReach();
      if (cur + from <= reach) J[from] = Math.max(cur, Math.ceil((reach - from + 1) / 16) * 16);
      if (Object.keys(J).length) rec.j = J;
    }
    await Net.Cloud.put(p, rec);
    Net.Cloud.put(ctRunP(x) + '/kick/' + ctMe(), null).catch(() => {});
  } catch (e) { CT.newSeat = false; return ctShow(key, T('Could not send — sign in with your name and PIN first.')); }
  await ctLoad(true); ctSit(key, +r);
}
// 15 minutes before the start a registered player is told (once), on any screen
function ctRemind() {
  for (const x of ctList()) {
    const left = x.d - Date.now(), k = x.club + x.id + x.d;
    if (!x.wait && (ctMine(x) || (x.i.mem && x.seek.some(s => s.k === ctMe()))) && left > 0 && left <= 15 * 60e3 && !CT.told[k]) {
      CT.told[k] = 1; flash('🏛 ' + T('{0} starts in {1}', x.i.n, ctLeft(x.d)), 8000);
      try { if (typeof sfx === 'function') sfx('good'); } catch (e) {}
    }
  }
}
/* ---- step 2b: the club tournament's table, kept in the database ----
   Every call and card of a table goes into run/<start>/t/<round_table>/a/<n> in turn (n = 0, 1, 2 …; the first app to
   write a number keeps it). Every app at the table rebuilds the game from that list, so nobody's device holds the table:
   a player who drops and comes back (or opens another device) is back at the same point. Each seat is played by its
   player; a robot pair's seats, and the seats of a player away for more than 90 seconds, are played by the robots on
   the device of the first player present at the table (another takes over when that one goes). A player counts as
   present while their app writes run/<start>/hb/<player> (every 20 seconds, at any table of the evening). */
const CT_AWAY = 45e3;   // no heartbeat for this long: gone, a robot plays the seat (another device takes over the robots)
CT.tbl = null;
const ctRunP = x => ctPath(x, '/run/' + x.d);
function ctCardOf(sys, conv, ex) { const k = E.sysOf(sys).k, c = ex ? {} : { ...E.sysOf(k).conv }; for (const x of conv || []) c[x] = true; return { conv: c, agg: 0, sys: k }; }
function ctCardsOf(plan, r, ti) {
  const t = r != null && plan.rounds[r] && plan.rounds[r][ti], P = t ? [plan.pairs[t[0]], plan.pairs[t[1]]] : [];
  const side = k => P[k] && P[k].sys ? ctCardOf(P[k].sys, P[k].conv || [], P[k].cx) : ctCardOf(plan.sys, plan.conv), two = [0, 1].map(side);
  if (!P.some(p => p && p.sys2)) return two;
  // each player's own card (the user: "my partner's card may be different"): South/East = the pair's first player (a), North/West = the partner (b)
  const b = k => P[k] && P[k].sys2 ? ctCardOf(P[k].sys2, P[k].conv2 || [], 1) : two[k];
  return [b(0), two[1], two[0], b(1)];
}
// the four seats of a table: the North-South pair's first player South, the partner North; East-West: first East
// a robot's name at an open evening's empty seat: a first name, the same all evening
function ctBotNm(plan, pi, w) { if (plan.bo) { if (plan.pn && pi === 0 && w) return plan.pn; const B0 = BO_LADY[SET.lang] || BO_LADY.en, B = B0.filter(n => n !== plan.pn); return B[((plan.seed >>> 0) + pi * 2 + (w ? 1 : 0)) % B.length]; } const L = (typeof BOT_NAMES !== 'undefined' && (BOT_NAMES[SET.lang] || BOT_NAMES.en)) || ['Robot']; return L[((plan.seed >>> 0) + pi * 2 + (w ? 1 : 0) * 7) % L.length]; }
function ctSeatsOf(plan, r, ti) {
  const [ns, ew] = plan.rounds[r][ti], A = plan.pairs[ns], B = plan.pairs[ew];
  const s = (p, w) => p.robot ? { n: (w ? p.b : p.a) && (w ? p.b : p.a) !== 'Robot' ? (w ? p.b : p.a) : T('Robot'), k: '' } : { n: (w ? p.b : p.a) || ctBotNm(plan, plan.pairs.indexOf(p), w), k: w ? p.kb : p.ka, bn: ctBotNm(plan, plan.pairs.indexOf(p), w) };   // an empty seat of an open evening: a robot with a name
  return [s(A, 1), s(B, 0), s(A, 0), s(B, 1)];
}
const ctBoards = (plan, r, ti) => { const s = ctSetOf(plan, r, ti); return [...Array(plan.bpr).keys()].map(i => s * plan.bpr + i + 1); };
// who decides a seat now: its player (present), else the robots of the runner's device; dummy goes with declarer
function ctPresent(k) { const t = CT.tbl; if (k && k !== ctMe() && t && t.force && Date.now() - (t.force[k] || 0) < 90e3) return false;   // "robot plays" pressed: this player's seat is the robot's for 90 s
  return !!k && (k === ctMe() || (t && t.hb && !(t.kick && t.kick[k] && t.kick[k] > (+t.hb[k] || 0) - 30e3) && Date.now() - (+t.hb[k] || 0) < CT_AWAY)); }   // a removal counts until the player is back (beating again)
function ctRunner() { const t = CT.tbl; if (!t) return ''; const ks = t.seats.map(s => s.k).filter(ctPresent).sort(); return ks[0] || ctMe(); }
function ctSeatKey(seat) {
  const t = CT.tbl; if (!t || !G) return '';
  let s = seat;
  if (G.play && G.phase === 'play') { const c = G.play.contract, dummy = (c.decl + 2) % 4; if (s === dummy) s = c.decl; }
  return (t.seats[s] || {}).k || '';
}
const ctBack = () => { const t = CT.tbl; return !!(t && t.waitI != null && G && G.ct && G.ct.i === t.waitI && G.phase !== 'done'); };
function ctWho(seat) {
  const t = CT.tbl; if (!t || !G) return '';
  const k = ctSeatKey(seat);
  if (k && k === ctMe() && ctBack()) return 'robot';   // back after a drop: the robot finishes this board for you
  return ctPresent(k) ? k : 'robot';
}
const ctCtl = seat => !(CT.tbl && CT.tbl.watch) && ctWho(seat) === ctMe();
const ctHold = () => (typeof ctClaimPending === 'function' && ctClaimPending()) || (typeof ctUndoPending === 'function' && ctUndoPending());   // a claim or a take-back waits for its answer: nobody moves
const ctControls = seat => ctCtl(seat) && !ctHold();
// a robot seat played on this device: the runner's, and your own seat while the robot finishes your board
const ctStuck = () => { const t = CT.tbl; return !!(t && t.stAt && Date.now() - t.stAt > 3500); };   // the robots' device has not moved for a while
const ctRobotHere = seat => !(CT.tbl && CT.tbl.watch) && !ctHold() && ctWho(seat) === 'robot' && (ctRunner() === ctMe() || ctStuck() || (ctBack() && ctSeatKey(seat) === ctMe()));   // any phone at the table plays a waiting robot (each action is written once, a second copy is refused)
// the board the robot finished for you is over: your seat again
function ctBackCheck() {
  const t = CT.tbl; if (!t || t.waitI == null || ctBack()) return;
  t.waitI = null; flash('🪑 ' + T('You are in your seat again.'), 3500);
}
// an action made here goes to the table's list; if another app was quicker the table is read again
function ctAct(a) {
  const t = CT.tbl; if (!t || t.watch || CT.replay || !G || !G.ct) return;
  const n = t.n++; t.got = (t.got || 0) + 1; t.wait = (t.wait || 0) + 1;
  const acts = t.acts = t.acts || []; acts[n] = { ...a };
  Net.Cloud.put(t.p + '/t/' + t.tid + '/a/' + n, { ...a, ts: { '.sv': 'timestamp' } }).then(r => { t.wait--; if (r && +r.ts && acts[n]) { acts[n].ts = +r.ts; ctSkew(t, +r.ts); t.tlv = (t.tlv || 0) + 1; } }, () => { t.wait--; ctRebuild(); });
}
// a board started at the table (its deal from the plan's seed); id fixed so its result is kept once
function ctStartBoard(i) {
  const t = CT.tbl, bn = t.boards[i];
  CT.replay = true;
  try { newBoard(ctDeal(t.plan, bn), bn, null, { id: 'ct' + t.id + t.d + '-' + bn, ct: { i, seat: t.seat, seats: t.seats.map(s => s.n), name: t.name, key: t.key, r: t.r }, cards: ctCardsOf(t.plan, t.r, t.ti) }); } finally { CT.replay = false; }
}
// one action from the list: a call, or a card (the trick is gathered at once while catching up)
// true when the action could be applied (a call or card refused means this device is out of step: read again)
const ctStep = () => G ? G.ct.i * 1000 + G.auction.length + (G.play ? G.play.history.length * 4 + G.play.trick.length : 0) : -1;
function ctApply(a, idx) {
  if (!G || !G.ct) return false;
  if (a.to === 1) return ctApplyTo(idx);
  if (a.uq != null) { CT.tbl.uq = { i: idx, s: a.s, u: a.uq }; return true; }
  if (a.ur) return true;
  if (a.cq != null || a.cr) { if (a.cq != null) CT.tbl.cq = { i: idx, s: a.s, n: a.cq, l: a.l, cs: a.cs }; setTimeout(render, 0); return true; }   // a claim asked / refused: nothing moves (ctClaimTick answers it)
  if (a.ok === 1 && a.cl != null) {   // a claim accepted: the board ends (as every reader takes it: ctClaimV)
    if (!G.play || G.phase !== 'play' || !ctClaimV(G.play, a)) return false;
    CT.replay = true; try { applyClaim(a.cs, a.cl); } finally { CT.replay = false; }
    return true;
  }
  const st0 = ctStep(), i0 = G.ct.i;
  CT.replay = true;
  try {
    // a full trick still on the table is gathered first (the last one ends the board)
    if (G.phase === 'play' && G.play && G.play.trick.length === 4) collectTrick();
    if (G.phase === 'done') { if (G.ct.i + 1 < CT.tbl.boards.length) ctStartBoard(G.ct.i + 1); else return false; }
    CT.replay = true;   // a new board's start clears it
    if (a.c != null) makeCall(a.s, a.c);
    else if (a.k != null) playCard(a.s, a.k);
  } finally { CT.replay = false; }
  return G && G.ct && (G.ct.i !== i0 || ctStep() > st0);
}
// the table's actions by their number; a number may be empty (a write that never arrived while the next one did)
const ctActs = raw => { const L = []; if (Array.isArray(raw)) raw.forEach((a, i) => { if (a) L[i] = a; }); else for (const k of Object.keys(raw || {})) if (/^\d+$/.test(k) && raw[k]) L[+k] = raw[k]; return L; };
// read the table again from the start (entering it, coming back, or after a clash). Every phone reads the same list the
// same way: an empty number is passed over and an action that does not fit (made after a lost one) is left out, so all
// phones end in the same place (2026-12-13, Pazar Online: a lost write left a hole, every phone rebuilt the table every
// 1.5 s — the hand dealt again and again and the table stood still)
async function ctRebuild() {
  const t = CT.tbl; if (!t || t.busy) return; t.busy = true;
  try {
    const L = ctActs(await Net.Cloud.get(t.p + '/t/' + t.tid + '/a')), st0 = G && G.ct ? ctStep() : -2;
    ctStartBoard(0); t.n = L.length; t.got = 0; t.holes = []; t.acts = L.slice(); t.tlv = (t.tlv || 0) + 1;
    const EF = ctEff(L);
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a) { t.holes.push(i); continue; } t.got++; if (EF[i] || a.cq != null || a.cr || a.uq != null || a.ur) ctApply(a, i); }
    t.readAt = Date.now();
    if (G && G.play && G.play.trick.length === 4) collectTrick();
    save(); if (ctStep() !== st0 || !t.shown) { t.shown = 1; render(); } tick();
  } catch (e) {} finally { t.busy = false; }
}
// leaving the table: the polls stop and the live stream closes
function ctStop() { clearInterval(CT.pollT); clearInterval(CT.beatT); if (CT.es) { CT.es.close(); CT.es = null; } if (CT.chEs) { CT.chEs.close(); CT.chEs = null; } const a = $('ctAnn'); if (a) a.remove(); const k = $('ctClock'); if (k) k.remove(); }
// the table's list heard live: a change is read at once (it waited up to 1.5 s for the next poll)
function ctStream() {
  const t = CT.tbl; if (CT.es) CT.es.close(); CT.es = null; if (!t || !Net.Cloud.listen) return;
  ctChListen();
  let q = 0;
  CT.es = Net.Cloud.listen(t.p + '/t/' + t.tid + '/a', () => {
    if (CT.tbl !== t || q) return; q = 1;
    setTimeout(async () => { q = 0; if (CT.tbl !== t) return; if (t.busy) { setTimeout(() => ctPoll(true), 300); return; } await ctPoll(true); }, 60);
  });
}
// what the others did since: applied in order
async function ctPoll(live) {
  const t = CT.tbl; if (!t || t.busy || !G || !G.ct) return;
  // a board over: its result is shown 10 s, then the next board starts by itself (a phone left on the result screen held the whole table)
  if (G.phase === 'done' && !t.watch && !ctBmOn() && G.ct.i + 1 < t.boards.length) { if (!t.doneAt || t.doneI !== G.ct.i) { t.doneAt = Date.now(); t.doneI = G.ct.i; setTimeout(() => prTopUp(t).catch(() => {}), 1500); } else if (Date.now() - t.doneAt > 10e3) { t.doneAt = 0; if (ui.overlay) closeOv(); ctGoNext(); return; } }
  try {
    // only the actions not read yet (from the first empty number): the whole list was read every 1.5 s, and a long
    // table's list grew to tens of kB. The live stream (ctStream) calls this at once on a change; with it open, the
    // list is read here only every 5 s as well.
    if (live || !(CT.es && CT.es.live()) || Date.now() - (t.readAt || 0) > 5000) {
      const holes = t.holes || [], from = Math.min(t.n, ...holes);
      let raw;
      if (t.noQ) raw = await Net.Cloud.get(t.p + '/t/' + t.tid + '/a');
      else try { raw = await Net.Cloud.get(t.p + '/t/' + t.tid + '/a?orderBy=' + encodeURIComponent('"$key"') + '&startAt=' + encodeURIComponent('"' + from + '"')); } catch (e) { if (/db 4/.test(e.message)) t.noQ = 1; throw e; }
      if (CT.tbl !== t) return;
      t.readAt = Date.now();
      const L = ctActs(raw);
      if (t.noQ && L.length < t.n) { if (!t.wait) ctRebuild(); return; }   // our own last action may still be on its way
      if (holes.some(i => L[i]) && !t.wait) { ctRebuild(); return; }   // an empty number filled late: read again from the start
      let moved = false;
      if (L.slice(t.n).some(a => a && a.to === 1) && !t.wait) { ctRebuild(); return; }
      if (L.slice(t.n).some(a => a && a.uk != null && a.ok === 1) && !t.wait) { t.uqDone = null; ctRebuild(); return; }   // a take-back accepted: read from the start   // a board's time ran out: read from the start (with every action's server time)
      const acts = t.acts = t.acts || [];
      while (t.n < L.length) { const i = t.n++, a = L[i]; if (a) { acts[i] = a; if (+a.ts && live) ctSkew(t, +a.ts); t.got = (t.got || 0) + 1; if (ctApply(a, i)) moved = true; } else (t.holes = t.holes || []).push(i); }
      t.tlv = (t.tlv || 0) + 1;
      if (moved) { save(); render(); tick(); }
    }
    ctBackCheck();
    // nothing moved for a while although a robot (here) is to play or a full trick waits: the table is nudged on
    const st = ctStep(); if (st !== t.st) { t.st = st; t.stAt = Date.now(); t.bk = 0; }
    else if (ctStuck() && !t.bk && ((G.phase === 'play' && G.play && ctWho(G.play.turn) === 'robot') || (G.phase === 'bid' && ctWho(bidTurn()) === 'robot'))) { t.bk = 1; tick(); }   // not moved for 3.5 s: this phone plays the robot
    else if (Date.now() - (t.stAt || 0) > 6000 && G.phase === 'play' && G.play && (G.play.trick.length === 4 || ctRobotHere(G.play.turn))) { t.stAt = Date.now(); tick(); }
    else if (Date.now() - (t.stAt || 0) > 6000 && G.phase === 'bid' && ctRobotHere(bidTurn())) { t.stAt = Date.now(); tick(); }
    ctForceBtn(t);
    ctClockCheck(t);
    if (Date.now() - (t.stAt || 0) > 8000 && Date.now() - (t.hbAt || 0) > 8000) { t.hbAt = Date.now(); Net.Cloud.get(t.p + '/hb').then(h => { if (CT.tbl === t && h) { t.hb = h; tick(); } }).catch(() => {}); }   // stuck: is the device playing the robots still here?
  } catch (e) {}
}
// another player has not moved for 25 s: anyone at the table may let the robot play that seat (a phone gone quiet, a player away)
function ctForceBtn(t) {
  let b = document.getElementById('ctForce'); const turn = !G || !G.ct || t.watch ? null : G.phase === 'bid' ? bidTurn() : G.phase === 'play' && G.play && G.play.trick.length < 4 ? G.play.turn : null;
  const k = turn == null ? '' : ctSeatKey(turn), who = turn == null ? '' : ctWho(turn);
  if ((typeof ctClaimPending === 'function' && ctClaimPending()) || (typeof ctUndoPending === 'function' && ctUndoPending())) { if (b) b.remove(); t.stAt = Date.now(); return; }   // a claim waits for its answer: nobody is slow
  const show = k && who === k && k !== ctMe() && Date.now() - (t.stAt || Date.now()) > 25e3;
  // waited too long (the user, 2026-12-13): the robot plays this turn by itself, no button needed; the player goes on from the next turn
  if (show && !t.watch && !ctBmOn() && Date.now() - (t.stAt || Date.now()) > CT_SLOW && t.autoF !== t.st) { t.autoF = t.st; t.force = t.force || {}; t.force[k] = Date.now(); t.stAt = Date.now(); if (b) b.remove(); tick(); return; }
  ctSlowMe(t);
  if (!show) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'ctForce'; b.className = 'btn gold ctforce'; document.body.appendChild(b); }
  const n = (t.seats.find(s => s.k === k) || {}).n || '';
  b.textContent = '🤖 ' + T('{0} is not playing: let the robot play', n);
  b.onclick = () => { t.force = t.force || {}; t.force[k] = Date.now(); t.stAt = Date.now(); b.remove(); tick(); };
}
const CT_SLOW = 60e3;   // a player's turn waits this long: the robot plays it
// my own turn waits long: a warning first, then the robot plays it (on the others' phones)
function ctSlowMe(t) {
  const turn = !G || !G.ct || t.watch ? null : G.phase === 'bid' ? bidTurn() : G.phase === 'play' && G.play && G.play.trick.length < 4 ? G.play.turn : null;
  if (turn == null || ctSeatKey(turn) !== ctMe() || ctWho(turn) !== ctMe()) return;
  const w = Date.now() - (t.stAt || Date.now());
  if (w > CT_SLOW - 15e3 && t.slowW !== t.st) { t.slowW = t.st; flash('⏰ ' + T('Play now: in 15 seconds the robot plays for you'), 4000); try { navigator.vibrate && navigator.vibrate(200); } catch (e) {} }
}
async function ctBeat() {
  const t = CT.tbl; if (!t) return;
  if (!t.watch && t.key.startsWith(BO + '|')) boLastSet(t.key);
  ctSlowCheck();
  try { await Net.Cloud.put(t.p + '/hb/' + Net.fbKey(myNm()), Date.now()); t.hb = await Net.Cloud.get(t.p + '/hb') || {}; } catch (e) {}
  try { t.kick = await Net.Cloud.get(t.p + '/kick') || {}; } catch (e) {}
  if (t.kick && +t.kick._all && !t.watch) { flash('🚪 ' + T('The table was closed.'), 5000); if (typeof goHome === 'function') goHome(); else ctLeave(); return; }   // the trial table closed by its opener
  if (t.kick && t.kick[ctMe()] > (t.sitAt || 0) && !t.watch) { /* taken off after sitting down (an older removal does not count) */ flash('🚪 ' + T('You were taken off the table: a robot plays your seat. Sit down again to come back.'), 5000); if (typeof goHome === 'function') goHome(); else ctLeave(); return; }
  let end = null;
  if (t.plan0) try { const se = await Net.Cloud.get(t.p + '/seats');
    if (!se && t.key.startsWith(BO + '|') && !t.watch && CT.tbl === t && !(await Net.Cloud.get(t.p.replace(/\/run\/.*$/, '') + '/info'))) { flash('🚪 ' + T('The table was closed.'), 5000); if (typeof goHome === 'function') goHome(); else ctLeave(); return; }   // a trial table closed by the administrator
    end = se ? +se._end || 0 : 0; t.se = se || {}; t.plan = ctFill(ctSeatsApply(t.plan0, se), t.plan0.mov === 'swiss' ? await Net.Cloud.get(t.p + '/t') : null); t.seats = ctSeatsOf(t.plan, t.r, t.ti); } catch (e) {}   // an open evening: who sits where now (every table's list only for a Swiss, whose next round comes from the results)
  try { if ((end != null ? end : +await Net.Cloud.get(t.p + '/seats/_end')) && CT.tbl === t && !t.watch) { flash('🏁 ' + T('The TD ended the tournament. The boards played count.'), 6000); if (typeof goHome === 'function') goHome(); else ctLeave(); return; } } catch (e) {}
  if (ctBack()) flash('⏳ ' + T('Wait: the robot is finishing this board for you. You take your seat when it is over.'), 4000);
  ctMyScore();
  ctAnnCheck(t);
  prTopUp(t).catch(() => {});
  if (G && G.ct) tick();   // a player gone (or back): the robots take the seat (or give it back)
}
// sit down at your table of the round (the first round not finished); the whole list is read, so it also brings back
// a table after a drop or another device
async function ctSit(key, r0) {
  const x = ctFind(key); if (!x || !x.plan) return;
  if (ctLobby(x)) { ctShowOpen(key, x); return; }   // not started yet: the lobby
  const pi = ctMyPair(x.plan); if (pi < 0) return;
  const S = ctSched(x.plan, pi), r = r0 != null ? r0 : +(localStorage.getItem('ct-r-' + x.id + x.d) || 0);
  let s = S.find(q => q.r === r);
  if (!s && x.plan.mov === 'swiss' && r > 0 && r < (x.plan.nr || 0)) { flash('⏳ ' + T('The next round is being made from the standings…'), 2500); setTimeout(() => ctLoad(true).then(() => ctSit(key, r)), 5000); return; }
  s = s || S[0];
  if (!s) return;
  try { await ctSession(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 2500); return; }
  const seats = ctSeatsOf(x.plan, s.r, s.ti), seat = seats.findIndex(q => q.k === ctMe());
  ctStop();
  CT.tbl = { key, id: x.id, d: x.d, p: ctRunP(x), plan: x.plan, plan0: x.i.open ? x.plan0 : null, r: s.r, ti: s.ti, tid: s.r + '_' + s.ti, seats, seat, boards: ctBoards(x.plan, s.r, s.ti), n: 0, hb: {}, name: x.i.n, rounds: x.plan.nr || x.plan.rounds.length };
  if (key.startsWith(BO + '|')) boLastSet(key);   // the Bridge Online table: back to it by itself if the app drops (boBack)
  CT.tbl.sitAt = Date.now(); if (x.i.open) Net.Cloud.put(ctRunP(x) + '/kick/' + ctMe(), null).catch(() => {});   // sitting down again: an earlier removal is over
  try { localStorage.setItem('ct-r-' + x.id + x.d, String(s.r)); } catch (e) {}
  CT.sc = null; closeOv();
  let hb0 = 0; try { hb0 = +(await Net.Cloud.get(CT.tbl.p + '/hb/' + Net.fbKey(myNm()))) || 0; } catch (e) {}
  const away = CT.newSeat || Date.now() - hb0 > CT_AWAY; CT.newSeat = false;
  await ctBeat(); await ctRebuild();
  const t = CT.tbl;
  if (t && away && G && G.ct && G.phase !== 'done' && t.n > 0 && (G.auction.length || G.play)) {
    t.waitI = G.ct.i; flash('⏳ ' + T('Wait: the robot is finishing this board for you. You take your seat when it is over.'), 5000); tick(); return ctStream(), CT.pollT = setInterval(ctPoll, 1500), CT.beatT = setInterval(ctBeat, 12e3);
  }
  ctStream(); CT.pollT = setInterval(ctPoll, 1500); CT.beatT = setInterval(ctBeat, 12e3);
  flash('🪑 ' + T('Round {0} · table {1}', s.r + 1, s.ti + 1), 2500);
}
/* Servet's online test with the BridgeScore (the test tournament's "I use the BridgeScore"): after each board at his table
   the result is entered as on a club's BridgeScore — contract, declarer, lead, tricks — the score shown, the opponents
   (robots) approve, and the entry is checked against the board as it was played; at the end of the round the
   BridgeScore's move screen (the next table, the seat, the opponents, the boards). For trying the BridgeScore only: the
   evening's results come from the play itself */
const ctBmOn = () => { const t = CT.tbl, x = t && ctFind(t.key); return !!(x && x.i && x.i.bm && !t.watch); };
const CT_BM = { e: null, then: null, v: null, done: false };
function ctBmShow(e, then) {
  CT_BM.e = e; CT_BM.then = then; CT_BM.v = { lvl: 0, st: -1, dbl: 0, decl: -1, tr: null, ls: -1, lr: -1, pass: false }; CT_BM.step = 'contract';
  ctBmDraw();
}
// the board as it was played at this table, in words (the test shows it above the keys, so the score can be entered)
function ctBmPlayed(e) {
  if (!e || e.passed) return T('Pass');
  const rc = e.c, rl = e.pl && e.pl[0] && e.pl[0][0];
  return rc ? rc.level + (rc.strain === 4 ? 'NT' : ctBmS(rc.strain)) + (rc.dbl === 2 ? ' XX' : rc.dbl ? ' X' : '') + ' ' + SEAT_AB[rc.decl] + (rl ? ' · ' + T('Lead') + ' ' + RTXT[R(rl[1])] + ctBmS(S(rl[1])) : '') + ' · ' + T('{0} tricks', e.tricks) : '';
}
function ctBmScore(v, bn) {
  if (v.pass) return 0;
  const sc = scoreOf(v.lvl, v.st, v.dbl, vulOf(bn, v.decl), v.tr);
  return sideOf(v.decl) === 0 ? sc : -sc;
}
// the BridgeScore's frame: the bar (the evening, the table and round), the board, its vulnerability and the pairs
function ctBmHead(bn) {
  const t = CT.tbl, x = ctFind(t.key) || { i: {} }, tb = (t.plan.rounds[t.r] || [])[t.ti] || [];
  const ns = vulOf(bn, 0), ew = vulOf(bn, 1), cls = ns && ew ? 'both' : ns ? 'ns' : ew ? 'ew' : 'none', vt = ns && ew ? 'BOTH VUL' : ns ? 'NS VUL' : ew ? 'EW VUL' : 'NO VUL';
  return `<div class="bm3-bar"><span class="td">🏛</span><div class="ev"><b>${esc(x.i.n || '')}</b>${T('Table {0}', t.ti + 1)} – ${T('Round {0}', t.r + 1)}</div></div>`
    + (bn ? `<div class="bm3-head"><div class="bm3-board"><small>${T('Board')}</small><b>${bn}</b><span class="bm3-vul ${cls}">${vt}</span></div><div class="bm3-pairs"><div><i>NS</i>${tb[0] != null ? tb[0] + 1 : '?'}</div><div><i>EW</i>${tb[1] != null ? tb[1] + 1 : '?'}</div></div></div>` : '');
}
const CT_BM_STEPS = ['contract', 'decl', 'lead', 'tricks', 'confirm'];
const ctBmS = s => `<span class="bmsy s${s}">${SUIT[s]}</span>`;   // a suit in its colour (the four-colour deck too)
const ctBmSym = s => s === 4 ? 'NT' : ctBmS(s);
// one step a screen, as the club's BridgeScore: the contract → who played it (the compass) → the lead → the tricks
// → the result to confirm; then the opponents' approval and the other tables on this board, then the next board
function ctBmDraw() {
  const v = CT_BM.v, e = CT_BM.e, bn = e.board, step = CT_BM.step, t = CT.tbl;
  const con = v.pass ? 'PASS' : v.lvl ? v.lvl + (v.st >= 0 ? ctBmSym(v.st) : '') + (v.dbl === 2 ? 'XX' : v.dbl ? 'X' : '') + (v.decl >= 0 ? ' ' + SEAT_AB[v.decl] : '') : '—';
  const lead = v.ls >= 0 && v.lr >= 0 ? RTXT[v.lr] + ctBmS(v.ls) : '—';
  const res = v.pass ? 'PASS' : v.tr == null ? '—' : v.tr - v.lvl - 6 === 0 ? '=' : (v.tr - v.lvl - 6 > 0 ? '+' : '') + (v.tr - v.lvl - 6);
  const full = v.pass || (v.lvl && v.st >= 0 && v.decl >= 0 && v.tr != null && v.ls >= 0 && v.lr >= 0), sc = full ? ctBmScore(v, bn) : null;
  const key = (k, l, on, cls) => `<button class="bm3-key${cls ? ' ' + cls : ''}${on ? ' active' : ''}" data-bm="${k}">${l}</button>`;
  const display = `<div class="bm3-display"><div class="bm3-contract">${con}</div><div class="bm3-sub"><span>${T('Lead')}: ${lead}</span><span>${T('Result')}: ${res}</span></div><div class="bm3-score"><small>NS</small><b>${sc == null || step !== 'confirm' && step !== 'done' ? '—' : fmtSigned(sc)}</b></div></div>`;
  const hint = `<div class="bm3-note" style="padding:2px 12px">🧪 ${T('As played at the table')}: <b>${ctBmPlayed(e)}</b></div>`;
  const backB = `<button class="bm3-cancel" data-bm="back">‹ ${T('Back')}</button>`, nextB = on => `<button class="bm3-ok" data-bm="go"${on ? '' : ' disabled'}>${T('Next')} ›</button>`;
  let body = '', actions = '';
  if (step === 'contract') {
    body = `<div class="bm3-step">${T('Contract')}</div>
      <div class="bm3-keys k4">${[1, 2, 3, 4, 5, 6, 7].map(l => key('l' + l, l, v.lvl === l)).join('')}${key('pass', 'PASS', v.pass, 'pass')}</div>
      <div class="bm3-keys k5">${[0, 1, 2, 3, 4].map(s => key('s' + s, s === 4 ? 'NT' : ctBmS(s), v.st === s, 'suit')).join('')}</div>
      <div class="bm3-keys k3">${key('x0', '—', !v.dbl)}${key('x1', 'X', v.dbl === 1, 'dbl')}${key('x2', 'XX', v.dbl === 2, 'dbl')}</div>`;
    actions = `<span></span>${nextB(v.pass || (v.lvl && v.st >= 0))}`;
  } else if (step === 'decl') {
    const tb = (t.plan.rounds[t.r] || [])[t.ti] || [], NSp = t.plan.pairs[tb[0]] || {}, EWp = t.plan.pairs[tb[1]] || {};
    const nm = [NSp.robot ? '🤖' : NSp.a, EWp.robot ? '🤖' : EWp.a, NSp.robot ? '🤖' : NSp.b, EWp.robot ? '🤖' : EWp.b];
    const seat = d => `<button class="bm3-seat ${d % 2 ? 'ew' : 'ns'}${v.decl === d ? ' active' : ''}" data-bm="d${d}"><b>${SEAT_AB[d]}</b><small>${esc(nm[d] || '')}</small></button>`;
    body = `<div class="bm3-step">${T('Who played the contract?')}</div>
      <div class="bm3-compass"><span></span>${seat(0)}<span></span>${seat(3)}<div class="bm3-tbl">${con}</div>${seat(1)}<span></span>${seat(2)}<span></span></div>`;
    actions = backB + nextB(v.decl >= 0);
  } else if (step === 'lead') {
    body = `<div class="bm3-step">${T('Lead')}</div>
      <div class="bm3-keys k4">${[0, 1, 2, 3].map(s => key('ls' + s, ctBmS(s), v.ls === s, 'suit')).join('')}</div>
      <div class="bm3-keys k7">${[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(r => key('lr' + r, RTXT[r], v.lr === r)).join('')}</div>`;
    actions = backB + nextB(v.ls >= 0 && v.lr >= 0);
  } else if (step === 'tricks') {
    body = `<div class="bm3-step">${T('Tricks taken by declarer')}</div>
      <div class="bm3-keys k7">${[...Array(14).keys()].map(n => key('t' + n, (n - v.lvl - 6 === 0 ? '=' : (n - v.lvl - 6 > 0 ? '+' : '') + (n - v.lvl - 6)) + `<small>${n}</small>`, v.tr === n, n >= v.lvl + 6 ? 'res made' : 'res down')).join('')}</div>`;
    actions = backB + nextB(v.tr != null);
  } else if (step === 'confirm') {
    const r = v.tr - v.lvl - 6, rr = v.pass ? T('Pass') : r === 0 ? T('made exactly') : r > 0 ? '+' + r : r;
    body = `<div class="bm3-step">${T('Result')}</div>
      <div class="bm3-sum">${v.pass ? '' : `<div><span>${T('Declarer')}</span><b>${SEAT_AB[v.decl]}</b></div><div><span>${T('Lead')}</span><b>${lead}</b></div><div><span>${T('Tricks')}</span><b>${v.tr}</b></div>`}<div><span>${T('Result')}</span><b>${rr}</b></div><div class="big"><span>NS</span><b>${fmtSigned(sc)}</b></div></div>`;
    actions = backB + `<button class="bm3-ok" data-bm="ok">✓ OK</button>`;
  } else if (step === 'done') {   // approved: the check against the board as played, the other tables on this board
    const rc = e.c, rl = e.pl && e.pl[0] && e.pl[0][0];
    const same = v.pass ? !!e.passed : !e.passed && rc && v.lvl === rc.level && v.st === rc.strain && v.dbl === rc.dbl && v.decl === rc.decl && v.tr === e.tricks && (!rl || (v.ls === S(rl[1]) && v.lr === R(rl[1])));
    const x = ctFind(t.key), others = [];
    if (x && x.run && x.run.t) x.plan.rounds.forEach((tb, r) => tb.forEach((_, ti) => { if (r === t.r && ti === t.ti) return; const o = ((x.run.t[r + '_' + ti] || {}).res || {})[bn]; if (o) others.push({ ti, o }); }));
    const row = (ti, c, ns, me) => `<div class="bm3-orow${me ? ' me' : ''}"><span>${T('Table {0}', ti + 1)}</span><span>${c}</span><b>${fmtSigned(ns || 0)}</b></div>`;
    const cTxt = o => o.pass ? 'PASS' : o.c ? o.c[0] + ctBmSym(o.c[1]) + (o.c[2] === 2 ? 'XX' : o.c[2] ? 'X' : '') + ' ' + SEAT_AB[o.c[3]] : '';
    body = `<div class="bm3-step">🤖 ${T('The opponents approved the score.')}</div>
      <div class="bm3-note" style="padding:2px 12px">${same ? '✅ ' + T('Your entry matches the board as played.') : '⚠ ' + T('As played at the table') + ': ' + ctBmPlayed(e)}</div>
      <div class="bm3-step">${T('Other tables on this board')}</div>
      <div class="bm3-others">${row(t.ti, con, sc, true)}${others.map(x => row(x.ti, cTxt(x.o), x.o.ns)).join('') || `<div class="bm3-note">${T('No other table has finished this board yet.')}</div>`}</div>`;
    actions = `<span></span><button class="bm3-ok" data-bm="next">${T('Continue')} ›</button>`;
  }
  const sh = () => document.querySelector('#ov .sheet'), keep = ui.overlay === 'ctbm' && sh() ? sh().scrollTop : 0;
  openOv('ctbm', `<div class="bm3 bm3w ctbm3"><div class="bm3-screen">${ctBmHead(bn)}${display}${step === 'done' ? '' : hint}<div class="bm3-body">${body}</div><div class="bm3-actions">${actions}</div></div></div>`);
  if (keep && sh()) sh().scrollTop = keep;
}
// the end of the round: where this pair goes next, as the BridgeScore shows it
function ctBmMove(then) {
  const t = CT.tbl, pi = ctMyPair(t.plan), nx = ctSched(t.plan, pi).find(s => s.r === t.r + 1);
  CT_BM.then = then; CT_BM.e = null;
  openOv('ctbm', `<div class="bm3 bm3w ctbm3"><div class="bm3-screen">${ctBmHead(0)}
    <div class="bm3-display"><div class="bm3-contract">🔔 ${T('Round over')}</div><div class="bm3-sub"><span>${T('Move instructions')}</span></div></div>
    <div class="bm3-body">${nx ? `<div class="bm3-step">${T('Round {0}', nx.r + 1)}</div><div class="bm3-note" style="padding:4px 12px;font-size:1.05rem;line-height:1.7">🪑 <b>${T('Table {0}', nx.ti + 1)}</b> · ${nx.ns ? T('North-South') : T('East-West')}<br>${T('against')} ${ctPairTxt(nx.opp)}<br>🃏 ${T('Boards {0}', nx.from + '-' + nx.to)}</div>` : ''}</div>
    <div class="bm3-actions"><span></span><button class="bm3-ok" data-bm="next">✓ OK</button></div></div></div>`);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-bm]'); if (!b || ui.overlay !== 'ctbm') return;
  const k = b.dataset.bm, v = CT_BM.v, go = d => { let i = CT_BM_STEPS.indexOf(CT_BM.step) + d; if (v && v.pass) i = d > 0 ? CT_BM_STEPS.length - 1 : 0; CT_BM.step = CT_BM_STEPS[Math.max(0, Math.min(CT_BM_STEPS.length - 1, i))]; ctBmDraw(); };
  const auto = st => setTimeout(() => { if (CT_BM.step === st && ui.overlay === 'ctbm') go(1); }, 220);   // a step with one choice goes on by itself
  if (k === 'next') { const f = CT_BM.then; CT_BM.then = null; closeOv(); if (f) f(); return; }
  if (k === 'ok') { CT_BM.step = 'done'; ctBmDraw(); return; }
  if (k === 'go') return go(1);
  if (k === 'back') return go(-1);
  if (k === 'pass') { v.pass = !v.pass; if (v.pass) Object.assign(v, { lvl: 0, st: -1, dbl: 0, decl: -1, tr: null, ls: -1, lr: -1 }); }
  else if (/^l\d$/.test(k)) { v.lvl = +k.slice(1); v.pass = false; v.tr = null; }
  else if (/^s\d$/.test(k)) { v.st = +k.slice(1); v.pass = false; }
  else if (/^x[012]$/.test(k)) v.dbl = +k[1];
  else if (/^d\d$/.test(k)) { v.decl = +k.slice(1); ctBmDraw(); return auto('decl'); }
  else if (/^ls\d$/.test(k)) v.ls = +k.slice(2);
  else if (/^lr\d+$/.test(k)) { v.lr = +k.slice(2); if (v.ls >= 0) { ctBmDraw(); return auto('lead'); } }
  else if (/^t\d+$/.test(k)) { v.tr = +k.slice(1); ctBmDraw(); return auto('tricks'); }
  ctBmDraw();
});
// the next board of the round, or the next round's table, or the end of the evening
function ctGoNext() {
  const t = CT.tbl; if (!t || !G || !G.ct) return;
  if (t.watch) { ctLeave(); G = idleG(); save(); render(); return; }   // watching: back home
  if (G.phase !== 'done') { flash(T('Finish this tournament board first'), 2000); return; }
  // the BridgeScore test: the score entered for this board, then (the round over) the move screen
  if (ctBmOn() && G.result && !(t.bmOk || {})[G.board]) { const bn = G.board; ctBmShow(G.result, () => { (t.bmOk = t.bmOk || {})[bn] = 1; ctGoNext(); }); return; }
  if (ctBmOn() && G.ct.i + 1 >= t.boards.length && t.r + 1 < t.rounds && !t.bmMoved) { ctBmMove(() => { t.bmMoved = 1; ctGoNext(); }); return; }
  if (G.ct.i + 1 < t.boards.length) { ctStartBoard(G.ct.i + 1); ctPoll(); return; }
  if (t.r + 1 < t.rounds) { ctWaitRound(t, t.r + 1); return; }
  const bmEnd = ctBmOn() ? { key: t.key, id: t.id, d: t.d } : null;
  ctStop(); CT.tbl = null;
  flash('🏁 ' + T('The tournament is over for you — thank you!'), 4000); G = null; goHome();
  if (bmEnd) setTimeout(() => ctBmEnd(bmEnd), 400);
}
// the end of the evening on the BridgeScore (Servet's test): over for this table; the results once every table is done
async function ctBmEnd(e) {
  CT_BM.end = e;
  try { await ctLoad(true); } catch (er) {}
  const [club, id] = String(e.key).split('|'), x = ctRuns(club).find(y => y.id === id && y.d === +e.d);
  const left = x ? x.plan.rounds.reduce((k, tb, r) => k + tb.filter((_, ti) => Object.values((((x.run.t || {})[r + '_' + ti]) || {}).res || {}).filter(Boolean).length < x.plan.bpr).length, 0) : 0;
  const all = x && left === 0;
  openOv('ctbm', `<div class="bm3 bm3w ctbm3"><div class="bm3-screen">
    <div class="bm3-bar"><span class="td">🏛</span><div class="ev"><b>${esc(x ? x.i.n || '' : '')}</b>${esc(x ? x.i.cn || club : club)}</div></div>
    <div class="bm3-display"><div class="bm3-contract">🏁 ${T('The tournament is over')}</div><div class="bm3-sub"><span>${all ? T('Every table has finished: the results are ready.') : T('Over for your table; {0} tables are still playing.', left)}</span></div></div>
    <div class="bm3-body"></div>
    <div class="bm3-actions">${all ? `<button class="bm3-cancel closeb" data-bmend="home">${T('Close')}</button><button class="bm3-ok" data-bmend="res">📊 ${T('See the results')}</button>` : `<button class="bm3-cancel closeb" data-bmend="home">${T('Close')}</button><button class="bm3-ok" data-bmend="again">🔄 ${T('Refresh')}</button>`}</div>
  </div></div>`);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-bmend]'); if (!b || ui.overlay !== 'ctbm' || !CT_BM.end) return;
  const k = b.dataset.bmend, e = CT_BM.end, [club, id] = String(e.key).split('|');
  if (k === 'home') { CT_BM.end = null; closeOv(); return; }
  if (k === 'again') { ctBmEnd(e); return; }
  if (k === 'res') { CT_BM.end = null; ctShowResults(club, id, e.d, 'rank'); }
});
// a board finished here: its result for the club's list (written by every app of the table: the same values)
function ctBoardDone(e) {
  const t = CT.tbl; if (!t || t.watch || !e) return;
  setTimeout(ctBackCheck, 0);
  const res = e.to ? { to: e.to, ns: 0 } : e.c ? { c: [e.c.level, e.c.strain, e.c.dbl, e.c.decl], tr: e.tricks, ns: e.ns } : { pass: 1, ns: 0 };
  const p = t.p + '/t/' + t.tid + '/res/' + e.board;
  Net.Cloud.get(p).then(o => o && o.adj ? null : Net.Cloud.put(p, res)).catch(() => {}).then(() => setTimeout(ctMyScore, 1500));
  if (t.key.split('|')[0] === BO && t.plan && t.plan.bo) boBoardDone(t, e, res);   // a convention-practice table (info.pr): not the day's deals
}
/* the end of a round at your table: the next round starts when every table has finished this one (the tables still
   playing are shown; after five minutes you may go on without waiting); then you are seated at your next table */
async function ctTablesLeft(p, plan, r) {
  const left = [];
  for (let ti = 0; ti < plan.rounds[r].length; ti++) {
    let res = null; try { res = await Net.Cloud.get(p + '/t/' + r + '_' + ti + '/res'); } catch (e) {}
    const n = Object.values(res || {}).filter(Boolean).length; if (n < plan.bpr) left.push({ ti, n });
  }
  return left;
}
async function ctWaitRound(t, next) {
  const { key, p, plan, r } = t;
  ctLeave(); save(); render();   // the last board stays on the screen: you wait at your table (the user, 2026-12-27), not on the home page
  CT.waiting = { key, next, since: Date.now(), p, plan, r, k: 0 };
  const beat = () => Net.Cloud.put(p + '/hb/' + Net.fbKey(myNm()), Date.now()).catch(() => {});   // still here: the next table waits for you
  setTimeout(beat, 1500); clearInterval(CT.waitT);   // after ctLeave's 0
  const check = async () => {
    const w = CT.waiting; if (!w) { clearInterval(CT.waitT); return; }
    const left = await ctTablesLeft(p, plan, r);
    if (CT.waiting !== w) return;
    if (!left.length) { clearInterval(CT.waitT); CT.waiting = null; ctWaitBar(null); if (ui.overlay === 'ctwait') closeOv(); flash('🪑 ' + T('Every table has finished: round {0}', next + 1), 2500); ctLoad(true).then(() => ctSit(key, next)); return; }
    if (ui.overlay === 'ctwait') ctWaitShow(left);
    ctWaitBar(left);
    if (++w.k % 4 === 0) beat();
  };
  CT.waitT = setInterval(check, 5000); check();
}
function ctWaitShow(left) {
  const w = CT.waiting; if (!w) return; const P = w.plan, long = Date.now() - w.since > 5 * 60e3;
  openOv('ctwait', `<h2>⏳ ${T('Waiting for the other tables')}</h2>
    <div class="big">${T('Round {0} is over at your table. You sit down at your next table as soon as every table has finished.', w.r + 1)}</div>
    <div class="grp"><span>${T('Tables still playing')}</span>${left.map(x => { const [a, b] = P.rounds[w.r][x.ti]; return `<div>${T('Table {0}', x.ti + 1)}: ${ctPairTxt(P.pairs[a])} – ${ctPairTxt(P.pairs[b])} · ${x.n}/${P.bpr}</div>`; }).join('')}</div>
    <div class="row2">${long ? `<button class="btn gold" data-ctskip="1">⏭ ${T('Go on without waiting')}</button>` : ''}<button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// waiting at your table for the next round: a bar over the table (the tables still playing); off the table, nothing
function ctWaitBar(left) {
  let b = $('ctWait'); const w = CT.waiting;
  if (!left || !w || !G || !G.ct || CT.tbl) { if (b) b.remove(); return; }
  const P = w.plan, long = Date.now() - w.since > 5 * 60e3;
  if (!b) { b = document.createElement('div'); b.id = 'ctWait'; document.body.appendChild(b); }
  b.innerHTML = `<b>⏳ ${T('Waiting for the other tables')}</b>
    <div>${T('Round {0} is over at your table. You sit down at your next table as soon as every table has finished.', w.r + 1)}</div>
    <small>${T('Tables still playing')}: ${left.map(x => `${T('Table {0}', x.ti + 1)} ${x.n}/${P.bpr}`).join(' · ')}</small>
    ${long ? `<button class="btn gold" data-ctskip="1">⏭ ${T('Go on without waiting')}</button>` : ''}`;
}
// a table still playing while the others have finished the round: its players are told (once a minute)
async function ctSlowCheck() {
  const t = CT.tbl; if (!t || !G || !G.ct || Date.now() - (t.slowAt || 0) < 60e3) return;
  t.slowAt = Date.now();
  const left = await ctTablesLeft(t.p, t.plan, t.r);
  if (left.length === 1 && left[0].ti === t.ti && t.plan.rounds[t.r].length > 1) flash('⏳ ' + T('The other tables have finished this round and wait for yours'), 5000);
}
// back to the home page from a club table: the table goes on (the robots take the seat after 90 seconds); the card
// offers to sit down again
function ctLeave() { const t = CT.tbl; if (t && t.p && !t.watch && typeof myNm === 'function' && myNm()) Net.Cloud.put(t.p + '/hb/' + Net.fbKey(myNm()), 0).catch(() => {}); /* gone now: another device plays the robots at once */ ctStop(); CT.tbl = null; }
// a game kept from before a reload: the table is read again from the database (not the copy on this device)
setTimeout(() => { if (typeof ui !== 'undefined' && ui.saved && ui.saved.ct) ui.saved = null; if (typeof G !== 'undefined' && G && G.ct && !CT.tbl) { CT.resume = { key: G.ct.key, r: G.ct.r, id: G.id }; G = null; if (typeof render === 'function') render(); } }, 500);

document.addEventListener('click', e => {
  const t = e.target.closest('[data-ct],[data-ctreg],[data-ctcancel],[data-ctseek],[data-ctsit],[data-ctrobot],[data-ctskip],[data-ctopen],[data-ctgo],[data-ctwatchgo]'); if (!t) return;
  if (t.dataset.ctgo) { ctGo(t.dataset.ctgo); return; }
  if (t.dataset.ctopen) { if ((typeof Net !== 'undefined' && Net.st.on) || (CT.tbl && !CT.tbl.watch && CT.tbl.key !== t.dataset.ctopen.split('|').slice(0, 2).join('|'))) { flash(T('You are already sitting at a table: leave it first.'), 3000); return; } ctTakeSeat(t.dataset.ctopen); return; }
  if (t.dataset.ctrobot) { ctRegister(t.dataset.ctrobot, true); return; }
  if (t.dataset.ctsit) { ctSit(t.dataset.ctsit); return; }
  if (t.dataset.ctskip && CT.waiting) { const w = CT.waiting; CT.waiting = null; clearInterval(CT.waitT); ctWaitBar(null); closeOv(); ctSit(w.key, w.next); return; }
  if (t.dataset.ctwatchgo) { const k = t.dataset.ctwatchgo, [c, i] = k.split('|'); (async () => { let x = ctFind(k); if (x && !x.plan) { await ctEnsurePlan(x); x = ctFind(k); } if (x && x.plan) ctShowResults(c, i, x.d, 'live'); else flash(T('No results yet.'), 2000); })(); return; }
  if (t.dataset.ct) { const x = ctFind(t.dataset.ct); if (x && x.i.mem && !x.plan && x.d <= Date.now()) ctEnsurePlan(x); ctShow(t.dataset.ct); }
  else if (t.dataset.ctreg) ctRegister(t.dataset.ctreg);
  else if (t.dataset.ctcancel) ctCancel(t.dataset.ctcancel);
  else if (t.dataset.ctseek) ctSeek(t.dataset.ctseek);
});
setTimeout(() => ctLoad(true), 6000);
setInterval(() => ctLoad(false), 60e3);
// the club tournaments' cards are in Open tables (drawn again with the home page; the reminder here)
setInterval(() => { ctRemind(); const el = $('hTables'); if (el && document.body.classList.contains('athome') && typeof Net !== 'undefined') { const h = Net.tablesHtml(); if (el.innerHTML !== h) el.innerHTML = h; } }, 30e3);

/* ---- step 3: results, double dummy, the club's online rating, watching, PBN ----
   Everything is worked out from what the tables wrote (run/<start>/t/<table>/res/<board>) and the plan (pairs, rounds,
   the deals' seed): nothing more is kept. MP: each North-South score against the others on the same board (2 for
   better, 1 for equal), East-West the rest; IMP: against the board's average. The club rating starts at 1500 and moves
   after each evening by the pair's result (MP: (% − 50) × 0.6; IMP: IMP a board × 4). */
const CT_SN = ['♣', '♦', '♥', '♠', 'NT'];
// every evening of a club that has been played (or is being played): newest first
function ctRuns(club) {
  const out = [];
  for (const [c, L] of Object.entries(CT.all || {})) {
    if (club && c !== club) continue;
    for (const [id, t] of Object.entries(L || {})) for (const [d, run] of Object.entries((t && t.run) || {})) {
      if (run && run.plan) out.push({ club: c, id, d: +d, i: t.info || {}, plan: ctFill(ctSeatsApply(run.plan, run.seats), run.t), run });   // an open evening: the names of who sat
    }
  }
  return out.sort((a, b) => b.d - a.d);
}
// over: only the boards every table of their round has finished (the ranking, your score, the rating)
function ctScore(x, over) {
  const P = x.plan, boards = {};
  P.rounds.forEach((tb, r) => tb.forEach(([a, b], ti) => {
    const res = (((x.run.t || {})[r + '_' + ti]) || {}).res || {};
    for (const [bn, v] of Object.entries(res)) if (v && (!over || ctBoardOver(x, bn))) (boards[bn] || (boards[bn] = [])).push({ r, ti, ns: a, ew: b, v });
  }));
  const tot = P.pairs.map(() => ({ mp: 0, n: 0, imp: 0 })), imp = P.sc === 'imp' || x.i.sc === 'imp';
  for (const L0 of Object.values(boards)) {
    // a board whose time ran out: average plus / minus (60 / 40 %, ±3 IMP), not compared with the others
    for (const q of L0.filter(z => z.v.to)) { const A = { 'A+': [60, 3], 'A': [50, 0], 'A-': [40, -3] }, x = A[q.v.to[0]] || A.A, y = A[q.v.to[1]] || A.A; q.mp = x[0]; q.imp = x[1]; tot[q.ns].mp += x[0]; tot[q.ns].n++; tot[q.ns].imp += x[1]; tot[q.ew].mp += y[0]; tot[q.ew].n++; tot[q.ew].imp += y[1]; }
    const L = L0.filter(z => !z.v.to); if (!L.length) continue;
    const avg = Math.round(L.reduce((s, q) => s + (q.v.ns || 0), 0) / L.length / 10) * 10;
    for (const q of L) {
      const o = L.filter(z => z !== q), mp = o.length ? o.reduce((s, z) => s + ((q.v.ns || 0) > (z.v.ns || 0) ? 2 : (q.v.ns || 0) === (z.v.ns || 0) ? 1 : 0), 0) / (2 * o.length) * 100 : 50;
      q.mp = mp; q.imp = E.imps((q.v.ns || 0) - avg);
      tot[q.ns].mp += mp; tot[q.ns].n++; tot[q.ns].imp += q.imp;
      tot[q.ew].mp += 100 - mp; tot[q.ew].n++; tot[q.ew].imp -= q.imp;
    }
  }
  const rank = P.pairs.map((p, k) => ({ k, p, n: tot[k].n, pct: tot[k].n ? tot[k].mp / tot[k].n : 0, imp: tot[k].imp }))
    .filter(r => r.n).sort((a, b) => imp ? b.imp - a.imp : b.pct - a.pct);
  return { boards, rank, imp };
}
// a board is over when every table of its round has played it (all the tables of a round play the same boards):
// until then its results, hands and double dummy are not shown, so nobody sees a board still being played elsewhere
const ctTablesOf = (P, bn) => { const out = []; P.rounds.forEach((tb, r) => tb.forEach((_, ti) => { if (ctBoards(P, r, ti).includes(+bn) && !ctIdle(P, r, ti)) out.push(r + '_' + ti); })); return out; };   // a table nobody sat at is not waited for
function ctBoardOver(x, bn) { const L = ctTablesOf(x.plan, bn); return L.length > 0 && L[x.plan.end ? 'some' : 'every'](k => !!(((x.run.t || {})[k] || {}).res || {})[bn]); }
const ctBoardLeft = (x, bn) => { const L = ctTablesOf(x.plan, bn); return [L.filter(k => !!(((x.run.t || {})[k] || {}).res || {})[bn]).length, L.length]; };
// the club's online rating, from every evening in turn
function ctRating(club) {
  const R = {};
  for (const x of ctRuns(club).slice().reverse()) {
    const S = ctScore(x, true);
    for (const r of S.rank) {
      if (r.p.robot) continue;
      const delta = S.imp ? (r.n ? r.imp / r.n * 4 : 0) : (r.pct - 50) * 0.6;
      for (const [n, k] of [[r.p.a, r.p.ka], [r.p.b, r.p.kb]]) {
        if (!k) continue;
        const e = R[k] || (R[k] = { n, r: 1500, g: 0 }); e.r += delta; e.g++; e.n = n;
      }
    }
  }
  return Object.values(R).sort((a, b) => b.r - a.r);
}
const ctCon = v => v.to ? '⏱ ' + T('North-South') + ' ' + v.to[0] + ' · ' + T('East-West') + ' ' + v.to[1] : v.pass ? T('Pass') : v.c ? v.c[0] + CT_SN[v.c[1]] + (v.c[2] === 2 ? 'XX' : v.c[2] ? 'X' : '') + ' ' + SEAT_AB[v.c[3]] : '—';
// the evening's results: the ranking, then each board with every table, the double dummy on request
// only: the Pairings button — the pairings alone (no other tabs, no PBN)
// the Tournament box at the table: my boards, with the evening's results read fresh first
async function ctMineOpen() {
  const t = CT.tbl; if (!t) return;
  if (String(t.key).split('|')[0] === BO && t.plan && t.plan.bo && !t.watch) { boMineOpen(); return; }   // Bridge Online: my boards against the day's other tables const [c, i] = String(t.key).split('|'), x = ctFind(t.key);
  try { const tm = await Net.Cloud.get(t.p + '/t'); const raw = ((CT.all || {})[c] || {})[i]; if (raw && raw.run && raw.run[t.d]) raw.run[t.d].t = tm || {}; } catch (e) {}
  ctShowResults(c, i, t.d || (x && x.d), t.watch ? 'boards' : 'mine');   // this table's start (a continuous tournament is already waiting for its next one)   // watching: every board played so far
}
function ctShowResults(club, id, d, tab, only) {
  const x = ctRuns(club).find(y => y.id === id && (!d || y.d === +d)); if (!x) { flash(T('No results yet.'), 2000); return; }
  CT.res = { club, id, d: x.d, tab: only ? 'pair' : tab || CT.res && CT.res.tab || 'rank', only: !!only };
  if (CT.res.tab === 'live' && !(ctCanWatch(x))) CT.res.tab = 'rank';   // watching only when the director allowed it (or for the director)
  const S = ctScore(x), SR = ctScore(x, true), P = x.plan, pn = p => p.robot ? '🤖 ' + T('Robot pair') : esc(p.a) + ' – ' + esc(p.b), t = CT.res.tab;
  const myK = P.pairs.findIndex(p => p && [p.ka, p.kb].includes(ctMe()));
  const tabs = `<div class="seg" data-seg="ctrestab">${[...(myK >= 0 ? [['mine', '🙋 ' + T('My boards')]] : []), ['pair', '🔀 ' + T('Pairings')], ['rank', '🏆 ' + T('Ranking')], ['boards', '🃏 ' + T('The boards')], ['rating', '🏅 ' + T('Club rating')], ...(ctCanWatch(x) ? [['live', '👁 ' + T('Watch')]] : [])].map(([v, l]) => `<button data-ctres="${v}" class="${t === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (t === 'mine') {   // the boards my pair played (the user, 2026-12-26: "the results and the score of the boards played are not shown"): contract, score, MP % and IMP from our side
    const L = []; for (const [bn, A] of Object.entries(S.boards)) for (const q of A) if (q.ns === myK || q.ew === myK) L.push({ bn: +bn, q, ns: q.ns === myK });
    L.sort((a, b) => a.q.r - b.q.r || a.bn - b.bn);
    const me = SR.rank.findIndex(r => r.k === myK), mr = SR.rank[me];
    body = (mr ? `<div class="ctmine">${T('Place')} <b>${me + 1}/${SR.rank.length}</b> · MP <b>${mr.pct.toFixed(1)}%</b> · IMP <b>${fmtSigned(mr.imp)}</b> · ${mr.n} ${T('boards')}</div>` : '')
      + (L.length ? `<table class="res"><thead><tr><th>${T('Board')}</th><th>${T('Contract')}</th><th>${T('Score')}</th><th>MP %</th><th>IMP</th></tr></thead><tbody>${L.map(({ bn, q, ns }) => { const ov = ctBoardOver(x, bn), sc = (ns ? 1 : -1) * (q.v.ns || 0), mp = q.mp == null ? null : ns ? q.mp : 100 - q.mp, im = q.imp == null ? null : ns ? q.imp : -q.imp;
        return `<tr><td><b>${bn}</b><br><small>${T(ns ? 'NS' : 'EW')}</small></td><td>${q.v.to ? '⏱ ' + T('Time ran out') : ctCon(q.v)}${q.v.tr != null && !q.v.to ? '<br><small>' + T('{0} tricks', q.v.tr) + '</small>' : ''}</td><td><b class="${sc > 0 ? 'pos' : sc < 0 ? 'neg' : ''}">${fmtSigned(sc)}</b></td><td>${ov && mp != null ? Math.round(mp) + '%' : '⏳'}</td><td>${ov && im != null ? fmtSigned(im) : '⏳'}</td></tr>`; }).join('')}</tbody></table><div class="muted">⏳ ${T('Shown when every table has finished the board.')}</div>` : `<div class="muted">${T('No results yet.')}</div>`);
  }
  else if (t === 'pair') body = ctPairsHtml(x);
  else if (t === 'rank') body = SR.rank.length ? `<table class="res"><thead><tr><th>#</th><th>${T('Pair')}</th><th>MP %</th><th>IMP</th><th>${T('Boards')}</th></tr></thead><tbody>${SR.rank.map((r, k) => `<tr${[r.p.ka, r.p.kb].includes(ctMe()) ? ' class="me"' : ''}><td>${k + 1}</td><td>${pn(r.p)}</td><td>${SR.imp ? '' : '<b>'}${r.pct.toFixed(1)}%${SR.imp ? '' : '</b>'}</td><td>${SR.imp ? '<b>' : ''}${fmtSigned(r.imp)}${SR.imp ? '</b>' : ''}</td><td>${r.n}</td></tr>`).join('')}</tbody></table><div class="muted">${T('Ranked by {0}', SR.imp ? 'IMP' : 'MP %')}</div>` : `<div class="muted">${T('No results yet.')}</div>`;
  else if (t === 'boards') body = Object.keys(S.boards).sort((a, b) => a - b).map(bn => !ctBoardOver(x, bn) ? `<div class="grp"><span>${T('Board {0}', bn)}</span><div class="muted">⏳ ${T('Still being played ({0} of {1} tables done): shown when every table has finished it.', ...ctBoardLeft(x, bn))}</div></div>` : `<div class="grp"><span>${T('Board {0}', bn)} <button class="btn mini-btn" data-ctdd="${bn}">🎯 ${T('Double dummy')}</button></span>
      <div id="ctdd${bn}"></div>
      <table class="res"><tbody>${S.boards[bn].map(q => `<tr><td>${pn(P.pairs[q.ns])}<br><small>${pn(P.pairs[q.ew])}</small></td><td>${ctCon(q.v)}${q.v.tr != null ? ' · ' + T('{0} tricks', q.v.tr) : ''}</td><td><b>${fmtSigned(q.v.ns || 0)}</b></td><td>${Math.round(q.mp)}%<br><small>${fmtSigned(q.imp)} IMP</small></td></tr>`).join('')}</tbody></table></div>`).join('') || `<div class="muted">${T('No results yet.')}</div>`;
  else if (t === 'rating') { const L = ctRating(club); body = L.length ? `<table class="res rtgt"><thead><tr><th>#</th><th>${T('Player')}</th><th>${T('Rating')}</th><th>${T('Evenings')}</th></tr></thead><tbody>${L.map((r, k) => `<tr><td>${k + 1}</td><td>${esc(r.n)}</td><td><b>${Math.round(r.r)}</b></td><td>${r.g}</td></tr>`).join('')}</tbody></table><div class="muted">${T('Everyone starts at 1500; each evening moves it by the pair\'s result.')}</div>` : `<div class="muted">${T('No results yet.')}</div>`; }
  else body = P.rounds.map((tb, r) => `<div class="grp"><span>${T('Round {0}', r + 1)}</span>${tb.map(([a, b], ti) => { const n = Object.values((((x.run.t || {})[r + '_' + ti]) || {}).res || {}).filter(Boolean).length; return `<div class="row2" style="align-items:center"><span>${T('Table {0}', ti + 1)}: ${pn(P.pairs[a])} / ${pn(P.pairs[b])} · ${n}/${P.bpr}</span>${n < P.bpr ? `<button class="btn mini-btn" data-ctwatch="${r}_${ti}">👁 ${T('Watch')}</button>` : ''}</div>`; }).join('')}</div>`).join('');
  if (only) { openOv('ctres', `<h2>🔀 ${esc(x.i.n || '')}</h2><div class="muted">🏛 ${esc(x.i.cn || club)} · ${esc(ctWhen(x.d))}</div>${body}<div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`); return; }
  openOv('ctres', `<h2>📊 ${esc(x.i.n || '')}</h2><div class="muted">🏛 ${esc(x.i.cn || club)} · ${esc(ctWhen(x.d))}</div>${tabs}${body}
    <div class="row2"><button class="btn" data-ctpbn="1">⬇ PBN</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// a board's double dummy: tricks for each declarer and strain, and the best contract
// a board of an evening: the hands, the double dummy tricks and the best contract (also used by the clubs program)
function ctDDHtml(plan, bn) {
  {
    const x = { plan };
    const deal = ctDeal(x.plan, +bn), tab = [0, 1, 2, 3].map(dc => [0, 1, 2, 3, 4].map(st => E.ddContract(deal, { level: 1, strain: st, decl: dc, dbl: 0 })));
    const top = [null, null];
    for (let dc = 0; dc < 4; dc++) for (let st = 0; st < 5; st++) { const tr = tab[dc][st]; for (let l = 1; l <= tr - 6; l++) { const sc = E.scoreOf(l, st, 0, E.vulOf(+bn, dc), tr), sd = E.sideOf(dc); if (!top[sd] || sc > top[sd].sc) top[sd] = { sc, l, st, dc }; } }
    const nsB = top[0] ? top[0].sc : 0, ewB = top[1] ? top[1].sc : 0, best = nsB >= ewB ? (top[0] && { ...top[0], v: nsB }) : (top[1] && { ...top[1], v: -ewB });
    return (typeof dealHtml === 'function' ? dealHtml(deal, 2) : '') + (typeof ddTabHtml === 'function' ? ddTabHtml(tab) : '') + (best ? `<div class="muted">${T('Best contract (double dummy)')}: ${best.l}${CT_SN[best.st]} ${SEAT_AB[best.dc]} · ${fmtSigned(best.v)}</div>` : '');
  }
}
function ctDD(bn) {
  const r = CT.res, x = r && ctRuns(r.club).find(y => y.id === r.id && y.d === r.d), el = $('ctdd' + bn); if (!x || !el || !ctBoardOver(x, bn)) return;
  el.innerHTML = '⏳'; setTimeout(() => { el.innerHTML = ctDDHtml(x.plan, bn); }, 30);
}
// the evening's deals as a PBN file
function ctPBN() {
  const r = CT.res, x = r && ctRuns(r.club).find(y => y.id === r.id && y.d === r.d); if (!x) return;
  const RK = '23456789TJQKA', hand = h => [3, 2, 1, 0].map(s => h.filter(c => (c / 13 | 0) === s).map(c => RK[c % 13]).sort((a, b) => RK.indexOf(b) - RK.indexOf(a)).join('')).join('.');
  const V = ['None', 'NS', 'EW', 'All'], vul = bn => { const ns = E.vulOf(bn, 0), ew = E.vulOf(bn, 1); return V[(ns ? 1 : 0) + (ew ? 2 : 0)]; };
  const n = (x.plan.nr || x.plan.rounds.length) * x.plan.bpr, out = [];
  for (let bn = 1; bn <= n; bn++) { if (!ctBoardOver(x, bn)) continue;   // only the boards every table has finished
    const d = ctDeal(x.plan, bn), dl = E.dealerOf(bn); out.push(`[Event "${String(x.i.n || '').replace(/"/g, "'")}"]\n[Date "${new Date(x.d).toISOString().slice(0, 10).replace(/-/g, '.')}"]\n[Board "${bn}"]\n[Dealer "${'NESW'[dl]}"]\n[Vulnerable "${vul(bn)}"]\n[Deal "N:${[0, 1, 2, 3].map(s => hand(d[s])).join(' ')}"]\n`); }
  if (!out.length) { flash(T('No board is over yet.'), 2200); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out.join('\n')], { type: 'text/plain' })); a.download = (x.i.n || 'club') .replace(/[^\w-]+/g, '_') + '-' + new Date(x.d).toISOString().slice(0, 10) + '.pbn'; a.click();
}
// watching a table (its round still going): the game read from the list as the players see it, every hand open
// watching: when the director allowed it; a members' tournament only the site's administrator (the user, 2026-12-13)
const ctCanWatch = x => x.i.mem ? (typeof Net !== 'undefined' && Net.isAdmin()) : !!(x.i.watch || CT.adminView);
async function ctWatch(tid) {
  const r = CT.res, x = r && ctRuns(r.club).find(y => y.id === r.id && y.d === r.d); if (!x || !ctCanWatch(x)) return;
  const [rr, ti] = tid.split('_').map(Number);
  ctStop();
  CT.tbl = { key: r.club + '|' + r.id, id: r.id, d: r.d, p: 'ot/' + encodeURIComponent(r.club) + '/' + encodeURIComponent(r.id) + '/run/' + r.d, plan: x.plan, r: rr, ti, tid, seats: ctSeatsOf(x.plan, rr, ti), seat: 2, boards: ctBoards(x.plan, rr, ti), n: 0, hb: {}, name: x.i.n, rounds: x.plan.rounds.length, watch: true };
  closeOv(); await ctRebuild(); ctStream(); CT.pollT = setInterval(ctPoll, 2000);
  flash('👁 ' + T('Round {0} · table {1}', rr + 1, ti + 1), 2000);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-ctadmin]');   // the club's admin: the Clubs sign-in (the club's password), then the tournament to change
  if (a) { const [c, i] = a.dataset.ctadmin.split('|'); closeOv(); openClubs('club=' + encodeURIComponent(c) + '&role=admin&admin=1&ot=' + encodeURIComponent(i)); return; }
  const t = e.target.closest('[data-ctres],[data-ctdd],[data-ctpbn],[data-ctwatch],[data-ctresopen],[data-ctpick]'); if (!t) return;
  if (t.dataset.ctresopen) { const [c, i] = t.dataset.ctresopen.split('|'), x = ctRuns(c).find(y => y.id === i && y.plan), w = x && x.d <= Date.now() && ctCanWatch(x);   // the director: straight to watching, with every tab (the user, 2026-12-27: "I could not see Watch")
    if (w) ctShowResults(c, i, x.d, 'live'); else ctShowResults(c, i, null, t.dataset.cttab, t.dataset.cttab === 'pair'); }
  else if (t.dataset.ctpick != null && CT.res) { CT.pick = +t.dataset.ctpick === CT.pick ? null : +t.dataset.ctpick; ctShowResults(CT.res.club, CT.res.id, CT.res.d, 'pair', CT.res.only); }
  else if (t.dataset.ctres && CT.res) ctShowResults(CT.res.club, CT.res.id, CT.res.d, t.dataset.ctres);
  else if (t.dataset.ctdd) ctDD(t.dataset.ctdd);
  else if (t.dataset.ctpbn) ctPBN();
  else if (t.dataset.ctwatch) ctWatch(t.dataset.ctwatch);
});

setTimeout(async function ctResume() {
  const z = CT.resume; CT.resume = null;
  if (!z || CT.tbl || CT.waiting) return;
  try { await ctLoad(true); } catch (e) { return; }
  let key = z.key; if (!key) { const x = ctList().find(y => String(z.id || '').startsWith('ct' + y.id + y.d)); if (x) key = x.club + '|' + x.id; }
  const x = key && ctFind(key);
  if (x && x.plan && ctMyPair(x.plan) >= 0 && ctCurRound(x.plan, x.run && x.run.t) >= 0) ctSit(key, z.r);   // that evening is over (or only watched): home
}, 1500);

/* the director's look at a club table (from the Clubs admin): each board's calls and cards, from the table's list */
function ctTablePlay(plan, r, list, ti) {
  const L = ctEff(ctActs(list)), out = [], cds = ctCardsOf(plan, r, ti);   // read as the apps read it (ctRebuild)
  let i = 0;
  for (const bn of ctBoards(plan, r, ti)) {
    const auc = [], cards = [], dl = dealerOf(bn);
    for (; i < L.length && !auctionOver(auc); i++) { const a = L[i]; if (a && a.c != null && a.s === (dl + auc.length) % 4 && isLegal(auc, a.s, a.c)) auc.push({ seat: a.s, call: a.c }); }
    const over = auctionOver(auc), c = over ? contractOf(auc) : null;
    if (c) { const g = E.newPlayState(ctDeal(plan, bn), c, auc, cds); var cg = g; for (; i < L.length && !E.handsEmpty(g); i++) { const a = L[i]; if (ctClaimV(g, a)) { ctClaimDo(g, a); continue; } if (a && a.k != null && a.s === g.turn && E.legalFor(g, a.s).includes(a.k)) { cards.push(a); if (E.applyCard(g, a.s, a.k)) E.collect(g); } } }
    out.push({ bn, auc, c, cards, cl: c && cg && cg.claimed ? cg.tricks : null, done: over && (!c || cards.length === 52 || !!(cg && cg.claimed)) }); cg = null;
    if (!out[out.length - 1].done) break;
  }
  return out;
}
const ctCallTxt = c => isNum(c) ? LV(c) + STR[ST(c)] : c === 'P' ? T('Pass') : callTxt(c);
const ctCardTxt = k => SUIT[S(k)] + RTXT[R(k)];
// North-South's score of a contract made with tr tricks on board bn
function ctNsScore(bn, level, strain, dbl, decl, tr) { const sc = scoreOf(level, strain, dbl, vulOf(bn, decl), tr); return sideOf(decl) === 0 ? sc : -sc; }
// one board as the director sees it: the hands, the bidding and every trick (who led, who won)
function ctPlayHtml(plan, r, list, bn, ti) {
  const b = ctTablePlay(plan, r, list, ti).find(x => x.bn === bn);
  if (!b) return '<div>' + T('Not played yet') + '</div>';
  const SN = ['N', 'E', 'S', 'W'], d0 = dealerOf(bn), red = t => /[♥♦]/.test(t) ? ' style="color:#c4122f"' : '';
  const cells = []; for (let k = 0; k < d0; k++) cells.push(''); for (const a of b.auc) cells.push(ctCallTxt(a.call));
  const rows = []; for (let k = 0; k < cells.length; k += 4) rows.push(cells.slice(k, k + 4));
  let html = '<b>' + T('Board {0}', bn) + '</b><table><thead><tr>' + SN.map(x => '<th>' + x + '</th>').join('') + '</tr></thead><tbody>' + rows.map(rw => '<tr>' + [0, 1, 2, 3].map(k => '<td' + red(rw[k] || '') + '>' + esc(rw[k] || '') + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  if (!b.c) return html + (b.done ? '<div>' + T('Passed out') + '</div>' : '');
  const c = b.c, trump = c.strain < 4 ? c.strain : -1; let won = 0;
  html += '<div><b>' + c.level + STR[c.strain] + (c.dbl === 2 ? 'XX' : c.dbl ? 'X' : '') + ' ' + SN[c.decl] + '</b></div><table><tbody>';
  for (let k = 0; k < b.cards.length; k += 4) {
    const tr = b.cards.slice(k, k + 4); let w = tr[0];
    for (const x of tr) { const sw = S(w.k), sx = S(x.k); if ((sx === sw && R(x.k) > R(w.k)) || (sx === trump && sw !== trump)) w = x; }
    if (tr.length === 4 && sideOf(w.s) === sideOf(c.decl)) won++;
    html += '<tr><td>' + (k / 4 + 1) + '</td>' + tr.map(x => '<td' + red(ctCardTxt(x.k)) + '>' + SN[x.s] + ' ' + (x === w && tr.length === 4 ? '<b>' + ctCardTxt(x.k) + '</b>' : ctCardTxt(x.k)) + '</td>').join('') + '</tr>';
  }
  if (b.cl) { won = b.cl[sideOf(c.decl)]; html += '<tr><td colspan="5">✋ ' + T('Claim') + '</td></tr>'; }
  return html + '</tbody></table><div>' + T('Tricks') + ': ' + won + (b.done ? ' · NS ' + ctNsScore(bn, c.level, c.strain, c.dbl, c.decl, won) : '') + '</div>';
}

/* ---- a table where nobody sits (every player gone): its robots go on from another app — the director's Clubs page,
   or a player of that table who left it (home page open). One step at a time: the next call or card, or the board's
   result; the same list every app reads, so a player who comes back is at the same point ---- */
// the round being played: the first one with a table not finished
// an open evening's table where no player sits (only robots): not played, and the round does not wait for it
function ctIdle(plan, r, ti) { return !!(plan.pairs || []).some(p => p && p.open) && ctSeatsOf(plan, r, ti).every(s => !s.k); }
function ctCurRound(plan, tmap) {
  if (plan.end) return -1;
  for (let r = 0; r < plan.rounds.length; r++) {
    const T = plan.rounds[r].map((x, ti) => ti).filter(ti => !ctIdle(plan, r, ti));
    if (!T.length || T.some(ti => Object.values(((tmap || {})[r + '_' + ti] || {}).res || {}).filter(Boolean).length < plan.bpr)) return r;   // nobody at any table: the evening waits
  }
  return -1;
}
// nobody of this table here (their app in the last 90 seconds)
function ctTableEmpty(plan, r, ti, hb) { return ctSeatsOf(plan, r, ti).every(s => !s.k || Date.now() - (+(hb || {})[s.k] || 0) > CT_AWAY); }
// the next step of a table played by the robots: { n, a } (the action at index n) or { res: board, v } or null (round done)
// the deal fixed the robots' dice: each decision gets fresh ones (otherwise every empty table plays the same)
const ctFresh = () => E.seed(null);   // true chance again (a deal sets the dice)
/* the board clock (the user, 2026-12-26: "6 minutes a board, the TD may change it; the pair that held the game up gets
   average minus"). Every action is written with the server's time (ts). A board's clock starts with the last action of
   the board before it (the first board: with its first action). When the time is up a phone at the table writes a
   time-out (to: 1, lim: the minutes) into the list; it counts if the server's time shows the board really was over its
   time. Then the board ends: the side that used more of its time (the time from one action to the next is its mover's)
   gets average minus (40%), the other average plus (60%). Every app (and the robots' runner) reads the list the same way. */
const CT_HOPT = { budget: 250, maxSamples: 12, ddTricks: 6 };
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
// a player who left a table (this app at home): that table's robots go on from here while nobody else is there
CT.headBusy = false;
async function ctHeadMine() {
  if (CT.headBusy || !myNm() || document.hidden) return;
  if (CT.tbl || CT.waiting) return;   // at a table (or waiting for the next one): that is enough for this app
  const L = ctList().filter(x => x.plan && !ctLobby(x) && x.d <= Date.now() && Date.now() - x.d < 6 * 3600e3);   // a lobby is not played
  CT.headBusy = true;
  try {
    for (const x of L) {
      const pi = ctMyPair(x.plan); if (pi < 0) continue;
      if (await Net.Cloud.get(ctRunP(x) + '/plan/bpr') == null) continue;   // deleted meanwhile: nothing written
      const p = ctRunP(x), tmap = await Net.Cloud.get(p + '/t') || {}, plan = ctFill(x.plan, tmap), r = ctCurRound(plan, tmap); if (r < 0) continue;
      const ti = plan.rounds[r].findIndex(([a, b]) => a === pi || b === pi); if (ti < 0) continue;
      const hb = await Net.Cloud.get(p + '/hb') || {};
      if (x.i && x.i.wait && !hb[x.i.wait]) continue;   // Servet's test: nothing played before he sits down
      if (!ctTableEmpty(plan, r, ti, hb) || ctIdle(plan, r, ti)) continue;
      const tb = tmap[r + '_' + ti] || {}, st = ctHeadStep(plan, r, tb.a, tb.res, ti, CT_HOPT);
      if (!st) continue;
      if (st.res) await Net.Cloud.put(p + '/t/' + r + '_' + ti + '/res/' + st.res, st.v);
      else await Net.Cloud.put(p + '/t/' + r + '_' + ti + '/a/' + st.n, st.a).catch(() => {});
      return;
    }
  } catch (e) {} finally { CT.headBusy = false; }
}
setInterval(ctHeadMine, 2500);
// Servet's test evening: while he plays (at his table, or waiting for the next round) his own app plays the robots of
// every other empty table too — one step at each, every few seconds — so the evening goes on without the clubs
// program's page open and without the GitHub run (the database lets him write at any table of a test: his key is in m)
CT.testBusy = false;
async function ctHeadTest() {
  if (CT.testBusy || !myNm() || document.hidden) return;
  const t = CT.tbl || CT.waiting; if (!t || !t.key) return;
  const x = ctFind(t.key); if (!x || !x.i || !(x.i.test || x.i.open) || !x.plan) return;
  CT.testBusy = true;
  try {
    const p = ctRunP(x); if (await Net.Cloud.get(p + '/plan/bpr') == null) return;   // deleted meanwhile
    const hb = await Net.Cloud.get(p + '/hb') || {}, pz = ctPaused(hb, await Net.Cloud.get(p + '/seats/_pause')); CT.pause = { key: t.key, on: pz }; ctPauseBtn();   // the director paused the test: no robot plays
    if (pz) return;
    const tmap = await Net.Cloud.get(p + '/t') || {}, plan = ctFill(x.plan, tmap), r = ctCurRound(plan, tmap); if (r < 0) return;
    const mine = CT.tbl && !CT.tbl.watch ? CT.tbl.ti : -1;
    try { for (const k of Object.keys(await Net.Cloud.get(p + '/kick') || {})) delete hb[k]; } catch (e) {}   // a player taken off: the robots play the seat now
    for (let ti = 0; ti < plan.rounds[r].length; ti++) {
      if (ti === mine && CT.tbl && CT.tbl.r === r) continue;   // my own table: I play it
      if (!ctTableEmpty(plan, r, ti, hb) || ctIdle(plan, r, ti)) continue;
      const tb = tmap[r + '_' + ti] || {}, st = ctHeadStep(plan, r, tb.a, tb.res, ti, CT_HOPT); if (!st) continue;
      const q = p + '/t/' + r + '_' + ti + (st.res ? '/res/' + st.res : '/a/' + st.n);
      if (await Net.Cloud.get(q) != null) continue;   // another app was quicker
      await Net.Cloud.put(q, st.v || st.a).catch(() => {});
    }
  } catch (e) {} finally { CT.testBusy = false; }
}
setInterval(ctHeadTest, 3000);
const ctPaused = (hb, sp) => !!(+sp || Object.values(hb || {}).some(v => v === -1));
// ⏸ / ▶ for the director watching a test (the user, 2026-12-27: "it should not start before I sit down as a spectator; I pause it for screenshots")
function ctPauseBtn() {
  const t = CT.tbl, x = t && t.watch && ctFind(t.key), on = !!(x && x.i && x.i.test && typeof Net !== 'undefined' && Net.isAdmin());
  let b = $('ctPause'); if (!on) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('button'); b.id = 'ctPause'; b.className = 'btn'; document.body.appendChild(b); b.onclick = () => ctPauseSet(!(CT.pause && CT.pause.on)); }
  const pz = !!(CT.pause && CT.pause.key === t.key && CT.pause.on);
  b.textContent = pz ? '▶ ' + T('Continue') : '⏸ ' + T('Pause'); b.classList.toggle('pz', pz);
}
async function ctPauseSet(on) {
  const t = CT.tbl, x = t && ctFind(t.key); if (!x) return;
  // written as his own heartbeat −1 (hb/<his key>: any signed-in player writes his own, no password; the user: "no password question")
  try {
    await ctSession();
    await Net.Cloud.put(ctRunP(x) + '/hb/' + ctMe(), on ? -1 : null);
    if (!on) await Net.Cloud.put(ctRunP(x) + '/seats/_pause', null).catch(() => {});   // the test was made paused (ot-test)
    CT.pause = { key: t.key, on }; ctPauseBtn(); flash(on ? '⏸ ' + T('Paused') : '▶ ' + T('Continue'), 1500);
  } catch (e) { flash(T('Wrong password') + ' / ' + T('The online database could not be reached.'), 3000); }
}

// your pair's score in this evening so far (the box at the top while you play): MP %, IMP, place, the last board
async function ctMyScore() {
  const t = CT.tbl; if (!t || t.watch) return;
  if (t.key.split('|')[0] === BO && t.plan && t.plan.bo) { boScore(); return; }   // Bridge Online: against the other tables of the day
  try {
    const tmap = await Net.Cloud.get(t.p + '/t') || {}, x = ctFind(t.key), pi = ctMyPair(t.plan); if (pi < 0) return;
    const S = ctScore({ plan: ctFill(t.plan, tmap), run: { t: tmap }, i: (x && x.i) || {} }, true), k = S.rank.findIndex(q => q.p === t.plan.pairs[pi]), me = S.rank[k];
    let last = null, lb = -1;
    for (const [bn, L] of Object.entries(S.boards)) for (const q of L) if ((q.ns === pi || q.ew === pi) && +bn > lb) { lb = +bn; last = q.ns === pi ? { mp: q.mp, imp: q.imp } : { mp: 100 - q.mp, imp: -q.imp }; }
    CT.sc = me ? { pct: me.pct, imp: me.imp, n: me.n, pos: k + 1, of: S.rank.length, last } : { pct: 0, imp: 0, n: 0, last: null };
    if (G && G.ct) render();
  } catch (e) {}
}

/* the round's pairings (as the club's screen has them): every table with its two pairs and boards; your pair (or the
   one tapped) shown on top: the table, the direction, the opponents, the boards */
function ctPairsHtml(x) {
  const P = x.plan, r0 = ctCurRound(P, x.run && x.run.t), r = r0 < 0 ? P.rounds.length - 1 : r0, tb = P.rounds[r] || [];
  const pn = p => p.robot ? '🤖 ' + T('Robot pair') : esc(p.a) + ' – ' + esc(p.b), mine = ctMyPair(P), pick = CT.pick != null ? CT.pick : mine;
  const ti = tb.findIndex(([a, b]) => a === pick || b === pick), fromOf = k => ctSetOf(P, r, k) * P.bpr + 1, from = fromOf(ti), to = from + P.bpr - 1;
  const found = pick >= 0 && ti >= 0 ? (() => { const [a, b] = tb[ti], ns = a === pick; return `<div class="okmsg" style="font-size:16px;line-height:1.6;"><b>${pn(P.pairs[pick])}</b><br>🪑 ${T('Table {0}', ti + 1)} · ${ns ? T('North-South') : T('East-West')}<br>${T('against')} ${pn(P.pairs[ns ? b : a])}<br>🃏 ${T('Boards {0}', from + '-' + to)}</div>`; })() : '';
  return `<div class="big">${r0 < 0 ? '🏁 ' + T('Finished') + ' · ' : ''}${T('Round {0}', r + 1)} / ${P.nr || P.rounds.length}</div>${found}
    <div class="muted">${T('Tap your pair to see your table.')}</div>
    <div class="ctcards">${tb.map(([a, b], k) => { const done = Object.values((((x.run && x.run.t || {})[r + '_' + k]) || {}).res || {}).filter(Boolean).length;
      return `<div class="ctcardt${a === pick || b === pick ? ' me' : ''}"><div class="cth"><b>🪑 ${T('Table {0}', k + 1)}</b><span>${done >= P.bpr ? '✅' : done ? '⏳ ' + done + '/' + P.bpr : ''}</span></div>`
        + `<div class="ctp" data-ctpick="${a}"><small>${T('North-South')} · ${T('Pair {0}', a + 1)}</small>${pn(P.pairs[a])}</div>`
        + `<div class="ctp" data-ctpick="${b}"><small>${T('East-West')} · ${T('Pair {0}', b + 1)}</small>${pn(P.pairs[b])}</div>`
        + `<div class="ctb">🃏 ${T('Boards {0}', `<b>${fromOf(k)}-${fromOf(k) + P.bpr - 1}</b>`)}</div></div>`; }).join('')}</div>
    ${P.mov === 'swiss' && r0 >= 0 ? '<div class="muted">' + T('Swiss: each next round is made from the standings when every table has finished.') + '</div>' : ''}`;
}

// a player at an open evening's table who does not play: anyone at the table takes them off (✕); the robots play the seat,
// which stays theirs — they sit down again from the club and are back in the same place
window.ctKick = function (k) {
  const t = CT.tbl; if (!t || !k || k === ctMe()) return;
  const n = (t.seats || []).find(s => s && s.k === k); 
  askYes(T('Remove {0} from the table? A robot plays the seat.', (n && n.n) || k), async () => { try { await Net.Cloud.put(t.p + '/kick/' + k, Date.now()); t.kick = { ...(t.kick || {}), [k]: Date.now() }; flash('✓', 1200); tick(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 3000); } });
};
// 🏆 Team match online (from the club's card): any member starts it now — an open evening, robots in the empty seats,
// each pair's robot partner bids its player's card; then the seats to sit down
// the players and the boards (as at the club's Team match), then Start now
// a Team match: one round, every table keeps its players and plays all the boards (the same boards at every table, compared)
const ctqPlan = q => ({ bpr: q.nb, R: 1, b: q.nb, tables: Math.ceil(q.np / 4) });
window.ctQuickPick = function (club, np, nb) {
  const old = ui.ctq && ui.ctq.club === club ? ui.ctq : null;
  ui.ctq = { club, np: np || (old ? old.np : 8), nb: nb || (old ? old.nb : 12) };
  const q = ui.ctq, c = ctqPlan(q), k = (v, on, a) => `<button class="ctqkey${on ? ' on' : ''}" data-ctq="${a}">${v}</button>`;
  openOv('ctq', `<h2>🤝 ${T('Social Bridge')} · 🌐 ${T('Online')}</h2><div class="muted">${T('Played in BridgePlay, starts now; robots in the empty seats')}</div>
    <div class="grp"><span>${T('Number of tables')}</span><div class="ctqkeys k5">${[2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => k(v, q.np === v * 4, 'np|' + v * 4)).join('')}</div></div>
    <div class="grp"><span>${T('Number of boards')}</span><div class="ctqkeys k4">${[8, 12, 16, 20, 24, 28, 32, 36].map(v => k(v, q.nb === v, 'nb|' + v)).join('')}</div></div>
    <div class="ctqsum"><b>${c.tables}</b> ${T('tables')} · <b>${c.b}</b> ${T('boards')}</div>
    <div class="ctqact"><button class="btn closeb" id="oClose">${T('Close')}</button><button class="btn new" data-ctq="go">🪑 ${T('Open the tables')}</button></div>`);
};
async function ctQuickStart() {
  const q = ui.ctq; if (!q) return;
  try { await ctSession(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 3000); return; }
  const c = ctqPlan(q), at = Date.now() - 1000, id = Date.now().toString(36);
  const cl = ((ui.clubLive || []).find(c => c.club === q.club) || {});
  const info = { n: T('Social Bridge'), at, b: c.b, bpr: c.bpr, np: q.np, sc: 'both', sys: SET.sys || 'twoone', conv: [], mov: 'howell', rep: 0, watch: 1, open: true, tm: 1, lobby: 1, byk: ctMe(),
    st: 'reg', cn: String(cl.c || cl.name || q.club).slice(0, 40), by: String(myNm()).slice(0, 20), ts: Date.now() };
  try {
    await Net.Cloud.put('ot/' + encodeURIComponent(q.club) + '/' + id + '/info', info);
    const plan = ctMakePlan({ id, d: at, i: info, pairs: [] });
    if (plan) for (const [k, v] of Object.entries(plan)) await Net.Cloud.put('ot/' + encodeURIComponent(q.club) + '/' + id + '/run/' + at + '/' + k, v);
  } catch (e) { flash('❌ ' + T('Could not start') + ' (' + String(e && e.message || e).slice(0, 30) + ')', 4000); return; }
  await ctLoad(true); const x = ctFind(q.club + '|' + id);
  if (x && x.plan) ctShowOpen(q.club + '|' + id, x); else { closeOv(); flash('▶ ' + T('Started'), 2000); }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-ctq],[data-ctkick]'); if (!b) return;
  if (b.dataset.ctkick) { ctKick(b.dataset.ctkick); return; }
  const [k, v] = b.dataset.ctq.split('|'); if (k === 'go') { ctQuickStart(); return; }
  ctQuickPick(ui.ctq.club, k === 'np' ? +v : ui.ctq.np, k === 'nb' ? +v : ui.ctq.nb);
});

/* not in the members' list (the user, 2026-12-26): a button, not only a sentence — the message goes to the administrator (✉️ Messages) */
async function ctNotListed(tn) { await showSup(); const t = $('supTxt'); if (t && !t.value) { t.value = (tn ? tn + ': ' : '') + T('I am not in the club list. My name:') + ' '; t.focus(); } }

/* 🧪 Bridge Online on the database (the user, 2026-12-26: an online table froze when its owner's phone slept or its line
   was bad — the owner's phone ran the game). A trial table kept like an open club evening: ot/_bo/<id>, one table,
   32 boards, every action written once; every phone at the table replays the list and plays the robots, so the table
   goes on when any phone (the opener's too) is closed. Opened from Open tables (the administrator, for now), joined
   there (or with ?ot=_bo.<id>); deleted 6 hours after it was opened (.github/stale/close.js). The P2P table is unchanged. */
const BO = '_bo';
async function boOpen(pn) {
  if ((typeof Net !== 'undefined' && Net.st.on) || (CT.tbl && !CT.tbl.watch)) { flash(T('You are already sitting at a table: leave it first.'), 3000); return; }
  if (CT.boBusy) return; CT.boBusy = true;   // a second tap while it opens: not a second table
  try { await boOpen0(pn); } finally { CT.boBusy = false; }
}
// another real player at the table now (a heartbeat in the last 2 minutes): only then is an old table worth going back
// to (its board number goes on); alone with the robots, sitting down again starts a new table from board 1 (the user, 2026-12-27)
function boOthers(x) { const hb = (x.run && x.run.hb) || {}, me = ctMe(), now = Date.now(); return Object.entries(hb).some(([k, v]) => k !== me && +v > 0 && now - +v < 120000); }
async function boOpen0(pn) {
  try { await ctSession(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 3000); return; }
  // a trial table of mine still being played: back to it, not a new one (the user, 2026-12-26: "too many trial tables")
  await boLoad(true);
  { const old = ctList().filter(x => x.club === BO && x.plan && !(x.run && x.run.kick && +x.run.kick._all) && ctMyPair(x.plan) >= 0 && ctCurRound(x.plan, x.run && x.run.t) >= 0 && !x.i.pr && (!x.i.bo || (x.i.day === boDay() && boNextIdx(x) > boReach() && boOthers(x)))).sort((a, b) => b.d - a.d)[0];   // my Bridge Online table: only if nothing of its next boards was played elsewhere
    if (old && !pn) { ctSit(BO + '|' + old.id); return; } }
  const at = Date.now() - 1000, id = Date.now().toString(36), me = String(myNm()).slice(0, 20), day = boDay(), boff = boNextOff();
  const info = { n: T("{0}'s table", me).slice(0, 60), at, b: BO_N, bpr: BO_N, day, boff, np: 4, sc: 'imp', sys: SET.sys || 'twoone', conv: [], mov: 'howell', rep: 0, watch: 1, open: true, bo: 1, byk: ctMe(), cn: 'Bridge Online', by: me, ts: Date.now() };
  try {
    await Net.Cloud.put('ot/' + BO + '/' + id + '/info', info);
    const plan = ctMakePlan({ id, d: at, i: info, pairs: [] });
    // every Bridge Online table of the day plays the same deals (board n of the day), so the boards are compared across them
    if (plan.plan) Object.assign(plan.plan, { seed: ctSeed('bo:' + day), boff, bo: 1, ...(pn ? { pn: String(pn).slice(0, 20) } : {}) });
    for (const [k, v] of Object.entries(plan)) await Net.Cloud.put('ot/' + BO + '/' + id + '/run/' + at + '/' + k, v);
  } catch (e) { flash('❌ ' + T('Could not start') + ' (' + String(e && e.message || e).slice(0, 30) + ')', 4000); return; }
  await boLoad(true);
  await ctTakeSeat(BO + '|' + id + '|0|a|0');   // South
}
// the trial tables only (small), every 30 s at home; merged into the online tournaments' copy
// the Bridge Online tables, light (the user, 2026-12-28: "the app got slow"): the whole 'ot/_bo' (every card of every
// board of every table) was read every 12 seconds and after each board; now only what the lists need: a table's info and
// plan once, then its seats, who is here, the results and a closing
const BO_FX = {};
async function boFetch() {
  const G2 = p => Net.Cloud.get('ot/' + BO + '/' + p).catch(() => null);
  const ids = Object.keys(await Net.Cloud.get('ot/' + BO + '?shallow=true') || {}), out = {};
  await Promise.all(ids.map(async id => {
    let c = BO_FX[id]; if (!c) { const info = await G2(id + '/info'); if (!info) return; c = BO_FX[id] = { info }; }
    const i = c.info; if (!(i.bo || i.pr) || Date.now() - (+i.at || 0) > 24 * 3600e3) return;
    const r = id + '/run/' + i.at;
    if (!c.plan) c.plan = await G2(r + '/plan');
    const [seats, hb, res, kick] = await Promise.all([G2(r + '/seats'), G2(r + '/hb'), G2(r + '/t/0_0/res'), G2(r + '/kick')]);
    out[id] = { info: i, run: { [i.at]: { plan: c.plan || undefined, seats: seats || {}, hb: hb || {}, kick: kick || undefined, t: { '0_0': { res: res || {} } } } } };
  }));
  return out;
}
async function boLoad(force) {
  if (typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on) return;
  if (!force && Date.now() - (CT.boAt || 0) < 12e3) return; CT.boAt = Date.now();
  try { await Net.Cloud.uid(); const v = await boFetch(); CT.all = CT.all || {}; CT.all[BO] = v; } catch (e) {}
  try { boRescore(); } catch (e) {}
  if (document.body.classList.contains('athome') && typeof render === 'function') render();   // who is playing, under Bridge Online
}
// the trial tables someone is at now, for Open tables
function boTablesHtml() {
  const L = (CT.all || {})[BO] || {}, me = ctMe(), rows = [];
  // of my own tables only the newest (the others are left, deleted half an hour later); another's only while someone is there
  const mineIds = Object.entries(L).filter(([, t]) => t && t.info && !boShut(t) && Object.values(((t.run || {})[t.info.at] || {}).seats || {}).some(s => s && s.k === me)).sort((a, b) => b[1].info.at - a[1].info.at).map(([id]) => id);
  for (const [id, t] of Object.entries(L).sort((a, b) => ((b[1] || {}).info || {}).at - ((a[1] || {}).info || {}).at)) {
    if (mineIds.includes(id) && id !== mineIds[0]) continue;
    const i = t && t.info; if (!i || i.bo || Date.now() - (+i.at || 0) > 6 * 3600e3 || boShut(t)) continue;   // a Bridge Online table: on the home page
    const run = (t.run || {})[i.at] || {}, hb = run.hb || {}, seats = Object.entries(run.seats || {}).filter(([q, s]) => /^\d+_[ab]$/.test(q) && s && s.k).map(([, s]) => s);
    const here = seats.filter(s => Date.now() - (+hb[s.k] || 0) < 120e3);   // only who is there now: a player who left (Home) is not shown at the table (the user, 2026-12-29) if (!here.length) continue;   // nobody there: not shown
    const mine = here.some(s => s.k === me), done = Object.keys(((run.t || {})['0_0'] || {}).res || {}).length;
    const lbl = i.pr ? '📚 ' + T('practising conventions') + (prNames(i.pcl) ? ': ' + esc(prNames(i.pcl)) : '') : T('Trial: a table on the database');
    rows.push(`<div class="otour otbl op"><div><b>${i.pr ? '🔓' : '🧪'} ${esc(i.n || '')}</b><small>${lbl} · ${T('board {0}', Math.min(+i.b || 32, done + 1))}</small><small>👥 ${here.map(s => esc(s.n)).join(', ')}${here.length < 4 ? ` + ${4 - here.length} ${T('Robot')}` : ''}</small></div><div class="otb"><button class="btn gold" data-boopen="${esc(id)}">🪑 ${mine ? T('Sit down at your table') : T('Sit down')}</button>${mine && i.byk === me ? `<button class="btn closeb" data-boclose="${esc(id)}">🚪 ${T('Close the table')}</button>` : ''}</div></div>`);
  }
  const add = '';   // the trial table is opened from 👑 Admin (the user, 2026-12-26: not on the home page)
  return rows.length || add ? `<div class="otours tlist">${rows.join('')}</div>${add}` : '';
}
// closing a trial table (the user, 2026-12-26: there was no button): the administrator deletes it; anyone else leaves
// their seat to the robots (the table is deleted half an hour after the last player)
// the trial table closed by whoever opened it (the user, 2026-12-26: it did not close — deleting it needs the director's
// rights, which the phone did not have): run/<d>/kick/_all (any member may write it on an open table) → every phone at
// the table goes home ("The table was closed."), the table is no longer listed or sat at; close.js deletes it later
const boOwn = id => { const t = ((CT.all || {})[BO] || {})[id]; return !!(t && t.info && (t.info.byk === ctMe() || (typeof Net !== 'undefined' && Net.isAdmin()))); };
const boShut = t => !!(t && t.info && +((((t.run || {})[t.info.at] || {}).kick || {})._all));
async function boClose(id) {
  const at = CT.tbl && CT.tbl.key === BO + '|' + id, t = ((CT.all || {})[BO] || {})[id];
  if (at) { ctLeave(); G = typeof idleG === 'function' ? idleG() : null; save(); }
  try {
    await ctSession();
    if (t && t.info) await Net.Cloud.put('ot/' + BO + '/' + encodeURIComponent(id) + '/run/' + t.info.at + '/kick/_all', Date.now());
    if (Net.isAdmin()) await Net.Cloud.put('ot/' + BO + '/' + encodeURIComponent(id), null).catch(() => {});
    if (CT.all && CT.all[BO]) delete CT.all[BO][id];
    flash('🚪 ' + T('The table was closed.'), 2500);
  } catch (e) { flash(T('The online database could not be reached.'), 3000); }
  CT.boAt = 0; await boLoad(true).catch(() => {});
  if (at && typeof goHome === 'function') goHome(); else if (typeof render === 'function') render();
}
/* ---- 🌐 Bridge Online on the home page (the user, 2026-12-27): the trial table made everyone's.
   - the big button sits you down at once when your convention card is set (else 🃏 System first): back at your own
     table if it is still played, else a new table where your robot partner (a lady's name) plays your card;
   - 🃏 System beside it: the base system and the conventions, then on to the table;
   - under them, who is playing now; 🤝 Be the partner of a player whose partner is a robot: you take the robot's seat;
   - the table goes on (BO_N boards) until you leave it; every table of the day plays the same deals (board n of the
     day; a player's next table goes on with new ones, boff), and each board is compared with the other tables. ---- */
const BO_N = 200;
const BO_LADY = {
  tr: ['Lale', 'Sevim', 'Nermin', 'Gülay', 'Füsun'], en: ['Harriet', 'Beatrix', 'Rosalind', 'Winifred', 'Clementine'],
  no: ['Ingeborg', 'Signe', 'Tordis', 'Gudrun', 'Åsta'], sv: ['Ebba', 'Margit', 'Sigrun', 'Agda', 'Vendela'],
  de: ['Hedwig', 'Liesel', 'Gisela', 'Wiebke', 'Irmgard'], es: ['Remedios', 'Amparo', 'Consuelo', 'Begoña', 'Inmaculada'],
  fr: ['Solange', 'Ghislaine', 'Bérénice', 'Mireille', 'Apolline'], it: ['Ornella', 'Rosalba', 'Annunziata', 'Fiorella', 'Ludovica'],
  pl: ['Jadwiga', 'Bożena', 'Grażyna', 'Wiesława', 'Halina'], ru: ['Агафья', 'Евдокия', 'Василиса', 'Прасковья', 'Ульяна'],
  zh: ['婉清', '若兰', '静怡', '慧敏', '雪梅'], fi: ['Aino', 'Tyyne', 'Lempi', 'Hilkka', 'Siiri']
};
const boDay = () => new Date().toISOString().slice(0, 10);
// how far into the day's deals this player has come: this phone, and the player's other phones (SET.bo, with the cloud copy)
const boMy = () => { let v = null; try { v = JSON.parse(localStorage.getItem('bp-bo') || 'null'); } catch (e) {} const d = boDay(), a = v && v.d === d ? +v.n || 0 : 0, b = SET.bo && SET.bo.d === d ? +SET.bo.n || 0 : 0; return { d, n: Math.max(a, b) }; };
// never a deal played before (the user, 2026-12-27: "the same name must never get the same deals"): every deal of this
// player's boards (this phone's and, through the cloud, the other phones'), checked before a table is opened or joined
const BO_DC = {};
const boDealAt = (day, idx) => BO_DC[day + ':' + idx] || (BO_DC[day + ':' + idx] = E.dealKey(ctDeal({ seed: ctSeed('bo:' + day) }, idx)));
function boSeen() { const S = new Set(typeof SEEN !== 'undefined' ? SEEN : []); try { for (const h of HIST) if (h && h.deal) S.add(E.dealKey(h.deal)); } catch (e) {} return S; }
// the furthest of the day's deals this player has had (any of them in the boards played): the next table starts past it
function boMaxSeen(day) { const S = boSeen(); let m = 0; for (let i = 1; i <= 3000; i++) if (S.has(boDealAt(day, i))) m = i; return m; }
let BO_RC = null;
const boReach = () => { if (BO_RC && Date.now() - BO_RC.t < 60e3 && BO_RC.h === HIST.length && BO_RC.d === boDay()) return Math.max(BO_RC.v, boMy().n); const v = Math.max(boMy().n, boMaxSeen(boDay())); BO_RC = { t: Date.now(), h: HIST.length, d: boDay(), v }; return v; };
// a table's next board in the day's deals
const boNextIdx = x => { const i = x.info || x.i || {}, run = x.run && x.run.t ? x.run : ((x.run || {})[i.at] || {}), b = Object.keys(((run.t || {})['0_0'] || {}).res || {}).length + 1; return boOffAt({ boff: +i.boff || 0, bj: boBj(run.seats) }, b) + b; };
function boNextOff() { return Math.ceil(boReach() / 16) * 16; }   // a multiple of 16: the dealer and vulnerability stay the board's
// may this player join that table: its next board is past every deal of the day this player has had
function boCanJoin(t) { const b = t.n + 1, nx = boOffAt({ boff: +t.i.boff || 0, bj: boBj(t.run && t.run.seats) }, b) + b; return t.i.day === boDay() && nx > boReach(); }
// may sit down at all: the table of today (a board seen already: the table jumps on, ctTakeSeat)
const boCanSit = t => t.i.day === boDay();
// the tables with somebody at them now: seats, who is there (2 minutes' heartbeat)
function boLive() {
  const L = (CT.all || {})[BO] || {}, me = ctMe(), out = [];
  for (const [id, t] of Object.entries(L)) {
    const i = t && t.info; if (!i || !i.bo || boShut(t) || Date.now() - (+i.at || 0) > 24 * 3600e3) continue;
    const run = (t.run || {})[i.at] || {}, hb = run.hb || {}, seats = run.seats || {};
    const here = k => { const v = seats[k]; return v && v.k && (v.k === me || Date.now() - (+hb[v.k] || 0) < 120e3) ? v : null; };
    const H = ['0_a', '0_b', '1_a', '1_b'].map(k => ({ k, v: here(k) }));
    if (!H.some(z => z.v && z.v.k !== me) && !H.some(z => z.v && z.v.k === me && Date.now() - (+hb[me] || 0) < 120e3)) continue;
    out.push({ id, i, run, H, n: Object.keys(((run.t || {})['0_0'] || {}).res || {}).length, mine: H.some(z => z.v && z.v.k === me) });
  }
  return out.sort((a, b) => a.i.at - b.i.at);
}
const boPartnerOf = k => ({ '0_a': '0_b', '0_b': '0_a', '1_a': '1_b', '1_b': '1_a' })[k];
const boCardSet = () => !!(SET.boCard || SET.cardTs);
// the robots' partners looking for a game (the user, 2026-12-27): ladies' names of the screen's language, three at a time
// (a few change every 10 minutes); 🤝 Be the partner: a table at once, she sits North and plays your card
// three of them, each from another language of the app (the screen's language first), so the room looks international
// (the user, 2026-12-27); a few change every 10 minutes
function boLadies() {
  const k = Math.floor(Date.now() / 600e3), my = BO_LADY[SET.lang] ? SET.lang : 'en', other = Object.keys(BO_LADY).filter(l => l !== my);
  const langs = [my, other[k % other.length], other[(k + 5) % other.length]];
  return langs.map((l, i) => { const B = BO_LADY[l]; return B[(k + i * 2) % B.length]; });
}
// a face for each lady (the user, 2026-12-28: an emoji, not a computer), the same face for the same name
function boFace(n) { const F = ['👩🏻', '👱🏻\u200d♀️', '👩🏼', '👩🏽', '👩🏻\u200d🦰', '👩🏾', '👵🏻', '👩🏼\u200d🦱']; let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return F[h % F.length]; }
function boHomeHtml() {
  // my own table with no other player in it is not listed (the user, 2026-12-28): Bridge Online opens a table again
  const live = boLive().filter(t => !t.mine || t.H.some(z => z.v && z.v.k !== ctMe())), ppl = live.reduce((n, t) => n + t.H.filter(z => z.v).length, 0);
  // only the players' names and one 🪑 Sit down (the user, 2026-12-28: no robot names); the seat: a player's partner first, else an opponent's
  const rows = live.map((t, j) => {
    const me = ctMe(), can = !t.mine && boCanSit(t), free = t.H.filter(z => !z.v);
    const seat = free.find(z => t.H.find(y => y.k === boPartnerOf(z.k)).v) || free[0];
    const names = t.H.filter(z => z.v).map(z => `<b class="bonm${z.v.k === me ? ' me' : ''}">${esc(z.v.n)}</b>`).join('');
    const btn = t.mine ? (t.H.some(z => z.v && z.v.k !== me) ? `<button class="btn" data-boback="${esc(t.id)}">‹ ${T('Back to your table')}</button>` : '')
      : seat ? `<button class="btn gold" ${can ? `data-boseat="${esc(t.id + '|' + seat.k)}"` : 'data-bono="1"'}>🪑 ${T('Sit down')}</button>` : '';
    return `<div class="bopl botbl"><span>🪑 ${j + 1} <small>· ${T('board {0}', t.n + 1)}</small></span><span class="bonms">${names}</span>${btn}</div>`;
  }).join('');
  const mine = live.some(t => t.mine);
  const used = new Set(live.flatMap(t => { const pl = t.run && t.run.plan; return pl ? [pl.pn, ...t.H.filter(z => !z.v).map(z => ctBotNm(pl, +z.k[0], z.k[2] === 'b'))] : []; }).filter(Boolean));
  const lad = mine ? '' : boLadies().filter(n => !used.has(n)).map(n => `<div class="bopl"><span>${boFace(n)} <b>${esc(n)}</b></span><button class="btn gold" data-bolady="${esc(n)}">▶ ${T('Play')}</button></div>`).join('');
  return `<button class="h2tile h2online" type="button" data-bojoin="1"><span class="h2ti" aria-hidden="true">🌐</span><span class="h2ot"><b>${T('Bridge Online')}</b><small>▶ ${T('Sit down now')}</small></span></button>`
    + `<div class="boplay">${rows ? `<div class="boh">🟢 ${T('Playing now')}: ${ppl}</div>${rows}` : ''}${lad}</div>`;
}
// 🃏 System: the base system and its conventions; on to the table (or to the seat chosen) when it is set
function boSysPick(then) {
  if (then !== undefined) CT.boThen = then;
  const conv = E.CONVS.map(c => `<label class="cvrow"><input type="checkbox" data-conv="${c.k}" ${SET.conv[c.k] ? 'checked' : ''}><span><b>${c.n}</b><small>${symText(c.d)}</small></span></label>`).join('');
  openOv('bosys', `<h2>🃏 ${T('System and conventions')}</h2>
    <div class="muted">${T('Your robot partner plays this card, and the others read your calls with it.')}</div>
    <div class="grp"><span>${T('Base system')}</span><div class="seg bosysseg">${RT_KEYS.map(k => `<button data-bosysk="${k}" class="${SET.sys === k ? 'on' : ''}">${esc(RT_SHORT[k] || rtSysName(k))}</button>`).join('')}</div></div>
    <div class="grp"><span>${T('Conventions')}</span>${conv}</div>
    <div class="row2"><button class="btn new bogo" data-bogo="1">▶ ${T('Continue: sit down')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
function boBusy() { if ((typeof Net !== 'undefined' && Net.st.on) || (CT.tbl && !CT.tbl.watch && CT.tbl.key.split('|')[0] !== BO)) { flash(T('You are already sitting at a table: leave it first.'), 3000); return true; } return false; }
async function boJoin(pn) {
  if (boBusy()) return;
  if (!boCardSet()) { boSysPick(pn ? 'l:' + pn : 'join'); return; }   // the convention card first, once
  boOpen(pn);   // back to my table still being played (or a new one with the lady chosen as partner)
}
// 🤝 Be the partner (the user, 2026-12-27): the pair plays the card of the player sitting there: it is shown first
// ("I'll play your convention card"); a player there with no card of their own: this player's card, chosen first
function boPartnerAsk(v) {
  if (boBusy()) return;
  const [id, k] = v.split('|'), t = boLive().find(z => z.id === id), host = t && t.H.find(z => z.k === boPartnerOf(k));
  if (!boCardSet()) { boSysPick('q:' + v); return; }   // your system and convention card first
  const hv = host && host.v; if (!hv) { boPartner(v); return; }
  if (typeof hv.sys !== 'string') { if (!boCardSet()) { boSysPick('p:' + v); return; } boPartner(v); return; }
  const on = (Array.isArray(hv.conv) ? hv.conv : []).map(c => (E.CONVS.find(y => y.k === c) || {}).n).filter(Boolean);
  openOv('bopart', `<h2>🤝 ${T('Partner of {0}', esc(hv.n))}</h2>
    <div class="okmsg" style="font-size:18px">🃏 ${T("I'll play your convention card")}, ${esc(hv.n)}!</div>
    <div class="grp"><span>${T('Base system')}</span><b>${esc(rtSysName(E.sysOf(hv.sys).k))}</b></div>
    ${on.length ? `<div class="grp"><span>${T('Conventions')}</span><div class="muted">${on.map(esc).join(' · ')}</div></div>` : ''}
    <div class="row2"><button class="btn new bogo" data-bopartgo="${esc(v)}">🪑 ${T('Sit down')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
async function boPartner(v, opp) {
  if (boBusy()) return;
  if (!boCardSet()) { boSysPick((opp ? 'o:' : 'p:') + v); return; }
  const [id, k] = v.split('|'), m = /^(\d)_([ab])$/.exec(k); if (!m) return;
  try { await ctSession(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 3000); return; }
  await boLoad(true);
  if (!ctFind(BO + '|' + id)) { flash(T('The online database could not be reached.'), 3000); return; }
  { const L = boLive().find(z => z.id === id); if (L && !boCanSit(L)) { flash(T('You have already played the boards of this table: go on at your own table.'), 4000); return; } }
  await ctTakeSeat(BO + '|' + id + '|' + m[1] + '|' + m[2] + '|0');
  if (opp) return;
  // the partner is told on the table's chat
  setTimeout(() => { const t = CT.tbl; if (t && t.id === id && typeof ctChPost === 'function') ctChPost(ctChTbl(t), { t: T("I'll play your convention card") + ' 🙂' }).then(() => ctChLoad()).catch(() => {}); }, 2500);
}
// a board finished: my count of the day (the next table goes on with new boards), and the other tables' result
function boBoardDone(t, e) {
  const off = boOffAt(t.plan, +e.board || 0), key = off + (+e.board || 0), my = boMy();
  if (key > my.n) { my.n = key; try { localStorage.setItem('bp-bo', JSON.stringify(my)); } catch (x) {} SET.bo = { d: my.d, n: key }; Store.saveSettings(SET); save(); if (typeof Net !== 'undefined' && Net.cloudSync) setTimeout(() => Net.cloudSync(), 3000); }
  try { if (G && G.deal && typeof SEEN !== 'undefined') { SEEN.add(E.dealKey(G.deal)); saveSeen(); } } catch (x) {}
  CT.boE = e; setTimeout(() => boScore(e.board), 2500);
}
// the double-dummy best score of a deal (North-South, no sacrifices), kept per board of the day
let BO_PAR = (() => { try { return JSON.parse(localStorage.getItem('bp-bo-par') || '{}') || {}; } catch (e) { return {}; } })();
// worked out in a worker (the page stays smooth): the double-dummy table, then the best contract's score
function boParTab(deal) {
  return new Promise(res => { let w = null, done = false; const end = v => { if (done) return; done = true; try { w && w.terminate(); } catch (e) {} res(v); };
    try { w = Field.mk(); } catch (e) {}
    if (!w) { try { res([0, 1, 2, 3].map(d => [0, 1, 2, 3, 4].map(st => E.ddContract(deal, { level: 1, strain: st, decl: d, dbl: 0 })))); } catch (e) { res(null); } return; }
    w.onmessage = ev => { const m = ev.data; if (m && m.type === 'ddtable') end(m.t); else if (m && m.type === 'error') end(null); };
    w.onerror = () => end(null); setTimeout(() => end(null), 60000);
    w.postMessage({ type: 'ddtable', id: 'bopar', deal }); });
}
async function boPar(day, idx, bn, deal) {
  const k = day + ':' + idx; if (BO_PAR[k] != null) return BO_PAR[k];
  const tab = await boParTab(deal); if (!tab) return null;
  const top = [0, 0];
  for (let d = 0; d < 4; d++) for (let st = 0; st < 5; st++) { const tr = tab[d][st]; if (!(tr >= 7)) continue;
    for (let l = 1; l <= tr - 6; l++) { const sc = E.scoreOf(l, st, 0, E.vulOf(bn, d), tr), sd = E.sideOf(d); if (sc > top[sd]) top[sd] = sc; } }
  const v = top[0] >= top[1] ? top[0] : -top[1];
  BO_PAR[k] = v; const ks = Object.keys(BO_PAR); if (ks.length > 600) for (const x of ks.slice(0, ks.length - 600)) delete BO_PAR[x];
  try { localStorage.setItem('bp-bo-par', JSON.stringify(BO_PAR)); } catch (e) {}
  return v;
}
// the day's tables' North-South scores, by the board's place in the day's deals
function boByIdx(L, day) {
  const by = {};
  for (const [id, x] of Object.entries(L || {})) {
    const i = x && x.info; if (!i || !i.bo || i.day !== day) continue;
    const res = ((((x.run || {})[i.at] || {}).t || {})['0_0'] || {}).res || {};
    const pp = boPlanOf(x);
    for (const [b, v] of Object.entries(res)) if (v && !v.to && v.ns != null) { const ix = boOffAt(pp, +b) + +b; (by[ix] || (by[ix] = [])).push({ id, ns: +v.ns || 0 }); }
  }
  return by;
}
const boAvgImp = (ns, o, sg) => sg * E.imps(ns - Math.round(o.reduce((s, z) => s + z.ns, 0) / o.length / 10) * 10);
// a board scored: against the other tables of the day that played it; when none has yet, against double dummy (the
// best contract with all hands open) — changed to the other tables later when they play it (boRescore) (the user, 2026-12-27)
async function boScore(bn) {
  const t = CT.tbl; if (!t || t.watch) return;
  CT.boAt = 0; await boLoad(true).catch(() => {});
  const L = (CT.all || {})[BO] || {}, me = L[t.id] && L[t.id].info; if (!me) return;
  const by = boByIdx(L, me.day), offB = q => boOffAt(boPlanOf(L[t.id]), +q);
  const sg = t.seat % 2 === 0 ? 1 : -1, mine = (((((L[t.id].run || {})[me.at] || {}).t || {})['0_0'] || {}).res) || {};
  let imp = 0, n = 0, last = null, lastN = 0, mpS = 0, mpN = 0;
  for (const [b, v] of Object.entries(mine)) {
    if (!v || v.ns == null || v.to) continue; const o = (by[(offB(b) + +b)] || []).filter(z => z.id !== t.id);
    let q;
    let bm = null; if (o.length) { q = boAvgImp(+v.ns || 0, o, sg); bm = o.reduce((a, z) => a + (sg * (+v.ns || 0) > sg * z.ns ? 2 : sg * (+v.ns || 0) === sg * z.ns ? 1 : 0), 0) / (2 * o.length) * 100; mpS += bm; mpN++; }
    else { if (+b !== +bn && BO_PAR[me.day + ':' + ((offB(b) + +b))] == null) continue; const par = await boPar(me.day, (offB(b) + +b), +b, ctDeal(t.plan, +b)); if (par == null) continue; q = sg * E.imps((+v.ns || 0) - par); }
    imp += q; n++;
    if (+b === +bn) { last = { imp: q, dd: !o.length, mp: bm }; lastN = o.length; }
  }
  CT.sc = { pct: mpN ? mpS / mpN : 0, mpn: mpN, imp, n, last };
  // the player's card (rating, the master card): a Bridge Online board counts as an online board, with this score
  const e = CT.boE; if (bn && e && +e.board === +bn) { CT.boE = null; e.kind = 'o'; e.tn = T('Bridge Online');
    if (last) { e.boimp = last.imp; e.bon = lastN; e.bodd = !!last.dd; e.imp = last.imp; e.bo = { d: me.day, i: (offB(bn) + +bn), ns: +((mine[bn] || {}).ns) || 0, sg, t: t.id }; }
    try { Store.saveRec(e); save(); if (typeof scheduleSync === 'function') scheduleSync(); } catch (x) {} }
  if (bn && last && !last.dd) flash(`🌐 ${T('{0} other tables played this board today', lastN)} · ${last.imp > 0 ? '+' : ''}${last.imp} IMP`, 6000);
  else if (bn && last) flash(`🌐 ${T('No other table yet: scored against double dummy')} · ${last.imp > 0 ? '+' : ''}${last.imp} IMP`, 6000);
  if (G && G.ct) render();
}
// Bridge Online, the Tournament box (the user, 2026-12-27): every board I played at this table, with my score, the IMP
// and MP against the other tables of the day (or double dummy while none has); tap a board → the four hands, what
// the others played (their names, contract, score) and the double dummy. A passed-out board opens too.
async function boMineOpen(open) {
  const t = CT.tbl; if (!t) return;
  if (open == null) { CT.boAt = 0; await boLoad(true).catch(() => {}); }
  const L = (CT.all || {})[BO] || {}, me = L[t.id] && L[t.id].info; if (!me) return;
  const by = boByIdx(L, me.day), offB = q => boOffAt(boPlanOf(L[t.id]), +q), sg = t.seat % 2 === 0 ? 1 : -1;
  const mine = (((((L[t.id].run || {})[me.at] || {}).t || {})['0_0'] || {}).res) || {};
  const who = id => { const x = L[id], H = []; const S = (((x && x.run || {})[x && x.info && x.info.at] || {}).seats) || {};
    for (const k of ['0_a', '0_b', '1_a', '1_b']) if (S[k] && S[k].n) H.push(esc(S[k].n)); return H.join(', ') || '—'; };
  const rows = []; let ti = 0, tm = 0, nm = 0;
  for (const b of Object.keys(mine).map(Number).sort((a, c) => a - c)) {
    const v = mine[b]; if (!v || v.ns == null) continue;
    const o = (by[(offB(b) + b)] || []).filter(z => z.id !== t.id), my = sg * (+v.ns || 0);
    let imp = null, mp = null, dd = false;
    if (o.length) { imp = boAvgImp(+v.ns || 0, o, sg); mp = o.reduce((s, z) => s + (sg * (+v.ns || 0) > sg * z.ns ? 2 : sg * (+v.ns || 0) === sg * z.ns ? 1 : 0), 0) / (2 * o.length) * 100; tm += mp; nm++; }
    else { const k = me.day + ':' + ((offB(b) + b)); if (BO_PAR[k] != null) { imp = sg * E.imps((+v.ns || 0) - BO_PAR[k]); dd = true; } }
    if (imp != null) ti += imp;
    const ov = (L[t.id].run[me.at].t['0_0'] || {}).res || {}, oth = o.map(z => { const x = L[z.id], r = ((((x.run || {})[x.info.at] || {}).t || {})['0_0'] || {}).res || {}, w = Object.entries(r).find(([bb]) => boOffAt(boPlanOf(x), +bb) + +bb === (offB(b) + b));
      return { n: who(z.id), v: w && w[1], ns: z.ns }; });
    rows.push({ b, v, my, imp, mp, dd, oth });
  }
  const sel = open != null ? +open : CT.boOpenB;
  CT.boOpenB = sel;
  const body = rows.length ? `<div class="ctmine">IMP <b>${fmtSigned(ti)}</b>${nm ? ` · MP <b>${(tm / nm).toFixed(1)}%</b>` : ''} · ${rows.length} ${T('boards')}</div>
    <table class="res bomine"><thead><tr><th>${T('Board')}</th><th>${T('Contract')}</th><th>${T('Score')}</th><th>MP %</th><th>IMP</th></tr></thead><tbody>${rows.map(r => `
      <tr class="bor${r.b === sel ? ' on' : ''}" data-bomb="${r.b}"><td><b>${r.b}</b> ${r.b === sel ? '▾' : '▸'}</td><td>${ctCon(r.v)}${r.v.tr != null && !r.v.pass ? '<br><small>' + T('{0} tricks', r.v.tr) + '</small>' : ''}</td><td><b class="${r.my > 0 ? 'pos' : r.my < 0 ? 'neg' : ''}">${fmtSigned(r.my)}</b></td><td>${r.mp != null ? Math.round(r.mp) + '%' : '—'}</td><td>${r.imp != null ? `<b>${fmtSigned(r.imp)}</b>${r.dd ? '<br><small>DD</small>' : `<br><small>${r.oth.length} ${T('tables')}</small>`}` : '⏳'}</td></tr>
      ${r.b === sel ? `<tr class="bodet"><td colspan="5">${r.oth.length ? `<div class="boh">🌐 ${T('{0} other tables played this board today', r.oth.length)}</div><table class="res"><tbody>${r.oth.map(z => { const m = sg * z.ns, d = r.my - m; return `<tr><td>${z.n}</td><td>${z.v ? ctCon(z.v) + (z.v.tr != null && !z.v.pass ? ' · ' + T('{0} tricks', z.v.tr) : '') : ''}</td><td><b>${fmtSigned(m)}</b></td><td>${fmtSigned(E.imps(d))} IMP</td></tr>`; }).join('')}</tbody></table>` : `<div class="muted">🌐 ${T('No other table yet: scored against double dummy')}</div>`}
        <div id="bodd${r.b}">⏳</div></td></tr>` : ''}`).join('')}</tbody></table>` : `<div class="muted">${T('No results yet.')}</div>`;
  openOv('ctres', `<h2>📊 ${T('Bridge Online')}</h2><div class="muted">${esc(ctWhen(me.at || Date.now()))}</div>${body}<div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  if (sel && rows.some(r => r.b === sel)) setTimeout(() => { const el = $('bodd' + sel); if (el) el.innerHTML = ctDDHtml(t.plan, sel); }, 40);
}
document.addEventListener('click', ev => {
  const r = ev.target.closest && ev.target.closest('[data-bomb]'); if (!r) return;
  const b = +r.dataset.bomb; boMineOpen(CT.boOpenB === b ? 0 : b);
});
// later: a board scored against double dummy (or against fewer tables) takes the other tables' results when they come
function boRescore() {
  if (typeof HIST === 'undefined') return;
  const L = (CT.all || {})[BO] || {}, byD = {}; let ch = 0;
  for (const e of HIST) {
    const q = e && e.bo; if (!q || !q.d || Date.now() - Date.parse(q.d) > 3 * 864e5) continue;
    const by = byD[q.d] || (byD[q.d] = boByIdx(L, q.d)), o = (by[q.i] || []).filter(z => z.id !== q.t);
    if (!o.length || o.length <= (e.bon || 0)) continue;
    e.imp = e.boimp = boAvgImp(q.ns, o, q.sg); e.bon = o.length; e.bodd = false; ch++;
    try { Store.saveRec(e); } catch (x) {}
  }
  if (ch) { try { save(); if (typeof scheduleSync === 'function') scheduleSync(); } catch (x) {} }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-bojoin],[data-bosys],[data-bosysk],[data-bogo],[data-bopart],[data-bopartgo],[data-boback],[data-bolady],[data-boopp],[data-boseat],[data-bono]'); if (!b) return;
  if (b.dataset.bono) { flash(T('You already played the next board of this table today: open Bridge Online, the deals go on from where you are.'), 4500); return; }
  if (b.dataset.bojoin) { boJoin(); return; }
  if (b.dataset.bolady) { boJoin(b.dataset.bolady); return; }
  if (b.dataset.bosys) { boSysPick(null); return; }
  if (b.dataset.bosysk) { setSys(b.dataset.bosysk); Store.saveSettings(SET); save(); boSysPick(); return; }
  if (b.dataset.bopart) { boPartnerAsk(b.dataset.bopart); return; }
  if (b.dataset.boopp) { boPartner(b.dataset.boopp, true); return; }
  if (b.dataset.boseat) { const [id, k] = b.dataset.boseat.split('|'), t = boLive().find(z => z.id === id), h = t && t.H.find(z => z.k === boPartnerOf(k)); if (h && h.v) boPartnerAsk(b.dataset.boseat); else boPartner(b.dataset.boseat, true); return; }
  if (b.dataset.bopartgo) { closeOv(); SET.boCard = SET.boCard || Date.now(); boPartner(b.dataset.bopartgo); return; }
  if (b.dataset.boback) { boJoin(); return; }   // back to my table (when none of its next boards was played elsewhere), else a new one
  if (b.dataset.bogo) { SET.boCard = Date.now(); Store.saveSettings(SET); save(); closeOv(); const th = CT.boThen; CT.boThen = null;
    if (th && th.startsWith('o:')) boPartner(th.slice(2), true); else if (th && th.startsWith('p:')) boPartner(th.slice(2)); else if (th && th.startsWith('q:')) boPartnerAsk(th.slice(2)); else if (th && th.startsWith('l:')) boJoin(th.slice(2)); else boJoin(); }
});
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-boopen],[data-bonew],[data-boclose]'); if (!b) return;
  if (b.dataset.bonew) { boOpen(); return; }
  if (b.dataset.boclose) { ui.menu = false; askYes(T('Close the table') + '?', () => boClose(b.dataset.boclose)); return; }
  const key = BO + '|' + b.dataset.boopen;
  boLoad(true).then(() => { if (ctFind(key)) ctShow(key); else flash(T('The online database could not be reached.'), 3000); });
});
setInterval(() => { if (document.body.classList.contains('athome') && !document.hidden) boLoad(); }, 15e3);

/* ---- a convention-practice table on the database (the user, 2026-12-28: Umut sat at Goofy's table, Goofy's phone went
   quiet and the table froze — the old online table is run by its owner's phone). Sitting down at a player who practises
   conventions now opens a table like Bridge Online's (ot/_bo/<id>, info.pr): every call and card written once, every
   phone at the table plays on. The guest writes the table's info (inv = the practising player); the practising player's
   app sees it within seconds (prWatch), deals the first boards for its conventions (freshDeal, plan.deals; later
   boards from the seed), writes the plan and sits South; the guest then sits (partner North, opponent East). ---- */
const PR_N = 12, PR = { seen: new Set(), busy: false };
const prNames = pcl => String(pcl || '').split(',').filter(k => typeof pracKnown === 'function' && pracKnown(k)).map(pracName).join(', ');
function prPbn(deal) { const R = '23456789TJQKA'; return 'N:' + deal.map(h => [3, 2, 1, 0].map(su => h.filter(c => Math.floor(c / 13) === su).sort((a, b) => b - a).map(c => R[c % 13]).join('')).join('.')).join(' '); }
function prSitAsk(host) {
  if (boBusy()) return;
  openOv('net', `<h2>🪑 ${T('Sit down')} · ${esc(host)}</h2><div class="row2"><button class="btn gold" data-prgo="${esc(host)}|p">🤝 ${T('Partner')}</button><button class="btn" data-prgo="${esc(host)}|o">⚔️ ${T('Opponent')}</button></div><div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
async function prInvite(host, w, pcl) {
  if (boBusy() || PR.busy) return;
  try { await ctSession(); } catch (e) { flash(T('Could not send — sign in with your name and PIN first.'), 3000); return; }
  PR.busy = true;
  const at = Date.now() - 1000, id = 'p' + Date.now().toString(36), me = String(myNm()).slice(0, 20);
  const info = { n: T("{0}'s table", String(host).slice(0, 20)).slice(0, 60), at, b: 200, bpr: 200, day: boDay(), np: 4, sc: 'imp', sys: 'twoone', conv: [], mov: 'howell', rep: 0, watch: 1, open: true, pr: 1, pcl: String(pcl || '').slice(0, 300), inv: Net.ruleKey(host), invn: String(host).slice(0, 20), byk: ctMe(), cn: 'Bridge Online', by: me, ts: Date.now() };
  const base = 'ot/' + BO + '/' + id;
  try { await Net.Cloud.put(base + '/info', info); } catch (e) { PR.busy = false; flash(T('The online database could not be reached.'), 3000); return; }
  PR.cancel = false;
  openOv('net', `<h2>🪑 ${esc(host)}</h2><div class="okmsg">⏳ ${T('{0} has been told: the table opens in a moment…', esc(host))}</div><div class="row2"><button class="btn" data-prno="1">${T('Cancel')}</button></div>`);
  let ok = false;
  for (let i = 0; i < 40 && !PR.cancel; i++) {   // the practising player's seat: their app has made the table
    await new Promise(r => setTimeout(r, 1500));
    const s = await Net.Cloud.get(base + '/run/' + at + '/seats/0_a').catch(() => null);
    if (s && s.k) { ok = true; break; }
  }
  PR.busy = false;
  if (!ok) {
    Net.Cloud.put(base + '/run/' + at + '/kick/_all', Date.now()).catch(() => {});
    if (!PR.cancel) { closeOv(); flash(T('{0} did not answer. Play on Bridge Online meanwhile.', host), 5000); }
    return;
  }
  closeOv(); CT.boAt = 0; await boLoad(true);
  await ctTakeSeat(BO + '|' + id + '|' + (w === 'o' ? '1|a' : '0|b') + '|0');
}
// the practising player: is someone opening a table for me? (every 6 s while practising, not at a table)
async function prWatch() {
  if (PR.busy || document.hidden || typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on || Net.st.on || (CT.tbl && !CT.tbl.watch)) return;
  if (typeof pracList !== 'function' || !pracList().length || !myNm()) return;
  const ids = Object.keys(await Net.Cloud.get('ot/' + BO + '?shallow=true').catch(() => null) || {}).filter(id => id[0] === 'p' && !PR.seen.has(id));
  for (const id of ids) {
    PR.seen.add(id);
    const i = await Net.Cloud.get('ot/' + BO + '/' + id + '/info').catch(() => null);
    if (!i || !i.pr || i.inv !== ctMe() || Date.now() - (+i.at || 0) > 60e3) continue;
    const k = await Net.Cloud.get('ot/' + BO + '/' + id + '/run/' + i.at + '/kick/_all').catch(() => null); if (k) continue;
    await prAccept(id, i); return;
  }
}
async function prAccept(id, info) {
  PR.busy = true;
  try {
    await ctSession();
    closeOv(); flash('🪑 ' + T('{0} is sitting down at your table…', info.by || ''), 4000);
    G = idleG(); save(); if (typeof render === 'function') render();
    const deals = [], t0 = Date.now();
    for (let b = 1; b <= PR_N && Date.now() - t0 < 20e3; b++) {
      flash('🃏 ' + T('Dealing the boards for your conventions: {0}/{1}', b, PR_N), 3000);
      await new Promise(r => setTimeout(r, 30));
      try { deals.push(prPbn(freshDeal(dealerOf(b)))); } catch (e) { break; }
    }
    const i2 = { ...info, sys: SET.sys || 'twoone', deals }, R = 'ot/' + BO + '/' + id + '/run/' + info.at;
    const plan = ctMakePlan({ id, d: info.at, i: i2, pairs: [] });
    for (const [k, v] of Object.entries(plan)) await Net.Cloud.put(R + '/' + k, v);
    await Net.Cloud.put(R + '/hb/' + Net.fbKey(myNm()), Date.now());
    await Net.Cloud.put(R + '/seats/0_a', { n: String(myNm()).slice(0, 20), k: ctMe(), ts: Date.now(), sys: SET.sys || 'twoone', conv: Object.keys(SET.conv || {}).filter(c => SET.conv[c]) });
    for (let n = 0; n < 20; n++) {   // the guest sits down: then the game starts (the robots do not take the guest's first call)
      const S = await Net.Cloud.get(R + '/seats').catch(() => null) || {};
      if (Object.values(S).some(s => s && s.k === info.byk)) break;
      await new Promise(r => setTimeout(r, 1500));
    }
    CT.boAt = 0; await boLoad(true);
    ctSit(BO + '|' + id);
  } catch (e) { flash(T('The online database could not be reached.'), 3000); }
  finally { PR.busy = false; }
}
/* the practising player's own table on the database from the start (the user, 2026-12-28: Goofy practised with robots,
   the table lived on Goofy's phone, the phone went quiet and nobody could sit down): ▶ Start opens it (South, three
   robots), others see it in Open tables and sit down at once (a robot's seat), no answer from this phone needed. The
   first boards are dealt for the conventions before it opens; later ones while a board's result is shown (prTopUp), in
   seats/_dl (the plan cannot be written again); a board with no deal there comes from the seed. Back to it while it is
   played; no network or no sign-in: the robots on this phone, as before. */
async function prOpen() {
  if (typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on || !myNm() || (CT.tbl && !CT.tbl.watch) || PR.busy || !navigator.onLine) return false;
  PR.busy = true;
  try {
    await ctSession();
    const pcl = pracList().join(','), me = String(myNm()).slice(0, 20);
    await boLoad(true);
    const old = ctList().filter(x => x.club === BO && x.i.pr && x.i.inv === ctMe() && x.i.pcl === pcl && x.i.day === boDay() && x.plan && !(x.run && x.run.kick && +x.run.kick._all) && ctMyPair(x.plan) >= 0).sort((a, b) => b.d - a.d)[0];
    if (old) { PR.busy = false; await ctSit(BO + '|' + old.id); return true; }
    const at = Date.now() - 1000, id = 'p' + Date.now().toString(36);
    const info = { n: T("{0}'s table", me).slice(0, 60), at, b: 200, bpr: 200, day: boDay(), np: 4, sc: 'imp', sys: SET.sys || 'twoone', conv: [], mov: 'howell', rep: 0, watch: 1, open: true, pr: 1, pcl: pcl.slice(0, 300), inv: ctMe(), invn: me, byk: ctMe(), cn: 'Bridge Online', by: me, ts: Date.now() };
    G = idleG(); save(); if (typeof render === 'function') render();
    const deals = [], t0 = Date.now();
    for (let b = 1; b <= 3 && (b === 1 || Date.now() - t0 < 6e3); b++) {
      flash('🃏 ' + T('Dealing the boards for your conventions: {0}/{1}', b, 3), 3000);
      await new Promise(r => setTimeout(r, 30));
      try { deals.push(prPbn(freshDeal(dealerOf(b)))); } catch (e) { break; }
    }
    const base = 'ot/' + BO + '/' + id, R = base + '/run/' + at;
    await Net.Cloud.put(base + '/info', info);
    const plan = ctMakePlan({ id, d: at, i: { ...info, deals }, pairs: [] });
    for (const [k, v] of Object.entries(plan)) await Net.Cloud.put(R + '/' + k, v);
    await Net.Cloud.put(R + '/hb/' + Net.fbKey(myNm()), Date.now());
    await Net.Cloud.put(R + '/seats/0_a', { n: me, k: ctMe(), ts: Date.now(), sys: SET.sys || 'twoone', conv: Object.keys(SET.conv || {}).filter(c => SET.conv[c]) });
    CT.boAt = 0; await boLoad(true);
    PR.busy = false;
    await ctSit(BO + '|' + id);
    return !!CT.tbl;
  } catch (e) { return false; }
  finally { PR.busy = false; }
}
// the practising player's app deals the next boards ahead (while a result is shown, or when the table is close behind)
async function prTopUp(t) {
  if (!t || t.watch || PR.top || !G || !G.ct || CT.tbl !== t) return;
  const x = ctFind(t.key); if (!x || !x.i || !x.i.pr || x.i.inv !== ctMe() || !t.plan0 || !Array.isArray(t.plan0.deals)) return;
  const have = (t.plan.deals || []).filter(Boolean).length, cur = t.boards[G.ct.i] || 1, want = Math.min(t.boards.length, cur + 4);
  if (have >= want || (G.phase !== 'done' && have > cur + 1)) return;
  const prev = (t.se || {})._dl, o = t.plan0.deals.length, d = prev && prev.k === ctMe() && +prev.o === o && Array.isArray(prev.d) ? prev.d.slice() : [];
  if (o + d.length >= 200) return;
  PR.top = true;
  try {
    const keep = SET.practice; d.push(prPbn(freshDeal(dealerOf(o + d.length + 1)))); SET.practice = keep;
    await Net.Cloud.put(t.p + '/seats/_dl', { n: 'deals', k: ctMe(), ts: Date.now(), o, d });
    t.se = { ...(t.se || {}), _dl: { n: 'deals', k: ctMe(), ts: Date.now(), o, d } };
    t.plan = ctFill(ctSeatsApply(t.plan0, t.se), null);
  } finally { PR.top = false; }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-prsit],[data-prgo],[data-prno]'); if (!b) return;
  if (b.dataset.prsit) { PR.pcl = b.dataset.prpcl || ''; prSitAsk(b.dataset.prsit); return; }
  if (b.dataset.prgo) { const [h, w] = b.dataset.prgo.split('|'); closeOv(); prInvite(h, w, PR.pcl); return; }
  if (b.dataset.prno) { PR.cancel = true; closeOv(); }
});
setInterval(() => { prWatch().catch(() => {}); }, 6e3);

setTimeout(() => boLoad(true), 4000);

/* ---- talking during an online tournament (the user, 2026-12-26: "for the tournament's health"). With no change to the
   database rules, on the relay lines (rl/room-98/<line>: a line is read only by whoever knows its name):
   - the table's chat: free writing (and a few set phrases) for everyone at the table, all the time; private messages stay
     closed at every tournament table (ctNoTalk; the lobby's public chat stays open, the administrator can always be written to);
   - 🧑‍⚖️ Call the TD: a reason, to the tournament's line (the TD's BridgePlay hears it, ctTdWatch) and to the
     administrator's ✉️ Messages (with the phone notification);
   - 📣 the TD's announcement to every table: run/<d>/ann (only the TD may write there), read by every phone at a table
     (ctBeat), shown on top of the table. ---- */
// bridge players' short words, the same in every language (the user, 2026-12-28); old phones read 0-3 by index, the rest by text
const CT_PH = ['👋 Hi all', 'glp 🙂', 'typ 🙂', '⏳ 1 min', 'wdp 🙂', 'gl all 🙂', 'ty all 🙂', 'sry 😔'];
const CT_WHY = ['The table is stuck', 'A wrong card or call', 'My partner has not come', 'Something else'];
function ctChId(s) { let a = 2166136261, b = 5381; for (const c of String(s)) { const k = c.charCodeAt(0); a = Math.imul(a ^ k, 16777619) >>> 0; b = (Math.imul(b, 33) + k) >>> 0; } return (a.toString(36) + b.toString(36) + '000000').slice(0, 14); }
const ctChTbl = t => 'rl/room-98/' + ctChId('t|' + t.key + '|' + t.d + '|' + t.tid);
const ctChHub = x => 'rl/room-98/' + ctChId('h|' + x.club + '|' + x.id + '|' + x.d);
async function ctChPost(path, o) {
  await ctSession();
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const bot = o.bot ? { n: String(o.bot).slice(0, 20), k: 'bot:' + ctMe() } : { n: String(myNm() || '').slice(0, 20), k: ctMe() }; delete o.bot;   // a robot's answer: under the robot's name
  await Net.Cloud.put(path + '/a/' + id, { s: JSON.stringify({ ...o, ...bot, at: Date.now() }) });
}
async function ctChRead(path) {
  const r = await Net.Cloud.get(path + '/a?orderBy=' + encodeURIComponent('"$key"') + '&limitToLast=40');
  return Object.entries(r || {}).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([id, v]) => { try { const m = JSON.parse(v && v.s); return m && typeof m === 'object' ? { id, ...m } : null; } catch (e) { return null; } }).filter(Boolean).slice(-40);
}
const ctChTxt = m => m.p != null && CT_PH[m.p] ? CT_PH[m.p] : String(m.t || '').slice(0, 200);
const ctFree = () => !!(G && G.ct);   // free writing at the table, all the time (the user, 2026-12-27: the table chat is open)
function ctBeep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + 0.3); } catch (e) {} try { navigator.vibrate && navigator.vibrate(250); } catch (e) {} }
// the table's chat: heard live while sitting (opened with the table's moves, ctStream)
function ctChListen() {
  const t = CT.tbl; if (CT.chEs) { CT.chEs.close(); CT.chEs = null; }
  if (!t || t.watch || !Net.Cloud.listen) return;
  CT.chL = []; CT.chU = 0; CT.chSeen = Date.now() - 5 * 60e3; let q = 0;
  CT.chEs = Net.Cloud.listen(ctChTbl(t) + '/a', () => { if (q) return; q = 1; setTimeout(() => { q = 0; ctChLoad(); }, 150); });
  ctChLoad();
}
async function ctChLoad() {
  const t = CT.tbl; if (!t || t.watch) return;
  let L; try { L = await ctChRead(ctChTbl(t)); } catch (e) { return; }
  if (CT.tbl !== t) return;
  const nw = L.filter(m => m.at > (CT.chSeen || 0) && m.k !== ctMe());
  CT.chL = L; CT.chSeen = Math.max(CT.chSeen || 0, ...L.map(m => m.at || 0));
  if (ui.overlay === 'ctchat') { ctChatOpen(); return; }
  if (nw.length) { CT.chU = (CT.chU || 0) + nw.length; const m = nw[nw.length - 1]; flash('💬 ' + m.n + ': ' + ctChTxt(m), 4000); if (typeof renderBar === 'function') renderBar(); }
}
function ctChatOpen() {
  const t = CT.tbl; if (!t) return; CT.chU = 0;
  const rows = (CT.chL || []).map(m => `<div class="ctchm${m.k === ctMe() ? ' me' : ''}"><b>${esc(m.n || '')}</b> ${esc(ctChTxt(m))}</div>`).join('') || `<div class="muted">${T('No messages yet.')}</div>`;
  const ph = CT_PH.map((p, i) => `<button class="btn" data-ctph="${i}">${esc(p)}</button>`).join('');
  const free = ctFree() ? `<div class="ctchw"><input id="ctChIn" class="tok" maxlength="200" placeholder="${T('Write…')}"><button class="btn new" data-ctchsend="1">${T('Send')}</button></div>` : `<div class="muted">🔇 ${T('While the board is played only these phrases: free writing opens when the board is over.')}</div>`;
  const keep = $('ctChIn') ? $('ctChIn').value : '';
  openOv('ctchat', `<h2>💬 ${T('Table chat')}</h2><div class="ctchl">${rows}</div><div class="ctchp">${ph}</div>${free}
    <div class="row2"><button class="btn gold" data-cttdcall="1">🧑‍⚖️ ${T('Call the TD')}</button><button class="btn closeb" data-ctchclose="1">${T('Close')}</button></div>`);
  const i = $('ctChIn'); if (i && keep) i.value = keep;
  const l = document.querySelector('.ctchl'); if (l) l.scrollTop = l.scrollHeight;
  if (typeof renderBar === 'function') renderBar();
}
async function ctChSay(o) {
  const t = CT.tbl; if (!t || t.watch) return;
  if (Date.now() - (CT.chAt || 0) < 1500) return; CT.chAt = Date.now();
  try { await ctChPost(ctChTbl(t), o); await ctChLoad(); if (ui.overlay !== 'ctchat') ctChatOpen(); if (o.t) boBotTalk(t, o.t); }
  catch (e) { flash(e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('The online database could not be reached.'), 3000); }
}
// Bridge Online: a robot partner answers what the player wrote, in the player's own language (the user, 2026-12-27; the
// robots' chat Worker, as at a table with robots); the answer goes on the table's chat under the robot's name
async function boBotTalk(t, text) {
  if (!t || t.key.split('|')[0] !== BO || typeof botAI !== 'function' || !G || !G.ct) return;
  const ps = (t.seat + 2) % 4, s = t.seats && t.seats[ps]; if (!s || (s.k && ctPresent(s.k))) return;   // a real partner: no robot to answer
  if (Date.now() - (CT.botAt || 0) < 8e3) return; CT.botAt = Date.now();
  try { if (typeof BOT !== 'undefined' && BOT.chat) BOT.chat.push({ me: true, text }); const r = await botAI(ps, text); if (!r || !r.reply || CT.tbl !== t) return;
    if (typeof BOT !== 'undefined' && BOT.chat) BOT.chat.push({ from: seatName(ps), text: r.reply });
    await ctChPost(ctChTbl(t), { t: r.reply.slice(0, 200), bot: seatName(ps) }); await ctChLoad(); } catch (e) {}
}
// 🧑‍⚖️ calling the TD: a reason, then to the tournament's line and the administrator's messages
function ctTdCallOpen() {
  openOv('cttdc', `<h2>🧑‍⚖️ ${T('Call the TD')}</h2><div class="muted">${T('Why? The TD sees your table and your name.')}</div>
    <div class="ctchwhy">${CT_WHY.map((w, i) => `<button class="btn" data-cttdw="${i}">${T(w)}</button>`).join('')}</div><button class="btn closeb" data-ctchclose="1">${T('Close')}</button>`);
}
async function ctTdCall(w) {
  const t = CT.tbl, x = t && ctFind(t.key); if (!t || !x) { closeOv(); return; }
  if (Date.now() - (CT.callAt || 0) < 60e3) { flash('⏳ ' + T('The TD was called a moment ago.'), 3000); closeOv(); return; }
  const tb = T('Round {0} · table {1}', t.r + 1, t.ti + 1);
  try {
    await ctChPost(ctChHub(x), { ty: 'call', w, tb, tn: String(x.i.n || '').slice(0, 40) });
    CT.callAt = Date.now();
    if (!Net.isAdmin()) Net.supSend('🧑‍⚖️ ' + T('Call the TD') + ' · ' + (x.i.n || '') + ' · ' + tb + ': ' + T(CT_WHY[w] || ''), 'td').catch(() => {});
    closeOv(); flash('✅ ' + T('The TD was called.'), 3000);
  } catch (e) { flash(e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('The online database could not be reached.'), 3000); }
}
// the TD's phone hears the calls of a tournament being played (every 15 s, while BridgePlay is open)
const ctTdOf = x => !!x && !String(x.club).startsWith('_') && (Net.isAdmin() || ctIsTd(x));
const ctRunning = x => !!(x && x.plan && x.d <= Date.now() && Date.now() - x.d < 6 * 3600e3 && !x.plan.end);
async function ctTdWatch() {
  if (document.hidden || typeof myNm !== 'function' || !myNm()) return;
  for (const x of ctList()) {
    if (!ctRunning(x) || !ctTdOf(x)) continue;
    const key = x.club + '|' + x.id; CT.tdSeen = CT.tdSeen || {}; CT.calls = CT.calls || {};
    let L; try { L = (await ctChRead(ctChHub(x))).filter(m => m.ty === 'call'); } catch (e) { continue; }
    CT.calls[key] = L;
    const seen = CT.tdSeen[key] || Date.now() - 15 * 60e3, nw = L.filter(m => m.at > seen);
    CT.tdSeen[key] = Math.max(seen, ...L.map(m => m.at || 0));
    if (nw.length) { const m = nw[nw.length - 1]; ctBeep(); flash('🧑‍⚖️ ' + T('Call the TD') + ': ' + m.n + ' · ' + (m.tb || '') + ' · ' + T(CT_WHY[m.w] || ''), 9000); }
    if (ui.overlay === 'cttd' && CT.tdKey === key) ctTdPanel(key);
  }
}
setInterval(ctTdWatch, 15e3);
// the TD's panel: the calls, and an announcement to every table
function ctTdPanel(key, err) {
  const x = ctFind(key); if (!x) return; CT.tdKey = key;
  const keep = $('ctAnnIn') ? $('ctAnnIn').value : '';
  const ago = at => { const m = Math.max(0, Math.round((Date.now() - at) / 60e3)); return m < 1 ? T('now') : T('{0} min ago', m); };
  const calls = (CT.calls && CT.calls[key] || []).slice().reverse().map(m => `<div class="ctchm"><b>${esc(m.n || '')}</b> · ${esc(m.tb || '')}<br>${esc(T(CT_WHY[m.w] || ''))} <small>${esc(ago(m.at))}</small></div>`).join('') || `<div class="muted">${T('No calls.')}</div>`;
  const ann = x.run && x.run.ann && x.run.ann.s ? `<div class="ctchm">📣 ${esc(x.run.ann.s)} <small>${esc(ago(x.run.ann.at))}</small></div>` : '';
  let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {}
  const own = CT.own && CT.own[x.club] && ctOwnMe(CT.own[x.club]);
  openOv('cttd', `<h2>🧑‍⚖️ ${T('TD panel')} <small>${esc(x.i.n || '')}</small></h2>
    <div class="ctmsec">🧑‍⚖️ ${T('Calls')}</div><div class="ctchl">${calls}</div>
    <div class="ctmsec">⏱ ${T('Time a board')}</div><div class="ctbtrow">${[3, 4, 5, 6, 7, 8, 10].map(m => `<button class="btn${(+x.i.bt || 6) === m ? ' new' : ''}" data-ctbt="${esc(key)}#${m}">${m} ${T('min')}</button>`).join('')}</div>
    ${x.d > Date.now() && !x.plan && !x.wait ? `<div class="ctmsec">⏰ ${T('Start')}: ${esc(ctWhen(x.d))}</div><div class="ctbtrow">${[-15, -10, -5, 5, 10, 15].filter(m => m > 0 || x.d + m * 60e3 > Date.now() + 60e3).map(m => `<button class="btn${m < 0 ? '' : ' new'}" data-ctdelay="${esc(key)}#${m}">${m > 0 ? '+' : '−'}${Math.abs(m)} ${T('min')}</button>`).join('')}</div>` : ''}
    <div class="ctmsec">📣 ${T('Announcement to every table')}</div>${ann}
    <textarea id="ctAnnIn" class="tok wide" maxlength="200" rows="2" placeholder="${T('e.g. Round 3 starts in 5 minutes')}"></textarea>
    ${pw || own ? '' : `<input id="ctAnnPw" class="tok wide" type="password" placeholder="🔑 ${T('Club password')}">`}
    ${err ? `<div class="err">${esc(err)}</div>` : ''}
    <div class="row2"><button class="btn new" data-ctann="${esc(key)}">📣 ${T('Send to every table')}</button><button class="btn closeb" data-ctchclose="1">${T('Close')}</button></div>`);
  const i = $('ctAnnIn'); if (i && keep) i.value = keep;
  if (!CT.calls || !CT.calls[key]) ctChRead(ctChHub(x)).then(L => { CT.calls = CT.calls || {}; CT.calls[key] = L.filter(m => m.ty === 'call'); if (ui.overlay === 'cttd' && CT.tdKey === key) ctTdPanel(key); }).catch(() => {});
}
// the start put off by a few minutes (the user, 2026-12-27: "5 dk uzat"): the start and every sign-up for it move together
async function ctDelay(key, m) {
  const x = ctFind(key); if (!x || x.plan || !(x.d > Date.now())) return;
  const pe = $('ctAnnPw'); let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {} if (pe && pe.value.trim()) pw = pe.value.trim();
  const D = x.d, at = D + m * 60e3; if (at < Date.now() + 60e3) return;   // earlier too (the user), never into the past
  const t = (CT.all[x.club] || {})[x.id] || {}, base = ctPath(x, '');
  const go = async () => {
    if (!x.i.cont) await Net.Cloud.put(base + '/info/at', at);
    for (const [k, p] of Object.entries(t.pairs || {})) if (p && +p.d === D) await Net.Cloud.put(base + '/pairs/' + k + '/d', at);
    for (const [k, p] of Object.entries(t.seek || {})) if (p && +p.d === D) await Net.Cloud.put(base + '/seek/' + k + '/d', at);
  };
  try {
    await ctSession();
    try { await go(); }
    catch (e) { if (!pw) throw e; await Net.Cloud.put('gate/csess/' + await Net.Cloud.uid(), { club: x.club, pw }); await go(); try { localStorage.setItem('bp-cpw:' + x.club, pw); } catch (q) {} }
    try { await Net.Cloud.put(ctRunP({ ...x, d: at }) + '/ann', { s: '⏰ ' + T('Start') + ': ' + ctWhen(at), at: Date.now(), n: String(myNm() || '').slice(0, 20) }); } catch (e) {}
    await ctLoad(true); flash('✅ ⏰ ' + ctWhen(at), 3000); ctTdPanel(x.club + '|' + x.id);
  } catch (e) { ctTdPanel(key, e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('Wrong password') + ' / ' + T('The online database could not be reached.')); }
}
async function ctAnnSend(key) {
  const x = ctFind(key), el = $('ctAnnIn'); if (!x || !el) return;
  const s = el.value.replace(/\s+/g, ' ').trim().slice(0, 200); if (!s) return;
  const pe = $('ctAnnPw'); let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {} if (pe && pe.value.trim()) pw = pe.value.trim();
  const a = { s, at: Date.now(), n: String(myNm() || '').slice(0, 20) };
  try {
    await ctSession();
    try { await Net.Cloud.put(ctRunP(x) + '/ann', a); }
    catch (e) { if (!pw) throw e; await Net.Cloud.put('gate/csess/' + await Net.Cloud.uid(), { club: x.club, pw }); await Net.Cloud.put(ctRunP(x) + '/ann', a); try { localStorage.setItem('bp-cpw:' + x.club, pw); } catch (q) {} }
    if (x.run) x.run.ann = a; el.value = ''; flash('✅ ' + T('Sent to every table'), 3000); ctTdPanel(key);
  } catch (e) { ctTdPanel(key, e.message === 'signin' ? T('Could not send — sign in with your name and PIN first.') : T('Wrong password') + ' / ' + T('The online database could not be reached.')); }
}
// an announcement on top of the table (ctBeat reads it): shown once, closed with ✕ or after 10 minutes
function ctAnnShow(a) {
  let b = $('ctAnn'); if (!b) { b = document.createElement('div'); b.id = 'ctAnn'; document.body.appendChild(b); }
  b.innerHTML = `📣 <b>TD:</b> ${esc(a.s)}<button class="btn" aria-label="${T('Close')}">✕</button>`;
  b.querySelector('button').onclick = () => b.remove();
  ctBeep(); clearTimeout(CT.annT); CT.annT = setTimeout(() => { const c = $('ctAnn'); if (c) c.remove(); }, 10 * 60e3);
}
async function ctAnnCheck(t) {
  let a; try { a = await Net.Cloud.get(t.p + '/ann'); } catch (e) { return; }
  if (!a || !a.s || CT.tbl !== t || t.watch) return;
  const k = 'ct-ann-' + t.key + t.d; let seen = 0; try { seen = +localStorage.getItem(k) || 0; } catch (e) {}
  if (a.at <= seen) return; try { localStorage.setItem(k, String(a.at)); } catch (e) {}
  if (Date.now() - a.at < 30 * 60e3) ctAnnShow(a);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-ctph],[data-ctchsend],[data-ctchclose],[data-cttdcall],[data-cttdw],[data-cttdp],[data-ctann],[data-ctchat],[data-ctdelay]'); if (!b) return;
  ev.preventDefault(); ui.menu = false;
  if (b.dataset.ctph != null) ctChSay({ p: +b.dataset.ctph, t: CT_PH[+b.dataset.ctph] });
  else if (b.dataset.ctchsend) { const i = $('ctChIn'), s = i ? i.value.replace(/\s+/g, ' ').trim().slice(0, 200) : ''; if (s && ctFree()) { i.value = ''; ctChSay({ t: s }); } }
  else if (b.dataset.ctchclose) closeOv();
  else if (b.dataset.cttdcall) ctTdCallOpen();
  else if (b.dataset.cttdw != null) ctTdCall(+b.dataset.cttdw);
  else if (b.dataset.cttdp) ctTdPanel(b.dataset.cttdp);
  else if (b.dataset.ctann) ctAnnSend(b.dataset.ctann);
  else if (b.dataset.ctchat) ctChatOpen();
  else if (b.dataset.ctdelay) { const [k, m] = b.dataset.ctdelay.split('#'); ctDelay(k, +m); }
});

/* ---- the board clock at the table (ctLine): shown on top, and the time-out written when it is up ---- */
const ctClockOn = t => !!(t && !t.watch && !String(t.key).startsWith(BO + '|') && !ctBmOn());   // not the trial table, not the BridgeScore test
const ctLim = t => { const x = t && ctFind(t.key), m = x && +x.i.bt; return m >= 3 && m <= 30 ? m : 6; };   // default 6 (the user, 2026-12-27)   // minutes a board (TD: info/bt)
function ctSkew(t, ts) { const d = Date.now() - ts; t.skew = t.skew == null ? d : Math.min(t.skew, d); }   // this phone's clock against the server's
function ctNowS(t) { return Date.now() - (t.skew || 0); }
function ctTl(t) { if (t.tlK !== t.tlv) { t.tlK = t.tlv; try { t.tl = ctLine(t.acts || [], t.plan, t.r, t.ti); } catch (e) { t.tl = []; } } return t.tl || []; }
// the board being played now and its start (server time; 0 = not known yet)
function ctClockNow(t) {
  if (!G || !G.ct || G.phase === 'done') return null;
  const b = ctTl(t)[G.ct.i]; if (!b || b.over) return null;
  return { st: b.st, lim: ctLim(t) * 60e3 };
}
// a board over its time: any phone at the table writes the time-out (once: a second copy is refused), then reads again
function ctClockCheck(t) {
  if (!ctClockOn(t) || t.wait || t.busy) return;
  const c = ctClockNow(t); if (!c || !c.st) return;
  if (ctNowS(t) - c.st < c.lim + 3000 || Date.now() - (t.toAt || 0) < 20e3) return;
  t.toAt = Date.now();
  const n = t.n;
  Net.Cloud.put(t.p + '/t/' + t.tid + '/a/' + n, { s: 9, to: 1, lim: ctLim(t), ts: { '.sv': 'timestamp' } }).catch(() => {}).then(() => { if (CT.tbl === t) ctRebuild(); });
}
// the time-out in the list (read from the start): the board ends with average plus / minus, if ctLine says so
function ctApplyTo(idx) {
  const t = CT.tbl; if (!t || idx == null) return false;
  let tl; try { tl = ctLine((t.acts || []).slice(0, idx + 1), t.plan, t.r, t.ti); } catch (e) { return false; }
  const bi = tl.findIndex(b => b.to && b.toI === idx); if (bi < 0) return false;
  CT.replay = true;
  try {
    if (G.phase === 'play' && G.play && G.play.trick.length === 4) collectTrick();
    if (G.phase === 'done' && G.ct.i + 1 < t.boards.length && G.ct.i + 1 === bi) ctStartBoard(bi);
  } finally { CT.replay = false; }
  if (!G || !G.ct || G.ct.i !== bi || G.phase === 'done') return false;
  const b = tl[bi], e = { id: G.id, ts: Date.now(), board: G.board, seat: U(), passed: true, to: b.to, ns: 0, us: 0, deal: G.deal, dealer: G.dealer, auc: G.auction.map(a => [a.seat, a.call]) };
  if (G.play) e.pl = G.play.history.map(x => x.cards.map(y => [y.s, y.c]));
  G.result = e; G.phase = 'done';
  if (!t.watch) ctBoardDone(e);
  return true;
}
// the clock on top of the screen: minutes left of this board (orange in the last minute, red when it is up)
function ctClockDraw() {
  const t = CT.tbl; let el = $('ctClock');
  const c = t && (ctClockOn(t) || (t.watch && !String(t.key).startsWith(BO + '|'))) ? ctClockNow(t) : null;   // a watcher sees it too (the user, 2026-12-27: "no clock"); only the players' phones write time-outs
  if (!c) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'ctClock'; document.body.appendChild(el); }
  const left = c.st ? Math.min(c.lim, c.lim - (ctNowS(t) - c.st)) : c.lim, s = Math.max(0, Math.ceil(left / 1000));
  el.textContent = '⏱ ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  el.className = s <= 0 ? 'out' : s <= 60 ? 'warn' : '';
  const tb = $('table'), rc = tb && tb.getBoundingClientRect();   // in the green table's top left corner (the bar above is full)
  if (rc && rc.width) { el.style.top = Math.round(rc.top + 8) + 'px'; el.style.left = Math.round(rc.left + 8) + 'px'; }
  if (s <= 60 && s > 0 && t.clkW !== G.ct.i && !t.watch) { t.clkW = G.ct.i; flash('⏱ ' + T('One minute left for this board'), 3000); try { navigator.vibrate && navigator.vibrate(200); } catch (e) {} }
}
setInterval(ctClockDraw, 1000);
// the TD sets the minutes a board (TD panel)
async function ctBtSet(key, m) {
  const x = ctFind(key); if (!x) return;
  let pw = ''; try { pw = localStorage.getItem('bp-cpw:' + x.club) || ''; } catch (e) {} const pe = $('ctAnnPw'); if (pe && pe.value.trim()) pw = pe.value.trim();
  try {
    await ctSession();
    try { await Net.Cloud.put(ctPath(x, '/info/bt'), m); }
    catch (e) { if (!pw) throw e; await Net.Cloud.put('gate/csess/' + await Net.Cloud.uid(), { club: x.club, pw }); await Net.Cloud.put(ctPath(x, '/info/bt'), m); try { localStorage.setItem('bp-cpw:' + x.club, pw); } catch (q) {} }
    x.i.bt = m; const raw = ((CT.all || {})[x.club] || {})[x.id]; if (raw && raw.info) raw.info.bt = m;
    flash('✅ ⏱ ' + T('{0} minutes a board', m), 2500); ctTdPanel(key);
  } catch (e) { ctTdPanel(key, T('Wrong password') + ' / ' + T('The online database could not be reached.')); }
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-ctbt]'); if (!b) return; const [k, m] = b.dataset.ctbt.split('#'); ctBtSet(k, +m); });

/* The pair's convention card in the members' tournament (the user, 2026-12-26: "ask the players for their card, so that
   nobody has to ask what a call means"): registering takes the player's own card (📋 Convention card: base system and
   every convention on it) into the pair's entry (cs, cc), the looking-for-a-partner entry too; changed later, it follows
   until the start (ctCardSync, only the one who registered; the partner may take his own with 📋 Use my card). The plan
   gives each pair its card (sys, conv, cx exact): its robots bid it and every call at the table is read by it, so a tap
   on the partner's or an opponent's call shows what it means on that pair's card. No card (no base system chosen): the
   tournament's system. */
function ctMyCard() {
  if (!SET.sys || SET.sys === 'none' || !E.SYSTEMS.some(y => y.k === SET.sys)) return {};
  return { cs: SET.sys, cc: E.CONVS.map(c => c.k).filter(k => SET.conv && SET.conv[k]) };
}
const ctCardKey = c => c && c.cs ? c.cs + ':' + (c.cc || []).slice().sort().join(',') : '';
function ctCcTxt(c, x) {
  const sys = c && c.cs ? c.cs : x.i.sys, cc = c && c.cs ? c.cc || [] : x.i.conv || [], y = E.sysOf(sys);
  const L = cc.map(k => E.convInfo(k)).filter(Boolean).map(v => v.n);
  return `<b>${esc(y.n.replace(/ \(.*\)/, ''))}</b>${L.length ? ' · ' + esc(L.join(', ')) : ''}`;
}
const ctCardOk = key => { try { return !!localStorage.getItem('ct-card-ok:' + key); } catch (e) { return !!(CT.cardOkM || {})[key]; } };
function ctCardBox(x, mine, ask) {
  // each player his own card (the user: "I choose my card, my partner's may be different"): the one who registered cs/cc, the partner ds/dc
  const my = ctMyCard(), me = ctMe(), iB = mine && mine.kb === me && mine.ka !== me;
  const mc = mine ? (iB ? (mine.ds ? { cs: mine.ds, cc: mine.dc } : null) : (mine.cs ? { cs: mine.cs, cc: mine.cc } : null)) : (my.cs ? my : null);
  const pc = mine ? (iB ? (mine.cs ? { cs: mine.cs, cc: mine.cc } : null) : (mine.ds ? { cs: mine.ds, cc: mine.dc } : null)) : null;
  const pn = mine ? (iB ? mine.a : mine.b) : '';
  const diff = mine && my.cs && ctCardKey(my) !== ctCardKey(mc);
  return `<div class="ctmcard"><div class="ctmsec">📋 ${T('Your convention card')}</div><div class="ctmcardt">${ctCcTxt(mc, x)}</div>
    ${mine ? `<div class="ctmcardp">🤝 ${esc(pn)}: ${pc ? ctCcTxt(pc, x) : `<span class="muted">${T('chooses his own card when he opens BridgePlay (until then he plays yours)')}</span>`}</div>` : ''}
    <div class="muted">${T('Your partner and your opponents see what your calls mean on your card when they tap them: nobody has to ask. Your partner chooses his own card.')}</div>
    ${!my.cs ? `<div class="err">${T('You have no convention card yet: choose your base system and conventions.')}</div>` : ''}
    <div class="row2">${diff ? `<button class="btn new" data-ctmcard="${esc(ui.ctKey || '')}">📋 ${T('Use my card')}</button>` : ''}${ask && my.cs ? `<button class="btn new ctmcardok" data-ctmcardok="${esc(ask)}">✓ ${T('I play with this card')}</button>` : ''}<button class="btn" data-ctmcardedit="1">✏️ ${T('Change my card')}</button></div></div>`;
}
async function ctCardSet(x, mine, card) {
  const iB = mine.kb === ctMe() && mine.ka !== ctMe(), v = iB ? { ds: card.cs, dc: card.cc.length ? card.cc : null } : { cs: card.cs, cc: card.cc.length ? card.cc : null };
  try { await ctSession(); await Net.Cloud.patch(ctPath(x, '/pairs/' + mine.pid), v); if (iB) { mine.ds = card.cs; mine.dc = card.cc; } else { mine.cs = card.cs; mine.cc = card.cc; } return true; } catch (e) { return false; }
}
// the one who registered changes his card: it follows to the pair's entry (and to the looking-for-a-partner entry) until the start
async function ctCardSync() {
  const my = ctMyCard(); if (!my.cs || CT.cardBusy) return;
  CT.cardBusy = true;
  try {
    for (const x of ctList()) {
      if (!x.i.mem || x.plan || x.d < Date.now()) continue;
      const mine = ctMine(x);
      if (mine) { const iB = mine.kb === ctMe() && mine.ka !== ctMe(), cur = iB ? (mine.ds ? { cs: mine.ds, cc: mine.dc } : null) : (mine.cs ? mine : null); if ((iB ? ctCardOk(x.club + '|' + x.id) : true) && ctCardKey(my) !== ctCardKey(cur)) await ctCardSet(x, mine, my); }
      const sk = x.seek.find(q => q.k === ctMe());
      if (sk && !mine && ctCardKey(my) !== ctCardKey(sk.cs ? sk : null)) { try { await ctSession(); await Net.Cloud.patch(ctPath(x, '/seek/' + Net.fbKey(myNm())), { cs: my.cs, cc: my.cc.length ? my.cc : null }); sk.cs = my.cs; sk.cc = my.cc; } catch (e) {} }
    }
  } finally { CT.cardBusy = false; }
}
setInterval(() => { if (typeof SET !== 'undefined' && CT.all) ctCardSync(); }, 30e3);
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-ctmcard],[data-ctmcardedit],[data-ctmcardok],[data-ctmcardre],[data-ctcardback]'); if (!b) return;
  if (b.dataset.ctcardback) { const k = CT.cardBack; CT.cardBack = null; ui.hsec = null; render(); if (k && ctFind(k)) { ctCardSync(); ctShow(k); } return; }
  if (b.dataset.ctmcardok || b.dataset.ctmcardre) { const k = b.dataset.ctmcardok || b.dataset.ctmcardre, on = !!b.dataset.ctmcardok; try { if (on) localStorage.setItem('ct-card-ok:' + k, '1'); else localStorage.removeItem('ct-card-ok:' + k); } catch (e) { (CT.cardOkM = CT.cardOkM || {})[k] = on; } if (on) ctCardSync(); ctShow(k); return; }
  if (b.dataset.ctmcardedit) { CT.cardBack = ui.ctKey; closeOv(); ui.hsec = 'conv'; render(); const h = $('hSec'); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const key = b.dataset.ctmcard, x = ctFind(key), mine = x && ctMine(x), my = ctMyCard(); if (!mine || !my.cs) return;
  if (await ctCardSet(x, mine, my)) { await ctLoad(true); flash('✅ ' + T('Your pair\'s convention card'), 2000); } ctShow(key);
});

/* ✋ Claim in the online tournament (the user, 2026-12-26). The player whose turn it is (trick not started) claims n of
   the tricks left: {s, cq: n, l: left, cs: side} goes into the table's list (nothing moves). The other side answers:
   a player there gets the question (Accept / Decline); with only robots there (or nobody answering in 30 s) the
   claimer's phone asks the double dummy. Accepted: {s, cl: n, l, cs, ok: 1} — every reader (ctLine, ctTablePlay,
   the robots' runner) ends the board the same way; refused: {s, cr: 1}, play goes on. A card played meanwhile
   makes the claim count for nothing (the trick is no longer empty / the tricks left differ). */
function ctClaimable() {
  const t = CT.tbl, g = G && G.play;
  return !!(t && !t.watch && G && G.ct && G.phase === 'play' && g && !g.trick.length && g.hands[g.turn] && g.hands[g.turn].length && ctCtl(g.turn) && !ctClaimPending());
}
function ctClaimPending() { const t = CT.tbl; return !!(t && t.cq && t.cq.i === t.n - 1); }
function ctClaim(n) {
  const t = CT.tbl, g = G.play; if (!ctClaimable()) return;
  const s = g.turn, l = g.hands[s].length, cs = sideOf(s);
  ctAct({ s, cq: n, l, cs }); t.cq = { i: t.n - 1, s, n, l, cs, mine: 1, at: Date.now() };
  flash('✋ ' + T('Claim sent — waiting for the other side'), 2500); render();
}
function ctClaimTick() {
  const t = CT.tbl; if (!t || t.watch || !G || !G.ct || G.phase !== 'play' || !G.play) { const o = $('ov'); if (ui.overlay === 'ctclq' && o) closeOv(); return; }
  if (!ctClaimPending()) { if (ui.overlay === 'ctclq') closeOv(); if (t.cqOpen) { t.cqOpen = 0; render(); } return; }
  if (!t.cqOpen) { t.cqOpen = 1; render(); }
  const q = t.cq, g = G.play, opp = [0, 1, 2, 3].filter(x => sideOf(x) !== q.cs), mineOpp = opp.find(x => ctCtl(x) && ctWho(x) !== 'robot');
  if (!q.at) q.at = Date.now();
  const humans = opp.filter(x => { const w = ctWho(x); return w && w !== 'robot'; });
  if (mineOpp != null) {   // I am on the other side: the question
    if (ui.overlay !== 'ctclq' && t.cqAsked !== q.i) {
      t.cqAsked = q.i;
      const who = (t.seats[q.s] || {}).n || SEAT[q.s], hand = g.hands[q.s].slice().sort((a, b) => b - a).map(c => `<span class="sym s${S(c)}">${SUIT[S(c)]}</span>${RTXT[R(c)]}`).join(' ');
      openOv('ctclq', `<h2>✋ ${T('Claim')}</h2><div class="big">${esc(T('{0} claims {1} of the last {2} tricks', who, q.n, q.l))}</div><div class="ctclh">${hand}</div>
        <div class="row2"><button class="btn new" data-ctclq="1">✓ ${T('Accept')}</button><button class="btn closeb" data-ctclq="0">✕ ${T('Decline')}</button></div>`);
    }
    return;
  }
  // the claimer's phone answers for a side of robots (or when nobody there answered for 30 s)
  if (!q.mine && !ctCtl(q.s)) return;
  if (humans.length && Date.now() - q.at < 30e3) return;
  if (t.cqDone === q.i) return; t.cqDone = q.i;
  const v = E.ddFull(g.hands, g.leader, q.cs, g.trump, 3e6), ok = v != null && q.n <= v;
  ctAct(ok ? { s: opp[0], cl: q.n, l: q.l, cs: q.cs, ok: 1 } : { s: opp[0], cr: 1 });
  if (ok) { CT.replay = true; try { applyClaim(q.cs, q.n); } finally { CT.replay = false; } save(); render(); }
  else flash(v == null ? T('Could not work it out yet — play a little longer') : T('The robots do not accept: {0} tricks at most', v), 2600);
}
setInterval(() => { try { ctClaimTick(); } catch (e) {} }, 1000);
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-ctclq]'); if (!b) return;
  try { ctClaimAnswer(b); } catch (e) { console.error('claim answer: ' + e.message); }
});
function ctClaimAnswer(b) {
  const t = CT.tbl; if (!ctClaimPending() || !G || !G.play) { closeOv(); return; }
  const q = t.cq, ok = b.dataset.ctclq === '1', opp = [0, 1, 2, 3].find(x => sideOf(x) !== q.cs && ctCtl(x));
  closeOv();
  ctAct(ok ? { s: opp, cl: q.n, l: q.l, cs: q.cs, ok: 1 } : { s: opp, cr: 1 });
  if (ok && ctClaimV(G.play, { ok: 1, cl: q.n, l: q.l, cs: q.cs })) { CT.replay = true; try { applyClaim(q.cs, q.n); } finally { CT.replay = false; } save(); render(); }
  else render();
}

/* ↩ Take back in the online tournament (the user, 2026-12-26: "Undo asks, the opponent accepts"): {s, uq: from} asks to
   take back my last call or card (from = its number in the list; the robots' moves after it go too). The other side
   answers as for a claim (a player: the question; robots only, or no answer in 30 s: accepted). Accepted: {s, uk: from,
   ok: 1} — every reader (ctEff) leaves out the actions from 'from' on; refused: {s, ur: 1}. Only inside the board being played. */
function ctMyLast() {
  const t = CT.tbl; if (!t || t.watch || !G || !G.ct || (G.phase !== 'bid' && G.phase !== 'play')) return -1;
  const EF = ctEff(t.acts || []), idx = []; for (let i = 0; i < EF.length; i++) { const a = EF[i]; if (a && (a.c != null || a.k != null)) idx.push(i); }
  const cnt = G.auction.length + (G.play ? G.play.history.length * 4 + G.play.trick.length : 0), cur = idx.slice(Math.max(0, idx.length - cnt));
  for (let k = cur.length - 1; k >= 0; k--) { const a = EF[cur[k]]; if (ctSeatKey(a.s) === ctMe()) return cur[k]; }
  return -1;
}
function ctUndoPending() { const t = CT.tbl; return !!(t && t.uq && t.uq.i === t.n - 1); }
// not while an answer or a read of the list is still on its way: a second press in that moment asked against a table not yet
// read again, and the read that followed could come before the answer had arrived (the user, 2026-12-28: "two presses of Undo freeze the game")
function ctUndoable() { const t = CT.tbl; return !!(t && !t.wait && !t.busy && !(t.ukAt && Date.now() - t.ukAt < 8e3) && !ctUndoPending() && !(typeof ctClaimPending === 'function' && ctClaimPending()) && ctMyLast() >= 0); }
// a take-back accepted here: the table is read again once the answer has arrived (a read before it found the question
// still open, already answered by this phone, and every phone waited for good)
function ctUndoOk(a) {
  const t = CT.tbl; if (!t) return; t.ukAt = Date.now(); ctAct(a);
  const go = (k = 0) => { if (CT.tbl !== t) return; if ((t.wait || t.busy) && k < 40) { setTimeout(() => go(k + 1), 250); return; } t.uqDone = null; t.ukAt = 0; ctRebuild().then(() => render()); };
  setTimeout(go, 150);
}
function ctUndoAsk() {
  const t = CT.tbl, u = ctUndoable() ? ctMyLast() : -1; if (u < 0 || ctUndoPending()) { flash(T('Nothing to take back, or the other side said no'), 1800); return; }
  const s = (t.acts[u] || {}).s;
  ctAct({ s, uq: u }); t.uq = { i: t.n - 1, s, u, mine: 1, at: Date.now() };
  flash('↩ ' + T('Take-back asked — waiting for the other side'), 2500); render();
}
function ctUndoTick() {
  const t = CT.tbl; if (!t || t.watch || !G || !G.ct) return;
  if (!ctUndoPending()) { if (ui.overlay === 'ctunq') closeOv(); return; }
  const q = t.uq, side = sideOf(q.s), opp = [0, 1, 2, 3].filter(x => sideOf(x) !== side);
  if (!q.at) q.at = Date.now();
  const mineOpp = opp.find(x => ctCtl(x) && ctWho(x) !== 'robot'), humans = opp.filter(x => { const w = ctWho(x); return w && w !== 'robot'; });
  if (mineOpp != null) {
    if (ui.overlay !== 'ctunq' && t.uqAsked !== q.i) {
      t.uqAsked = q.i; const who = (t.seats[q.s] || {}).n || SEAT[q.s];
      openOv('ctunq', `<h2>↩ ${T('Undo')}</h2><div class="big">${esc(T('{0} wants to take back their last {1}', who, T(G.phase === 'bid' ? 'call' : 'move')))}</div>
        <div class="row2"><button class="btn new" data-ctunq="1">✓ ${T('Accept')}</button><button class="btn closeb" data-ctunq="0">✕ ${T('Decline')}</button></div>`);
    }
    return;
  }
  if (!q.mine && !ctCtl(q.s)) return;
  if (humans.length && Date.now() - q.at < 30e3) return;
  if (t.uqDone === q.i) { if (!t.ukAt && !t.wait && !t.busy && Date.now() - (t.uqSeen || (t.uqSeen = Date.now())) > 8e3) { t.uqSeen = 0; ctRebuild(); } return; }   // answered here but still open after a read: read again
  t.uqDone = q.i; t.uqSeen = 0;
  ctUndoOk({ s: opp[0], uk: q.u, ok: 1 });
}
setInterval(() => { try { ctUndoTick(); } catch (e) {} }, 1000);
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-ctunq]'); if (!b) return;
  const t = CT.tbl; closeOv(); if (!ctUndoPending()) return;
  const q = t.uq, opp = [0, 1, 2, 3].find(x => sideOf(x) !== sideOf(q.s) && ctCtl(x));
  if (b.dataset.ctunq === '1') ctUndoOk({ s: opp, uk: q.u, ok: 1 }); else { ctAct({ s: opp, ur: 1 }); render(); }
});
