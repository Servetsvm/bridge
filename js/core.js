/* BridgePlay — core: constants, auction helpers, hand evaluation, scoring, convention card.
   Engine modules push themselves into window.BRIDGE; the page and the background worker run the same code. */
(window.BRIDGE = window.BRIDGE || []).push(function core(E) {
'use strict';
const SUIT = ['♣', '♦', '♥', '♠'], STR = ['♣', '♦', '♥', '♠', 'NT'];
const RTXT = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SEAT = ['North', 'East', 'South', 'West'];
const S = c => (c / 13) | 0, R = c => c % 13, pd = s => (s + 2) % 4, sideOf = s => s & 1;
const B = (l, s) => (l - 1) * 5 + s, LV = b => ((b / 5) | 0) + 1, ST = b => b % 5;
const isNum = c => typeof c === 'number';
const VULT = [0, 1, 2, 3, 1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2];
const vulOf = (board, seat) => { const v = VULT[(board - 1) % 16]; return v === 3 || (v === 1 && sideOf(seat) === 0) || (v === 2 && sideOf(seat) === 1); };
const dealerOf = b => (b - 1) % 4;
const callTxt = c => c === 'P' ? 'Pass' : c === 'X' ? 'X' : c === 'XX' ? 'XX' : LV(c) + STR[ST(c)];
const popc = x => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
/* random numbers; tests can fix the sequence with E.seed(n) so two versions see the same luck */
let SEED = null;
function seed(n) { SEED = n == null ? null : (n >>> 0) || 1; }
function rnd(n) {
  if (SEED !== null) { SEED ^= SEED << 13; SEED >>>= 0; SEED ^= SEED >>> 17; SEED ^= SEED << 5; SEED >>>= 0; return SEED % n; }
  const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n;
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* order-independent fingerprint of a deal (who holds which card) */
function dealKey(deal) { const o = new Array(52); deal.forEach((h, s) => h.forEach(c => { o[c] = s; })); let k = ''; for (let i = 0; i < 52; i += 3) k += String.fromCharCode(65 + o[i] * 16 + (o[i + 1] ?? 0) * 4 + (o[i + 2] ?? 0)); return k; }

/* ---- auction ---- */
function aState(auc) { let last = -1, lastSeat = -1, dbl = 0; for (const e of auc) { if (isNum(e.call)) { last = e.call; lastSeat = e.seat; dbl = 0; } else if (e.call === 'X') dbl = 1; else if (e.call === 'XX') dbl = 2; } return { last, lastSeat, dbl }; }
function legalCalls(auc, seat) {
  const st = aState(auc), o = ['P'];
  if (st.last >= 0 && st.dbl === 0 && sideOf(st.lastSeat) !== sideOf(seat)) o.push('X');
  if (st.last >= 0 && st.dbl === 1 && sideOf(st.lastSeat) === sideOf(seat)) o.push('XX');
  for (let b = st.last + 1; b < 35; b++) o.push(b);
  return o;
}
const isLegal = (auc, seat, c) => legalCalls(auc, seat).includes(c);
const auctionOver = auc => auc.length >= 4 && auc.slice(-3).every(e => e.call === 'P');
function contractOf(auc) {
  const st = aState(auc); if (st.last < 0) return null;
  const t = ST(st.last), sd = sideOf(st.lastSeat);
  const decl = auc.find(e => isNum(e.call) && ST(e.call) === t && sideOf(e.seat) === sd).seat;
  return { level: LV(st.last), strain: t, dbl: st.dbl, decl };
}

/* ---- hand evaluation ---- */
function ev(cards) {
  const len = [0, 0, 0, 0], rk = [[], [], [], []]; let hcp = 0;
  for (const c of cards) { const s = S(c), r = R(c); len[s]++; rk[s].push(r); if (r >= 9) hcp += r - 8; }
  rk.forEach(a => a.sort((x, y) => y - x));
  const pat = [...len].sort((a, b) => b - a).join('');
  const bal = ['4333', '4432', '5332'].includes(pat);
  const semi = bal || ['5422', '6322'].includes(pat);
  const lp = len.reduce((a, l) => a + Math.max(0, l - 4), 0);
  const top5 = s => rk[s].filter(r => r >= 8).length;
  const has = (s, r) => rk[s].includes(r);
  const stop = s => { const r = rk[s], l = len[s]; return r.includes(12) || (r.includes(11) && l >= 2) || (r.includes(10) && l >= 3) || (r.includes(9) && l >= 4); };
  const sup = t => { const L = len[t]; if (L < 3) return hcp + lp; let p = hcp; for (let s = 0; s < 4; s++) { if (s === t) continue; const l = len[s]; p += L >= 4 ? (l === 0 ? 5 : l === 1 ? 3 : l === 2 ? 1 : 0) : (l === 0 ? 3 : l === 1 ? 2 : l === 2 ? 1 : 0); } return p; };
  const aces = rk.reduce((a, r) => a + (r[0] === 12 ? 1 : 0), 0);
  const kc = t => aces + (t >= 0 && t < 4 && has(t, 11) ? 1 : 0);
  let longest = 3; for (let s = 3; s >= 0; s--) if (len[s] > len[longest]) longest = s;
  return { len, rk, hcp, pat, bal, semi, lp, tp: hcp + lp, top5, has, stop, sup, aces, kc, longest };
}

/* ---- scoring ---- */
function scoreOf(level, strain, dbl, vul, tricks) {
  const need = level + 6;
  if (tricks >= need) {
    const per = strain < 2 ? 20 : 30, mult = dbl === 2 ? 4 : dbl === 1 ? 2 : 1;
    const tp = (per * level + (strain === 4 ? 10 : 0)) * mult;
    let s = tp + (tp >= 100 ? (vul ? 500 : 300) : 50);
    if (level === 6) s += vul ? 750 : 500;
    if (level === 7) s += vul ? 1500 : 1000;
    if (dbl) s += dbl === 2 ? 100 : 50;
    const over = tricks - need;
    s += dbl === 0 ? over * per : over * (vul ? 200 : 100) * (dbl === 2 ? 2 : 1);
    return s;
  }
  const d = need - tricks; let s;
  if (!dbl) s = d * (vul ? 100 : 50);
  else { s = vul ? 200 + (d - 1) * 300 : (d === 1 ? 100 : d === 2 ? 300 : 500 + (d - 3) * 300); if (dbl === 2) s *= 2; }
  return -s;
}
const IMPT = [20, 50, 90, 130, 170, 220, 270, 320, 370, 430, 500, 600, 750, 900, 1100, 1300, 1500, 1750, 2000, 2250, 2500, 3000, 3500, 4000];
const imps = d => { const a = Math.abs(d); let i = 0; while (i < IMPT.length && a >= IMPT[i]) i++; return d < 0 ? -i : i; };
/* one result (from the player's side) against the field (same side): average cross-IMPs and matchpoint % */
function compare(us, field) {
  if (!field.length) return null;
  let imp = 0, mp = 0;
  for (const f of field) { imp += imps(us - f); mp += us > f ? 2 : us === f ? 1 : 0; }
  return { imp: Math.round(imp / field.length * 10) / 10, mp: Math.round(mp / (2 * field.length) * 1000) / 10 };
}

/* ---- convention card ---- */
const CONVS = [
  { k: 'twoOverOne', n: '2/1 Game Force', d: 'By an unpassed hand, a new suit at the two level over partner\'s one-level opening (1♣–2♦ excepted, 1♠–2♥ shows five hearts) is forcing to game, 12+ HCP. Over 1♥/1♠, 1NT is forcing (see Forcing 1NT). A passed hand\'s 2-level response is not forcing.' },
  { k: 'fnt', n: 'Forcing 1NT', d: 'By an unpassed hand over partner\'s 1♥/1♠ (no interference): 1NT is forcing for one round, 6-11 HCP (6-12 with 2/1). It covers balanced hands with no fit, a long minor too weak for the two level, a weak hand with a long suit of its own (bid next, to play), and a three-card limit raise (10-11: 1NT, then a jump to three of the major). Opener may not pass: 2♣/2♦ = 3+ cards (2♣ can be two with no three-card minor), 2 of the major = 6+, 2NT = 18-19 balanced, a jump = 18+ game forcing. A passed hand\'s 1NT is not forcing and its two-level new suit is 9-11, not forcing.' },
  { k: 'rkc', n: 'RKCB 1430', d: '4NT asks for five key cards (four aces + trump king). 5♣ = 1 or 4, 5♦ = 3 or 0, 5♥ = 2 without the trump queen, 5♠ = 2 with the trump queen.' },
  { k: 'rkc0314', n: 'RKCB 0314', off: 1, x: 'rkc', d: '4NT asks for five key cards (four aces + trump king). 5♣ = 0 or 3, 5♦ = 1 or 4, 5♥ = 2 without the trump queen, 5♠ = 2 with the trump queen. Replaces RKCB 1430.' },
  { k: 'gerber', n: 'Gerber', d: 'Over partner’s 1NT, 2NT or 3NT with no suit agreed, 4♣ asks for aces. 4♦ = 0 or 4, 4♥ = 1, 4♠ = 2, 4NT = 3. The asker can sign off in 4NT. With every ace held, 5♣ asks for kings: 5♦ = 0 or 4, 5♥ = 1, 5♠ = 2, 5NT = 3; then 6NT or 7NT.' },
  { k: 'bergen', n: 'Bergen Raises', d: 'Over 1♥/1♠ (not after a double or overcall): 3♣ = 4-card support, 7-9 points; 3♦ = 4-card support, 10-12 (limit raise); 3 of the major = 4-card support, 0-6 (preemptive). With 4-card support and 13+, use Jacoby 2NT or a splinter. A single raise shows 3-card support, 6-9; a 3-card limit raise goes through the forcing 1NT.' },
  { k: 'capp', n: 'Cappelletti', d: 'Over the opponents\' 1NT (direct seat): X = penalty, 15+ HCP. 2♣ = a one-suiter (6+ cards): advancer bids 2♦ to ask, overcaller passes with diamonds or names the suit. 2♦ = both majors (5-4 or longer): advancer chooses a major (a jump is invitational, 10-12). 2♥/2♠ = 5+ in that major and a 4+ minor: advancer passes, raises, or bids 2NT to ask for the minor. 2NT = both minors (5-5): advancer chooses. Not in the balancing (fourth) seat.' },
  { k: 'j2nt', n: 'Jacoby 2NT', d: '2NT over a major opening = 4+ card support, 13+ points, game forcing. Opener: 3 of a new suit = singleton or void; 4 of a new suit = a good 5-card side suit; 3 of the major = 18+ no shortness; 3NT = 15-17 no shortness; 4 of the major = minimum.' },
  { k: 'wjs', n: 'Weak Jump Shifts', d: 'A single jump in a new suit by responder (e.g. 1♦–2♠, 1♣–2♥) shows a 6+ card suit and a weak hand (3-6 HCP). It is to play; opener passes. Not after an opponent\'s double.' },
  { k: 'stayman', n: 'Stayman', d: '2♣ over 1NT (3♣ over 2NT) asks for a 4-card major. Replies: ♦ = no 4-card major, ♥ = four hearts, ♠ = four spades and not four hearts. After 2♦, 2♥/2♠ = five of that major + four of the other, invitational. If responder bids NT over 2♥, opener with four spades bids them too.' },
  { k: 'puppet', n: 'Puppet Stayman', off: 1, d: 'Over 2NT, 3♣ asks for a 4- or 5-card major (in place of Stayman). Replies: 3♦ = one or two 4-card majors, 3♥ = five hearts, 3♠ = five spades, 3NT = no 4-card major. After 3♦ responder bids the major not held: 3♥ = four spades, 3♠ = four hearts, 4♦ = both, 3NT = none, so the 2NT opener declares.' },
  { k: 'fourWay', n: '4-Way Transfers', d: 'Over 1NT: 2♦ → hearts, 2♥ → spades (Jacoby), 2♠ → clubs (opener bids 3♣), 3♣ → diamonds (opener bids 3♦). Balanced invitations go through 2♣ Stayman. 2NT = a natural invitation (8-9, no four-card major).' },
  { k: 'smolen', n: 'Smolen', d: 'After 1NT–2♣–2♦, a game-forcing hand with 5-4 in the majors bids its 4-card major at the three level: 3♥ = 4♥ + 5♠, 3♠ = 4♠ + 5♥, so the strong hand declares.' },
  { k: 'michaels', n: 'Michaels Cue Bid / Unusual 2NT', d: 'A direct cue bid of their one-level opening shows a 5-5 two-suiter, 7+ HCP: over a minor, both majors; over a major, the other major and a minor (advancer bids 2NT to ask for the minor). A jump to 2NT (Unusual) shows the two lowest unbid suits. Advancer chooses the suit; with a fit and 10+ he may jump to game.' },
  { k: 'splinter', n: 'Splinters', d: 'A double jump in a new suit over a major opening (e.g. 1♠–4♥, 1♥–3♠) = 4+ card support, a singleton or void in the bid suit, 11-15 HCP, game forcing, slam interest. Opener signs off in 4 of the major or explores slam.' },
  { k: 'texas', n: 'Texas Transfers', d: 'Over 1NT/2NT: 4♦ → 4♥, 4♥ → 4♠. A 6+ card major with game values; the strong hand (opener) declares. They stay on when the opponents double our 1NT or overcall at the two or three level; a bid in their own suit is a cue bid, not a transfer.' },
  { k: 'leb', n: 'Lebensohl', d: 'After our 1NT is overcalled at the two level: 2NT forces opener to bid 3♣ (to sign off in a suit or as a slow show). A direct three-level suit is forcing. A direct 3NT denies a stopper; 2NT then 3NT shows one. A cue bid of their suit is Stayman: directly = no stopper, via 2NT = with a stopper ("fast denies").' },
  { k: 'muider', n: "Muiderberg 2♥/2♠", off: 1, d: "A weak two-suiter: 2♥ / 2♠ = exactly five cards in the major and four or more in a minor (clubs or diamonds), 5-10 HCP. Partner: 3 of the major = to play (a preemptive raise, 3+ support), 4 of the major = game, 2NT = asks for the minor (14+ HCP; opener: 3♣ = clubs, 3♦ = diamonds), 3♣ = pass or correct (no fit for the major: opener passes with clubs, bids 3♦ with diamonds). With a six-card major the weak two goes through Multi 2♦ (or is not opened)." },
  { k: 'multi', n: "Multi 2♦ (weak)", off: 1, d: "2♦ = a weak two in either major: exactly six hearts or six spades, 5-10 HCP (never a five-card major). Partner: 2♥ = pass or correct (opener passes with hearts, bids 2♠ with spades); 2♠ = pass or correct (opener passes with spades, bids 3♥ with hearts — partner is happy at 3♥); 2NT = an artificial, strong ask (15+): opener bids 3♥ with hearts, 3♠ with spades; three of a minor = natural, to play. Not with French Standard or the Claude system (their 2♦ is the strong opening) or Precision / Polish Club (2♦ is theirs)." },
  { k: "lav", n: "Lavinthal Discards", d: "Defensive carding. The suit you discard is the one you do not want; a high card asks for the higher of the two other suits, a low card for the lower (trumps and the suit led are left out). On partner's lead a high spot card encourages, the lowest discourages." },
  { k: "udca", n: "Upside-down signals (UDCA)", off: 1, d: "Defensive carding, the most common basic approach in Norwegian bridge: \"lavt som styrke\" — a small card means I want it / I like it, a big card means I do not want it / I do not like it. When partner leads a suit, playing or discarding a small card (a 2, for example) shows that you like the suit and want partner to continue it; a big card asks for a switch. Count stays standard (high-low = an even number). Together with Lavinthal (or Odd-Even): UDCA in suit contracts, Lavinthal (Odd-Even) in notrump." },
  { k: "roman", n: "Odd-Even Discards (Roman)", off: 1, x: "lav", d: "Defensive carding. Your first discard: an odd card (3, 5, 7, 9) asks for that suit; an even card (2, 4, 6, 8, 10) does not want it and asks for one of the other two suits: a low even card (2, 4) for the lower, a high one (6, 8, 10) for the higher (trumps and the suit led are left out). On partner's lead a high spot card encourages, the lowest discourages." },
  { k: 'invMin', n: 'Inverted Minors', off: 1, d: 'By an unpassed hand over 1♣/1♦: a raise to 2 of the minor is strong (10+ points, 4+ support, 5+ for clubs, no 4-card major) and forcing one round; opener bids 2NT with a balanced minimum, shows stoppers with extras, or rebids 3 of the minor with a minimum. A jump raise to 3 is preemptive (6-9 points, 5+ support).' },
  { k: 'drury', n: 'Reverse Drury', off: 1, d: 'Reverse Drury. A passed hand answers partner\'s third/fourth-seat 1♥/1♠ with 2♣ = 3+ card support and 9-11 points. Opener rebids 2 of the major with a light or minimum opening (no game), and bids 4 of the major with a full opening.' },
  { k: 'nmf', n: 'New Minor Forcing', off: 1, d: 'After 1m–1M–1NT, responder\'s 2 of the other minor is artificial and forcing (10+): it asks opener for 3-card support of responder\'s major or the other 4-card major.' },
  { k: 'stolen', n: 'Stolen Bid Double', d: 'Our 1NT, and the next player bids exactly the call we wanted: 1NT–(2♣)–X = Stayman (asks for a 4-card major); 1NT–(2♦)–X = transfer to hearts (opener bids 2♥); 1NT–(2♥)–X = transfer to spades (opener bids 2♠). The auction then goes on as usual. A call they did not take is made as usual (1NT–(2♣)–2♦ is still a transfer). The price: no penalty double of those overcalls.' },
  { k: 'serious', n: 'Serious 3NT', off: 1, d: '2/1 game force with a major agreed at the three level (1♠–2♥–3♥, 1♥–2♣–2♥–3♥): 3NT shows real slam interest and asks partner to show his cheapest control (ace, king, singleton or void) at the four level; without one he signs off in four of the major. A direct cue bid instead of 3NT shows mild interest. The robots answer it; they do not start it themselves.' },
  { k: 'benji', n: 'Benjamin Twos', off: 1, xs: ['multi', 'flannery'], d: 'Acol (also with 2/1 and SAYC). 2♦ = the artificial game force (23+ HCP or about ten playing tricks); partner bids 2♥ to wait or shows a good five-card suit (7+). 2♣ = a strong unbalanced hand with about eight playing tricks (19-22 HCP), forcing for one round; partner bids 2♦ to wait. Weak twos only in ♥ and ♠ (no weak 2♦). Replaces the strong 2♣ and the weak 2♦.' },
  { k: 'lebw', n: 'Lebensohl after their weak two', off: 1, d: 'Their weak two (2♦, 2♥, 2♠) doubled for takeout by partner, the next player passes: 2NT is artificial and forces the doubler to bid 3♣, with a weak hand (0-7) that wants to play a suit at the three level (pass 3♣ or name the suit). A direct three-level suit is constructive, 8-11 HCP. A two-level suit stays 0-8, a jump 9-11.' },
  { k: 'precAsk', n: 'Precision Asking Bids', off: 1, d: 'Precision (C.C. Wei): after 1♣ and a positive suit reply (1♥, 1♠, 2♣, 2♦), opener\'s raise of that suit is a trump asking bid (slam interest, three-card support or more). Replies in steps: 1st = no top honour (A, K, Q); 2nd = one top honour, five cards; 3rd = two top honours, five cards; 4th = one top honour, six or more; 5th = two top honours, six or more; 6th = A K Q. Opener then asks for key cards or bids game.' },
  { k: 'chk', n: 'Checkback Stayman (Roudi)', off: 1, xs: ['nmf', 'xyz'], d: 'After 1x–1y–1NT (opener\'s 1NT rebid), responder\'s 2♣ is artificial, invitational or better: it asks for three-card support of responder\'s major or the other four-card major. Opener: 2 of responder\'s major = three-card support, minimum (3 of it = maximum); 2♥ over 1♠ = four hearts; 2♦ = minimum, no fit; 2NT = maximum, no fit. Called Checkback in Acol, Roudi in French Standard.' },
  { k: 'xyz', n: 'XYZ', off: 1, x: 'nmf', d: 'After three one-level bids by our side (1♣–1♥–1♠, 1♦–1♠–1NT…), responder\'s 2♣ forces opener to bid 2♦: responder passes with a weak hand and long diamonds, or invites (two of his major = five cards, 10-11; 2NT = 10-11 balanced). 2♦ is artificial and game forcing: opener shows three-card support for responder\'s major, four cards in the other major, six cards in his own suit, or bids 2NT. Replaces New Minor Forcing.' },
  { k: 'fsf', n: 'Fourth Suit Forcing', off: 1, d: 'When three suits have been bid by our side, responder\'s bid of the fourth suit is artificial and game forcing; it asks opener to describe further (stopper, support or extra length).' },
  { k: 'ogust', n: 'Ogust', off: 1, d: 'Over partner\'s weak two, 2NT asks: 3♣ = minimum, bad suit; 3♦ = minimum, good suit; 3♥ = maximum, bad suit; 3♠ = maximum, good suit; 3NT = solid suit (AKQ).' },
  { k: 'supx', n: 'Support Double', off: 1, d: 'After 1m–(P)–1M–(overcall below 2M), opener\'s double shows exactly three-card support for responder\'s major; a direct raise shows four.' },
  { k: 'respx', n: 'Responsive Double', off: 1, d: 'After their opening, partner\'s takeout double and their raise, a double by advancer is for takeout: 8+ points and both unbid suits (usually the majors), no clear bid.' },
  { k: 'sjs', n: 'Strong Jump Shifts', off: 1, x: 'wjs', d: 'A single jump in a new suit by responder shows a strong hand (17+ points) with a good suit and slam interest. Replaces Weak Jump Shifts.' },
  { k: 'dont', n: 'DONT', off: 1, x: 'capp', d: 'Disturb Opponents\' Notrump (Marty Bergen). Over their 1NT: X = a one-suiter (6+), advancer bids 2♣ to ask; 2♣ = clubs and a higher suit; 2♦ = diamonds and a major; 2♥ = both majors; 2♠ = spades only (natural). Advancer passes with tolerance or bids the next suit (pass or correct). Replaces Cappelletti.' },
  { k: 'flannery', n: 'Flannery 2♦', off: 1, xs: ['multi'], d: '2♦ opening = exactly five hearts and four spades, 11-15 HCP (replaces the weak 2♦ and Multi). Partner: 2♥ = to play (weak, ♥ preference); 2♠ = four or more spades, invitational (opener bids 4♠ with 14-15); 3♥ / 3♠ = invitational (opener bids game with 14-15); 4♥ / 4♠ = to play; 3♣ / 3♦ = to play, a long weak minor; 2NT = artificial game-forcing ask. Opener answers 2NT: 3♣ = three clubs (a singleton diamond), 3♦ = three diamonds (a singleton club), 3♥ = 4-5-2-2 minimum, 3♠ = 4-5-2-2 maximum, 4♣ = 4-5-0-4, 4♦ = 4-5-4-0.' },
  { k: 'voidwood', n: 'Voidwood (Exclusion Blackwood)', off: 1, d: 'With a trump suit agreed and slam in view, a jump to the five level in a new suit (where a natural bid makes no sense) shows a void in that suit and asks for key cards outside it: the ace of the void suit is not counted (four key cards: three aces + trump king). Replies in steps: 1st = 1 or 4, 2nd = 0 or 3, 3rd = 2 without the trump queen, 4th = 2 with the trump queen. Then the asker places the contract.' },
  { k: 'ghestem', n: 'Ghestem', off: 1, xs: ['michaels'], d: 'Over their one-level suit opening (direct seat), two-suiters with 5-5 or longer, 8+ HCP: 2NT = the two lowest unbid suits; a cue bid of their suit = the two highest unbid suits; 3♣ (3♦ over their 1♣) = the two extreme unbid suits (the lowest and the highest). Replaces Michaels and Unusual 2NT. Partner chooses the suit (a jump with a fit and values).' },
  { k: 'jordan', n: 'Jordan 2NT (Truscott)', off: 1, d: 'After partner\'s 1♥/1♠ opening and a takeout double by the next player, 2NT = four or more card support and at least a limit raise (10+ points). Opener with a minimum (12-14) signs off in three of the major; with more bids game.' },
  { k: 'stenberg', n: 'Stenberg 2NT', off: 1, xs: ['j2nt', 'jordan'], d: '2NT over a 1♥/1♠ opening = four or more card support, 11+ points (invitational or better), also after a takeout double. Opener: 3♣ = any minimum opening (12-14): responder with an invitation stops in three of the major, stronger bids game; with extra values (15+) 3 of a new suit = a singleton or void there (4♣ for clubs), 3NT = 15-17 balanced, 3 of the major = no shortness. After an overcall in a suit 2NT is natural. Common in Norway.' },
  { k: 'landy', n: 'Landy', off: 1, xs: ['capp', 'dont'], d: 'Over their 1NT opening, 2♣ = both majors (5-4 or longer), 8+ HCP. Partner: 2♦ = which major is longer? (overcaller bids it, 2♥ with equal length); 2♥ / 2♠ = to play; 3♥ / 3♠ = invitational with a fit; 4♥ / 4♠ = to play; 2NT = forcing ask: 3♣ = minimum, 3♦ = maximum (5-4), 3♥ / 3♠ = 5-5. Replaces Cappelletti and DONT.' },
  { k: 'minorwood', n: 'Minorwood', off: 1, d: 'With a minor suit agreed as trumps and slam interest, four of that minor (4♣ / 4♦) asks for five key cards (four aces + trump king) instead of 4NT, which stays natural. Replies in steps: 1st = 1 or 4, 2nd = 0 or 3, 3rd = 2 without the trump queen, 4th = 2 with the trump queen (over 4♦: 4♥ = 1/4, 4♠ = 0/3, 4NT = 2, 5♣ = 2 + queen). The asker can stop in five of the minor.' },
  { k: 'kokish', n: 'Kokish Relay', off: 1, d: 'After 2♣–2♦, opener\'s 2♥ = either hearts or a balanced 22-24. Responder must bid 2♠; opener then bids 2NT with 22-24 balanced (Stayman and transfers on, as over a 2NT opening) or shows hearts (3♥ = long hearts, a new suit = hearts and that suit). With Kokish, 2♣–2♦–2NT shows 25-27 balanced.' },
  { k: 'walsh', n: 'Walsh', off: 1, d: 'Over partner\'s 1♣, responder with a four-card major and a weak or invitational hand (6-11 HCP) bids the major at once, skipping diamonds: 1♦ shows longer diamonds (six or more, or five with game values) or a game-forcing hand. With both majors, 1♥. Over 1♦, 1♥ and 1♠ stay natural.' },
  { k: 'baron', n: 'Baron', off: 1, xs: ['fourWay'], d: 'Over partner\'s 1NT, 2♠ (over 2NT, 3♠) = a balanced hand with slam interest, asking opener to show four-card suits up the line (clubs first): 3♣, 3♦, 3♥, 3♠; with no four-card suit left, 3NT. Responder raises a 4-4 fit (slam if the points are there), shows his own four-card suit, or bids notrump: 4NT quantitative, 6NT with 33+ HCP together. Replaces 4-way and minor transfers.' },
  { k: 'gazilli', n: 'Gazilli', off: 1, d: 'After 1♥/1♠–1NT, opener\'s 2♣ = either a natural minimum with clubs (11-15) or any strong hand (16+). Responder: 2♦ = artificial, 8+ points (relay); with less, natural (pass with long clubs, 2 of the major = preference, a new suit = to play). After 2♦, opener: 2 of the major = the minimum with clubs; 2NT = 18-19 balanced; 3♣ / 3♦ = 16+ with that second suit; 3 of the major = 16+ with six cards in it; 2♠ over 1♥ = 16+ with four spades. Opener\'s direct jump shifts and reverses are not needed.' },
  { k: 'bwk', n: 'Blackwood 5NT king ask', off: 1, d: 'After 4NT (plain Blackwood: 5♣ = 0 or 4 aces, 5♦ = 1, 5♥ = 2, 5♠ = 3; or RKCB when it is on), holding every ace (with RKCB every key card and the trump queen), 5NT asks for kings: 6♣ = 0 or 4, 6♦ = 1, 6♥ = 2, 6♠ = 3 (with RKCB the trump king is not counted again); then the asker chooses the small or grand slam.' },
  { k: 'gamb', n: 'Gambling 3NT', off: 1, d: 'A 3NT opening shows a solid 7+ card minor (AKQ at the top) with no ace or king outside. Partner passes with stoppers, otherwise bids 4♣ (pass or correct).' },
];
CONVS.forEach(c => { if (c.x) { const o = CONVS.find(y => y.k === c.x); if (o) o.x = c.k; } });
// several conventions one excludes (Landy: Cappelletti and DONT): each turns the others off, both ways
CONVS.forEach(c => (c.xs || []).forEach(k => { const o = CONVS.find(y => y.k === k); if (o) o.xs = [...new Set([...(o.xs || []), c.k])]; }));
const convOff = k => { const c = CONVS.find(y => y.k === k); return c ? [c.x, ...(c.xs || [])].filter(Boolean) : []; };
const XINFO = {
  jtr: { n: 'Jacoby Transfer', d: 'Over 1NT, 2♦ asks opener to bid hearts and 2♥ asks for spades, so the strong hand declares. With four-card support and a maximum (17) opener super-accepts at the three level. After the transfer, a new suit at the three level is natural and game forcing.' },
  sys: { n: 'System call', d: 'An artificial call of the chosen system (Precision, Polish Club, Multi 2♦): what it shows is written above. The system is chosen on the home page (Your system) or in Settings.' },
  bw: { n: 'Blackwood', d: '4NT asks for aces: 5♣ = 0 or 4, 5♦ = 1, 5♥ = 2, 5♠ = 3.' },
  q: { n: 'Quantitative 4NT', d: 'After a notrump bid, 4NT does not ask for aces; it invites slam. Partner bids 6NT with a maximum.' },
  nego: { n: 'Negative Double', d: 'After partner opens and the opponent overcalls, double is not for penalty: it shows four cards in the unbid major and enough values to bid.' },
  takeout: { n: 'Takeout Double', d: 'A double of an opening bid: opening values, shortness in their suit and support for the other suits. Partner must bid.' },
  weak2: { n: 'Weak Two', d: '2♦/2♥/2♠ opening: a good 6-card suit, 5-10 HCP. A preemptive opening.' },
  strong2c: { n: 'Strong 2♣', d: '2♣ opening: 22+ HCP or equivalent playing strength, artificial and game forcing. 2♦ is the waiting response. After 2♣–2♦–2♥/2♠, 3♣ is the second negative (0-3 HCP); 2♣–2♦–2NT (22-24) is bid like a 2NT opening (Stayman, transfers on).' },
  cue: { n: 'Cue Bid', d: 'Bidding the opponents\' suit is not natural: it shows support for partner with a limit raise or better and is forcing.' },
  nt1: { n: '1NT Opening', d: '15-17 HCP, balanced.' },
  pre: { n: 'Preempt', d: 'An opening at the three or four level: a long suit (7+) and a weak hand, taking bidding space from the opponents.' },
  runout: { n: 'Escape after 1NT doubled', d: 'When our 1NT is doubled, a weak responder runs to a 5+ card suit; redouble shows values (9+).' },
};
/* ---- bidding systems: the base of a convention card. Each has its opening structure and notrump ranges, and
   switches on the conventions that belong to it (the player can still change any of them afterwards). ---- */
const on = (...ks) => Object.fromEntries(CONVS.map(c => [c.k, ks.includes(c.k)]));
const SYSTEMS = [
  { k: 'twoone', n: '2/1 Game Force', nt: [15, 17], nt2: [20, 21], maj5: true,
    d: '5-card majors, 15-17 1NT, weak twos, strong 2♣. An unpassed responder\'s new suit at the two level is game forcing; 1NT over a major is forcing.',
    conv: Object.fromEntries(CONVS.map(c => [c.k, !c.off || ['ogust', 'supx', 'fsf', 'xyz', 'lebw', 'serious', 'bwk'].includes(c.k)])) },
  { k: 'sayc', n: 'SAYC (Standard American Yellow Card)', nt: [15, 17], nt2: [20, 21], maj5: true,
    d: '5-card majors, 15-17 1NT, weak twos, strong 2♣, Jacoby transfers and Stayman, Blackwood. A two-level new suit is forcing for one round (10+); 1NT over a major is 6-10 and not forcing; jump shifts are strong.',
    conv: on('stayman', 'gerber', 'j2nt', 'texas', 'michaels', 'sjs', 'leb', 'lebw', 'lav', 'jordan', 'stolen') },
  { k: 'acol', n: 'Acol (British)', nt: [12, 14], nt2: [20, 22], maj5: false,
    d: '4-card majors, weak 1NT (12-14), strong 2♣ (23+ or game force), weak twos in ♦ ♥ ♠, limit raises (a raise promises four cards), 2NT 20-22, Stayman and transfers, RKCB. A two-level new suit is forcing for one round (10+).',
    conv: on('rkc', 'stayman', 'splinter', 'michaels', 'texas', 'leb', 'lebw', 'lav', 'sjs', 'stolen') },
  { k: 'svensk', n: 'Svensk (Modern Standard)', nt: [15, 17], nt2: [20, 21], maj5: false,
    d: 'Swedish Modern Standard: 4-card suits (open the longest; with two 4-card suits hearts before spades, a major before a minor), 15-17 1NT, 2NT 20-21, strong 2♣ (22+), weak twos in ♦ ♥ ♠, a raise promises four cards (limit raises), a two-level new suit 11+ (not game forcing), natural 1NT responses with Stayman (2♦/2♥/2♠ to play), Blackwood.',
    conv: on('stayman', 'bwk') },
  { k: 'sef', n: 'French Standard (SEF)', nt: [15, 17], nt2: [20, 21], maj5: true,
    d: 'Système d\'Enseignement Français: 5-card majors, "best minor" 1♣/1♦, 15-17 1NT, 2♣ strong and forcing, 2♦ artificial game force, weak 2♥/2♠. A two-level new suit is forcing for one round; RKCB.',
    conv: on('rkc', 'stayman', 'j2nt', 'texas', 'ghestem', 'landy', 'splinter', 'leb', 'lebw', 'lav', 'chk', 'stolen') },
  { k: 'precision', n: 'Precision Club', nt: [13, 15], nt2: [22, 23], maj5: true,
    d: 'Strong club: 1♣ = 16+ any shape (artificial, forcing; 1♦ = negative 0-7). Other openings 11-15: 1♦ 2+ ♦ (catch-all), 1♥/1♠ 5+, 1NT 13-15, 2♣ 6+ ♣ (or 5♣ + a 4-card major), 2♦ three-suited short in ♦ (4-4-1-4 / 4-4-0-5), weak 2♥/2♠.',
    conv: on('rkc', 'stayman', 'j2nt', 'texas', 'michaels', 'splinter', 'leb', 'lebw', 'lav', 'precAsk', 'stolen') },
  { k: 'polish', n: 'Polish Club', nt: [15, 17], nt2: [20, 21], maj5: true,
    d: 'Wspólny Język: 1♣ = (a) 12-14 balanced, (b) 15+ with long clubs, or (c) 18+ any (1♦ = negative 0-7 or a waiting reply). 1♦ 4+ ♦ unbalanced, 1♥/1♠ 5+, 1NT 15-17, 2♣ 6+ ♣ 11-15, 2♦ Multi (a weak two in ♥ or ♠), 2♥/2♠ weak.',
    conv: on('rkc', 'stayman', 'j2nt', 'texas', 'michaels', 'splinter', 'leb', 'lebw', 'lav', 'gazilli', 'stolen') },
];
const sysOf = k => SYSTEMS.find(s => s.k === k) || SYSTEMS[0];
/* default card = the player's own card; conventions marked off start disabled */
const ALL_ON = Object.fromEntries(CONVS.map(c => [c.k, !c.off]));
const SAYC = Object.fromEntries(CONVS.map(c => [c.k, ['gerber', 'j2nt', 'stayman'].includes(c.k)]));
const convInfo = k => CONVS.find(c => c.k === k) || XINFO[k] || null;

Object.assign(E, { SUIT, STR, RTXT, SEAT, S, R, pd, sideOf, B, LV, ST, isNum, vulOf, dealerOf, callTxt, popc, rnd, seed, shuffle, dealKey,
  aState, legalCalls, isLegal, auctionOver, contractOf, ev, scoreOf, imps, compare, CONVS, XINFO, ALL_ON, SAYC, convInfo, SYSTEMS, sysOf, convOff });
});
