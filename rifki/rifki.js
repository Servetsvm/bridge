/* ♛ Rıfkı / King — four players, each for themself; 20 hands. In turn each player chooses the game of the hand:
   a penalty game (no tricks −50 each, no hearts −30 each, no kings or jacks −60 each, no queens −100 each,
   Rıfkı: the king of hearts −320, the last two tricks −180 each) or a trump game (+50 each trick).
   Everyone chooses 2 trump games and 3 penalty games; each penalty game is played twice in all.
   The rules engine (RK.*) works without a page, so it can be tested in node; the screen is RIFKI.open().
   Cards: 0..51, suit = c / 13 | 0 (0 ♠, 1 ♥, 2 ♦, 3 ♣), rank = c % 13 (0 = 2 … 12 = A).
   Seats: 0 you (South), 1 West, 2 North, 3 East; play goes 0 → 1 → 2 → 3. */
(function (root) {
  'use strict';
  const SU = ['♠', '♥', '♦', '♣'], RK_ = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
  const suit = c => (c / 13) | 0, rank = c => c % 13;
  const HK = 13 + 11;   // the king of hearts
  const PEN = ['el', 'kupa', 'erkek', 'kiz', 'rifki', 'son2'];
  const ALL = { el: 650, kupa: 390, erkek: 480, kiz: 400, rifki: 320, son2: 360, koz: 650 };   // what a whole hand gives out
  // the points one card is worth in a penalty game (the trick itself is the penalty in No tricks / the last two)
  function cardPen(k, c) {
    if (k === 'kupa') return suit(c) === 1 ? 30 : 0;
    if (k === 'erkek') return rank(c) === 11 || rank(c) === 9 ? 60 : 0;
    if (k === 'kiz') return rank(c) === 10 ? 100 : 0;
    if (k === 'rifki') return c === HK ? 320 : 0;
    return 0;
  }
  // the points of a trick for whoever takes it (negative: a penalty)
  function trickPts(g, cards, ti) {
    if (g.k === 'koz') return 50;
    if (g.k === 'el') return -50;
    if (g.k === 'son2') return ti >= 11 ? -180 : 0;
    return -cards.reduce((s, c) => s + cardPen(g.k, c), 0);
  }
  function shuffle(rnd) {
    const d = [...Array(52).keys()];
    for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return [0, 1, 2, 3].map(p => d.slice(p * 13, p * 13 + 13).sort(cmpCard));
  }
  // a hand sorted for the eye: ♠ ♥ ♣ ♦ (black and red in turn), high to low
  const SORD = [0, 1, 3, 2];
  function cmpCard(a, b) { return SORD[suit(a)] - SORD[suit(b)] || rank(b) - rank(a); }
  function newGame(rnd) {
    return { v: 1, n: 1, phase: 'choose', hist: [], used: { el: 0, kupa: 0, erkek: 0, kiz: 0, rifki: 0, son2: 0 },
      pk: [0, 1, 2, 3].map(() => ({ koz: 0, ceza: 0 })), hands: shuffle(rnd), g: null, trick: [], lead: 0, turn: 0,
      ti: 0, won: [[], [], [], []], tw: [0, 0, 0, 0], played: [], broken: false, last: null };
  }
  const chooserOf = n => (n - 1) % 4;
  // what a player may choose now: 2 trump games and 3 penalty games each, each penalty game twice in all
  // ♥K alone in someone's hand (their only heart): King of hearts cannot be chosen this hand
  const hkAlone = G => (G.hands || []).some(h => h.includes(HK) && h.filter(c => suit(c) === suit(HK)).length === 1);
  // loose: replaying moves written by older versions (which did not know the rule above)
  function options(G, p, loose) {
    const pk = G.pk[p], o = [];
    if (pk.ceza < 3) for (const k of PEN) if (G.used[k] < 2) o.push({ k });
    if (pk.koz < 2) for (let s = 0; s < 4; s++) o.push({ k: 'koz', s });
    if (!loose && hkAlone(G)) { const f = o.filter(x => x.k !== 'rifki'); if (f.length) return f; }
    return o;
  }
  function choose(G, g) {
    const p = chooserOf(G.n);
    G.g = g; if (g.k === 'koz') G.pk[p].koz++; else { G.pk[p].ceza++; G.used[g.k]++; }
    G.phase = 'play'; G.lead = p; G.turn = p; G.trick = []; G.ti = 0; G.won = [[], [], [], []]; G.tw = [0, 0, 0, 0]; G.played = []; G.broken = false; G.last = null; G.s2 = [];
    G.vd = [0, 0, 0, 0]; G.nk = [0, 0, 0, 0];   // what the robots remember: the suits each player has shown out of; who cannot hold ♥K
  }
  /* the cards a player may play:
     - follow suit; with none of it: in a trump game a trump if you have one, in Rıfkı the king of hearts if you have it;
     - lead: no heart in No hearts and Rıfkı (no trump in a trump game) until one has been played, unless you have nothing else */
  function legal(G, p) {
    const h = G.hands[p], g = G.g;
    if (G.trick.length) {
      const ls = suit(G.trick[0].c), f = h.filter(c => suit(c) === ls);
      if (f.length) return mustBeat(G, f);
      if (g.k === 'koz') { const t = h.filter(c => suit(c) === g.s); if (t.length) return mustBeat(G, t); }
      if (g.k === 'rifki' && h.includes(HK)) return [HK];
      return h.slice();
    }
    const ban = (g.k === 'kupa' || g.k === 'rifki') ? 1 : g.k === 'koz' ? g.s : -1;
    if (ban >= 0 && !G.broken) { const ok = h.filter(c => suit(c) !== ban); if (ok.length) return ok; }
    return h.slice();
  }
  // trump games: you must go over the card that is winning the trick when you can (follow higher, overtrump)
  function mustBeat(G, set) {
    if (G.g.k !== 'koz') return set;
    const tr = G.g.s, w = G.trick.find(x => x.p === winnerOf(G, G.trick)).c;
    const up = set.filter(c => suit(c) === suit(w) ? rank(c) > rank(w) : suit(c) === tr);
    return up.length ? up : set;
  }
  function winnerOf(G, trick) {
    const ls = suit(trick[0].c), tr = G.g.k === 'koz' ? G.g.s : -1;
    let w = trick[0];
    for (const x of trick.slice(1)) {
      const a = suit(x.c), b = suit(w.c);
      if (a === b ? rank(x.c) > rank(w.c) : a === tr) w = x;
    }
    return w.p;
  }
  // is the hand over before its 13 tricks (everything that costs has been taken)?
  function doneEarly(G) {
    const k = G.g.k; if (k === 'el' || k === 'son2' || k === 'koz') return false;
    const left = [0, 1, 2, 3].reduce((s, p) => s + G.hands[p].reduce((t, c) => t + cardPen(k, c), 0), 0);
    return left === 0;
  }
  // play a card; returns 'trick' when the trick is full (collect() then), else null
  function play(G, p, c) {
    if (G.phase !== 'play' || G.turn !== p || G.trick.length >= 4) throw new Error('not your turn');
    if (!legal(G, p).includes(c)) throw new Error('illegal card');
    if (G.trick.length) {   // a player who does not follow has none of the suit (in trumps: none of the trumps either, if not trumped)
      const ls = suit(G.trick[0].c);
      if (suit(c) !== ls) {
        const vd = G.vd || (G.vd = [0, 0, 0, 0]), nk = G.nk || (G.nk = [0, 0, 0, 0]);
        vd[p] |= 1 << ls;
        if (G.g.k === 'koz' && suit(c) !== G.g.s) vd[p] |= 1 << G.g.s;
        if (G.g.k === 'rifki' && c !== HK) nk[p] = 1;
      }
    }
    G.hands[p] = G.hands[p].filter(x => x !== c);
    G.trick.push({ p, c }); G.played.push(c);
    if ((G.g.k === 'kupa' || G.g.k === 'rifki') && suit(c) === 1) G.broken = true;
    if (G.g.k === 'koz' && suit(c) === G.g.s) G.broken = true;
    if (G.trick.length === 4) return 'trick';
    G.turn = (p + 1) % 4; return null;
  }
  function collect(G) {
    const w = winnerOf(G, G.trick), cards = G.trick.map(x => x.c);
    G.won[w].push(...cards); G.tw[w]++;
    if (G.g.k === 'son2' && G.ti >= 11) G.s2.push(w);
    const pts = trickPts(G.g, cards, G.ti);
    G.last = { w, cards: G.trick.slice(), pts };
    G.ti++; G.trick = []; G.lead = w; G.turn = w;
    if (G.ti === 13 || doneEarly(G)) endHand(G);
    return w;
  }
  // the points each player took in this hand (also while it is played)
  function handPts(G) {
    const out = [0, 0, 0, 0];
    if (!G.g) return out;
    // tricks are added as they are taken: count them again from the won cards and trick counts
    for (let p = 0; p < 4; p++) {
      if (G.g.k === 'koz') out[p] = 50 * G.tw[p];
      else if (G.g.k === 'el') out[p] = -50 * G.tw[p];
      else if (G.g.k !== 'son2') out[p] = -G.won[p].reduce((s, c) => s + cardPen(G.g.k, c), 0);
    }
    if (G.g.k === 'son2') for (const x of (G.s2 || [])) out[x] -= 180;
    return out;
  }
  function endHand(G) {
    G.phase = 'handEnd';
    G.hist.push({ k: G.g.k, s: G.g.s, ch: chooserOf(G.n), pts: handPts(G) });
  }
  function nextHand(G, rnd) {
    if (G.n >= 20) { G.phase = 'over'; return; }
    G.n++; G.hands = shuffle(rnd); G.g = null; G.trick = []; G.phase = 'choose'; G.s2 = [];
  }
  const totals = G => G.hist.reduce((t, h) => t.map((v, i) => v + h.pts[i]), [0, 0, 0, 0]);

  /* ---------- the robots ---------- */
  // the cards not yet played that are not in this hand
  const outside = (G, p) => { const o = []; for (let q = 0; q < 4; q++) if (q !== p) o.push(...G.hands[q]); return o.sort((a, b) => a - b); };
  // the cards with the others as a 52-flag table, kept for one decision (the same G and player, nothing played since)
  let oc = { G: null, p: -1, n: -1, f: null };
  function outFlags(G, p) {
    const n = G.played.length + G.trick.length + 100 * (G.n || 0);
    if (oc.G !== G || oc.p !== p || oc.n !== n) { const f = new Uint8Array(52); for (let q = 0; q < 4; q++) if (q !== p) for (const c of G.hands[q]) f[c] = 1; oc = { G, p, n, f }; }
    return oc.f;
  }
  // how many cards of this suit, higher than c, are still out (with the other players)
  const higherOut = (G, p, c) => { const f = outFlags(G, p), b = suit(c) * 13; let n = 0; for (let r = rank(c) + 1; r < 13; r++) n += f[b + r]; return n; };
  const lowerOut = (G, p, c) => { const f = outFlags(G, p), b = suit(c) * 13; let n = 0; for (let r = 0; r < rank(c); r++) n += f[b + r]; return n; };
  // does the trick that is being played cost whoever takes it (with this card in it)?
  function trickCost(G, extra) {
    const cards = G.trick.map(x => x.c).concat(extra == null ? [] : [extra]);
    if (G.g.k === 'el') return 50;
    if (G.g.k === 'son2') return G.ti >= 11 ? 180 : 0;
    return cards.reduce((s, c) => s + cardPen(G.g.k, c), 0);
  }
  // the robot's card: each card it may play is tried on many deals of the cards it cannot see (as they may lie,
  // given who has shown out of which suit), each played out to the end; the card that costs least on average
  function botPlay(G, p) {
    const L = legal(G, p); if (L.length === 1) return L[0];
    if (RK.mcN > 0) { try { return mcPlay(G, p, L, RK.mcN); } catch (e) {} }
    return quickPlay(G, p, L);
  }
  function quickPlay(G, p, L) {
    L = L || legal(G, p); if (L.length === 1) return L[0];
    return G.g.k === 'koz' ? botKoz(G, p, L) : botPen(G, p, L);
  }
  // a deal of the unseen cards to the other players that agrees with what was seen
  function sampleHands(G, p, rnd) {
    const un = outside(G, p), vd = G.vd || [0, 0, 0, 0], nk = G.nk || [0, 0, 0, 0];
    const others = [0, 1, 2, 3].filter(q => q !== p);
    const can = (q, c) => !(vd[q] >> suit(c) & 1) && !(c === HK && nk[q]);
    for (let tries = 0; tries < 30; tries++) {
      const room = {}; others.forEach(q => { room[q] = G.hands[q].length; });
      const out = { [p]: G.hands[p].slice() }; others.forEach(q => { out[q] = []; });
      // the cards with the fewest places first
      const cs = un.map(c => ({ c, r: rnd(), n: others.filter(q => can(q, c)).length })).sort((a, b) => a.n - b.n || a.r - b.r);
      let ok = true;
      for (const { c } of cs) {
        const qs = others.filter(q => room[q] > 0 && can(q, c));
        if (!qs.length) { ok = false; break; }
        let x = rnd() * qs.reduce((s, q) => s + room[q], 0), q = qs[0];
        for (const y of qs) { x -= room[y]; if (x < 0) { q = y; break; } }
        out[q].push(c); room[q]--;
      }
      if (ok) return [0, 1, 2, 3].map(q => out[q]);
    }
    // nothing fits (should not happen): deal without the rules
    const d = un.slice().sort(() => rnd() - 0.5), h = [0, 1, 2, 3].map(q => q === p ? G.hands[p].slice() : []);
    others.forEach(q => { for (let i = 0; i < G.hands[q].length; i++) h[q].push(d.pop()); });
    return h;
  }
  const cloneG = (G, hands) => ({ g: G.g, n: G.n, hands, trick: G.trick.slice(), lead: G.lead, turn: G.turn, ti: G.ti,
    won: G.won.map(w => w.slice()), tw: G.tw.slice(), played: G.played.slice(), broken: G.broken, last: null, s2: (G.s2 || []).slice(),
    vd: (G.vd || [0, 0, 0, 0]).slice(), nk: (G.nk || [0, 0, 0, 0]).slice(), hist: [], phase: 'play', pk: G.pk, used: G.used });
  function playOut(S) {
    while (S.phase === 'play') {
      if (S.trick.length === 4) { collect(S); continue; }
      const q = S.turn; if (play(S, q, quickPlay(S, q)) === 'trick') collect(S);
    }
    return handPts(S);
  }
  function mcPlay(G, p, L, n) {
    const rnd = RK.mcRand || Math.random, sum = L.map(() => 0), t0 = Date.now();
    // at least n deals; then more while there is time (a fast phone thinks deeper, a slow one is not kept waiting)
    for (let i = 0; i < n || (i < RK.mcMax && Date.now() - t0 < RK.mcMs); i++) {
      const hands = sampleHands(G, p, rnd);
      L.forEach((c, j) => { const S = cloneG(G, hands.map(h => h.slice())); if (play(S, p, c) === 'trick') collect(S); sum[j] += playOut(S)[p]; });
    }
    let best = 0; for (let j = 1; j < L.length; j++) if (sum[j] > sum[best]) best = j;
    return L[best];
  }
  function botPen(G, p, L) {
    const k = G.g.k, pen = c => cardPen(k, c), last = G.trick.length === 3;
    // the last two in Son iki: the danger is the trick itself late in the hand; early, high cards go away freely
    const late = k !== 'son2' || G.ti >= 9;
    if (!G.trick.length) {
      // lead: a card someone else will most likely beat; keep away from leading what costs
      if (!late) return L.reduce((a, b) => rank(b) > rank(a) ? b : a);   // Son iki, early: get rid of the high cards
      let best = null, bs = -1e9;
      for (const c of L) {
        const hi = higherOut(G, p, c), lo = lowerOut(G, p, c);
        const s = (hi ? 30 + hi * 3 : -100) - pen(c) * (hi ? 0.4 : 1.5) - rank(c) * 1.5 + (lo === 0 && hi ? 8 : 0);
        if (s > bs) { bs = s; best = c; }
      }
      return best;
    }
    const ls = suit(G.trick[0].c), wc = G.trick.reduce((w, x) => suit(x.c) === ls && rank(x.c) > rank(w) ? x.c : w, G.trick[0].c);
    if (suit(L[0]) === ls) {
      const under = L.filter(c => rank(c) < rank(wc)), over = L.filter(c => rank(c) > rank(wc));
      // last to play and the trick costs nothing even with my card: take it with the highest (a safe way to lose a high card)
      if (last && late && over.length) {
        const free = over.filter(c => trickCost(G, c) === 0);
        if (free.length) return free.reduce((a, b) => rank(b) > rank(a) ? b : a);
      }
      if (!late) return L.reduce((a, b) => rank(b) > rank(a) ? b : a);
      if (under.length) return under.reduce((a, b) => (pen(b) - pen(a)) || (rank(b) - rank(a)) > 0 ? b : a);   // the highest that still loses (a costly one first)
      // every card wins it: the last player takes it with the highest that costs nothing; before, the lowest (someone may still go over)
      if (last) { const z = L.filter(c => !pen(c)); return (z.length ? z : L).reduce((a, b) => z.length ? (rank(b) > rank(a) ? b : a) : (pen(b) < pen(a) ? b : a)); }
      const z = L.filter(c => !pen(c)); return (z.length ? z : L).reduce((a, b) => rank(b) < rank(a) ? b : a);
    }
    // none of the suit: away with what costs, else the most dangerous high card (in the shortest suit)
    const len = s => G.hands[p].filter(c => suit(c) === s).length;
    let best = null, bs = -1e9;
    for (const c of L) { const s = pen(c) * 10 + rank(c) * 2 - len(suit(c)) + (higherOut(G, p, c) === 0 ? -6 : 0); if (s > bs) { bs = s; best = c; } }
    return best;
  }
  function botKoz(G, p, L) {
    const tr = G.g.s, lo = a => a.reduce((x, y) => rank(y) < rank(x) ? y : x), hi = a => a.reduce((x, y) => rank(y) > rank(x) ? y : x);
    if (!G.trick.length) {
      const top = L.filter(c => higherOut(G, p, c) === 0);
      const tTop = top.filter(c => suit(c) === tr);
      if (tTop.length) return hi(tTop);
      if (top.length) return hi(top);
      const len = s => G.hands[p].filter(c => suit(c) === s).length;
      const side = L.filter(c => suit(c) !== tr);
      const pool = side.length ? side : L;
      return pool.reduce((a, b) => len(suit(b)) > len(suit(a)) || (len(suit(b)) === len(suit(a)) && rank(b) < rank(a)) ? b : a);
    }
    const w = winnerOf(G, G.trick), wc = G.trick.find(x => x.p === w).c, last = G.trick.length === 3;
    const beats = c => suit(c) === suit(wc) ? rank(c) > rank(wc) : suit(c) === tr;
    const win = L.filter(beats);
    if (win.length) {
      if (last) return lo(win);
      const safe = win.filter(c => suit(c) === tr ? true : higherOut(G, p, c) === 0);
      return safe.length ? (suit(safe[0]) === tr ? lo(safe) : hi(safe)) : (suit(win[0]) === tr ? lo(win) : hi(win));
    }
    const side = L.filter(c => suit(c) !== tr);
    return lo(side.length ? side : L);
  }
  // the robots' choice of the game: what this hand is likely to cost (or give) them, against the average share
  function evalOption(G, p, g) {
    const h = G.hands[p], bySuit = [0, 1, 2, 3].map(s => h.filter(c => suit(c) === s));
    const len = s => bySuit[s].length, has = (s, r) => bySuit[s].some(c => rank(c) === r);
    if (g.k === 'koz') {
      let t = 0;
      for (let s = 0; s < 4; s++) {
        const n = len(s);
        if (has(s, 12)) t += 1; if (has(s, 11) && n >= 2) t += s === g.s ? 0.9 : 0.7; if (has(s, 10) && n >= 3) t += s === g.s ? 0.6 : 0.35;
        if (s === g.s) t += Math.max(0, n - 3) * 0.85 + (n >= 5 ? 0.5 : 0);
        else if (n <= 1 && len(g.s) >= 4) t += (2 - n) * 0.4;   // ruffs
      }
      return t * 50 - 162.5;
    }
    const high = c => rank(c) >= 9;
    const danger = (s, r) => { const n = len(s); const below = bySuit[s].filter(c => rank(c) < r).length; return n === 0 ? 0 : below >= 3 ? 0.15 : below === 2 ? 0.3 : below === 1 ? 0.55 : 0.85; };
    let loss = 0;
    if (g.k === 'el') loss = h.reduce((s, c) => s + (rank(c) === 12 ? 0.9 : rank(c) === 11 ? 0.6 : rank(c) === 10 ? 0.35 : rank(c) === 9 ? 0.15 : 0), 0) * 50 + [0, 1, 2, 3].reduce((s, x) => s + Math.max(0, len(x) - 4) * 20, 0);
    if (g.k === 'kupa') loss = bySuit[1].reduce((s, c) => s + (high(c) ? 1.3 : 0.6), 0) * 30 + h.filter(c => suit(c) !== 1 && rank(c) === 12).length * 25;
    if (g.k === 'erkek') for (let s = 0; s < 4; s++) { if (has(s, 11)) loss += 60 * danger(s, 11); if (has(s, 9)) loss += 60 * danger(s, 9) * 0.7; if (has(s, 12)) loss += 20; }
    if (g.k === 'kiz') for (let s = 0; s < 4; s++) { if (has(s, 10)) loss += 100 * danger(s, 10); if (has(s, 12) || has(s, 11)) loss += 18; }
    if (g.k === 'rifki') loss = (has(1, 11) ? 320 * danger(1, 11) : 0) + (has(1, 12) ? 90 : 0) + (len(1) <= 1 && !has(1, 11) ? -30 : 0) + 50;
    if (g.k === 'son2') loss = h.reduce((s, c) => s + (rank(c) >= 11 ? 1 : 0), 0) * 25 + [0, 1, 2, 3].reduce((s, x) => s + Math.max(0, len(x) - 4) * 35, 0);
    return ALL[g.k] / 4 - loss;
  }
  // the choice played out: each game the robot may choose, on deals of the other hands, against its fair share
  function mcChoose(G, p, n) {
    const rnd = RK.mcRand || Math.random, o = options(G, p), sum = o.map(() => 0), t0 = Date.now();
    for (let i = 0; i < n || (i < RK.mcMax / 4 && Date.now() - t0 < RK.mcMs); i++) {
      const hands = sampleHands({ hands: G.hands }, p, rnd);
      o.forEach((g, j) => {
        const S = { n: G.n, hands: hands.map(h => h.slice()), hist: [], used: { ...G.used }, pk: G.pk.map(x => ({ ...x })), phase: 'choose' };
        choose(S, g); sum[j] += playOut(S)[p] - (g.k === 'koz' ? ALL.koz : -ALL[g.k]) / 4;
      });
    }
    let best = 0; for (let j = 1; j < o.length; j++) if (sum[j] > sum[best]) best = j;
    return o[best];
  }
  function botChoose(G, p) {
    if (RK.mcC > 0) { try { return mcChoose(G, p, RK.mcC); } catch (e) {} }
    const o = options(G, p); let best = o[0], bs = -1e9;
    for (const g of o) { const v = evalOption(G, p, g); if (v > bs) { bs = v; best = g; } }
    return best;
  }

  const RK = { SU, RK_, suit, rank, HK, PEN, ALL, cardPen, trickPts, shuffle, cmpCard, newGame, chooserOf, options, hkAlone, choose, legal, winnerOf,
    play, collect, handPts, nextHand, totals, botPlay, quickPlay, botChoose, evalOption, doneEarly, sampleHands, mcN: 32, mcC: 16, mcMs: 350, mcMax: 256, mcRand: null };
  root.RK = RK;
  if (typeof module !== 'undefined') module.exports = RK;
})(typeof window !== 'undefined' ? window : globalThis);
