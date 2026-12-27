/* BridgePlay — virtual field: the same deal is played at robot tables (for IMP/MP comparison). */
(window.BRIDGE = window.BRIDGE || []).push(function field(E) {
'use strict';
const { dealerOf, auctionOver, contractOf, sideOf, vulOf, scoreOf } = E;

const FIELD_AGG = [0, 1, -1, 0, 1, 0, -1, 0, 1, -1];
// quick settings for the fallback without workers; the workers play at expert strength
const FIELD_OPT = { budget: 90, maxSamples: 10, ddTricks: 6 };
// the robot tables play like the robots at your table (declarer looking ahead, opening leads by simulation), a little lighter
const EXPERT_OPT = { budget: 600, maxSamples: 60, ddTricks: 12, ddDecl: 13, evLim: 800000, minSamples: 20, cap: 2000,
  lead: { budget: 2000, maxSamples: 60, evLim: 2000000, minSamples: 30, cap: 3000 } };

function simulateTable(deal, board, cards, agg, opt) {
  const dealer = dealerOf(board), auc = [];
  const cs = [{ conv: cards[0].conv, agg }, { conv: cards[1].conv, agg }];
  while (!auctionOver(auc) && auc.length < 80) {
    const t = (dealer + auc.length) % 4;
    const r = E.aiBid(auc, t, deal[t], cs, board);
    auc.push({ seat: t, call: r.call, m: r.m });
  }
  const c = contractOf(auc);
  if (!c) return { passed: true, ns: 0, agg };
  const g = E.newPlayState(deal, c, auc, cs);
  while (!E.handsEmpty(g) || g.trick.length) {
    if (g.trick.length === 4) { E.collect(g); continue; }
    const s = g.turn; E.applyCard(g, s, E.aiPlay(g, s, opt || FIELD_OPT));
  }
  const tricks = g.tricks[sideOf(c.decl)];
  const sc = scoreOf(c.level, c.strain, c.dbl, vulOf(board, c.decl), tricks);
  // with the auction and every trick, so the table can be replayed on the end screen
  return { c, tricks, agg, ns: sideOf(c.decl) === 0 ? sc : -sc, auc: auc.map(a => [a.seat, a.call]), pl: g.history.map(t => t.cards.map(x => [x.s, x.c])) };
}

/* body of the background worker; receives the engine object */
function workerMain(E) {
  // the fast solver (js/dds.js) when the page passed it in: every job waits for it to start (a fraction of a second);
  // without it the solver in play.js is used
  const ready = typeof ddsFactory === 'function' ? ddsFactory().then(m => { E.ddsUse(m); self.postMessage({ type: 'engine', dds: true }); }).catch(() => self.postMessage({ type: 'engine', dds: false })) : Promise.resolve();
  self.onmessage = async ev => {
    await ready;
    const m = ev.data;
    try {
      if (m.type === "field") {
        for (let i = m.from; i < m.to; i++) {
          const r = E.simulateTable(m.deal, m.board, m.cards, E.FIELD_AGG[i % E.FIELD_AGG.length], E.EXPERT_OPT);
          self.postMessage({ type: "table", id: m.id, i, r });
        }
        self.postMessage({ type: "part", id: m.id });
      } else if (m.type === 'leads') {
        self.postMessage({ type: 'leads', id: m.id, v: E.leadValues(m.deal, m.c, m.limit, (x, v) => self.postMessage({ type: 'lead1', id: m.id, x, v })) });
      } else if (m.type === 'ana') {
        self.postMessage({ type: 'ana', id: m.id, list: E.analysePlay(m.deal, m.c, m.pl, m.seats, m.limit) });
      } else if (m.type === 'card') {
        // a robot's card, worked out here so the page stays smooth while it thinks
        self.postMessage({ type: 'card', id: m.id, c: E.aiPlay(m.g, m.seat, m.opt) });
      } else if (m.type === 'ddtable') {
        // every contract double dummy: the tricks for each declarer (N E S W) in each strain (♣ ♦ ♥ ♠ NT)
        self.postMessage({ type: 'ddtable', id: m.id, t: [0, 1, 2, 3].map(d => [0, 1, 2, 3, 4].map(s => E.ddContract(m.deal, { level: 1, strain: s, dbl: 0, decl: d }, 3e6))) });
      } else if (m.type === 'dd') {
        self.postMessage({ type: 'dd', id: m.id, key: m.key, t: E.ddContract(m.deal, m.c, m.limit || 1.5e8) });
      }
    } catch (e) { self.postMessage({ type: 'error', id: m.id, msg: String(e) }); }
  };
}

Object.assign(E, { simulateTable, workerMain, FIELD_AGG, FIELD_OPT, EXPERT_OPT });
});
