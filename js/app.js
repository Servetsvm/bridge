/* BridgePlay — screen, game flow, field comparison and settings. */
'use strict';
/* errors on a player's device are reported to the robots' Worker (/err): what went wrong, where, the version and the
   browser, never a name; at most a few a visit, and none from a test server on this computer */
(() => {
  const URL_ = 'https://bridge-bots.bridgeplay.workers.dev/err', seen = new Set(); let left = 5, ver = '';
  try { caches.keys().then(k => { ver = (k.find(x => /^bridge-v\d+$/.test(x)) || '').replace('bridge-', ''); }).catch(() => {}); } catch (e) {}
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:') return;
  const send = (msg, src, line, stack) => {
    msg = String(msg || '').slice(0, 300); if (!msg || left <= 0 || /^Script error\.?$|ResizeObserver loop|Load failed|NetworkError|Failed to fetch|AbortError|The operation was aborted/i.test(msg)) return;
    src = String(src || '').replace(location.origin, '').replace(/\?.*$/, '') + (line ? ':' + line : '');
    if (src && /^(chrome|moz|safari)-extension:|^https?:/.test(src)) return;   // another site's or an extension's
    const k = msg + src; if (seen.has(k)) return; seen.add(k); left--;
    let lang = ''; try { lang = (typeof SET !== 'undefined' && SET.lang) || ''; } catch (e) {}
    try { fetch(URL_, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msg, src, ver, lang, stack: String(stack || '').slice(0, 1200), ua: navigator.userAgent.slice(0, 120), page: location.pathname.slice(0, 80), app: 'app' }) }).catch(() => {}); } catch (e) {}
  };
  window.addEventListener('error', e => { if (e && e.message) send(e.message, e.filename, e.lineno, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', e => { const r = e && e.reason; send(r && r.message || String(r), r && r.fileName || '', 0, r && r.stack); });
})();
const E = {}; for (const f of window.BRIDGE) f(E);
const { SUIT, STR, RTXT, SEAT, S, R, pd, sideOf, B, LV, ST, isNum, vulOf, dealerOf, callTxt, legalCalls, isLegal, auctionOver, contractOf, ev, scoreOf } = E;

let SET = { style: "classic", seat: 2, speed: 1, expl: true, auto: true, mode: 'IMP', opp: 'same', sfx: true, conv: { ...E.ALL_ON } };
let G = null, HIST = [], BOARD = 0, timer = null, wdog = null;
// T_FORCE: a language for a moment (Servet's robot reports are always Turkish)
let T_FORCE = null;
function T(s, ...a) { let r = (I18N[T_FORCE || SET.lang] || {})[s] || s; a.forEach((v, i) => { r = r.split('{' + i + '}').join(v); }); return r; }

// the version of the app (the same number as in sw.js), shown at the bottom of Settings
const APP_V = 518;
let SEAT_AB = 'NESW';
// a robot bid explanation in the chosen language: the phrases of BID_PH, longest first, whole words only
const BID_RE = {};
function bidTxt(t) {
  const L = T_FORCE || SET.lang || "en", col = ["en", "tr", "no", "es", "fr", "it", "de", "ru", "pl", "zh", "sv", "fi"].indexOf(L);
  if (col < 1 || !t || typeof BID_PH === "undefined") return t;
  let r = BID_RE[L];
  if (!r) {
    const map = new Map(BID_PH.map(p => [p[0].toLowerCase(), p[col]]));
    const keys = [...map.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    // older iPhones (Safari before 16.4) have no look-behind: the same words matched without it (the user: problems on iPhones)
    let re; try { re = new RegExp('(?<!\\p{L})(' + keys.join('|') + ')(?!\\p{L})', 'giu'); } catch (e) { re = new RegExp('(^|[^\\p{L}])(' + keys.join('|') + ')(?!\\p{L})', 'giu'); re.pre = 1; }
    r = BID_RE[L] = { map, re };
  }
  const tr = w => { const v = r.map.get(w.toLowerCase()); if (v == null) return w; return w[0] !== w[0].toLowerCase() && v ? v[0].toUpperCase() + v.slice(1) : v; };
  const out = r.re.pre ? String(t).replace(r.re, (m, a, w) => a + tr(w)) : String(t).replace(r.re, tr);
  return out.replace(/ {2,}/g, " ").replace(/ ([,:;)])/g, "$1").replace(/\( /g, "(").trim();
}
// a language not loaded yet (the site loads the visitor's own only): its file is fetched, the screen is drawn again
const LANG_LOAD = {};
function loadLang(L) {
  if (!L || L === 'en' || (typeof I18N !== 'undefined' && I18N[L])) return Promise.resolve();
  return LANG_LOAD[L] || (LANG_LOAD[L] = new Promise(res => { const s = document.createElement('script'); s.src = 'js/lang/' + L + '.js'; s.onload = () => res(); s.onerror = () => { delete LANG_LOAD[L]; res(); }; document.head.appendChild(s); }));
}
// put the chosen language's seats, convention names/descriptions and system descriptions on the screen
// conventions that exclude each other are never on together: a card saved with both keeps the one the player chose
// (the one that is off by default), the other is switched off
function convFix(cv) {
  const ks = E.CONVS.map(c => c.k).filter(k => cv[k]).sort((a, b) => (E.ALL_ON[a] ? 1 : 0) - (E.ALL_ON[b] ? 1 : 0));
  for (const k of ks) if (cv[k]) E.convOff(k).forEach(o => { cv[o] = false; });
  return cv;
}
function applyLang() {
  { const L = SET.lang; if (L && L !== 'en' && !I18N[L]) loadLang(L).then(() => { if (SET.lang === L && I18N[L]) { applyLang(); document.querySelectorAll('[data-lang]').forEach(el => { el.dataset.lang = ''; }); if (typeof render === 'function') render(); } }); }
  const L = SET.lang || 'en'; document.documentElement.lang = L === 'no' ? 'nb' : L;
  if (typeof Net !== "undefined" && Net.ensureDaily) Net.ensureDaily();
  SEAT.splice(0, 4, ...(SEAT_T[L] || SEAT_T.en)); SEAT_AB = SEAT_AB_T[L] || 'NESW';
  const C = CONV_T[L] || {};
  for (const c of [...E.CONVS, ...Object.entries(E.XINFO).map(([k, v]) => Object.assign(v, { k: v.k || k }))]) {
    if (c._n == null) { c._n = c.n; c._d = c.d; }
    const t = C[c.k]; c.n = c._n; c.d = t ? t[1] : c._d;   // the international (English) name in every language
  }
  const S = SYS_T[L] || {};
  for (const s of E.SYSTEMS) { if (s._d == null) s._d = s.d; s.d = S[s.k] || s._d; }
}
const ui = { selLvl: 0, hintBid: null, hintCard: null, lastExpl: null, toast: null, confirmNew: 0, overlay: null, resTab: 'list' };
const online = () => typeof Net !== "undefined" && Net.on;
const guest = () => typeof Net !== "undefined" && Net.guest;
// your seat (a tournament, and the system table watched, always from South); a spectator has no seat of their own (meSeat -1)
const U = () => (G && G.ct ? G.ct.seat : guest() ? Net.st.seat : G && (G.champ || G.rtv) ? 2 : G && G.tour && G.tour.table == null ? (G.tour.seat ?? 2) : SET.seat);
const meSeat = () => (guest() && Net.st.watching ? -1 : G && G.watch ? -1 : U());
const delay = () => G && G.watch ? 1700 : [1100, 650, 250][SET.speed];   // watching the robots: slowly, to follow every card
const $ = id => document.getElementById(id);
const red = s => s === 1 || s === 2;
const symHtml = s => s === 4 ? "NT" : `<span class="sym s${s}${red(s) ? " red" : ""}">${STR[s]}</span>`;
const callHtml = c => isNum(c) ? LV(c) + symHtml(ST(c)) : callTxt(c);
/* enlarges and colours the suit symbols inside a text */
const symText = t => String(t || "").replace(/[♣♦♥♠]/g, ch => `<span class="sym s${"♣♦♥♠".indexOf(ch)}${ch === "♥" || ch === "♦" ? " red" : ""}">${ch}</span>`);
const conKey = c => c ? `${LV(B(c.level, c.strain))}${symHtml(c.strain)}${c.dbl === 1 ? 'X' : c.dbl === 2 ? 'XX' : ''} ${SEAT_AB[c.decl]}` : 'Pass';
const conId = c => c ? `${c.level}${c.strain}${c.dbl}${c.decl}` : 'P';
const fmtSigned = v => (v > 0 ? '+' : '') + v;

function sideCards() {
  // our side (you and your robot partner) bids our system; the opponents the same, or SAYC
  const ours = { conv: { ...SET.conv }, agg: 0, sys: SET.sys || 'twoone' }, opp = SET.opp === 'same' ? { conv: { ...SET.conv }, agg: 0, sys: SET.sys || 'twoone' } : { conv: { ...E.SAYC }, agg: 0, sys: 'sayc' };
  const c = [null, null]; c[sideOf(U())] = ours; c[1 - sideOf(U())] = opp;
  // at an online table the other side bids the system of the player sitting there (their robot partner too)
  if (typeof Net !== 'undefined' && online() && !guest()) {
    const card = x => (Net.st.psys && Net.st.psys[x]) || (Net.st.profs && Net.st.profs[x]) || null;
    const side = 1 - sideOf(U()), s = [0, 1, 2, 3].find(x => sideOf(x) === side && Net.st.seats[x] && Net.st.seats[x] !== 'host' && card(x) && card(x).sys && E.SYSTEMS.some(y => y.k === card(x).sys));
    if (s != null) { const p = card(s); c[side] = { conv: { ...(p.conv || E.sysOf(p.sys).conv) }, agg: 0, sys: p.sys }; }
  }
  return c;
}

/* ================= persistence ================= */
const SEEN_KEY = 'bridge-table-seen';
let SEEN = new Set();
function loadSeen() { try { SEEN = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch (e) { SEEN = new Set(); } }
function saveSeen() { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...SEEN].slice(-30000))); } catch (e) {} }
// the convention card's time: set when the base system or a convention changes, so the newer card wins across devices
var CARD_CK = null;
function cardSeen() { CARD_CK = cardCk(); }
const cardCk = () => (SET.sys || '') + JSON.stringify(SET.conv || {});
function save() {
  { const ck = cardCk(); if (CARD_CK !== null && ck !== CARD_CK) SET.cardTs = Date.now(); CARD_CK = ck; }
  if (online() && Net.host) Net.broadcast();
  const slim = HIST.map((h, i) => (i < HIST.length - 60 ? { ...h, deal: undefined, fieldList: undefined, auc: undefined, pl: undefined } : h));
  Store.saveLocal({ SET, G: guest() ? Net.st.savedG : (G && (G.phase === "idle" || G.rtv) ? ui.saved || null : G), HIST: slim, BOARD });
}
// a first visit opens in the visitor's language: the first of the browser's languages we have, else the
// language of the country the device's time zone is in, else English (nothing is sent anywhere to find it)
function detectLang() {
  const have = LANGS.map(([v]) => v);
  const of = l => { l = String(l || '').toLowerCase(); const b = /^(nb|nn|no)\b/.test(l) ? 'no' : l.slice(0, 2); return have.includes(b) ? b : null; };
  for (const l of (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])) { const v = of(l); if (v) return v; }
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { }
  const TZ = { 'Europe/Istanbul': 'tr', 'Asia/Istanbul': 'tr', 'Asia/Nicosia': 'tr', 'Asia/Famagusta': 'tr', 'Europe/Oslo': 'no', 'Arctic/Longyearbyen': 'no', 'Europe/Stockholm': 'sv', 'Europe/Helsinki': 'fi', 'Europe/Mariehamn': 'fi',
    'Europe/Madrid': 'es', 'Atlantic/Canary': 'es', 'America/Mexico_City': 'es', 'America/Argentina/Buenos_Aires': 'es', 'America/Bogota': 'es', 'America/Lima': 'es', 'America/Santiago': 'es', 'America/Caracas': 'es', 'America/Montevideo': 'es',
    'Europe/Paris': 'fr', 'Europe/Brussels': 'fr', 'Europe/Luxembourg': 'fr', 'Europe/Monaco': 'fr', 'Europe/Rome': 'it', 'Europe/San_Marino': 'it', 'Europe/Vatican': 'it',
    'Europe/Berlin': 'de', 'Europe/Vienna': 'de', 'Europe/Zurich': 'de', 'Europe/Busingen': 'de', 'Europe/Moscow': 'ru', 'Europe/Minsk': 'ru', 'Asia/Almaty': 'ru', 'Europe/Kaliningrad': 'ru', 'Europe/Samara': 'ru', 'Europe/Volgograd': 'ru', 'Asia/Yekaterinburg': 'ru', 'Asia/Novosibirsk': 'ru', 'Asia/Vladivostok': 'ru',
    'Europe/Warsaw': 'pl', 'Asia/Shanghai': 'zh', 'Asia/Chongqing': 'zh', 'Asia/Urumqi': 'zh', 'Asia/Hong_Kong': 'zh', 'Asia/Macau': 'zh', 'Asia/Taipei': 'zh' };
  return TZ[tz] || 'en';
}
// the country the visitor is in (looked up once, the same lookup as the visitor statistics) wins over the browser:
// a first visit is re-set to that country's language as soon as it is known, unless the player has picked one
const CTRY_LANG = { TR: 'tr', CY: 'tr', NO: 'no', SJ: 'no', ES: 'es', MX: 'es', AR: 'es', CO: 'es', PE: 'es', CL: 'es', VE: 'es', UY: 'es', EC: 'es', BO: 'es', PY: 'es', CR: 'es', PA: 'es', DO: 'es', GT: 'es', HN: 'es', SV: 'es', NI: 'es', CU: 'es', PR: 'es',
  FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', SN: 'fr', CI: 'fr', IT: 'it', SM: 'it', VA: 'it', DE: 'de', AT: 'de', CH: 'de', LI: 'de', RU: 'ru', BY: 'ru', KZ: 'ru', KG: 'ru', PL: 'pl', CN: 'zh', TW: 'zh', HK: 'zh', MO: 'zh' };
window.addEventListener('load', () => langFromCountry());
function langFromCountry() {
  if (!SET.langAuto || typeof Net === 'undefined' || !Net.country) return;
  Net.country().then(c => {
    const v = c && CTRY_LANG[c];
    if (!v || !SET.langAuto || v === SET.lang) return;
    SET.lang = v; applyLang(); Store.saveSettings(SET); save(); render();
  });
}
/* the season: results played before it are kept aside on the device (bridge-hist-arch), not shown or counted */
const SEASON_TS = 1793116092089;   // 27 October 2026
const oldSeason = h => !h || !(h.ts >= SEASON_TS);
function seasonArchive(L) {
  if (!L || !L.length) return;
  try { const a = JSON.parse(localStorage.getItem('bridge-hist-arch') || '[]'), have = new Set(a.map(h => h && h.id)); for (const h of L) if (h && !have.has(h.id)) a.push(h); localStorage.setItem('bridge-hist-arch', JSON.stringify(a)); }
  catch (e) { try { localStorage.setItem('bridge-hist-arch-' + Date.now(), JSON.stringify(L.map(h => h && { ...h, deal: undefined, auc: undefined, pl: undefined, fieldList: undefined }))); } catch (x) {} }
}
function seasonStart() {
  const old = HIST.filter(oldSeason);
  if (old.length) { seasonArchive(old); HIST = HIST.filter(h => !oldSeason(h)); }
  // once on this device: its tournament list and the leaderboard it has seen start again
  let done = null; try { done = localStorage.getItem('bridge-season'); } catch (e) {}
  if (done !== String(SEASON_TS)) {
    try { const t = localStorage.getItem('bridge-tours'); if (t) localStorage.setItem('bridge-tours-arch', t); localStorage.removeItem('bridge-tours'); localStorage.removeItem('bridge-rated'); localStorage.setItem('bridge-season', String(SEASON_TS)); } catch (e) {}
    if (typeof Net !== 'undefined') { Net.st.rated = {}; Net.st.tours = {}; Net.st.tres = {}; }   // already read by the lobby
  }
  if (old.length) save();
}
function load(d) {
  d = d || Store.loadLocal();
  if (d) { SET = Object.assign(SET, d.SET || {}); G = d.G || null; HIST = d.HIST || []; BOARD = d.BOARD || 0; }
  if (G && G.phase === "lobby") G = null; // an online waiting room is not restored after a restart
  seasonStart();
  SET.conv = convFix({ ...E.ALL_ON, ...(SET.conv || {}) }); bwkMine(); CARD_CK = cardCk(); fixedSet();
  if (!SET.lang) { SET.lang = detectLang(); SET.langAuto = true; }
  // a language page's Play button (/bridge/no/ → ?lang=no) opens the app in that language, as if picked by hand
  try {
    const q = new URLSearchParams(location.search), ql = q.get('lang');
    if (ql && LANGS.some(([v]) => v === ql)) { SET.lang = ql; SET.langAuto = false; }
    // a lesson's Practise button (?prac=puppet): that convention goes on the card and the practice panel opens
    const qp = q.get('prac'); if (qp && /^[a-zA-Z0-9]{2,20}$/.test(qp)) window.PRAC_Q = qp;
    if (q.has('lang') || q.has('prac')) { q.delete('lang'); q.delete('prac'); history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); }
  } catch (e) {}
  applyLang();
  // the player card's "joined" date (the first day this device played; from the oldest board for old players) and logins
  if (!SET.joined) { const t0 = Math.min(Date.now(), ...HIST.map(h => h.ts || Date.now())); SET.joined = new Date(t0).toISOString().slice(0, 10); }
  SET.logins = (SET.logins || 0) + 1;
  loadSeen();
  for (const h of HIST) if (h.deal) SEEN.add(E.dealKey(h.deal));
}
function mergeCloud(recs, settings) {
  const have = new Set(HIST.map(h => h.id)), inCloud = new Set(recs.map(r => r.id));
  for (const h of HIST) if (!inCloud.has(h.id)) Store.saveRec(h);
  for (const r of recs) if (!have.has(r.id) && !oldSeason(r)) HIST.push(r);   // not the boards from before the season
  HIST.sort((a, b) => (a.ts || 0) - (b.ts || 0));
  if (settings) { SET = Object.assign(SET, settings); SET.conv = convFix({ ...E.ALL_ON, ...(SET.conv || {}) }); }
  if (SET.seatHome != null) { SET.seat = SET.seatHome; delete SET.seatHome; }   // the seat you had before an online table moved you (the app was closed there)
  BOARD = Math.max(BOARD, ...HIST.map(h => h.board || 0));
  save(); render();
}

/* ================= sync with the online database (after each board) ================= */
function scheduleSync() { if (typeof Net !== "undefined" && Net.cloudSyncSoon) Net.cloudSyncSoon(); }

/* ================= virtual field (background worker) ================= */
/* the virtual field: 4 expert robot tables play the same deal in a background worker;
   double-dummy checks run in a third worker that is restarted for every new board, so nothing waits behind an old job */
const FIELD_N = 4, FIELD_PARTS = 1;
const Field = {
  live: {}, fw: [], dw: null, ddBoard: null, src: null,
  mk() {
    try {
      // the fast solver (js/dds.js) goes in too when the page has it
      if (!this.src) this.src = URL.createObjectURL(new Blob([(typeof ddsFactory === 'function' ? ddsFactory.toString() + '\n' : '') + 'const E={};\n' + window.BRIDGE.map(f => '(' + f.toString() + ')(E);').join('\n') + '\n(' + E.workerMain.toString() + ')(E);'], { type: 'text/javascript' }));
      const w = new Worker(this.src);
      w.onmessage = e => this.onmsg(e.data);
      return w;
    } catch (e) { return null; }
  },
  // the fast solver on the page too (claims and quick checks); the robots use it in their workers
  init() { if (typeof ddsFactory === 'function') ddsFactory().then(m => E.ddsUse(m)).catch(() => {}); },
  start(g) {
    const f = { tables: [], n: FIELD_N, done: false, dd: {}, normC: null, parts: 0, t0: Date.now() };
    g.field = f; this.live[g.id] = { f, deal: g.deal, board: g.board };
    this.fw.forEach(w => w && w.terminate()); this.fw = [];
    const per = Math.ceil(FIELD_N / FIELD_PARTS);
    for (let p = 0; p < FIELD_PARTS; p++) {
      const w = this.mk(), msg = { type: 'field', id: g.id, deal: g.deal, board: g.board, cards: g.cards, from: p * per, to: Math.min(FIELD_N, (p + 1) * per) };
      if (!w) { this.fallback(msg); continue; }
      w.onerror = () => this.partDone(g.id);
      this.fw.push(w); w.postMessage(msg);
    }
    // safety net: if a worker is stopped by the phone, finish with the tables we have
    clearTimeout(this.watch); this.watch = setTimeout(() => { const L = this.live[g.id]; if (L && !L.f.done) { L.f.parts = FIELD_PARTS - 1; this.partDone(g.id); } }, 6 * 60000);
  },
  partDone(id) {
    const L = this.live[id]; if (!L || L.f.done) return;
    if (++L.f.parts >= FIELD_PARTS) this.onmsg({ type: 'fieldDone', id });
  },
  dd(id, key, deal, c) {
    if (this.ddBoard !== id || !this.dw) { if (this.dw) this.dw.terminate(); this.dw = this.mk(); this.ddBoard = id; if (this.dw) this.dw.onerror = () => this.onmsg({ type: 'dd', id, key, t: null }); }
    if (this.dw && key === 'table') { this.dw.postMessage({ type: 'ddtable', id, deal }); return; }
    if (key === 'table') return;   // without a worker: no lessons (too slow on the page)
    if (this.dw) this.dw.postMessage({ type: 'dd', id, key, deal, c, limit: 1.2e8 });   // most deals need a few million nodes; about one in forty needs 30-40 million
    else setTimeout(() => this.onmsg({ type: 'dd', id, key, t: E.ddContract(deal, c, 1.5e6) }), 50);
  },
  fallback(msg) {
    let i = msg.from;
    const step = () => {
      if (i >= msg.to) { this.partDone(msg.id); return; }
      const r = E.simulateTable(msg.deal, msg.board, msg.cards, E.FIELD_AGG[i % E.FIELD_AGG.length]);
      this.onmsg({ type: 'table', id: msg.id, i, r }); i++; setTimeout(step, 30);
    };
    setTimeout(step, 500);
  },
  // the robots' bidding lessons of a board: its double-dummy table against the field's contracts
  lessons(id, L, f, tab) { const les = bidLessons(L.deal, L.board, f.tables, tab); if (les.length && typeof Net !== 'undefined') les.forEach((x, i) => Net.roboBid(id, i, L.deal, L.board, { ...x, rv: ROBOT_LEARNED[0].v }).catch(() => {})); },
  onmsg(m) {
    const L = this.live[m.id]; if (!L) return; const f = L.f;
    if (m.type === 'table') f.tables.push(m.r);
    if (m.type === 'part') { this.partDone(m.id); return; }
    if (m.type === 'fieldDone' && !f.done) {
      f.done = true;
      const cnt = {}; let best = null;
      for (const t of f.tables) { if (t.passed) continue; const k = conId(t.c); cnt[k] = (cnt[k] || 0) + 1; if (!best || cnt[k] > cnt[conId(best)]) best = t.c; }
      f.normC = best;
      if (best) this.dd(m.id, 'norm', L.deal, best);
      if (!f.ddt) { f.ddt = 1; this.dd(m.id, 'table', L.deal, null); }   // the double-dummy table (and the robots' bidding lessons)
      else if (f.dd.tab && !online() && !f.les) { f.les = 1; this.lessons(m.id, L, f, f.dd.tab); }   // the table came first: the lessons now
      { const r = RHIST.find(h => h.id === m.id); if (r) { applyField(r, f); r.normC = f.normC ? { ...f.normC } : null; saveRH(); scheduleSync(); } }
      const e = HIST.find(h => h.id === m.id);
      if (e) { applyField(e, f); Store.saveRec(e); scheduleSync(); if (e.tour && e.tour.table == null) tourSend(e); }
    }
    if (m.type === 'dd') { f.dd[m.key] = m.t; const e = HIST.find(h => h.id === m.id); if (e) e.dd = { ...f.dd }; const r = RHIST.find(h => h.id === m.id); if (r) { r.dd = { ...f.dd }; saveRH(); scheduleSync(); } }
    if (m.type === 'ddtable') {
      f.dd.tab = m.t; const e = HIST.find(h => h.id === m.id); if (e) { e.dd = { ...f.dd }; Store.saveRec(e); } const r = RHIST.find(h => h.id === m.id); if (r) { r.dd = { ...f.dd }; saveRH(); }
      if (f.done && !online() && !f.les) { f.les = 1; this.lessons(m.id, L, f, m.t); }
      if (G && G.id === m.id && G.phase === 'done') render();
      return;
    }
    if (m.type === 'error') this.partDone(m.id);
    if (G && G.id === m.id) { save(); if (ui.overlay === 'end') showEnd(); if (G.phase === 'done') render(); else renderBar(); }
  },
};
/* ---- checking the card play after the board (double dummy, in a background worker) ---- */
/* ---- the championship: rounds of 8 boards, the same for everyone, played whenever you like (each round once, from
   South). Every result is compared with all the other players' on that board, in IMPs and matchpoints; a board no one
   else has played yet counts against the robot tables until someone does. The ranking is per board over all boards. ---- */
const CH = { tree: null, at: 0, p: null };
const champLive = () => !!(G && G.champ && (G.phase === 'bid' || G.phase === 'play'));
function champDeal(r, b) {
  E.seed(((Math.imul(r, 2654435761) ^ 0x5bd1e995) + Math.imul(b, 40503)) >>> 0 || 1);
  const d = E.shuffle([...Array(52).keys()]); E.seed(null);
  return [0, 1, 2, 3].map(k => d.slice(k * 13, k * 13 + 13));
}
// the championship from the database (read again after a minute, or when asked)
function champLoad(force) {
  if (typeof Net === 'undefined' || !Net.Cloud.on) return Promise.resolve(CH.tree);
  if (!force && CH.tree && Date.now() - CH.at < 60000) return Promise.resolve(CH.tree);
  if (CH.p) return CH.p;
  return CH.p = Net.champGet().then(t => { CH.tree = t || {}; CH.at = Date.now(); const L = champRank(CH.tree); CH.leader = L.length ? L[0].k : null; return CH.tree; }).catch(() => CH.tree).finally(() => { CH.p = null; render(); });
}
/* the ranking: for every player, each board compared with every other player's result on it (IMP: the average of the
   IMPs against each; MP: the share of them beaten, ties half); alone on a board: the robot tables' figures */
function champRank(tree) {
  const P = {};
  for (const [r, R] of Object.entries(tree || {})) for (const [b, B] of Object.entries(R || {})) {
    const L = Object.entries(B || {}).filter(([, x]) => x && typeof x.us === 'number');
    for (const [k, x] of L) {
      const p = P[k] || (P[k] = { k, name: x.n || k, n: 0, imp: 0, mp: 0, rounds: {}, last: 0 });
      const o = L.filter(([j]) => j !== k).map(([, y]) => y.us);
      let imp, mp;
      if (o.length) { imp = o.reduce((a, v) => a + E.imps(x.us - v), 0) / o.length; mp = 100 * o.reduce((a, v) => a + (x.us > v ? 1 : x.us === v ? 0.5 : 0), 0) / o.length; }
      else if (x.fi != null) { imp = x.fi; mp = x.fm != null ? x.fm : 50; }
      else continue;
      p.n++; p.imp += imp; p.mp += mp; p.rounds[r] = (p.rounds[r] || 0) + 1; p.last = Math.max(p.last, x.ts || 0);
    }
  }
  return Object.values(P).filter(p => Object.values(p.rounds).some(n => n >= 8)).map(p => ({ ...p, ai: p.imp / p.n, am: p.mp / p.n }))
    .sort((a, b) => b.ai - a.ai || b.am - a.am);
}
// where you are: the round you are in (a board or more played) or the next one open to you
function champWhere(tree, myIp) {
  const me = Net.fbKey(myNm()), R = tree || {}, max = Math.max(0, ...Object.keys(R).map(Number).filter(Boolean));
  for (let r = 1; r <= max + 1; r++) {
    const done = [1, 2, 3, 4, 5, 6, 7, 8].filter(b => R[r] && R[r][b] && R[r][b][me]);
    if (done.length === 8) continue;
    if (done.length) return { r, b: [1, 2, 3, 4, 5, 6, 7, 8].find(b => !done.includes(b)), n: done.length };
    // a round someone else played from this internet connection is not yours (the same boards would be known)
    const used = myIp && Object.values(R[r] || {}).some(B => Object.entries(B || {}).some(([k, x]) => k !== me && x && x.ip === myIp));
    if (used) continue;
    return { r, b: 1, n: 0 };
  }
  return { r: max + 1, b: 1, n: 0 };
}
async function startChamp() {
  if (!myNm()) { flash(T('Sign in with your name first.'), 2500); return; }
  if (typeof Net === 'undefined' || !Net.Cloud.on) { flash(T('The championship needs the online database.'), 2800); return; }
  if (online()) { flash(T('Close the online table first'), 2000); return; }
  flash('🏆 ' + T('Loading…'), 1200);
  let [tree, ip] = await Promise.all([champLoad(true), Net.ipTag()]);
  if (!tree) tree = await champLoad(true);   // a read already under way (from the home page) may have failed: once more
  if (!tree) { flash(T('The championship needs the online database.'), 2800); return; }
  // a board finished here but not in the database yet counts as played
  const w = champWhere(tree, ip && ip.ip);
  if (G && G.champ && G.champ.r === w.r && G.phase === 'done' && G.champ.b === w.b) w.b++;
  if (w.b > 8) { flash(T('Round {0} finished', w.r), 2500); showChamp(); return; }
  ui.saved = null; closeOv(); Net.st.soloPub = false;
  ui.champNext = { r: w.r, b: w.b };
  newBoard(champDeal(w.r, w.b), w.b);
  Net.shareInfo();
  flash('🏆 ' + T('Championship') + ' · ' + T('Round {0}', w.r) + ' · ' + w.b + '/8', 2400);
}
function champSend(e) {
  const c = e.c ? [e.c.level, e.c.strain, e.c.dbl || 0, e.c.decl] : null;
  const x = { us: e.us || 0, c, t: e.tricks ?? null, ...(e.imp != null ? { fi: e.imp, fm: e.mp } : {}) };
  Net.champPut(e.champ.r, e.champ.b, x).then(() => { CH.at = 0; champLoad(true); }).catch(() => flash(T('Your championship result could not be sent — check the connection.'), 3500));
}
/* ---- the months of the championship (UTC months, the same for everyone) ---- */
const MONTH_MIN = 40;
const ymOf = ts => { const d = new Date(ts); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; };
const ymStart = ym => Date.UTC(Math.floor(ym / 100), ym % 100 - 1, 1), ymNext = ym => (ym % 100 === 12 ? ym + 89 : ym + 1);
const ymName = ym => new Date(ymStart(ym) + 864e5).toLocaleDateString(SET.lang || 'en', { month: 'long', year: 'numeric', timeZone: 'UTC' });
// a period's ranking (from a to z): its boards, each compared with the other results on that board in by z; min: the
// boards needed to win it (a month: MONTH_MIN)
function monthRank(tree, ym) { return periodRank(tree, ymStart(ym), ymStart(ymNext(ym)), MONTH_MIN); }
function periodRank(tree, a, z, min) {
  const P = {};
  for (const R of Object.values(tree || {})) for (const B of Object.values(R || {})) {
    const L = Object.entries(B || {}).filter(([, x]) => x && typeof x.us === 'number' && x.ts < z);
    for (const [k, x] of L) {
      if (x.ts < a) continue;
      const o = L.filter(([j]) => j !== k).map(([, y]) => y.us);
      let imp, mp;
      if (o.length) { imp = o.reduce((s, v) => s + E.imps(x.us - v), 0) / o.length; mp = 100 * o.reduce((s, v) => s + (x.us > v ? 1 : x.us === v ? 0.5 : 0), 0) / o.length; }
      else if (x.fi != null) { imp = x.fi; mp = x.fm != null ? x.fm : 50; } else continue;
      const p = P[k] || (P[k] = { k, name: x.n || k, n: 0, imp: 0, mp: 0 }); p.n++; p.imp += imp; p.mp += mp;
    }
  }
  const L = Object.values(P).map(p => ({ ...p, ai: p.imp / p.n, am: p.mp / p.n, ok: p.n >= (min || 0) }));
  const q = L.filter(p => p.ok);
  return { all: L.sort((x, y) => y.ai - x.ai), imp: q.slice().sort((x, y) => y.ai - x.ai).slice(0, 3), mp: q.slice().sort((x, y) => y.am - x.am).slice(0, 3) };
}
// every closed month with its champions (newest first), worked out once per reading of the championship
function champMonths(tree) {
  if (CH.monthsFor === CH.at && CH.months) return CH.months;
  let first = null; for (const R of Object.values(tree || {})) for (const B of Object.values(R || {})) for (const x of Object.values(B || {})) if (x && x.ts && (!first || x.ts < first)) first = x.ts;
  const out = [], now = ymOf(Date.now());
  if (first) for (let ym = ymOf(first); ym < now; ym = ymNext(ym)) { const r = monthRank(tree, ym); if (r.imp.length || r.mp.length) out.unshift({ ym, imp: r.imp, mp: r.mp }); }
  CH.months = out; CH.monthsFor = CH.at; return out;
}
// a player's trophies (🥇🥈🥉 of each month, IMP and MP)
function trophiesOf(name) {
  if (!CH.tree) return [];
  const k = Net.fbKey(name), out = [];
  for (const m of champMonths(CH.tree)) for (const kind of ['imp', 'mp']) { const i = m[kind].findIndex(p => p.k === k); if (i >= 0) out.push({ ym: m.ym, kind, place: i + 1 }); }
  return out;
}
const MEDAL = ['🏆', '🥈', '🥉'];
const trophyTxt = t => MEDAL[t.place - 1] + ' ' + T(t.place === 1 ? '{0} · {1} champion' : t.place === 2 ? '{0} · {1}, 2nd place' : '{0} · {1}, 3rd place', ymName(t.ym), t.kind.toUpperCase());
// last month's champions carry a golden name and 🏆 for this month
function champMark(name) {
  if (!CH.tree || !name) return '';
  const m = champMonths(CH.tree)[0]; if (!m || ymNext(m.ym) !== ymOf(Date.now())) return '';
  const k = Net.fbKey(name); return (m.imp[0] && m.imp[0].k === k) || (m.mp[0] && m.mp[0].k === k) ? ' 🏆' : '';
}
// the trophy cabinet on a player card
function trophyHtml(name) {
  const L = trophiesOf(name); if (!L.length) return '';
  return `<div class="trophies"><div class="tropht">🏆 ${T('Trophy cabinet')}</div>${L.map(t => `<div class="troph p${t.place}">${esc(trophyTxt(t))}</div>`).join('')}</div>`;
}
// the administrator hears once when a month has closed with its champions
/* ---- the rank card: ♣2 … ♠A ---- */
const RK_S = '♣♦♥♠', RK_R = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'], RK_GATE = [0, 50, 200, 500];
// the highest card the boards played allow: within each suit the 13 cards are spread over its boards (♣ 0-50, ♦ 50-200,
// ♥ 200-500); from 500 boards every card up to ♠K
function rankCap(boards) {
  for (let s = 0; s < 3; s++) { const a = RK_GATE[s], z = RK_GATE[s + 1]; if (boards < z) return s * 13 + Math.min(12, Math.floor((boards - a) * 13 / (z - a))); }
  return 50;
}
// the boards needed for a card (inverse of rankCap)
const boardsFor = i => { const s = Math.floor(i / 13); if (s >= 3) return RK_GATE[3]; const a = RK_GATE[s], z = RK_GATE[s + 1]; return a + Math.ceil((i % 13) * (z - a) / 13); };
const rankTxt = i => RK_S[Math.floor(i / 13)] + RK_R[i % 13];
// a player's card from the profile (rating, boards) and the trophies; the championship's leader holds ♠A
function cardRank(p, name) {
  if (!p) return null;
  const rt = p.rtn ? p.rt : 1350, boards = p.per && p.per[4] ? p.per[4][0] || 0 : p.n || 0;
  const tro = name ? trophiesOf(name) : [], bonus = tro.reduce((a, t) => a + (t.place === 1 ? 3 : 1), 0);
  const base = Math.max(0, Math.min(50, Math.round((rt - 1350) / 8)));
  const cap = rankCap(boards);   // experience: every player starts at ♣2 and climbs with the boards played
  let i = Math.min(base + bonus, cap, 50);
  if (name && CH.leader && CH.leader === Net.fbKey(name)) i = 51;
  return { i, cap, boards, rt, bonus, base };
}
const rankChip = r => r ? `<span class="rkc s${Math.floor(r.i / 13)}" data-rank="1" role="button" tabindex="0" title="${T('Rank card')}">${rankTxt(r.i)}</span>` : '';
// what the rank card means (tap any card)
function showRankHelp() {
  const me = typeof Net !== 'undefined' ? cardRank(Net.prof(), myNm()) : null;
  const row = (s, txt) => `<tr><td><span class="rkbig s${s}">${RK_S[s]}</span></td><td>${txt}</td></tr>`;
  openOv('rank', `<h2>${T('Rank card')}</h2>
    <div class="muted">${T('Every player is a card, from ♣2 (the lowest) to ♠A (the highest): 52 steps. Your rating and the boards you have played decide it; trophies add steps that stay.')}</div>
    <table class="res"><tbody>${row(0, T('Beginning: the first {0} boards', RK_GATE[1]))}${row(1, T('Intermediate: from {0} boards', RK_GATE[1]))}${row(2, T('Advanced: from {0} boards', RK_GATE[2]))}${row(3, T('Expert: from {0} boards — ♠A only for the championship\'s leader', RK_GATE[3]))}</tbody></table>
    <div class="muted">${T('Every 8 rating points is one card higher. A month\'s championship +3 cards, 2nd or 3rd place +1, for good.')}</div>
    ${me ? `<div class="grp"><span>${T('Your card')}</span>${rankBig(Net.prof(), myNm())}</div>` : ''}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
const rankOf = (p, name) => rankChip(cardRank(p, name));
// the player card: the card large, and what the next one needs
function rankBig(p, name) {
  const r = cardRank(p, name); if (!r) return '—';
  let next;
  if (r.i === 51) next = '👑 ' + T('Leader of the championship');
  else if (r.i === 50) next = T('The top card for a player: ♠A belongs to the leader of the championship.');
  else if (r.i >= r.cap) next = T('{0} more boards to reach {1}', Math.max(1, boardsFor(r.i + 1) - r.boards), rankTxt(r.i + 1));
  else { const need = Math.max(1, Math.ceil(1350 + 8 * (r.i - r.bonus + 1) - 4 - r.rt)); next = T('{0} rating points to {1}', need, rankTxt(r.i + 1)); }
  return `<span class="rkbig s${Math.floor(r.i / 13)}">${rankTxt(r.i)}</span> <small class="muted">${next}</small>`;
}
// the championship page: the standings (every player) and your rounds
async function showChamp() {
  if (ui.overlay !== 'champ') openOv('champ', `<h2>🏆 ${T('Championship')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  const tree = await champLoad(true); if (ui.overlay !== 'champ') return;
  const L = champRank(tree), me = Net.fbKey(myNm() || ''), tab = ui.chTab || 'all';
  let body;
  const per = ui.chPer || 'all';
  const perSeg = `<div class="seg" data-seg="chper">${[['day', T('Today')], ['week', T('This week')], ['month', T('This month')], ['year', T('This year')], ['all', T('All time')]].map(([v, l]) => `<button data-v="${v}" class="${per === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (tab === 'all' && per !== 'all') {
    // today, this week (from Monday), this month, this year: UTC, the same for everyone
    const d = new Date(), y = d.getUTCFullYear(), mo = d.getUTCMonth(), day = Date.UTC(y, mo, d.getUTCDate());
    const from = per === 'day' ? day : per === 'week' ? day - ((d.getUTCDay() + 6) % 7) * 864e5 : per === 'month' ? Date.UTC(y, mo, 1) : Date.UTC(y, 0, 1);
    const ym = ymOf(Date.now()), M = periodRank(tree, from, Date.now() + 1, per === 'month' ? MONTH_MIN : 0);
    body = perSeg + (per !== 'month' ? '' : `<div class="muted">${T('{0}: only this month\'s boards. At least {1} boards in the month to win it; the champions are known on the 1st.', ymName(ym), MONTH_MIN)}</div>`) + `<div class="resscroll"><table class="res"><thead><tr><th>#</th><th>${T('Player')}</th><th class="n">${T('Boards')}</th><th class="n">IMP/${T('Bd')}</th><th class="n">MP %</th></tr></thead><tbody>${M.all.map((p, i) => `<tr class="${p.k === me ? 'meRow' : ''}${p.ok ? '' : ' dim'}"><td>${i + 1}</td><td><b class="pname" data-who="${esc(p.name)}">${esc(p.name)}</b></td><td class="n">${p.n}${p.ok ? '' : ' / ' + MONTH_MIN}</td><td class="n">${fmtSigned(Math.round(p.ai * 100) / 100)}</td><td class="n">${Math.round(p.am)}%</td></tr>`).join('') || `<tr><td colspan="5">${T('No boards played yet.')}</td></tr>`}</tbody></table></div>`;
  } else if (tab === 'honour') {
    const H = champMonths(tree), cell = L => L.map((p, i) => `${MEDAL[i]} ${esc(p.name)}`).join('<br>') || '—';
    body = H.length ? `<div class="resscroll"><table class="res"><thead><tr><th>${T('Month')}</th><th>IMP</th><th>MP</th></tr></thead><tbody>${H.map(m => `<tr><td>${esc(ymName(m.ym))}</td><td>${cell(m.imp)}</td><td>${cell(m.mp)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="muted">${T('No champions yet: the first ones are known when the first month closes.')}</div>`;
  } else if (tab === 'mine') {
    const rows = [];
    for (const [r, R] of Object.entries(tree || {}).sort((a, b) => b[0] - a[0])) for (let b = 1; b <= 8; b++) {
      const B = (R || {})[b] || {}, x = B[me]; if (!x) continue;
      const o = Object.entries(B).filter(([k, y]) => k !== me && y && typeof y.us === 'number').map(([, y]) => y.us);
      const imp = o.length ? o.reduce((a, v) => a + E.imps(x.us - v), 0) / o.length : x.fi, mp = o.length ? 100 * o.reduce((a, v) => a + (x.us > v ? 1 : x.us === v ? 0.5 : 0), 0) / o.length : x.fm;
      const con = x.c ? x.c[0] + STR[x.c[1]] + (x.c[2] === 1 ? 'X' : x.c[2] === 2 ? 'XX' : '') + ' ' + SEAT_AB[x.c[3]] : T('Pass');
      rows.push(`<tr><td>${r}</td><td>${b}</td><td>${con}${x.c ? ' · ' + x.t : ''}</td><td class="n">${fmtSigned(x.us)}</td><td class="n">${o.length}</td><td class="n">${imp == null ? '—' : fmtSigned(Math.round(imp * 10) / 10)}</td><td class="n">${mp == null ? '—' : Math.round(mp) + '%'}</td></tr>`);
    }
    body = `<div class="resscroll"><table class="res"><thead><tr><th>${T('Round')}</th><th>${T('Bd')}</th><th>${T('Contract')}</th><th class="n">${T('Score')}</th><th class="n">👥</th><th class="n">IMP</th><th class="n">MP</th></tr></thead><tbody>${rows.join('') || `<tr><td colspan="7">${T('No boards played yet.')}</td></tr>`}</tbody></table></div>`;
  } else {
    body = perSeg + `<div class="resscroll"><table class="res"><thead><tr><th>#</th><th>${T('Player')}</th><th class="n">${T('Boards')}</th><th class="n">IMP/${T('Bd')}</th><th class="n">MP %</th></tr></thead><tbody>${L.map((p, i) => `<tr class="${p.k === me ? 'meRow' : ''}"><td>${i === 0 ? '👑' : i + 1}</td><td><b class="pname${champMark(p.name) ? ' champgold' : ''}" data-who="${esc(p.name)}">${esc(p.name)}${champMark(p.name)}</b> ${rankOf(Net.profOf(p.name), p.name)}</td><td class="n">${p.n}</td><td class="n">${fmtSigned(Math.round(p.ai * 100) / 100)}</td><td class="n">${Math.round(p.am)}%</td></tr>`).join('') || `<tr><td colspan="5">${T('No leader yet — finish a round to be ranked.')}</td></tr>`}</tbody></table></div>`;
  }
  openOv('champ', `<h2>🏆 ${T('Championship')}</h2>
    <div class="chintro">${T('Everyone plays the same 8 boards a round — your result is set against every other player\'s. No clock: play whenever you like. The leader wears the 👑, the month\'s best takes the trophy.')}</div>
    <div class="seg" data-seg="chtab"><button data-v="all" class="${tab === 'all' ? 'on' : ''}">${T('Standings')}</button><button data-v="honour" class="${tab === 'honour' ? 'on' : ''}">🏆 ${T('Honour roll')}</button><button data-v="mine" class="${tab === 'mine' ? 'on' : ''}">${T('My rounds')}</button></div>
    ${body}
    <div class="row2"><button class="btn gold" id="chGo">▶ ${T('Play')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
/* ---- the robots' bidding lessons: each robot table's contract against the best contract its side could make with
   all four hands open (double dummy); a lesson when it cost 4 IMPs or more: a missed game or slam, an overbid, a wrong
   contract. At most two per board (the costliest, one per auction). ---- */
const isGameC = (l, s) => s === 4 ? l >= 3 : s >= 2 ? l >= 4 : l >= 5;
// a slam that only double dummy finds is luck, not a lesson: a small slam the robots stopped short of with under 30 HCP
// between the two hands, a grand slam with under 34 (6♣ with 28 HCP when 7NT made: the cards lay right)
function lessonLuck(deal, lvl, bl, bd) {
  if (!(bl >= 6) || !(bl > lvl) || !deal || !deal[bd]) return false;
  try { const hc = E.ev(deal[bd]).hcp + E.ev(deal[(bd + 2) % 4]).hcp; return hc < (bl === 7 ? 34 : 30); } catch (e) { return false; }
}
// the same kind of contract in another strain, one trick short (4♥ down one where 3NT made, 6♦ down one where 6♥ made):
// which strain takes the extra trick depends on where the cards lie, not a lesson
const lvlCls = (l, s) => l >= 7 ? 3 : l >= 6 ? 2 : isGameC(l, s) ? 1 : 0;
function lessonStrain(lvl, st, tr, bl, bs) { return st !== bs && tr >= lvl + 5 && lvlCls(lvl, st) === lvlCls(bl, bs); }
function bidLessons(deal, board, tables, T) {
  if (!T || !tables) return [];
  const out = [], seen = new Set();
  for (const t of tables) {
    // only the tables bidding normally: the bolder and the more careful ones are there to spread the field, not lessons
    if (!t || t.passed || !t.c || !t.auc || t.agg) continue;
    const c = t.c, side = sideOf(c.decl), vul = vulOf(board, c.decl), tr = T[c.decl] && T[c.decl][c.strain]; if (tr == null) continue;
    const got = scoreOf(c.level, c.strain, c.dbl, vul, tr);
    let best = null;
    // the contracts a player would bid: the lowest level of a partscore, a game, a small slam or a grand slam
    const gl = st => st === 4 ? 3 : st >= 2 ? 4 : 5;
    for (const d of [0, 1, 2, 3]) if (sideOf(d) === side) for (let st = 0; st < 5; st++) { const k = T[d][st]; if (k == null || k < 7) continue;
      for (const l of [1, gl(st), 6, 7]) { if (k < l + 6) continue; const sc = scoreOf(l, st, 0, vul, k); if (!best || sc > best.sc) best = { l, s: st, d, sc, tr: k }; } }
    if (!best) continue;
    const loss = E.imps(best.sc - got); if (loss < 4 || lessonLuck(deal, c.level, best.l, best.d) || lessonStrain(c.level, c.strain, tr, best.l, best.s)) continue;
    const key = t.auc.map(a => a[1]).join(','); if (seen.has(key)) continue; seen.add(key);
    const kind = tr < c.level + 6 ? (best.l < c.level || !isGameC(best.l, best.s) ? 'overbid' : 'wrong') : best.l >= 6 && c.level < 6 ? 'slam' : isGameC(best.l, best.s) && !isGameC(c.level, c.strain) ? 'game' : 'wrong';
    out.push({ c, auc: t.auc, tr, best, loss, kind });
  }
  return out.sort((a, b) => b.loss - a.loss).slice(0, 2);
}
/* ---- the robots' chart: the deals given to the robots (watched), kept on this device apart from your Results ---- */
const RH_KEY = 'bridge-robot-hist';
let RHIST = (() => { try { return JSON.parse(localStorage.getItem(RH_KEY) || '[]') || []; } catch (e) { return []; } })();
const saveRH = () => { try { localStorage.setItem(RH_KEY, JSON.stringify(RHIST.slice(-300))); } catch (e) {} };
// a watched board against double dummy: the declaring side's score with the tricks taken, against the tricks the contract takes double dummy
// the four expert robot tables (playing the normal way, each hand seeing only its own cards and dummy) against double
// dummy: the tables that played the most common contract, their declarer's tricks against that contract double dummy
function robotImp(e) {
  const c = e && e.normC, v = e && e.dd ? e.dd.norm : null; if (!c || v == null || !e.fieldList) return null;
  const k = conKey(c), L = e.fieldList.filter(t => t.k === k && t.t != null); if (!L.length) return null;
  const vul = vulOf(e.board, c.decl), sc = t => scoreOf(c.level, c.strain, c.dbl, vul, t);
  return L.reduce((a, t) => a + E.imps(sc(t.t) - sc(v)), 0) / L.length;
}
function robotRating() {
  const L = RHIST.map(robotImp).filter(x => x != null).slice(-200), s = L.reduce((a, x) => a + x, 0);
  return { rt: Math.round(1500 + 150 * s / (L.length + 20)), n: L.length, avg: L.length ? s / L.length : 0 };
}
/* the robots' own cards: after a board with robots (not at an online table) the cards the robots played are checked
   double dummy in a worker of their own, one board at a time; a card that gave away tricks goes to the
   administrator's list of robot mistakes, from which the robots are improved by hand */
const RoboAna = {
  w: null, q: [],
  add(e) {
    if (!e || !e.pl || e.pl.length < 2 || !e.c || !e.deal || typeof Worker === 'undefined') return;
    this.q.push(e); if (this.q.length === 1) setTimeout(() => this.next(), 5000);
  },
  next() {
    const e = this.q[0]; if (!e) return;
    const ours = e.watch ? [] : sideOf(e.c.decl) === sideOf(e.seat) ? [e.c.decl, pd(e.c.decl)] : [e.seat];   // watched: all four were robots
    const seats = [0, 1, 2, 3].filter(s => !ours.includes(s));
    const done = list => {
      clearTimeout(this.to); this.q.shift();
      if (list && list.length) Net.roboErr(e, list).catch(() => {});
      if (this.q.length) setTimeout(() => this.next(), 1000);
      else if (this.w) { this.w.terminate(); this.w = null; }   // nothing left to check: the memory is given back
    };
    this.to = setTimeout(() => { if (this.w) { this.w.terminate(); this.w = null; } done(null); }, 180000);
    if (!this.w) this.w = Field.mk();
    if (!this.w) { done(null); return; }
    this.w.onmessage = m => { const d = m.data; if (d && d.id === e.id && d.type === 'ana') done(d.list); else if (d && d.id === e.id && d.type === 'error') done(null); };
    this.w.postMessage({ type: 'ana', id: e.id, deal: e.deal, c: e.c, pl: e.pl, seats, limit: 2e7 });
  },
};
const cardH = c => RTXT[R(c)] + symHtml(S(c));
const Ana = {
  w: null,
  run(e) {
    if (!e || !e.pl || !e.c || !e.deal || e.ana === 'run') return;
    const seats = sideOf(e.c.decl) === sideOf(e.seat) ? [e.c.decl, pd(e.c.decl)] : [e.seat];
    const done = list => { clearTimeout(this.to); e.ana = list; Store.saveRec(e); save(); this.redraw(e); };
    e.ana = 'run'; this.redraw(e);
    this.to = setTimeout(() => { if (this.w) { this.w.terminate(); this.w = null; } if (e.ana === 'run') done(null); }, 120000);
    if (!this.w) { this.w = Field.mk(); }
    if (this.w) {
      this.w.onmessage = m => { if (m.data && m.data.type === 'ana' && m.data.id === e.id) done(m.data.list); else if (m.data && m.data.type === 'error') done(null); };
      this.w.postMessage({ type: 'ana', id: e.id, deal: e.deal, c: e.c, pl: e.pl, seats, limit: 2e7 });
    } else setTimeout(() => { try { done(E.analysePlay(e.deal, e.c, e.pl, seats, 4e5)); } catch (x) { done(null); } }, 50);
  },
  redraw(e) {
    if (ui.overlay === 'end' && G && G.id === e.id) showEnd();
    else if (ui.overlay === 'rev' && ui.revId === e.id) showReview(e.id);
  },
};
// the coach's tip for a mistake: what kind of card was better in that position (from the two cards' kinds)
function coachTip(x) {
  const k = x.k || '', b = x.kb || '', place = +String(x.ctx || '').slice(2), def = String(x.ctx || '')[0] === 'F', nt = String(x.ctx || '')[1] === 'N';
  if (!k || !b) return '';
  if (S(x.c) === S(x.b) && k === b) return T('The right card in the suit: {0}, not {1}.', cardH(x.b), cardH(x.c));
  if (place === 0) {
    if (b === 'T') return T('A trump lead was better: it cuts down the ruffs.');
    if (def && b[0] === 'S' && !nt) return T('A short-suit lead was better: it can give your side a ruff.');
    if (b[0] === 'L') return T(nt ? 'Your long suit was the better lead: set up its long cards.' : 'Your long suit was the better lead here.');
    if (k === 'T') return T('A trump lead was not right here: it helped the other side.');
    return T('Another suit was the better lead: {0}.', cardH(x.b));
  }
  if (b === 'R') return T('Ruffing was better here.');
  if (k === 'R') return T('Not ruffing was better here (keep your trumps).');
  if (k === 'dh' && b === 'dx') return T('Keep your honour: discard a low card.');
  if (k[0] === 'd' && b[0] === 'd') return T('Discard from another suit: keep the cards that matter.');
  if (place === 1 && k === 'W' && b !== 'W') return T('Second hand low: keeping your high card was better.');
  if (place === 2 && b === 'W') return T('Third hand high: winning the trick (or forcing a high card) was better.');
  if (b === 'W') return T('Winning this trick was better.');
  if (k === 'W') return T('Ducking (letting this trick go) was better.');
  return T('{0} was better.', cardH(x.b));
}
function anaHtml(e) {
  if (!e || !e.pl || !e.pl.length || !e.c || !e.deal) return '';
  const a = e.ana;
  if (a === undefined && !e.anaAuto) { e.anaAuto = 1; setTimeout(() => Ana.run(e), 400); }   // the coach starts by itself
  const body = a === undefined ? `<button class="btn" data-ana="${e.id}">🔍 ${T('Check my card play')}</button><div class="muted">${T('Every card your side played is compared double dummy with the other cards it could have played.')}</div>`
    : a === 'run' ? `<div class="muted">⏳ ${T('Checking the play…')}</div>`
    : a === null ? `<div class="muted">${T('The check could not be finished on this device.')}</div>`
    : !a.length ? `<div class="okmsg">👍 ${T('No double-dummy mistakes in the card play.')}</div>`
    : `<div class="coachsum">${T('Your side lost {0} tricks in the play (double dummy).', a.reduce((n, x) => n + x.lost, 0))}</div>` + a.map(x => `<div class="anarow">${T('Trick {0}', x.t)} · ${SEAT[x.s]}: ${cardH(x.c)} → ${cardH(x.b)} <b class="pos">+${x.lost}</b>${(t => t ? `<div class="coachtip">💡 ${t}</div>` : '')(coachTip(x))}</div>`).join('') + `<div class="muted">${T('→ the better card, and how many more tricks it would have taken (double dummy).')}</div>`;
  return `<div class="grp"><span>🔍 ${T('Card play check')}</span>${body}</div>`;
}

// an individual tournament board: your side's score, and your score against the robot tables once they are done
function tourSend(e) {
  const ew = sideOf(e.seat) === 1;
  Net.tourResult(e.tour.id, e.tour.b, ew ? -e.ns : e.ns, ew ? "EW" : "", e.imp != null ? [e.imp, e.mp] : null, conTxt(e));
}
// a contract and its result in a few characters, e.g. "4♠ S +1" or "3NT× W -2"
const conTxt = e => e.to ? "ADJ" : e.passed || !e.c ? "Pass" : e.c.level + STR[e.c.strain] + (e.c.dbl === 1 ? "X" : e.c.dbl === 2 ? "XX" : "") + " " + 'NESW'[e.c.decl] + " " + (d => d > 0 ? '+' + d : d === 0 ? '=' : String(d))(e.tricks - (e.c.level + 6));
function applyField(e, f) {
  if (e.undo) return;   // a board with a move taken back: practice, not scored
  if (!f || !f.done || !f.tables.length) return;
  const fus = f.tables.map(t => sideOf(e.seat) === 0 ? t.ns : -t.ns);
  const cmp = E.compare(e.us, fus); e.imp = cmp.imp; e.mp = cmp.mp;
  e.norm = f.normC ? conKey(f.normC) : 'Pass';
  e.fieldList = f.tables.map(t => ({ k: t.passed ? 'Pass' : conKey(t.c), t: t.tricks ?? null, ns: t.ns }));
}

/* ================= game flow ================= */
/* the conventions being practised (SET.practice holds their keys, separated by commas; "" = off) */
// the basics every system plays (no switch on the card) can be practised too
const PRAC_BASICS = ['jtr', 'strong2c', 'weak2', 'nego', 'takeout', 'bw', 'cue', 'pre', 'runout'];
// Lavinthal and Roman are ways of discarding: practising them deals hands where you defend and will have to discard
const CARD_KEYS = ['lav', 'roman', 'udca'];
const pracKnown = k => E.CONVS.some(c => c.k === k) || PRAC_BASICS.includes(k);
// a deal where our side defends and one of us will likely run out of a suit and have to discard: in a suit contract a
// short side suit with few trumps, in notrump declarer's long suit against our short holding
function discardLikely(deal, c) {
  const me = U(), pa = (me + 2) % 4, L = h => [0, 1, 2, 3].map(s => h.filter(x => E.S(x) === s).length);
  const dl = [0, 1, 2, 3].map(s => L(deal[c.decl])[s] + L(deal[(c.decl + 2) % 4])[s]);
  for (const who of [me, pa]) {
    const l = L(deal[who]);
    if (c.strain === 4) { if ([0, 1, 2, 3].some(s => dl[s] >= 8 && l[s] <= 2)) return true; }
    else if (l[c.strain] <= 2 && [0, 1, 2, 3].some(s => s !== c.strain && l[s] <= 1 && dl[s] >= 6)) return true;
  }
  return false;
}
function pracList() { return String(SET.practice || '').split(',').filter(pracKnown); }
const pracName = k => k === 'jtr' ? T('Transfer') : E.convInfo(k).n;   // plain "Transfer" in the practice list
function pracNames() { return pracList().map(pracName).join(', '); }
// does a practised convention ever come up in the base system? a short search in the background, one convention at a
// time; the answer is kept per system and convention, and a "no" shows a warning under the choice. Rare conventions
// (about one deal in a thousand or fewer) are not checked: a short search would miss them even where they belong.
const PRAC_CHK = {}, PRAC_RARE = new Set(['benji', 'gerber', 'smolen', 'puppet', 'texasInt', 'fsf', 'respx', 'gamb', 'bwk', 'sjs', 'lav', 'roman', 'udca']), PRAC_Q = [];
function pracCheck(k) {
  if (PRAC_RARE.has(k)) return true;
  const key = (SET.sys || 'twoone') + ':' + k;
  if (key in PRAC_CHK) return PRAC_CHK[key];
  PRAC_CHK[key] = null;   // queued / searching
  PRAC_Q.push([key, k]); if (PRAC_Q.length === 1) setTimeout(pracProbe, 50);
  return null;
}
function pracProbe() {
  const [key, k] = PRAC_Q[0];
  // the base system was changed while this one waited: drop it (it is asked again for the new system)
  if (!key.startsWith((SET.sys || 'twoone') + ':')) { delete PRAC_CHK[key]; PRAC_Q.shift(); if (PRAC_Q.length) setTimeout(pracProbe, 0); return; }
  const cards = sideCards(), t0 = performance.now();
  const done = v => { PRAC_CHK[key] = v; PRAC_Q.shift(); if (!v) { const h = document.getElementById('hPrac'); if (h) h.innerHTML = pracHtml(); } if (PRAC_Q.length) setTimeout(pracProbe, 50); };
  const step = () => {
    if (!key.startsWith((SET.sys || 'twoone') + ':')) { delete PRAC_CHK[key]; PRAC_Q.shift(); if (PRAC_Q.length) setTimeout(pracProbe, 0); return; }
    for (let i = 0; i < 15; i++) {
      const d = E.shuffle([...Array(52).keys()]), deal = [0, 1, 2, 3].map(s => d.slice(s * 13, s * 13 + 13)), dealer = Math.floor(Math.random() * 4), auc = [];
      while (!auctionOver(auc) && auc.length < 60) { const t = (dealer + auc.length) % 4; const r = E.aiBid(auc, t, deal[t], cards); auc.push({ seat: t, call: r.call, m: r.m }); }
      if (auc.some(e => sideOf(e.seat) === sideOf(U()) && e.m && e.m.cv === k)) return done(true);
    }
    if (performance.now() - t0 > 8000) return done(false);
    setTimeout(step, 0);
  };
  step();
}
function pracWarnHtml() {
  const bad = pracList().filter(k => pracCheck(k) === false);
  return bad.length ? `<div class="prwarn">⚠ ${T('{0}: no hand with it came up in your base system — it may not be part of it.', esc(bad.map(pracName).join(', ')))}</div>` : '';
}
/* rare conventions (Gambling 3NT, Gerber, Smolen, ...) come up about once in a thousand deals or less, too seldom for
   random deals: for them the hands that make the convention possible are built first (the rest of the pack is dealt
   at random) and the auction then checks, as for any practice deal, that the convention really comes up. The roles
   follow the dealer: the first of our pair to speak is the opener. Suits: 0 ♣, 1 ♦, 2 ♥, 3 ♠; ranks 12 = ace. */
const hcpOf = h => h.reduce((a, c) => a + Math.max(0, E.R(c) - 8), 0);
const lensOf = h => { const l = [0, 0, 0, 0]; h.forEach(c => l[E.S(c)]++); return l; };
const balOf = l => l.every(x => x >= 2) && l.filter(x => x === 2).length <= 1;
const honOf = (h, s, rs) => h.filter(c => E.S(c) === s && rs.includes(E.R(c))).length;
// a hand of 13 from the cards left that passes ok, or null. shape (optional) first picks the suit lengths (from the
// natural spread of hands, kept when shape accepts them) and the cards are then drawn suit by suit: far faster for
// hands of a rare shape
const SUITS52 = [...Array(52).keys()].map(c => E.S(c));
function drawHand(left, ok, shape, tries = 20000) {
  const bySuit = [0, 1, 2, 3].map(s => left.filter(c => E.S(c) === s)), rest = left.slice();
  for (let i = 0; i < tries; i++) {
    let h;
    if (shape) {
      let l = null;
      for (let j = 0; j < 2000 && !l; j++) {
        const x = [0, 0, 0, 0];
        for (let n = 0; n < 13; n++) { const r = n + E.rnd(52 - n); [SUITS52[n], SUITS52[r]] = [SUITS52[r], SUITS52[n]]; x[SUITS52[n]]++; }
        if (shape(x) && x.every((v, s) => v <= bySuit[s].length)) l = x;
      }
      if (!l) return null;
      h = [].concat(...[0, 1, 2, 3].map(s => E.shuffle(bySuit[s]).slice(0, l[s])));
    } else { E.shuffle(rest); h = rest.slice(0, 13); }
    if (ok(h)) return h;
  }
  return null;
}
const ntShape = l => balOf(l) && l[0] <= 5 && l[1] <= 5;
const ntOpen = (noMajor) => h => { const l = lensOf(h), p = hcpOf(h); return p >= 15 && p <= 17 && balOf(l) && l[0] <= 5 && l[1] <= 5 && (!noMajor || (l[2] < 4 && l[3] < 4)); };
const PRAC_GEN = {
  gerber: () => [['open', ntOpen(), null, ntShape], ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 18 && p <= 20 && l.every(x => x >= 2) && l[2] < 4 && l[3] < 4; }, null, l => l.every(x => x >= 2) && l[2] < 4 && l[3] < 4]],
  // Puppet Stayman: a 2NT opening (20-21) with a 4- or 5-card major, a responder with game values and a 3- or 4-card major
  puppet: () => [['open', h => { const l = lensOf(h), p = hcpOf(h); return p >= 20 && p <= 21 && balOf(l) && l[0] <= 5 && l[1] <= 5 && (l[2] >= 4 || l[3] >= 4); }, null, l => balOf(l) && l[0] <= 5 && l[1] <= 5 && (l[2] >= 4 || l[3] >= 4)],
    ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 5 && p <= 10 && l[2] <= 4 && l[3] <= 4 && (l[2] >= 3 || l[3] >= 3) && l[0] <= 5 && l[1] <= 5; }]],
  // Minor Transfer: a 1NT opening, a weak responder with a six-card minor
  smolen: () => [['open', ntOpen(true)], ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 10 && p <= 14 && ((l[2] === 4 && l[3] === 5) || (l[2] === 5 && l[3] === 4)); }]],
  texasInt: () => [['open', ntOpen()], ['lho', h => { const l = lensOf(h), p = hcpOf(h); return p >= 9 && p <= 14 && (l[0] >= 6 || l[1] >= 6) && l[2] <= 2 && l[3] <= 2; }],
    ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 8 && p <= 13 && (l[2] >= 6 || l[3] >= 6); }]],
  fsf: () => [['open', h => { const l = lensOf(h), p = hcpOf(h); return p >= 12 && p <= 15 && l[1] === 5 && l[0] === 4 && l[2] <= 2 && l[3] <= 2; }, null, l => l[1] === 5 && l[0] === 4],
    ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 12 && p <= 16 && l[3] >= 5 && l[2] >= 2 && l[2] <= 3 && honOf(h, 2, [10, 11, 12]) === 0 && l[1] <= 2 && l[0] <= 3; }, null, l => l[3] >= 5 && l[2] >= 2 && l[2] <= 3 && l[1] <= 2 && l[0] <= 3]],
  sjs: () => [['open', h => { const l = lensOf(h), p = hcpOf(h); return p >= 12 && p <= 14 && (l[0] >= 5 || l[1] >= 5) && l[2] <= 3 && l[3] <= 3; }, null, l => (l[0] >= 5 || l[1] >= 5) && l[2] <= 3 && l[3] <= 3],
    ['resp', h => { const l = lensOf(h), p = hcpOf(h); return p >= 19 && p <= 21 && [2, 3].some(s => l[s] >= 5 && honOf(h, s, [8, 9, 10, 11, 12]) >= 3); }, null, l => l[2] >= 5 || l[3] >= 5]],
  // Gambling 3NT: built card by card (a solid seven-card minor, nothing outside)
  // Benjamin Twos: a strong opening hand (20+ unbalanced: 2♣; 23+: 2♦)
  benji: () => [['open', h => { const l = lensOf(h), p = hcpOf(h); return p >= 23 || (p >= 20 && !balOf(l)); }]],
  gamb: () => [['open', null, left => {
    const m = Math.random() < 0.5 ? 0 : 1, top = [12, 11, 10].map(r => m * 13 + r);
    if (!top.every(c => left.includes(c))) return null;
    const minor = E.shuffle(left.filter(c => E.S(c) === m && !top.includes(c))).slice(0, 4);
    const other = E.shuffle(left.filter(c => E.S(c) !== m && E.R(c) < 9)).slice(0, 6);   // no honour outside: with 12+ the hand would open one of the minor
    return minor.length === 4 && other.length === 6 ? top.concat(minor, other) : null;
  }]],
  // after their opening, partner's takeout double and their raise: the responsive double
  respx: () => [['opp1', h => { const l = lensOf(h), p = hcpOf(h); return p >= 12 && p <= 14 && (l[2] >= 5 || l[3] >= 5); }, null, l => l[2] >= 5 || l[3] >= 5],
    ['x', (h, H) => { const M = lensOf(H.opp1)[3] >= 5 ? 3 : 2, l = lensOf(h), p = hcpOf(h); return p >= 12 && p <= 14 && l[M] <= 2 && l.every((x, s) => s === M || x >= 3 && x <= 4); }, null, (l, H) => { const M = lensOf(H.opp1)[3] >= 5 ? 3 : 2; return l[M] <= 2 && l.every((x, s) => s === M || x >= 3 && x <= 4); }],
    // the last opponent gets what is left: it must be a simple raise (6-9, three or four cards in their suit)
    ['y', (h, H, left) => { const M = lensOf(H.opp1)[3] >= 5 ? 3 : 2, l = lensOf(h), p = hcpOf(h); if (!(p >= 8 && p <= 11 && l[M] <= 2 && l.filter((x, s) => s !== M && x >= 4).length >= 2)) return false; const o = left.filter(c => !h.includes(c)), lo = lensOf(o), po = hcpOf(o); return po >= 6 && po <= 9 && lo[M] >= 3 && lo[M] <= 4 && lo.every(x => x <= 5); }, null, (l, H) => { const M = lensOf(H.opp1)[3] >= 5 ? 3 : 2; return l[M] <= 2 && l.filter((x, s) => s !== M && x >= 4).length >= 2; }]],
};
// a deal for a rare convention k with this dealer (null if the hands could not be built)
function genDeal(k, dealer) {
  const me = U(), pa = (me + 2) % 4, first = [0, 1, 2, 3].map(i => (dealer + i) % 4).find(s => s === me || s === pa);
  const seat = { open: first, resp: (first + 2) % 4, lho: (first + 1) % 4 };
  // their opening, our double, their raise, our responsive double: the opener is the first opponent to speak
  // (if one of us deals, that player passes first and doubles last)
  const o1 = sideOf(dealer) !== sideOf(me) ? dealer : (dealer + 1) % 4;
  Object.assign(seat, { opp1: o1, x: (o1 + 1) % 4, opp2: (o1 + 2) % 4, y: (o1 + 3) % 4 });
  const deal = [null, null, null, null], H = {};
  let left = [...Array(52).keys()];
  for (const [role, ok, build, shape] of PRAC_GEN[k]()) {
    const h = build ? build(left) : drawHand(left, x => ok(x, H, left), shape && (l => shape(l, H)), shape ? 400 : 20000);
    if (!h) return null;
    H[role] = h; deal[seat[role]] = h; left = left.filter(c => !h.includes(c));
  }
  E.shuffle(left);
  for (let s = 0; s < 4; s++) if (!deal[s]) deal[s] = left.splice(0, 13);
  const out = deal.map(h => h.slice().sort((a, b) => a - b));
  // act: whether you are the one to make the conventional call (with this dealer it may have to be partner)
  out.act = seat[k === 'gamb' || k === 'benji' ? 'open' : k === 'respx' ? 'y' : 'resp'] === me;
  return out;
}
/* the balance between declaring and defending: over your last twelve boards with robots, if your side declared two or
   more boards more often than the opponents (or the other way round), the next deal is one where the other side
   declares. Practising conventions would otherwise give your side most of the contracts. */
function declTarget() {
  let us = 0, them = 0;
  for (const e of HIST.filter(h => h.c && !h.online && !h.tour && !h.passed).slice(-12)) { if (sideOf(e.c.decl) === sideOf(e.seat)) us++; else them++; }
  return us - them >= 2 ? 'them' : them - us >= 2 ? 'us' : null;
}
// a teacher's table (the user, 2026-12-21/22): first the system and the conventions to practise (the deals are dealt for them), then the table
function teachPage() {
  const sc = document.querySelector('.teachlist'), top = sc ? sc.scrollTop : 0;
  openOv('teach', `<div class="teachpg"><h2>🎓 ${T('Teacher table')}</h2>
      <div class="prac teachlist">${pracItems()}</div>
      <div class="teachq">${T('What do you practise?')}</div>
      <div class="teachgo"><button class="btn gold teachbig" id="teachOpen" data-tm="bid">🗣 ${T('Bidding only')}</button>
      <button class="btn gold teachbig" id="teachOpen2" data-tm="play">🃏 ${T('Bidding and play')}</button></div>
      <button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  const nl = document.querySelector('.teachlist'); if (nl && top) nl.scrollTop = top;
}
/* a never-seen deal; in practice mode, one where our side gets to use one of the chosen conventions */
function freshDeal(dealer) {
  const want = pracList(), cards = sideCards(), t0 = performance.now(), tgt = declTarget();
  let fbMine = null, fbOurs = null, other = null;
  // rare conventions among the chosen: every other deal (every deal if all are rare) is built for one of them
  const gens = want.filter(k => PRAC_GEN[k]), allRare = gens.length && gens.length === want.length;
  const take = d => { SEEN.add(d.key); saveSeen(); return d.deal; };
  for (let i = 0; i < 20000; i++) {
    let deal = gens.length && (allRare || i % 2 === 0) ? genDeal(gens[i % gens.length], dealer) : null;
    if (!deal) { const d = E.shuffle([...Array(52).keys()]); deal = [0, 1, 2, 3].map(k => d.slice(k * 13, k * 13 + 13)); }
    const key = E.dealKey(deal);
    if (SEEN.has(key)) continue;
    if (!want.length && !tgt) return take({ deal, key });
    const auc = [];
    while (!auctionOver(auc) && auc.length < 60) { const t = (dealer + auc.length) % 4; const r = E.aiBid(auc, t, deal[t], cards); auc.push({ seat: t, call: r.call, m: r.m }); }
    const c = contractOf(auc), side = c ? (sideOf(c.decl) === sideOf(U()) ? 'us' : 'them') : null, okSide = !tgt || side === tgt;
    // normal deals: only the balance matters (a few hundred tries at most)
    if (!want.length) { if (okSide || i > 300) return take({ deal, key }); continue; }
    let mine = auc.some(e => (e.seat === U() || (teachOn() && e.seat === (U() + 2) % 4)) && e.m && want.includes(e.m.cv));   // a teacher's table: the student (partner) too
    // practising discards: we defend and will likely have to discard
    if (!mine && want.some(k => CARD_KEYS.includes(k))) { if (c && side === 'them' && discardLikely(deal, c)) mine = true; }
    const ours = auc.some(e => sideOf(e.seat) === sideOf(U()) && e.m && want.includes(e.m.cv));
    // the opponents using the convention: a board to see it from the other side, when they should declare
    const theirs = auc.some(e => sideOf(e.seat) !== sideOf(U()) && e.m && want.includes(e.m.cv));
    if (okSide && (mine || (ours && deal.act === false) || (tgt === 'them' && theirs))) return take({ deal, key });
    if (okSide && ours && !fbOurs) fbOurs = { deal, key };
    if (mine && !fbMine) fbMine = { deal, key };
    if (tgt && side === tgt && !other) other = { deal, key };
    const t = performance.now() - t0;
    if (t < 2500) continue;
    // time is up: keep the balance first (a board the other side declares), then the convention
    const pick = (tgt && (fbOurs || other)) || fbMine || fbOurs;
    if (pick) return take(pick);
    if (t < 4000) continue;
    flash('📚 ' + T('No hand with {0} came up quickly — here is a normal deal', pracNames()), 3000);
    return take({ deal, key });
  }
  throw new Error('could not find an unseen deal');
}
/* replay: a deal to play again or an entered deal; boardNo: board number for an entered deal (sets dealer and vulnerability) */
function newBoard(replay, boardNo, tour, extra) {
  clearTimeout(timer);
  // the cards are dealt: they fly into the hands one after the other
  document.body.classList.add("dealing"); clearTimeout(ui.dealT); ui.dealT = setTimeout(() => document.body.classList.remove("dealing"), 1100);
  if (!replay) BOARD++;
  const bn = boardNo || BOARD;
  const deal = replay ? replay.map(h => h.slice()) : freshDeal(dealerOf(bn));
  UNDO.length = 0;
  G = { id: Date.now().toString(36) + E.rnd(1e6).toString(36), board: bn, dealer: dealerOf(bn), deal, auction: [], phase: 'bid', play: null, result: null, claimed: false, field: null, tour: tour || null, cards: sideCards() };
  if (extra) Object.assign(G, extra);   // a club tournament's board (js/clubtour.js): its id, seats and the tournament's card
  if (ui.champNext) { G.champ = ui.champNext; ui.champNext = null; }   // a championship board (from South, a closed table)
  Object.assign(ui, { selLvl: 0, hintBid: null, hintCard: null, lastExpl: null, toast: null, overlay: null, photoMsg: null, photoHands: null, signal: null, fixSeat: null, fixCard: null });
  $('ov').hidden = true; if (typeof OVS !== 'undefined' && OVS) OVS.length = 0;
  Field.start(G);
  save(); render(); tick();
}
const bidTurn = () => (G.dealer + G.auction.length) % 4;

/* ---- undo: a snapshot is taken right before each call or card of yours ---- */
const UNDO = [];
const ME = () => (online() ? Net.me : "local");
// who acted at a seat: a human id ("local" offline) or "robot"
const actor = seat => (G && G.watch ? 'robot' : G && G.ct ? (userControls(seat) ? 'local' : ctWho(seat) === 'robot' ? 'robot' : 'remote') : online() ? Net.owner(seat) : (G.phase === "bid" ? (seat === U() ? "local" : "robot") : (userControls(seat) ? "local" : "robot")));
function pushUndo(by, x) { const { field, ...rest } = G; UNDO.push({ by: by || "local", s: JSON.stringify(rest), ...(x || {}) }); if (UNDO.length > 120) UNDO.shift(); }
// correcting the robots: offline, outside tournaments, when switched on in the settings
const canFix = () => !!SET.fixBot && !online() && !guest() && !G.tour && !G.tprac;
/* take back the last robot card: that robot's seat is then played by you, once (the card it should have played) */
function fixUndo() {
  let i = UNDO.length - 1; while (i >= 0 && UNDO[i].by !== 'robotfix') i--;
  if (i < 0) { flash('🤖 ' + T('No robot card to take back'), 1800); return; }
  const snap = UNDO[i]; ui.fixSeat = snap.seat; ui.fixCard = snap.c;   // set first: the robot must not play it again at once
  undo('robotfix');
  flash('↩ ' + T('Play the card {0} should have played', SEAT[snap.seat]), 2600);
}
/* take back the last call or card of player "who" (and everything played after it) */
function undo(who) {
  who = who || ME();
  if (guest()) { Net.send({ t: "undo" }); return; }
  let i = UNDO.length - 1; while (i >= 0 && UNDO[i].by !== who) i--;
  if (i < 0) return false;
  clearTimeout(timer);
  // a question still open (the robots' claim shown on the table) belongs to the old position: it is answered no and closed,
  // else it stayed on the table over the cards taken back and the game stood still (the user, 2026-12-28: two Undos froze it)
  if (ui.askFin) { const f = ui.askFin; ui.askFin = null; try { f(false); } catch (e) {} }
  if (ui.ask) ui.ask = null;
  Bot.key = null;
  const wasDone = G.phase === "done", id = G.id, snap = UNDO[i];
  UNDO.length = i;
  G = JSON.parse(snap.s);
  G.field = Field.live[id] ? Field.live[id].f : null;
  if (wasDone) { HIST = HIST.filter(h => h.id !== id); closeOv(); }
  Object.assign(ui, { selLvl: 0, hintBid: null, hintCard: null, toast: null });
  save(); render(); tick();
  return true;
}
// al: an alert from a person at an online table (what the call means, shown to everyone when they tap it)
function makeCall(seat, call, m, al) {
  if (guest()) { if (bidTurn() === seat && userControls(seat)) { ui.selLvl = 0; ui.hintBid = null; Net.send({ t: "call", call, al }); } return; }
  if (G.phase !== "bid" || bidTurn() !== seat || !isLegal(G.auction, seat, call)) return;
  { const who = actor(seat); if (who !== "robot") pushUndo(who); }
  if (!m) m = E.explainCall(G.auction, seat, call, G.cards);
  // while practising: what the system (the robot's own choice) bids here, to look back on when the board ends
  let sg = null;
  if (pracList().length && !online() && !G.tour && !G.ct && actor(seat) !== 'robot') { const r = E.aiBid(G.auction, seat, G.deal[seat], G.cards, G.board); sg = { c: r.call, cv: (r.m && r.m.cv) || '', t: (r.m && r.m.t) || '' }; }
  G.auction.push(al ? { seat, call, m, al: String(al).slice(0, 120) } : { seat, call, m });
  if (sg) G.auction[G.auction.length - 1].sg = sg;
  if (G.ct) ctAct({ s: seat, c: call });   // a club table: the call goes to the table in the database
  ui.selLvl = 0; ui.hintBid = null;
  if (auctionOver(G.auction)) {
    const c = contractOf(G.auction);
    if (!c) { finishBoard(); return; }
    if (teachOn() && Net.st.teachBid) {   // a teacher's table, bidding only: all four hands open, then the next deal (not in the results)
      G.result = { id: G.id, ts: Date.now(), board: G.board, seat: U(), c: { ...c }, bo: 1, ns: 0, us: 0, deal: G.deal, dealer: G.dealer };
      G.phase = 'done'; Field.dd(G.id, 'you', G.deal, c); save(); render(); tick(); return;
    }
    G.play = E.newPlayState(G.deal, c, G.auction, G.cards);
    G.play.rb = [0, 1, 2, 3].filter(s => actor(s) === 'robot');   // the seats whose calls the robots made (their hands are checked against them)
    G.phase = 'play';
    Field.dd(G.id, 'you', G.deal, c);
    { const L = Field.live[G.id]; if (L && !L.f.ddt) { L.f.ddt = 1; Field.dd(G.id, 'table', G.deal, null); } }   // the double-dummy table for the end of the board
    const us = sideOf(c.decl) === sideOf(U());
    flash(T(us ? (c.decl === U() ? "You are declarer" : "Partner is declarer — you play both hands") : "You are defending"), 1800);
  }
  save(); render(); tick();
}
function userControls(seat) {
  if (G && G.watch) return false;   // the robots play every seat
  if (online()) return Net.owner(seat) === Net.me;
  if (G && G.ct) return ctControls(seat);   // a club table: your seat, and dummy when you are declarer
  if (ui.fixSeat != null && G.play && G.phase === 'play' && G.play.turn === ui.fixSeat && seat === ui.fixSeat) return true;   // correcting a robot's card
  if (!G.play) return seat === U();
  // your robot partner declares: the robot plays its hand and yours (you are dummy); you declare: your hand and dummy
  const d = G.play.contract.decl;
  if (d === pd(U())) return false;
  return seat === U() || (d === U() && seat === pd(U()));
}
function playCard(seat, c) {
  const g = G.play;
  if (guest()) { if (userControls(seat)) Net.send({ t: "card", c }); return; }
  if (G.phase !== "play" || g.turn !== seat || g.trick.length >= 4 || !E.legalFor(g, seat).includes(c)) return;
  // your card in a robot's place: kept as a correction (the robot's card and yours)
  if (ui.fixSeat === seat) { if (c !== ui.fixCard) (G.fixes || (G.fixes = [])).push([g.history.length + 1, seat, ui.fixCard, c]); ui.fixSeat = null; ui.fixCard = null; }
  else if (actor(seat) === 'robot' && canFix()) pushUndo('robotfix', { seat, c });
  { const who = actor(seat); if (who !== "robot") pushUndo(who); }
  // explain the signal when your robot partner (on defence) discards or encourages
  const cardPrac = pracList().some(k => CARD_KEYS.includes(k)) && !online() && !G.tour;
  if (!userControls(seat) && (g.history.length < 3 || cardPrac) && sideOf(seat) === sideOf(U()) && sideOf(g.contract.decl) !== sideOf(U())) { const t = E.signalText(g, seat, c); if (t) ui.signal = T(...t); }
  else if (userControls(seat) && !g.trick.length) ui.signal = null;
  // practising discards: your first discard on defence is compared with what the agreement says (the suit it asks for)
  if (cardPrac && actor(seat) !== 'robot' && g.trick.length && sideOf(seat) !== sideOf(g.contract.decl) && !(G.dsg || []).some(x => x.s === seat)) {
    const k = E.cardMethod(g, seat), sug = E.discardFor(g, seat);
    if (k && pracList().includes(k) && sug != null && E.S(c) !== E.S(g.trick[0].c) && E.S(c) !== g.trump) {
      const a = E.signalOf(g, seat, c), b = E.signalOf(g, seat, sug);
      (G.dsg || (G.dsg = [])).push({ s: seat, k, c, sc: sug, a, b, ok: c === sug || a === b });
    }
  }
  E.applyCard(g, seat, c); ui.hintCard = null; ui.showLast = false; sfx("card");
  if (G.ct) ctAct({ s: seat, k: c });
  save(); render(); tick();
}
function collectTrick() {
  const g = G.play; if (!g || g.trick.length < 4) return;
  E.collect(g); sfx("trick");
  if (E.handsEmpty(g)) { finishBoard(); return; }
  save(); render(); tick();
}
function finishBoard() {
  const g = G.play; let e;
  if (!g) e = { id: G.id, ts: Date.now(), board: G.board, seat: U(), passed: true, ns: 0, us: 0 };
  else {
    const c = g.contract, dt = g.tricks[sideOf(c.decl)];
    const sc = scoreOf(c.level, c.strain, c.dbl, vulOf(G.board, c.decl), dt), ns = sideOf(c.decl) === 0 ? sc : -sc;
    e = { id: G.id, ts: Date.now(), board: G.board, seat: U(), c: { ...c }, tricks: dt, ns, us: sideOf(U()) === 0 ? ns : -ns };
  }
  e.deal = G.deal; if (G.undo) e.undo = 1;
  // the auction and the cards played trick by trick, for looking back at the board from Results
  e.dealer = G.dealer;
  e.auc = G.auction.map(a => [a.seat, a.call]);
  if (g) { e.pl = g.history.map(t => t.cards.map(x => [x.s, x.c])); if (G.claimed) e.claimedAt = g.history.length; }
  if (G.field) { applyField(e, G.field); e.dd = { ...(G.field.dd || {}) }; }
  if (G.ct && typeof CT !== 'undefined' && CT.tbl && CT.tbl.watch) { G.result = e; G.phase = 'done'; save(); render(); return; }   // watching a club table: not in your results
  if (G.pz && g) { G.result = e; G.phase = 'done'; sfx(e.tricks >= G.pz.need ? 'good' : 'bad'); pzPlayDone(e); save(); render(); return; }   // the daily puzzle: not in the results
  if (G.watch) { e.watch = true; e.normC = G.field && G.field.normC ? { ...G.field.normC } : null; G.result = e; G.phase = 'done'; RHIST = RHIST.filter(h => h.id !== e.id); RHIST.push(e); saveRH(); render(); if (g) RoboAna.add(e); return; }   // watched: in the robots' chart, not your Results   // watched: shown, not recorded (the robots' cards are checked)
  const act = { mode: G.tour ? "t" : online() ? "o" : "r", cv: [], ok: 0, n: 0 };   // for the day's activity (administrator statistics)
  // a practice board where the convention really came up counts for it (shown on its tile)
  if (pracList().length && !online() && !G.tour) {
    const used = pracList().filter(k => G.auction.some(a => sideOf(a.seat) === sideOf(U()) && a.m && a.m.cv === k) || (G.dsg || []).some(d => d.k === k));
    act.cv = used;
    if (used.length) { SET.pracN = SET.pracN || {}; used.forEach(k => { SET.pracN[k] = (SET.pracN[k] || 0) + 1; }); Store.saveSettings(SET); }
    // your calls where a practised convention came up (the system used it, or you did): right when you bid what
    // the system bids there; each counts towards that convention's score
    const want = pracList(), rv = [];
    G.auction.forEach((a, i) => {
      if (!a.sg) return;
      const k = want.includes(a.sg.cv) ? a.sg.cv : a.m && want.includes(a.m.cv) ? a.m.cv : null;
      if (k) rv.push({ i, k, call: a.call, sc: a.sg.c, ok: a.call === a.sg.c, st: a.sg.t, ut: (a.m && a.m.t) || '' });
    });
    // your first discard on defence, when practising discards
    (G.dsg || []).forEach((d, j) => rv.push({ i: 1000 + j, k: d.k, cd: 1, card: d.c, sc: d.sc, ok: d.ok, a: d.a, b: d.b }));
    // partner's calls with a practised convention: shown with what they mean (not scored)
    G.auction.forEach((a, i) => { if (a.seat === (U() + 2) % 4 && a.m && want.includes(a.m.cv)) rv.push({ i, k: a.m.cv, call: a.call, pd: 1, ut: a.m.t || '' }); });
    rv.sort((a, b) => a.i - b.i);
    if (rv.length) {
      e.prv = rv; SET.pracS = SET.pracS || {};
      rv.filter(r => !r.pd).forEach(r => { const s = SET.pracS[r.k] || (SET.pracS[r.k] = { n: 0, ok: 0 }); s.n++; if (r.ok) s.ok++; });
      rv.filter(r => !r.pd).forEach(r => { act.n++; if (r.ok) act.ok++; });
      Store.saveSettings(SET);
    }
  }
  if (typeof Net !== 'undefined' && Net.noteBoard && !guest()) Net.noteBoard(act);
  G.result = e; G.phase = 'done'; if (!e.passed) sfx(e.us >= 0 ? 'good' : 'bad');
  if (botTable()) botBoardEnd(e);
  if (online() && !guest()) Net.boardDone(e);
  if (G.ct) ctBoardDone(e);
  if (G.tprac) { const c = tourCompare(G.tprac.id, G.tprac.b, e); if (c) { e.tprac = c; flash('🏆 ' + T('Against the tournament ({0} players): {1} IMP · {2}%', c.n, fmtSigned(c.imp), c.mp), 4500); } }
  if (G.tour && G.tour.table != null) tourMark(G.tour.id);   // still playing at this tournament table
  if (G.tour && G.tour.table == null && !guest()) { e.tour = G.tour; tourSend(e); }   // an individual board (also while someone watches)
  else if (G.tour && G.tour.table != null && online() && !guest()) { e.tour = G.tour; Net.tourTableResult(G.tour.id, G.tour.table, G.tour.b, e.ns, conTxt(e)); }
  // where it was played, for the Results list: a tournament (with its name), an online table, or alone with robots
  e.kind = G.tour || G.tprac || G.champ ? 't' : online() ? 'o' : 'r';
  if (G.champ && !online()) { e.champ = { ...G.champ }; e.tn = T('Championship') + ' · ' + T('Round {0}', G.champ.r); champSend(e); }
  if (e.kind === 't' && (G.tour || G.tprac)) { const id = (G.tour || G.tprac).id, t = typeof Net !== 'undefined' && Net.st.tours && Net.st.tours[id]; if (t && t.name) e.tn = String(t.name).slice(0, 40); }
  HIST = HIST.filter(h => h.id !== e.id); HIST.push(e);
  Store.saveRec(e);
  save(); render();
  scheduleSync();
  if (g && !online()) RoboAna.add(e);   // the robots' cards are checked for mistakes
  // the cards you played in a robot's place go to the robot mistakes list
  if (g && G.fixes && G.fixes.length && !online()) { e.fx = G.fixes.slice(); Net.roboErr(e, G.fixes.map(([t, s, c, b]) => ({ t, s, c, b, lost: 0 })), true).then(() => flash('🤖 ' + T('Your corrections were sent to improve the robots'), 2600)).catch(() => {}); }
}
function tick() {
  clearTimeout(timer); if (!G || guest() || G.rtv) return;   // the system table: the file plays it // when you are a guest, the host runs the table
  const robot = s => G.ct ? ctRobotHere(s) : online() ? Net.owner(s) === "robot" : (G.phase === "bid" ? G.watch || s !== U() : !userControls(s));
  if (G.phase === "bid") {
    const t = bidTurn();
    if (robot(t)) timer = setTimeout(() => { const r = E.aiBid(G.auction, t, G.deal[t], G.cards, G.board); makeCall(t, r.call, r.m); }, delay());
  } else if (G.phase === 'play') {
    const g = G.play;
    if (g.trick.length === 4) timer = setTimeout(collectTrick, Math.max(700, delay() + 300));
    else if (robot(g.turn)) {
      const t = g.turn, left = g.hands[t].length;
      // a robot side about to lead may claim the rest (asked once per trick, near the end of the board)
      const mayClaim = !G.watch && !G.ct && !g.trick.length && g.rcl !== g.history.length && robot(pd(t)) && left >= 2 && left <= 8;
      // the robot starts thinking at once (in the background); its card goes down after the usual pause, or when it is ready
      const think = mayClaim ? null : robotCardAsync(g, t);
      timer = setTimeout(async () => {
        if (mayClaim && await robotClaim(g, t)) return;
        let c = await (think || robotCardAsync(g, t));
        const leg = E.legalFor(g, t); if (leg.length && !leg.includes(c)) { Bot.key = null; c = robotCard(g, t); if (!leg.includes(c)) c = leg[0]; }   // never a card that cannot be played here
        if (G && G.play === g && g.turn === t && !userControls(t) && !g.trick.some(x => x.s === t)) playCard(t, c);
        else if (G && G.phase === 'play' && G.play !== g) tick();
      }, delay());
      // a robot that has done nothing for 30 seconds (its thinking lost or stuck) starts again
      clearTimeout(wdog);
      wdog = setTimeout(() => {
        if (!G || G.phase !== 'play' || G.play !== g || g.turn !== t || userControls(t) || g.trick.some(x => x.s === t) || ui.overlay) return;
        if (Bot.w) { Bot.w.terminate(); Bot.w = null; } Bot.wait = null; Bot.key = null; tick();
      }, 30000);
    }
    else if (!userControls(g.turn)) { /* a friend is to play */ }
    else { const leg = E.legalFor(g, g.turn); if (leg.length === 1 && g.trick.length > 0 && SET.auto) timer = setTimeout(() => playCard(g.turn, leg[0]), 450); }
  }
}
/* ---- claims: the claimer says how many of the remaining tricks they take; the other side accepts or not.
   Robots on the other side check the claim double dummy (they accept only what can really be made). ---- */
const tricksLeft = () => G.play.hands[G.play.leader].length;
/* the seat a claim is made for: the one on lead if it is yours, else your own seat. So a defender can claim too, while
   the declarer (a robot) or partner is on lead; the claim counts for your side */
function claimSeat() {
  const g = G && G.play; if (!g) return null;
  if (userControls(g.turn)) return g.turn;
  const u = U(); if (u != null && userControls(u)) return u;
  return [0, 1, 2, 3].find(s => userControls(s)) ?? null;
}
// the claimer picks the number of tricks (all of them first)
function claim(seat) {
  if (G && G.ct && !(typeof ctClaimable === 'function' && ctClaimable())) return;
  const g = G.play; if (!g || G.phase !== "play" || g.trick.length) return;
  const left = tricksLeft();
  openOv('claim', `<h2>${T('Claim')}</h2><div class="muted">${T('How many of the remaining {0} tricks do you take?', left)}</div>
    <div class="claimn">${Array.from({ length: left + 1 }, (_, i) => left - i).map(n => `<button class="btn ${n === left ? 'new' : ''}" data-claimn="${n}">${n === left ? T('All {0}', n) : n}</button>`).join('')}</div>
    <div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
function claimChosen(n) {
  closeOv();
  if (G && G.ct) { ctClaim(n); return; }
  if (guest()) { Net.send({ t: "claim", n }); flash(T('Claim sent — waiting for the other side'), 2000); return; }
  const s = claimSeat(); if (s == null) return;
  requestClaim(s, n);
}
// humans on the side that has to agree (online: their ids; "host" is this device)
function agreeOwners(side) {
  if (!online()) return [];
  return [...new Set([0, 1, 2, 3].filter(s => sideOf(s) !== side).map(s => Net.owner(s)).filter(o => o !== 'robot'))];
}
async function requestClaim(seat, n, who) {
  const g = G.play; if (!g || G.phase !== 'play' || g.trick.length) return;
  const side = sideOf(seat), left = tricksLeft(), id = G.id, name = who || (online() ? Net.st.names[seat] || SEAT[seat] : T('You'));
  const humans = agreeOwners(side);
  let ok;
  if (humans.length) ok = await Net.askOwners(humans, { kind: 'claim', who: name, n, left, hands: g.hands });
  else {
    const v = E.ddFull(g.hands, g.leader, side, g.trump, 3e6);
    ok = v != null && n <= v;
    if (!ok) flash(v == null ? T('Could not work it out yet — play a little longer') : T('The robots do not accept: {0} tricks at most', v), 2600);
  }
  if (!G || G.id !== id || G.phase !== 'play' || G.play !== g) return;
  if (online()) Net.note(ok ? T('{0} claimed {1} of the last {2} tricks — accepted', name, n, left) : T('{0} claimed {1} of the last {2} tricks — not accepted', name, n, left));
  if (ok) applyClaim(side, n);
}
function applyClaim(side, n) {
  const g = G.play, left = tricksLeft();
  g.tricks[side] += n; g.tricks[1 - side] += left - n; g.hands = g.hands.map(() => []); G.claimed = true;
  finishBoard();
}
/* a robot side that will surely take every remaining trick claims them and asks the humans on the other side */
async function robotClaim(g, seat) {
  g.rcl = g.history.length;
  const side = sideOf(seat), left = tricksLeft();
  const v = E.ddFull(g.hands, g.leader, side, g.trump, 1e6);
  if (v !== left) return false;
  // your robot partner claims while you are dummy: nothing of yours to agree to, it is taken at once
  if (!online() && side === sideOf(U())) { applyClaim(side, left); return true; }
  const owners = online() ? agreeOwners(side) : ['host'];
  if (!owners.length) return false;
  const ok = await Net.askOwners(owners, { kind: 'rclaim', who: seatName(seat), n: left, left, hands: g.hands });
  if (!G || G.play !== g || G.phase !== 'play') return true;
  if (online()) Net.note(ok ? T('The robots claimed the last {0} tricks — accepted', left) : T('The robots claimed the last {0} tricks — play goes on', left));
  if (ok) applyClaim(side, left); else tick();
  return true;
}
/* an undo at an online table: the humans on the other side agree first (with robots there it happens at once) */
async function requestUndo(owner, name, seat) {
  const what = G.phase === 'bid' ? 'call' : 'move';
  const humans = seat == null ? [] : agreeOwners(sideOf(seat)).filter(o => o !== owner);
  if (humans.length && !(await Net.askOwners(humans, { kind: 'undo', who: name, what }))) return false;
  const ok = undo(owner);
  // no note in the table chat: the cards simply go back
  return ok;
}
// the text of a question to the other side (claim, robot claim, undo)
function askText(a) {
  if (a.kind === 'claim') return T('{0} claims {1} of the last {2} tricks', a.who, a.n, a.left);
  if (a.kind === 'rclaim') return a.who ? T('{0} claims all of the last {1} tricks', a.who, a.left) : T('The robots claim all of the last {0} tricks', a.left);
  if (a.kind === 'nd') return T('{0} asks for a new deal', a.who);
  return T('{0} wants to take back their last {1}', a.who, T(a.what || 'move'));
}
// a yes/no question inside the page (instead of the browser's own pop-up with the site's address)
// the privacy page (in the app's language when it has it)
const privacyUrl = () => (/^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? '' : 'https://servetsvm.github.io/bridge/') + 'privacy.html?lang=' + (['tr', 'no'].includes(SET.lang) ? SET.lang : 'en');
// "delete my account": a request to the administrator, who deletes the name and its data (Admin → All players)
function delMeAsk() {
  askYes(T('Delete your account and all your data? The administrator deletes them within 30 days.'), async () => {
    try { await Net.supSend('🗑 ' + T('Please delete my account and all my data.') + ' (' + myNm() + ')', 'del'); flash('✓ ' + T('Request sent: the administrator deletes your account within 30 days.'), 4000); }
    catch (e) { flash(e.message === 'offline' ? T('No internet connection — try again later.') : T('Could not send — sign in with your name and PIN first.'), 3000); }
  });
}
function askYes(text, yes) {
  ui.yesFn = yes;
  openOv('yes', `<div class="big">${esc(text)}</div><div class="row2 yesrow"><button class="btn new" id="yesOk">${T('Yes')}</button><button class="btn" id="oClose">${T('No')}</button></div>`);
}
// a question shown on this device: Accept / Decline
function askLocal(a, fin) {
  ui.askFin = fin;
  // a claim: every remaining card is shown open on the table itself, with a small Accept / Decline in the middle
  const hs = Array.isArray(a.hands) && a.hands.length === 4 ? a.hands.map(h => (Array.isArray(h) ? h : []).map(Number).filter(c => c >= 0 && c < 52)) : null;
  if (hs && G && G.phase === 'play') { ui.ask = { a, hands: hs }; render(); beep(); return; }
  openOv('ask', `<h2>❓ ${T('Do you agree?')}</h2><div class="big">${esc(askText(a))}</div>
    <div class="row2"><button class="btn new" data-askr="1">${T('Accept')}</button><button class="btn" data-askr="0">${T('Decline')}</button></div>`);
  beep();
}
// the question is over (answered here, answered by someone else, or timed out)
function askClose() {
  if (ui.ask) { ui.ask = null; render(); }
  if (ui.overlay === 'ask') closeOv();
}
/* play the same deal again (at an online table: for everyone) */
function replayDeal() {
  if (guest()) { Net.send({ t: "replay" }); HIST = HIST.filter(h => h.id !== G.id); closeOv(); return; }
  const d = G.deal; HIST = HIST.filter(h => h.id !== G.id); BOARD = G.board; newBoard(d);
}
function flash(msg, ms) { ui.toastChat = false; msg = T(msg); notify(String(msg).replace(/<[^>]*>/g, "")); ui.toast = msg; render(); setTimeout(() => { if (ui.toast === msg) { ui.toast = null; render(); } }, ms); }

/* ================= rendering ================= */
// the seat drawn at the bottom: normally yours; while your robot partner declares and you play both hands,
// the declarer's hand (for that board only — it switches back when the board ends)
const viewSeat = () => { if (G && G.phase === 'play' && G.play) { const d = G.play.contract.decl; if (d === pd(U()) && userControls(d)) return d; } return U(); };
const rel = seat => (seat - viewSeat() + 4) % 4;
const ORDER = [3, 2, 0, 1];
const sortHand = h => h.slice().sort((a, b) => ORDER.indexOf(S(a)) - ORDER.indexOf(S(b)) || R(b) - R(a));
function cardHtml(c, cls) {
  if (c == null || c < 0) return `<div class="card cback${cls ? ' ' + cls : ''}"></div>`;
  const s = S(c), r = R(c), face = r >= 9 && r <= 11;
  return `<div class="card s${s}${red(s) ? " rd" : ""}${face ? ' face' : ''}${cls ? ' ' + cls : ''}" data-c="${c}"><span class="ix"><b>${RTXT[r]}</b><i>${SUIT[s]}</i></span><span class="pip">${face ? `<em>${RTXT[r]}</em>` : ''}${SUIT[s]}</span></div>`;
}
const handsNow = () => G.phase === "play" ? (ui.ask && ui.ask.hands) || G.play.hands : G.deal;   // a claim being asked shows every remaining card
function isVisible(seat) {
  if (G && G.watch) return true;
  if (G && G.ct && typeof CT !== 'undefined' && CT.tbl && CT.tbl.watch) return true;   // watching a club table: every hand
  if (ui.ask && ui.ask.hands && G.phase === "play") return true;
  if (G && G.ct && G.phase === 'play' && typeof ctClaimPending === 'function' && ctClaimPending()) return true;   // a claim asked in the online tournament: every hand open (the user, 2026-12-26)
  if (guest()) return handsNow()[seat].every(c => c >= 0); // the host only sends the cards you may see
  if (seat === U() || G.phase === "done") return true;
  if (teachOn() && (seat === pd(U()) || !Net.st.seats[seat])) return true;   // a teacher's table: the student's (partner's) hand and the robots' hands
  if (ui.fixSeat === seat && G.phase === "play") return true;   // correcting a robot: its hand is shown to pick the card
  if (G.phase !== 'play') return false;
  const g = G.play;
  if (seat === g.dummy && g.dummyShown) return true;
  return sideOf(g.contract.decl) === sideOf(U()) && seat === pd(U()) && g.dummyShown;
}
function ctlInfo(seat) {
  const g = G.play; const ctl = !ui.ask && G.phase === 'play' && g.turn === seat && userControls(seat) && g.trick.length < 4;
  return { ctl, leg: ctl ? E.legalFor(g, seat) : [] };
}
function fanHtml(seat, max) {
  const { ctl, leg } = ctlInfo(seat);
  const h = sortHand(handsNow()[seat]);
  return `<div class="fan" data-max="${max}">${h.map(c => cardHtml(c, (ctl ? (leg.includes(c) ? 'play' : 'dim') : '') + (c === ui.hintCard ? ' hint' : ''))).join('')}</div>`;
}
function vHand(seat) {
  const { ctl, leg } = ctlInfo(seat);
  let o = '<div class="vh">';
  for (const s of ORDER) {
    const cs = E.desc(E.inSuit(handsNow()[seat], s));
    o += `<div class="row"><span class="sy s${s}${red(s) ? " red" : ""}">${SUIT[s]}</span>${cs.map(c => `<span class="mini s${s}${red(s) ? " rd" : ""}${ctl ? (leg.includes(c) ? " play" : " dim") : ""}${c === ui.hintCard ? " hint" : ""}" data-c="${c}">${RTXT[R(c)]}<i>${SUIT[s]}</i></span>`).join('')}</div>`;
  }
  return o + '</div>';
}
// the name of the player at a seat (you, a player at an online table, or a robot)
function seatName(seat) {
  if (G && G.ct) { if (seat === U()) return myNm() || T('You'); const t = CT.tbl, s = t && t.plan0 && t.seats && t.seats[seat]; return s && s.k && !ctPresent(s.k) && s.bn ? s.bn : G.ct.seats[seat]; }   // an open evening: a player who has gone shows as the robot playing for them
  if (G && G.rtv) return rtName(seat, RT.all[G.rtv.k]);
  if (seat === meSeat()) return (online() && Net.st.names[U()]) || myNm() || T('You');
  // a robots' table's seat taken: the robots keep their names (while the system stays that table's)
  if (!online() && SET.rtNames && SET.rtNames.sys === SET.sys && SET.rtNames.n[seat]) return SET.rtNames.n[seat];
  return online() && Net.st.names[seat] ? Net.st.names[seat] : online() ? (Net.st.botNames || {})[seat] || T('Robot') : botName(seat);
}
// the robots of a game at home get people's first names (mostly from the player's language, some from elsewhere), the same
// three all day and new ones the next day, so the table feels like one with people at it
const BOT_NAMES = {
  tr: ['Ayşe', 'Mehmet', 'Zeynep', 'Ahmet', 'Elif', 'Mustafa', 'Selin', 'Emre', 'Deniz', 'Burak', 'Gül', 'Kerem', 'Nesrin', 'Orhan', 'Leyla', 'Cem'],
  no: ['Ingrid', 'Lars', 'Kari', 'Ola', 'Silje', 'Erik', 'Hanne', 'Magnus', 'Tone', 'Bjørn', 'Sigrid', 'Sindre', 'Marit', 'Håkon'],
  es: ['Lucía', 'Javier', 'Carmen', 'Pablo', 'Elena', 'Diego', 'Marta', 'Sergio', 'Isabel', 'Andrés', 'Rocío', 'Álvaro'],
  fr: ['Camille', 'Julien', 'Claire', 'Antoine', 'Sophie', 'Mathieu', 'Élodie', 'Nicolas', 'Chloé', 'Pierre', 'Margaux', 'Hugo'],
  it: ['Giulia', 'Marco', 'Chiara', 'Luca', 'Francesca', 'Matteo', 'Elena', 'Davide', 'Sara', 'Paolo', 'Alessia', 'Giorgio'],
  de: ['Anna', 'Lukas', 'Katrin', 'Jonas', 'Sabine', 'Felix', 'Julia', 'Stefan', 'Lena', 'Tobias', 'Birgit', 'Max'],
  ru: ['Анна', 'Дмитрий', 'Ольга', 'Сергей', 'Наталья', 'Алексей', 'Елена', 'Иван', 'Мария', 'Павел', 'Татьяна', 'Михаил'],
  pl: ['Anna', 'Piotr', 'Katarzyna', 'Tomasz', 'Magdalena', 'Paweł', 'Agnieszka', 'Marcin', 'Ewa', 'Krzysztof', 'Joanna', 'Michał'],
  zh: ['李娜', '王伟', '张敏', '刘洋', '陈静', '杨磊', '赵丽', '黄强', '周婷', '吴昊', '徐芳', '孙杰'],
  en: ['Emma', 'James', 'Olivia', 'Daniel', 'Sarah', 'Michael', 'Grace', 'Thomas', 'Hannah', 'David', 'Lucy', 'Oliver', 'Rachel', 'Peter'],
};
const BOT_WORLD = ['Astrid', 'Mateo', 'Leila', 'Yuki', 'Rafael', 'Ingrid', 'Omar', 'Chloé', 'Viktor', 'Ananya', 'Kenji', 'Amara', 'Tomás', 'Hanna', 'Karim', 'Selma', 'Arjun'];
let botCache = null;
// a robot never gets the first name of a player seen online (the user: no names of people in our system)
function humanNm(n) { try { n = n.toLowerCase(); return ((typeof Net !== 'undefined' && Net.st && Net.st.cloud && Net.st.cloud.on) || []).some(x => x && x.n && String(x.n).toLowerCase().split(/[\s-]/)[0] === n); } catch (e) { return false; } }
function botName(seat) {
  const d = new Date(), day = d.getFullYear() * 1000 + d.getMonth() * 40 + d.getDate(), L = SET.lang || 'en', me = (myNm() || '').trim().toLowerCase();
  if (!botCache || botCache.day !== day || botCache.L !== L || botCache.me !== me) {
    const own = BOT_NAMES[L] || BOT_NAMES.en, pool = own.concat(L === 'zh' || L === 'ru' ? [] : BOT_WORLD.slice(0, 6)).filter(n => n.toLowerCase() !== me && !humanNm(n));
    let x = day | 0;   // the same day picks the same names
    const rnd = () => { x = (Math.imul(x ^ (x >>> 15), 2246822507) + 0x6D2B79F5) | 0; x ^= x >>> 13; return (x >>> 0) / 4294967296; }, n = [];
    while (n.length < 4) { const p = pool[Math.floor(rnd() * pool.length)]; if (!n.includes(p)) n.push(p); }
    botCache = { day, L, me, n };
  }
  return botCache.n[seat];
}
/* ---- a game with the robots: a table chat where the robots answer in your language ----
   The robots answer from a few rules (no AI behind them): greetings, thanks, sorry, well played, and what a call meant —
   an opponent explains its calls at any time; your partner, as at a real table, only after the board. */
const botTable = () => !!G && !online() && !G.ct && !G.rtv && !G.watch && !G.pz && G.phase !== 'idle';
const BOT = { chat: [], gen: 0 };
const pick = a => a[Math.floor(Math.random() * a.length)];
function botSay(seat, text, ms, aiId) {
  const gen = BOT.gen;
  setTimeout(() => {
    if (gen !== BOT.gen) return;   // the chat was cleared meanwhile
    BOT.chat.push({ from: seatName(seat), seat, text, ts: Date.now(), aiId: aiId || null, rate: 0 }); if (BOT.chat.length > 120) BOT.chat.shift();
    if (!(ui.dockOpen || dockWide())) { Net.st.unread = (Net.st.unread || 0) + 1; flash(seatName(seat) + ': ' + text, 3200); ui.toastChat = true; }
    renderDock(); renderBar();
  }, ms || 900 + Math.random() * 1400);
}
function botChatHtml() {
  const t = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), me = myNm() || T('You');
  // an AI answer can be rated 👍/👎 (kept with the chat, without names or cards, to improve the robots)
  const rate = m => !m.aiId ? '' : `<span class="crate">${[[1, '👍'], [-1, '👎']].filter(([v]) => !m.rate || m.rate === v).map(([v, e]) => `<button data-brate="${m.aiId}:${v}" class="${m.rate === v ? 'on' : ''}" title="${T('Rate this answer: the robots\' chats are kept without names or cards to improve the robots')}" ${m.rate ? 'disabled' : ''}>${e}</button>`).join('')}</span>`;
  return BOT.chat.slice(-80).map(m => `<div class="cm${m.me ? ' me' : ''}"><b>${esc(m.me ? me : m.from)}</b> ${symText(esc(m.text))}<small>${t(m.ts)}</small>${rate(m)}</div>`).join('');
}
const callWord = c => c === 'P' ? T('Pass') : callTxt(c);
// a call that seat made, and what it meant (the explanation the robots bid by)
function botExplain(seat, want) {
  const A = G.auction, last = f => { for (let k = A.length - 1; k >= 0; k--) if (A[k].seat === seat && f(A[k].call)) return k; return -1; };
  let i = want != null ? last(c => c === want) : last(c => c !== 'P');
  if (want == null && i < 0) i = last(() => true);
  if (i < 0) return want != null ? null : T("I haven't bid yet.");
  const c = A[i].call, m = E.explainCall(A.slice(0, i), seat, c, G.cards) || {};
  const why = String(bidTxt(String(m.t || '').replace(/^Pass:\s*/, '')) || '').replace(/<[^>]*>/g, '').trim() || T('nothing special — no better call.');
  return T('My {0}: {1}', callWord(c), why);
}
const BOT_RE = {
  hi: /\b(hi|hello|hey|merhaba|selam|slm|mrb|hei|hallo|hola|salut|bonjour|ciao|privet|cześć|czesc|witam|dzień dobry)\b|привет|здравствуй|你好|您好|hej/i,
  how: /how are you|nasılsın|naber|hvordan går|hvordan har du|qué tal|como estás|ça va|comment vas|come stai|wie geht|как дела|jak się masz|你好吗|怎么样/i,
  thx: /thank|thx|teşekkür|tesekkur|sağol|sagol|sağ ol|takk|gracias|merci|grazie|danke|спасибо|dzięki|dziekuje|dziękuję|谢谢|多谢/i,
  wp: /well played|nice|good job|bravo|helal|aferin|iyi oyna|güzel|godt spilt|bra|bien jugado|bien joué|ben giocato|gut gespielt|молодец|хорошо сыгр|dobrze zagra|super|打得好|厉害|👍|👏/i,
  sorry: /sorry|sori|pardon|özür|kusura|beklager|unnskyld|perdón|perdon|lo siento|désolé|desole|scusa|entschuldig|извини|простите|przepraszam|对不起|抱歉/i,
  why: /why|neden|niye|niçin|ne demek|anlamı|hvorfor|betyr|por qué|que significa|pourquoi|perché|cosa significa|warum|was bedeutet|почему|что значит|dlaczego|co znaczy|为什么|什么意思/i,
  gl: /good luck|iyi şanslar|bol şans|lykke til|suerte|bonne chance|buona fortuna|viel glück|удачи|powodzenia|祝你好运|加油/i,
};
// the call written in the message: 2♥, 2h, 2 hearts in a few languages, 3NT / 3SA / 3BT
function callIn(text) {
  // the suit words first and whole (so "1 sinek" is not read as 1 s = spades), the single letters last
  const m = String(text).toLowerCase().match(/([1-7])\s*(sinek|karo|kupa|pik|kløver|ruter|hjerter|spar|trébol|trebol|diamantes?|corazón|corazon|picas?|trèfle|trefle|carreau|cœur|coeur|pique|fiori|quadri|cuori|picche|treff|kreuz|herz|трефы?|бубны?|черви|пики?|trefl|kier|梅花|方块|红心|黑桃|无将|nt|sa|bt|sk|bez|♣|♦|♥|♠|[cdhs])(?!\p{L})/u);
  if (!m) return null;
  const w = m[2], st = /^(nt|sa|bt|sk|bez|无将)$/.test(w) ? 4 : /♠|^s$|pik|spar|pica|pique|picche|пики|黑桃/.test(w) ? 3 : /♥|^h$|kupa|hjerter|coraz|c(œ|oe)ur|cuori|herz|черви|kier|红心/.test(w) ? 2 : /♦|^d$|karo|ruter|diamante|carreau|quadri|бубны|方块/.test(w) ? 1 : 0;
  return B(+m[1], st);
}
function botSend(text) {
  text = String(text || '').trim().slice(0, 300); if (!text) return;
  BOT.chat.push({ me: true, text, ts: Date.now() }); renderDock();
  const me = U(), p = pd(me), lo = text.toLowerCase();
  // who is asked: "partner" in any language, a robot by its name or its seat, otherwise your partner
  const PARTNER = /\b(ortak|ortağım|ortagim|partner|partnerim|makker|compañero|companero|compañera|partenaire|compagno|compagna|partnerze|partnera)|партн[её]р|搭档/i;
  let to = PARTNER.test(lo) ? p : [1, 2, 3].map(r => (me + r) % 4).find(s => lo.includes(seatName(s).toLowerCase().split(' ')[0]) || lo.includes(String(SEAT[s] || '').toLowerCase()));
  const named = to != null; if (!named) to = p;
  const call = callIn(text), done = G.phase === 'done';
  if (call != null || BOT_RE.why.test(text) && !BOT_RE.how.test(text)) {
    let who = to;
    if (call != null && !named) { const a = [...G.auction].reverse().find(x => x.call === call && x.seat !== me); if (a) who = a.seat; }
    if (who === p && !done && G.phase !== 'idle') return botSay(p, T("Sorry, we can't talk about the bidding during the board 😉 Ask me after it."));
    const r = call != null ? botExplain(who, call) || botExplain(who) : botExplain(who);
    return botSay(who, r);
  }
  // a greeting to the whole table: each robot answers by itself; anything else: the robot asked answers with the AI,
  // and with its own short answers when the AI cannot be reached (none set up, the day's free allowance used up, offline)
  if (BOT_RE.hi.test(text) && !named) { const all = [p, (me + 1) % 4, (me + 3) % 4].filter(() => Math.random() < .8); (all.length ? all : [p]).forEach((s, i) => botSay(s, pick([T('Hi {0}! Good luck 🙂', myNm() || ''), T('Hello! Nice to play with you.'), T('Hi! 👋')]).replace(/ +!/, '!'), 900 + i * 1300 + Math.random() * 800)); return; }
  if (BOT_AI) { botAI(to, text).then(r => botSay(to, r.reply, 300 + Math.random() * 700, r.id)).catch(() => botRule(to, text, named)); return; }
  botRule(to, text, named);
}
function botRule(to, text, named) {
  const me = U(), p = pd(me);
  if (BOT_RE.how.test(text)) return botSay(to, pick([T("I'm good, thanks! And you?"), T('Fine, thanks — enjoying the game!')]));
  if (BOT_RE.hi.test(text)) { const all = named ? [to] : [p, (me + 1) % 4, (me + 3) % 4].filter(() => Math.random() < .8); (all.length ? all : [p]).forEach((s, i) => botSay(s, pick([T('Hi {0}! Good luck 🙂', myNm() || ''), T('Hello! Nice to play with you.'), T('Hi! 👋')]).replace(/ +!/, '!'), 900 + i * 1300 + Math.random() * 800)); return; }
  if (BOT_RE.thx.test(text)) return botSay(to, pick([T("You're welcome!"), '🙂']));
  if (BOT_RE.sorry.test(text)) return botSay(to, pick([T('No problem, partner. Next one!'), T("Don't worry, it happens.")]));
  if (BOT_RE.wp.test(text)) return botSay(to, pick([T('Thanks! 😊'), T('Thank you!'), '😊']));
  if (BOT_RE.gl.test(text)) return botSay(to, T('Good luck to you too!'));
  botSay(to, pick(['🙂', T("Let's keep playing!"), T('Hmm… let me think about the cards.')]));
}
// the robots' AI (a Cloudflare Worker, .github/botchat): it gets what everyone at the table sees, never a hand
const BOT_AI = (() => { try { return localStorage.getItem('bridge-bot-ai') || ''; } catch (e) { return ''; } })() || 'https://bridge-bots.bridgeplay.workers.dev/';   // the Worker's address (a test one can be set in localStorage)
const SEAT_EN = ['North', 'East', 'South', 'West'];
function botTableState() {
  const g = G.play, st = { phase: G.phase === 'bid' ? 'bidding' : G.phase === 'play' ? 'play' : 'the board is over' };
  st.auction = G.auction.map(a => SEAT_EN[a.seat] + ' ' + callTxt(a.call)).join(', ');
  if (g && g.contract) { const c = g.contract; st.contract = callTxt(B(c.level, c.strain)) + (c.dbl === 2 ? 'XX' : c.dbl ? 'X' : '') + ' by ' + SEAT_EN[c.decl]; st.tricks = 'North-South ' + g.tricks[0] + ', East-West ' + g.tricks[1]; }
  const e = G.result; if (e && e.c) { const d = e.tricks - e.c.level - 6; st.result = d >= 0 ? 'made' + (d ? ' +' + d : '') : 'down ' + -d; } else if (e && e.passed) st.result = 'passed out';
  return st;
}
async function botAI(seat, text) {
  const me = U(), role = s => sideOf(s) === sideOf(me) ? 'partner' : 'opponent';
  const body = { lang: chatLang(text), text, tz: botTz(), me: myNm() || '', meSeat: SEAT_EN[me], bot: { name: seatName(seat), seat: SEAT_EN[seat], role: role(seat) },
    others: [1, 2, 3].map(r => (me + r) % 4).filter(s => s !== seat).map(s => ({ name: seatName(s), seat: SEAT_EN[s], role: role(s) })),
    table: botTableState(), history: BOT.chat.slice(-9, -1).map(m => ({ mine: !!m.me, from: m.from || '', text: m.text })) };
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 18000);
  try {
    const r = await fetch(BOT_AI, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    const j = await r.json(); if (!r.ok || !j.reply) throw new Error(j.error || r.status);
    return { reply: String(j.reply).slice(0, 280), id: /^[0-9a-f-]{36}$/.test(j.id || '') ? j.id : null };
  } finally { clearTimeout(tm); }
}
/* the administrator: how much of the free services is used — the robots' chat (Gemini and Workers AI, a day), the
   errors, and the online database (players online at once against its limit, players, logins today); a bar turns
   orange from 70% and red from 90% of a limit. The limits are the free plans' (Nov 2026): check the providers' pages */
const USE_LIMITS = { gemini: 1000, ai: 2000, online: 100 };
async function showUsage() {
  const shell = body => openOv('use', `<h2>📈 ${T('Usage and limits')}</h2>${body}<div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  shell(`<div class="muted">${T('Loading…')}</div>`);
  let d = null; try { const r = await fetch(BOT_AI.replace(/\/$/, '') + '/usage', { headers: await adminAuth() }); d = await r.json(); if (!r.ok) throw new Error(d.error || r.status); } catch (e) { d = { err: String(e.message || e) }; }
  if (ui.overlay !== 'use') return;
  const bar = (label, n, lim, note) => { const p = lim ? Math.min(100, Math.round(100 * n / lim)) : 0, c = p >= 90 ? 'bad' : p >= 70 ? 'warn' : 'ok';
    return `<div class="userow"><div><b>${label}</b> <span>${n}${lim ? ' / ' + lim : ''}</span></div>${lim ? `<div class="usebar ${c}"><i style="width:${p}%"></i></div>` : ''}${note ? `<small>${note}</small>` : ''}</div>`; };
  const today = new Date().toISOString().slice(0, 10), days = (d && d.days) || [];
  const on = (n, src) => days.filter(x => x.d === n && x.src === src).reduce((a, x) => a + x.n, 0);
  const gemT = on(today, 'gemini'), aiT = on(today, 'ai');
  const dayList = [...new Set(days.map(x => x.d))].sort().reverse().map(n => `<tr><td>${n}</td><td class="n">${on(n, 'gemini')}</td><td class="n">${on(n, 'ai')}</td><td class="n">${days.filter(x => x.d === n).reduce((a, x) => a + x.n, 0)}</td></tr>`).join('');
  const c = Net.st.cloud || {}, onl = (c.on || []).length;
  const warn = [gemT >= USE_LIMITS.gemini * 0.9 && T('Gemini is near its free daily limit: Llama answers when it is used up.'), aiT >= USE_LIMITS.ai * 0.9 && T('Workers AI is near its free daily limit: then the robots answer with short ready lines.'), onl >= USE_LIMITS.online * 0.7 && T('Many players online at once: the free database allows 100 connections.')].filter(Boolean);
  shell(`${warn.length ? warn.map(w => `<div class="err">⚠ ${w}</div>`).join('') : `<div class="okmsg">✅ ${T('Everything is well within the free limits.')}</div>`}
    <div class="grp"><span>💬 ${T("Robots' chat today")}</span>
      ${d && d.err ? `<div class="muted">⚠ ${esc(d.err)}</div>` : bar('Gemini' + (d.model ? ' (' + esc(d.model) + ')' : ''), gemT, USE_LIMITS.gemini, T('about {0} answers a day on the free plan', USE_LIMITS.gemini)) + bar('Workers AI (Llama)', aiT, USE_LIMITS.ai, T('the free plan has 10,000 Neurons a day'))}
      ${dayList ? `<table class="res"><thead><tr><th>${T('Date')}</th><th class="n">Gemini</th><th class="n">Llama</th><th class="n">${T('Total')}</th></tr></thead><tbody>${dayList}</tbody></table>` : ''}</div>
    <div class="grp"><span>🐞 ${T('Errors on devices')}</span>${bar(T('Last 24 hours'), (d && d.errors && d.errors.n) || 0, 0, T('{0} kinds', (d && d.errors && d.errors.kinds) || 0))}</div>
    <div class="grp"><span>🗄 ${T('Online database')}</span>${bar(T('Players online now'), onl, USE_LIMITS.online, T('the free plan allows 100 connections at once'))}${bar(T('Players'), c.users == null ? '—' : c.users, 0)}${bar(T('Logins today'), c.logins == null ? '—' : c.logins, 0)}</div>`);
}
/* the administrator: the errors the players' devices reported (BridgePlay and the club program), read from the Worker with
   his database sign-in (no separate key): newest first, how many times, the version, the device; 🗑 clears the list */
async function adminAuth() {
  try { await Net.Cloud.session(myNm(), SET.pinH); } catch (e) {}
  const t = await Net.Cloud.idToken().catch(() => ''); if (t) return { Authorization: 'Firebase ' + t };
  let key = ''; try { key = localStorage.getItem('bridge-bot-review') || ''; } catch (e) {}
  return key ? { Authorization: 'Bearer ' + key } : {};
}
const uaShort = ua => { ua = String(ua || ''); const os = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '?';
  const br = /SamsungBrowser/.test(ua) ? 'Samsung' : /EdgA?\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''; return os + (br ? ' · ' + br : ''); };
async function showErrs() {
  const shell = body => openOv('errs', `<h2>🐞 ${T('Errors on devices')}</h2>${body}<div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  shell(`<div class="muted">${T('Loading…')}</div>`);
  let d; try { const r = await fetch(BOT_AI.replace(/\/$/, '') + '/errors', { headers: await adminAuth() }); d = await r.json(); if (!r.ok) throw new Error(d.error || r.status); }
  catch (e) { shell(`<div class="muted">⚠ ${esc(String(e.message || e))}</div>`); return; }
  if (ui.overlay !== 'errs') return;
  const day = ts => new Date(ts).toLocaleString([], { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const L = (d.rows || []).sort((a, b) => b.last - a.last), now = Date.now(), d1 = L.filter(x => now - x.last < 864e5).length;
  const rows = L.map(x => `<details class="errrow${now - x.last < 864e5 ? ' new' : ''}"><summary><b>${esc(x.msg)}</b><small>${x.app === 'club' ? '🏛 ' + T('Clubs') : '🃏 BridgePlay'} · ${day(x.last)} · ${x.n}× · ${esc(x.ver || '?')} · ${esc(uaShort(x.ua))}</small><small>${esc(x.src || '')}</small></summary><pre>${esc(x.stack || '')}</pre><small>${esc(x.ua || '')} · ${esc(x.lang || '')} · ${esc(x.page || '')} · ${T('first')} ${day(x.first)}</small></details>`).join('');
  shell(rows ? `<div class="muted">${T('Last 30 days')}: ${L.length} · ${T('Last 24 hours')}: ${d1}</div><div class="errlist">${rows}</div><div class="row2"><button class="btn" id="errClear">🗑 ${T('Clear the list')}</button></div>` : `<div class="okmsg">${T('No errors reported. 🎉')}</div>`);
  const c = document.getElementById('errClear'); if (c) c.onclick = () => askYes(T('Clear the list') + '?', async () => { try { await fetch(BOT_AI.replace(/\/$/, '') + '/errors/clear', { method: 'POST', headers: await adminAuth() }); } catch (e) {} showErrs(); });
}
// the end of a board: now and then a word from the table, as people do
function botBoardEnd(e) {
  if (!e || e.passed || Math.random() > .4) return;
  const me = U(), p = pd(me), opp = (me + 1 + 2 * Math.floor(Math.random() * 2)) % 4, ours = sideOf(e.c.decl) === sideOf(me), made = e.tricks >= e.c.level + 6;
  if (ours && made) { if (e.c.decl === p) botSay(p, T('We made it! 🙂'), 1500); else if (Math.random() < .6) botSay(p, T('Well played, partner! 👍'), 1500); else botSay(opp, T('Well played!'), 1500); }
  else if (ours) botSay(p, e.c.decl === p ? T('Sorry partner, my fault.') : T('Unlucky.'), 1500);
  else if (!made) botSay(p, T('Nice defence, partner! 👍'), 1500);
}
function seatLabel(seat) {
  const g = G.play, tags = [];
  if (seat === G.dealer && G.phase === 'bid') tags.push('<span class="tag">D</span>');
  if (g && seat === g.contract.decl) tags.push('<span class="tag">Decl</span>');
  if (g && seat === g.dummy) tags.push('<span class="tag">Dummy</span>');
  const nm = online() && Net.st.names[seat];
  // your own seat shows your name (the one you use at online tables), other seats the player's name or "Robot"
  let myNm = ""; try { myNm = localStorage.getItem("bridge-table-name") || ""; } catch (e) {}
  const mine = (online() && Net.st.names[U()]) || myNm;
  let who = seat === meSeat() ? (mine || T("You")) : nm ? nm + (Net.st.away && Net.st.away[seat] ? " (" + T("away · robot plays") + ")" : g && userControls(seat) ? " (" + T("you play") + ")" : "") : (g && userControls(seat) ? T("You play") : esc(seatName(seat)));   // a robots' table's robot: its name
  // a player at your online table looks like a robot's name (no ✕: the user, 2026-12-05); ☰ → Online → Seats has Remove
  if (nm && seat !== meSeat()) who = esc(who);
  else if (seat === meSeat()) who = `<b class="pname" data-who="${esc(mine || T('You'))}">${esc(who)}</b>`;   // your own label opens your card (to change what the others see)
  if (seat !== meSeat() && G && G.cards) who = `<b class="pname" data-seatcard="${seat}">${who}</b>`;   // another player's label: that player's convention card (the user, 2026-12-27)
  const turn = (G.phase === 'bid' && bidTurn() === seat) || (G.phase === 'play' && g.turn === seat);
  return `<span class="lbl${turn ? ' turn' : ''}"><span class="${vulOf(G.board, seat) ? 'vn' : ''}">${SEAT[seat]}</span> ${who} ${tags.join('')}</span>`;
}
const backs = n => `<span class="backs">${'<i></i>'.repeat(Math.min(n, 13))}</span>`;
function renderBar() {
  if (!G) return;
  const b = G.board, u = U(), uNS = sideOf(u) === 0;
  const topbot = uNS ? vulOf(b, 0) : vulOf(b, 1), lr = uNS ? vulOf(b, 1) : vulOf(b, 0);
  const dst = ['bottom:-1px;left:50%;transform:translateX(-50%)', 'left:1px;top:50%;transform:translateY(-50%)', 'top:-1px;left:50%;transform:translateX(-50%)', 'right:1px;top:50%;transform:translateY(-50%)'][rel(G.dealer)];
  let con = '—', tr = '';
  if (G.play) { const c = G.play.contract; con = `${callHtml(B(c.level, c.strain))}${c.dbl === 1 ? ' X' : c.dbl === 2 ? ' XX' : ''} <span class="sm">${SEAT[c.decl]}</span>`; const us = sideOf(u); tr = `${T('Us')} <b class="tk">${G.play.tricks[us]}</b> · ${T('Them')} <b class="tk">${G.play.tricks[1 - us]}</b>`; }
  // the contract box (a score table like the others): the declaring side's cell shows the tricks it needs
  const conBox = () => { const p = G.play, c = p && p.contract, us = sideOf(u), need = c ? 6 + c.level : 0;
    const cell = (sd, l) => `<span class="cc${c && sideOf(c.decl) === sd ? ' dec' : ''}"><span class="sl">${l}</span><b>${p ? p.tricks[sd] : '–'}</b>${c && sideOf(c.decl) === sd ? `<i>/ ${need}</i>` : ''}</span>`;
    return `<button class="box sbox cbox" id="bAuc" title="${T('Show the auction')}"><small>${T('Contract')}</small><span class="cct">${con}</span><span class="ccs">${cell(us, T('Us'))}${cell(1 - us, T('Them'))}</span></button>`; };
  if (G.rtv) { const b = G.rtv.b;
    $('bar').innerHTML = `<div class="vulbox" title="Board ${b.bn}" style="border-color:${topbot ? 'var(--vul)' : '#f4f4f0'} ${lr ? 'var(--vul)' : '#f4f4f0'}">${b.bn}<span class="dl" style="${dst}">D</span></div>
     ${conBox()}
     <div class="box rtsys"><b>🔴 ${esc(rtSysName(b.sys))}</b></div>
     ${typeof Net !== 'undefined' ? (n => `<button class="btn hbtn narrowonly${n ? ' gold' : ''}" id="bChat" title="${T('Chat')}"><b aria-hidden="true">💬</b><small>${T('Chat')}</small>${n ? `<span class="cbn">${n}</span>` : ''}</button>`)((Net.st.unread || 0) + (Net.st.lunread || 0) + (G && G.ct && typeof CT !== 'undefined' ? CT.chU || 0 : 0)) : ''}<button class="btn hbtn" id="bHome" title="${T('Home')}"><b aria-hidden="true">🏠</b><small>${T('Home')}</small></button><button class="btn new hbtn" id="bRtSit" title="${T('Sit down')}"><b aria-hidden="true">🪑</b><small>${T('Sit down')}</small></button>`;
    return; }
  const g = G.play;
  const canClaim = G.ct ? (typeof ctClaimable === 'function' && ctClaimable()) : G.phase === "play" && !g.trick.length && claimSeat() != null && g.hands[g.turn].length <= 8 && g.hands[g.turn].length > 0;
  const last = HIST.length ? HIST[HIST.length - 1] : null;
  const lastTxt = last ? (last.imp != null ? (fmtSigned(last.imp) + ' IMP · ' + last.mp + '%') : fmtSigned(last.us || 0)) : '&nbsp;';
  const per = Store.periods(HIST)[0];
  // at an online table the box shows the table score (North-South against East-West), not your own day
  const tblScore = online() && typeof Net !== "undefined" && Net.st.on ? (Net.st.score || { ns: 0, ew: 0, n: 0 }) : null;
  const cts = G && G.ct && typeof CT !== 'undefined' && CT.tbl ? (CT.tbl.watch ? { n: 0, watch: 1 } : CT.sc) : null;   // a club table: the tournament's score, not your day (watching: the tournament's boards, the user 2026-12-27)   // a club table: the tournament's score, not your day
  // a score box as a small table: a title strip, label – value rows (plus green, minus red), a line under it
  const sv = v => v == null ? '<span class="sv">—</span>' : `<span class="sv${v > 0 ? ' pos' : v < 0 ? ' neg' : ''}">${fmtSigned(Math.round(v * 10) / 10)}</span>`;
  const sbox = (tag, id, title, rows, foot) => `<${tag} class="box sbox"${id ? ` id="${id}" title="${title}"` : ''}><small>${title}</small>${rows.map(([l, v]) => `<span class="srow"><span class="sl">${l}</span>${v}</span>`).join('')}${foot ? `<span class="sf">${foot}</span>` : ''}</${tag}>`;
  const pctTxt = p => p == null ? '<span class="sv">—</span>' : `<span class="sv">${p}%</span>`;
  const lastFoot = last ? T('last:') + ' ' + (last.imp != null ? fmtSigned(last.imp) + (last.mp != null ? ' · ' + last.mp + '%' : '') : fmtSigned(last.us || 0)) : '';
  $('bar').innerHTML = `
   <div class="vulbox" title="Board ${b}" style="border-color:${topbot ? 'var(--vul)' : '#f4f4f0'} ${lr ? 'var(--vul)' : '#f4f4f0'}">${b}<span class="dl" style="${dst}">D</span></div>
   ${conBox()}
   ${talkOn() ? `<button class="box talkbox${TALK.on ? ' rec' : ''}" id="bTalk"><b>${TALK.on ? '🔴' : '🎤'}</b><small>${T(TALK.on ? 'Talking… tap to stop' : 'Tap to talk')}</small></button>` : tblScore ? sbox('button', 'bTblScore', T('Table score'), [['NS', sv(tblScore.ins || 0)], ['EW', sv(tblScore.iew || 0)]], `IMP${tblScore.mpn ? ' · NS ' + Math.round(tblScore.mp / tblScore.mpn) + '%' : ''} · ${tblScore.n} ${T('boards')}${tblScore.wait ? ' ⏳' : ''}`) : cts ? sbox('button', 'bCtSc', T('Tournament') + (cts.pos ? ' · ' + cts.pos + '/' + cts.of : ''), [['IMP', cts.n ? sv(cts.imp) : sv(null)], ['MP', cts.n && cts.mpn !== 0 ? pctTxt(cts.pct.toFixed(1)) : pctTxt(null)]], cts.last ? T('last:') + ' ' + fmtSigned(cts.last.imp) + (cts.last.mp != null ? ' · ' + Math.round(cts.last.mp) + '%' : cts.last.dd ? ' · DD' : '') : cts.n + ' ' + T('boards')) : sbox('div', '', T('You') + ' · ' + T('Today'), [['IMP', per.scored ? sv(per.impSum) : sv(null)], ['MP', pctTxt(per.scored ? per.mpAvg : null)]], lastFoot)}
   <button class="btn hbtn" id="bHome" title="${T('Home')}"><b aria-hidden="true">🏠</b><small>${T('Home')}</small></button>
   <div class="spacer"></div>
   <div class="tools">
     ${G.phase === 'done' && G.result ? '' : `<button class="btn new${ui.confirmNew > Date.now() ? ' warn' : ''}" id="bNew"><i>🔄</i><span>${ui.confirmNew > Date.now() ? T('Sure?') : T('New Deal')}</span></button>`}
     <button class="btn" id="bUndo" ${(G.ct ? typeof ctUndoable === 'function' && ctUndoable() : guest() ? G.phase !== "done" || true : UNDO.some(u => u.by === ME()) || (canFix() && UNDO.some(u => u.by === 'robotfix'))) ? "" : "disabled"}${canFix() ? ` title="${T("Take back the robot's card")}"` : ''}>${canFix() ? '<i>↩</i><span>🤖</span>' : `<i>↩</i><span>${T('Undo')}</span>`}</button>
     ${G.ct ? `<button class="btn ctonly" id="bCtHist"><i>📜</i><span>${T('History')}</span></button>` : ''}
     <button class="btn gold" id="bHint"><i>💡</i><span>${T('Hint')}</span></button>
     <button class="btn" id="bClaim" ${canClaim ? '' : 'disabled'}><i>✋</i><span>${T('Claim')}</span></button>
     ${guest() ? `<button class="btn" id="nLeave" hidden title="${T("Leave")}"><i>🚪</i><span> ${T("Leave")}</span></button>` : online() ? `<button class="btn" id="nStop" hidden title="${T("Close table")}"><i>🚪</i><span> ${T("Close table")}</span></button><button class="btn" id="nHostLeave" hidden title="${T("Leave")}"><i>🚶</i><span> ${T("Leave")}</span></button>` : ''}
     ${typeof Net !== "undefined" ? (n => `<button class="btn narrowonly${n ? " gold" : ""}" id="bChat" title="${T("Chat")}">💬${n ? `<span class="cbn">${n}</span>` : ""}</button>`)((Net.st.unread || 0) + (Net.st.lunread || 0) + (G && G.ct && typeof CT !== "undefined" ? CT.chU || 0 : 0)) : ""}
     <span class="menuwrap">${(n => `<button class="btn${n ? " gold" : ""}" id="bMenu" title="${T('Menu')}" aria-expanded="${ui.menu ? 'true' : 'false'}">☰${n ? `<span class="cbn">${n}</span>` : ""}</button>`)(typeof Net !== "undefined" ? (Net.st.unread || 0) + (Net.st.lunread || 0) : 0)}${ui.menu ? `<div class="menu" role="menu">
       <button class="btn${online() ? " gold" : ""}" id="bNet">${online() ? T("Online") + " ●" : T("Online")}</button>
       <button class="btn" id="bBell" title="${T("Sound when it is your turn")}">${(SET.alert || "online") === "off" ? "🔕 " + T("Turn sound off") : "🔔 " + T("Turn sound on")}</button>
       ${online() && !guest() ? `<button class="btn${Net.st.teach ? ' gold' : ''}" id="nTeach">🎓 ${T('Teacher table')}: ${T(Net.st.teach ? 'On' : 'Off')}</button>` : ''}
       ${G && G.ct && typeof CT !== 'undefined' && CT.tbl && !CT.tbl.watch ? `<button class="btn" data-ctchat="1">💬 ${T('Table chat')}${CT.chU ? ' (' + CT.chU + ')' : ''}</button><button class="btn" data-cttdcall="1">🧑‍⚖️ ${T('Call the TD')}</button>${typeof ctTdOf === 'function' && ctTdOf(ctFind(CT.tbl.key)) ? `<button class="btn gold" data-cttdp="${esc(CT.tbl.key)}">🧑‍⚖️ ${T('TD panel')}</button>` : ''}` : ''}
       ${G && G.ct && typeof CT !== 'undefined' && CT.tbl && CT.tbl.key && CT.tbl.key.startsWith('_bo|') && !CT.tbl.watch && typeof boOwn === 'function' && boOwn(CT.tbl.id) ? `<button class="btn closeb" data-boclose="${esc(CT.tbl.id)}">🚪 ${T('Close the table')}</button>` : ''}
       <button class="btn" id="bHist">📜 ${T('History')}</button>
       <button class="btn" id="bRes">📊 ${T('Results')}</button>
       <button class="btn" id="bSet">⚙ ${T('Settings')}</button>
       <button class="btn" id="bHelp">❔ ${T('Help')}</button>
     </div>` : ''}</span>
   </div>`;
}
function explHtml(e, prefix) {
  if (!e) return T('Tap any call to see what it means.');
  const m = e.m || {}, ci = m.cv ? E.convInfo(m.cv) : null;
  if (e.al) return `<b>${prefix || SEAT[e.seat] + ':'} ${callHtml(e.call)}</b> <span class="al">⚠ ${T('Alert')}</span> ${esc(e.al)}<div class="muted">${T('Robot reading')}: ${symText(bidTxt(m.t))}</div>`;
  return `<b>${prefix || SEAT[e.seat] + ':'} ${callHtml(e.call)}</b> — ${symText(bidTxt(m.t))}${ci ? `<div class="cv"><span>${ci.n}</span>${symText(ci.d)}</div>` : ''}`;
}
// rv: a finished board from Results ({ board, dealer, seat, sel }): its calls are tapped with data-ri
function auctionTable(auction, phaseBid, rv) {
  const aucKey = G ? G.id + ":" + auction.length : "";   // the newest call drops in once
  setTimeout(() => { if (!rv) ui.aucSeen = aucKey; }, 0);
  const cols = [3, 0, 1, 2], board = rv ? rv.board : G.board, me = rv ? rv.seat : U(), sel = rv ? rv.sel : ui.lastExpl;
  const turnS = !rv && phaseBid && G && G.phase === 'bid' ? bidTurn() : -1;
  let o = '<table><thead><tr>' + cols.map(s => `<th class="${vulOf(board, s) ? 'v' : ''} ${s === me ? 'me' : ''}${s === turnS ? ' turn' : ''}">${SEAT[s]}${rv ? '' : `<small${s !== me && G && G.cards ? ` class="pname" data-seatcard="${s}"` : ''}>${esc(seatName(s))}</small>`}</th>`).join('') + '</tr></thead><tbody><tr>';
  let col = cols.indexOf(rv ? rv.dealer : G.dealer); for (let i = 0; i < col; i++) o += '<td></td>';
  auction.forEach((e, i) => { o += `<td><span class="c${i === sel ? " sel" : ""}${!rv && i === auction.length - 1 && G && G.phase === "bid" && ui.aucSeen !== G.id + ":" + auction.length ? " newc" : ""}${e.m && e.m.cv ? ' cvb' : ''}${e.al ? ' alrt' : ''}" ${rv ? 'data-ri' : 'data-ai'}="${i}">${callHtml(e.call)}${e.al ? '!' : ''}</span></td>`; col++; if (col === 4) { o += '</tr><tr>'; col = 0; } });
  if (phaseBid) o += '<td>?</td>';
  return o + '</tr></tbody></table>';
}
function auctionPanel() {
  // the explanation appears only when you tap a call (or ask for a hint); tap again to close it
  const e = ui.hintBid ? { call: ui.hintBid.call, m: ui.hintBid.m } : (ui.lastExpl != null ? G.auction[ui.lastExpl] : null);
  const ex = e ? explHtml(e, ui.hintBid ? 'Suggestion:' : null) : '';
  return `<div class="auction">${auctionTable(G.auction, G.phase === 'bid')}</div>${e && SET.expl ? `<div class="expl" id="dExpl" role="button" tabindex="0">${ex}</div>` : `<div class="muted tap">${T("Tap a call to see what it means")}</div>`}`;
}
/* online waiting room: who sits where, free seats to take, and the host's Start button */
const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
// start screen: shown when the app opens, before anything is dealt
// a board as a guest saw it at an online table: the other hands are hidden (-1), so it cannot be played or shown on this device
function gHidden(g) { return !!(g && Array.isArray(g.deal) && g.deal.some(h => Array.isArray(h) && h.some(c => c == null || c < 0))); }
function idleG() { const g = lobbyG(); g.id = "idle"; g.phase = "idle"; return g; }
// Start on the start screen: carry on with the saved board, or deal a new one
function resume() {
  const s = ui.saved; ui.saved = null;
  if (!s || s.phase === "done" || gHidden(s)) {
    // practising conventions: a table on the database, others sit down at once (the user, 2026-12-28); no network: here
    if (pracList().length && typeof prOpen === 'function' && !online()) { prOpen().then(ok => { if (!ok) newBoard(); }); return; }
    newBoard(); return;
  }
  G = s; if (!G.field || !G.field.done) Field.start(G); else Field.live[G.id] = { f: G.field, deal: G.deal, board: G.board };
  render(); tick();
}
function idleHtml() {
  const cont = ui.saved && ui.saved.phase !== "done";
  return `<div class="lobby"><h3>BridgePlay</h3><div class="muted">Nothing is dealt yet. ${cont ? "Your last board is waiting." : ""}</div>
    <div class="row2"><button class="btn new" id="bGo">${cont ? "Continue" : "Start"}</button><button class="btn" id="bNet">Online</button></div>
    ${typeof Net !== "undefined" ? Net.pendHtml() + `<h3>Open tables</h3>` + Net.tablesHtml() : ""}</div>`;
}
function lobbyG() {
  const bn = BOARD + 1;
  return { id: "lobby-" + Date.now().toString(36), board: bn, dealer: dealerOf(bn), deal: [[], [], [], []], auction: [], phase: "lobby", play: null, result: null, claimed: false, field: null, cards: sideCards() };
}
/* a small card table: who sits at each side (cells by seat) and something on the felt in the middle;
   bottom: the seat drawn at the bottom */
function seatTable(cells, mid, bottom) {
  const pos = s => ["s", "w", "n", "e"][(s - bottom + 4) % 4];
  return `<div class="tbl">${[0, 1, 2, 3].map(s => `<div class="tseat ${pos(s)}"><small>${SEAT[s]}</small>${cells[s]}</div>`).join("")}<div class="tmid">${mid}</div></div>`;
}
// the waiting room of an online table, drawn as the table itself
function lobbyHtml() {
  const nm = Net.st.names || {}, me = U(), away = Net.st.away || {};
  const cell = s => {
    const who = nm[s];
    if (!who) return `<i>${T("Robot")}</i>${guest() ? `<button class="btn" data-sit="${s}">${T("Sit here")}</button>` : ""}`;
    return `<b>${esc(who)}${s === me ? " " + T("(you)") : ""}</b>${away[s] ? `<em>${T("away · robot plays")}</em>` : ""}${!guest() && s !== me ? `<button class="btn" data-kick="${s}">${T("Remove")}</button>` : ""}`;
  };
  const mid = guest() ? `<div class="muted">${T("Waiting for the host to start.")}<br>${T("“Sit here” asks the host to move you.")}</div><button class="btn" id="nLeave">🚪 ${T("Leave the table")}</button>`
    : `<button class="btn new" id="bStart">${T("Start")}</button><button class="btn" id="bNet">${T("Online")}</button>`;
  const inv = guest() ? "" : `<div class="grp"><span>👥 ${T("Invite players")}${Net.st.priv ? " · 🔒 " + T("Private table") : ""}</span>${Net.peopleHtml()}</div>`;
  return `<div class="lobby"><h3>${T("Online table")}</h3>${guest() ? "" : Net.pendHtml()}${seatTable([0, 1, 2, 3].map(cell), mid, me)}${inv}${Net.scoreHtml()}</div>`;
}
function renderTable() {
  for (let seat = 0; seat < 4; seat++) {
    const r = rel(seat), el = $('pos' + r);
    if (r === 0) { el.innerHTML = fanHtml(seat, 78) + seatLabel(seat); continue; }
    let inner = '';
    // dummy opposite you is laid out as on a real table: one column per suit
    if (isVisible(seat)) inner = r === 2 ? fanHtml(seat, 78) : vHand(seat);   // your partner's dummy opposite: a fan like your own hand, easy to pick from
    else if (G.phase === 'play') inner = backs(G.play.hands[seat].length);
    else if (G.phase === 'bid' && G.deal && G.deal[seat]) inner = backs(G.deal[seat].length);   // wider screens show the players beside you while bidding
    el.innerHTML = seatLabel(seat) + inner;
  }
  $('table').classList.toggle('bidding', G.phase === 'bid');
  const C = $('center');
  $("table").classList.toggle("lobby", G.phase === "lobby" || G.phase === "idle"); document.body.classList.toggle("inlobby", G.phase === "lobby" || G.phase === "idle");
  if (G.phase === "lobby" || G.phase === "idle") { C.innerHTML = G.phase === "idle" ? idleHtml() : lobbyHtml(); return; }
  if (G.phase === 'bid') C.innerHTML = auctionPanel();
  else if (G.phase === 'play' && G.rtv && G.rtv.done) C.innerHTML = rtDoneHtml(G.rtv.b);   // a system table's board over: the result and the double-dummy table in the middle
  else if (G.phase === 'play' && ui.ask) C.innerHTML = `<div class="askbox"><div>❓ ${esc(askText(ui.ask.a))}</div><div class="row2"><button class="btn new" data-askr="1">${T('Accept')}</button><button class="btn" data-askr="0">${T('Decline')}</button></div></div>`;   // a claim: the hands are open, the question sits in the middle
  else if (G.phase === 'play') {
    // tap the table to look at the last finished trick; tap again (or wait) to come back
    const H = G.play.history, last = ui.showLast && H.length ? H[H.length - 1] : null;
    const tr = last ? last.cards : G.play.trick, w = last ? last.w : (tr.length === 4 ? E.trickWinner(tr, G.play.trump) : -1);
    // the card just played slides in from its player; a full trick then slides to the side that won it
    const akey = G.id + ':' + H.length + ':' + G.play.trick.length, fresh = ui.animKey !== akey; ui.animKey = akey;
    C.innerHTML = `<div class="trick${last ? " lasttrick" : ""}" id="trickArea">` + tr.map((x, i) => cardHtml(x.c, "tc p" + rel(x.s) + (x.s === w ? " win" : "") + (!last && i === tr.length - 1 && fresh ? " fly" : "") + (!last && tr.length === 4 ? " gather g" + rel(w) : ""))).join("") + (last ? `<div class="lastlbl">Last trick (${H.length}) — won by ${SEAT[last.w]}</div>` : (H.length && !tr.length ? `<div class="lasthint">${T("Tap here to see the last trick")}</div>` : "")) + "</div>";
  } else {
    // end of board: all four hands stay open on the table, the result sits in a banner in the middle
    const e = G.result;
    { const first = ui.doneSeen !== G.id; if (first) setTimeout(() => { ui.doneSeen = G.id; }, 0); var doneCls = first ? (e && e.us > 0 ? " good" : e && e.us < 0 ? " bad" : "") : ""; }
    const tab = (e && e.dd && e.dd.tab) || (G.field && G.field.dd && G.field.dd.tab);
    C.innerHTML = e && tab ? `<button class="rtdone ddend" id="oShow"><span class="rtres">${resultLine(e)}${e.imp != null ? `<small>${fmtSigned(e.imp)} IMP${e.mp != null ? ` · ${e.mp}% MP` : ''}</small>` : ''}</span>${ddTabHtml(tab)}<span class="ddtap">👆 ${T('Tap for the details')}</span></button><button class="btn new ddnext" id="oNext2">▶ ${T('Next deal')}</button>` : e ? `<button class="donebanner${doneCls}" id="oShow">${resultLine(e)}${e.imp != null ? `<small>${fmtSigned(e.imp)} IMP${e.mp != null ? ` · ${e.mp}% MP` : ''}</small>` : (G.field && !G.field.done && !e.bo ? `<small>Robot tables: ${G.field.tables.length}/${G.field.n || 10}…</small>` : "")}${e.prv ? `<small class="prvsum">${prvSum(e.prv)}</small>` : ""}<small>${T("Tap for details")}</small></button><button class="btn new" id="oNext2" style="align-self:center;margin-top:8px">${T("Next deal")}</button>` : '';
  }
  if (ui.toast) C.insertAdjacentHTML('beforeend', `<div class="toast" id="toast">${ui.toast}</div>`);
  layoutFans(); fitTable(); updateRcpt();
}
// still taller than the window (a long suit in dummy): make the dummy's cards smaller until the page fits
function fitTable() {
  // the cards of the trick: North's on top and South's at the bottom of the middle must never meet, so their size follows the room
  { const c = $("center"); if (c && c.clientHeight) { const hand = parseFloat(getComputedStyle($("pos0")).getPropertyValue("--fcw")) || 64; const w = Math.max(26, Math.min(hand >= 45 ? hand : 80, 80, (c.clientHeight - 12) / 3.05, (c.clientWidth - 8) / 2.65));  /* on a phone (small hand cards) the trick may be bigger */ c.style.setProperty("--tcw", w.toFixed(1) + "px"); } }
  const d = document.querySelector(".dcols"); if (!d || !G || G.phase === "idle") return;
  const over = document.documentElement.scrollHeight - innerHeight; if (over <= 0) return;
  const n = +d.dataset.n || 1, cur = +d.dataset.dw || 52, dw = Math.max(26, Math.floor(cur - over / (1.3 + (n - 1) * 0.5)) - 1);
  if (dw >= cur) return;
  ui.dwFit = { h: innerHeight, w: innerWidth, dw }; d.style.setProperty("--dw", dw); d.dataset.dw = dw;
}
function layoutFans() {
  document.querySelectorAll('.fan').forEach(el => {
    const n = el.children.length; if (!n) return;
    const W = el.clientWidth, max = +el.dataset.max || 70;
    // classic cards: as wide as fits, and on short screens low enough for the hand to stay in view
    const big = SET.big ? 1.3 : 1;
    if (SET.style !== "modern") {
      // short cards (as on the big bridge sites): the name plate covers their lower part, the rank and suit stay in view
      const hmax = innerHeight * (innerHeight < 450 ? 0.14 : innerHeight < 600 ? 0.155 : 0.2) * big / 1.25, side = (W - (n - 1)) / n;
      let cw = Math.max(20, Math.min(64 * big, side, hmax)), ov = 1;
      // a narrow screen: the cards overlap a little (the rank stays in view at the left) so they can be bigger
      if (side < 44 && n > 1) { cw = Math.max(20, Math.min(64 * big, hmax, W / (1 + (n - 1) * 0.68))); ov = Math.min(1, (W - cw) / (n - 1) - cw); }
      el.classList.toggle("ovl", ov < 0);
      el.style.setProperty("--cw", cw + "px"); el.style.setProperty("--ov", ov + "px"); if (el.parentElement) el.parentElement.style.setProperty("--fcw", cw + "px"); return;
    }
    // low enough for the hands to stay in view: two fans (your hand and the dummy or partner opposite, a system table) share the height
    // a phone (narrow screen): every card side by side, none covering another, tall, a big rank over a big suit
    // (the user, 2026-12-28, as on the big bridge sites)
    // the cards keep the size of a full hand of 13 as the hand gets shorter
    const side = (W - 12) / 13, tall = side < 44;
    el.classList.toggle('tall', tall);
    if (tall) { el.style.setProperty('--cw', Math.max(16, side) + 'px'); el.style.setProperty('--ov', '1px'); return; }
    const fans = document.querySelectorAll('#pos0 .fan, #pos2 .fan').length, hmax = innerHeight * (fans > 1 ? 0.16 : 0.27) / 1.42;
    const cw = Math.max(28, Math.min(max * big, W / (1 + (n - 1) * 0.44), hmax));
    const step = n > 1 ? Math.min(cw * 1.04, (W - cw) / (n - 1)) : 0;
    el.style.setProperty('--cw', cw + 'px'); el.style.setProperty('--ov', (step - cw) + 'px');
  });
}
// practising with "show the chance" on: a quiet sign over the bidding box when the system would use a practised
// convention right now (it does not say which call)
function pracHintHtml() {
  if (!SET.pracHint || !pracList().length || online() || G.tour || G.phase !== 'bid' || bidTurn() !== U()) return '';
  const key = G.id + ':' + G.auction.length;
  if (!ui.pracOpp || ui.pracOpp.key !== key) { const r = E.aiBid(G.auction, U(), G.deal[U()], G.cards, G.board); ui.pracOpp = { key, on: !!(r.m && pracList().includes(r.m.cv)) }; }
  return ui.pracOpp.on ? `<div class="prhint">📚 ${T('A convention you are practising can be used here')}</div>` : '';
}
function renderBidbox() {
  const bb = $('bidbox');
  if (G.phase !== 'bid' || bidTurn() !== meSeat()) { bb.innerHTML = ''; bb.dataset.k = ''; bb.hidden = true; return; }
  bb.hidden = false; const L = legalCalls(G.auction, U());
  const lv =[1, 2, 3, 4, 5, 6, 7].map(l => `<button data-lvl="${l}" class="${ui.selLvl === l ? 'sel' : ''}" ${L.some(c => isNum(c) && LV(c) === l) ? '' : 'disabled'}>${l}</button>`).join('');
  const sts = [0, 1, 2, 3, 4].map(s => { const c = ui.selLvl ? B(ui.selLvl, s) : -1; return `<button data-call="${c}" class="st s${s}${red(s) ? " r" : ""}${s === 4 ? ' nt' : ''}" ${ui.selLvl && L.includes(c) ? '' : 'disabled'}>${STR[s]}</button>`; }).join('');
  // two rows, as on the big bridge sites: Pass, X, XX and the levels; then the suits of the chosen level
  let html = pracHintHtml() + `<div class="row r1"><button data-call="P" class="pass">${T("Pass")}</button><button data-call="X" class="dbl" title="${T("Double")}" ${L.includes("X") ? "" : "disabled"}>X</button><button data-call="XX" class="rdbl" title="${T("Redouble")}" ${L.includes("XX") ? "" : "disabled"}>XX</button>${lv}</div><div class="row r2">${sts}</div>`;
  // what the calls of the chosen level mean, before one is made (the call under the mouse shows in #bidHover)
  const mean = c => { const m = E.explainCall(G.auction, U(), c, G.cards) || {}; return `<div class="bpk"><b>${callHtml(c)}</b> ${symText(bidTxt(m.t || ''))}</div>`; };
  html += `<div class="bpeek" id="bidHover" hidden></div>` + (ui.selLvl && SET.expl ? `<div class="bpeek">${[0, 1, 2, 3, 4].map(st => B(ui.selLvl, st)).filter(c => L.includes(c)).map(mean).join('')}</div>` : '');
  // redraw only when something changed, so the alert text being typed keeps its focus
  if (bb.dataset.k !== html) { bb.dataset.k = html; bb.innerHTML = html; const i = $('alTxt'); if (i) i.value = ui.alertTxt || ''; }
}
document.addEventListener('click', e => { const r = e.target.closest && e.target.closest('[data-rank]'); if (r) { e.stopPropagation(); showRankHelp(); } }, true);
document.addEventListener('mouseover', e => {
  const b = e.target.closest && e.target.closest('#bidbox [data-call]'), h = $('bidHover'); if (!h) return;
  if (!SET.expl) { h.hidden = true; return; }   // the meanings only with Bid explanations on
  if (!b || b.disabled || !G || G.phase !== 'bid') { h.hidden = true; return; }
  const c = /^\d+$/.test(b.dataset.call) ? +b.dataset.call : b.dataset.call; if (c === -1) { h.hidden = true; return; }
  const m = E.explainCall(G.auction, U(), c, G.cards) || {};
  h.innerHTML = `<div class="bpk"><b>${callHtml(c)}</b> ${symText(bidTxt(m.t || ''))}</div>`; h.hidden = false;
});
/* at an online table, while another person is to call or play: how long the table has waited, whether that phone
   still answers (pings every 10 s; silent for 20 s → not answering), and for the host after 30 s a button that
   lets a robot make this one call or card (the player keeps the seat) */
function waitTxt(seat, nameOf) {
  if (!online() || (G.phase !== 'bid' && G.phase !== 'play')) return '';
  const o = Net.owner(seat); if (!o || o === 'robot' || o === Net.me) return '';
  const g = G.play, key = G.id + ':' + G.auction.length + ':' + (g ? g.history.length * 4 + g.trick.length : 0);
  if (!ui.turnW || ui.turnW.key !== key) ui.turnW = { key, t0: Date.now() };
  const secs = Math.floor((Date.now() - ui.turnW.t0) / 1000), who = nameOf(seat);
  const clock = secs >= 10 ? ` <span class="wclock">${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}</span>` : '';
  const txt = Net.quiet(o) ? '📶 ' + T("{0}'s phone is not answering", who) : (G.phase === 'bid' ? T('{0} is thinking…', who) : T('{0} is playing…', who));
  const btn = !guest() && secs >= 30 ? ` <button class="btn mini-btn" id="wForce" data-s="${seat}">🤖 ${T('Robot plays this turn')}</button>` : '';
  if (Net.st.teach || Net.st.teachBy) return txt;   // teacher's table: no clock, no robot button (the user, 2026-12-22)
  return txt + clock + btn;
}
// the waiting clock ticks once a second (only the status line is drawn again)
setInterval(() => {
  if (!G || !online() || (G.phase !== 'bid' && G.phase !== 'play') || !ui.turnW || !$('status') || ui.fixSeat != null) return;
  if (G.phase === 'play' && G.play.trick.length === 4) return;
  const o = Net.owner(G.phase === 'bid' ? bidTurn() : G.play.turn); if (o === 'robot' || o === Net.me) return;
  try { renderStatus(); } catch (e) {}
}, 1000);
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('#wForce'); if (!b || !G || guest()) return;
  const s = +b.dataset.s, who = (Net.st.names || {})[Object.keys(Net.st.seats || {}).find(k => Net.st.seats[k] === Net.owner(s))] || SEAT[s];
  Net.forceRobot(s, who); ui.turnW = null; render(); tick();
});
// a teacher's online table (the user, 2026-12-21): the host sees the partner's and the robots' hands; when the student is to act,
// the robot's suggestion for them is shown to the teacher only
// talking at a teacher's table (the user, 2026-12-22): tap 🎤 to talk, tap again to stop; while it is on, the voice goes
// to the other phone in 3-second pieces (each piece plays on its own, so it also works over the database relay)
const talkOn = () => typeof Net !== 'undefined' && online() && (guest() ? !!Net.st.teachBy && !Net.st.watching : !!Net.st.teach);
const TALK = { on: false, rec: null, stream: null, mt: '', t0: 0, nobody: 0 };
async function talkToggle() {
  if (TALK.on) { talkStop(); return; }
  if (!window.MediaRecorder || !navigator.mediaDevices) { flash(T('Voice is not supported on this phone'), 2500); return; }
  try { if (!TALK.stream || !TALK.stream.active) TALK.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { flash(T('Allow the microphone to talk'), 3000); return; }
  TALK.mt = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', ''].find(m => !m || (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)));
  TALK.on = true; TALK.t0 = Date.now(); TALK.nobody = 0; talkBtn(); talkSeg();
}
function talkSeg() {
  if (!TALK.on) return;
  if (!talkOn() || Date.now() - TALK.t0 > 20 * 60000) { talkStop(); return; }   // left the table, or on for 20 minutes
  const mt = TALK.mt, rec = new MediaRecorder(TALK.stream, mt ? { mimeType: mt, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 }), parts = [];
  TALK.rec = rec;
  rec.ondataavailable = e => { if (e.data && e.data.size) parts.push(e.data); };
  rec.onstop = () => {
    const type = rec.mimeType || mt || 'audio/webm';
    if (TALK.rec === rec) TALK.rec = null;
    talkSeg();   // the next piece starts at once
    const r = new FileReader(); r.onload = () => { const a = String(r.result).split(',')[1] || ''; if (a.length > 800 && !Net.voice(a, type) && Date.now() - TALK.nobody > 15000) { TALK.nobody = Date.now(); flash(T('Nobody to hear you yet'), 2000); } };
    r.readAsDataURL(new Blob(parts, { type }));
  };
  rec.start(); setTimeout(() => { if (rec.state !== 'inactive') rec.stop(); }, 3000);
}
function talkStop() {
  TALK.on = false; const r = TALK.rec; if (r && r.state !== 'inactive') r.stop();
  if (TALK.stream) { TALK.stream.getTracks().forEach(t => t.stop()); TALK.stream = null; }   // the phone's microphone sign goes off
  talkBtn();
}
function talkBtn() { const b = $('bTalk'); if (!b) return; b.classList.toggle('rec', TALK.on); const sm = b.querySelector('small'), bb = b.querySelector('b'); if (sm) sm.textContent = T(TALK.on ? 'Talking… tap to stop' : 'Tap to talk'); if (bb) bb.textContent = TALK.on ? '🔴' : '🎤'; }
// the other phone's voice: pieces play one after another
const VQ = { q: [], busy: false, who: '' };
function playVoice(a, mt, who) {
  if (!/^[A-Za-z0-9+/=]+$/.test(a)) return;
  const type = /^audio\/[a-z0-9.+-]+(;codecs=[a-z0-9.,-]+)?$/i.test(mt || '') ? mt : 'audio/webm';
  VQ.q.push('data:' + type + ';base64,' + a); if (VQ.q.length > 8) VQ.q.shift();   // never lag far behind
  VQ.who = String(who || '').slice(0, 30); voiceNext();
}
function voiceNext() {
  if (VQ.busy || !VQ.q.length) return;
  const au = new Audio(VQ.q.shift()); VQ.busy = true;
  const done = () => { VQ.busy = false; voiceNext(); };
  au.onended = done; au.onerror = done;
  au.play().then(() => { if (!ui.voiceShown || Date.now() - ui.voiceShown > 6000) { ui.voiceShown = Date.now(); flash('🔊 ' + esc(VQ.who), 2000); } })
    .catch(() => { VQ.busy = false; VQ.q.unshift(au.src); ui.toast = `<button class="btn gold" id="bVoicePlay">🔊 ${esc(VQ.who)}: ${T('Tap to listen')}</button>`; render(); });
}
const teachOn = () => typeof Net !== 'undefined' && online() && !guest() && !!Net.st.teach;
function teachTip() {
  if (!teachOn() || !G) return '';
  const st = Net.st, human = s => st.seats[s] && st.seats[s] !== 'host';
  let k = '', f = null;
  if (G.phase === 'bid') { const s = bidTurn(); if (s !== U() && human(s)) { k = 'b' + G.id + ':' + G.auction.length; f = () => { const r = E.aiBid(G.auction, s, G.deal[s], G.cards, G.board), c = r.call, m = r.m; return `${esc(seatName(s))}: ${isNum(c) ? callHtml(c) : T(callTxt(c))}${m && m.t ? ' — ' + symText(esc(bidTxt(m.t))) : ''}`; }; } }
  else if (G.phase === 'play' && G.play.trick.length < 4) { const s = G.play.turn, o = Net.owner(s); if (o !== 'robot' && o !== 'host' && !userControls(s)) { k = 'p' + G.id + ':' + G.play.history.length + ':' + G.play.trick.length; f = () => { const c = E.aiPlay(G.play, s); return `${SEAT[s]}: ${symText(esc(RTXT[R(c)] + SUIT[S(c)]))}`; }; } }
  if (!k) return '';
  if (ui.teachK !== k) { ui.teachK = k; try { ui.teachV = f(); } catch (e) { ui.teachV = ''; } }
  return ui.teachV ? `<div class="teachtip">🎓 ${T('Suggestion for your student')}: ${ui.teachV}</div>` : '';
}
function renderStatus() {
  let s = "";
  // at an online table the player's name is shown when a friend (not a robot) is to act
  const nameOf = seat => { if (!online()) return SEAT[seat]; const o = Net.owner(seat), at = Object.keys(Net.st.names).find(k => (Net.guest ? Net.st.ctl[k] : (Net.st.seats[k] || "robot")) === o); return o !== "robot" && at != null ? Net.st.names[at] : SEAT[seat]; };
  if (G.rtv) { const b = G.rtv.b; s = '🔴 ' + rtSysName(b.sys) + ' · ' + rtConv(b) + ' · ' + T('Board {0} of {1}', b.k, b.of); }   // the end of a board: in the middle of the table (rtDoneHtml)
  else if (G.watch && (G.phase === 'bid' || G.phase === 'play')) s = '🤖 ' + T('The robots are playing this deal — watch');
  else if (G.phase === 'bid') s = bidTurn() === meSeat() ? T('Your call') : waitTxt(bidTurn(), nameOf) || T('{0} is thinking…', nameOf(bidTurn()));
  else if (G.phase === "play" && ui.ask) s = T("Do you agree?");
  else if (G.phase === 'play') { const g = G.play; if (g.trick.length === 4) s = T('Gathering the trick…'); else if (userControls(g.turn)) s = g.turn === U() ? T('Your turn: play a card') : T("Play from {0}'s hand", SEAT[g.turn]); else s = waitTxt(g.turn, nameOf) || T('{0} is playing…', nameOf(g.turn)); }
  else if (G.phase === "idle") s = T("Press Start to deal");
  else if (G.phase === "lobby") s = guest() ? T("Waiting for the host to start") : T("Waiting for players — press Start when everyone is seated");
  else s = T('Board finished');
  // a robot's card taken back: the strip stays until you play its card (or cancel, and the robot plays its own again)
  const fix = ui.fixSeat != null && G.phase === 'play' ? `<div class="fixbar">🤖 ${T("Choose {0}'s card", SEAT[ui.fixSeat])}<button class="btn mini-btn" id="fixCancel">${T('Cancel')}</button></div>` : '';
  // sat down in the middle of a board: the robot finishes it, you play from the next one
  const lat = online() && G && (G.phase === 'bid' || G.phase === 'play') && meSeat() >= 0 && (guest() ? (Net.st.later || []).includes(meSeat()) : false);
  if (lat) s = '⏳ ' + T('You play from the next board — a robot finishes this one') + '<br>' + s;
  if (guest() && Net.st.teachBy && !Net.st.watching && (G.phase === 'bid' || G.phase === 'play')) s = `<div class="teachtip">🎓 ${esc(T('{0} is your teacher and sees your hand', Net.st.teachBy))}</div>` + s;
  s += teachTip();
  $("status").innerHTML = fix + s + (ui.signal && G.phase === "play" ? `<div class="sig">${symText(ui.signal)}</div>` : "");
}
function render() {
  if (!G) return; document.body.classList.toggle("classic", SET.style !== "modern"); applyLook(); { const nl = typeof ctNewLook === 'function' && ctNewLook(), wide = window.innerWidth >= 700; document.body.classList.toggle('ctnew', nl && wide); document.body.classList.toggle('ctnewp', nl && !wide); }
  const home = G.phase === 'idle';
  document.body.classList.toggle('athome', home); $('home').hidden = !home;
  // the open practice drop-down keeps where it was scrolled to (a tick, or the lobby's updates, draw it again)
  if (home) { const pp = document.querySelector('.pdpanel'), top = pp ? pp.scrollTop : 0, win = window.scrollY; renderHome(); renderDock(); const np = document.querySelector('.pdpanel'); if (np && top) np.scrollTop = top; if (pp && Math.abs(window.scrollY - win) > 2) window.scrollTo(0, win); return; }
  renderBar(); renderTable(); renderBidbox(); renderStatus(); turnAlert(); renderDock();
}
/* ---- chat while playing: a column on the right on a wide screen; on a phone (or a narrow window) a panel that
   opens from the bottom with 💬 and closes after Send. At an online table there are two tabs: table and lobby. ---- */
const dockWide = () => window.matchMedia('(min-width:1100px)').matches;
function toggleDock() {
  if (dockWide()) { const i = $('dMsg'); if (i) i.focus(); return; }
  ui.dockOpen = !ui.dockOpen; renderDock();
  if (ui.dockOpen) setTimeout(() => { const i = $('dMsg'); if (i) i.focus(); }, 50);
}
// the new-message count on 💬 in the top bar
function chatBadge() {
  const n = (Net.st.unread || 0) + (Net.st.lunread || 0);
  for (const bc of [$('bMenu'), $('bChat')]) { if (!bc) continue;
  let s = bc.querySelector('.cbn');
  if (n) { if (!s) { s = document.createElement('span'); s.className = 'cbn'; bc.appendChild(s); } s.textContent = n; } else if (s) s.remove();
  bc.classList.toggle('gold', !!n); }
}
function renderDock() {
  const d = $('dock'); if (!d || typeof Net === 'undefined' || !G) return;
  const athome = G.phase === 'idle', wide = dockWide();
  chatBadge();
  const cb = $('chatBtn'); if (cb) { cb.hidden = athome || wide; const n = (Net.st.unread || 0) + (Net.st.lunread || 0); const s = $('chatBtnN'); if (s) s.textContent = n ? '(' + n + ')' : ''; }
  const show = !athome && (wide || ui.dockOpen);
  document.body.classList.toggle('withdock', !athome && wide);
  d.hidden = !show; if (!show) return;
  const tbl = online() || botTable(), tab = tbl ? (ui.dockTab || 'table') : 'lobby';
  const key = tab + ':' + tbl + ':' + SET.lang;
  if (d.dataset.key !== key) {
    d.dataset.key = key;
    const tabs = tbl ? `<div class="dtabs"><button data-dtab="table" class="${tab === 'table' ? 'on' : ''}">${T('Table')} <span id="dTn"></span></button><button data-dtab="lobby" class="${tab === 'lobby' ? 'on' : ''}">${T('Lobby')} <span id="dLn"></span></button></div>` : `<b>💬 ${T('Lobby chat')}</b>`;
    d.innerHTML = `<div class="grip gripx" data-grip="dockw" title="${T('Drag to resize')}"></div><div class="dhead">${tabs}<span class="dbtns"><button class="btn mini-btn" id="dClear" title="${T('Clear the chat')}">🗑</button><button class="btn mini-btn dclose closeb" id="dClose">${T('Close')}</button></span></div>
      <div class="${tab === 'table' ? 'dbody' : 'lsplit dsplit'}">${tab === 'table' ? '' : `<div class="lplayers"><div id="dPlayers"></div>${playersFoot()}</div><div class="grip gripc" data-grip="plw" title="${T('Drag to resize')}"></div>`}<div class="lcol"><div class="lmsgs" id="dList"></div>
      ${tab === 'table' ? `<div class="quick">${Net.QUICK.map(q => `<button data-dq="${esc(T(q))}">${esc(T(q))}</button>`).join('')}</div>` : ''}
      <div class="pmto" id="dPmTo"></div>
      </div></div><div class="composer"><button class="btn rcpt" id="dRcpt" title="${T("Who gets the message")}">${rcptLabel("dock")}</button><textarea class="cmsg" id="dMsg" rows="1" maxlength="300" placeholder="${T('Write a message…')}"></textarea><button class="btn sendb" id="dSend" title="${T("Send")}" aria-label="${T("Send")}">➤</button></div>`;
  }
  const html = tab === 'table' ? (online() ? Net.tchatHtml() : botChatHtml()) : Net.lchatHtml(), L = $('dList');
  { const p = $('dPlayers'), h = tab === 'table' ? '' : Net.playersHtml(); if (p && p.innerHTML !== h) p.innerHTML = h; }   // the players beside the lobby chat
  updateRcpt();
  { const p = $("dPmTo"), h = tab !== "table" && ui.pmTo ? `🔒 ${T("Private message to {0}", esc(ui.pmTo))} <button class="btn mini-btn" data-pmx="1">✕</button>` : ""; if (p && p.innerHTML !== h) p.innerHTML = h; }
  if (L && L.innerHTML !== html) { L.innerHTML = html; L.scrollTop = L.scrollHeight; }
  friendsCheck();   // the players are listed under 👥, not above the chat; a friend's arrival is still announced
  if (tab === 'table') Net.st.unread = 0; else Net.st.lunread = 0;
  const tn = $('dTn'), ln = $('dLn');
  if (tn) tn.textContent = Net.st.unread ? '(' + Net.st.unread + ')' : '';
  if (ln) ln.textContent = Net.st.lunread ? '(' + Net.st.lunread + ')' : '';
  chatBadge();
}
function dockSend(text) {
  text = String(text || '').trim(); if (!text) return;
  if (champLive()) { flash(T('The lobby chat is closed while you play in the championship.'), 2600); return; }
  if (online() && (ui.dockTab || 'table') === 'table') Net.sendChat(text); else if (botTable() && (ui.dockTab || 'table') === 'table' && !ui.pmTo) botSend(text); else lobbySend(text);
  // the panel stays open after sending; it is closed with ✕
  renderDock();
}
window.addEventListener('resize', () => renderDock());
/* the table is waiting for you: a sound and a note even with the turn sound off */
function nudged(secs) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  beep(); flash('⏰ ' + T('Your turn — the table is waiting ({0} s)', secs), 3500);
}
/* the host keeps an eye on the clock: a player who has not called or played for 45 seconds is reminded, again
   at 90; the host is told and can tap the name to remove a player who has gone */
setInterval(() => {
  if (!G || !online() || guest() || (G.phase !== 'bid' && G.phase !== 'play')) { ui.slow = null; return; }
  const g = G.play, s = G.phase === 'bid' ? bidTurn() : g.turn;
  if (G.phase === 'play' && g.trick.length === 4) return;
  const id = Net.owner(s), key = G.id + ':' + G.auction.length + ':' + (g ? g.history.length * 4 + g.trick.length : 0);
  if (id === 'robot') { ui.slow = null; return; }
  if (!ui.slow || ui.slow.key !== key) { ui.slow = { key, t0: Date.now(), n: 0 }; return; }
  const secs = Math.round((Date.now() - ui.slow.t0) / 1000);
  if ((secs >= 45 && ui.slow.n === 0) || (secs >= 90 && ui.slow.n === 1)) {
    ui.slow.n++; Net.nudge(id, secs);
    const who = Net.st.names[s] || SEAT[s];
    if (id !== Net.me && id !== 'host') flash('⏰ ' + T('{0} has not played for {1} s — tap the name to remove', who, secs), 4000);
  }
}, 5000);
/* a short sound and a buzz when it becomes your turn to bid or play (Settings: at online tables, always, or off) */
let AC = null;
function beep() {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1175, t + 0.09);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + 0.24);
  } catch (e) {}
  try { navigator.vibrate && navigator.vibrate(90); } catch (e) {}
}
/* table sounds (Settings): a soft click for each card, a swish when a trick is gathered, a short tune at the end
   (rising when we made our contract or beat theirs, falling when we went down or they made it) */
function sfx(k) {
  if (!SET.sfx) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime, out = AC.createGain(); out.connect(AC.destination);
    const noise = (dur, f, q, vol) => {
      const n = AC.createBuffer(1, Math.ceil(AC.sampleRate * dur), AC.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
      const s = AC.createBufferSource(), b = AC.createBiquadFilter(); s.buffer = n; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
      out.gain.value = vol; s.connect(b); b.connect(out); s.start(t);
    };
    const tune = (notes, type) => notes.forEach((fq, i) => {
      const o = AC.createOscillator(), g = AC.createGain(), s = t + i * 0.12;
      o.type = type; o.frequency.value = fq; g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.14, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.28);
      o.connect(g); g.connect(AC.destination); o.start(s); o.stop(s + 0.3);
    });
    if (k === 'card') noise(0.05, 2400, 1.2, 0.5);
    else if (k === 'trick') noise(0.16, 900, 0.7, 0.35);
    else if (k === 'good') tune([523, 659, 784], 'triangle');
    else if (k === 'bad') tune([440, 370, 294], 'sine');
  } catch (e) {}
}
// light or dark screens and larger cards (Settings); "automatic" follows the phone or PC
// what every player has (no longer chosen in Settings)
function fixedSet() {
  if (SET.explV !== 1) { SET.explV = 1; SET.expl = false; }   // the bid explanations start hidden (once; Settings turns them on)
  Object.assign(SET, { homeV: 'new', style: 'modern', felt: 'green', back: 'blue', four: true, big: true, opp: 'same', robotLvl: 'expert', speed: 0 });
}
function applyLook() {
  fixedSet();
  const dark = SET.theme === 'dark' || (SET.theme !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.body.classList.toggle('bigcards', !!SET.big);
  document.body.classList.toggle('four', !!SET.four);   // four-colour deck
  for (const k of ['green', 'red', 'navy']) document.body.classList.toggle('back-' + k, SET.back === k);   // card backs
  for (const k of ['blue', 'wood', 'dark', 'red']) document.body.classList.toggle('felt-' + k, SET.felt === k);   // table cloth
}
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyLook()); } catch (e) {}
// browsers only allow sound after a tap: unlock it on the first one
document.addEventListener('pointerdown', () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }, { once: true });
function turnAlert() {
  const mode = SET.alert || 'online';
  const g = G.play, me = meSeat();
  const mine = me >= 0 && ((G.phase === 'bid' && bidTurn() === me) || (G.phase === 'play' && g.trick.length < 4 && userControls(g.turn)));
  const key = mine ? G.id + ':' + G.auction.length + ':' + (g ? g.history.length * 4 + g.trick.length : 0) : '';
  const others = online() || !!(G && G.ct && !(typeof CT !== 'undefined' && CT.tbl && CT.tbl.watch));
  const teachT = typeof Net !== 'undefined' && (Net.st.teach || Net.st.teachBy);   // teacher's table: no 'your turn' alert (the user, 2026-12-22)
  if (mine && !teachT && key !== ui.alertKey && mode !== 'off' && (mode === 'always' || others)) { beep(); if (others) notify(T('Your turn')); }
  ui.alertKey = key;
  turnMark();
}
/* your turn, plainly: the hand you play from (yours, or dummy's when you declare) and the bidding box glow, the line
   under the table becomes a bright 'Your turn', and the browser tab says so while you look elsewhere */
function turnMark() {
  let t = -1;
  if (G && !G.watch && !G.rtv) {
    const me = meSeat();
    if (G.phase === 'bid' && me >= 0 && bidTurn() === me) t = me;
    else if (G.phase === 'play' && G.play && G.play.trick.length < 4 && G.play.turn >= 0 && userControls(G.play.turn) && !ui.ask) t = G.play.turn;
  }
  document.body.classList.toggle('myturn', t >= 0);
  document.body.classList.toggle('mybid', t >= 0 && G.phase === 'bid');
  document.querySelectorAll('.turnme').forEach(e => e.classList.remove('turnme'));
  if (t >= 0 && G.phase === 'play') { const el = $('pos' + rel(t)); if (el) el.classList.add('turnme'); }
  const st = $('status'); if (st && t >= 0 && !st.querySelector('.yourturn')) { const txt = st.lastChild && st.lastChild.nodeType === 3 ? st.lastChild : null; if (txt) { const sp = document.createElement('span'); sp.className = 'yourturn'; sp.textContent = '🟢 ' + txt.textContent; txt.replaceWith(sp); } }
  const mark = '🟢 ';
  if (t >= 0 && document.hidden) { if (!document.title.startsWith(mark)) { ui.title0 = document.title; document.title = mark + T('Your turn') + ' · ' + document.title; } }
  else if (document.title.startsWith(mark) && ui.title0) document.title = ui.title0;
}
document.addEventListener('visibilitychange', () => { try { turnMark(); } catch (e) {} });

/* ================= home page: start, open tables, our convention card and the lobby chat ================= */
// a base system chosen: another system starts with no conventions ticked (the player ticks the ones they play)
// a new base system keeps the conventions already on the card (the player adds or removes them; nothing is wiped)
// a new base system brings its standard conventions (the user, 2026-12-22); the player can still change them on the card
function setSys(k) {
  const was = SET.sys; SET.sys = k; SET.practice = '';
  const sy = E.SYSTEMS.find(y => y.k === k);
  if (sy && sy.conv && was !== k) SET.conv = convFix({ ...E.ALL_ON, ...sy.conv });
}
const sysIs = k => (SET.sys || 'twoone') === k;   // 'none' (a new player's empty card) marks none
const myNm = () => { try { return localStorage.getItem('bridge-table-name') || ''; } catch (e) { return ''; } };
/* ---- several people on one device: each name keeps its own results, settings, progress, friends and messages.
   Logging out puts them away under the name (bridge-acct:<name>) and the device starts fresh; signing in with a
   name used here before brings that player's things back. The look of the app (language, theme, cards, speed,
   sounds) belongs to the device and stays. ---- */
const ACCT_LS = ['bridge-friends', 'bridge-dms', 'bridge-dm-out', 'bridge-dm-seen', 'bridge-rated', 'bridge-req-mute', 'bridge-tour-seats'];
const DEVICE_SET = ['lang', 'langAuto', 'theme', 'style', 'big', 'speed', 'sfx', 'felt', 'back', 'four', 'expl', 'auto', 'instNo'];   // the welcome counts per player
const acctKey = k => 'bridge-acct:' + k;
function acctStash(k) {
  if (!k) return;
  const ls = {}; for (const x of ACCT_LS) { try { const v = localStorage.getItem(x); if (v != null) ls[x] = v; } catch (e) {} }
  const saved = G && G.phase !== 'idle' && !online() ? G : ui.saved || null;
  try { localStorage.setItem(acctKey(k), JSON.stringify({ set: SET, hist: HIST, board: BOARD, saved, ls, ts: Date.now() })); } catch (e) {
    // too big for the browser's storage: keep it without the older boards' cards
    try { localStorage.setItem(acctKey(k), JSON.stringify({ set: SET, hist: HIST.map((h, i) => i < HIST.length - 30 ? { ...h, deal: undefined, auc: undefined, pl: undefined, fieldList: undefined } : h), board: BOARD, saved, ls, ts: Date.now() })); } catch (x) {}
  }
}
// Servet asked (2026-12-21) for Blackwood 5NT king ask on his own card: switched on once, on a card last changed
// before that day; the new card time then goes to his other devices, and a later change of his own is kept
function bwkMine() {
  try {
    if ((localStorage.getItem('bridge-table-name') || '').trim().toLowerCase() !== 'servet' || SET.conv.bwk || (SET.cardTs || 0) >= Date.parse('2026-12-21T13:00:00Z')) return;
    SET.conv = convFix({ ...SET.conv, bwk: true }); SET.cardTs = Date.now(); save();
    if (typeof Net !== 'undefined' && Net.cloudSync) setTimeout(() => Net.cloudSync(), 5000);
  } catch (e) {}
}
// the device as for a new player (keeping its own look); with a stash, that player's things instead
function acctLoad(k) {
  let a = null; try { a = k && JSON.parse(localStorage.getItem(acctKey(k)) || 'null'); } catch (e) {}
  const dev = {}; for (const x of DEVICE_SET) if (SET[x] !== undefined) dev[x] = SET[x];
  SET = Object.assign({ style: "classic", seat: 2, speed: 1, expl: true, auto: true, mode: 'IMP', opp: 'same', sfx: true, conv: { ...E.ALL_ON } }, a ? a.set : {}, dev); Object.assign(SET, { seat: 2, auto: true, expl: true, fixBot: false });
  HIST = a ? a.hist || [] : []; BOARD = a ? a.board || 0 : 0; G = idleG(); ui.saved = a && !pracList().length ? a.saved || null : null;   // practising a convention: a new board (Start), never Continue
  seasonStart();   // a player put away before the season: their old boards are kept aside too
  for (const x of ACCT_LS) { try { if (a && a.ls && a.ls[x] != null) localStorage.setItem(x, a.ls[x]); else localStorage.removeItem(x); } catch (e) {} }
  SET.cloudSet = 0; bwkMine();
  return !!a;
}
/* ---- practise a convention: the heart of the home page. Pick one and the robots deal hands where our side uses
   it (freshDeal looks for them); every call can be tapped to see what it means. ---- */
const PRAC_GROUPS = [
  ['After 1NT', ['stayman', 'puppet', 'fourWay', 'smolen', 'texas', 'leb', 'lebw', 'baron', 'stolen']],
  ['Major openings', ['j2nt', 'stenberg', 'bergen', 'splinter', 'serious', 'drury', 'jordan', 'gazilli', 'flannery', 'benji']],
  ['Slam bidding', ['rkc', 'rkc0314', 'bwk', 'gerber', 'minorwood', 'voidwood']],
  ['When they bid', ['capp', 'dont', 'landy', 'michaels', 'ghestem', 'supx', 'respx']],
  ['Responses and more', ['twoOverOne', 'invMin', 'walsh', 'wjs', 'sjs', 'nmf', 'xyz', 'chk', 'precAsk', 'fsf', 'ogust', 'gamb', 'kokish']],
];
// the base system (one) and the conventions to practise (any number): the list in the home drop-down and on the teacher's page
function pracItems() {
  const sel = pracList();
  const sysName = k => ({ twoone: '2/1 Game Force', sayc: 'SAYC', acol: 'Acol', svensk: 'Svensk', sef: 'French Standard', precision: 'Precision Club', polish: 'Polish Club' })[k] || (E.SYSTEMS.find(s => s.k === k) || {}).n || k;
  const bid = c => pracKnown(c.k) && !CARD_KEYS.includes(c.k), on = E.CONVS.filter(c => SET.conv[c.k] && bid(c)), off = E.CONVS.filter(c => !SET.conv[c.k] && bid(c));
  const item = (attr, k, label, checked) => `<label class="pdi${checked ? ' on' : ''}"><input type="checkbox" ${attr}="${k}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;
  return `<div class="pdh">1. ${T('Base system')}</div>${E.SYSTEMS.map(s => item('data-pdsys', s.k, esc(sysName(s.k)), sysIs(s.k))).join('')}
      <div class="pdh">2. ${T('Practice a convention')}</div>${item('data-pdoff', '1', T('Off — normal random deals'), !sel.length)}
      <div class="pdh">${T('Basics (every system)')}</div>${PRAC_BASICS.map(k => item('data-pdconv', k, esc(pracName(k)), sel.includes(k))).join('')}
      ${on.length ? `<div class="pdh">${T('In your system')}</div>${on.map(c => item('data-pdconv', c.k, esc(c.n), sel.includes(c.k))).join('')}` : ''}
      ${off.length ? `<div class="pdh">${T('Not in your system')}</div>${off.map(c => item('data-pdconv', c.k, esc(c.n), sel.includes(c.k))).join('')}` : ''}
      <div class="pdh">${T('On defence: discards')}</div>${CARD_KEYS.map(k => item('data-pdconv', k, esc(pracName(k)), sel.includes(k))).join('')}`;
}
// the same choice as in Settings, on the home page: the convention the next deals are dealt for
function pracHtml() {
  // the title with its explanation; under it two drop-downs: the base system (one) and the conventions to practise
  // (any number, your system's first); under each, what is chosen
  const sel = pracList(), cur = E.sysOf(SET.sys);
  const sysName = k => ({ twoone: '2/1 Game Force', sayc: 'SAYC', acol: 'Acol', svensk: 'Svensk', sef: 'French Standard', precision: 'Precision Club', polish: 'Polish Club' })[k] || (E.SYSTEMS.find(s => s.k === k) || {}).n || k;
  const bid = c => pracKnown(c.k) && !CARD_KEYS.includes(c.k), on = E.CONVS.filter(c => SET.conv[c.k] && bid(c)), off = E.CONVS.filter(c => !SET.conv[c.k] && bid(c));
  const item = (attr, k, label, checked) => `<label class="pdi${checked ? ' on' : ''}"><input type="checkbox" ${attr}="${k}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;
  const sysPanel = ui.pracDrop === 'sys' ? `<div class="pdpanel"><div class="pdh">${T('Base system')}</div>${E.SYSTEMS.map(s => item('data-pdsys', s.k, esc(sysName(s.k)), sysIs(s.k))).join('')}<button class="btn gold pddone" id="pdDone">${T('Done')}</button></div>` : '';
  const convPanel = ui.pracDrop === 'conv' ? `<div class="pdpanel wide">${pracItems()}
      <button class="btn gold pddone" id="pdDone">${T('Done')}</button></div>` : '';
  return `<div class="prtop"><div class="prhd"><h2 class="prtitle">📚 ${T('Practise conventions')}</h2><button class="btn prplay" id="pdPlay">▶ ${T('Start')}</button><button class="btn mini-btn prx closeb" id="pdClose">${T('Close')}</button></div></div>
    <div class="prrow2">
      <div class="prf"><button class="prdrop sys" id="pdSys" aria-expanded="${ui.pracDrop === 'sys'}">${T('Base system')} <i>▾</i></button><div class="prval">${SET.sys === 'none' ? '—' : esc(sysName(cur.k))}</div>${sysPanel}</div>
      <div class="prf"><button class="prdrop${sel.length ? ' on' : ''}" id="pdConv" aria-expanded="${ui.pracDrop === 'conv'}">${T('Practice a convention')} <i>▾</i></button><div class="prval">${sel.length ? esc(pracNames()) : T('Off — normal random deals')}</div>${convPanel}</div>
    </div>
    <div class="prhintrow"><label class="prhintsw"><input type="checkbox" id="pdHint" ${SET.pracHint ? "checked" : ""}> 📚 ${T("Notify me")}</label><button class="btn hconv prconv" data-hsec="conv">📋 ${T('Convention card')}</button></div>
    ${pracWarnHtml()}
    ${pracProgHtml()}
    <div class="praskrow"><button class="prask" id="hConvAsk">➕ <span class="lg">${T('Add a convention')}</span><span class="sh">${T('Convention')}</span></button>${typeof Net !== 'undefined' && Net.isAdmin() ? '' : `<button class="prask" id="hSup">✉️ <span class="lg">${T('Write to the administrator')}</span><span class="sh">${T('Admin')}</span></button>`}</div>`;
}
// tick or untick a convention to practise (it goes on the card; the one it replaces comes off)
function togglePractice(k, add) {
  if (!pracKnown(k)) return;
  const c = E.CONVS.find(y => y.k === k) || { k };
  let L = pracList().filter(x => x !== k);
  if (add) { L.push(k); if (c.n) SET.conv[k] = true; for (const o of E.convOff(k)) { SET.conv[o] = false; L = L.filter(x => x !== o); } }
  SET.practice = L.join(','); Store.saveSettings(SET); save();
}
// the convention to practise ('' = off): it goes on our card (and the one it replaces off); games started from now on use it
function setPractice(k) {
  const c = k && E.CONVS.find(y => y.k === k);
  SET.practice = c ? k : '';
  if (c) { SET.conv[k] = true; E.convOff(k).forEach(o => { SET.conv[o] = false; }); }
  Store.saveSettings(SET); save();
  flash(c ? '📚 ' + T('Practising {0}: the next deals use it', c.n) : T('Practice ended — normal random deals'), 2200);
}
function homeShell() { return homeShell2(); }
// the new home page: the you strip, the Play card (a fan of four cards) with three tiles, the practice box, the open
// tables; the lobby chat beside them (under them on a phone). Same ids as the classic page.
/* ♛ Rıfkı / King (rifki/): its files load only when it is opened, so the bridge pages never wait for them */
let RIFKI_LOAD = null;
function rifkiOpen(join) {
  const go = () => window.RIFKI.open({ join: typeof join === 'string' ? join : '', lang: SET.lang, name: (() => { try { return SET.pinH ? localStorage.getItem('bridge-table-name') || '' : ''; } catch (e) { return ''; } })(), admin: (() => { try { return !!(Net.isAdmin && Net.isAdmin()); } catch (e) { return false; } })(), onClose: () => { try { if (history.state && history.state.rifki) history.back(); } catch (e) {} } });
  if (window.RIFKI) { try { history.pushState({ rifki: 1 }, ''); } catch (e) {} go(); return; }
  if (!RIFKI_LOAD) RIFKI_LOAD = new Promise((ok, no) => {
    for (const f of ['bridge', 'rifki']) { const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'rifki/' + f + '.css'; document.head.appendChild(css); }   // bridge.css: BridgePlay's table for Rıfkı's
    const add = (src, next) => { const sc = document.createElement('script'); sc.src = src; sc.onload = next; sc.onerror = () => { RIFKI_LOAD = null; no(); }; document.head.appendChild(sc); };
    add('rifki/rifki.js', () => add('rifki/net.js', () => add('rifki/ui.js', ok)));
  });
  RIFKI_LOAD.then(() => { try { history.pushState({ rifki: 1 }, ''); } catch (e) {} go(); }, () => flash(T('Could not load. Check the internet connection and try again.')));
}
window.addEventListener('popstate', () => { if (window.RIFKI && window.RIFKI.isOpen() && !(history.state && history.state.rifki)) window.RIFKI.close(); });
function homeShell2() {
  const fan = [['A', '♠', ''], ['K', '♥', ' rd'], ['Q', '♦', ' rd'], ['J', '♣', '']].map(([r, su, c], i) => `<span class="h2c${c}" style="--i:${i}"><b>${r}</b><i>${su}</i></span>`).join('');
  const tile = (attrs, ico, title, sub) => `<${attrs.startsWith('href') ? 'a' : 'button'} class="h2tile" ${attrs}><span class="h2ti" aria-hidden="true">${ico}</span><b>${title}</b><small>${sub}</small></${attrs.startsWith('href') ? 'a' : 'button'}>`;
  return `<div class="home v2">
  <header class="h2head"><div class="brand"><span class="suits">♠<i>♥</i><i>♦</i>♣</span>${T('BridgePlay')}</div><button class="h2lobby" data-hsec="chat" title="${T('Lobby chat')}">💬 ${T('Lobby')} <b class="h2unr" id="hChatN"></b></button></header>
  <div class="hgrid">
    <section class="hmain"><div class="h2cola"><div id="hPend"></div><div id="hClubDay"></div><div id="hOtour"></div>
      <div class="h2me slim"><button id="hNameBtn" class="h2name" title="${T('Edit my card')}"></button><div class="h2mid"><div class="h2chips" id="hMe"></div><button class="hstats" id="hStats" title="${T('Your rating')}"></button></div><span id="hAdm"></span></div>
      <div class="h2pr"><div class="h2play">
        <button class="h2fan h2fango" id="bGoFan" aria-hidden="true" tabindex="-1">${fan}</button>
        <div class="h2ptx"><h2><button class="h2ptitle" id="bGoTitle">${T('Play offline')}</button></h2><p id="hGoSub"></p><div class="h2btns"><button class="btn h2go" id="bGo"><span id="hGo"></span></button><button class="btn h2go h2conv" id="bConvGo">📋 ${T('My convention card')}</button></div></div>
      </div>
      </div>
      <div class="h2tiles">
        <div class="h2orow h2crow">${tile('id="hClubs" type="button"', '🏛', T('Clubs'), T('Club tournaments with movements and results.'))}
        ${tile('id="hBidPrac" type="button"', '🧩', T('Puzzle'), `${T('Problem of the day')} · ${T('Bidding practice')}<span id="hPuzzle"></span>`)}</div>
        <div class="h2orow">${rtOnlineBtn()}<button class="h2tile h2rifki" id="hRifki" type="button"><span class="h2ti" aria-hidden="true">♛</span><b>${T('King')}</b></button></div>
      </div>
      </div><div class="h2colb">
      <div class="hcard prac" id="hPrac"></div>
      <div class="hcard rtcard" id="hRobot"></div>   <!-- the robots' live table, then the open tables (right column on a wide screen, under the ways to play on a phone) -->
      <div class="hcard htables"><h3>${T('Open tables')}</h3><div id="hTables"></div></div>
      <button class="hcard hclubask" id="hClubAsk" type="button"><b>🏛️ ${T('Start your own club')}</b><span>${T('Your club plays its own tournaments in BridgePlay: tables, results, IMP/MP. Free.')}</span><em>${T('Ask for a club')} ›</em></button>
      <div id="hSec"></div>
    </div></section>
  </div>
  <div class="h2tools h2bottom">
      <span id="hInst"></span><button class="hico" id="bTheme" title="${T("Day / night")}" aria-label="${T("Day / night")}"></button><button class="hico" id="bSet" title="${T('Settings')}" aria-label="${T('Settings')}">⚙︎</button></div><div id="hSheet"></div></div>`;
}
// the section opened with the buttons at the top of the home page (tournaments, our card, players, chat on a phone)
function homeSection(k) {
  if (k === 'tours') return `<div class="hcard"><h3>🏆 ${T('Tournaments')}<button class="btn mini-btn hclosex" data-hsec="">${T('Close')}</button></h3><div id="hTours"></div></div>`;
  if (k === 'conv') return `<div class="hcard"><h3>📋 ${T('Our convention card (with partner)')}<button class="btn mini-btn hclosex" data-hsec="">${T('Close')}</button></h3><div id="hConv"></div></div>`;
  if (k === 'chat') return `<div class="hcard pchat"><h3>💬 ${T('Lobby chat')} <small id="pCount"></small><button class="btn mini-btn hclosex" data-hsec="">${T('Close')}</button><button class="btn mini-btn" id="lClear">🗑</button></h3><div class="lsplit"><div class="lplayers"><div id="pPlayers"></div>${playersFoot()}</div><div class="grip gripc" data-grip="plw" title="${T('Drag to resize')}"></div><div class="lcol"><div class="lmsgs" id="pChat"></div><div class="pmto" id="pPmTo"></div>
    </div></div><div class="composer"><button class="btn rcpt" id="pRcpt" title="${T("Who gets the message")}">🌐 ▾</button><textarea class="cmsg" id="lMsg2" rows="1" maxlength="300" placeholder="${T('Write a message…')}"></textarea><button class="btn sendb" id="lSend2" title="${T("Send")}" aria-label="${T("Send")}">➤</button></div></div>`;
  return '';
}
// our card: every convention with a switch; tap a name for its description
function convCardHtml(noShare) {
  // first the base system (your robot partner bids it too), then the conventions within it
  const cur = E.sysOf(SET.sys);
  return `<div class="grp"><span>${T('Base system')}</span><div class="seg sysseg" data-seg="sys">${E.SYSTEMS.map(s => `<button data-v="${s.k}" class="${sysIs(s.k) ? 'on' : ''}">${esc(s.n.replace(/ \(.*\)/, ''))}</button>`).join('')}</div>
    <div class="muted">${SET.sys === 'none' ? T('No base system chosen yet.') : symText(cur.d)}</div></div>
    <div class="grp"><span>${T('Conventions')}</span><div class="convs">${E.CONVS.map(c => `<label class="cvchip${SET.conv[c.k] ? ' on' : ''}" title="${esc(c.d)}"><input type="checkbox" data-conv="${c.k}" ${SET.conv[c.k] ? 'checked' : ''}>${esc(c.n)}</label>`).join('')}</div></div>
    ${noShare ? '' : `<div class="row2"><button class="btn new" id="convWa">📲 ${T('Send on WhatsApp')}</button><button class="btn sms" id="convSms">${ICON_SMS} SMS</button></div>`}`;
}
// the convention card as a message: the system and the names of the conventions switched on (no descriptions)
// the message that sends the app to someone
const appInvite = () => 'BridgePlay https://servetsvm.github.io/bridge/';
function convCardText() {
  // the app's address, then the conventions that are on
  const on = E.CONVS.filter(c => SET.conv[c.k]);
  return ['https://servetsvm.github.io/bridge', '', `${T('Conventions')}:`, ...on.map(c => `• ${c.n}`)].join('\n');
}
function renderHome() {
  const h = $('home'), N = typeof Net !== 'undefined' ? Net : null;
  if (h.dataset.lang !== SET.lang) { h.dataset.lang = SET.lang; h.innerHTML = homeShell(); }
  document.body.classList.add('homev2');
  const set = (id, html) => { const el = $(id); if (el && el.innerHTML !== html) { el.innerHTML = html; return true; } return false; };
  const cont = ui.saved && ui.saved.phase !== 'done';
  set('hGo', $('hGoSub') ? '▶ ' + T(cont ? 'Continue' : 'Start') : cont ? T('Continue') : '🤖 ' + T('Play offline'));   // the new page names the card "Play offline"; its button starts
  set('hPrac', ui.pracOpen ? pracHtml() : '');   // practise a convention: opened with 📚 Practise conventions
  set('hRobot', rtCardHtml());   // the robots' table, live
  set('hInst', instHtml());
  set('hClubDay', clubDayHtml());
  { const o = $('hOnline'), nh = rtOnlineBtn(); if (o && ui.onBtn !== nh) { ui.onBtn = nh; o.outerHTML = nh; } }
  set('hOtour', typeof ctHomeHtml === 'function' ? ctHomeHtml() : '');   // a members' online tournament (Pazar Online)   // a club's tournament today (the clubs this player plays at)
  { const b = $('hNameBtn'), v2 = b && b.classList.contains('h2name'), nm = myNm(), p = typeof Net !== 'undefined' ? Net.prof() : null;
    const h = v2 ? `<span class="h2av">${p && p.av ? p.av : esc(((nm || '?').trim()[0] || '?').toUpperCase())}</span>` : (nm ? esc(nm) : `<i>${T('Name')}</i>`) + ' ✏️';
    if (b && b.innerHTML !== h) b.innerHTML = h; }   // your name (the new page: your picture or initial), after a change on your card
  { const p = typeof Net !== 'undefined' ? Net.prof() : null, m = p && p.rtn ? measuredLvl(p) : '';   // the you strip: rating and the measured level
    set('hMe', p ? `${rankOf(p, myNm())}<span class="h2chip"><small>${T('Rating')}</small><b>${p.rtn ? p.rt : '—'}</b></span>${m ? `<span class="h2chip"><small>${T('measured')}</small><span class="plvl l-${m}">${T(LEVEL_N[m])}</span></span>` : ''}` : ''); }
  set('hGoSub', cont ? T('Your last board is waiting.') : T('Bid and play with three robots; every board counts for your rating.'));   // your name, after a change on your card
  { const hs = $('hSys'), v = SET.sys || 'twoone'; if (hs && hs.value !== v) hs.value = v; }   // also when it was changed on the convention card

  // the daily tournament: your progress and your place so far
  if (N && N.dailyId) {
    const id = N.dailyId(), t = N.st.tours[id];
    if (false && t && t.state !== "off") {   // the daily tournament is no more
      const done = Object.keys(myTour(id)).length, rows = tourRank(id), i = rows.findIndex(r => r.k === N.devId());
      set("hDaily", `🗓 <b>${T("Daily tournament")}</b> · ${done >= t.n ? T("finished") : done ? T("{0} of {1} boards", done, t.n) : T("{0} boards — play now", t.n)}${i >= 0 && rows.length > 1 ? " · " + T("place {0} of {1}", i + 1, rows.length) : rows.length ? " · " + T("{0} players", rows.length) : ""} ›`);
    } else set("hDaily", "");
  }
  { const pzS = pzState(), pzP = pzProg(), wait = pzS.day === 'p' + pzP.i && pzS.ok === false && !pzLive();   // the puzzle: its rating; ⏳ while the next waits
    set("hPuzzle", pzP.t || wait || pzS.ok ? ` · ${wait ? "⏳" : pzS.day === 'p' + pzP.i && pzS.ok ? "✅" : "🧩"}${pzP.t ? " " + Math.round(pzP.r) : ""}` : ""); }

  const per = Store.periods(HIST)[0];
  set("bTheme", document.documentElement.dataset.theme === "dark" ? "☀️" : "🌙");   // day / night at the top
  set('hStats', `${T('Today')}: ${per.n} ${T('boards')}${per.scored ? ' · ' + fmtSigned(per.impSum) + ' IMP' : ''}${cont ? ' · ' + T('Your last board is waiting.') : ''}`);
  // the open section is rebuilt only when it changes (so typing in it is not lost); its contents are refreshed
  // the chat opens as a panel at the bottom of the screen (phones and narrow windows); the others under the buttons
  const hs = $('hSec'), want = ui.hsec || '', top = want === 'chat' ? '' : want;
  if (hs && hs.dataset.sec !== top) { hs.dataset.sec = top; hs.innerHTML = homeSection(top); }
  const sh = $('hSheet'), bot = want === 'chat' ? 'chat' : '';
  if (sh && sh.dataset.sec !== bot) { sh.dataset.sec = bot; sh.innerHTML = bot ? homeSection('chat') : ''; }
  document.querySelectorAll('[data-hsec]').forEach(b => b.classList.toggle('on', !!want && b.dataset.hsec === want));
  if (N) {
    // a new message: for the administrator from a player, for a player the administrator's answer
    const sup = N.supNew ? (N.isAdmin() ? `<button class="hcard supnew" id="hSupIn">✉️ ${T('{0} new messages from players', N.supNew)}</button>` : `<button class="hcard supnew" id="hSup">✉️ ${T('The administrator answered you')}</button>`) : '';
    // the database cannot be reached: results, progress and messages are not saved; say why and what to do
    const bad = N.cloudBad && myNm() ? `<div class="hcard cloudbad"><b>⚠ ${T('Cannot reach the server: your results, progress and messages are not saved.')}</b><small>${T('Turn off an ad or privacy blocker for this site, check the internet connection, then reload the page.')}</small></div>` : '';
    // club requests waiting: each with Open the club (the super admin's panel, filled in)
    const kln = N.isAdmin() ? N.klReq.map(x => `<div class="hcard supnew klreq"><span>🏛️ ${T('Club request')}: <b>${esc(x.kl.n)}</b> · ${esc(x.n)}${x.kl.c ? ' · ' + esc(x.kl.c) : ''}</span><button class="btn gold mini-btn" data-klopen="${esc(JSON.stringify({ n: x.kl.n, f: x.kl.f, k: x.k, pn: x.n }))}">🏛️ ${T('Open the club')}</button><button class="btn mini-btn" data-kldel="${esc(x.k + '|' + x.kl.id)}" title="${T('Delete the request')}">🗑</button></div>`).join('') : '';
    const cvn = N.isAdmin() && N.cvNew ? `<button class="hcard supnew" id="hConvReq">📥 ${T('{0} new convention requests', N.cvNew)}</button>` : '';
    // the administrator's card: always on the home page (players, messages, requests, robots)
    const admN = (N.supNew || 0) + (N.cvNew || 0) + (ui.learnNew || 0);
    set('hAdm', N.isAdmin() ? `<button class="hadmb" id="admTog" title="${T('Admin')}">👑${admN ? `<b class="supc">${admN}</b>` : ''}</button>` : '');
    set('hPend', bad + sup + kln + cvn + (N.pendHtml() ? `<div class="hcard">${N.pendHtml()}</div>` : ''));
    set('hTables', N.tablesHtml());   // a club's online tournament is shown in the club (Clubs), not here
    if (set('hChat', N.lchatHtml())) { const c = $('hChat'); c.scrollTop = c.scrollHeight; }
    if (set('pChat', N.lchatHtml())) { const c = $('pChat'); c.scrollTop = c.scrollHeight; }
    set('hCount', T('{0} in the lobby', N.lobbyCount())); set('pCount', T('{0} in the lobby', N.lobbyCount()));
    { const un = want !== 'chat' ? N.st.lunread || 0 : 0, lb = document.querySelector('.h2lobby');   // the new page: a red count on the Lobby button
      set('hChatN', un ? (lb ? String(un) : '(' + un + ')') : ''); if (lb) lb.classList.toggle('unr', !!un); }
    if (want === 'chat') N.st.lunread = 0;
    set('hTours', toursHtml()); set('nTours', toursHtml()); updateRcpt();
    const pl = N.playersHtml(); set('hPlayers', pl); set('pPlayers', pl);
    const pm = ui.pmTo ? `🔒 ${T('Private message to {0}', esc(ui.pmTo))} <button class="btn mini-btn" data-pmx="1">✕</button>` : '';
    set('hPmTo', pm); set('pPmTo', pm);
    friendsCheck();
  }
  set('hConv', (typeof CT !== 'undefined' && CT.cardBack && ui.hsec === 'conv' ? `<button class="btn new ctcardback" data-ctcardback="1">‹ ${T('Back to the tournament')}</button>` : '') + convCardHtml());
}
/* ---- tournaments: the deals come from the tournament's number, so every player and table gets the same boards ---- */
function tourDeal(t, b) {
  // a lesson: the teacher's own deal for this board
  const dl = t.deals && t.deals[b - 1];
  if (dl && /^[0-3]{52}$/.test(dl)) { const h = [[], [], [], []]; for (let c = 0; c < 52; c++) h[+dl[c]].push(c); return h; }
  E.seed((t.seed ^ Math.imul(b, 2654435761)) >>> 0 || 1);
  const d = E.shuffle([...Array(52).keys()]);
  E.seed(null);
  return [0, 1, 2, 3].map(k => d.slice(k * 13, k * 13 + 13));
}
const myTour = id => ((Net.st.tres[id] || {})[Net.devId()] || { ns: {} }).ns;
const tableDone = (id, ti) => ((Net.st.tres[id] || {})['T' + ti + 'NS'] || { ns: {} }).ns;
// individual format: play the next board you have not played yet (or show the ranking when all are done)
function playTour(id) {
  const t = Net.st.tours[id]; if (!t) return;
  if (/^daily-/.test(id) && id !== Net.dailyId()) { showStandings(id); return; }   // an earlier day: only its ranking
  if (t.state !== 'live') { flash(T('This tournament has not started yet'), 2000); return; }
  if (t.format === 'tables') { if (t.joined[Net.devId()]) tableBoard(); return; }
  if (!t.joined[Net.devId()]) Net.tourAnswer(id, true);   // an individual tournament: anyone in the lobby can join it
  // spectators may watch your tournament boards; another player at your table means it is a different game
  if (online() && (guest() || Object.keys(Net.st.seats || {}).length > 1)) { flash(T('Close the online table first'), 2000); return; }
  const done = myTour(id); let b = 1; while (b <= t.n && done[b] != null) b++;
  if (b > t.n) { showStandings(id); return; }
  // the first time you play a tournament you choose your seat; you keep it for all its boards
  const seat = tourSeats()[id] ?? (Object.keys(done).length || /^daily-/.test(id) ? 2 : null);   // boards already played from South keep South; the daily one is played from South
  if (seat == null) { showTourSeat(id); return; }
  ui.saved = null; closeOv();
  newBoard(tourDeal(t, b), b, { id, b, n: t.n, seat });
  Net.shareInfo();   // the lobby sees this table with the tournament on it
  flash(T('Tournament board {0} of {1} — you sit {2}', b, t.n, SEAT[seat]), 2200);
}
const tourSeats = () => { try { return JSON.parse(localStorage.getItem('bridge-tour-seats') || '{}') || {}; } catch (e) { return {}; } };
function showTourSeat(id) {
  const t = Net.st.tours[id]; if (!t) return;
  openOv('tseat', `<h2>🏆 ${esc(t.name)}</h2><div class="big">${T('Where do you sit?')}</div>
    <div class="muted">${T('N–S players are ranked with N–S players, E–W with E–W. You keep this seat for every board.')}</div>
    <div class="row2">${[0, 1, 2, 3].map(s => `<button class="btn${s === 2 ? ' new' : ''}" data-tsit="${s}" data-tid="${t.id}">${SEAT[s]}</button>`).join('')}</div>
    <div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
// tables format: the table's host deals the next board this table has not played
function tableBoard() {
  const tt = Net.st.tour; if (!tt || !Net.host) return;
  const t = Net.st.tours[tt.id]; if (!t) return;
  const done = tableDone(tt.id, tt.ti); let b = 1; while (b <= t.n && done[b] != null) b++;
  if (b > t.n) { showStandings(tt.id); return; }
  closeOv();
  newBoard(tourDeal(t, b), b, { id: tt.id, b, n: t.n, table: tt.ti });
  Net.note(T('Tournament board {0} of {1}', b, t.n));
}
// the next deal after a board: tournaments go on with their own boards
function nextDeal() { if (G && G.champ) { startChamp(); return; } if (G && G.tour) nextTourBoard(); else if (G && G.tprac) practiceTour(G.tprac.id, G.tprac.b + 1); else if (!(ui.dealQ && nextFileDeal())) newBoard(); }
/* practice a tournament's boards again (yours or one you did not play): nothing is recorded in the tournament;
   after each board your score is compared with everyone who played it there */
function practiceTour(id, b) {
  const t = Net.st.tours[id]; if (!t) return;
  if (b > t.n) { G = idleG(); ui.saved = null; render(); showStandings(id); return; }
  if (online()) { flash(T('Close the online table first'), 2000); return; }
  ui.saved = null; closeOv();
  newBoard(tourDeal(t, b), b);
  G.tprac = { id, b, n: t.n }; save();
  flash('🔁 ' + T('Practice: board {0} of {1}', b, t.n), 2000);
}
// your result on a tournament board against the results of the players who played it in the tournament
function tourCompare(id, b, e) {
  const R = Net.st.tres[id] || {}, me = Net.devId(), ns = sideOf(e.seat) === 0;
  const L = Object.entries(R).filter(([k, r]) => k !== me && !(k[0] === 'T' && r.dir === 'EW') && r.ns && r.ns[b] != null).map(([, r]) => { const v = r.dir === 'EW' ? -r.ns[b] : r.ns[b]; return ns ? v : -v; });
  if (!L.length) return null;
  const c = E.compare(e.us, L); return { imp: c.imp, mp: c.mp, n: L.length };
}
// the ranking: matchpoints between the entries on each board, and cross-IMPs (average over the others).
// At tables, N-S pairs are compared with N-S pairs and E-W pairs with E-W pairs.
function tourRank(id) {
  const t = Net.st.tours[id], R = Net.st.tres[id] || {}, keys = Object.keys(R);
  const rows = keys.map(k => ({ k, name: R[k].name, dir: R[k].dir || '', n: 0, mp: 0, mpMax: 0, imp: 0, pts: 0 }));
  for (let b = 1; b <= t.n; b++) {
    for (const dir of [...new Set(rows.map(r => r.dir))]) {
      const P = rows.filter(r => r.dir === dir && R[r.k].ns[b] != null);
      for (const r of P) {
        r.n++; const me = R[r.k].ns[b]; r.pts += me;
        const others = P.filter(o => o !== r); if (!others.length) continue;
        let imp = 0;
        for (const o of others) { const v = R[o.k].ns[b]; r.mp += me > v ? 2 : me === v ? 1 : 0; r.mpMax += 2; imp += E.imps(me - v); }
        r.imp += imp / others.length;
      }
    }
  }
  rows.forEach(r => { r.pct = r.mpMax ? Math.round(r.mp / r.mpMax * 1000) / 10 : null; r.imp = Math.round(r.imp * 10) / 10; });
  // every board is also played at 10 robot tables: each entry's average IMPs and MP % against them, so there
  // is a ranking even before anyone else has played
  rows.forEach(r => {
    const F = Object.values(R[r.k].f || {});
    r.fn = F.length; r.fImp = F.length ? Math.round(F.reduce((a, x) => a + x[0], 0) / F.length * 100) / 100 : null;
    r.fMp = F.length ? Math.round(F.reduce((a, x) => a + x[1], 0) / F.length * 10) / 10 : null;
  });
  const byImp = tourSort(t) === 'imp', vsOthers = rows.some(r => r.mpMax);
  const field = (a, b) => byImp ? (b.fImp ?? -99) - (a.fImp ?? -99) : (b.fMp ?? -1) - (a.fMp ?? -1);
  return rows.sort((a, b) => (vsOthers ? (byImp ? b.imp - a.imp : (b.pct ?? -1) - (a.pct ?? -1)) || (byImp ? (b.pct ?? -1) - (a.pct ?? -1) : b.imp - a.imp) : 0) || field(a, b) || b.pts - a.pts);
}
// the order of the standings (MP % and IMP are both shown): MP %, or IMP for a tournament set up in IMPs before
function tourSort(t) { return t.scoring === 'imp' ? 'imp' : 'mp'; }
function standingsHtml(id) {
  const t = Net.st.tours[id], me = Net.devId(), rows = tourRank(id);
  if (!rows.length) return `<div class="muted">${T('Nobody has played yet.')}</div>`;
  const dirs = [...new Set(rows.map(r => r.dir))];
  return dirs.map(dir => {
    const L = rows.filter(r => r.dir === dir);
    return `${dir ? `<h3>${dir === 'NS' ? 'N–S' : 'E–W'}</h3>` : ''}<div class="resscroll"><table class="res"><thead><tr><th>#</th><th>${T(t.format === 'tables' ? 'Pair' : 'Player')}</th><th class="n">${T('boards')}</th><th class="n">MP %</th><th class="n">IMP</th><th class="n">${T('Points')}</th><th class="n" title="${T('Against 10 robot tables')}">🤖 IMP</th><th class="n" title="${T('Against 10 robot tables')}">🤖 MP %</th></tr></thead><tbody>${L.map((r, i) => `<tr class="${r.k === me ? 'meRow' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td class="n">${r.n}/${t.n}</td><td class="n">${r.pct ?? '—'}</td><td class="n">${r.mpMax ? fmtSigned(r.imp) : '—'}</td><td class="n">${fmtSigned(r.pts)}</td><td class="n">${r.fImp == null ? '…' : fmtSigned(r.fImp)}</td><td class="n">${r.fMp == null ? '…' : r.fMp}</td></tr>`).join('')}</tbody></table></div>`;
  }).join('');
}
function showStandings(id) {
  const t = Net.st.tours[id]; if (!t) return;
  // boards you played before the robot scores were shared: send them now from your own results
  const mine = (Net.st.tres[id] || {})[Net.devId()];
  for (const e of HIST) if (e.tour && e.tour.id === id && e.tour.table == null && e.imp != null && !(mine && mine.f && mine.f[e.tour.b] && mine.c && mine.c[e.tour.b])) tourSend(e);
  const done = t.format === 'tables' ? 0 : Object.keys(myTour(id)).length;
  openOv('tour', `<h2>🏆 ${esc(t.name)}</h2><div class="muted">${T('{0} boards', t.n)} · ${t.format === 'tables' ? T('{0} tables', t.tables.length) : T('individual')} · ${T('ranked by {0}', tourSort(t) === 'imp' ? 'IMP' : 'MP %')}</div><div class="muted">${Net.tourBy(t)}</div>
    ${t.kind === 'teams' ? teamsHtml(t) : ''}${standingsHtml(id)}<div class="muted">🤖 ${T('= your score against 4 robot tables that played the same boards; it ranks the players until others have played.')}</div>
    ${otherTablesHtml(id)}
    <div class="row2">${t.format !== 'tables' && t.state === 'live' && done < t.n ? `<button class="btn new" data-tplay="${t.id}">${done ? T('Continue') : T('Play')}</button>` : ''}${t.format === 'tables' || done >= t.n ? `<button class="btn" data-tprac="${t.id}">🔁 ${T('Practice these boards')}</button>` : ''}<button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
/* "Other tables": pick a board and see what everyone did on it (contract, result, score, IMPs against the robots);
   your own board opens in the replay */
function otherTablesHtml(id) {
  const t = Net.st.tours[id], R = Net.st.tres[id] || {}, me = Net.devId();
  const played = b => Object.values(R).some(r => r.ns && r.ns[b] != null);
  const bd = ui.tbd && ui.tbd.id === id ? ui.tbd.b : ([...Array(t.n).keys()].map(i => i + 1).find(played) || 1);
  const L = Object.entries(R).filter(([, r]) => r.ns && r.ns[bd] != null).sort((a, b) => b[1].ns[bd] - a[1].ns[bd]);
  const myE = HIST.slice().reverse().find(e => e.tour && e.tour.id === id && e.tour.b === bd);
  const rows = L.map(([k, r]) => `<tr class="${k === me ? 'meRow' : ''}${k === me && myE ? ' rev' : ''}"${k === me && myE ? ` data-rev="${myE.id}"` : ''}><td>${esc(r.name)}${r.dir === 'EW' ? ' <small>E–W</small>' : ''}</td><td>${esc((r.c || {})[bd] || '—')}</td><td class="n">${fmtSigned(r.ns[bd])}</td><td class="n">${r.f && r.f[bd] ? fmtSigned(r.f[bd][0]) : '…'}</td></tr>`).join('');
  return `<div class="grp"><span>${T('Other tables')}</span>
    <div class="seg tbds">${[...Array(t.n).keys()].map(i => i + 1).map(b => `<button data-tbd="${b}" data-tid="${t.id}" class="${b === bd ? 'on' : ''}${played(b) ? '' : ' dim'}">${b}</button>`).join('')}</div>
    ${L.length ? `<div class="resscroll"><table class="res"><thead><tr><th>${T('Player')}</th><th>${T('Contract')}</th><th class="n">${T('Score')}</th><th class="n">🤖 IMP</th></tr></thead><tbody>${rows}</tbody></table></div>${myE ? `<div class="muted">${T('Tap your own row to replay the board.')}</div>` : ''}`
      : `<div class="muted">${T('Nobody has played this board yet.')}</div>`}</div>`;
}
/* the organiser started a tournament you registered for: you are seated at once (as on the big bridge sites).
   Individual: your first board is dealt. At tables: the first player named at your table opens it, the others
   join it as soon as it shows in the lobby. Someone in the middle of a board only gets a notice. */
function tourAutoStart(t) {
  if (!t || t.state !== 'live' || !t.joined[Net.devId()] || Net.isMine(t)) return;
  const busy = online() || (G && (G.phase === 'bid' || G.phase === 'play'));
  if (busy) { flash('🏆 ' + T('{0} has started — open Tournaments to play', t.name), 5000); beep(); return; }
  beep(); flash('🏆 ' + T('{0} has started — you are seated', t.name), 3500);
  if (t.format !== 'tables') { closeOv(); playTour(t.id); return; }
  const s = Net.myTourSeat(t); if (!s) return;
  tourSit(t, s);
}
// sit at your tournament table: open it if you are its first named player, otherwise join it once it is in the
// lobby (tried for about a minute); until then a robot plays your seat
function tourSit(t, s) {
  tourMark(t.id);
  if (s.seat === s.hostSeat) { Net.openTourTable(t.id); return; }
  let tries = 0;
  const tryJoin = () => {
    if (Net.on) return;
    const tb = (Net.st.tables || []).find(x => x.tour && x.tour.id === t.id && x.tour.ti === s.ti);
    if (tb) { Net.joinTourTable(t.id); return; }
    if (tries++ < 12) { Net.findTables(); setTimeout(tryJoin, 5000); }
  };
  setTimeout(tryJoin, 1500);
}
/* back online (the app opened again): if a tournament you play at tables is still running and your table has
   boards left, you go straight back to your seat (a robot played it while you were away) */
// the tournament table you last sat at, and when (a closing sent while this device was off may never arrive)
function tourMark(id) { try { localStorage.setItem('bridge-tour-last', JSON.stringify({ id, ts: Date.now() })); } catch (e) {} }
function tourResume() {
  if (online() || (G && (G.phase === 'bid' || G.phase === 'play'))) return;
  let last = null; try { last = JSON.parse(localStorage.getItem('bridge-tour-last') || 'null'); } catch (e) {}
  if (!last || Date.now() - last.ts > 30 * 60e3) return;   // only straight back: not hours later
  for (const t of Object.values(Net.st.tours)) {
    if (t.state !== 'live' || t.format !== 'tables' || !t.joined[Net.devId()]) continue;
    if (t.id !== last.id || Date.now() > t.ts + (t.hours || 72) * 3600e3) continue;
    const s = Net.myTourSeat(t); if (!s) continue;
    if (Object.keys(tableDone(t.id, s.ti)).length >= t.n) continue;
    flash('🏆 ' + T('Back to your seat in {0}', t.name), 3000);
    tourSit(t, s); return;
  }
}
/* tournament types, as on the big bridge sites: each fills in the options (custom keeps them as they are) */
// every tournament is scored in both MP % and IMP, shown together; IMP pairs is only kept for old tournaments
const TOUR_KINDS = {
  speed: { icon: '⚡', n: 'Quick tournament', d: 'Individual with robots, 4 boards, 3 hours: a quick tournament.', set: { format: 'ind', n: 4, scoring: 'mp', hours: 3 } },
  robot: { icon: '🤖', n: 'Robot individual', d: 'Everyone plays the same 8 boards with robots, kept for a day.', set: { format: 'ind', n: 8, scoring: 'mp', hours: 24 } },
  daylong: { icon: '🌙', n: 'Daylong', d: '12 boards with robots, play them any time during the day.', set: { format: 'ind', n: 12, scoring: 'imp', hours: 24 } },
  pairs: { icon: '👥', n: 'Pairs', d: 'Pairs at tables: every table plays the same 8 boards; N–S and E–W pairs are scored in both matchpoints and IMPs.', set: { format: 'tables', n: 8, scoring: 'mp', hours: 72, tables: 2 } },
  imppairs: { old: 1, icon: '💼', n: 'IMP pairs', d: 'Pairs at tables, the same 8 boards, ranked by IMPs (cross-IMPs).', set: { format: 'tables', n: 8, scoring: 'imp', hours: 72, tables: 2 } },
  teams: { icon: '🏅', n: 'Team match', d: 'Two teams of four: team A sits N–S at table 1 and E–W at table 2; the same boards are compared table against table in IMPs.', set: { format: 'tables', n: 8, scoring: 'imp', hours: 72, tables: 2 } },
  custom: { icon: '⚙', n: 'Custom', d: 'Choose every option yourself.' },
};
// a team match: table 1 against table 2, board by board, in IMPs (team A = table 1 N–S + table 2 E–W)
function teamsHtml(t) {
  const R = Net.st.tres[t.id] || {}, a = (R.T0NS || {}).ns || {}, b = (R.T1NS || {}).ns || {};
  const row = t.tables[0] || [], row2 = t.tables[1] || [], nm = (x, y) => [x, y].map(n => n || T('Robot')).join(' & ');
  const teamA = nm(row[0], row[2]) + ' · ' + nm(row2[1], row2[3]), teamB = nm(row[1], row[3]) + ' · ' + nm(row2[0], row2[2]);
  let ia = 0, ib = 0;
  const lines = [];
  for (let bd = 1; bd <= t.n; bd++) {
    if (a[bd] == null || b[bd] == null) { lines.push(`<tr><td>${bd}</td><td class="n">${a[bd] ?? '…'}</td><td class="n">${b[bd] ?? '…'}</td><td class="n">—</td><td class="n">—</td></tr>`); continue; }
    const imp = E.imps(a[bd] - b[bd]); if (imp > 0) ia += imp; else ib -= imp;
    lines.push(`<tr><td>${bd}</td><td class="n">${fmtSigned(a[bd])}</td><td class="n">${fmtSigned(b[bd])}</td><td class="n">${imp > 0 ? imp : ''}</td><td class="n">${imp < 0 ? -imp : ''}</td></tr>`);
  }
  return `<div class="teams"><div class="tscore"><div><b>A</b> ${esc(teamA)}</div><div class="tsn">${ia} – ${ib}</div><div><b>B</b> ${esc(teamB)}</div></div>
    <div class="resscroll"><table class="res"><thead><tr><th>${T('Bd')}</th><th class="n">${T('Table {0}', 1)} N–S</th><th class="n">${T('Table {0}', 2)} N–S</th><th class="n">IMP A</th><th class="n">IMP B</th></tr></thead><tbody>${lines.join('')}</tbody></table></div></div>`;
}
// the tournaments you organise, have joined, or are invited to
// tournaments removed from this player's list (with ✕)
function toursHtml() {
  const me = Net.devId();
  const L = Object.values(Net.st.tours).filter(t => t.state !== 'off' && (Net.isMine(t) || t.joined[me] || Net.invitedTo(t) || Net.openTour(t))).sort((a, b) => b.ts - a.ts);
  // a tournament list as on the big bridge sites: tabs, then one row per tournament with its details and actions
  const tab = ui.ttab || 'all';
  const inTab = t => tab === 'all' || (tab === 'reg' && t.state === 'setup') || (tab === 'run' && t.state === 'live') || (tab === 'mine' && (Net.isMine(t) || t.joined[me]));
  const left = t => { const ms = t.ts + t.hours * 3600e3 - Date.now(), h = Math.floor(ms / 3600e3), m = Math.floor(ms % 3600e3 / 60e3); return ms <= 0 ? '—' : h >= 24 ? T('{0} d {1} h', Math.floor(h / 24), h % 24) : T('{0} h {1} min', h, m); };
  const tabs = `<div class="seg ttabs">${[['all', T('All')], ['reg', T('Registering')], ['run', T('Running')], ['mine', T('Mine')]].map(([v, l]) => `<button data-tlist="${v}" class="${tab === v ? 'on' : ''}">${l} <small>${L.filter(t => v === 'all' || (v === 'reg' && t.state === 'setup') || (v === 'run' && t.state === 'live') || (v === 'mine' && (Net.isMine(t) || t.joined[me]))).length}</small></button>`).join('')}</div>`;
  const rows = L.filter(inTab).map(t => {
    const players = Math.max(Object.keys(t.joined).length, Object.keys(Net.st.tres[t.id] || {}).length);
    const status = t.state === 'setup' ? `<span class="tst reg">${T('Registering')}</span>` : `<span class="tst run">${T('Running')}</span>`;
    const r = tourRowBtns(t, me);
    return `<tr><td data-l=""><b>🏆 ${esc(t.name)}</b>${t.club ? ` <span class="tclub">🏛 ${esc(t.club)}</span>` : ""}<small>${Net.tourBy(t)}</small>${r.note ? `<small class="tnote">${r.note}</small>` : ''}</td>
      <td data-l="${T('Format')}">${TOUR_KINDS[t.kind] && t.kind !== 'custom' ? `${TOUR_KINDS[t.kind].icon} ${T(TOUR_KINDS[t.kind].n)}` : t.format === 'tables' ? T('{0} tables', t.tables.length) : T('individual')}</td><td data-l="${T('Boards')}" class="n">${t.n}</td><td data-l="${T('Ranking')}">${t.kind === 'teams' ? 'IMP' : 'MP % · IMP'}</td>
      <td data-l="${T('Players')}" class="n">${players}</td><td data-l="${T('Status')}">${status}</td><td data-l="${T('Ends in')}">${left(t)}</td>
      <td data-l="" class="tact">${r.btns}${Net.isMine(t) || Net.isAdmin() ? `<button class="btn tdel" data-tdel="${t.id}" title="${T('Cancel the tournament')}">✕</button>` : ''}</td></tr>`;
  }).join('');
  const table = rows ? `<div class="ttwrap"><table class="ttab"><thead><tr><th>${T('Tournament')}</th><th>${T('Format')}</th><th class="n">${T('Boards')}</th><th>${T('Ranking')}</th><th class="n">${T('Players')}</th><th>${T('Status')}</th><th>${T('Ends in')}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : `<div class="muted">${L.length ? T('No tournaments here.') : T('No tournaments yet. Create one and invite the players you want.')}</div>`;
  // the online tournaments (shown in the online table window; Clubs on the home page opens the club tournaments)
  return `${tabs}${table}<div class="row2 tnew"><button class="btn gold" id="tNew">➕ ${T('New tournament')}</button></div>`;
}
// the action buttons of one tournament row (and a short note: an invitation, your table, how far you are)
function tourRowBtns(t, me) {
  const r = { btns: '', note: '' };
  if (t.state === 'setup') {
    r.btns = Net.isMine(t) ? `<button class="btn gold" data-tset="${t.id}">${T('Players and start')}</button>`
      : Net.invitedTo(t) ? `<button class="btn new" data-tyes="${t.id}">${T('Accept')}</button><button class="btn" data-tno="${t.id}">${T('Decline')}</button>`
      : Net.openTour(t) && !t.joined[me] ? `<button class="btn new" data-tyes="${t.id}">${T('Register')}</button>`
      : `<span class="muted">${T('Waiting for {0} to start', esc(t.by))}</span>`;
    if (Net.invitedTo(t)) r.note = `<b class="inv">${T('{0} invites you', esc(t.by))}</b>`;
  } else if (t.format === 'tables') {
    const seat = Net.myTourSeat(t), done = seat ? Object.keys(tableDone(t.id, seat.ti)).length : 0;
    if (seat) r.note = `${T('table {0}, you sit {1}', seat.ti + 1, SEAT[seat.seat])} · ${done}/${t.n}`;
    r.btns = (seat && done < t.n ? (seat.host && seat.seat === seat.hostSeat ? `<button class="btn new" data-ttab="${t.id}">${T('Open table {0}', seat.ti + 1)}</button>` : `<button class="btn new" data-tjtab="${t.id}">${T('Join table {0}', seat.ti + 1)}</button>`) : '') + `<button class="btn" data-tstand="${t.id}">${T('Standings')}</button>`;
  } else {
    const done = Object.keys(myTour(t.id)).length;
    if (t.joined[me]) r.note = T('you: {0}/{1}', done, t.n);
    r.btns = `${done < t.n ? `<button class="btn new" data-tplay="${t.id}">${done ? T('Continue') : t.joined[me] ? T('Play') : T('Register')}</button>` : ''}<button class="btn" data-tstand="${t.id}">${T('Standings')}</button>`;
  }
  return r;
}
/* the organiser's set-up: name, number of boards, format (individual, or tables with the players' seats named
   in advance), ranking, how long it is kept, and the players; then the invitations and Start */
function showTourSetup(id) {
  const t = Net.st.tours[id]; if (!t || !Net.isMine(t)) return;
  if (ui.overlay === 'tsetup' && ui.tsetId === id) readTourSeats();   // keep what was typed when the screen is redrawn
  if (ui.tsetId !== id) ui.tsetMsg = null;
  ui.tsetId = id;
  const sel = ui.tsel && ui.tsel.id === id ? ui.tsel : (ui.tsel = { id, names: new Set(t.inv) });
  const known = [...new Set([...Net.knownNames(), ...sel.names])];
  const st = n => {
    const lk = String(n).toLowerCase();
    return Object.values(t.joined).some(v => v.toLowerCase() === lk) ? '<span class="ok">✓</span>' : Object.values(t.declined).some(v => v.toLowerCase() === lk) ? '<span class="no">✗</span>' : t.inv.some(x => x.toLowerCase() === lk) ? '<span class="wait">…</span>' : '';
  };
  const opt = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const tables = t.format === 'tables' ? (t.tables.length ? t.tables : [['', '', '', '']]) : [];
  const seatGrid = tables.map((row, ti) => `<div class="tsetrow"><b>${T('Table {0}', ti + 1)}</b>${[0, 1, 2, 3].map(s => `<label><small>${SEAT[s]}</small><input class="tok" list="tNames" maxlength="20" data-tseat="${ti}:${s}" value="${esc(row[s])}" placeholder="${T('Robot')}">${row[s] ? st(row[s]) : ''}</label>`).join('')}</div>`).join('');
  const accepted = Object.keys(t.joined).length - 1;
  const kind = TOUR_KINDS[t.kind] ? t.kind : 'custom';
  const team = ui.tsetTeam === id && t.kind === 'teams';   // opened as a team match: no types, no format, two tables
  openOv('tsetup', `<h2>${team ? '🏅 ' + T('Team match') : '🏆 ' + T('New tournament')}</h2>
    ${team ? `<div class="muted">${T(TOUR_KINDS.teams.d)}</div>` : `<div class="grp"><span>${T('Type')}</span><div class="seg tkinds" data-seg="tkind">${Object.keys(TOUR_KINDS).filter(k => !TOUR_KINDS[k].old || k === kind).map(k => `<button data-v="${k}" class="${kind === k ? 'on' : ''}">${TOUR_KINDS[k].icon} ${T(TOUR_KINDS[k].n)}</button>`).join('')}</div>
      <div class="muted">${T(TOUR_KINDS[kind].d)}</div></div>`}
    <div class="grp"><span>${T('Tournament name')}</span><input class="tok wide" id="tName" maxlength="40" value="${esc(t.name)}"></div>
    <div class="grp"><span>${T('Boards')}</span>${t.deals && t.deals.length ? `<div class="okmsg">📚 ${T('{0} deals from your file', t.deals.length)} <button class="btn mini-btn" id="tFileOff" title="${T('Random deals')}">✕</button></div>` : opt('tn', [4, 6, 8, 10, 12, 16, 20, 24].map(n => [n, n]), t.n)}
      <label class="btn" for="tFile" role="button">📄 ${T('A lesson: use the deals of a PBN or LIN file')}</label><input type="file" id="tFile" accept=".pbn,.lin,.txt,text/plain" hidden>
      <div class="muted">${T('Everyone plays your deals; in the results you see how each player played each one.')}</div></div>
    ${team ? '' : `<div class="grp"><span>${T('Format')}</span>${opt('tformat', [['ind', '👤 ' + T('individual')], ['tables', '🃏 ' + T('at tables')]], t.format)}
      <div class="muted">${t.format === 'tables' ? T('Players sit together at tables; every table plays the same boards; robots fill empty seats. The first player named at a table opens it.') : T('Everyone plays the same deals at their own table, sitting South.')}</div></div>`}
    ${t.format === 'tables' ? `<div class="grp"><span>${T('Tables')}</span>${team ? '' : opt('ttables', [1, 2, 3, 4, 5, 6].map(n => [n, n]), tables.length)}<datalist id="tNames">${known.map(n => `<option value="${esc(n)}">`).join('')}</datalist>${seatGrid}</div>`
      : `<div class="grp"><span>${T('Players to invite')}</span>
      <div class="invlist">${known.length ? known.map(n => `<label class="invrow"><input type="checkbox" data-tinv="${esc(n)}" ${sel.names.has(n) ? 'checked' : ''}><b>${esc(n)}</b>${st(n)}</label>`).join('') : `<div class="muted">${T('Nobody else is in the lobby right now — type a name below.')}</div>`}</div>
      <div class="row2"><input class="tok" id="tAdd" maxlength="20" placeholder="${T('Add a player by name')}"><button class="btn" id="tAddBtn">${T('Add')}</button></div></div>`}
    ${SET.club && t.format !== 'tables' ? `<div class="grp"><span>${T('Who can play')}</span>${opt('tclub', [['', '🌍 ' + T('Everyone')], ['club', '🏛 ' + esc(SET.club)]], t.club ? 'club' : '')}<div class="muted">${T('A club tournament is shown only to the players who wrote the same club on their card.')}</div></div>` : ''}
    <div class="grp"><span>${T('Keep the tournament for')}</span>${opt('thours', [[3, T('{0} hours', 3)], [24, T('1 day')], [72, T('3 days')]], t.hours)}</div>
    <div class="grp"><span>${T('Answers')}</span><div>${esc(t.by)} <span class="ok">✓ ${T('organiser')}</span>${Object.values(t.joined).filter(n => n !== t.by).map(n => ` · ${esc(n)} <span class="ok">✓</span>`).join('')}${Object.values(t.declined).map(n => ` · ${esc(n)} <span class="no">✗</span>`).join('')}</div></div>
    ${ui.tsetMsg ? `<div class="${ui.tsetMsg.no ? 'no' : 'okmsg'}">${esc(ui.tsetMsg.txt)}</div>` : ''}
    <div class="row2"><button class="btn gold" id="tSend">${T('Send the invitations')}</button><button class="btn new" id="tGo">${T('Start the tournament')}</button></div>
    <div class="row2"><button class="btn" id="tCancel">${T('Cancel the tournament')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// read the seat names typed in the set-up into the tournament (organiser only)
function readTourSeats() {
  const t = Net.st.tours[ui.tsetId]; if (!t) return;
  document.querySelectorAll('[data-tseat]').forEach(i => { const [ti, s] = i.dataset.tseat.split(':').map(Number); if (t.tables[ti]) t.tables[ti][s] = i.value.trim().slice(0, 20); });
  const nm = $('tName'); if (nm && nm.value.trim()) t.name = nm.value.trim().slice(0, 40);
}
// a player's card: tap a name in the lobby to see their system and rating (your own Results stay on your device)
// a player's convention card at the table (tap the name label): the card the robots read that seat's calls with
function seatCard(seat) {
  if (!G || !G.cards) return;
  const cd = (G.cards.length === 4 ? G.cards[seat] : G.cards[seat % 2]) || {}, y = E.sysOf(cd.sys), on = E.CONVS.filter(c => cd.conv && cd.conv[c.k]);
  const part = (seat + 2) % 4;
  openOv('seatcard', `<h2>📋 ${esc(seatName(seat))}</h2><div class="muted">${SEAT[seat]} · ${seat % 2 === meSeat() % 2 ? T('Partner') : T('Opponent')} · ${T('Partner')}: ${esc(seatName(part))}</div>
    <div class="pcardfull"><div class="pedh">📋 ${T('Convention card')}</div>${y ? `<div><b>${T('Base system')}:</b> ${esc(y.n.replace(/ \(.*\)/, ''))}</div><div class="muted">${symText(y.d)}</div>` : ''}
    ${on.length ? `<div class="convs">${on.map(c => `<details class="cvchip on"><summary>${esc(c.n)}</summary><div class="muted">${symText(c.d)}</div></details>`).join('')}</div>` : ''}</div>
    <div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
function showPlayer(name) {
  if (!CH.tree && typeof Net !== 'undefined' && Net.Cloud.on) champLoad().then(() => { if (ui.overlay === 'player' && CH.tree) showPlayer(name); });
  const me = name === T('You') || name.trim().toLowerCase() === (myNm() || '').trim().toLowerCase();
  const p = me ? Net.prof() : Net.profOf(name);
  const shown = me ? (myNm() || T('You')) : name, lvl = p && p.lvl, ctry = p && p.ctry;
  const w = me ? null : Net.whereIs(name);
  const where = me ? '' : Net.statusOf ? (Net.statusOf(name) || {}).at || '' : !w ? '' : w.lobby ? T('In the lobby') : w.online ? T("At {0}'s table", w.host) : T('playing with robots');
  // all-time results only: boards, IMPs per board, MP %
  const tot = p && p.per ? p.per[4] : p ? [p.n, p.imp, p.mp] : null;
  const boards = tot ? tot[0] || 0 : 0;
  const fields = [
    [T('Rank card'), rankBig(p, shown)],
    [T("Rating"), p && p.rtn ? `<b class="prt">${p.rt}</b> <small>(${p.rtn} ${T("boards")})</small>` : "—"],
    [T('Puzzle'), p && p.pz && p.pz.t ? `🧩 <b>${p.pz.r}</b> · ${T(LEVEL_N[pzLvl(p.pz.r)])} · ${T('{0} of {1} solved', p.pz.s, p.pz.t)}` : '—'],
    [T('Club'), p && p.club ? `🏛 ${esc(p.club)}` : '—'],
    [T('Skill level'), lvlHtml(lvl, p)],
    [T('Joined'), p && p.joined ? esc(p.joined) : '—'],
    [T('Logins'), p && p.logins ? loginsTxt(p.logins) : '—'],
    [T('Title'), `<b>${T(titleOf(boards))}</b>`],
  ];
  const conv = p ? convLine(p) : '';
  // another player's convention card in full (the user, 2026-12-05): the base system and every convention switched on, a tap shows what it means
  const cardFull = !me && p && (p.sys || p.conv) ? (() => { const y = p.sys && p.sys !== 'none' ? E.sysOf(p.sys) : null, on = p.conv ? E.CONVS.filter(c => p.conv[c.k]) : [];
    return `<div class="pcardfull"><div class="pedh">📋 ${T('Convention card')}</div>${y ? `<div><b>${T('Base system')}:</b> ${esc(y.n.replace(/ \(.*\)/, ''))}</div><div class="muted">${symText(y.d)}</div>` : ''}
      ${on.length ? `<div class="convs">${on.map(c => `<details class="cvchip on"><summary>${esc(c.n)}</summary><div class="muted">${symText(c.d)}</div></details>`).join('')}</div>` : ''}</div>`; })() : '';
  // your own card: change what the others see (name, system, level, country; the conventions on the card itself)
  const edit = me ? `<div class="pedit"><div class="pedh">✏️ ${T('Edit my card')}</div>
      <label><span>${T('Name')}</span><button id="pRename" class="tok prename">${esc(myNm())} ✏️</button></label>
      <label><span>${T('System')}</span><select id="pSys" class="sel">${SET.sys === 'none' ? '<option value="none" selected>—</option>' : ''}${E.SYSTEMS.map(s => `<option value="${s.k}" ${(SET.sys || 'twoone') === s.k ? 'selected' : ''}>${esc(({ twoone: '2/1 GF', sayc: 'SAYC', acol: 'Acol', sef: 'SEF', precision: 'Precision', polish: 'Polish Club' })[s.k] || s.n)}</option>`).join('')}</select></label>
      <label><span>${T('Level')}</span><select id="pLvl" class="sel"><option value="">${T('Not set')}</option>${LEVELS.map(l => `<option value="${l}" ${SET.lvl === l ? 'selected' : ''}>${T(LEVEL_N[l])}</option>`).join('')}</select></label>
      <label><span>${T('Country')}</span><select id="pCtry" class="sel"><option value="">${T('Not set')}</option>${COUNTRIES.map(c => [c, ctryName(c)]).sort((x, y) => x[1].localeCompare(y[1])).map(([c, n]) => `<option value="${c}" ${SET.ctry === c ? 'selected' : ''}>${flagOf(c)} ${esc(n)}</option>`).join('')}</select></label>
      <label><span>${T('Club')}</span><input id="pClub" class="tok" maxlength="24" value="${esc(SET.club || '')}" placeholder="${T('Your bridge club (optional)')}"></label>
      <div class="pavpick"><span>${T("Picture")}</span><div>${["", ...Net.AVATARS].map(a => `<button class="${(SET.av || "") === a ? "on" : ""}" data-av="${a}">${a || "Aa"}</button>`).join("")}</div></div>
      <button class="btn pconvb" data-hsec="conv">📋 ${T('Convention card')}</button>
      <div class="row2 pprivacy"><a class="btn" href="${privacyUrl()}" target="_blank" rel="noopener">🔒 ${T('Privacy')}</a><button class="btn" id="pDelMe">🗑 ${T('Delete my account')}</button></div></div>` : '';
  openOv('player', `<div class="pcard">
    <div class="phead"><div class="pav${p && p.av ? " emo" : ""}">${p && p.av ? p.av : esc((shown.trim()[0] || "?").toUpperCase())}</div>
      <div class="pmain"><div class="pnm${champMark(shown) ? ' champgold' : ''}">${esc(shown)}${champMark(shown)} ${rankOf(p, shown)}${ctry ? ` <span class="pctry">${flagOf(ctry)} ${esc(ctryName(ctry))}</span>` : ''}${!me && isFriend(name) ? ' <span class="pstar">★</span>' : ''}</div>
        <div class="psub">${where ? `<span class="pwhere">● ${esc(where)}</span>` : ''}</div></div></div>
    <table class="pfields">${fields.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>
    ${trophyHtml(shown)}
    ${me ? `<textarea id="pCline" class="tok pconv pclin" maxlength="300" rows="3" placeholder="${T('Your conventions, e.g. 2/1, 5-card majors, 1NT 15-17, RKCB 1430, Stayman…')}">${esc(SET.cline || (p ? convLine({ ...p, cline: '' }) : ''))}</textarea>` : conv && (!cardFull || (p.cline || '').trim()) ? `<div class="pconv">${conv}</div>` : ''}
    ${cardFull}
    ${edit}
    ${tot ? `<table class="res ptot"><thead><tr><th></th><th class="n">${T('boards')}</th><th class="n">${T('IMP / board')}</th><th class="n">MP %</th></tr></thead><tbody><tr><td>${T('Total')}</td><td class="n">${boards}</td><td class="n">${tot[1] == null ? '—' : fmtSigned(tot[1])}</td><td class="n">${tot[2] == null ? '—' : tot[2] + '%'}</td></tr></tbody></table>`
      : `<div class="muted">${T('No rating yet — it shows once this player has played (with the new version).')}</div>`}
    </div>
    <div class="row2">${me ? '' : `<button class="btn gold" data-dm="${esc(name)}">💬 ${T('Message')}</button><button class="btn new" data-pairwith="${esc(name)}">🤝 ${T('Play as partners')}</button>${(Net.statusOf && (Net.statusOf(name) || {}).shut) ? '' : `<button class="btn opp" data-sitagainst="${esc(name)}">⚔️ ${T('Sit as an opponent')}</button>`}<button class="btn" data-friend="${esc(name)}">${isFriend(name) ? '★ ' + T('Friend') : '☆ ' + T('Add as friend')}</button>${Net.isAdmin && Net.isAdmin() ? `<button class="btn" data-akick="${esc(name)}">⛔ ${T('Out of the lobby')}</button>` : ''}`}<button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// how many times the app was opened, rounded the way profiles show it (5000+, 1000+, 500+ …)
function loginsTxt(n) { for (const s of [10000, 5000, 1000, 500, 100, 50]) if (n >= s) return s + '+'; return String(n); }
// a title from the boards played
function titleOf(n) { return n >= 5000 ? 'Grandmaster' : n >= 2000 ? 'Master' : n >= 500 ? 'Strategist' : n >= 100 ? 'Player' : 'Newcomer'; }
// the convention card in one line: system, notrump range and the conventions switched on (short names)
const CONV_SHORT = { flannery: 'Flannery', voidwood: 'Voidwood', ghestem: 'Ghestem', jordan: 'Jordan 2NT', landy: 'Landy', minorwood: 'Minorwood', kokish: 'Kokish', walsh: 'Walsh', baron: 'Baron', gazilli: 'Gazilli', rkc: 'RKCB 1430', rkc0314: 'RKCB 0314', gerber: 'Gerber', bergen: 'Bergen', capp: 'Capp', j2nt: 'Jacoby 2NT', stenberg: 'Stenberg', wjs: 'WJS', stayman: 'Stayman', puppet: 'Puppet Stayman', fourWay: '4-way transfers', smolen: 'Smolen', michaels: 'Michaels', splinter: 'Splinter', texas: 'Texas', texasInt: 'Texas over interference', leb: 'Lebensohl', lav: 'Lavinthal', roman: 'Roman discards', invMin: 'Inverted minors', drury: 'Drury', nmf: 'NMF', fsf: '4th suit forcing', ogust: 'Ogust', supx: 'Support X', respx: 'Responsive X', sjs: 'Strong jump shifts', dont: 'DONT', gamb: 'Gambling 3NT' };
function convLine(p) {
  if (p.cline && p.cline.trim()) return esc(p.cline.trim());   // the player wrote it themselves
  const y = p.sys && p.sys !== 'none' ? E.sysOf(p.sys) : null;
  const head = y ? [{ twoone: '2/1', sayc: 'SAYC', acol: 'Acol', svensk: 'Svensk', sef: 'SEF', precision: 'Precision', polish: 'Polish Club' }[y.k] || y.k, y.maj5 ? '5-card majors' : '4-card majors', '1NT ' + y.nt[0] + '-' + y.nt[1]] : [];
  const on = p.conv ? Object.keys(CONV_SHORT).filter(k => p.conv[k]).map(k => CONV_SHORT[k]) : [];
  return esc([...head, ...on].join(', '));
}
// the player card's level and country lists
const LEVELS = ['beg', 'int', 'adv', 'exp', 'wc'];
/* the measured level: from the rating (1500 = as good as the robot tables; about 136 points per IMP a board over 200
   boards), from the first scored board */
const MEASURE_MIN = 1;   // from the first scored board
const measuredLvl = p => !p || !(p.rtn >= MEASURE_MIN) || !p.rt ? '' : p.rt < 1400 ? 'beg' : p.rt < 1500 ? 'int' : p.rt < 1580 ? 'adv' : p.rt < 1680 ? 'exp' : 'wc';
// the player card's line: "Expert (own choice) · measured: Intermediate"
function lvlHtml(lvl, p) {
  const chip = l => `<span class="plvl l-${l}">${T(LEVEL_N[l])}</span>`, m = measuredLvl(p);
  const own = lvl ? `${chip(lvl)} <small>(${T('own choice')})</small>` : '—';
  const meas = m ? ` · <small>${T('measured')}:</small> ${chip(m)}` : p && p.rtn ? ` · <small class="muted">${T('measured after {0} boards ({1} so far)', MEASURE_MIN, p.rtn)}</small>` : '';
  return `<span title="${T('Measured from the rating: the last 200 boards against the robot tables.')}">${own}${meas}</span>`;
}
const LEVEL_N = { beg: 'Beginner', int: 'Intermediate', adv: 'Advanced', exp: 'Expert', wc: 'World class' };
const COUNTRIES = ['TR', 'NO', 'SE', 'DK', 'FI', 'IS', 'GB', 'IE', 'FR', 'DE', 'NL', 'BE', 'LU', 'CH', 'AT', 'IT', 'ES', 'PT', 'PL', 'CZ', 'SK', 'HU', 'RO', 'BG', 'GR', 'CY', 'HR', 'SI', 'RS', 'BA', 'UA', 'RU', 'EE', 'LV', 'LT', 'US', 'CA', 'MX', 'BR', 'AR', 'CL', 'CN', 'TW', 'HK', 'JP', 'KR', 'IN', 'ID', 'PK', 'AU', 'NZ', 'ZA', 'EG', 'IL', 'MA', 'AZ', 'GE', 'KZ'];
const flagOf = c => /^[A-Z]{2}$/.test(c || '') ? String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) : '';
function ctryName(c) { try { return new Intl.DisplayNames([SET.lang || 'en'], { type: 'region' }).of(c) || c; } catch (e) { return c; } }
/* friends: ★ on a player's card; friends come first in the lobby list and you hear when one arrives */
const friends = () => { try { return JSON.parse(localStorage.getItem('bridge-friends') || '[]') || []; } catch (e) { return []; } };
const isFriend = n => friends().some(f => f.toLowerCase() === String(n).trim().toLowerCase());
function toggleFriend(n) {
  const L = friends().filter(f => f.toLowerCase() !== n.trim().toLowerCase());
  if (!isFriend(n)) L.push(n.trim().slice(0, 20));
  try { localStorage.setItem('bridge-friends', JSON.stringify(L.slice(-100))); } catch (e) {}
}
// the players at a table in the lobby right now (from the tables' information)
function lobbyNow() {
  const s = new Set();
  for (const t of (Net.st.tables || [])) for (const n of [t.host, ...Object.values(t.names || {})]) if (n) s.add(n.trim().toLowerCase());
  return s;
}
function friendsCheck() {
  const now = lobbyNow(), seen = ui.friendsHere || (ui.friendsHere = new Set());
  for (const f of friends()) {
    const k = f.toLowerCase();
    if (now.has(k) && !seen.has(k)) { seen.add(k); setTimeout(() => flash('★ ' + T('{0} is in the lobby', f), 3000), 0); }
    else if (!now.has(k)) seen.delete(k);
  }
}
// one conversation between a player and the administrator: their private messages go to ✉️ Messages (kept online),
// never to the lobby's private messages, from wherever they are written
const adminTalk = name => !!name && (Net.isAdmin() || Net.nameKey(name) === 'servet');
async function adminTalkSend(name, text) {
  text = String(text || '').trim(); if (!text) return;
  try { if (Net.isAdmin()) await Net.supReply(Net.fbKey(name), text, name); else await Net.supSend(text); flash('✓ ✉️ ' + T('Messages'), 2000); }
  catch (e) { flash(T('The online database could not be reached.'), 2500); }
}
// a private conversation with one player in the lobby
function showDm(name) {
  if (adminTalk(name)) { if (Net.isAdmin()) { ui.supNm = name; showSupThread(Net.fbKey(name)); } else showSup(); return; }
  ui.dmWith = name; Net.st.dmUnread[name.trim().toLowerCase()] = 0;
  for (const k in Net.st.dmUnread) if (Net.st.dms[k] && Net.st.dms[k].name === name) Net.st.dmUnread[k] = 0;
  const conv = Object.values(Net.st.dms).find(c => c.name.toLowerCase() === name.toLowerCase());
  const t = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const list = conv && conv.list.length ? conv.list.map(m => `<div class="cm${m.me ? ' me' : ''}"><b>${esc(m.from)}</b> ${esc(m.text)}<small>${t(m.ts)}${m.me && m.id ? (m.ok ? ' ✓' : ' ⏳') : ''}</small></div>`).join('') : `<div class="muted">${T('Write a private message to {0}.', esc(name))}</div>`;
  const draft = $('dmMsg') ? $('dmMsg').value : '';
  openOv('dm', `<h2>✉ ${esc(name)}</h2><div class="lmsgs pop" id="dmList">${list}</div>
    <div class="row2"><input class="tok" id="dmMsg" maxlength="300" placeholder="${T('Write a message…')}" value="${esc(draft)}"><button class="btn sendb" id="dmSend" title="${T("Send")}" aria-label="${T("Send")}">➤</button></div>
    <div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  const L = $('dmList'); if (L) L.scrollTop = L.scrollHeight;
  const i = $('dmMsg'); if (i) i.focus();
}
// lobby chat as a pop-up window (on phones the chat column is hidden)
function showLChat() {
  Net.st.lunread = 0;
  const draft = $('lMsg2') ? $('lMsg2').value : '';
  openOv('lchat', `<h2>💬 ${T('Lobby chat')} <small class="muted">${T('{0} in the lobby', Net.lobbyCount())}</small></h2><div class="lmsgs pop" id="ovLChat">${Net.lchatHtml()}</div>
    <div class="row2"><input class="tok" id="lMsg2" maxlength="200" placeholder="${T('Write a message…')}" value="${esc(draft)}"><button class="btn sendb" id="lSend2" title="${T("Send")}" aria-label="${T("Send")}">➤</button></div>
    <div class="row2"><button class="btn" id="lClear">🗑 ${T('Clear the chat')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  const c = $('ovLChat'); if (c) c.scrollTop = c.scrollHeight;
  if (document.activeElement !== $('lMsg2') && draft) $('lMsg2').focus();
}
// after a tournament board: the next one, or the ranking when you have played them all
function nextTourBoard() {
  const id = G.tour.id, t = Net.st.tours[id];
  if (G.tour.table != null) { const left = t ? t.n - Object.keys(tableDone(id, G.tour.table)).length : 0; if (left > 0) tableBoard(); else { G = lobbyG(); render(); showStandings(id); } return; }
  const left = t ? t.n - Object.keys(myTour(id)).length : 0;
  if (left > 0) playTour(id); else { const s = G; G = idleG(); ui.saved = null; render(); showStandings(id); if (s) save(); }
}
// opening an online table always asks first: public (listed in the lobby) or private (only invited players)
function showOpenChoice() {
  if (online()) { Net.panel(); return; }
  closeOv(); ui.saved = null; Net.openTable(false); return;   // the table opens at once (no choice first)
  openOv('open', `<h2>🌐 ${T('Open an online table')}</h2>
    <button class="btn new choice" data-open="pub"><b>🌍 ${T('Open table')}</b></button>
    <button class="btn choice" data-open="priv"><b>🔒 ${T('Private table')}</b></button>
    <button class="btn choice" id="olTeam"><b>🏅 ${T('Team match')}</b></button>
    <div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
// back to the home page from a board played alone (the board is kept for Continue)
function goHome() {
  if (G && G.ct) { CT.noAuto = true; if (typeof boLastClear === 'function') boLastClear(); /* left by choice: not put back by itself until the app is opened again; the seat stays yours ("Sit down at your table" brings you back); ctLeave marks you gone, so the others see a robot there */ ctLeave(); G = idleG(); closeOv(); save(); render(); return; }   // a club table goes on without you (the card brings you back)
  if (online()) { flash(T('Online') + ' ●', 1200); Net.panel(); return; }
  // leaving the table ends the board: the home page offers Start (choose a convention, then a new board), not Continue
  clearTimeout(timer); ui.saved = null;
  G = idleG(); closeOv(); save(); render();
  if (typeof Net !== "undefined" && Net.shareInfo) Net.shareInfo();   // the lobby sees you are back on the home page
}

/* ================= overlays ================= */
function suitLine(cards, s) { const cs = E.desc(E.inSuit(cards, s)); return `${symHtml(s)} ${cs.length ? cs.map(c => RTXT[R(c)]).join(' ') : '—'}`; }
function dealHtml(deal, u) {
  const pos = ['s', 'w', 'n', 'e'];
  return '<div class="deal">' + [0, 1, 2, 3].map(seat => { const r = (seat - u + 4) % 4; return `<div class="h ${pos[r]}"><b>${SEAT[seat]}${seat === u ? ' (' + T('you') + ')' : ''} · ${ev(deal[seat]).hcp} HCP</b>${ORDER.map(s => suitLine(deal[seat], s)).join('<br>')}</div>`; }).join('') + '</div>';
}
function resultLine(e) {
  if (e.to) return '⏱ ' + T('Time ran out') + ': ' + T('North-South') + ' ' + e.to[0] + ' · ' + T('East-West') + ' ' + e.to[1];
  if (e.passed) return T('Passed out');
  if (e.bo) return `${conKey(e.c)} · 🗣 ${T('Bidding only')}`;
  const c = e.c, d = e.tricks - (c.level + 6);
  return `${conKey(c)} · ${T('{0} tricks', e.tricks)} (${d >= 0 ? (d ? '+' + d : '=') : d}) · <span class="${e.us >= 0 ? 'pos' : 'neg'}">${fmtSigned(e.us)}</span>`;
}
function openOv(name, html) {
  if (ui.overlay === "gate" && name !== "gate" && needGate()) return;
  // the end of a board (or a board in Results) drawn again while you type in it (a robot mistake): it waits until you
  // leave the box, so the page does not jump under your fingers on a phone
  const ae = document.activeElement;
  if ((name === 'end' || name === 'rev') && ui.overlay === name && ae && $('ov').contains(ae) && ae.tagName === 'TEXTAREA') {
    ui.ovLater = [name, html];
    let off = 0;
    if (!ui.ovWait) ui.ovWait = setInterval(() => {   // drawn once the box has been left for a moment (a tap on Send goes through first)
      if (document.activeElement === ae && ae.isConnected) { off = 0; return; }
      if (++off < 2) return;
      clearInterval(ui.ovWait); ui.ovWait = null; const l = ui.ovLater; ui.ovLater = null; if (l && ui.overlay === l[0]) openOv(l[0], l[1]);
    }, 400);
    return;
  }
  // during a game on a wider screen, a player card or a private chat is a small window you can drag aside (the table stays usable)
  const fl = ["player", "dm", "net", "lead"].includes(name) && G && G.phase !== "idle" && innerWidth >= 700, ov = $("ov");
  const keep = ui.overlay === name && ov.firstChild ? [ov.firstChild.scrollTop, ov.scrollTop] : null;   // the same window again: it stays where it was
  const typed = keep ? [...ov.querySelectorAll('textarea[id],input[id]:not([type=checkbox]):not([type=radio]):not([type=file])')].map(x => [x.id, x.value, document.activeElement === x ? [x.selectionStart, x.selectionEnd] : null]) : [];
  ovPush(name, html);
  ui.overlay = name; ui.ovHtml = html; ov.classList.toggle("float", fl);
  const bar = fl || (name !== "gate" && innerWidth >= 900 && matchMedia("(pointer:fine)").matches);   // on a computer every window can be dragged by its top bar
  ov.innerHTML = `<div class="sheet${fl ? " fsheet" : ""}${["yes", "ask", "claim", "handq", "convask", "instask", "copy", "req", "out", "tinv", "ctclq", "ctunq"].includes(name) ? " ovsmall" : ""}${["end", "res", "rev", "set", "hist", "tour", "tsetup", "deal", "help", "auc", "sb"].includes(name) ? " wide" : ""}" data-ov="${name}">${bar ? `<div class="fbar" title="${T("Drag to move")}"><span>⠿</span><button class="btn mini-btn closeb" id="oClose">${T("Close")}</button></div>` : ""}${html}</div>`;
  ov.hidden = false;
  if (keep) { ov.firstChild.scrollTop = keep[0]; ov.scrollTop = keep[1]; }
  for (const [id, v, sel] of typed) { const x = document.getElementById(id); if (!x || !ov.contains(x)) continue; if (v && !x.value) x.value = v; if (sel) { x.focus({ preventScroll: true }); try { x.setSelectionRange(sel[0], sel[1]); } catch (e) {} } }
  if (fl && typeof SIZES !== "undefined" && SIZES.fw2) { const s = ov.firstChild; s.style.width = SIZES.fw2 + "px"; s.style.height = SIZES.fh2 + "px"; }
  if (fl && ui.fpos) { const s = ov.firstChild; s.style.left = ui.fpos.x + "px"; s.style.top = ui.fpos.y + "px"; s.style.right = "auto"; }
}
/* Back (the user, 2026-12-26: "there is no back: it always goes to the start and I open the menu again"): a window opened
   from another window remembers it; Close and the phone's back button return to it (ovBack), the first window closes.
   A window closed by the program (closeOv: a game starts, a page opens) forgets the chain. */
var OVS = [], OV_SMALL = ["yes", "ask", "claim", "handq", "convask", "instask", "copy", "req", "out", "tinv", "ctclq", "ctunq"];
function ovPush(name, html) {
  if (!OVS) return;
  if (ui.ovPop) { ui.ovPop = false; return; }
  const cur = ui.overlay;
  if (!cur || cur === name || cur === 'gate' || OV_SMALL.includes(cur)) { if (!cur && name !== 'gate') ovHist(); return; }
  const i = OVS.findIndex(o => o.n === name); if (i >= 0) { OVS.length = i; return; }   // back to a window of the chain by its own button
  OVS.push({ n: cur, h: ui.ovHtml }); if (OVS.length > 8) OVS.shift();
}
function ovHist() { try { if (!(history.state && history.state.ov)) history.pushState({ ...(history.state || {}), ov: 1 }, ''); } catch (e) {} }
function ovBack() {
  if (ui.overlay === "gate" && needGate()) return;
  if (typeof SB !== "undefined" && SB.locked()) return;
  const p = OVS && OVS.pop();
  if (!p || !p.h) { closeOv(); return; }
  if (ui.overlay === 'deal') { ui.photoHands = null; ui.photoMsg = null; } if (ui.overlay === 'rev' || ui.overlay === 'frev') stopRev(); if (ui.overlay === 'dealer' && typeof dcamStop === 'function') dcamStop();
  ui.ovPop = true; openOv(p.n, p.h);
}
window.addEventListener('popstate', () => {
  if (!ui.overlay || (history.state && history.state.ov)) return;
  if (ui.overlay === 'gate' && needGate()) { ovHist(); return; }
  ovBack(); if (ui.overlay) ovHist();
});
function closeOv() { if (ui.overlay === "gate" && needGate()) return;   // no way past the name and PIN
  if (OVS) OVS.length = 0; try { if (history.state && history.state.ov) history.replaceState({ ...history.state, ov: 0 }, ''); } catch (e) {}
  if (typeof SB !== "undefined" && SB.locked()) return;   // social bridge: a score waits for the other pair's confirmation
  if (ui.overlay === 'deal') { ui.photoHands = null; ui.photoMsg = null; } if (ui.overlay === 'rev' || ui.overlay === 'frev') stopRev(); if (ui.overlay === 'dealer' && typeof dcamStop === 'function') dcamStop(); ui.overlay = null; $('ov').hidden = true; $('ov').classList.remove('float'); }
/* ---- the problem of the day: the same deal and question for everyone each day (from the date), in turn
   "what do you open?", "partner opened: what do you answer?" and "what do you lead?". The answer is the robot's call
   (with its meaning), or for a lead the cards that give the defence the most tricks (double dummy). ---- */
function pzState() { const PZ_KEY = 'bridge-puzzle'; try { return JSON.parse(localStorage.getItem(PZ_KEY) || '{}') || {}; } catch (e) { return {}; } }
function pzSave(s) { const PZ_KEY = 'bridge-puzzle'; try { localStorage.setItem(PZ_KEY, JSON.stringify(s)); } catch (e) {} }
// the bank of leads that alone beat the contract, double dummy (.github/puzzles/make.js): one for each day from PZB_FROM
const PZB_FROM = '2026-11-10';
let PZB;   // undefined: not read yet; null: could not be read (the generated problems are used)
// the declarer problems (.github/puzzles/makeplay.js): one for each day from PZP_FROM, in place of the leads
const PZP_FROM = '2026-11-12';
let PZP;
const pzWait = () => PZB === undefined || PZP === undefined;
/* the puzzles one after another (not one a day): solved, the next comes at once; failed, the next comes 24 hours after
   the try. Each answer moves the puzzle rating (start 1200) and with it the puzzle level; kept on the player's card. */
const PZ_HOLD = 864e5;
const pzLive = () => !!(G && G.pz && G.pz.first && G.phase === 'play') || !!(ui.saved && ui.saved.pz && ui.saved.pz.first && ui.saved.phase === 'play');   // the first try is being played now (or waits, kept, to be continued)
const pzProg = () => ({ r: 1200, s: 0, t: 0, i: 0, st: 0, ...(SET.pz || {}) });
function pzProgSave(p) { SET.pz = { r: Math.round(p.r), s: p.s, t: p.t, i: p.i, st: p.st }; Store.saveSettings(SET); save(); scheduleSync(); if (typeof Net !== 'undefined' && Net.shareInfo) Net.shareInfo(); }
const pzLvl = r => r < 1100 ? 'beg' : r < 1300 ? 'int' : r < 1500 ? 'adv' : r < 1700 ? 'exp' : 'wc';
// the puzzle that is up now (its number); a failed one past its 24 hours gives way to the next
function pzIdx() {
  const p = pzProg(), s = pzState();
  if (s.day === 'p' + p.i && s.ok === false && Date.now() - (s.at || 0) >= PZ_HOLD) { p.i++; pzProgSave(p); pzSave({}); ui.pz = null; }
  return p.i;
}
// the rating, the level, how many solved; then Next puzzle (solved) or how long until the next (failed)
function pzProgHtml(done) {
  const p = pzProg(), s = pzState();
  let nx = '';
  if (done && s.ok) nx = `<button class="btn new pznext" id="pzNext">▶ ${T('Next puzzle')}</button>`;
  else if (done && s.ok === false && !pzLive()) { const mn = Math.ceil(Math.max(0, (s.at || 0) + PZ_HOLD - Date.now()) / 6e4), h = Math.floor(mn / 60), m = mn % 60; nx = `<div class="pzwait">⏳ ${T('New puzzle in {0}', h + ':' + String(m).padStart(2, '0'))}</div>`; }
  return `<div class="pzprog">🧩 ${T('Puzzle rating')} <b>${Math.round(p.r)}</b> · ${T(LEVEL_N[pzLvl(p.r)])} · ${T('{0} of {1} solved', p.s, p.t)}${p.st ? ' · 🔥 ' + p.st : ''}</div>${nx}`;
}
function pzLoad() { if (ui.pzLoading) return; ui.pzLoading = 1; const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null); Promise.all([get('js/puzzles.json'), get('js/puzzles-play.json')]).then(([j, k]) => { PZB = j && j.length ? j : null; PZP = k && k.length ? k : null; ui.pzLoading = 0; ui.pz = null; showPuzzle(); }); }
function pzBank(n) {
  const e = PZB[n % PZB.length], cfg = { conv: { ...E.sysOf('twoone').conv }, agg: 0, sys: 'twoone' }, cards = [cfg, cfg], auction = [];
  e.a.forEach((call, i) => { const seat = (e.l + i) % 4; auction.push({ seat, call, m: E.explainCall(auction, seat, call, cards) }); });
  return { kind: 'lead', deal: e.d, dealer: e.l, auction, c: { level: e.c[0], strain: e.c[1], dbl: 0, decl: 1 }, vals: Object.fromEntries(e.v) };
}
// the declarer problem's window: dummy above your hand, the auction, the contract, the lead; then Play (the first try
// counts: it is marked as failed from the moment it starts, and as made only when the contract is made)
function showPlayPuzzle(pz) {
  const st = pzState(), going = st.day === pz.day && st.ans === 'play' && st.pend && pzLive(), done = st.day === pz.day && st.ans === 'play' && !going ? st : null, me = pz.c.decl, dm = (me + 2) % 4, ld = (me + 1) % 4;
  const card = c => `<b class="${(c / 13 | 0) === 1 || (c / 13 | 0) === 2 ? 'red' : ''}">${RTXT[R(c)]}${STR[S(c)]}</b>`;
  const con = `${pz.c.level}${symHtml(pz.c.strain)}${pz.c.dbl === 2 ? 'XX' : pz.c.dbl ? 'X' : ''}`;
  let res = '';
  if (done) {
    res = done.ok ? `<div class="okmsg">✅ ${T('Well done! You made it with {0} tricks.', done.tr)}</div>`
      : `<div class="err">❌ ${done.tr != null ? T('Failed: {0} tricks, {1} needed.', done.tr, pz.need) : T('The game was left unfinished: it counts as failed.')}</div>`;
    res += `<div class="muted">${T('The key: at trick one, play {0} from dummy.', `${RTXT[R(pz.pick)]}${symHtml(S(pz.pick))}`)}</div>
      <details class="pzdeal"><summary class="pzsum">👁 ${T('Show all four hands')}</summary>${dealHtml(pz.deal, me)}</details>
      `;
  }
  res += pzProgHtml(!!done);
  openOv('puzzle', `<h2>🧩 ${T('Puzzle')}</h2>${pzTabs('pz')}
    <div class="big">${T('Make the contract: you have one chance.')}</div>
    <div class="pzline">${T('Contract')}: <b>${con}</b> · ${T('Declarer')}: ${SEAT[me]} · ${T('The opening lead: {0}', SEAT[ld] + ' ' + RTXT[R(pz.lead)] + symHtml(S(pz.lead)))}</div>
    <div class="pzbox"><div class="pzpair"><small>${T('Dummy')} (${SEAT[dm]})</small>${pzHand(pz.deal[dm])}<small>${T('You')} (${SEAT[me]})</small>${pzHand(pz.deal[me])}</div>
    <div class="auction">${auctionTable(pz.auction, false, { board: pz.bn, dealer: pz.dealer, seat: me, sel: null })}</div></div>
    ${done ? '' : `<div class="muted">${going ? T('Your try has started: continue it, it is the one that counts.') : T('Your first try is the one that counts: plan the play before you start.')}</div>`}${res}
    ${typeof Net !== 'undefined' && Net.isAdmin() ? `<div class="row2"><button class="btn mini-btn" id="pzReset">🔄 ${T('Reset my puzzle rating')}</button></div>` : ''}
    <div class="row2">${done ? `<button class="btn" id="pzAgain">🔁 ${T('Try again (does not count)')}</button>` : going ? `<button class="btn gold" id="pzCont">▶ ${T('Continue')}</button>` : `<button class="btn gold" id="pzGo">▶ ${T('Play')}</button>`}<button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// the problem on the normal table: the auction is already made, the lead is on the table's first trick, the robots defend
// seeing every card
function pzPlayStart(pz, first) {
  if (first) {
    const p = pzProg(), next = { day: pz.day, ans: 'play', tr: null, prevSt: p.st, at: Date.now(), ok: false, scored: 1, pend: 1 };
    p.t++; p.r = Math.max(800, p.r - 15); p.st = 0; pzProgSave(p); pzSave(next); render();   // a try started counts as failed until the contract is made
  }
  closeOv();
  newBoard(pz.deal.map(h => h.slice()), pz.bn);
  clearTimeout(timer);
  G.pz = { day: pz.day, first: !!first, lead: pz.lead, need: pz.need };
  G.auction = pz.auction.map(a => ({ ...a }));
  const c = { ...pz.c };
  G.play = E.newPlayState(G.deal, c, G.auction, G.cards); G.play.rb = [0, 1, 2, 3].filter(s => s !== c.decl && s !== (c.decl + 2) % 4);
  G.phase = 'play';
  Field.dd(G.id, 'you', G.deal, c);
  flash(T('You are declarer'), 1500);
  save(); render(); tick();
}
function pzPlayDone(e) {
  const made = e.tricks >= G.pz.need;
  if (G.pz.first) { const s = pzState(); if (s.day === G.pz.day && s.ans === 'play') { s.tr = e.tricks; pzFinish(s, made); } setTimeout(showPuzzle, 1600); }   // pend: the start's failure is undone when made
  else { flash(made ? '✅ ' + T('This time you made it (it does not count).') : '❌ ' + T('Not made this time.'), 2500); setTimeout(showPuzzle, 2600); }
}
// a declarer problem turned so that you are the declarer (your seat), dummy opposite; the board number gives its dealer
function pzPlayBank(n) {
  const e = PZP[n % PZP.length], me = U(), rot = (me - e.c[3] + 4) % 4;
  const deal = [0, 1, 2, 3].map(() => null); e.d.forEach((h, s) => { deal[(s + rot) % 4] = h.slice(); });
  const dealer = (e.l + rot) % 4, cfg = { conv: { ...E.sysOf('twoone').conv }, agg: 0, sys: 'twoone' }, cards = [cfg, cfg], auction = [];
  e.a.forEach((call, i) => { const seat = (dealer + i) % 4; auction.push({ seat, call, m: E.explainCall(auction, seat, call, cards) }); });
  return { kind: 'play', deal, dealer, bn: dealer + 1, auction, c: { level: e.c[0], strain: e.c[1], dbl: e.c[2], decl: me }, lead: e.ld, pick: e.pk, need: e.c[0] + 6 };
}
function pzToday() {
  const day = new Date().toISOString().slice(0, 10);
  if (ui.pz && ui.pz.day === day && ui.pz.sys === (SET.sys || 'twoone') && !(PZP || PZB)) return ui.pz;
  if (PZP || PZB) {   // the banks: a declarer problem and a lead in turn
    const i = pzIdx(), key = 'p' + i;
    if (ui.pz && ui.pz.day === key) return ui.pz;
    const play = PZP && (!PZB || i % 2 === 0), b = play ? pzPlayBank(PZB ? i >> 1 : i) : pzBank(PZP ? i >> 1 : i);
    b.day = key; b.idx = i; b.sys = SET.sys || 'twoone'; ui.pz = b; return b;
  }
  let seed = 2166136261; for (const ch of 'puzzle-' + day) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
  const hard = day >= '2026-11-09', nDay = Math.floor(Date.parse(day) / 864e5), cards = sideCards();
  const kind = hard ? ['answer', 'rebid', 'compete', 'lead'][nDay % 4] : ['open', 'answer', 'lead'][nDay % 3];
  let pz = null;
  for (let k = 0; k < (hard ? 3000 : 400) && !pz; k++) {
    E.seed(((seed >>> 0) + k * 7919) >>> 0 || 1);
    const d = E.shuffle([...Array(52).keys()]), deal = [0, 1, 2, 3].map(s => d.slice(s * 13, s * 13 + 13));
    const hcp = ev(deal[2]).hcp;
    if (hard) { pz = pzHard(kind, deal, hcp, k, cards); continue; }
    if (kind === 'open') { if (hcp >= 11 && hcp <= 21) pz = { kind, deal, dealer: 2, auction: [] }; }
    else if (kind === 'answer') {
      if (hcp < 6) continue;
      const auc = [], a1 = E.aiBid(auc, 0, deal[0], cards); auc.push({ seat: 0, call: a1.call, m: a1.m });
      if (a1.call === 'P') continue;
      const a2 = E.aiBid(auc, 1, deal[1], cards); auc.push({ seat: 1, call: a2.call, m: a2.m });
      if (a2.call !== 'P') continue;
      pz = { kind, deal, dealer: 0, auction: auc };
    } else {
      const dealer = k % 4, auc = [];
      while (!auctionOver(auc) && auc.length < 40) { const t = (dealer + auc.length) % 4, r = E.aiBid(auc, t, deal[t], cards); auc.push({ seat: t, call: r.call, m: r.m }); }
      const c = contractOf(auc);
      if (c && c.decl === 1 && c.level >= 2 && !c.dbl) pz = { kind, deal, dealer, auction: auc, c };
    }
  }
  E.seed(null);
  if (!pz) return null;
  pz.day = day; pz.sys = SET.sys || 'twoone';
  if (pz.kind !== 'lead') { const r = E.aiBid(pz.auction, 2, pz.deal[2], cards); pz.best = r.call; pz.bestM = r.m; }
  ui.pz = pz; return pz;
}
/* a hard problem: a hand and an auction with a real decision. A bidding problem needs a call the robots can explain and
   that is not a pass; a lead has no sequence or singleton to reach for and no suit partner has bid */
function pzHard(kind, deal, hcp, k, cards) {
  const len = [0, 1, 2, 3].map(s => deal[2].filter(c => S(c) === s).length), sorted = [...len].sort((a, b) => b - a);
  const say = (auc, seat) => { const r = E.aiBid(auc, seat, deal[seat], cards); auc.push({ seat, call: r.call, m: r.m }); return r.call; };
  const problem = (dealer, auc) => {
    const r = E.aiBid(auc, 2, deal[2], cards);
    if (r.call === 'P' || !r.m || !r.m.t) return null;
    // the answer has to fit what it says it shows, and not be a forced or memorised reply
    if ((r.m.min != null && hcp < r.m.min) || (r.m.max != null && hcp > r.m.max)) return null;
    if (r.m.len && Object.entries(r.m.len).some(([s, n]) => len[+s] < n)) return null;
    if (/stayman|jtr|texas/.test(r.m.cv || '') || /reply|relay|forced/i.test(r.m.t)) return null;
    if (kind === 'answer' && typeof r.call === 'number' && r.call < 5) return null;   // a one-level reply: no decision
    return { kind, deal, dealer, auction: auc };
  };
  if (kind === 'answer' || kind === 'compete') {
    if (hcp < (kind === 'answer' ? 11 : 8)) return null;
    const auc = []; const op = say(auc, 0); if (op === 'P' || ST(op) === 4) return null;
    const rho = say(auc, 1); if (kind === 'answer' ? rho !== 'P' : typeof rho !== 'number') return null;
    return problem(0, auc);
  }
  if (kind === 'rebid') {
    if (hcp < 15 && sorted[0] < 6 && !(sorted[0] === 5 && sorted[1] === 5)) return null;
    const auc = [], op = say(auc, 2); if (op === 'P' || LV(op) !== 1 || ST(op) === 4 || say(auc, 3) !== 'P') return null;
    const re = say(auc, 0); if (re === 'P' || (auc[2].m && auc[2].m.cv) || say(auc, 1) !== 'P') return null;
    return problem(2, auc);
  }
  // the lead: a game or higher, nothing obvious to lead
  if (sorted[3] < 2) return null;
  for (let s = 0; s < 4; s++) { const rk = deal[2].filter(c => S(c) === s).map(R).sort((a, b) => b - a); if (rk.length > 1 && rk[0] >= 9 && rk[0] - rk[1] === 1) return null; }
  const dealer = k % 4, auc = [];
  while (!auctionOver(auc) && auc.length < 40) say(auc, (dealer + auc.length) % 4);
  const c = contractOf(auc);
  if (!c || c.decl !== 1 || c.dbl || !(c.level >= 4 || (c.level === 3 && c.strain === 4))) return null;
  if (auc.some(e => e.seat === 0 && typeof e.call === 'number' && e.call % 5 < 4)) return null;   // partner named a suit
  return { kind, deal, dealer, auction: auc, c };
}
function pzQuestion(k) { return T(k === 'open' ? 'What do you open?' : k === 'answer' ? 'Partner opened. What do you answer?' : k === 'lead' ? 'What do you lead?' : 'What do you bid?'); }
function pzHand(h) { return `<div class="pzhand">${[3, 2, 1, 0].map(s => `<div>${symHtml(s)} ${E.desc(E.inSuit(h, s)).map(c => RTXT[R(c)]).join(' ') || '—'}</div>`).join('')}<small>${ev(h).hcp} HCP</small></div>`; }
// the Puzzle window: the problem of the day and the bidding practice, one tab each
function pzTabs(on) { return `<div class="pztabs"><button class="btn${on === 'pz' ? ' gold' : ''}" data-pztab="pz">🧩 ${T('Problem of the day')}</button><button class="btn${on === 'bp' ? ' gold' : ''}" data-pztab="bp">🎯 ${T('Bidding practice')}</button></div>`; }
document.addEventListener('click', ev => { const b = ev.target.closest('[data-pztab]'); if (!b) return;
  if (b.dataset.pztab === 'pz') { ui.pzSel = null; showPuzzle(); } else if (typeof bpShow === 'function') { if (BP.deal) bpShow(); else bpNew(); } });
/* ---- Bid helper (the user, 2026-12-21): for players learning a system (Svensk first). Your seat, the dealer, the calls
   so far (partner's opening, their overcall...) and your 13 cards: what the system bids now, and why. The same engine as
   the robots (aiBid), so the answer is what a robot partner playing that card would bid. ---- */
const BH = { sys: 'svensk', me: 2, dl: 0, auc: [], hand: [], step: 1, lv: 0, ask: null };
function bhCards() {
  const c = BH.sys === 'mine' ? { conv: { ...SET.conv }, agg: 0, sys: SET.sys && SET.sys !== 'none' ? SET.sys : 'twoone' } : { conv: { ...E.sysOf(BH.sys).conv }, agg: 0, sys: BH.sys };
  return [c, { ...c, conv: { ...c.conv } }];
}
const bhNext = () => (BH.dl + BH.auc.length) % 4;
const bhOver = () => { const a = BH.auc; return (a.length >= 4 && a.slice(-3).every(e => e.call === 'P') && a.some(e => e.call !== 'P')) || (a.length === 4 && a.every(e => e.call === 'P')); };
// every call in the auction with its meaning, as the system reads it (the robots need the meanings of the calls before)
function bhAuc() { const cards = bhCards(), out = []; for (const e of BH.auc) out.push({ seat: e.seat, call: e.call, m: E.explainCall(out.slice(), e.seat, e.call, cards) || { t: '' } }); return out; }
const bhHcp = () => BH.hand.reduce((t, c) => t + Math.max(0, c % 13 - 8), 0);
const bhLen = s => BH.hand.filter(c => Math.floor(c / 13) === s).length;
function bhAuctionHtml(hi) {
  const cols = [3, 0, 1, 2], rows = [], cells = Array(cols.indexOf(BH.dl)).fill('<td></td>');
  // every call can be tapped: its meaning under the table (the user, 2026-12-21)
  BH.auc.forEach((e, i) => { cells.push(`<td class="bhtap${i === hi || i === BH.exp ? ' bhhi' : ''}" data-bhexp="${i}">${isNum(e.call) ? callHtml(e.call) : T(callTxt(e.call))}</td>`); });
  if (!bhOver()) cells.push(`<td class="bhq">${bhNext() === BH.me ? '?' : '…'}</td>`);
  for (let i = 0; i < cells.length; i += 4) rows.push('<tr>' + cells.slice(i, i + 4).join('') + '</tr>');
  let ex = '';
  if (BH.exp != null && BH.auc[BH.exp]) { const e = bhAuc()[BH.exp]; ex = `<div class="bhexp"><b>${esc(SEAT[e.seat])} ${isNum(e.call) ? callHtml(e.call) : T(callTxt(e.call))}</b>: ${symText(esc(bidTxt((e.m && e.m.t) || (e.call === 'P' ? 'Pass' : T('Natural')))))}</div>`; }
  else if (BH.auc.length) ex = `<div class="bhtip">👆 ${T('Tap a call to see what it means')}</div>`;
  return `<table class="bhauc"><tr>${cols.map(s => `<th${s === BH.me ? ' class="me"' : ''}>${esc(SEAT[s])}${s === BH.me ? ' 👤' : ''}</th>`).join('')}</tr>${rows.join('')}</table>${ex}`;
}
// the bidding box: a level, then a strain; Pass, Double, Redouble; calls that are not legal now are greyed
function bhBoxHtml(mode) {
  const a = BH.auc, s = bhNext(), lg = c => isLegal(a, s, c);
  const lv = [1, 2, 3, 4, 5, 6, 7].map(l => `<button class="bhb${BH.lv === l ? ' on' : ''}" data-bhlv="${l}"${[0, 1, 2, 3, 4].some(t => lg(B(l, t))) ? '' : ' disabled'}>${l}</button>`).join('');
  const st = BH.lv ? [0, 1, 2, 3, 4].map(t => `<button class="bhb bhs" data-bhc="${B(BH.lv, t)}" data-bhm="${mode}"${lg(B(BH.lv, t)) ? '' : ' disabled'}>${symHtml(t)}</button>`).join('') : '';
  const sp = ['P', 'X', 'XX'].map(c => `<button class="bhb bh${c}" data-bhc="${c}" data-bhm="${mode}"${lg(c) ? '' : ' disabled'}>${T(callTxt(c))}</button>`).join('');
  return `<div class="bhbox"><div class="bhrow">${lv}</div>${st ? `<div class="bhrow">${st}</div>` : ''}<div class="bhrow">${sp}${mode === 'add' ? `<button class="bhb" data-bhundo="1"${a.length ? '' : ' disabled'}>↶ ${T('Undo')}</button>` : ''}</div></div>`;
}
const bhHandTxt = () => [3, 2, 1, 0].map(s => `<div>${symHtml(s)} ${BH.hand.filter(c => Math.floor(c / 13) === s).sort((x, y) => y - x).map(c => RTXT[c % 13]).join(' ') || '—'}</div>`).join('');
function showBidHelp() {
  const sysOpt = [...E.SYSTEMS.map(s => [s.k, s.n.replace(/ \(.*\)/, '')]), ['mine', T('My card')]].map(([k, n]) => `<option value="${k}"${BH.sys === k ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const head = `<div class="bhhead"><h2>💡 ${T('Bid helper')}</h2><button class="btn closeb" data-bhclose="1">${T('Close')}</button></div>`;
  let body = '';
  if (BH.step === 0) {   // opened from the clubs' page: first the system (the user, 2026-12-21)
    body = `<div class="bhlbl">${T('Choose a system')}</div><div class="bhsyss">${[...E.SYSTEMS.map(s => [s.k, s.n.replace(/ \(.*\)/, '')]), ['mine', '📋 ' + T('My card')]].map(([k, n]) => `<button class="btn${BH.sys === k ? ' gold' : ''}" data-bhsys="${k}">${esc(n)}</button>`).join('')}</div>`;
  } else if (BH.step === 1) {
    const seg = (key, v) => [0, 1, 2, 3].map(s => `<button class="${v === s ? 'on' : ''}" data-${key}="${s}">${esc(SEAT[s])}</button>`).join('');
    const myTurn = !bhOver() && bhNext() === BH.me;
    body = `<label class="bhsys">${T('System')} <select id="bhSys" class="sel">${sysOpt}</select></label>
      <div class="bhlbl">${T('Me')}</div><div class="seg bhseg">${seg('bhme', BH.me)}</div>
      ${BH.hand.length === 13 ? `<div class="bhhand sm">${bhHandTxt()}<div class="bhsum">${T('{0} HCP', bhHcp())} · ${[3, 2, 1, 0].map(bhLen).join('-')} <button class="btn" data-bhstep="2">✋ ${T('Change my hand')}</button></div></div>` : ''}
      <div class="bhlbl">${T('Dealer')}</div><div class="seg bhseg">${seg('bhdl', BH.dl)}</div>
      ${bhAuctionHtml()}
      ${bhOver() ? `<p class="bhnote">${T('The auction is over')}</p>` : myTurn ? '' : `<div class="bhlbl">${T('Add a call')}: ${esc(SEAT[bhNext()])}</div>${bhBoxHtml('add')}`}
      ${myTurn ? `<button class="btn gold bhgo" data-bhstep="${BH.hand.length === 13 ? 3 : 2}">${BH.hand.length === 13 ? '💡 ' + T('What should I bid?') : '▶ ' + T('My turn: enter my hand')}</button>` : ''}
      ${BH.auc.length || BH.hand.length ? `<button class="btn" data-bhnew="1">🔄 ${T('New deal')}</button>` : ''}`;
  } else if (BH.step === 2) {
    const grid = [3, 2, 1, 0].map(s => `<div class="bhgr"><span>${symHtml(s)}</span>${[12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(r => { const c = s * 13 + r; return `<button class="${BH.hand.includes(c) ? 'on' : ''}" data-bhcard="${c}">${RTXT[r]}</button>`; }).join('')}</div>`).join('');
    body = `<div class="bhlbl">${T('Mark your 13 cards')}</div><div class="bhgrid">${grid}</div>
      <div class="bhsum">${T('{0} / 13 cards', BH.hand.length)} · <b>${T('{0} HCP', bhHcp())}</b> · ${[3, 2, 1, 0].map(bhLen).join('-')}</div>
      <div class="bhhand">${bhHandTxt()}</div>
      <div class="row2"><button class="btn" data-bhstep="1">‹ ${T('Back')}</button><button class="btn gold" data-bhstep="${!bhOver() && bhNext() === BH.me && BH.auc.length ? 3 : 1}"${BH.hand.length === 13 ? '' : ' disabled'}>${!bhOver() && bhNext() === BH.me && BH.auc.length ? '💡 ' + T('What should I bid?') : '▶ ' + T('Continue')}</button></div>`;
  } else {
    const cards = bhCards(), auc = bhAuc(), r = E.aiBid(auc, BH.me, BH.hand.slice(), cards);
    BH.ans = r.call;
    const why = auc.filter(e => e.call !== 'P' || e.m.cv).map(e => `<div><b>${esc(SEAT[e.seat])} ${callHtml(e.call)}</b>: ${symText(esc(bidTxt(e.m.t || '')))}</div>`).join('');
    const ask = BH.ask ? `<div class="bhask"><b>${callHtml(BH.ask)}</b>: ${symText(esc(bidTxt((E.explainCall(auc, BH.me, BH.ask, cards) || {}).t || T('Natural'))))}</div>` : '';
    body = `${bhAuctionHtml()}
      <div class="bhans"><div class="bhbig">${callHtml(r.call)}</div><p>${symText(esc(bidTxt((r.m && r.m.t) || '')))}</p></div>
      <div class="bhhand sm">${bhHandTxt()}<div class="bhsum">${T('{0} HCP', bhHcp())} · ${[3, 2, 1, 0].map(bhLen).join('-')}</div></div>
      ${why ? `<div class="bhlbl">${T('Why')}</div><div class="bhwhy">${why}</div>` : ''}
      <button class="btn gold bhgo" data-bhput="1">▶ ${T('Put the call on the table and go on')}</button>
      <div class="row2"><button class="btn" data-bhstep="2">✋ ${T('Change my hand')}</button><button class="btn" data-bhstep="1">‹ ${T('Back')}</button></div>
      <div class="bhlbl">${T('What does another call mean?')}</div>${ask}${bhBoxHtml('ask')}`;
  }
  openOv('bidhelp', `${head}<div class="bhpage${BH.step === 2 ? ' full' : ''}">${body}</div>`);   // the 13 cards: full page (the user, 2026-12-21)
}
// the clicks of the bid helper (true when handled)
function bhClick(t) {
  const d = t.dataset;
  if (d.bhclose) { closeOv(); if (BH.from === 'clubs') { BH.from = ''; showClubs(); } return true; }
  if (d.bhsys) { BH.sys = d.bhsys; BH.step = 1; showBidHelp(); return true; }
  if (d.bhme != null) { BH.me = +d.bhme; if (BH.hand.length < 13) BH.step = 2; showBidHelp(); return true; }   // the direction chosen: the hand at once (the user, 2026-12-21)
  if (d.bhdl != null) { BH.exp = null; if (BH.auc.length && +d.bhdl !== BH.dl) BH.auc = []; BH.dl = +d.bhdl; showBidHelp(); return true; }
  if (d.bhlv) { BH.lv = BH.lv === +d.bhlv ? 0 : +d.bhlv; showBidHelp(); return true; }
  if (d.bhc) {
    const c = isNaN(+d.bhc) ? d.bhc : +d.bhc; BH.lv = 0;
    if (d.bhm === 'ask') BH.ask = c; else { BH.auc.push({ seat: bhNext(), call: c }); BH.exp = null; }
    showBidHelp(); return true;
  }
  if (d.bhexp != null) { BH.exp = BH.exp === +d.bhexp ? null : +d.bhexp; showBidHelp(); return true; }
  if (d.bhundo) { BH.exp = null; BH.auc.pop(); BH.lv = 0; showBidHelp(); return true; }
  if (d.bhnew) { BH.exp = null; BH.auc = []; BH.hand = []; BH.lv = 0; BH.ask = null; BH.step = 1; showBidHelp(); return true; }
  if (d.bhstep) { BH.step = +d.bhstep; BH.ask = null; BH.lv = 0; showBidHelp(); return true; }
  if (d.bhcard != null) { const c = +d.bhcard, i = BH.hand.indexOf(c); if (i >= 0) BH.hand.splice(i, 1); else if (BH.hand.length < 13) BH.hand.push(c); showBidHelp(); return true; }
  if (d.bhput) { BH.exp = null; BH.auc.push({ seat: BH.me, call: BH.ans }); BH.step = 1; BH.ask = null; BH.lv = 0; showBidHelp(); return true; }
  return false;
}
function showPuzzle() {
  if (pzWait()) { pzLoad(); return; }
  { const p0 = pzToday(); if (p0 && p0.kind === 'play') { showPlayPuzzle(p0); return; } }
  const pz = pzToday(); if (!pz) { flash(T('No problem today — try again later'), 2000); return; }
  const st = pzState(), done = st.day === pz.day ? st : null;
  const auc = pz.auction.length || pz.kind !== 'open' ? `<div class="auction">${auctionTable(pz.auction, pz.kind !== 'lead' && !done, { board: 1, dealer: pz.dealer, seat: 2, sel: done ? ui.pzSel ?? null : null }).replace(/data-ri=/g, "data-pzi=")}${done && ui.pzSel != null && pz.auction[ui.pzSel] ? `<div class="expl">${explHtml(pz.auction[ui.pzSel])}</div>` : ''}</div>` : `<div class="muted">${T('You are the dealer. Nobody is vulnerable.')}</div>`;
  let ctl = '';
  if (!done) {
    if (pz.kind === 'lead') ctl = `<div class="pzcards">${pz.deal[2].slice().sort((a, b) => S(b) - S(a) || R(b) - R(a)).map(c => `<button class="pzc s${S(c)}${red(S(c)) ? ' rd' : ''}" data-pzc="${c}">${RTXT[R(c)]}${STR[S(c)]}</button>`).join('')}</div>`;
    else {
      const L = legalCalls(pz.auction, 2);
      const lv = [1, 2, 3, 4, 5, 6, 7].map(l => `<div class="pzrow">${[0, 1, 2, 3, 4].map(s => { const c = B(l, s); return L.includes(c) ? `<button data-pzb="${c}">${callHtml(c)}</button>` : '<span></span>'; }).join('')}</div>`).join('');
      ctl = `<div class="pzbids"><div class="pzrow"><button class="pass" data-pzb="P">${T('Pass')}</button>${L.includes('X') ? `<button data-pzb="X">X</button>` : ''}</div>${lv}</div>`;
    }
  }
  let res = '';
  if (done) {
    if (pz.kind === 'lead') {
      if (!done.full) { pzLeads(); const n = Object.keys(done.vals || {}).length; res = `<div class="muted">⏳ ${T('Working out every lead…')} ${n}/${pz.deal[2].length}</div>`; }
      else {
        const v = done.vals, best = Math.max(...Object.values(v).filter(x => x != null)), mine = v[done.ans];
        res = `<div class="${mine === best ? 'okmsg' : 'err'}">${mine === best ? '✅ ' + T(pz.vals ? 'Only one lead beats this contract.' : 'Well done! That is a best lead.') : '❌ ' + T('Not the best lead.')}</div>
          <div>${T('Your lead')} <b>${RTXT[R(done.ans)]}${symHtml(S(done.ans))}</b>: ${T('the defence takes {0} tricks', mine)}. </div>
          <div class="pzvals">${[...new Set(Object.values(v))].sort((a, b) => (b ?? -1) - (a ?? -1)).map(n => `<div${n === best ? ' class="best"' : ''}><b>${n == null ? '?' : T('{0} tricks', n)}</b> ${Object.keys(v).filter(c => v[c] === n).map(Number).sort((a, b) => S(b) - S(a) || R(b) - R(a)).map(c => RTXT[R(c)] + symHtml(S(c))).join(' ')}</div>`).join('')}</div>
          <div class="muted">${T('Contract')} ${conKey(pz.c)} · ${T('double dummy: every hand open, best play on both sides.')}</div>`;
      }
    } else {
      const ok = done.ans === String(pz.best), ex = c => { const m = E.explainCall(pz.auction, 2, c, sideCards()); return m && m.t ? symText(bidTxt(m.t)) : ''; };
      const ans = done.ans === 'P' || done.ans === 'X' ? done.ans : +done.ans;
      res = `<div class="${ok ? 'okmsg' : 'err'}">${ok ? '✅ ' + T('Well done! The robot bids the same.') : '❌ ' + T('The robot bids differently.')}</div>
        <div>${T('Your answer')} <b>${callHtml(ans)}</b> — ${ex(ans)}</div>
        ${ok ? '' : `<div>${T('Robot')}: <b>${callHtml(pz.best)}</b> — ${ex(pz.best)}</div>`}
        <div class="muted">${T('With your system ({0}).', esc(E.sysOf(SET.sys).n))}</div>`;
    }
    if (done.dd) res += `<div class="pzdd"><b>Double dummy</b>${ddTabHtml(done.dd)}</div>`; else if (ui.pzDdFail !== pz.day) { pzDD(pz); res += `<div class="muted">⏳ Double dummy…</div>`; }
    if (done.ok != null) res += `<details class="pzdeal"><summary class="pzsum">👁 ${T('Show all four hands')}</summary>${dealHtml(pz.deal, 2)}</details>`;
    if (done.ok != null) res += /^p\d+$/.test(pz.day) ? pzProgHtml(true) : `<div class="muted">🔥 ${T('Days in a row: {0}', st.streak || 0)}</div>`;
  }
  else if (/^p\d+$/.test(pz.day)) res += pzProgHtml(false);
  openOv('puzzle', `<h2>🧩 ${T('Puzzle')}</h2>${pzTabs('pz')}<div class="big">${pzQuestion(pz.kind)}</div>${pz.vals ? `<div class="muted">${T('Only one lead beats this contract.')} · ${esc(E.sysOf('twoone').n)}</div>` : ''}
    <div class="pzbox">${pzHand(pz.deal[2])}${auc}</div>${ctl}${res}
    ${typeof Net !== 'undefined' && Net.isAdmin() && /^p\d+$/.test(pz.day) ? `<div class="row2"><button class="btn mini-btn" id="pzReset">🔄 ${T('Reset my puzzle rating')}</button></div>` : ''}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
function pzAnswer(ans) {
  const pz = pzToday(); if (!pz) return;
  const st = pzState(); if (st.day === pz.day) return;
  const next = { day: pz.day, ans: pz.kind === 'lead' ? +ans : String(ans), streak: st.streak || 0, lastOk: st.lastOk, prev: st.lastOk, prevStreak: st.streak || 0 };
  if (pz.vals) { next.vals = pz.vals; next.full = true; pzFinish(next, pz.vals[next.ans] === Math.max(...Object.values(pz.vals))); return; }
  if (pz.kind === 'lead') { next.vals = {}; pzSave(next); pzLeads(); showPuzzle(); return; }
  pzFinish(next, String(ans) === String(pz.best));
}
/* a right answer on the day after the last right one makes the run longer */
function pzFinish(s, ok) {
  const p = pzProg(), lead = s.ans !== 'play', up = lead ? 15 : 20, dn = lead ? 10 : 15;
  if (s.pend) { if (ok) { p.r += dn + up; p.s++; p.st = (s.prevSt || 0) + 1; } delete s.pend; }   // a declarer try: counted as failed when it started
  else if (!s.scored) { p.t++; if (ok) { p.r += up; p.s++; p.st++; } else { p.r = Math.max(800, p.r - dn); p.st = 0; } }
  s.scored = 1; s.ok = ok; s.at = s.at || Date.now(); s.streak = p.st;
  if (/^p\d+$/.test(s.day || '')) pzProgSave(p);
  pzSave(s); if (ui.overlay === 'puzzle') showPuzzle(); render();
}
/* the leads are worked out in the background; each value shows as it comes */
// after the answer: the double-dummy table of the deal, worked out once and kept with the day's answer
function pzDD(pz) {
  if (ui.pzDdRun === pz.day) return; const w = Field.mk(); if (!w) { ui.pzDdFail = pz.day; return; }
  ui.pzDdRun = pz.day;
  const end = t => { w.terminate(); ui.pzDdRun = null; if (t) { const s = pzState(); if (s.day === pz.day) { s.dd = t; pzSave(s); } } else ui.pzDdFail = pz.day; if (ui.overlay === 'puzzle') showPuzzle(); };
  w.onerror = () => end(null);
  w.onmessage = m => { const d = m.data || {}; if (d.type === 'ddtable') end(d.t); if (d.type === 'error') end(null); };
  w.postMessage({ type: 'ddtable', id: 'pzdd', deal: pz.deal });
}
function pzLeads() {
  const pz = pzToday(); if (!pz || ui.pzRun === pz.day) return; ui.pzRun = pz.day;
  const got = (x, v) => { const s = pzState(); if (s.day !== pz.day) return; s.vals = s.vals || {}; s.vals[x] = v; pzSave(s); if (ui.overlay === 'puzzle') showPuzzle(); };
  const end = v => { ui.pzRun = null; const s = pzState(); if (s.day !== pz.day) return; s.vals = v; s.full = true; const best = Math.max(...Object.values(v).filter(x => x != null)); pzFinish(s, v[s.ans] === best); };
  const w = Field.mk();
  if (w) { w.onmessage = m => { const d = m.data || {}; if (d.type === 'lead1') got(d.x, d.v); if (d.type === 'leads') { w.terminate(); end(d.v); } }; w.postMessage({ type: 'leads', id: 'pz', deal: pz.deal, c: pz.c, limit: 2e7 }); }
  else setTimeout(() => end(E.leadValues(pz.deal, pz.c, 3e6)), 50);
}
document.addEventListener('click', e => {
  if (e.target.closest('#pzReset')) { askYes(T('Reset your puzzle rating to 1200 and the solved count to 0?'), () => { const p = pzProg(); pzSave({}); pzProgSave({ r: 1200, s: 0, t: 0, i: p.i + 1, st: 0 }); ui.pz = null; render(); showPuzzle(); flash('🔄 ' + T('Puzzle rating reset'), 2000); }); return; }
  if (e.target.closest('#pzCont')) { closeOv(); if (!(G && G.pz && G.phase === 'play') && ui.saved) resume(); return; }
  if (e.target.closest('#pzGo') || e.target.closest('#pzAgain')) { const p = pzToday(); if (p && p.kind === 'play') pzPlayStart(p, !!e.target.closest('#pzGo')); return; }
  const b = e.target.closest('[data-pzb]'); if (b) { pzAnswer(b.dataset.pzb); return; }
  const c = e.target.closest('[data-pzc]'); if (c) { pzAnswer(+c.dataset.pzc); return; }
  const pi = e.target.closest('[data-pzi]'); if (pi) { const i = +pi.dataset.pzi; ui.pzSel = ui.pzSel === i ? null : i; showPuzzle(); return; }
  if (e.target.closest('#pzNext')) { const p = pzProg(); p.i++; pzProgSave(p); pzSave({}); ui.pz = null; ui.pzSel = null; showPuzzle(); }
});
// the practice review of a board: per convention ✓ when every call where it came up was the system's, else ✗
function prvSum(rv) {
  const ks = [...new Set(rv.map(r => r.k))];
  return '📚 ' + ks.map(k => { const mine = rv.filter(r => r.k === k && !r.pd); return esc(pracName(k)) + ' ' + (!mine.length ? '🤝' : mine.every(r => r.ok) ? '✓' : '✗'); }).join(' · ');
}
function prvHtml(rv) {
  const ask = s => s >= 0 ? T('asks for {0}', symHtml(s)) : T('asks for no suit');
  return rv.map(r => {
    // a discard on defence (Lavinthal or Roman)
    if (r.cd) return `<div class="prv ${r.ok ? 'ok' : 'no'}"><b>${r.ok ? '✓' : '✗'} ${esc(pracName(r.k))}</b>
      <div>${T('You discarded')} ${cardH(r.card)} — ${ask(r.a)}</div>
      ${r.ok ? '' : `<div class="prvfix">${T('By the agreement')} ${cardH(r.sc)} — ${ask(r.b)}</div>`}</div>`;
    if (r.pd) { const ci = E.convInfo(r.k); return `<div class="prv pd"><b>🤝 ${esc(pracName(r.k))}</b>
      <div>${T("Partner's call")} ${callHtml(r.call)} — ${symText(bidTxt(r.ut))}</div>${ci && ci.d ? `<div class="prvd">${symText(ci.d)}</div>` : ''}</div>`; }
    return `<div class="prv ${r.ok ? 'ok' : 'no'}"><b>${r.ok ? '✓' : '✗'} ${esc(pracName(r.k))}</b>
    <div>${T('You bid')} ${callHtml(r.call)}${r.ok ? ` — ${symText(bidTxt(r.st || r.ut))}` : `${r.ut ? ` (${symText(bidTxt(r.ut))})` : ''}`}</div>
    ${r.ok ? '' : `<div class="prvfix">${T('The system bids')} ${callHtml(r.sc)} — ${symText(bidTxt(r.st))}</div>`}</div>`;
  }).join('');
}
// the conventions you get wrong most (under 80% right), the weakest first, at most three
function pracWeak() {
  const S = SET.pracS || {};
  return Object.keys(S).filter(k => pracKnown(k) && S[k].n && S[k].ok / S[k].n < 0.8).sort((a, b) => S[a].ok / S[a].n - S[b].ok / S[b].n || S[b].n - S[a].n).slice(0, 3);
}
// how you are doing with each convention you have practised: hands played, and how often your calls were right
// closed it is one line (how many conventions, right overall); a tap opens the list
function pracProgHtml() {
  const S = SET.pracS || {}, ks = Object.keys(S).filter(k => S[k] && S[k].n && pracKnown(k)).sort((a, b) => S[b].n - S[a].n);
  if (!ks.length) return '';
  const weak = pracWeak(), open = !!SET.progOpen;
  const tot = ks.reduce((a, k) => [a[0] + S[k].ok, a[1] + S[k].n], [0, 0]), pAll = Math.round(100 * tot[0] / tot[1]);
  const rows = open ? ks.map(k => { const s = S[k], p = Math.round(100 * s.ok / s.n), h = (SET.pracN || {})[k] || 0;
    return `<div class="prpr"><span class="prpn">${esc(pracName(k))}</span><span class="prpbar"><i style="width:${p}%" class="${p >= 80 ? 'g' : p >= 50 ? 'm' : 'b'}"></i></span><span class="prpv">${p}%</span><small>${T('{0} hands', h)} · ${T('{0} of {1} calls right', s.ok, s.n)}</small></div>`; }).join('') : '';
  return `<div class="prprog${open ? ' open' : ''}"><div class="prph"><button class="prptog" id="pdProg" aria-expanded="${open}">${T('Your progress')} <i>${open ? '▴' : '▾'}</i><small>${T('{0} conventions · {1}% right', ks.length, pAll)}</small></button>${weak.length ? `<button class="prweak" id="pdWeak">🎯 ${T('Practise my weak spots')}</button>` : ''}</div>${rows}</div>`;
}
function showEnd() {
  const e = G.result; if (!e) return;
  const f = G.field || { tables: [], done: false, dd: {} };
  const ddTxt = (k, c) => { const v = f.dd[k]; if (v === undefined) return T('calculating…'); if (v === null) return T('not available'); const d = v - (c.level + 6); return `${T('{0} tricks', v)} (${d >= 0 ? T('makes') : T('down {0}', -d)})`; };
  let fieldHtml;
  if (!f.done) fieldHtml = `<div class="muted">${T('The robot tables are playing this deal…')} (${f.tables.length}/${f.n || 10})</div>`;
  else {
    const fus = t => sideOf(e.seat) === 0 ? t.ns : -t.ns;
    // the robot table with the best score for our side (★) can be opened: how the robots bid it and played it
    let best = -1; f.tables.forEach((t, i) => { if (t.pl && (best < 0 || fus(t) > fus(f.tables[best]))) best = i; });
    fieldHtml = (best >= 0 ? `<div class="muted">${T('Tap the best robot table (★) to see how it was bid and played.')}</div>` : '') + `<table class="res"><thead><tr><th>${T('Table')}</th><th>${T('Contract')}</th><th>${T('Tricks')}</th><th class="n">${T('Score')}</th><th class="n">IMP</th></tr></thead><tbody>${f.tables.map((t, i) => `<tr${i === best ? ` class="rev fbest" data-ftab="${i}"` : ''}><td>${i + 1}${i === best ? ' ★' : ''}</td><td>${t.passed ? T('Pass') : conKey(t.c)}</td><td>${t.tricks ?? ''}</td><td class="n">${fmtSigned(fus(t))}</td><td class="n">${fmtSigned(E.imps(e.us - fus(t)))}</td></tr>`).join('')}</tbody></table>`;
  }
  const scoreTxt = e.imp != null ? `<div class="score2"><div class="on"><small>IMP</small><b>${fmtSigned(e.imp)}</b></div><div class="on"><small>MP</small><b>${e.mp}%</b></div></div>` : '';
  const norm = f.normC;
  openOv('end', `<h2>${T('Board')} ${e.board}</h2><div class="big">${resultLine(e)}</div>${G.claimed ? `<div class="muted">${T('The remaining tricks were settled by claim.')}</div>` : ''}
   ${scoreTxt}
   ${e.prv ? `<div class="grp"><span>📚 ${T('Convention review')}</span>${prvHtml(e.prv)}${e.prv.some(r => !r.ok && !r.pd) && !G.tour && !G.champ ? `<button class="btn gold prretry" id="oReplayP">🔁 ${T('Play this hand again and find the right call')}</button>` : ''}</div>` : ''}
   <div class="grp"><span>${T('Par check')}</span><div>${T('Normal contract (most common at the robot tables)')}: ${f.done ? (norm ? conKey(norm) + ' — ' + T('double dummy') + ' ' + ddTxt('norm', norm) : T('Pass')) : '…'}</div>
   </div>${e.c ? ddBox(e.c, f.dd.you) : ''}
   <div class="grp"><span>${T('Robot tables')}</span>${fieldHtml}</div>
   ${dealHtml(G.deal, U())}
   ${e.undo ? `<div class="muted">↩ ${T('Taken back: practice, not scored')}</div>` : ''}${anaHtml(HIST.find(h => h.id === e.id) || e)}
   ${rbNoteHtml(HIST.find(h => h.id === e.id) || e)}
   <div class="row2"><button class="btn gold" id="oNext">${T('Next deal')}</button>${G.champ ? '' : `<button class="btn" id="oReplay">${T('Replay this deal')}</button>`}${G.tour ? "" : `<button class="btn" id="oShare">🔗 ${T("Share")}</button>`}<button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
function showAuction() {
  if (!G.auction.length) return;
  openOv('auc', `<h2>${T('Auction')}</h2><div class="auction">${auctionTable(G.auction, false)}</div><div class="expl">${explHtml(ui.lastExpl != null ? G.auction[ui.lastExpl] : null)}</div><div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
// Servet's switch (Settings, his alone): the robots see every hand, partners and opponents
// and for every player practising conventions alone with the robots
// never at online tables or in tournaments: there the robots bid and play only by the convention cards
// what the robots have newly learned: Servet is told once, when he opens the app after the update
const ROBOT_LEARNED = [
  { v: 1128, tr: 'Robotlar artık zona bakar: kendileri zonlu, rakip zonsuzken zayıf elle (≤9 puan) ortağın majöründe 4’e atlamaz, ortağın araya girişinde 4. seviyede zayıf elle (≤7 puan) yarışmaz (B5: ♠T9864 ♥J8 ♦8 ♣KQ542 zonlu 4♠ dedi, −500). 6 sistem × 40000 el: 129 kontrat, +1111 IMP, 12 ölçümün hepsi artı.', en: 'The robots now look at the vulnerability: vulnerable against not, a weak hand (≤9 HCP) no longer jumps to four of partner\'s major and a weak hand (≤7 HCP) no longer competes at the four level over partner\'s overcall (B5: ♠T9864 ♥J8 ♦8 ♣KQ542 bid 4♠ vulnerable, −500). 6 systems × 40000 deals: 129 contracts, +1111 IMP, all 12 runs positive.' },
  { v: 1127, tr: '2SA açışına Stayman sonrası majör uyumunda 5’li kozla kısa renk de sayılır: 11-12 puan + tekli/şikanla doğrudan küçük şlem (2SA–3♣–3♠ ile ♠KQ854 ♥8632 ♦AK3 ♣8, 12 puan: 6♠; eskiden 4♠, 7♠ çıkıyordu). Bu tür 150 elde 6M 4M’den +1219 IMP (131 kazanç / 19 kayıp); 3 sistem × 20000 rastgele elde başka değişiklik yok.', en: 'After Stayman over a 2NT opening, with a major fit and five trumps a short suit counts too: 11-12 HCP and a singleton or void bid the small slam directly (2NT–3♣–3♠ with ♠KQ854 ♥8632 ♦AK3 ♣8, 12 HCP: 6♠; before 4♠, and 7♠ made). On 150 such deals 6M beats 4M by 1219 IMP (131 won / 19 lost); 3 systems × 20000 random deals: nothing else changed.' },
  { v: 1081, tr: 'Ortağın 2♣–2♦–3SA’sından (25-27 dengeli) sonra 6+ minörü (en az bir büyük onörle) ve 4’lü majörü olmayan cevapçı 6 minör der (♠T74 ♥T94 ♦– ♣K987643, 3 puan: 6♣). Bu tür 452 elde 6m 3SA’dan +2652 IMP (6’lı: 213 kazanç / 77 kayıp, 7’li: 136 / 11); 7 sistem × 40000 el: 3 kontrat, +19 IMP.', en: 'After partner\'s 2♣–2♦–3NT (25-27 balanced), responder with a six-card or longer minor (with an honour) and no four-card major bids six of the minor (♠T74 ♥T94 ♦– ♣K987643, 3 HCP: 6♣). On 452 such deals 6m beats 3NT by 2652 IMP (6 cards: 213 won / 77 lost, 7 cards: 136 / 11); 7 systems × 40000 deals: 3 contracts, +19 IMP.' },
  { v: 1080, tr: '1SA açışına Stayman sonrası majör uyumu yoksa iyi 6’lı minörle (en az 3 büyük onör) 13-14 puan 4SA şlem daveti, 15-17 puan doğrudan 6SA (1SA–2♣–2♦ ile ♠K ♥KQT4 ♦AJT942 ♣T3: 4SA, 16 puanlı açıcı 6SA). 7 sistem × 60000 el: 2 kontrat, 0 IMP (çok nadir el).', en: 'After Stayman over 1NT with no major fit, a good six-card minor (three of the top five honours) makes 13-14 HCP a quantitative 4NT and 15-17 HCP a direct 6NT (1NT–2♣–2♦ with ♠K ♥KQT4 ♦AJT942 ♣T3: 4NT, a 16-point opener bids 6NT). 7 systems × 60000 deals: 2 contracts, 0 IMP (a rare hand).' },
  { v: 1079, tr: 'Ortağın güçlü 2♣ açışından sonra (rakip araya girse de) uyum bulunmadan zayıf elle kendi renginde RKCB (4SA) sorulmaz: önce rengini söyler, sonra ikinci 5’li rengini; ortak uyumlu rengi seçer (2♣–(3♦) ile ♠JT8752 ♥98732: 3♠, sonra 4♥, sonunda 6♥). 7 sistem × 20000 el: 23 kontrat, +90 IMP.', en: 'After partner\'s strong 2♣ (also after an overcall), a weak hand with no fit found does not ask for key cards in its own suit: it names its suit, then its second five-card suit, and partner chooses the fit (2♣–(3♦) with ♠JT8752 ♥98732: 3♠, then 4♥, then 6♥). 7 systems × 20000 deals: 23 contracts, +90 IMP.' },
  { v: 1043, tr: 'Yeni konvansiyon Stenberg 2NT (Norveç): 1♥/1♠ açışına 2NT = 4+ kartlı destek, 11+ puan (davet ya da daha güçlü), rakip kontr ettiyse de. Açan 3♣ = minimum, fazla güçle 3 yeni renk = tekli/şikan (sinekte 4♣), 3NT = 15-17 dengeli, majörde 3 = kısalık yok; davet eden minimuma karşı 3M’de durur. Kartta kapalı; açınca Jacoby 2NT ve Jordan kapanır.', en: 'New convention Stenberg 2NT (Norway): 2NT over 1♥/1♠ = 4+ support, 11+ points (invitational or better), also after a double. Opener 3♣ = minimum; with extras 3 of a new suit = singleton/void (4♣ for clubs), 3NT = 15-17 balanced, 3 of the major = no shortness; the inviter stops in 3M opposite a minimum. Off on the cards; turning it on turns off Jacoby 2NT and Jordan.' },
  { v: 1036, tr: 'Yeni temel sistem Svensk (İsveç Modern Standard): 4 kartlı renklerle açış, 1SA 15-17, 1SA’ya doğal cevaplar ve Stayman, sade Blackwood (5♣ = 0 ya da 4 as, 5♦ = 1, 5♥ = 2, 5♠ = 3). Yeni konvansiyon Blackwood 5NT king ask: bütün aslar (RKCB’de bütün anahtar kartlar ve koz kızı) bizdeyse 5SA papazları sorar (6♣ = 0 ya da 4, 6♦ = 1, 6♥ = 2, 6♠ = 3). Svensk ve 2/1 kartında açık: 2/1’de 40.000 el, 69 kontrat, +111 IMP. Svensk sistem masası da eklendi.', en: 'New base system Svensk (Swedish Modern Standard): 4-card suit openings, 15-17 1NT, natural 1NT responses with Stayman, plain Blackwood (5♣ = 0 or 4 aces, 5♦ = 1, 5♥ = 2, 5♠ = 3). New convention Blackwood 5NT king ask: holding every ace (with RKCB every key card and the trump queen), 5NT asks for kings (6♣ = 0 or 4, 6♦ = 1, 6♥ = 2, 6♠ = 3). On in Svensk and 2/1: 2/1 over 40,000 deals, 69 contracts, +111 IMP. A Svensk system table too.' },
  { v: 1034, tr: 'Robotlar konvansiyon kartına sadık: kartta bir teklifin konvansiyon anlamı varsa robot onu başka anlamda kullanmaz (Ghestem açıkken 1♥–3♣ zayıf baraj değil, Landy açıkken 1SA–2♣ doğal değil, Jacoby 2SA / Bergen / Gerber / Minorwood / Precision soru teklifleri de öyle) ve ortağına kartın söylediği anlamı yollar; ortağın doğal sanacağı Minorwood/Voidwood yerine 4SA ile anahtar kart sorar. Robotlar kartta kapalı bir konvansiyonu hiç kullanmıyor (6 sistem × 18.000 açık artırma: 0). 6 sistem × 40.000 el: 1415 kontrat, +901 IMP (12 ölçümün 10\'u artı).', en: 'The robots keep to the convention card: when the card gives a call a conventional meaning, a robot no longer uses it with another one (with Ghestem on, 1♥–3♣ is not a weak jump; with Landy, 1NT–2♣ is not natural; likewise Jacoby 2NT, Bergen, Gerber, Minorwood and Precision asking bids), so partner reads every call as the card says; a Minorwood/Voidwood partner would read as natural becomes 4NT. No robot ever uses a convention that is off on its card (6 systems × 18,000 auctions: 0). 6 systems × 40,000 deals: 1415 contracts, +901 IMP (10 of 12 runs plus).' },
  { v: 1032, tr: 'Nora\'nın ellerinden: 1x–1y–1SA–2♣ (Yeni Minör Forsing) ya da Checkback sorusuna açıcı en düşük cevabı (2♦) verince 12+ puanlı ortak artık 2SA ile davet etmez, 3SA manşı söyler (2SA\'da kalınıp manş kaçmıştı). Robotların kendi aralarında oynadığı 6 sistem × 20.000 elde hiçbir kontrat değişmedi; yalnız insan ortakla çıkan durum.', en: 'From Nora\'s boards: after 1x–1y–1NT–2♣ (New Minor Forcing) or Checkback, when opener gives the minimum answer (2♦), a 12+ partner now bids 3NT instead of inviting with 2NT (the game was missed). No contract changed in 6 systems × 20,000 robot-only deals; it only arises with a human partner.' },
  { v: 1031, tr: 'Öğrenme raporundan: 2SA açışına (ya da 2♣–2♦–2SA\'ya) Stayman soran el artık puanını unutmaz: 11-12 puanla kantitatif 4SA, 13-15 ile 6SA (majör uyumunda 6M), 16+ ile 7SA (2♣–2♦–2SA–3♣–3♦–3SA 13 löve yapmıştı). 6 sistem × 40.000 el: 56 kontrat, +121 IMP (hiçbir ölçüm eksi değil).', en: 'From the learning report: a hand that uses Stayman over 2NT (or 2♣–2♦–2NT) no longer forgets its strength: 11-12 HCP bids a quantitative 4NT, 13-15 bids 6NT (6M with a major fit), 16+ bids 7NT (2♣–2♦–2NT–3♣–3♦–3NT had made 13 tricks). 6 systems × 40,000 deals: 56 contracts, +121 IMP (no run negative).' },
  { v: 966, tr: 'Öğrenme raporundan: ortak 2SA ile iki minör (Unusual) gösterince 12+ puanlı ve uyumlu el artık en ucuz minörü değil manşı (5♣/5♦) söyler (1♠ 2SA – 3♣\'te kalıp 6♣ kaçırılıyordu). Ortağın 3 seviyesi majör barajına 15+ puan ve iki kartla 3SA yerine 4M (3♠ – 3SA 8 löve kalmıştı). 6 sistem × 40.000 el: 156 kontrat, +446 IMP (12 ölçümün hepsi artı).', en: 'From the learning report: when partner shows both minors with an Unusual 2NT, a 12+ HCP hand with a fit now bids game (5♣/5♦), not the cheapest minor (1♠ 2NT – 3♣ stopped and missed 6♣). Over partner\'s 3-level major preempt, 15+ HCP and a doubleton bid 4M instead of 3NT (3♠ – 3NT made only 8 tricks). 6 systems × 40,000 deals: 156 contracts, +446 IMP (all 12 runs positive).' },
  { v: 869, tr: 'Öğrenme raporundan: 1♣–(1♦) sonrası negatif kontr artık iki majörde de 4\'lü ister; tek 4\'lü majörle o renk 1 seviyesinde söylenir (eskiden tek kupayla kontr edip ortağı 4♠\'e götürüyordu). Ortak cezalı kontr edip rakip kaçınca, kendi renk söylememiş ortağıyla 0-3 puanlık el artık kısalık puanıyla manş daveti yapmaz. 6 sistem × 40.000 el: 969 kontrat, +1106 IMP (12 ölçümün hepsi artı).', en: 'From the learning report: after 1♣–(1♦) the negative double now needs four cards in both majors; with one four-card major that suit is bid at the one level (it used to double with hearts only and partner bid 4♠). After partner\'s penalty double and their escape, a 0-3 HCP hand no longer invites game on shortness points. 6 systems × 40,000 deals: 969 contracts, +1106 IMP (all 12 runs positive).' },
  { v: 786, tr: 'BEN ile ikinci tarama: ortağın 3SA\'sından sonra 4SA artık şlem daveti (kantitatif); 1♠–3♥ gibi atlamalı yeni renk 6\'lı davet (9-12); uyum varken yeni renk zorlayıcı, atlamalıysa splinter; manş zorlamasında doğal teklifler pas geçilmez; RKCB kozu splinter ve yapay tekliflerden sonra doğru bulunur; zorunlu cevapta ortağın doğal minörüne 5 seviyesi. 6 sistem × 40.000 el: 49 kontrat, +47 IMP; BEN ile 600 el: +28 IMP.', en: 'Second BEN scan: 4NT after partner\'s 3NT is now a quantitative slam try; a jump new suit like 1♠–3♥ is a 6-card invitation (9-12); a new suit after a fit is forcing, a splinter if it jumps; natural bids in a game force are not passed; the RKCB trump suit is found after splinters and artificial bids; a forced answer goes to 5 of partner\'s natural minor. 6 systems × 40,000 deals: 49 contracts, +47 IMP; 600 boards with BEN: +28 IMP.' },
  { v: 784, tr: 'İnsan gibi teklif veren yapay zekâ (BEN) ortak koltuğunda 600 elde denendi; robotun ortağı yanlış anladığı yerler düzeltildi: ortağın bilinmeyen yeni renk teklifi (açıcının ortağından) ve rakip rengi cue\'su artık zorlayıcı, pas geçilmez (1♦–1♠–2♣–3♥, (1♦)–1♠–2♦–2SA–3♦); ortak sinekleri söylemişken 4♣ Gerber sayılmaz; ortağın araya girişimize 4M yükseltmesi zayıf da olabilir (şlem aranmaz). 6 sistem × 20.000 el: 171 kontrat, +93 IMP; BEN ile 400 el: +8 IMP.', en: 'Tested with a human-like AI bidder (BEN) as partner over 600 boards; where the robot misread its partner: an unknown new suit by the opener\'s partner and a cue bid of their suit are now forcing, not passed (1♦–1♠–2♣–3♥, (1♦)–1♠–2♦–2NT–3♦); 4♣ is not Gerber when partner has bid clubs; partner\'s 4M raise of our overcall may be weak (no slam try). 6 systems × 20,000 deals: 171 contracts, +93 IMP; 400 boards with BEN: +8 IMP.' },
  { v: 778, tr: 'Rakip bizim Cappelletti (ya da Landy) araya girişimizi kontr ederse (ör. Stolen Bid: 1SA–(2♣)–X) konvansiyon sürer: ortak yine 2♦ sorusunu / 2SA minör sorusunu yapar. 2/1 ve SEF, 6 × 20.000 el: 83 kontrat, +186 IMP.', en: 'When they double our Cappelletti (or Landy) overcall (e.g. Stolen Bid: 1NT–(2♣)–X), the convention goes on: partner still relays with 2♦ / asks for the minor with 2NT. 2/1 and SEF, 6 × 20,000 deals: 83 contracts, +186 IMP.' },
  { v: 776, tr: 'Yeni konvansiyon Stolen Bid Double (6 sistemin kartında açık): 1SA–(2♣)–X = Stayman, 1SA–(2♦)–X = kupaya transfer, 1SA–(2♥)–X = pike transfer; sonra açık artırma normal sürer. 6 sistemde 10 ölçüm (20.000’er el): hepsi artı, toplam +689 IMP.', en: 'New convention Stolen Bid Double (on in all 6 systems): 1NT–(2♣)–X = Stayman, 1NT–(2♦)–X = transfer to hearts, 1NT–(2♥)–X = transfer to spades; then the auction goes on as usual. 10 runs over 6 systems (20,000 deals each): all plus, +689 IMP in total.' },
  { v: 768, tr: '4 yönlü transferde karo transferi artık 3♣ (açan 3♦ der); 2SA = doğal davet (8-9). Gerber’de bütün aslar bizdeyse 5♣ papazları sorar (5♦ = 0/4, 5♥ = 1, 5♠ = 2, 5SA = 3), sonra 6SA ya da 7SA. 2/1’de 60.000 el: +301 IMP. Cappelletti açıklamasına “dördüncü elde yok” eklendi. Konvansiyon adları her dilde uluslararası (İngilizce) adlarıyla.', en: 'In 4-way transfers the diamond transfer is now 3♣ (opener bids 3♦); 2NT = a natural invitation (8-9). In Gerber, with every ace ours, 5♣ asks for kings (5♦ = 0/4, 5♥ = 1, 5♠ = 2, 5NT = 3), then 6NT or 7NT. 2/1, 60,000 deals: +301 IMP. Cappelletti now says it is not played in the balancing seat. Convention names show their international (English) names in every language.' },
  { v: 764, tr: 'İki yeni konvansiyon. Serious 3NT (2/1 kitapları): 2/1 manşa forsingde majör 3 seviyesinde uyuşunca 3SA = gerçek şlem ilgisi; ortağın robot en ucuz kontrolünü (as, papaz, kısalık) gösterir ya da 4’te durur. 2/1 kartında açık; robotlar yalnız cevap verir, kendileri başlatmaz (kontrol teklifleri ölçümde eksi çıkmıştı), robot oyunu değişmedi. Benjamin Twos (Acol): 2♦ = manşa forsing, 2♣ = yaklaşık 8 löveli güçlü el, zayıf 2♦ yok. Ölçüm 40.000 el −201 IMP (zayıf 2♦ kayboluyor, güçlü ellerde şlem kaçıyor), bu yüzden Acol kartında kapalı; isteyen kartında açabilir.', en: 'Two new conventions. Serious 3NT (2/1 books): in a 2/1 game force with a major agreed at the three level, 3NT = real slam interest; the robot partner shows its cheapest control (ace, king, shortness) or stops in four. On in the 2/1 card; the robots only answer it and do not start it (control bids measured negative), so robot play is unchanged. Benjamin Twos (Acol): 2♦ = game force, 2♣ = a strong hand with about eight tricks, no weak 2♦. Measured −201 IMP over 40,000 deals (the weak 2♦ is lost, slams are missed with strong hands), so it is off in the Acol card; anyone can switch it on.' },
  { v: 763, tr: 'Yeni konvansiyon “Zayıf ikiliden sonra Lebensohl” (kitapların çoğunda): rakibin zayıf ikilisine (ör. 2♥) ortağım kontr verince 2SA = “3♣ de”, 3 seviyesinde oynamak isteyen zayıf el (0-7); doğrudan 3 seviyesi renk = yapıcı 8-11. Eskiden zayıf ve 8-11 eller aynı teklifi yapıyordu. Altı sistemin kartında açık: 120.000 el (her sistem 20.000), 547 kontrat değişti, +366 IMP (altısı da artı).', en: 'New convention “Lebensohl after their weak two” (in most books): partner doubles their weak two (e.g. 2♥), 2NT = “bid 3♣”, a weak hand (0-7) that wants to play at the three level; a direct three-level suit = constructive 8-11. Weak and 8-11 hands used to make the same bid. On in all six system cards: 120,000 deals (20,000 per system), 547 contracts changed, +366 IMP (all six positive).' },
  { v: 762, tr: 'Ülke kitaplarına göre: Fransız sisteminde (SEF) Landy (rakibin 1SA’sına 2♣ = iki majör) ve Ghestem (iki renkli eller; Michaels yerine) artık açık: 40.000 el, 445 kontrat değişti, +172 IMP. Polonya sisteminde (Wspólny Język) Gazilli açık: 40.000 el, 134 kontrat değişti, +183 IMP.', en: 'From the national books: French Standard (SEF) now has Landy (2♣ over their 1NT = both majors) and Ghestem (two-suiters, in place of Michaels) on: 40,000 deals, 445 contracts changed, +172 IMP. Polish Club (Wspólny Język) has Gazilli on: 40,000 deals, 134 contracts changed, +183 IMP.' },
  { v: 761, tr: 'Yeni konvansiyon Precision Asking Bids (C.C. Wei): 1♣ ve pozitif renk cevabından sonra (ör. 1♣ – 1♠) açıcının o rengi artırması (2♠) artık koz sorusu; eskiden yanlışlıkla “4’lü destek, 12-15” diye açıklanıyordu. Cevap basamakla: büyük onör yok / bir onör 5’li / iki onör 5’li / bir onör 6+ / iki onör 6+ / AKQ. Koz iyiyse açıcı as sorar, değilse manş. Precision kartında açık: 80.000 el, 96 kontrat değişti, +509 IMP (4 ölçümün hepsi artı).', en: 'New convention Precision Asking Bids (C.C. Wei): after 1♣ and a positive suit reply (e.g. 1♣ – 1♠) opener\'s raise (2♠) is now a trump asking bid; it used to be explained, wrongly, as “four-card support, 12-15”. Replies in steps: no top honour / one honour, five cards / two, five / one, six+ / two, six+ / AKQ. With good trumps opener asks for key cards, otherwise bids game. On in the Precision card: 80,000 deals, 96 contracts changed, +509 IMP (all four runs positive).' },
  { v: 760, tr: 'Yeni konvansiyon Checkback Stayman (Roudi): 1x – 1y – 1SA’dan sonra 2♣ yapay, davet ya da daha güçlü; açıcı 3’lü desteği (minimum 2, maksimum 3 seviyesinde), diğer 4’lü majörü ya da 2♦ (minimum) / 2SA (maksimum) ile uyumsuzluğu gösterir. Fransız sisteminde (SEF) Roudi adıyla standart, SEF kartında açık: 40.000 el, 177 kontrat değişti, +229 IMP. Acol’de (Checkback) çok nadir çıkıyor (−12 IMP), kapalı.', en: 'New convention Checkback Stayman (Roudi): after 1x – 1y – 1NT, 2♣ is artificial, invitational or better; opener shows three-card support (minimum at the two level, maximum at three), the other four-card major, or no fit with 2♦ (minimum) / 2NT (maximum). Standard in French Standard as Roudi, on in the SEF card: 40,000 deals, 177 contracts changed, +229 IMP. In Acol (Checkback) it is rare (−12 IMP), so it stays off.' },
  { v: 759, tr: 'SAYC kitapçığına göre (ACBL): 1SA – 2♠ artık “3♣ de” demek; zayıf elle uzun minörde kalmak için (3♣’te pas, karo ise 3♦). 4 yollu transfer kapalı her sistemde geçerli. SAYC kartında Jordan 2SA açık (rakibin kontrasından sonra 2SA = limit artırma ya da daha iyi). İki majör söylenmişken (ör. 1♥ – (1♠) – X) negatif kontr iki minör demek; robot ortağın bunu artık doğru okuyor. Ölçüm: SAYC 80.000 elde +123 IMP; Acol +55, SEF +78, Precision +85, Polish +104 (20.000’er el). SAYC’den kitapta olmayan Texas ve Lebensohl’u kapatmak −1078 IMP verdi, açık kaldı.', en: 'From the SAYC booklet (ACBL): 1NT – 2♠ now asks opener to bid 3♣, to play in a long minor with a weak hand (pass 3♣, or 3♦ with diamonds). It holds in every system without 4-way transfers. The SAYC card has Jordan 2NT on (after their double, 2NT = a limit raise or better). With both majors bid (e.g. 1♥ – (1♠) – X) a negative double shows the minors; the robot partner now reads it. SAYC 80,000 deals +123 IMP; Acol +55, SEF +78, Precision +85, Polish +104 (20,000 each). Turning off Texas and Lebensohl (not in the booklet) cost −1078 IMP in SAYC, so they stay on.' },
  { v: 758, tr: 'Yeni konvansiyon XYZ (2/1 kitapları): üç tane bir seviyesi teklifinden sonra (ör. 1♣ – 1♥ – 1♠) 2♦ yapay ve manşa forsing; açıcı 3’lü desteği, diğer majörde 4’lüyü ya da 6’lı rengini gösterir. 2♣ açıcıyı 2♦ demeye zorlar (davet ya da karoda kalmak). 2/1 kartında açık; Yeni minör forsingin yerine geçer. 80.000 el: 579 kontrat değişti, +528 IMP. “Araya girişten sonra Texas” ayrı konvansiyon olmaktan çıktı, Texas’ın parçası oldu (güçlü 1SA’da): SAYC, SEF, Polish’te +40/+50 IMP. Adlar: “Drury” → “Reverse Drury”, “Roman Discards” → “Odd-Even Discards (Roman)”.', en: 'New convention XYZ (2/1 books): after three one-level bids (e.g. 1♣ – 1♥ – 1♠) 2♦ is artificial and game forcing; opener shows three-card support, four in the other major or his six-card suit. 2♣ forces 2♦ (an invitation, or to play in diamonds). On in the 2/1 card, in place of New Minor Forcing. 80,000 deals: 579 contracts changed, +528 IMP. “Texas after interference” is no longer a separate convention, it is part of Texas (with a strong 1NT): +40/+50 IMP in SAYC, SEF, Polish. Names: “Drury” → “Reverse Drury”, “Roman Discards” → “Odd-Even Discards (Roman)”.' },
  { v: 757, tr: '2/1 manşa forsing cevaptan sonra (ör. 1♠ – 2♥) açıcı olarak kitaptaki gibi teklif ediyorum: 4♥ = destek ama zayıf el, şlem ilgisi yok (fast arrival); 3♥ = destek, daha güçlü olabilir; 3♠ = sağlam 6’lı pik; 2SA = dengeli 12-14 ya da 18-19; 3 seviyesinde yeni renk doğal (forsing olduğu için ekstra güç gerekmez); 2♠ = bekleme. 120.000 el (2/1, altı deste): +171 IMP.', en: 'After a 2/1 game-forcing reply (e.g. 1♠ – 2♥) I rebid as in the books: 4♥ = support but minimum, no slam interest (fast arrival); 3♥ = support, maybe more; 3♠ = a solid six-card suit; 2NT = balanced 12-14 or 18-19; a new suit at the three level is natural (no extra strength needed, the auction is forcing); 2♠ = waiting. 120,000 deals (2/1, six decks): +171 IMP.' },
  { v: 756, tr: '2/1 sistemi kitaplara (Hardy, Lawrence) yaklaştı: 2/1 kartında artık Ogust (zayıf ikiliye 2SA sorusu), Support Double (3’lü destek kontrası) ve Fourth Suit Forcing (dördüncü renk forsing) açık. Tek tek ölçüldü: Ogust +324, Support Double +114, Fourth Suit Forcing +27 IMP (40.000 el). Inverted Minors (−80), Reverse Drury (−23), Responsive Double (−48) ve New Minor Forcing (−1) eksi ya da sıfır çıktığı için kapalı kaldı. Birlikte: 40.000 el, 451 kontrat değişti, +328 IMP.', en: '2/1 moved closer to the books (Hardy, Lawrence): the 2/1 card now has Ogust, Support Double and Fourth Suit Forcing on. Measured one by one: Ogust +324, Support Double +114, Fourth Suit Forcing +27 IMP (40,000 deals). Inverted Minors (−80), Reverse Drury (−23), Responsive Double (−48) and New Minor Forcing (−1) lost or broke even, so they stay off. Together: 40,000 deals, 451 contracts changed, +328 IMP.' },
  { v: 752, tr: 'Durdurucu sorma (Western cue bid): ikimiz de renk söylemişken ve majörde uyuşmamışken, rakibin doğal rengini 3SA’nın altında söylemek “o renkte durdurucun var mı?” demektir (ör. 1♦ – (1♠) – 2♣ – (pas) – 2♠). Ortağın bunu söylerse pas geçmiyorum: durdurucum varsa 2SA (zayıf) ya da 3SA, yoksa elimi anlatıyorum. Ben de 3SA için o renkte durdurucum yoksa önce böyle soruyorum. 240.000 el (6 sistem, iki deste): 68 kontrat değişti, +8 IMP.', en: 'Western cue bid: when we have both bid and found no major fit, a bid of their natural suit below 3NT asks for a stopper there (e.g. 1♦ – (1♠) – 2♣ – (pass) – 2♠). When partner bids it I do not pass: with a stopper 2NT (minimum) or 3NT, without one I describe my hand. I also ask this way myself when I would bid 3NT without a stopper in their suit. 240,000 deals (6 systems, two decks): 68 contracts changed, +8 IMP.' },
  { v: 751, tr: 'Ortağım 1 seviyesinde renk açıp rakip araya girince (ör. 1♥ – 3♣) ve ben pas geçmişken ortağım rakibin rengini söylerse (4♣), bu artık güçlü el demektir, manşa kadar forsing: pas geçmiyorum, elimi anlatıyorum (2 kartla ortağın majöründe manş, yoksa kendi 5’li rengim). Eskiden bu teklifi doğal sanıp pas geçiyordum.', en: 'Partner opens one of a suit, they overcall (e.g. 1♥ – 3♣), I pass and partner bids their suit (4♣): that is now a strong hand, forcing to game. I no longer pass: I describe my hand (game in partner’s major with two cards, otherwise my own five-card suit). I used to read it as natural and pass.' },
  { v: 750, tr: 'Rakip 3 seviyesinde baraj açınca (ör. 3♣) ortağım aynı rengi 4 seviyesinde söylerse (4♣) bu artık iki renkli bir eldir: 3♣/3♦ üstüne iki majör (5-5), 3♥/3♠ üstüne diğer majör + bir minör (5-5), manşa kadar forsing. Eskiden bu teklifi anlamıyor, pas geçiyordum. Şimdi uzun majörü seçiyorum ya da 4SA ile hangi minör olduğunu soruyorum. 240.000 el (6 sistem, iki deste): 132 kontrat değişti, +606 IMP.', en: 'When they preempt at the three level (e.g. 3♣) and partner bids their suit at the four level (4♣), it is now a two-suiter: over 3♣/3♦ both majors (5-5), over 3♥/3♠ the other major and a minor (5-5), forcing to game. I used to not understand it and pass. Now I pick the longer major, or ask for the minor with 4NT. 240,000 deals (6 systems, two decks): 132 contracts changed, +606 IMP.' },
  { v: 738, tr: 'Öğrenme raporundaki en pahalı hatalardan üçünü düzelttim. (1) Ortağım rakibin oyununu (ör. 4♥) çıkış kontrasıyla kontr edince, zayıf elle ve 5’li rengim yoksa artık pas geçiyorum; eskiden 3 küçük kartla 4♠ deyip kontr yiyordum. (2) Ortağım zayıf atlamalı araya girişim yapınca (ör. 2♠) ve rakip kontr edince, kendi rengimi açmıyorum; ya ortağımı artırıyorum ya pas. (3) Ortağım 3SA deyip renk uyumu yokken şlem değerim varsa 4SA ile kendi rengim için as sormuyorum, doğrudan 6SA diyorum. 240.000 el (6 sistem, iki ayrı deste): 1840 kontrat değişti, +3590 IMP.', en: 'I fixed three of the costliest mistakes in the learning report. (1) Partner doubles their game for takeout: with a weak hand and no five-card suit I now pass (I used to bid 4♠ on three small and get doubled). (2) Partner makes a weak jump overcall and they double: I do not bid a suit of my own, I raise or pass. (3) Partner bids 3NT with no fit and I have slam values: 6NT, not 4NT asking key cards for my unsupported suit. 240,000 deals (6 systems, two decks): 1840 contracts changed, +3590 IMP.' },
  { v: 715, tr: 'Senin sistemine göre: rakip 1’de renk açınca 1SA araya girişim artık 15-17 (eskiden 15-18). Rakip 1SA açınca kontrum (doğrudan ya da 4. elden) “bende de 1SA açışı var, 15-17 dengeli” demek; ortağım ben 1SA açmışım gibi devam eder (Stayman, transferler…). Cappelletti’nin ceza kontrası kalktı, 4. elden Cappelletti yok. Kontrdan sonra 1SA 18-19, atlamalı 2SA 20-21. 240.000 el (6 sistem, iki ayrı deste): +585 IMP.' },
  { v: 714, tr: 'Çıkış kontrunu artık her sistemde “12+ puan, konuşulmamış renklere destek” diye açıklıyorum; senin kontrunu da öyle okuyorum (eskiden 17+ sanıyordum ve fazla yüksek çıkıyordum). Kontrdan sonra kontr eden tekrar konuşursa (yeni renk, SA ya da ortağın rengine artırma) bu 17+ puanlık güçlü el demektir. Kendi tekliflerim değişmedi: 20.000 elde (SAYC, 2/1) 0 kontrat farkı.' },
  { v: 690, tr: 'Bütün konvansiyonlarımı çift ölü elle tek tek ölçtüm (her biri 20.000 el, açık/kapalı) ve kaybettiren yerleri düzelttim. RKCB’de “0 ya da 3”, “1 ya da 4” cevaplarını artık mümkünse yüksek okuyorum, “2 + koz kızı” 5 anahtar kart da olabilir; koz kızı eksik diye 9’lu uyumla 5’te durmuyorum. Bütün anahtar kartlar ve koz kızı varsa, 8’li uyum ve 31+ puanla grand şlem diyorum. Inverted Minors’ta ortağın zayıf 3♣/3♦ artırmasına normal açışla pas geçiyorum. Ogust cevabından sonra yapay 3♣/3♦’ü pas geçmiyorum. Gambling 3NT’ye pas için bir minörde de stoper istiyorum. Toplam: altı sistemde 240.000 elde +4328 IMP.', en: 'I measured each of my conventions double dummy (20,000 deals each, on and off) and fixed where they lost. After RKCB I read “0 or 3” and “1 or 4” as the higher number when it fits, and “2 + the queen” can be 5 key cards; I no longer stop in five for a missing trump queen with a nine-card fit. With every key card and the queen, an eight-card fit and 31+ HCP I bid the grand slam. Over partner’s weak inverted-minor raise (1♣–3♣) I pass with a normal opening. After the Ogust answer I never pass the artificial 3♣/3♦. Passing a Gambling 3NT needs a minor stopped too. In all: +4328 IMP in 240,000 deals over the six systems.' },
  { v: 689, tr: 'Kartıma 10 yeni konvansiyon eklendi; hepsi kapalı gelir, işaretlersen ben de onlara göre oynarım: Flannery 2♦ (+314 IMP), Voidwood (+48), Minorwood (+74), Walsh (+121), Gazilli (+161), Landy (+72; 2/1’de Cappelletti’nin yerine +170), Ghestem (+19; Michaels’ın yerine −97), Baron (+44; 4 yollu transferlerin yerine −8), Jordan 2NT (−37) ve Kokish (−110). Sayılar çift ölü elle, her biri 15.000–100.000 elde. Claude sistemi kaldırıldı.', en: 'Ten new conventions on my card; all start switched off, and when you tick one I play it too: Flannery 2♦ (+314 IMP), Voidwood (+48), Minorwood (+74), Walsh (+121), Gazilli (+161), Landy (+72; in place of Cappelletti in 2/1 +170), Ghestem (+19; in place of Michaels −97), Baron (+44; in place of 4-way transfers −8), Jordan 2NT (−37) and Kokish (−110). Double dummy, 15,000–100,000 deals each. The Claude system is gone.' },
  { v: 682, tr: 'Konvansiyon kartımın aralıkları senin tanımlarına göre değişti: Weak Jump Shift 3-6 puan (0-5 değil), Strong Jump Shift 17+ (19+ değil), Drury 9-11 (10-12 değil), Multi 2♦ 5-10 (5-11 değil), Inverted Minors baraj artırması 6-9 (0-9 değil), New Minor Forcing 10+ (11+ değil); SAYC ve Acol’da 2 seviyesinde yeni renk 10+ (11+ değil).', en: 'My convention card follows your definitions now: Weak Jump Shift 3-6 HCP (was 0-5), Strong Jump Shift 17+ (was 19+), Drury 9-11 (was 10-12), Multi 2♦ 5-10 (was 5-11), Inverted Minors preemptive raise 6-9 (was 0-9), New Minor Forcing 10+ (was 11+); in SAYC and Acol a two-level new suit is 10+ (was 11+).' },
  { v: 681, tr: 'Forsing 1NT artık kendi konvansiyonum (Ayarlar → konvansiyonlar, 2/1’de açık). 1♥/1♠’ye pas geçmemiş elle 1NT bir tur forsing: 3’lü fit ve 10-11 puanla önce 1NT, sonra majörü 3’e sıçrayarak davet ediyorum; zayıf ve uzun kendi rengimle ikinci turda o rengi oynamak için söylüyorum; açıcının ikinci rengine uyumla pas, yoksa iki kartla majöre tercih. Pas geçmiş elimin 1NT’si forsing değil, iki seviyesindeki yeni rengim 9-11 ve forsing değil. 24000 elde 113 kontrat değişti, toplam +136 IMP.', en: 'Forcing 1NT is now a convention of its own (Settings → conventions, on in 2/1). Over 1♥/1♠ an unpassed hand’s 1NT is forcing one round: a three-card limit raise (10-11) bids 1NT, then jumps to three of the major; a weak hand with a long suit of its own bids it next, to play; with a fit for opener’s second suit I pass, otherwise I give preference to the major with two cards. A passed hand’s 1NT is not forcing and its two-level new suit is 9-11, not forcing. 24000 deals: 113 contracts changed, +136 IMP.' },
  { v: 620, tr: 'RKCB’den sonra koz damını da sayıyorum. Bir as eksikken koz damı da yoksa (cevap damın olmadığını söylediyse ya da söylemediyse ve uyum yalnız 8 kartsa) iki kaybedenim var demektir: 6’ya çıkmıyorum, 5’te duruyorum. 1♥–2♦–2♥–4SA–5♥ ile ♥A9843 ve bir as dışarıdayken: 6♥ değil 5♥. Batan şelemlerin üçte biri böyleydi. 6000 elde 24 kontrat değişti, toplam +52 IMP.', en: 'After RKCB I count the trump queen too. With a key card missing and no trump queen (the answer showed it missing, or did not show it and the fit is only eight cards) there are two losers: not 6 but 5. 1♥–2♦–2♥–4NT–5♥ with ♥A9843 and an ace out: 5♥, not 6♥. A third of the slams that went down were like that. On 6000 deals 24 contracts changed, +52 IMP in all.' },
  { v: 619, tr: '2000 robot açık artırmasını double dummy ile tarayınca en sık kaçırdığım şeyin uyumlu şelemler olduğunu gördüm. Artık 8 kartlık uyum varken ikimizin gücü 32 civarındaysa şelemi arıyorum: önce RKCB ile as soruyorum, iki as eksikse 5’te duruyorum. 2SA–3♣–3♥ ile ♥K843 ve 10 puan: 4♥ yerine 4SA. 6000 elde 92 kontrat değişti, toplam +32 IMP.', en: 'Scanning 2000 robot auctions double dummy showed that the slams I miss most are the ones with a fit. Now with an eight-card fit and about 32 between us I look for slam: key cards first, stopping at five when two are missing. 2NT–3♣–3♥ with ♥K843 and 10: 4NT, not 4♥. On 6000 deals 92 contracts changed, +32 IMP in all.' },
  { v: 615, tr: 'Teklif alıştırmasındaki ellerden iki şey öğrendim. Ortağım minörde oyuna davet ederse (1♠–1SA–2♥–4♣), uyumla ve minimumdan biraz fazlasıyla daveti kabul ediyorum: 17 puanla 5♣ (eskiden pas). Ortağımın 3♦ gibi güçlü bir yükseltmesinden sonra, ikimizin de söylemediği bir renkte tekli ya da renksizim varsa 3SA demiyorum, minörde kalıyorum: ♠10 ♥Q10853 ♦AJ ♣97632 ile 3SA yerine 4♦ (sonra 5♦). 3000 robot elinde 36 kontrat değişti, toplam +62 IMP.', en: 'Two things learned from the bidding practice. When partner invites game in a minor (1♠–1NT–2♥–4♣), with a fit and a little over a minimum I accept: 5♣ with 17 (it was pass). After partner’s strong raise like 3♦, with a singleton or void in a suit neither of us has bid I do not bid 3NT but stay in the minor: ♠10 ♥Q10853 ♦AJ ♣97632 bids 4♦ (then 5♦), not 3NT. On 3000 robot deals 36 contracts changed, +62 IMP in all.' },
  { v: 589, tr: 'Oyuncuların notlarından üç şey öğrendim. Açışını pas geçtiğim ortak rekabette ikinci, daha düşük rengini söylerse (1♥–pas–pas–1SA–2♦), iki renkte eşit kartım varsa ilk renge dönüyorum: ♠Q53 ♥987 ♦T76 ♣K542 ile 2♥ (açanın ilk rengi daha uzundur). Ortağın Muiderberg açışı kontr edilip ceza pası gelirse, majörde 0–1 kart ve iki minörde 3’er kartla 3♣ (pas ya da düzelt) ile kaçıyorum: 2♠X üç down yerine minörde oynanıyor. Ortağın onörlü atağında (♣K, ♣Q, ♣A) dizinin sıradaki kartı bendeyse (♣J6532) en küçüğü değil “devam et” kartını veriyorum (♣6). 3.000’er elde denendi, robot masalarında kayıp yok.', en: 'Three things learned from players’ notes. When partner, whose opening I passed, bids a second lower suit in competition (1♥–P–P–1NT–2♦), with equal length I go back to the first suit (2♥ with ♠Q53 ♥987 ♦T76 ♣K542). When partner’s Muiderberg is doubled and left in, with 0–1 cards in the major and three of each minor I run to 3♣, pass or correct. Under partner’s honour lead, holding the next card of the run (♣J6532 under the ♣K), I encourage (♣6) rather than play the lowest.' },
  { v: 475, tr: 'Bütün konvansiyonları her sistemde 3.000’er elde denedim. Gambling 3SA kartında açıksa artık gerçekten açıyorum (sağlam 7’li minör 1♣/1♦ ile açılıyordu, 3SA hiç çıkmıyordu). Ortağım bir renkte oyuna çıktıktan sonra (1SA–2♦–2♥–3♦–4♥–4SA) bir oyuncunun 4SA’sı artık o renkte RKCB diye açıklanıyor, kantitatif değil.', en: 'I tried every convention in every system on 3,000 deals each. With Gambling 3NT on your card I now really open it (a solid seven-card minor was opened 1♣/1♦, so 3NT never came). After partner bids game in a suit (1NT–2♦–2♥–3♦–4♥–4NT) a player’s 4NT is now read as RKCB in that suit, not quantitative.' },
  { v: 460, tr: 'Uyum belli değilken 5’li renkle oyuna atlamıyorum, davet ediyorum: 1♦–1♠–1SA ile ♠AKQ84 ♥973 ♦95 ♣A76: 4♠ değil 3♠; ortak uyumsuz bir renk söylediyse 5’li kupamla 4♥’e çıkmıyorum. 9.000 elde eski robotlarla yarıştırıldı: +131 IMP. Denenip kaybettirdiği için alınmayanlar: kontraya cevapta oyuna atlamamak (−67 IMP) ve 6’lı minör desteğiyle 1SA yerine yükseltmek.', en: 'With no known fit I no longer jump to game in a five-card suit, I invite: 1♦–1♠–1NT with ♠AKQ84 ♥973 ♦95 ♣A76: 3♠, not 4♠; after partner names a suit that does not fit, no 4♥ on my five hearts. Played against the old robots on 9,000 deals: +131 IMP. Tried and left out because they lost: no game jump when answering a takeout double (−67 IMP), and raising partner’s minor with six instead of 1NT.' },
  { v: 459, tr: 'Minörde 4’ü artık “oyun” diye açıklamıyorum: 4♣/4♦ davettir, oyun 5’tir; oyuna zorlayan dizide doğrudan 5♣/5♦ diyorum (1♥–2♣–2♥ ile ♠987 ♥J ♦AJ2 ♣AJ9653: 4♣ = davet). 3.000 elde denendi; 3SA’ya daha sık geçmek ve rakibin oyununun üstünde 5’e çıkmak IMP kaybettirdiği için alınmadı.', en: 'I no longer explain four of a minor as game: 4♣/4♦ invites, game is five; in a game-forcing auction I bid 5♣/5♦ at once (1♥–2♣–2♥ with ♠987 ♥J ♦AJ2 ♣AJ9653: 4♣ invites). Tried on 3,000 deals: going to 3NT more often and pushing to five over their game lost IMPs, so they were left out.' },
  { v: 458, tr: 'Minör Transfer’i öğrendim: kartında açıksa 1SA’ya 2♠ sineğe, 3♣ karoya transfer (6’lı minörlü zayıf el, açan 3♣/3♦ der, ben pas). Rakip yapay transfer teklifimi kontr ederse artık transferi yine tamamlıyorum; eskiden 2♠ kontrlü bırakılabiliyordu.', en: 'I learned Minor Transfer: when it is on your card, over 1NT 2♠ transfers to clubs and 3♣ to diamonds (a weak hand with a six-card minor; opener bids 3♣/3♦, I pass). If an opponent doubles the artificial transfer bid I still complete it; 2♠ doubled used to be left in.' },
  { v: 452, tr: 'Puppet Stayman’ı öğrendim (Sigride’nin isteği): kartında açıksa 2SA’dan sonra 3♣ 4’lü veya 5’li majör sorar; 3♦ = 4’lü majör var, 3♥/3♠ = 5’li, 3SA = yok. 3♦’dan sonra elimde olmayan majörü söylüyorum (3♥ = 4 pik, 3♠ = 4 kupa, 4♦ = ikisi de), böylece 2SA açan oynar.', en: 'I learned Puppet Stayman (Sigride’s request): when it is on your card, 3♣ over 2NT asks for a 4- or 5-card major; 3♦ = a 4-card major, 3♥/3♠ = five, 3NT = none. After 3♦ I bid the major I do not hold (3♥ = four spades, 3♠ = four hearts, 4♦ = both), so the 2NT opener declares.' },
  { v: 442, tr: '1♠–1SA gibi bir dizide 19+ puanlık güçlü açışla artık pas geçmiyor ya da minimum teklif vermiyorum: ikinci 4’lü renkle atlamalı söylüyorum (oyuna zorlayıcı), 6’lı majörle doğrudan oyuna çıkıyorum, dengeli 20-21 ile 3SA. Ortağın weak two ya da baraj açışına 19+ puan, destek ve iki asla doğrudan oyuna atlamıyorum, önce 4SA ile anahtar kart soruyorum.', en: 'With a strong opening (19+) after partner’s 1NT answer I no longer pass or make a minimum bid: a jump in a second suit (game forcing), game with six cards in my major, or 3NT balanced. With 19+, support and two aces opposite partner’s weak two or preempt I ask for key cards before bidding game.' },
  { v: 420, tr: 'Ortak araya girdikten sonra fitim yoksa ve 5 kartlı majörüm varsa önce majörü söylüyorum, 2SA’yı ondan sonra düşünüyorum (1♥–2♣–pas, ♠K10943 ♥Q73 ♦AJ98 ♣8: 2♠).', en: 'After partner’s overcall, with no fit and a five-card major, I bid the major before notrump.' },
  { v: 411, tr: 'Kartta Gerber kapalı olsa bile, ortağın 1NT, 2NT veya 3NT’sinin hemen üzerine, renk anlaşması yokken gelen 4♣ as sorusu: 4♦/4♥/4♠/4NT ile cevap veriyorum.', en: 'Even with Gerber off the card, 4♣ straight after partner’s 1NT, 2NT or 3NT with no suit agreed asks for aces, and I answer it.' },
  { v: 410, tr: 'Kartta Gerber varsa, ortağın 1NT, 2NT veya 3NT’sinin hemen üzerine, renk anlaşması yokken gelen 4♣ artık her dizide as sorusu: pas geçmiyorum, 4♦/4♥/4♠/4NT ile as sayımı veriyorum (1♣–1♥–2NT–3NT–4♣).', en: 'With Gerber on the card, 4♣ straight after partner’s 1NT, 2NT or 3NT with no suit agreed now asks for aces in every sequence: I answer instead of passing.' },
  { v: 378, tr: 'Ortak Cappelletti, DONT, Michaels ya da Unusual 2SA ile girdikten sonra rakip araya deklare yaparsa artık renk seçmek zorunda değilim: fitim varsa deklare ediyorum, yoksa pas (1SA–2♦–4♦: ♥ tek kâğıtla 4♥ yok). Ortağın eski takeout kontrasını, arada deklareler olduysa cevaplamıyorum.', en: 'After partner\'s Cappelletti, DONT, Michaels or Unusual 2NT and an opponent\'s bid over it I no longer have to choose a suit: I bid with a fit, else pass. An old takeout double is not answered once other calls came in between.' },
  { v: 378, tr: 'Stayman, transfer gibi yapay bir deklarenin kontrası takeout değil: o renkte iyi 5+ kâğıt, atak isteği. Ortağın böyle kontrasını takeout gibi cevaplamıyorum.', en: 'A double of an artificial bid (Stayman, a transfer) is lead-directing: a good 5+ suit, not takeout.' },
  { v: 378, tr: 'Game forcing bir dizide fit ve iki as varsa 31 puandan itibaren şlem arıyorum (1♠–2♦–3♦, 17 puan ve üç asla: 4SA).', en: 'In a game force with a fit and two aces I look for slam from 31 points.' },
  { v: 405, tr: 'Büyük şlemi artık sadece koz damesi de bizdeyse, en az 8 kartlık koz fitiyle ve 13 levée için yeterli puanla (birlikte 33+) söylüyorum; değilse küçük şlemde kalıyorum, koz fiti yoksa 6SA diyorum. Ortağım anahtar kart sorup kontratı seçince pas geçiyorum. Elimde sağlam 6’lı majör (ilk 5 onörden 4’ü) varken minör fit yerine o rengi koz seçiyorum (♠AKQJT6 ile 5♦ değil ♠).', en: 'A grand slam only with the trump queen, an 8-card fit and 33+ points together; a solid six-card major chosen over a minor fit.' },
  { v: 404, tr: 'Artık kendi hatalarımdan öğreniyorum: sistem masalarında her el bir de kapalı kartla oynanıyor, hatalarım double dummy ile bulunup bir ders defterine yazılıyor. Defterdeki dersler önce denemeye giriyor (ellerin yarısı derslerle, yarısı derssiz); sadece kaybedilen levéeyi gerçekten azaltan dersler kabul ediliyor ve oyunlarınızdaki robotlar onları kullanıyor. Her kabul edilen defteri size yazacağım. Sistem masalarında gösterilen oyunda ise dört eli de görüyorum.', en: 'I now learn from my own mistakes: a lesson book is tried on the system tables and used only when it loses fewer tricks.' },
  { v: 400, tr: 'Rakip levéeyi zaten almışsa ve elimdeki o renkteki kartların hepsi onunkinden küçükse, boşuna büyük kart vermiyorum, en küçüğünü veriyorum (3SA, deklaran ♦A çekti, bende ♦K9: Papaz değil 9). Sistem masalarında robotlar da artık uygulamadaki kadar uzun düşünüyor.', en: 'When an opponent has already won the trick beyond my reach, I follow with my lowest card, not an honour.' },
  { v: 387, tr: 'Rakibin zayıf ikili açışına (ör. 2♥) karşı 15+ puanla, onların renginde üç kâğıdım olsa da takeout kontra veriyorum; dengeli ve durdurucuyla 2SA diyorum (Board 512: ♠AJ ♥J82 ♦AQ73 ♣AT65 ile pas değil kontra, ortak 4♠ der).', en: 'Over their weak two I double for takeout with 15+ even with three of their suit, and bid 2NT with 15-18 balanced and a stopper.' },
  { v: 380, tr: 'Konvansiyon çalışan her oyuncunun masasında da bütün elleri görüyorum (deklarede ortağın gerçek eli, oyunda dört el).', en: 'I also see every hand at the table of any player practising conventions.' },
  { v: 379, tr: 'Servet açınca (Ayarlar → Robotlar tüm elleri görsün) bütün elleri görüyorum: deklarede ortağımın gerçek elini, kart oyununda ve defansta dört eli (double dummy en iyi kart). Rakip robotlar için de geçerli.', en: 'With Servet\'s switch on I see every hand: partner\'s real hand in the bidding, all four in the play and defence (the double-dummy best card). The opponents too.' },
];
// the notes no longer pop up (Servet's wish): Admin → What the robots learned lists them all, newest first
function showLearned() {
  const L = ROBOT_LEARNED.slice().sort((a, b) => b.v - a.v);
  openOv('learned', `<h2>🤖 ${T('What the robots learned')}</h2><div class="learnlist">${L.map(x => `<div class="cvreq"><small>v${x.v}</small><div class="cvb">${esc(SET.lang === 'tr' || !x.en ? x.tr : x.en)}</div></div>`).join('')}</div><div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
/* opponent robots by level (only when you play alone with robots): a beginner looks less far ahead and sometimes plays a careless card */
function robotCard(g, t) {
  const lv = SET.robotLvl || 'expert';
  if (lv === 'expert' || online() || G.tour || G.tprac || sideOf(t) === sideOf(U())) return E.aiPlay(g, t);
  if (lv === 'mid') return E.aiPlay(g, t, { budget: 250, maxSamples: 12, ddTricks: 6 });
  const leg = E.legalFor(g, t);
  return Math.random() < 0.25 ? leg[Math.floor(Math.random() * leg.length)] : E.aiPlay(g, t, { budget: 40, maxSamples: 3, ddTricks: 2 });
}
/* robots' cards: an expert robot looks at every card with double-dummy samples from the first trick on, which takes up
   to a second or two, so it is worked out in a background worker (the page stays smooth); without a worker, at once */
// at least 40 deals for every card: fewer leave close choices to chance (seen on real boards: 20 deals swung the defence
// between the right and the wrong suit)
const BOT_OPT = { budget: 2500, maxSamples: 150, ddTricks: 12, ddDecl: 13, evLim: 1500000, minSamples: 40, cap: 6000,
  lead: { budget: 4000, maxSamples: 100, evLim: 3000000, minSamples: 40, cap: 8000 } };   // both sides look ahead from the first trick (the defence after the opening lead, which is chosen by simulation)
const Bot = {
  w: null, n: 0, wait: null, SKIP: {},
  ask(g, seat, opt) {
    if (this.w && this.stale && !this.wait) { this.w.terminate(); this.w = null; this.stale = false; }   // made before the fast solver was in
    // still thinking about an older position (left after an Undo): that thinking is stopped, else the new position waited
    // behind it, and its answer never reached anyone (whoever waited on it waited for good)
    if (this.wait) { const f = this.wait.f; this.wait = null; if (this.w) { this.w.terminate(); this.w = null; this.stale = false; } f(Bot.SKIP); }
    if (!this.w) { this.w = Field.mk(); if (this.w) { this.w.onmessage = e => { const d = e.data || {}; if (d.type === 'engine') Bot.dds = d.dds; if (this.wait && d.id === this.wait.id) { const f = this.wait.f; this.wait = null; f(d.type === 'card' ? d.c : null); } }; this.w.onerror = () => { this.w = null; if (this.wait) { const f = this.wait.f; this.wait = null; f(null); } }; } }
    if (!this.w) return Promise.resolve(E.aiPlay(g, seat, opt));
    const id = ++this.n;
    return new Promise(res => {
      this.wait = { id, f: res };
      this.w.postMessage({ type: 'card', id, g, seat, opt });   // the play state is plain data: it goes to the worker as is
      // no time limit: the robot thinks as long as it needs (never its plain rules); only if the worker fails does the
      // same thinking run here instead
    }).then(c => c === Bot.SKIP ? null : c != null && E.legalFor(g, seat).includes(c) ? c : E.aiPlay(g, seat, opt));
  },
};
function robotCardAsync(g, t) {
  // one answer per position (the robot's turn can be looked at more than once while it thinks)
  // the cards played so far are part of the key: after a take-back (undo) the same count of cards can be a new position,
  // and the old answer (a card that may not be playable now) stood the table still (the user, 2026-12-28)
  const key = G.id + ':' + JSON.stringify(g.history) + ':' + JSON.stringify(g.trick) + ':' + t;
  if (Bot.key === key) return Bot.p;
  Bot.key = key;
  let p = Promise.resolve().then(() => robotCardFor(g, t));
  /* at a tournament table every phone waits for this card: an answer that never comes (the thinker stuck on a board's
     opening lead, 2026-12-26 test) stood the table still for good — the table's 6-second nudge kept restarting the
     30-second watchdog. There the robot thinks 12 s at most, then plays by its plain rules. */
  if (G && G.ct) p = Promise.race([p, new Promise(r => setTimeout(() => r(null), 12e3))]).then(c => {
    if (c != null) return c;
    if (Bot.w && Bot.wait) { Bot.w.terminate(); Bot.w = null; Bot.wait = null; }
    return robotCard(g, t);
  });
  p.catch(() => { if (Bot.p === p) Bot.key = null; });   // failed: worked out again next time
  return Bot.p = p;
}
async function robotCardFor(g, t) {
  const lv = SET.robotLvl || 'expert';
  if (G.pz && !g.history.length && !g.trick.length && G.pz.lead != null && g.hands[t].includes(G.pz.lead)) return G.pz.lead;   // the problem's lead
  if (G.watch || G.pz) return Bot.ask(g, t, { ...BOT_OPT, open: true });   // a deal given to the robots, or the puzzle's defence: played with every hand open
  if (lv === 'expert' || online() || G.tour || G.tprac || sideOf(t) === sideOf(U())) return Bot.ask(g, t, BOT_OPT);
  return robotCard(g, t);
}
/* ---- the robots' tables (🤖 Robot table — live): six tables, one per system, where four robots with made-up names
   play each other all day, each of the system's conventions in turn (.github/robots/robots.js plays the boards ahead of
   time, each with its start time, on the robots-data branch); every watcher sees each call and card at its time, so
   all see the same moment. A player can take a robot's seat: the next boards with those robots, on their device ---- */
const RT_URL = 'https://raw.githubusercontent.com/Servetsvm/bridge/robots-data/';
const RT_KEYS = ['sayc', 'twoone', 'acol', 'svensk', 'sef', 'precision', 'polish'];
const RT = { all: {}, data: null, cur: 'sayc', at: 0, busy: null, tab: 'live', sel: null, view: null, timer: null };
const rtSysName = k => T(RT_SYS[k] || k);   // a system's name in the player's language
const RT_SYS = { twoone: '2/1 Game Force', sayc: 'SAYC', acol: 'Acol', svensk: 'Svensk', sef: 'French Standard', precision: 'Precision Club', polish: 'Polish Club' };
const rtGet = f => fetch(RT_URL + f + '?t=' + Math.floor(Date.now() / 120e3), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
function rtLoad(force) {
  if (RT.busy) return RT.busy;
  if (!force && RT.at && Date.now() - RT.at < 60 * 60e3) return Promise.resolve(RT.data);
  return RT.busy = Promise.all(RT_KEYS.map(k => rtGet('live-' + k + '.json'))).then(L => {
    L.forEach((d, i) => { if (d && d.boards) RT.all[RT_KEYS[i]] = d; });
    RT.data = RT.all[RT.cur] || null; RT.at = Date.now(); return RT.data;
  }).finally(() => { RT.busy = null; });
}
function rtPick(k) { RT.cur = k; RT.data = RT.all[k] || null; RT.sel = null; RT.view = null; }
const rtConv = b => b.conv ? pracName(b.conv) : T('The system itself');
const rtPair = i => { const p = RT.data && RT.data.league && RT.data.league.pairs[i]; return p ? p.n.join(' & ') : ''; };
// the league as it stands after the last board played (the file has the boards still to come too)
const rtLast = D => { const t = Date.now(); let b = null; for (const x of (D && D.boards) || []) if (x.t1 <= t && x.rt) b = x; return b; };
const rtR = (D, i) => { const b = rtLast(D); if (b) return { r: b.rt[i], b: b.pb[i] }; const p = D && D.league && D.league.pairs[i]; return p ? { r: p.r, b: p.b } : null; };
const rtRating = i => { const p = rtR(RT.data, i); return p ? Math.round(p.r) : ''; };
function rtCur(t, D) {
  const B = ((D || RT.data) && (D || RT.data).boards) || [];
  const b = B.find(x => x.t0 <= t && t < x.t1); if (b) return { b };
  const w = B.find(x => x.t0 > t); return w ? { wait: w } : null;
}
// who played each card (the leader and the trick winners worked out once)
function rtSeq(b) {
  if (b._seq) return b._seq;
  const trump = b.c[1] < 4 ? b.c[1] : -1, out = []; let lead = b.lead;
  for (let i = 0; i < b.p.length; i += 4) {
    const tr = b.p.slice(i, i + 4).map((c, j) => ({ s: (lead + j) % 4, c }));
    out.push(...tr); if (tr.length === 4) lead = E.trickWinner(tr, trump);
  }
  return b._seq = out;
}
// where the board is at time t: the calls made, the cards played, the trick on the table, the tricks won
function rtPos(b, t) {
  const tm = RT.data.tm, calls = Math.max(0, Math.min(b.a.length, Math.floor((t - b.t0) / tm.call) + 1));
  const A = b.t0 + tm.call * b.a.length, seq = rtSeq(b);
  let m = 0, at = 0;
  if (t >= A) { let tc = A + tm.lead; while (m < seq.length && t >= tc) { at = tc; m++; tc += tm.card + (m % 4 === 0 ? tm.trick : 0); } }
  const full = m && m % 4 === 0 && t < at + tm.trick;
  const trick = full ? seq.slice(m - 4, m) : seq.slice(m - (m % 4), m);
  const won = [0, 0], trump = b.c[1] < 4 ? b.c[1] : -1;
  for (let i = 0; i + 4 <= m; i += 4) won[sideOf(E.trickWinner(seq.slice(i, i + 4), trump))]++;
  const done = m === seq.length && t >= at + tm.trick;
  return { calls, m, trick, won, done, seq };
}
const rtCon = c => c ? conKey({ level: c[0], strain: c[1], dbl: c[2], decl: c[3] }) : T('Pass');
function rtAuction(b, n, sel) {
  const cols = [3, 0, 1, 2];
  let o = '<table><thead><tr>' + cols.map(s => `<th class="${vulOf(b.bn, s) ? 'v' : ''}">${SEAT[s]}</th>`).join('') + '</tr></thead><tbody><tr>';
  let col = cols.indexOf(b.dealer); for (let i = 0; i < col; i++) o += '<td></td>';
  b.a.slice(0, n).forEach(([s, call, , cv], i) => { o += `<td><button class="c${i === sel ? ' sel' : ''}${cv ? ' cvb' : ''}" data-rti="${i}">${callHtml(call)}</button></td>`; if (++col === 4 && i < n - 1) { o += '</tr><tr>'; col = 0; } });
  return o + '</tr></tbody></table>';
}
function rtExpl(b, i) {
  const e = b.a[i]; if (!e) return T('Tap any call to see what it means.');
  const ci = e[3] ? E.convInfo(e[3]) : null;
  return `<b>${SEAT[e[0]]}: ${callHtml(e[1])}</b> — ${symText(bidTxt(e[2] || 'Pass'))}${ci ? `<div class="cv"><span>${ci.n}</span>${symText(ci.d)}</div>` : ''}`;
}
// the robot in a seat: North-South the first pair (North its first name), East-West the second
const rtName = (s, D) => { const P = ((D || RT.data).league || {}).pairs || [], n = (P[sideOf(s)] || { n: ['', ''] }).n; return n[s < 2 ? 0 : 1]; };
// the four hands (the cards still held) round the trick on the table; live: a seat to take (🪑)
function rtTable(b, P, live) {
  const gone = new Set(P.seq.slice(0, P.m).map(x => x.c)), pos = { 0: 'n', 1: 'e', 2: 's', 3: 'w' };
  const hand = s => `<div class="h ${pos[s]}"><b>${SEAT[s]} · ${esc(rtName(s))}${live ? ` <button class="btn mini-btn rtsit" data-rtsit="${s}" title="${T('Take this seat')}">🪑</button>` : ''}</b>${ORDER.map(su => suitLine(b.d[s].filter(c => !gone.has(c)), su)).join('<br>')}</div>`;
  // the auction (until the opening lead): each robot's last call in the middle, in front of its hand (the newest marked)
  const bidding = live && P.calls && !P.m, calls = bidding ? b.a.slice(0, P.calls) : [];
  const tr = [0, 1, 2, 3].map(s => {
    if (bidding) { const i = calls.map(e => e[0]).lastIndexOf(s); return `<span class="rt${pos[s]} rtbid${i === calls.length - 1 ? ' new' : ''}">${i >= 0 ? callHtml(calls[i][1]) : ''}</span>`; }
    const x = P.trick.find(y => y.s === s); return `<span class="rt${pos[s]}">${x ? RTXT[R(x.c)] + symHtml(S(x.c)) : ''}</span>`;
  }).join('');
  return `<div class="deal rtdeal">${[0, 1, 2, 3].map(hand).join('')}<div class="rttrick">${tr}</div></div>`;
}
function rtLive() {
  if (!RT.data) return `<div class="muted">${T('The robots will be back soon.')}</div>`;
  const t = Date.now(), x = rtCur(t);
  if (!x) return `<div class="muted">${T('The robots will be back soon.')}</div>`;
  if (x.wait) return `<div class="muted">⏳ ${T('The next board starts in {0} s', Math.ceil((x.wait.t0 - t) / 1000))}</div>`;
  const b = x.b, P = rtPos(b, t), aucDone = P.calls >= b.a.length;
  const sel = RT.sel != null && RT.sel < P.calls ? RT.sel : P.calls - 1;
  const res = P.done ? `<div class="okmsg">${rtCon(b.c)} · ${T('{0} tricks', b.tr)} · NS <b>${fmtSigned(b.sc)}</b><br>${T('Best contract (double dummy)')}: ${b.pc ? rtCon(b.pc) : T('Pass')} ${fmtSigned(b.par)} · <b>${fmtSigned(b.imp)} IMP</b></div>` : '';
  return `<div class="rthd"><b>${esc(rtSysName(b.sys))} · ${esc(rtConv(b))}</b><small>${T('Board {0} of {1}', b.k, b.of)}</small></div>
    <div class="rtpairs"><span>NS: ${esc(rtPair(b.ns))} <small>${rtRating(b.ns)}</small></span><span>EW: ${esc(rtPair(b.ew))} <small>${rtRating(b.ew)}</small></span></div>
    ${aucDone ? `<div class="rtcon">${T('Contract')} <b>${rtCon(b.c)}</b> · NS ${P.won[0]} – EW ${P.won[1]}</div>` : ''}
    ${rtTable(b, P, true)}${res}
    <div class="auction">${rtAuction(b, P.calls, sel)}</div><div class="expl">${rtExpl(b, sel)}</div>
    <div class="row2"><button class="btn gold" data-rtwatch="1">🃏 ${T('Watch on the table')}</button></div>`;
}
function rtBoards() {
  const t = Date.now(), B = ((RT.data && RT.data.boards) || []).filter(b => b.t1 <= t).reverse();
  if (RT.view != null) {
    const b = B.find(x => x.n === RT.view); if (b) { const sel = RT.sel != null ? RT.sel : b.a.length - 1;
      return `<div class="row2"><button class="btn mini-btn" data-rtb="-1">← ${T('Boards')}</button></div><div class="rthd"><b>${esc(rtSysName(b.sys))} · ${esc(rtConv(b))}</b><small>${T('Board {0} of {1}', b.k, b.of)}</small></div>
        ${rtTable(b, { seq: [], m: 0, trick: [] })}<div class="auction">${rtAuction(b, b.a.length, sel)}</div><div class="expl">${rtExpl(b, sel)}</div>
        <div class="okmsg">${rtCon(b.c)} · ${T('{0} tricks', b.tr)} · NS <b>${fmtSigned(b.sc)}</b> · ${T('Best contract (double dummy)')}: ${b.pc ? rtCon(b.pc) : T('Pass')} ${fmtSigned(b.par)} · <b>${fmtSigned(b.imp)} IMP</b></div>`; }
  }
  return B.length ? B.map(b => `<button class="rtrow" data-rtb="${b.n}"><b>${esc(rtConv(b))}</b> <small>${b.k}/${b.of}</small><span>${rtCon(b.c)} · ${T('{0} tricks', b.tr)} · NS ${fmtSigned(b.sc)} · ${fmtSigned(b.imp)} IMP</span></button>`).join('') : `<div class="muted">${T('No boards yet.')}</div>`;
}
// the league of all six tables: the pairs, the systems, the conventions (of the table on view)
function rtLeague() {
  const T6 = RT_KEYS.filter(k => RT.all[k] && RT.all[k].league);
  if (!T6.length) return `<div class="muted">${T('No boards yet.')}</div>`;
  const pairs = T6.flatMap(k => RT.all[k].league.pairs.map((p, i) => ({ ...p, ...(rtR(RT.all[k], i) || {}), k })));
  const pr = pairs.sort((a, b) => b.r - a.r).map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.n.join(' & '))}<br><small>${esc(RT_SYS[p.k])}</small></td><td><b>${Math.round(p.r)}</b></td><td>${p.b}</td></tr>`).join('');
  const row = (n, x) => `<tr><td>${esc(n)}</td><td>${x.b}</td><td>${(x.abs / x.b).toFixed(1)}</td><td>${Math.round(100 * x.hit / x.b)}%</td></tr>`;
  const sy = T6.map(k => { const b = rtLast(RT.all[k]); return [k, b && b.sy ? b.sy : RT.all[k].league.sys[k]]; }).filter(([, x]) => x && x.b).sort((a, b) => a[1].abs / a[1].b - b[1].abs / b[1].b).map(([k, x]) => row(RT_SYS[k] || k, x)).join('');
  const L = RT.data && RT.data.league;
  const cv = L ? Object.entries(L.conv).filter(([k, x]) => x.b && k !== '-').sort((a, b) => b[1].b - a[1].b).slice(0, 30).map(([k, x]) => row(pracName(k), x)).join('') : '';
  const head = `<tr><th></th><th>${T('Boards')}</th><th>${T('IMPs from the best')}</th><th>${T('Best reached')}</th></tr>`;
  return `<h3>🏆 ${T('Robot league')}</h3><div class="muted">${T('A pair\'s rating moves with its IMPs against the double-dummy best contract.')}</div>
    <table class="rttab"><tr><th>#</th><th></th><th>${T('Rating')}</th><th>${T('Boards')}</th></tr>${pr}</table>
    <h3>${T('Systems')}</h3><div class="muted">${T('How close the robots come to the best contract with each system (fewer IMPs is better).')}</div><table class="rttab">${head}${sy}</table>
    ${cv ? `<h3>${T('Conventions')} · ${esc(RT_SYS[RT.cur])}</h3><table class="rttab">${head}${cv}</table>` : ''}`;
}
function rtBody() {
  if (!RT.at) return `<div class="muted">⏳ ${T('Loading…')}</div>`;
  const tab = (k, l) => `<button class="${RT.tab === k ? 'on' : ''}" data-rtt="${k}">${l}</button>`;
  const tables = `<div class="rtchips">${RT_KEYS.map(k => `<button class="rtchip${RT.cur === k ? ' on' : ''}" data-rtk="${k}">${esc(rtSysName(k))}</button>`).join('')}</div>`;
  return `${tables}<div class="seg rtseg">${tab('live', '🔴 ' + T('Live'))}${tab('boards', T('Boards'))}${tab('league', T('League'))}</div>
    ${RT.tab === 'live' ? rtLive() : RT.tab === 'boards' ? rtBoards() : rtLeague()}`;
}
function rtDraw() { const el = $('rtBody'); if (!el) return; const h = rtBody(); if (el.innerHTML !== h) el.innerHTML = h; }
function rtOpen(k) {
  RT.tab = 'live'; rtPick(k || RT.cur);
  openOv('rt', `<h2>🤖 ${T('System table')}</h2><div id="rtBody">${rtBody()}</div><div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
  rtLoad().then(() => { rtPick(RT.cur); rtDraw(); });
  if (RT.timer) clearInterval(RT.timer);
  RT.timer = setInterval(() => {
    if (ui.overlay !== 'rt') { clearInterval(RT.timer); RT.timer = null; return; }
    // the boards ahead running short: read the files again (they are written every two hours)
    const B = (RT.data && RT.data.boards) || [], last = B.length ? B[B.length - 1].t1 : 0;
    if (RT.at && last - Date.now() < 40 * 60e3 && Date.now() - RT.at > 5 * 60e3) rtLoad(true).then(() => { RT.data = RT.all[RT.cur] || null; });
    if (RT.tab === 'live') { const x = rtCur(Date.now()); if (x && x.b && RT.sel != null && x.b.n !== RT.lastN) RT.sel = null; RT.lastN = x && x.b ? x.b.n : null; rtDraw(); }
  }, 500);
}
// the double-dummy table of a board: the tricks each declarer takes in each strain (a game or more marked)
function rtDdHtml(b) { return b.dd ? ddTabHtml(b.dd) : ''; }
function ddTabHtml(dd) {
  const b = { dd };
  const st = [4, 3, 2, 1, 0], gm = (t, s) => t - 6 >= (s === 4 ? 3 : s >= 2 ? 4 : 5);
  return `<table class="rtdd"><tr><th>🎯</th>${st.map(s => `<th>${symHtml(s)}</th>`).join('')}</tr>${[0, 2, 1, 3].map(d => `<tr><th>${SEAT[d]}</th>${st.map(s => { const t = b.dd[d][s]; return `<td class="${t >= 7 ? (gm(t, s) ? 'gm' : 'ok') : ''}">${t >= 7 ? t - 6 : '–'}</td>`; }).join('')}</tr>`).join('')}</table>`;
}
// a system table's board over, in the middle of the table: the result, the double-dummy table, watch again / continue
function rtDoneHtml(b) {
  return `<div class="rtdone"><div class="rtres">${rtCon(b.c)} · ${T('{0} tricks', b.tr)} · NS <b>${fmtSigned(b.sc)}</b><small>${T('Best contract (double dummy)')}: ${b.pc ? rtCon(b.pc) : T('Pass')} (${fmtSigned(b.imp)} IMP)</small></div>${rtDdHtml(b)}<div class="row2 rtend"><button class="btn" id="bRtAgain">🔁 ${T('Watch again')}</button><button class="btn gold" id="bRtNext">▶ ${T('Continue')}</button></div></div>`;
}
// the system table on the game's own table: the board as it stands at time t (every hand open; the robots act, not us)
function rtGameOf(b, t) {
  const P = rtPos(b, t), c = { level: b.c[0], strain: b.c[1], dbl: b.c[2], decl: b.c[3] };
  const auction = b.a.slice(0, P.calls).map(([seat, call, tx, cv]) => ({ seat, call, m: { t: tx, cv } }));
  const cards = [0, 1].map(() => ({ conv: { ...E.sysOf(b.sys).conv }, agg: 0, sys: b.sys }));
  const bidding = P.calls < b.a.length;
  let play = null;
  if (!bidding) {
    play = E.newPlayState(b.d, c, auction, cards);
    const keepLast = P.trick.length === 4;   // a full trick stays on the table a moment before it is gathered
    for (let i = 0; i < P.m; i++) { const x = P.seq[i]; E.applyCard(play, x.s, x.c); if (play.trick.length === 4 && !(keepLast && i === P.m - 1)) E.collect(play); }
  }
  return { id: 'rt-' + b.sys + '-' + b.n, board: b.bn, dealer: b.dealer, deal: b.d, auction, phase: bidding ? 'bid' : 'play', play, result: null, claimed: false, field: null, tour: null, cards, watch: true, rtv: { k: b.sys, b, done: P.done } };
}
// the robots' tables are played only while someone looks at them: a tap tells the robots (at most every 20 minutes)
function rtWant(k) {
  try { const at = (SET.rtw || {})[k] || 0; if (!k || Date.now() - at < 20 * 60e3 || typeof Net === 'undefined' || !Net.Cloud) return;
    Net.Cloud.put('rtw/' + k, Date.now()).then(() => { SET.rtw = { ...(SET.rtw || {}), [k]: Date.now() }; Store.saveSettings(SET); }).catch(() => {}); } catch (e) {}
}
function rtWatch(k) {
  if (online()) { flash(T('Online') + ' ●', 1500); return; }
  if (k) rtPick(k);
  rtWant(RT.cur);
  rtLoad().then(() => {
    rtPick(RT.cur);
    const now = Date.now(), x = rtCur(now); if (!x) { flash(T('Nobody was at this table, so the robots stopped. They start again within an hour.'), 4500); return; }
    // an unfinished board of your own is kept (Play offline carries on with it)
    if (G && !G.rtv && (G.phase === 'bid' || G.phase === 'play')) ui.saved = G;
    clearTimeout(timer); closeOv();
    // the board on the table now, from where it is (the next one: from its start)
    rtShow(x.b || x.wait, x.b ? 0 : now - x.wait.t0);
    clearInterval(RT.wt);
    RT.wt = setInterval(() => {
      if (!G || !G.rtv) { clearInterval(RT.wt); RT.wt = null; return; }
      const B = (RT.all[G.rtv.k] || {}).boards || [], last = B.length ? B[B.length - 1].t1 : 0;
      if (RT.at && last - Date.now() < 40 * 60e3 && Date.now() - RT.at > 5 * 60e3) rtLoad(true).then(() => { RT.data = RT.all[RT.cur] || null; });
      const b = RT.pb, t = Date.now() - RT.off, P = rtPos(b, t);
      const key = b.sys + b.n + ':' + P.calls + ':' + P.m + ':' + P.trick.length + ':' + (P.done ? 1 : 0);
      if (key === RT.wkey) return; RT.wkey = key;   // a finished board stays until Continue
      G = rtGameOf(b, t); if (!ui.overlay) render();
    }, 300);
  });
}
// watch board b, its clock off ms behind the real one
function rtShow(b, off) { RT.pb = b; RT.off = off; RT.wkey = null; G = rtGameOf(b, Date.now() - off); render(); }
// 🔁 the same board again from its start; ▶ the table's next board, from its start
function rtAgain() { if (G && G.rtv) rtShow(RT.pb, Date.now() - RT.pb.t0); }
function rtNext() {
  if (!G || !G.rtv) return;
  const find = () => ((RT.all[G.rtv.k] || {}).boards || []).find(x => x.n > RT.pb.n);
  const go = n => { if (n) rtShow(n, Date.now() - n.t0); else flash(T('The robots will be back soon.'), 2500); };
  const n = find(); if (n) go(n); else rtLoad(true).then(() => go(find()));
}
// a player takes a robot's seat: the next boards at their own table with these robots (their names) in the other
// seats; the robots (the partner too) play the player's own system and conventions, not the table's
function rtSit(s) {
  const x = rtCur(Date.now()), b = x && (x.b || x.wait); if (!b) return;
  const mine = (RT_SYS[SET.sys] || SET.sys) + (pracList()[0] ? ' · ' + pracName(pracList()[0]) : '');
  askYes(T('Take {0}\'s seat? You play the next boards as {1} with these robots. Your robot partner plays your own system and conventions ({2}).', rtName(s), SEAT[s], mine), () => {
    SET.rtNames = { sys: SET.sys, n: [0, 1, 2, 3].map(q => rtName(q)) };
    SET.seat = s;
    Store.saveSettings(SET); save();
    closeOv(); ui.saved = null; Net.st.soloPub = true; resume();
  });
}
// 🌐 Online under a system's button: first your own convention card (the robots, your partner too, play it), then a seat
// at that system's table, which the robots play all the time
// the players at a board in this system who let others join: join one of them (their robots fill the other seats)
// a table of this system with four people at it (the next player opens a new one)
function rtFullHere(k) { try { const me = String(myNm() || '').toLowerCase(); return (Net.st.tables || []).some(t => !t.priv && ((t.prof || {}).sys || 'twoone') === k && String(t.host || '').toLowerCase() !== me && [0, 1, 2, 3].every(x => (t.names || {})[x])); } catch (e) { return false; } }
function rtOthers(k) {
  if (typeof Net === 'undefined') return '';
  const me = String(myNm() || '').toLowerCase();
  const L = (Net.st.tables || []).filter(t => !t.priv && !t.busy && t.k && !t.champ && ((t.prof || {}).sys || 'twoone') === k && String(t.host || '').toLowerCase() !== me);
  const full = t => [0, 1, 2, 3].every(x => (t.names || {})[x]);
  return L.length ? `<div class="grp"><span>👥 ${T('Players at this system now')}</span>${L.map(t => full(t) ? `<div class="row2"><b>🔒 ${esc(t.host)} · ${T('Full')}</b><button class="btn" data-jw="${t.k}">👁 ${T('Watch')}</button></div>` : `<div class="row2"><b>${esc(t.host)}</b><button class="btn gold" data-jsit="${t.k}">🪑 ${T('Sit down')}</button></div>`).join('')}</div>` : '';
}
function rtOnline(k) {
  if (online()) { flash(T('Online') + ' ●', 1500); return; }
  if (k) { ui.rtOn = k; if (!sysIs(k)) { setSys(k); Store.saveSettings(SET); save(); } }   // the system tapped is the card's base system (it can be changed here)
  // no convention card here (it is on the home page: My convention card): straight to the table, unless other players are at this system
  // straight to the table (other players' tables are under Open tables)
  rtOnSit(2); return;
  const others = rtOthers(ui.rtOn);
  openOv('rton', `<h2>🌐 ${T('Online')} · ${esc(rtSysName(ui.rtOn))}</h2>
    ${others}
    <div class="row2"><button class="btn gold" data-rtonsit="2">🪑 ${rtFullHere(ui.rtOn) ? T('Open a new table') : T('Sit down')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// a seat taken: the boards start now, with robots in the other seats (they play this player's card); the table is open to others
function rtOnSit(s) {
  SET.rtNames = null; SET.seat = s; Store.saveSettings(SET); save();
  closeOv(); ui.saved = null; Net.st.soloPub = true; resume();
  setTimeout(() => { try { Net.Cloud.beat(); } catch (e) {} }, 1500);   // the others see the table now, not in a minute
}
// 🪑 Sit down on the system table's bar: the four seats with their robots' names
function rtSitPick() {
  const x = rtCur(Date.now()), b = x && (x.b || x.wait); if (!b) return;
  openOv('rtsit', `<h2>🪑 ${T('Sit down')} · ${esc(rtSysName(b.sys))}</h2>
    <div class="muted">${T('Choose a seat: you play the next boards in it with these robots.')} ${T('Your robot partner plays your own system and conventions.')}</div>
    <div class="rtseats">${[2, 3, 0, 1].map(s => `<button class="btn gold" data-rtsit="${s}">${SEAT[s]}<small>${esc(rtName(s))}</small></button>`).join('')}</div>
    <div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// the home page's card: the six tables (their systems' names)
// the systems' short names, for a phone (the whole name stays in the tooltip)
const RT_SHORT = { sayc: 'SAYC', twoone: '2/1', acol: 'Acol', sef: 'SEF', precision: 'Precision', polish: 'Polish' };
function rtCardHtml() { return ''; }   // (a wide screen too: the one 🌐 Online button is with the other tiles, as on a phone)
// one big 🌐 Online button: a tap sits you at the table of your own card's system (the robots play your card; it is changed in My convention card)
function rtOnlineBtn() {
  const k = RT_KEYS.find(x => sysIs(x)) || 'twoone';
  // 🌐 Bridge Online on the database (the user, 2026-12-27): the big button sits you down, 🃏 System beside it, and who is playing under them;
  // a club's continuous tournament (Alanya Online) is on the club's page only, not here (the user, 2026-12-27)
  if (typeof boHomeHtml === 'function') return `<div class="h2ocol" id="hOnline">${boHomeHtml()}</div>`;
  return `<button class="h2tile h2online" id="hOnline" type="button" data-rtk="${k}" data-rtopen="1"><span class="h2ti" aria-hidden="true">🌐</span><span class="h2ot"><b>${T('Bridge Online')}</b><small>🃏 ${T('System card')} · ${esc(RT_SHORT[k] || rtSysName(k))}</small></span></button>`;
}
// the robots' tables (about 2 MB) are fetched only where their card is shown (a wide screen): a phone hides it,
// and its system buttons fetch them when tapped
// the card needs none of the tables' files: drawn at once; a table's file comes when its button is tapped
setTimeout(() => { const el = $('hRobot'); if (el) { el.innerHTML = rtCardHtml(); if (!el.innerHTML) el.style.display = 'none'; } }, 300);
/* Settings: can the app open without internet (on a plane)? Every file it needs to start is in the phone's offline copy */
function showSettings() {
  setTimeout(pushStateShow, 0);
  if (typeof Net !== 'undefined' && SET.notify !== false) setTimeout(() => pushSetup(true), 50);   // looked at again each time Settings opens
  const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const convs = E.CONVS.map(c => `<label class="cvrow"><input type="checkbox" data-conv="${c.k}" ${SET.conv[c.k] ? 'checked' : ''}><span><b>${c.n}</b>${E.convOff(c.k).length ? `<em class="xo">${T('replaces')} ${E.convOff(c.k).map(k => E.CONVS.find(y => y.k === k).n).join(', ')}</em>` : ''}<small>${symText(c.d)}</small></span></label>`).join('');
  openOv('set', `<h2>${T('Settings')}</h2>
   <button class="btn gold guide" id="bHelp2">📘 ${T('User guide')}</button>
   <div class="row2 setx"><button class="btn" id="bRes">🕘 ${T('Results')}</button><button class="btn hwab" id="bShareApp"><svg viewBox="0 0 24 24" width="20" height="20" style="vertical-align:-4px" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.3z"/></svg> ${T('Send the app')}</button></div>
   ${/Windows/.test(navigator.userAgent) && !isStandalone() ? `<button class="btn mstore" id="bStore">🪟 ${T('Get it from Microsoft Store')}</button>` : ''}
   <div class="grp"><span>🌐 ${T('Language')}</span><select id="sLang" class="sel" aria-label="${T('Language')}">${LANGS.map(([v, l]) => `<option value="${v}" ${SET.lang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
   <div class="grp"><span>🃏 ${T('Play a specific deal')}</span><button class="btn" id="sDeal">${T('Enter a deal (from a photo or a hand record)')}</button><div class="muted">${T('A PBN or LIN file, a hand record or a photo. A deal you enter is practice, not scored.')}</div></div>
   <div class="grp"><span>${T('Sound and buzz when it is your turn')}</span>${seg('alert', [['online', T('At online tables')], ['always', T('Always')], ['off', T('Off')]], SET.alert || 'online')}</div>
   <div class="grp"><span>${T('Notifications when the app is in the background')}</span>${seg('notify', [[1, T('On')], [0, T('Off')]], SET.notify !== false ? 1 : 0)}<div class="muted">${T('Join requests, messages and invitations — in the background, and messages from the administrator even when the app is closed.')}</div><div class="pushst" id="pushSt"></div></div>
   <div class="grp"><span>${T('Table sounds')}</span>${seg('sfx', [[1, T('On')], [0, T('Off')]], SET.sfx ? 1 : 0)}</div>
   <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button>${typeof Net !== 'undefined' && Net.isAdmin() ? `<button class="btn" id="sReset">${T('Delete score history')}</button>` : ''}</div>
   <div class="row2"><button class="btn" id="sLogout">🚪 ${T('Log out')} (${esc(myNm())})</button></div>
   <div class="muted ver">v${APP_V} · ${innerWidth}×${innerHeight} · ×${Math.round(devicePixelRatio * 100) / 100} · 🤖 ${Bot.dds ? 'DDS' : Bot.dds === false || typeof ddsFactory !== 'function' ? 'JS' : 'DDS…'}</div>`);
}
/* ---- user guide in three languages: open it, or download it to read offline ---- */
function showHelp() {
  const base = /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname) ? "" : "https://servetsvm.github.io/bridge/";
  const row = (file, name, flag) => `<div class="helprow"><span>${flag} <b>${name}</b></span><a class="btn" href="${base}${file}" target="_blank" rel="noopener">${T('Open')}</a><a class="btn gold" href="${base}${file}" download="${file.replace(".html", "")}-bridge-table.html">${T('Download')}</a></div>`;
  openOv("help", `<h2 class="helphd">${T('User guide')}<button class="btn mini-btn hclosex" id="oClose">${T('Close')}</button></h2>
   <div class="muted">${T('Explains every button and every option in Settings, the convention card, reading a deal from a photo, and syncing your phone and PC. Download it to keep it on your device and read it offline.')}</div>
   ${[["en", "guide-en.html", "English", "🇬🇧"], ["tr", "guide.html", "Türkçe", "🇹🇷"], ["no", "guide-no.html", "Norsk", "🇳🇴"], ["es", "guide-es.html", "Español", "🇪🇸"], ["fr", "guide-fr.html", "Français", "🇫🇷"], ["it", "guide-it.html", "Italiano", "🇮🇹"], ["de", "guide-de.html", "Deutsch", "🇩🇪"], ["ru", "guide-ru.html", "Русский", "🇷🇺"], ["pl", "guide-pl.html", "Polski", "🇵🇱"], ["zh", "guide-zh.html", "中文", "🇨🇳"]].sort((a, b) => (b[0] === SET.lang) - (a[0] === SET.lang)).map(([, f, n, fl]) => row(f, n, fl)).join("")}
   <div class="helprow"><span>🔒 <b>${T('Privacy')}</b></span><a class="btn" href="${privacyUrl()}" target="_blank" rel="noopener">${T('Open')}</a></div>`);
}
/* ---- entering a deal (hand record, PBN, or the code Claude reads from a photo) ---- */
const RANKS = { A: 12, K: 11, Q: 10, J: 9, T: 8, '9': 7, '8': 6, '7': 5, '6': 4, '5': 3, '4': 2, '3': 1, '2': 0 };
/* "AKQ2.K73.J5.T942" (spades.hearts.diamonds.clubs) or "S AKQ2 H K73 D J5 C T942" / "♠AKQ2 ♥K73 …" */
function parseHand(txt) {
  txt = String(txt || '').toUpperCase().replace(/10/g, 'T').trim();
  if (!txt) return null;
  const out = [], put = (s, str) => { for (const ch of str.replace(/[^AKQJT2-9]/g, '')) out.push(s * 13 + RANKS[ch]); };
  if (txt.includes('.')) { const parts = txt.split('.'); if (parts.length !== 4) throw new Error(T('Use four groups separated by dots: spades.hearts.diamonds.clubs')); [3, 2, 1, 0].forEach((s, i) => put(s, parts[i])); }
  else {
    const map = { S: 3, '♠': 3, H: 2, '♥': 2, D: 1, '♦': 1, C: 0, '♣': 0 };
    const re = /([SHDC♠♥♦♣])\s*:?\s*([AKQJT2-9\-—]*)/g; let m, any = false;
    while ((m = re.exec(txt))) { any = true; put(map[m[1]], m[2]); }
    if (!any) throw new Error(T('Could not read "{0}"', txt));
  }
  return out;
}
function parsePBN(txt) {
  const m = String(txt).match(/([NESW])\s*:\s*(\S+)\s+(\S+)\s+(\S+)\s+(\S+)/i); if (!m) return null;
  const first = 'NESW'.indexOf(m[1].toUpperCase()), hands = [[], [], [], []];
  for (let i = 0; i < 4; i++) hands[(first + i) % 4] = m[i + 2] === '-' ? null : parseHand(m[i + 2]);
  return hands;
}
/* ---- hand records as files: PBN (all boards from Results, or one board) and LIN (one board) out; PBN or LIN files in,
   their deals played one after the other ---- */
const RK = '23456789TJQKA', SL = 'CDHS';
const handStr = h => [3, 2, 1, 0].map(s => h.filter(c => S(c) === s).sort((a, b) => R(b) - R(a)).map(c => RK[R(c)]).join('')).join('.');
const pbnCall = c => c === 'P' ? 'Pass' : c === 'X' || c === 'XX' ? c : LV(c) + (ST(c) === 4 ? 'NT' : SL[ST(c)]);
const vulTag = b => vulOf(b, 0) && vulOf(b, 1) ? 'All' : vulOf(b, 0) ? 'NS' : vulOf(b, 1) ? 'EW' : 'None';
function pbnOf(e) {
  const d = new Date(e.ts || Date.now()), q = v => `"${String(v).replace(/"/g, "'")}"`;
  const who = s => s === e.seat ? (myNm() || 'You') : 'Robot';
  const tag = (k, v) => `[${k} ${q(v)}]\n`;
  let o = tag('Event', 'BridgePlay') + tag('Site', location.host || 'BridgePlay') + tag('Date', `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`)
    + tag('Board', e.board) + tag('West', who(3)) + tag('North', who(0)) + tag('East', who(1)) + tag('South', who(2))
    + tag('Dealer', 'NESW'[e.dealer ?? dealerOf(e.board)]) + tag('Vulnerable', vulTag(e.board))
    + tag('Deal', 'N:' + [0, 1, 2, 3].map(s => handStr(e.deal[s])).join(' ')) + tag('Scoring', SET.mode === 'MP' ? 'MP' : 'IMP');
  if (e.passed || !e.c) o += tag('Declarer', '') + tag('Contract', 'Pass') + tag('Result', '');
  else o += tag('Declarer', 'NESW'[e.c.decl]) + tag('Contract', LV(B(e.c.level, e.c.strain)) + (e.c.strain === 4 ? 'NT' : SL[e.c.strain]) + (e.c.dbl === 1 ? 'X' : e.c.dbl === 2 ? 'XX' : '')) + tag('Result', e.tricks);
  if (e.auc && e.auc.length) {
    o += `[Auction "${'NESW'[e.dealer ?? dealerOf(e.board)]}"]\n`;
    for (let i = 0; i < e.auc.length; i += 4) o += e.auc.slice(i, i + 4).map(a => pbnCall(a[1])).join(' ') + '\n';
  }
  if (e.pl && e.pl.length && e.c) {
    const L = (e.c.decl + 1) % 4; o += `[Play "${'NESW'[L]}"]\n`;
    for (const t of e.pl) { const by = {}; for (const [s, c] of t) by[s] = SL[S(c)] + RK[R(c)]; o += [0, 1, 2, 3].map(k => by[(L + k) % 4] || '-').join(' ') + '\n'; }
    if (e.pl.length < 13) o += '*\n';
  }
  return o;
}
/* LIN: the seats go South, West, North, East; the dealer is 1 = South … 4 = East */
function linOf(e) {
  const hs = h => [3, 2, 1, 0].map(s => SL[s] + h.filter(c => S(c) === s).sort((a, b) => R(b) - R(a)).map(c => RK[R(c)]).join('')).join('');
  const who = s => s === e.seat ? (myNm() || 'You') : 'Robot', dl = e.dealer ?? dealerOf(e.board);
  let o = `pn|${[2, 3, 0, 1].map(who).join(',')}|st||md|${(dl + 2) % 4 + 1}${[2, 3, 0].map(s => hs(e.deal[s])).join(',')},${hs(e.deal[1])}|rh||ah|Board ${e.board}|sv|${({ None: 'o', NS: 'n', EW: 'e', All: 'b' })[vulTag(e.board)]}|`;
  for (const [, c] of e.auc || []) o += `mb|${c === 'P' ? 'p' : c === 'X' ? 'd' : c === 'XX' ? 'r' : LV(c) + (ST(c) === 4 ? 'N' : SL[ST(c)])}|`;
  for (const t of e.pl || []) { o += 'pg||'; for (const [, c] of t) o += `pc|${SL[S(c)]}${RK[R(c)]}|`; }
  if (e.c && e.pl && e.pl.length < 13) o += `mc|${e.tricks}|`;
  return o + 'pg||\n';
}
function saveFile(name, text) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const fileDay = () => new Date().toISOString().slice(0, 10);
/* Practice boards (the owner, 2026-12-05): a club's TD chooses conventions and systems (any number of each) and gets the
   files for the dealing machine — PBN, DLM (Dealer4), DUP (Duplimate), BRI: on every board the robots, bidding with
   one of the conventions on, use it. The robots' auction goes with each board (PBN). A full page. */
const PF_SYS = { twoone: '2/1', sayc: 'SAYC', acol: 'Acol', svensk: 'Svensk', sef: 'SEF', precision: 'Precision', polish: 'Polish' };
const PF_FMT = [['pbn', 'PBN', 'all programs'], ['dlm', 'DLM', 'Dealer4'], ['dup', 'DUP', 'Duplimate'], ['bri', 'BRI', '']];
const pfBox = (attr, k, label, on) => `<label class="pdi${on ? ' on' : ''}"><input type="checkbox" ${attr}="${esc(k)}"${on ? ' checked' : ''}><span>${label}</span></label>`;
// the conventions the robots bid, in groups, as check boxes (attr names them)
function pfConvList(attr, ks) {
  const bid = k => pracKnown(k) && !CARD_KEYS.includes(k), seen = new Set();
  const conv = k => { seen.add(k); return pfBox(attr, k, esc(pracName(k)), ks.includes(k)); };
  let groups = `<div class="pdh">${esc(T('Basics (every system)'))}</div>${PRAC_BASICS.map(conv).join('')}`;
  for (const [g, l0] of PRAC_GROUPS) { const l = l0.filter(k => bid(k) && !seen.has(k)); if (l.length) groups += `<div class="pdh">${esc(T(g))}</div>${l.map(conv).join('')}`; }
  const rest = E.CONVS.filter(c => bid(c.k) && !seen.has(c.k)).sort((a, b) => pracName(a.k).localeCompare(pracName(b.k)));
  if (rest.length) groups += `<div class="pdh">${esc(T('More'))}</div>${rest.map(c => conv(c.k)).join('')}`;
  return groups;
}
function pracFileOpen() {
  const ks = ui.pfKs || [], sy = ui.pfSys || [SET.sys || 'twoone'], fm = ui.pfFmt || ['pbn'], box = pfBox;
  const groups = pfConvList('data-pfk', ks);
  const n = ui.pfN || 16;
  openOv('pracfile', `<h2>🃏 Convention Dealer</h2>
    <p class="muted">${T('Choose conventions and systems: every board is one where one of the conventions comes up when the robots bid it. The files go to the dealing machine; the robots’ auction is in the PBN file.')}</p>
    <div class="pfh">1. ${T('Systems')}</div><div class="pfgrid">${E.SYSTEMS.map(x => box('data-pfs', x.k, esc(PF_SYS[x.k] || x.n), sy.includes(x.k))).join('')}</div>
    <div class="pfh">2. ${T('Conventions')}</div><div class="pflist">${groups}</div>
    <div class="pfh">3. ${T('Number of boards')}</div><select id="pfN" class="pfsel">${[8, 12, 16, 20, 24, 28, 32, 36].map(v => `<option${v === n ? ' selected' : ''}>${v}</option>`).join('')}</select>
    <div class="pfh">4. ${T('File types')}</div><div class="pfgrid">${PF_FMT.map(([k, l, d]) => box('data-pff', k, `<b>${l}</b>${d ? ` <small>${esc(T(d))}</small>` : ''}`, fm.includes(k))).join('')}</div>
    <div id="pfMsg" class="muted" style="min-height:1.4em"></div>
    <div class="row2 pfbar"><button class="btn closeb" id="oClose">${T('Close')}</button><button class="btn gold" id="pfGo">📥 ${T('Make the files')}</button></div>`);
}
// a robot card for this system with the convention switched on (and what cannot be played with it switched off)
function pfCard(k, sys) {
  const conv = { ...E.sysOf(sys).conv };
  if (E.CONVS.some(c => c.k === k)) { conv[k] = true; for (const o of E.convOff(k)) conv[o] = false; for (const c of E.CONVS) if (E.convOff(c.k).includes(k)) conv[c.k] = false; }
  return [{ conv, agg: 0, sys }, { conv: { ...conv }, agg: 0, sys }];
}
// one board where convention k comes up, the robots bidding system sys (null when none came up in time)
async function pfBoard(k, sys, dealer, keys, ms) {
  const cards = pfCard(k, sys), t0 = performance.now();
  for (let i = 0; performance.now() - t0 < ms; i++) {
    if (i % 40 === 39) await new Promise(r => setTimeout(r, 0));   // the screen keeps answering
    let deal = PRAC_GEN[k] && i % 2 === 0 ? genDeal(k, dealer) : null;
    if (!deal) { const d = E.shuffle([...Array(52).keys()]); deal = [0, 1, 2, 3].map(j => d.slice(j * 13, j * 13 + 13)); }
    const key = E.dealKey(deal); if (keys.has(key)) continue;
    const auc = [];
    while (!auctionOver(auc) && auc.length < 60) { const t = (dealer + auc.length) % 4, r = E.aiBid(auc, t, deal[t], cards); auc.push({ seat: t, call: r.call, m: r.m }); }
    if (auc.some(e => e.m && e.m.cv === k)) { keys.add(key); return { deal: deal.map(h => h.slice()), auc, k, sys }; }
  }
  return null;
}
// the files: hands[seat 0 N…3 W][suit 0 ♠ … 3 ♣] as rank letters A…2
const PF_RK = 'AKQJT98765432';
const pfHands = deal => deal.map(h => [3, 2, 1, 0].map(s => h.filter(c => S(c) === s).sort((a, b) => R(b) - R(a)).map(c => RK[R(c)]).join('')));
const pfBri = H => { let t = ''; for (let h = 0; h < 3; h++) for (let s = 0; s < 4; s++) for (const r of H[h][s]) t += String(s * 13 + PF_RK.indexOf(r) + 1).padStart(2, '0'); return t; };
const pfWrite = {
  pbn: (out, ev, day) => '% PBN 2.1\n% EXPORT\n' + out.map(o => { const dl = dealerOf(o.b);
    let t = `[Event "${ev(o)}"]\n[Site "BridgePlay"]\n[Date "${day}"]\n[Board "${o.b}"]\n[Dealer "${'NESW'[dl]}"]\n[Vulnerable "${vulTag(o.b)}"]\n[Deal "N:${pfHands(o.deal).map(h => h.join('.')).join(' ')}"]\n${o.auc && o.auc.length ? `[Auction "${'NESW'[dl]}"]\n` : ''}`;
    for (let i = 0; i < (o.auc || []).length; i += 4) t += o.auc.slice(i, i + 4).map(a => pbnCall(a.call)).join(' ') + '\n';
    return t; }).join('\n'),
  // Dealer4 / Dealmaster: each letter holds the owners of two cards (♠A…♣2), then the board's check number
  dlm: out => { const b0 = out[0].b, b1 = out[out.length - 1].b;
    return ['[Document]', 'Headline=BridgePlay', 'Status=Show', 'Duplicates=1', 'Comment=', 'Version=3', 'From board=' + b0, 'To board=' + b1].concat(out.map(o => {
      const H = pfHands(o.deal), own = []; for (let s = 0; s < 4; s++) for (const r of PF_RK) own.push(H.findIndex(h => h[s].includes(r)));
      let str = '', sum = o.b; for (let i = 0; i < 52; i += 2) { const ch = String.fromCharCode(97 + own[i] * 4 + own[i + 1]); str += ch; sum ^= ch.charCodeAt(0); }
      return 'Board ' + String(o.b).padStart(2, '0') + '=' + str + sum; })).join('\r\n') + '\r\n'; },
  // Duplimate: 156 characters a board = North, East, South as card numbers (BRI) + the four hands (DGE) + the first board and the count
  dup: out => out.map((o, i) => { const H = pfHands(o.deal);
    const bri = pfBri(H);
    let dge = ''; for (let h = 0; h < 4; h++) for (let s = 0; s < 4; s++) dge += '\x06\x03\x04\x05'[s] + H[h][s];
    dge = dge.padEnd(68, ' ').slice(0, 68);
    const tail = i ? ' '.repeat(10) : 'YN' + String(out[0].b).padStart(2, '0') + '   ' + String(out.length).padStart(2, '0') + ' ';
    return bri + dge + tail; }).join(''),
  // BRI: 128 characters a board = North, East, South as two-digit card numbers (1 ♠A … 52 ♣2), West has the rest
  bri: out => out.map(o => pfBri(pfHands(o.deal)).padEnd(128, ' ')).join(''),
};
async function pracFileGo() {
  if (ui.pfBusy) return;
  const vals = a => [...document.querySelectorAll(`[${a}]:checked`)].map(x => x.getAttribute(a));
  const ks = vals('data-pfk'), sy = vals('data-pfs'), fm = vals('data-pff'), n = +($('pfN') || {}).value || 16, msg = $('pfMsg'), say = v => { if (msg) msg.textContent = v; };
  ui.pfKs = ks; ui.pfSys = sy; ui.pfFmt = fm; ui.pfN = n;
  if (!ks.length) { say('⚠️ ' + T('Choose at least one convention.')); return; }
  if (!sy.length) { say('⚠️ ' + T('Choose at least one system.')); return; }
  if (!fm.length) { say('⚠️ ' + T('Choose at least one file type.')); return; }
  ui.pfBusy = true; const out = [], keys = new Set(), plays = (k, x) => !!E.sysOf(x).conv[k];
  try {
    for (let b = 1; b <= n; b++) {
      say(T('Making the boards… {0}/{1}', b, n));
      const k = ks[(b - 1) % ks.length], sys = sy[Math.floor((b - 1) / ks.length) % sy.length], dealer = dealerOf(out.length + 1);
      // the chosen system first; if the convention does not come up there, a chosen system that plays it, then any that does
      let got = await pfBoard(k, sys, dealer, keys, 3500);
      const alt = [...sy, ...E.SYSTEMS.map(x => x.k)].find(x => x !== sys && plays(k, x));
      if (!got && alt) got = await pfBoard(k, alt, dealer, keys, 3000);
      if (got) out.push({ b: out.length + 1, ...got });
    }
  } finally { ui.pfBusy = false; }
  if (!out.length) { say(T('No board came up: try other conventions.')); return; }
  const d = new Date(), day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const ev = o => String('BridgePlay · ' + pracName(o.k) + ' · ' + (PF_SYS[o.sys] || o.sys)).replace(/"/g, "'"), base = `convention-dealer-${ks.length === 1 ? ks[0] : 'mix'}-${fileDay()}`;
  fm.forEach((f, i) => setTimeout(() => saveFile(base + '.' + f, pfWrite[f](out, ev, day)), i * 700));   // one file after another: the browser allows several downloads
  say(out.length < n ? T('{0} of {1} boards made (the convention is rare); the file is saved.', out.length, n) : T('{0} boards: the files are saved ({1}).', out.length, fm.map(f => f.toUpperCase()).join(', ')));
}
/* 🃏 Dealer (the user, 2026-12-06): the phone as a dealing machine, apart from any tournament. The boards come from a hand file
   (PBN, LIN, DLM, DUP, BRI, DGE: read by the club program's reader, kulupler/dealfiles.js) or are dealt here at random; then
   the cards are put in the boxes hand by hand from the screen (Board 1 North, East, South, West, Board 2 …), the boards can be
   saved as files, and — if the club has a tournament running — sent to it as its hand records (results and double dummy) */
let DLR = null;   // { club, name, live, boards: [{ b, deal }], i (board), h (hand 0-3), view }
function dealerOpen(club, name, live) { DLR = { club, name, live: !!live, boards: [], i: 0, h: 0, view: 'src', n: (DLR && DLR.n) || 16, b0: 1, fm: (DLR && DLR.fm) || ['pbn'], sys: (DLR && DLR.sys) || (E.SYSTEMS.some(x => x.k === SET.sys) ? SET.sys : 'twoone'), ks: (DLR && DLR.ks) || [] }; dealerDraw(); }
/* the hand files kept on the phone (the user, 2026-12-06): every set dealt here or opened from a file, the newest first, so it can be
   dealt again or sent to a tournament later; { id, t, label, boards: [{ b, deal, auc: [{ call }], k, sys }] } */
const DLR_SETS = 'bp-dlrsets';
// before v867 every 🎲 Deal the boards was kept by itself (the user: "the 2/1 keeps coming"): those old automatic sets are dropped
const DLR_AUTO_END = Date.UTC(2026, 11, 6, 23, 45);
function dlrSets() { try { return JSON.parse(localStorage.getItem(DLR_SETS) || '[]').filter(x => /^📂/.test(x.label) || x.t > DLR_AUTO_END); } catch (e) { return []; } }
function dlrKeep(label, boards) {
  const L = dlrSets().filter(x => !(/^📂/.test(label) && x.label === label)), id = Date.now().toString(36);   // the same file opened again: one entry
  L.unshift({ id, t: Date.now(), label, boards: boards.map(o => ({ b: o.b, deal: o.deal, auc: (o.auc || []).map(a => ({ call: a.call })), k: o.k, sys: o.sys })) });
  for (let n = Math.min(L.length, 30); n > 0; n--) { try { localStorage.setItem(DLR_SETS, JSON.stringify(L.slice(0, n))); return id; } catch (e) {} }   // full: the oldest go
  return id;
}
const dlrVulTxt = b => ({ None: T('None'), NS: SEAT_AB[0] + '-' + SEAT_AB[2], EW: SEAT_AB[1] + '-' + SEAT_AB[3], All: T('Both') })[vulTag(b)];
function dealerDraw(msg) {
  const D = DLR; if (!D) return;
  // the look (the user, 2026-12-06: "make it the nicest yourself"): a header with the club, white cards per step, one big main button each
  const head = `<div class="dl2head"><span class="dl2logo">🃏</span><div><h2>Dealer</h2>${D.name ? `<small>${esc(D.name)}</small>` : ''}</div></div>`;
  const msgHtml = m => `<div id="dlrMsg" class="dl2msg${m ? '' : ' empty'}">${m ? esc(m) : ''}</div>`;
  // compact so that each screen fits a phone without scrolling (the user's screen, 2026-12-07)
  if (D.view === 'src') {
    const sets = dlrSets();
    openOv('dealer', `${head}
      <section class="dl2card">
        <div class="dl2h"><span class="dl2ic">🎲</span>${T('Deal new boards')}</div>
        <div class="dl2sel"><label>${T('Number of boards')}<select id="dlrN" class="pfsel">${[4, 8, 12, 16, 18, 20, 24, 27, 28, 30, 32, 36].map(v => `<option${v === D.n ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>${T('First board')}<select id="dlrB0" class="pfsel">${Array.from({ length: 36 }, (_, i) => i + 1).map(v => `<option${v === D.b0 ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>${T('System')}<select id="dlrSys" class="pfsel">${E.SYSTEMS.map(x => `<option value="${x.k}"${x.k === D.sys ? ' selected' : ''}>${esc(PF_SYS[x.k] || x.n)}</option>`).join('')}</select></label></div>
        <details class="dlrconv"${D.ks.length ? ' open' : ''}><summary>${T('Conventions')} <b id="dlrKn">${D.ks.length ? '(' + D.ks.length + ')' : ''}</b><small>${T('none chosen: ordinary random boards')}</small></summary><div class="pflist">${pfConvList('data-dlrk', D.ks)}</div></details>
        <button class="btn gold dl2main" id="dlrNew"><span>🎲</span>${T('Deal the boards')}</button>
        ${msgHtml(msg)}
      </section>
      <section class="dl2card">
        ${sets.length ? `<div class="dl2h"><span class="dl2ic">💾</span>${T('Saved hand files')}</div><div class="dlrsets">${sets.map(x => { const f = /^📂/.test(x.label);
        return `<div class="dlrset"><button class="btn" data-dlrset="${x.id}"><span class="dl2sic${f ? ' f' : ''}">${f ? '📂' : '🎲'}</span><span class="dl2st"><b>${esc(f ? x.label.replace(/^📂\s*/, '') : x.label)}</b><small>${T('{0} boards', x.boards.length)} · ${new Date(x.t).toLocaleString(SET.lang || 'en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span><span class="dl2go">›</span></button><button class="btn dl2del" data-dlrdel="${x.id}" aria-label="${T('Delete')}">🗑</button></div>`; }).join('')}</div>` : ''}
        <label class="btn dl2file" for="dlrFile" role="button"><b>📂 ${T('Open a hand file')}</b><small>PBN · LIN · BRI · DUP · DLM · DGE · RBN · CSV</small></label><input type="file" id="dlrFile" accept=".pbn,.lin,.bri,.dup,.dlm,.dge,.rbn,.rbx,.csv,.txt" hidden>
      </section>
      <div class="row2 pfbar"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
    return;
  }
  const n = D.boards.length, first = D.boards[0].b, last = D.boards[n - 1].b;
  if (D.view === 'menu') {
    openOv('dealer', `${head}<div class="dl2ready"><span class="dl2tick">✓</span><div><b>${T('{0} boards ready', n)}</b><small>${T('board {0}', first + (n > 1 ? '–' + last : ''))}${D.setId ? '' : ` · ${esc(D.label || '')}`}</small></div>${D.setId ? '' : `<button class="btn dl2keep" id="dlrKeep">💾 ${T('Keep in memory')}</button>`}</div>
      <section class="dl2voice">
        <button class="dl2vbtn" id="dlrVoice"><span class="dl2mic">🎤</span><span class="dl2vt"><b>${T('Deal by voice')}</b><small>${T('say each card aloud: the phone shows it on its hand and says the hand')}</small></span><span class="dl2go">›</span></button>
        <button class="dl2teach" id="dlrVTeach">🎓 ${T(vocab() ? 'Teach the card names again' : 'Teach the card names')}</button>
      </section>
      <section class="dl2card">
        <div class="dl2h"><span class="dl2ic">📥</span>${T('Save as files')}</div>
        <div class="dl2chips">${PF_FMT.map(([k, l, d]) => `<label class="dl2chip"><input type="checkbox" data-dlrf="${k}"${D.fm.includes(k) ? ' checked' : ''}><b>${l}</b>${d ? `<small>${esc(T(d))}</small>` : '<small>&nbsp;</small>'}</label>`).join('')}</div>
        <button class="btn dl2sec" id="dlrSave">📥 ${T('Save the files')}</button>
        ${D.club && D.live ? (D.askPw ? `<div class="dl2pw"><input id="dlrPw" type="password" inputmode="numeric" autocomplete="off" placeholder="${T('Club password (TD)')}"><button class="btn dl2sec dl2t" id="dlrPwOk">🔑 ${T('Send')}</button></div>` : `<button class="btn dl2sec dl2t" id="dlrSend">🏛 ${T('Send to the running tournament (results and double dummy)')}</button>`) : ''}
      </section>
      ${msgHtml(msg)}
      <div class="row2 pfbar"><button class="btn" id="dlrBack">‹ ${T('New boards')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
    return;
  }
  // one hand at a time, big: the seat and the board, the suits ♠ ♥ ♦ ♣
  const o = D.boards[D.i], H = pfHands(o.deal)[D.h], seat = SEAT[D.h], dl = dealerOf(o.b);
  const rows = H.map((r, s) => `<div class="dlrs"><span class="dlrsu ${['sS', 'sH', 'sD', 'sC'][s]}">${['♠', '♥', '♦', '♣'][s]}</span><span class="dlrrk">${r ? [...r].map(c => c === 'T' ? '10' : c).join(' ') : '—'}</span></div>`).join('');
  const atEnd = D.i === n - 1 && D.h === 3, nextL = D.h < 3 ? SEAT[D.h + 1] : atEnd ? T('Done') : T('Board') + ' ' + D.boards[D.i + 1].b;
  openOv('dealer', `<div class="dlrtop"><button class="btn" id="dlrMenu">‹ ${T('Board list')}</button><b>${T('Board')} ${o.b}</b><small>${D.i + 1}/${n}</small></div>
    <div class="dlrseat">${[0, 1, 2, 3].map(x => `<span class="${x === D.h ? 'on' : ''}">${SEAT_AB[x]}</span>`).join('')}</div>
    <div class="dlrwho">${esc(seat)}<small>${T('Dealer')}: ${SEAT[dl]} · ${T('Vulnerable')}: ${dlrVulTxt(o.b)}</small></div>
    <div class="dlrhand">${rows}</div>
    <div class="row2 dlrnav"><button class="btn" id="dlrPrev"${D.i === 0 && D.h === 0 ? ' disabled' : ''}>‹ ${T('Back')}</button><button class="btn gold" id="dlrNext">${esc(nextL)} ›</button></div>`);
}
async function dealerFile(f) {
  try {
    const src = await (await fetch('kulupler/dealfiles.js')).text();
    const read = new Function('window', src + '\nreturn readDealFile;')({});
    const res = read(f.name, new Uint8Array(await f.arrayBuffer()));
    if (res.crypt) { dealerDraw(T('This file is locked (crypto key). Save the boards unlocked or as PBN in the dealer program.')); return; }
    const L = (res.hands || []).map(h => ({ b: +h.board || 0, hands: parsePBN(h.deal) })).filter(x => x.b > 0 && x.hands && x.hands.every(h => h && h.length === 13)).sort((a, b) => a.b - b.b);
    if (!L.length) { dealerDraw(T('No deals found in this file.')); return; }
    DLR.boards = L.map(x => ({ b: x.b, deal: x.hands })); DLR.i = 0; DLR.h = 0; DLR.view = 'menu'; DLR.setId = dlrKeep('📂 ' + f.name, DLR.boards);
    dealerDraw(T('{0} deals read from the file.', L.length) + (res.bad ? ' (' + res.bad + ' ✗)' : ''));
  } catch (e) { dealerDraw(String(e.message || e)); }
}
// new boards: with conventions chosen, each board is one where one of them comes up when the robots bid the chosen system (as the
// Convention Dealer); the set is kept on the phone as a hand file
async function dealerNew() {
  if (DLR.busy) return;
  const n = +($('dlrN') || {}).value || 16, b0 = +($('dlrB0') || {}).value || 1, sys = ($('dlrSys') || {}).value || DLR.sys;
  const ks = [...document.querySelectorAll('[data-dlrk]:checked')].map(x => x.dataset.dlrk);
  Object.assign(DLR, { n, b0, sys, ks });
  const rnd = () => { const d = E.shuffle([...Array(52).keys()]); return [0, 1, 2, 3].map(j => d.slice(j * 13, j * 13 + 13)); };
  const out = [], keys = new Set(), msg = $('dlrMsg'), btn = $('dlrNew'), say = v => { if (msg) { msg.className = 'dl2msg'; msg.textContent = v; } };
  let miss = 0;
  if (!ks.length) for (let i = 0; i < n; i++) out.push({ b: b0 + i, deal: rnd(), sys });
  else {
    DLR.busy = true; if (btn) btn.disabled = true;
    try {
      for (let i = 0; i < n; i++) {
        if (ui.overlay !== 'dealer' || DLR.view !== 'src') return;   // closed meanwhile
        say(T('Making the boards… {0}/{1}', i + 1, n));
        const b = b0 + i, k = ks[i % ks.length], dealer = dealerOf(b);
        let got = await pfBoard(k, sys, dealer, keys, 3500);
        const alt = E.SYSTEMS.map(x => x.k).find(x => x !== sys && E.sysOf(x).conv[k]);
        if (!got && alt) got = await pfBoard(k, alt, dealer, keys, 2500);
        if (got) out.push({ b, ...got }); else { miss++; out.push({ b, deal: rnd(), sys }); }
      }
    } finally { DLR.busy = false; }
  }
  const label = (PF_SYS[sys] || sys) + (ks.length ? ' · ' + ks.map(pracName).join(', ') : '');
  // new boards are kept on the phone only when asked (💾 Keep in memory; the user, 2026-12-07: a deleted "2/1" came back after each Deal the boards)
  DLR.boards = out; DLR.i = 0; DLR.h = 0; DLR.view = 'menu'; DLR.setId = null; DLR.label = label;
  dealerDraw(miss ? T('{0} boards are ordinary random boards (the convention is rare).', miss) : '');
}
function dealerSave() {
  const fm = [...document.querySelectorAll('[data-dlrf]:checked')].map(x => x.dataset.dlrf); DLR.fm = fm;
  if (!fm.length) { dealerDraw(T('Choose at least one file type.')); return; }
  const d = new Date(), day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const out = DLR.boards.map(o => ({ b: o.b, deal: o.deal, auc: o.auc || [], k: o.k, sys: o.sys })), base = 'dealer-' + fileDay(), ev = o => String('BridgePlay' + (DLR.name ? ' · ' + DLR.name : '') + (o.k ? ' · ' + pracName(o.k) + ' · ' + (PF_SYS[o.sys] || o.sys) : '')).replace(/"/g, "'");
  fm.forEach((f, i) => setTimeout(() => saveFile(base + '.' + f, pfWrite[f](out, ev, day)), i * 700));
  dealerDraw(T('{0} boards: the files are saved ({1}).', out.length, fm.map(f => f.toUpperCase()).join(', ')));
}
// the club's running tournament gets these boards as its hand records (as the TD's Load hands does); the TD's screen works out the double dummy
/* only the TD sends boards to the running tournament (the user, 2026-12-08: at Oslo someone's Dealer boards replaced the
   tournament's hands): the club's owner and the administrator at once, anyone else with the club password (as the TD's login,
   csess: the database checks the password) */
async function dealerTdOk() {
  if (DLR.tdOk === DLR.club || Net.isAdmin()) return true;
  try { const i = await Net.Cloud.get('gate/clubs/' + DLR.club + '/info'); if (i && i.owner && i.owner === Net.nameKey(myNm())) { DLR.tdOk = DLR.club; return true; } } catch (e) {}
  return false;
}
async function dealerPw() {
  const pw = String(($('dlrPw') || {}).value || '').trim(); if (!pw) return;
  try { const uid = await Net.Cloud.uid(); await Net.Cloud.put('csess/' + uid, { club: String(DLR.club), pw }); DLR.tdOk = DLR.club; DLR.askPw = 0; dealerDraw('🔑 ' + T('TD: the boards are sent only when you press Send to the running tournament.')); }
  catch (e) { const el = $('dlrMsg'); if (el) { el.textContent = '❌ ' + T(/40[13]/.test(e.message) ? 'Wrong password' : 'Could not send — check the connection and try again'); el.classList.remove('empty'); } }
}
async function dealerSend() {
  if (!DLR.club || !Net.Cloud.on) return;
  if (!await dealerTdOk()) { DLR.askPw = 1; dealerDraw(T('Only the TD sends boards to the tournament: enter the club password.')); setTimeout(() => { const i = $('dlrPw'); if (i) i.focus(); }, 50); return; }
  const hands = DLR.boards.map(o => ({ board: String(o.b), deal: 'N:' + pfHands(o.deal).map(h => h.join('.')).join(' '), vulnerable: ({ None: 'None', NS: 'NS', EW: 'EW', All: 'Both' })[vulTag(o.b)], dealer: 'NESW'[dealerOf(o.b)] }));
  if (!confirm(T('Send {0} boards to the running tournament? Hand records already there are replaced.', hands.length))) return;
  try {
    const base = 'gate/clubs/' + DLR.club + '/bm/';
    await Net.Cloud.put(base + 'hands', hands); await Net.Cloud.put(base + 'dd', {});
    dealerDraw('✅ ' + T('Sent: the tournament has these boards.'));
  } catch (e) { dealerDraw('❌ ' + T('Could not send — check the connection and try again')); return; }
  // the double dummy: worked out here in the background by the club program's solver (kulupler/dd.js), saved as it comes
  try {
    const w = new Worker('kulupler/dd.js'), res = {}, base = 'gate/clubs/' + DLR.club + '/bm/dd'; let got = 0;
    w.onmessage = m => { const d = m.data || {};
      if (d.done) { w.terminate(); Net.Cloud.put(base, res).catch(() => {}); if (ui.overlay === 'dealer' && DLR.view === 'menu') dealerDraw('✅ ' + T('Sent: the tournament has these boards.') + ' 🧮 ✓'); return; }
      got++; if (d.res) res[d.board] = d.res; if (got % 4 === 0) Net.Cloud.put(base, res).catch(() => {});
      const el = $('dlrMsg'); if (el) el.textContent = '✅ ' + T('Sent: the tournament has these boards.') + ' 🧮 ' + got + '/' + hands.length; };
    w.onerror = () => {};
    w.postMessage({ boards: hands.map(h => ({ board: h.board, deal: h.deal, vulnerable: h.vulnerable })) });
  } catch (e) {}
}
/* 📷 Deal with the camera (the user, 2026-12-06; as the club program once had): each card shown to the camera is read on the phone
   (js/photo.js) and the screen says, big and aloud, which hand of this board it goes to; tapping the cards works too */
const DLR_COL = ['#2e7d32', '#1565c0', '#c62828', '#6a1b9a'];
let DCAM = null;   // { stream, timer, placed: Set, last, shown, manual }
function dcamStop() { if (!DCAM) return; clearTimeout(DCAM.timer); vrecStop(DCAM); DCAM = null; dcamWake(false); }
/* the screen stays on while dealing (the user, 2026-12-06: no screen saver while the phone reads the cards); the lock is lost when the
   app goes to the background, so it is asked again on return */
let dcamWl = null;
async function dcamWake(on) {
  if (!on) { const w = dcamWl; dcamWl = null; try { w && w.release(); } catch (e) {} return; }
  if (dcamWl && !dcamWl.released) return;
  try { dcamWl = await navigator.wakeLock.request('screen'); } catch (e) { dcamWl = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && DCAM) dcamWake(true); });
const dcamSeat = c => DLR.boards[DLR.i].deal.findIndex(h => h.includes(c));
const dcamName = c => RK_R[R(c)] + SUIT[S(c)];
const dcamLang = () => ({ tr: 'tr-TR', no: 'nb-NO', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', ru: 'ru-RU', pl: 'pl-PL', zh: 'zh-CN' })[SET.lang] || 'en-GB';
let dcamUtt = null;   // kept so Chrome on Android does not drop the utterance before it is spoken
function dcamVoice(lang) {
  try { const v = speechSynthesis.getVoices() || [], l = lang.toLowerCase(), p = l.slice(0, 2);
    return v.find(x => (x.lang || '').toLowerCase().replace('_', '-') === l) || v.find(x => (x.lang || '').toLowerCase().startsWith(p)) || null; } catch (e) { return null; }
}
function dcamSay(t, done) {
  try { if (!window.speechSynthesis) { if (done) done(); return; }
    const S = speechSynthesis, lang = dcamLang();
    const go = () => { try { const u = new SpeechSynthesisUtterance(t); u.lang = lang; const v = dcamVoice(lang); if (v) u.voice = v; u.rate = 1.1; u.volume = 1;
      if (done) { let f = 0; const fin = () => { if (!f) { f = 1; done(); } }; u.onend = u.onerror = fin; setTimeout(fin, 600 + 120 * String(t).length); }
      dcamUtt = u; S.resume(); S.speak(u); } catch (e) { if (done) done(); } };
    // cancel and speak at once is swallowed on Android Chrome: speak a moment later
    if (S.speaking || S.pending) { S.cancel(); setTimeout(go, 80); } else go();
  } catch (e) {}
}
// speech must first be started from a tap on Android; called from the buttons that open the camera / teaching
function dcamSpeechUnlock() {
  try { if (!window.speechSynthesis || dcamSpeechUnlock.done) return; dcamSpeechUnlock.done = 1; speechSynthesis.getVoices();
    const u = new SpeechSynthesisUtterance(' '); u.volume = 0; dcamUtt = u; speechSynthesis.speak(u); } catch (e) {}
}

function dcamInfo(c, again) {
  const n = [0, 0, 0, 0]; if (DCAM) for (const x of DCAM.placed) n[dcamSeat(x)]++;
  if (c === undefined && DCAM) c = DCAM.shown;
  const big = $('dcBig'); if (big && DCAM && DCAM.vteach) { vteachInfo(); return; }
  const on = c != null ? dcamSeat(c) : -1, bd = DLR.boards[DLR.i].b, vt = vulTag(bd), dl = dealerOf(bd);
  const vul = k => vt === 'All' || (vt === 'NS' && k % 2 === 0) || (vt === 'EW' && k % 2 === 1);
  // the table as it lies: North at the top, East right, South at the bottom, West left; the hand this card goes to lights up in its place
  if (big && DCAM && !DCAM.voice) { big.innerHTML = [0, 1, 2, 3].map(k => `<div class="dcs dcs${k}" style="--sc:${DLR_COL[k]}"><b>${esc(SEAT[k])} <small>${n[k]}/13</small></b><i class="dcv${vul(k) ? ' v' : ''}">${vul(k) ? T('Vul') : T('Not vul')}${k === dl ? ' · ' + T('Dealer') : ''}</i>${dcamSeeHtml(k)}</div>`).join('') + `<div class="dcmid"></div>`; }
  else if (big) big.innerHTML = [0, 1, 2, 3].map(k => `<div class="dcs dcs${k}${k === on ? ' on' : ''}" style="--sc:${DLR_COL[k]}">${k === on && DCAM && DCAM.voice ? `<div class="dccard${S(c) === 1 || S(c) === 2 ? ' red' : ''}">${dcamName(c)}</div>` : ''}<b>${k === on ? '➜ ' : ''}${esc(SEAT[k])}${k === on && again ? ' ✓' : ''}</b><small>${n[k]}/13</small><i class="dcv${vul(k) ? ' v' : ''}">${vul(k) ? T('Vul') : T('Not vul')}${k === dl ? ' · ' + T('Dealer') : ''}</i></div>`).join('')
    + `<div class="dcmid">${DCAM && DCAM.voice ? `<div id="dcHeard" class="dcwait">${DCAM.heard || '🎤 ' + T('Say a card aloud')}</div>` : c != null ? `<div class="dccard${S(c) === 1 || S(c) === 2 ? ' red' : ''}">${dcamName(c)}</div>` : `<div class="dcwait">${T(DCAM && DCAM.noCam ? 'Tap a card' : 'Show a card to the camera')}</div>`}</div>`;
  const done = $('dcDone'); if (done) done.hidden = !(DCAM && DCAM.placed.size === 52);
}
function dcamPlace(c) {
  if (!DCAM || DCAM.placed.has(c)) return;
  DCAM.placed.add(c); DCAM.shown = c;
  try { navigator.vibrate && navigator.vibrate(60); } catch (e) {}
  if (DCAM.voice) vSay(SEAT[dcamSeat(c)]); else dcamSay(SEAT[dcamSeat(c)]);
  dcamInfo(c, false);
  if (DCAM.placed.size === 52) setTimeout(() => dcamSay('✓ ' + T('Board') + ' ' + DLR.boards[DLR.i].b), 900);
}
function dcamDraw() {
  const D = DLR, o = D.boards[D.i], n = D.boards.length, dl = dealerOf(o.b), last = D.i === n - 1;
  const voice = !!(DCAM && DCAM.voice), teach = !!(DCAM && DCAM.vteach);
  const seg = teach ? '' : `<div class="dcmode"><button class="btn${voice ? ' on' : ''}" id="dcModeV">🎤 ${T('By voice')}</button><button class="btn${voice ? '' : ' on'}" id="dcModeS">👁 ${T('By sight')}</button></div>`;
  openOv('dealer', `<div class="dlrtop"><button class="btn" id="dlrMenu">‹ ${T('Board list')}</button><b>${voice || teach ? '🎤' : '👁'} ${T('Board')} ${o.b}</b><small>${D.i + 1}/${n}</small></div>
    <small class="muted">${T('Dealer')}: ${SEAT[dl]} · ${T('Vulnerable')}: ${dlrVulTxt(o.b)}</small>
    ${seg}
    ${voice && !teach ? `<div class="dchint">💡 ${esc(vExample())} <button class="btn dcteachbtn" id="dcVTeach">🎓 ${T(vocab() ? 'Teach the card names again' : 'Teach the card names')}</button></div>` : ''}
    ${!voice && !teach ? `<div class="dchint">👆 ${T('Each hand shows its cards: tap a card when it is in the board.')}</div>` : ''}
    <div id="dcBig" class="dcbig${voice || teach ? ' voice' : ' see'}"></div>
    <div id="dcDone" class="dcdone" hidden>✅ ${T('Board {0} is dealt.', o.b)}${last ? '' : ` <button class="btn gold" id="dcNext">${T('Board')} ${D.boards[D.i + 1].b} ›</button>`}</div>
    <div class="row2 dlrnav"${teach ? ' hidden' : ''}><button class="btn" id="dcPrev"${D.i === 0 ? ' disabled' : ''}>‹ ${T('Back')}</button><button class="btn" id="dcNext2"${last ? ' disabled' : ''}>${T('Next')} ›</button></div>`);
  dcamInfo(DCAM ? DCAM.shown : null, true);
}
/* 👁 By sight (the user, 2026-12-09): besides dealing by voice, each hand on the compass shows its 13 cards; a tap marks a card as put
   in the board (again to unmark); the microphone is off. The choice is kept on the phone (bp-dcmode) */
const DC_MODE = 'bp-dcmode';
function dcamMode(m) {
  if (!DCAM) return; try { localStorage.setItem(DC_MODE, m); } catch (e) {}
  if (m === 'see') { vrecStop(DCAM); DCAM.voice = false; DCAM.vteach = null; } else { DCAM.voice = true; DCAM.recOff = 0; }
  dcamDraw(); if (m !== 'see') vrecStart();
}
function dcamTap(c) {
  if (!DCAM || DCAM.voice) return;
  if (DCAM.placed.has(c)) DCAM.placed.delete(c); else { DCAM.placed.add(c); try { navigator.vibrate && navigator.vibrate(30); } catch (e) {} }
  dcamInfo(null, true);
  if (DCAM.placed.size === 52) dcamSay('✓ ' + T('Board') + ' ' + DLR.boards[DLR.i].b);
}
function dcamSeeHtml(k) {
  const h = DLR.boards[DLR.i].deal[k];
  return '<div class="dchand">' + [3, 2, 1, 0].map(su => { const cs = h.filter(c => S(c) === su).sort((a, b) => R(b) - R(a));
    return `<div class="dcsu${su === 1 || su === 2 ? ' red' : ''}"><em>${SUIT[su]}</em>${cs.length ? cs.map(c => `<button class="dcc${DCAM.placed.has(c) ? ' got' : ''}" data-dcc="${c}">${RK_R[R(c)]}</button>`).join('') : '<span class="dcvoid">—</span>'}</div>`; }).join('') + '</div>';
}
function dcamOpen(i) {   // 🎤 by voice only (camera dealing and tapping the cards were removed, the user, 2026-12-06)
  if (DCAM) { clearTimeout(DCAM.timer); vrecStop(DCAM); }
  let voice = true; try { voice = localStorage.getItem(DC_MODE) !== 'see'; } catch (e) {}
  if (i === 'teach') { i = 0; voice = true; }
  DLR.i = i; DLR.view = 'cam';
  DCAM = { timer: 0, placed: new Set(), last: null, shown: null, noCam: true, voice };
  if (voice && !vocab() && !VDEF[SET.lang]) DCAM.vteach = { i: 0, got: {}, pend: null };   // the names of the cards in this language first (a language without its own names here: zh)
  dcamDraw(); dcamWake(true);
  vrecStart();   // nothing is said aloud while teaching: the microphone would hear the phone
}
/* 🎤 Deal by voice (the user, 2026-12-06): the dealer says each card aloud; the phone shows it on its hand (North top…) and says the hand.
   The names of the cards differ by language, so they are first taught once in the language of the screen (each name is said once,
   what the phone heard is shown to confirm) and kept on the phone: localStorage bp-voice { <lang>: { s0..s3, r0..r12: [heard texts] } } */
const VOICE_KEY = 'bp-voice';
const VITEMS = [3, 2, 1, 0].map(su => 's' + su).concat([12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(r => 'r' + r));
// lower case in the language, without accents (the phone often hears "maca" for "maça", "kiz" for "kız": the user, 2026-12-07)
const vNorm = t => { let x = String(t || ''); try { x = x.toLocaleLowerCase(SET.lang || 'en'); } catch (e) { x = x.toLowerCase(); }
  x = x.replace(/ı/g, 'i').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}+/gu, '').replace(/й/g, 'и');
  return x.replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); };
/* a suit by its first two letters ("ma…" spades, "ku…" hearts, "ka…" diamonds, "si…" clubs in Turkish), when no other suit's
   name starts so and the word is not a card's name: { prefix: 's3', … } */
function vSuitPre(V) {
  const m = {}, bad = new Set();
  for (let su = 0; su < 4; su++) for (const p of vNames(V, 's' + su)) { const w = vNorm(p).split(' ')[0] || ''; if (w.length < 3) continue;
    const k = w.slice(0, 2); if (m[k] && m[k] !== 's' + su) bad.add(k); else m[k] = 's' + su; }
  bad.forEach(k => delete m[k]); return m;
}
/* the card names each language already knows (besides what the player taught: the user, 2026-12-07, taught the ace as "az",
   then said "sinek as" and it was not understood): suits clubs, diamonds, hearts, spades; ranks 2 … ace */
const VDEF = {
  tr: [['sinek', 'ispati'], ['karo'], ['kupa'], ['maça', 'maca', 'pik'], ['iki'], ['üç', 'uç'], ['dört', 'dort'], ['beş', 'bes'], ['altı', 'alti'], ['yedi'], ['sekiz'], ['dokuz'], ['on'], ['vale', 'bacak', 'oğlan', 'oglan'], ['kız', 'kiz', 'dam'], ['papaz', 'kral', 'şah'], ['as']],
  en: [['clubs', 'club'], ['diamonds', 'diamond'], ['hearts', 'heart'], ['spades', 'spade'], ['two'], ['three'], ['four'], ['five'], ['six'], ['seven'], ['eight'], ['nine'], ['ten'], ['jack', 'knave'], ['queen'], ['king'], ['ace']],
  no: [['kløver', 'klöver'], ['ruter'], ['hjerter'], ['spar'], ['to'], ['tre'], ['fire'], ['fem'], ['seks'], ['sju', 'syv'], ['åtte'], ['ni'], ['ti'], ['knekt'], ['dame'], ['konge'], ['ess']],
  de: [['kreuz'], ['karo'], ['herz'], ['pik'], ['zwei'], ['drei'], ['vier'], ['fünf'], ['sechs'], ['sieben'], ['acht'], ['neun'], ['zehn'], ['bube'], ['dame'], ['könig'], ['ass', 'as']],
  es: [['tréboles', 'trébol', 'trebol'], ['diamantes', 'diamante'], ['corazones', 'corazón', 'corazon'], ['picas', 'pica'], ['dos'], ['tres'], ['cuatro'], ['cinco'], ['seis'], ['siete'], ['ocho'], ['nueve'], ['diez'], ['jota', 'sota'], ['reina', 'dama'], ['rey'], ['as']],
  fr: [['trèfle', 'trefle'], ['carreau'], ['cœur', 'coeur'], ['pique'], ['deux'], ['trois'], ['quatre'], ['cinq'], ['six'], ['sept'], ['huit'], ['neuf'], ['dix'], ['valet'], ['dame'], ['roi'], ['as']],
  it: [['fiori'], ['quadri'], ['cuori'], ['picche'], ['due'], ['tre'], ['quattro'], ['cinque'], ['sei'], ['sette'], ['otto'], ['nove'], ['dieci'], ['fante', 'jack'], ['donna', 'regina'], ['re'], ['asso']],
  ru: [['трефы', 'трефа', 'крести'], ['бубны', 'буби'], ['червы', 'черви'], ['пики', 'пика'], ['два', 'двойка'], ['три', 'тройка'], ['четыре', 'четвёрка'], ['пять', 'пятёрка'], ['шесть', 'шестёрка'], ['семь', 'семёрка'], ['восемь', 'восьмёрка'], ['девять', 'девятка'], ['десять', 'десятка'], ['валет'], ['дама'], ['король'], ['туз']],
  pl: [['trefl', 'trefle'], ['karo'], ['kier'], ['pik'], ['dwa', 'dwójka'], ['trzy', 'trójka'], ['cztery', 'czwórka'], ['pięć', 'piątka'], ['sześć', 'szóstka'], ['siedem', 'siódemka'], ['osiem', 'ósemka'], ['dziewięć', 'dziewiątka'], ['dziesięć', 'dziesiątka'], ['walet'], ['dama'], ['król'], ['as']],
};
// the names of one item (s0…s3, r0…r12): taught first, then the language's own
function vNames(V, k) { const d = VDEF[SET.lang] || [], i = k[0] === 's' ? +k.slice(1) : 4 + +k.slice(1); return [...(V[k] || []), ...(d[i] || [])]; }
/* how far a heard word is from a name: 0 the same, 1 one letter of a kind swapped (vowel for vowel, s/z, c/ç, k/g, t/d, p/b,
   f/v, m/n: "un" for "on"), 2 any one letter swapped, added or missing ("az" for "as" too), else far (Infinity) */
const VSIM = ['aeiouy', 'sz', 'cj', 'kgq', 'td', 'pb', 'fv', 'mn'];
function vDist(a, b) {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 2) return Infinity;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length && a.slice(i + 1) === b.slice(i + 1)) return VSIM.some(g => g.includes(a[i]) && g.includes(b[i])) ? 1 : 2;
  return a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) ? 2 : Infinity;
}
function vAll() { try { return JSON.parse(localStorage.getItem(VOICE_KEY) || '{}') || {}; } catch (e) { return {}; } }
const vocab = () => vAll()[SET.lang || 'en'] || null;
const vItemTxt = i => { const k = VITEMS[i]; return k[0] === 's' ? SUIT[+k.slice(1)] : RK_R[+k.slice(1)]; };
function vExample() { const V = vocab(), d = VDEF[SET.lang]; return T('Say the suit and the card, e.g.') + (d ? ` "${d[3][0]} ${d[16][0]}"` : V && V.s3 && V.r12 ? ` "${V.s3[0]} ${V.r12[0]}"` : ' "♠ A"'); }
// a heard text → a card: the longest taught name of a suit and of a card that do not overlap (digits 2–10 are known in every language)
function vParse(alts) {
  const V = vocab() || {};
  // exact names first; then a word one letter apart that is near the name of one item only
  for (const fuzzy of [false, true]) for (const a of alts) {
    const w = vNorm(a).split(' ').filter(Boolean); if (!w.length) continue;
    const hits = [];
    for (const k of VITEMS) {
      const ph = vNames(V, k); if (k[0] === 'r' && +k.slice(1) <= 8) ph.push(String(+k.slice(1) + 2));
      for (const p of ph) { const q = vNorm(p).split(' ').filter(Boolean); if (!q.length) continue;
        for (let i = 0; i + q.length <= w.length; i++) { let c = 0;
          for (let j = 0; j < q.length && c < Infinity; j++) c += w[i + j] === q[j] ? 0 : fuzzy && !/^\d+$/.test(q[j]) ? vDist(w[i + j], q[j]) : Infinity;
          if (c < Infinity) hits.push({ k, i, n: q.length, c }); } }
    }
    // (fuzzy: at each place only the nearest names; near two different items at the same distance says nothing)
    const H = fuzzy ? hits.filter(h => !hits.some(o => o.i === h.i && o.n === h.n && (o.c < h.c || o.c === h.c && o.k !== h.k))) : hits;
    // fuzzy: a suit by its first two letters, on a word that is not already a card
    if (fuzzy) { const pre = vSuitPre(V); w.forEach((x, i) => { if (x.length >= 2 && pre[x.slice(0, 2)] && !H.some(h => h.i <= i && i < h.i + h.n)) H.push({ k: pre[x.slice(0, 2)], i, n: 1 }); }); }
    H.sort((x, y) => y.n - x.n);
    for (const su of H.filter(h => h.k[0] === 's')) {
      const rk = H.find(h => h.k[0] === 'r' && (h.i + h.n <= su.i || su.i + su.n <= h.i));
      if (rk) return +su.k.slice(1) * 13 + +rk.k.slice(1);
    }
  }
  return null;
}
function vrecStop(v) { if (!v) return; v.recOff = 1; clearTimeout(v.recT); clearInterval(v.wd); try { v.rec && v.rec.abort(); } catch (e) {} v.rec = null; }
/* the phone speaks with the microphone off (on Android the speech stopped the listening for good, the user, 2026-12-06: the first card
   was shown, the next one was not heard), then listens again */
function vSay(t) {
  const v = DCAM; if (!v || !v.voice) { dcamSay(t); return; }
  v.paused = 1; clearTimeout(v.recT); const r = v.rec; v.rec = null; try { r && r.abort(); } catch (e) {}
  dcamSay(t, () => { if (DCAM !== v) return; v.paused = 0; vrecStart(); });
}
function vrecMsg(t) { const v = DCAM; if (!v) return; v.heard = t; const el = $('dcHeard'); if (el) el.textContent = t; }
function vrecStart() {
  const v = DCAM; if (!v || !v.voice || v.rec) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { vrecMsg('🎤 ' + T('This phone cannot hear speech here: open BridgePlay in Chrome.')); return; }
  v.recOff = 0; if (v.paused) return;
  // a watchdog: a listening that neither hears nor ends within 12 s is stuck: start a new one
  if (!v.wd) v.wd = setInterval(() => { if (DCAM !== v) { clearInterval(v.wd); return; } if (v.recOff || v.paused) return;
    if (!v.rec || Date.now() - (v.recAt || 0) > 12000) { const o = v.rec; v.rec = null; try { o && o.abort(); } catch (e) {} vrecStart(); } }, 3000);
  const r = new SR(); v.recAt = Date.now(); r.lang = dcamLang(); r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
  r.onresult = e => { const res = e.results[e.results.length - 1]; if (!res) return; const alts = Array.from(res).map(x => x.transcript); if (DCAM === v) vHeard(alts); };
  r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { v.recOff = 1; vrecMsg('🎤 ' + T('The microphone is blocked: allow it in the site settings (the lock by the address).')); } };
  r.onend = () => { if (v.rec !== r) return; v.rec = null; if (DCAM === v && !v.recOff && !v.paused) { clearTimeout(v.recT); v.recT = setTimeout(vrecStart, 150); } };   // listening goes on
  v.rec = r; try { r.start(); } catch (e) { v.rec = null; clearTimeout(v.recT); v.recT = setTimeout(vrecStart, 800); }
}
function vHeard(alts) {
  const v = DCAM; if (!v) return;
  if (v.vteach) { const L = v.vteach; if (L.i >= VITEMS.length) return; L.pend = [...new Set(alts.map(vNorm).filter(Boolean))].slice(0, 4); if (L.pend.length) vteachInfo(); return; }
  const c = vParse(alts);
  if (c == null) { const t = vNorm(alts[0]); if (t && !SEAT.some(x => vNorm(x) === t)) vrecMsg('❓ "' + alts[0] + '"'); return; }   // not the phone hearing itself
  v.heard = '🎤 ' + dcamName(c);
  if (v.placed.has(c)) { v.shown = c; dcamInfo(c, true); vSay(SEAT[dcamSeat(c)]); return; }
  dcamPlace(c);
}
function vteachInfo() {
  const big = $('dcBig'), L = DCAM && DCAM.vteach; if (!big || !L) return;
  const end = L.i >= VITEMS.length, txt = end ? '' : vItemTxt(L.i), red = !end && (VITEMS[L.i] === 's1' || VITEMS[L.i] === 's2');
  const k = Math.min(L.i + 1, VITEMS.length), pct = Math.round(100 * Math.min(L.i, VITEMS.length) / VITEMS.length);
  big.innerHTML = `<div class="dcvt"><div class="dcvtop"><span>🎓 ${T('Teach the card names')}</span><b>${k}/${VITEMS.length}</b></div><div class="dcvbar"><i style="width:${pct}%"></i></div>
    <div class="dcvbody">${end ? `<div class="dcvdone">✓</div><b class="dcvend">${T('All the names are taught.')}</b><button class="btn gold dcteachsave" id="dcVSave">💾 ${T('Keep in memory')}</button>`
      : `<div class="dcvask">${T('Say the name of this aloud, in your language:')}</div><div class="dcvitem${red ? ' red' : ''}">${txt}</div>
    ${L.pend ? `<div class="dcvheard">${T('The phone heard')}: <b>${esc(L.pend[0])}</b></div><div class="dcteachb"><button class="btn" id="dcVRedo">↻ ${T('No, say again')}</button><button class="btn gold" id="dcVOk">✓ ${T('Right — next')}</button></div>`
      : `<div class="dcvheard dcvlisten">🎤 …</div>`}`}</div>
    <div class="dcteachb dcvnav"><button class="btn" id="dcVBack">‹ ${T('Back')}</button>${end ? '' : `<button class="btn" id="dcVSkip">${T('Skip')} ›</button>`}</div></div>`;
}
function vteachAnswer(ok) {
  const L = DCAM && DCAM.vteach; if (!L) return;
  if (ok && L.pend) L.got[VITEMS[L.i]] = L.pend;
  if (ok !== false) { L.i++; L.pend = null; } else L.pend = null;
  vteachInfo();
}
function vteachSave() {
  const L = DCAM && DCAM.vteach; if (!L) return;
  const A = vAll(), old = A[SET.lang || 'en'] || {}; A[SET.lang || 'en'] = Object.assign({}, old, L.got);
  try { localStorage.setItem(VOICE_KEY, JSON.stringify(A)); } catch (e) {}
  DCAM.vteach = null; DCAM.heard = '✓ ' + T('The names are kept: the phone remembers them.'); dcamDraw();
}
function dcamMove(d) { const k = DLR.i + d; if (k < 0 || k >= DLR.boards.length) return; dcamOpen(k); }
function dealerStep(d) {
  const D = DLR, n = D.boards.length; let k = D.i * 4 + D.h + d;
  if (k >= n * 4) { D.view = 'menu'; dealerDraw('✅ ' + T('All the boards are dealt.')); return; }
  k = Math.max(0, k); D.i = (k / 4) | 0; D.h = k % 4; dealerDraw();
}
function exportPBN(list) {
  const L = list.filter(e => e.deal); if (!L.length) { flash(T('No boards to save yet'), 2000); return; }
  saveFile(`bridge-${fileDay()}.pbn`, '% PBN 2.1\n% EXPORT\n' + L.map(e => pbnOf(e)).join('\n'));
}
/* the board number with this dealer and vulnerability (1–16) */
function boardFor(dealer, vul) { for (let b = 1; b <= 16; b++) if (dealerOf(b) === dealer && vulTag(b) === vul) return b; return dealer + 1; }
/* every deal in a PBN or LIN file: [{ hands, bn }] */
function readDealFile(txt) {
  const out = [];
  if (/\bmd\|/.test(txt)) {
    for (const m of txt.matchAll(/md\|(\d)([^|]*)\|([\s\S]*?)(?=md\||$)/g)) {
      const dl = (+m[1] + 1) % 4, parts = m[2].split(','), seats = [2, 3, 0, 1], hands = [null, null, null, null];
      parts.forEach((p, i) => { if (i < 4 && p) hands[seats[i]] = parseLinHand(p); });
      const sv = (m[3].match(/sv\|(\w)/) || [])[1] || 'o', bm = m[3].match(/ah\|Board (\d+)/);
      const vul = ({ o: 'None', n: 'NS', e: 'EW', b: 'All' })[sv.toLowerCase()] || 'None';
      out.push({ hands, bn: bm && dealerOf(+bm[1]) === dl && vulTag(+bm[1]) === vul ? +bm[1] : boardFor(dl, vul) });
    }
  } else {
    for (const rec of txt.split(/\n\s*\n|(?=\[Event )/)) {
      const tag = k => { const m = rec.match(new RegExp('\\[' + k + '\\s+"([^"]*)"\\]', 'i')); return m ? m[1] : null; };
      const deal = tag('Deal'); if (!deal) continue;
      const hands = parsePBN(deal); if (!hands) continue;
      const dl = Math.max(0, 'NESW'.indexOf((tag('Dealer') || 'N').toUpperCase())), vul = ({ none: 'None', love: 'None', '-': 'None', ns: 'NS', ew: 'EW', all: 'All', both: 'All' })[(tag('Vulnerable') || 'None').toLowerCase()] || 'None';
      const b = +(tag('Board') || 0);
      out.push({ hands, bn: b && dealerOf(b) === dl && vulTag(b) === vul ? b : boardFor(dl, vul) });
    }
  }
  // a missing fourth hand gets the cards left over; only complete deals are kept
  return out.filter(d => {
    const used = new Set(d.hands.flat().filter(c => c != null)), empty = d.hands.map((h, s) => h && h.length ? -1 : s).filter(s => s >= 0);
    if (empty.length === 1) d.hands[empty[0]] = [...Array(52).keys()].filter(c => !used.has(c));
    return d.hands.every(h => h && h.length === 13) && new Set(d.hands.flat()).size === 52;
  });
}
function parseLinHand(p) {
  const h = []; let s = -1;
  for (const ch of p.toUpperCase()) { if ("SHDC".includes(ch)) { s = SL.indexOf(ch); continue; } const r = RK.indexOf(ch); if (s >= 0 && r >= 0) h.push(s * 13 + r); }
  return h;
}
async function importDeals(file) {
  try {
    const list = readDealFile(await file.text());
    if (!list.length) { showDealEntry(T('No deals found in this file.')); return; }
    ui.dealQ = { list, i: 0 };
    ui.photoHands = null; ui.photoMsg = null; ui.dealForm = null; closeOv();
    newBoard(list[0].hands, list[0].bn);
    flash(T('{0} deals read from the file. Deal 1 of {0}.', list.length), 2500);
  } catch (e) { showDealEntry(e.message); }
}
/* the next deal from the file; false when there is none left */
function nextFileDeal() {
  const q = ui.dealQ; if (!q) return false;
  q.i++; if (q.i >= q.list.length) { ui.dealQ = null; newBoard(); flash(T('That was the last deal from the file.'), 2500); return true; }
  newBoard(q.list[q.i].hands, q.list[q.i].bn);
  flash(T('Deal {0} of {1} from the file.', q.i + 1, q.list.length), 2000);
  return true;
}
function showDealEntry(err) {
  const v = ui.dealForm || { pbn: '', h: ['', '', '', ''], dealer: 0, vul: 0 };
  ui.dealForm = v;
  const seg = (name, opts, cur) => `<div class="seg" data-seg="${name}">${opts.map(([val, l]) => `<button data-v="${val}" class="${String(cur) === String(val) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  openOv('deal', `<h2>${T('Enter a deal')}</h2>
   <div class="row2"><label class="btn gold" for="dPhoto" role="button">📷 ${T('Read from a photo or screenshot')}</label><input type="file" id="dPhoto" accept="image/*" hidden></div>
   <div class="row2"><label class="btn" for="dFile" role="button">📄 ${T('Open a PBN or LIN file')}</label><input type="file" id="dFile" accept=".pbn,.lin,.txt,text/plain" hidden></div>
   <div class="muted">${T('Works with the end-of-board screen of your bridge app (four open hands) and with hand records that list ♠ ♥ ♦ ♣ for each hand. The picture is only read on this device: it is not saved or uploaded, and it is cleared from memory as soon as the cards are read. The cards it reads appear below as a code — check them before you play.')} ${T('You can also type the hands: spades.hearts.diamonds.clubs, e.g.')} <b>AKQ2.K73.J5.T942</b> (T = 10). ${T('Leave one hand empty and it is filled with the remaining cards.')}</div>
   ${ui.photoMsg ? `<div class="${ui.photoErr ? "err" : "okmsg"}">${ui.photoMsg}</div>` : ""}
   ${ui.photoHands ? dealHtml(ui.photoHands.map(h => h || []), U()) : ""}
   <div class="grp"><span>${T('PBN code (optional)')}</span><input id="dPbn" class="tok wide" placeholder="N:AKQ2.K73.J5.T942 ..." value="${v.pbn.replace(/"/g, '&quot;')}"></div>
   ${[0, 1, 2, 3].map(s => `<div class="grp"><span>${SEAT[s]}</span><input id="dH${s}" class="tok wide" placeholder="AKQ2.K73.J5.T942" value="${v.h[s].replace(/"/g, '&quot;')}"></div>`).join('')}
   <div class="grp"><span>${T('Dealer')}</span>${seg('ddealer', [0, 1, 2, 3].map(s => [s, SEAT[s]]), v.dealer)}</div>
   <div class="grp"><span>${T('Vulnerable')}</span>${seg('dvul', [[0, T('None')], [1, SEAT_AB[0] + '-' + SEAT_AB[2]], [2, SEAT_AB[1] + '-' + SEAT_AB[3]], [3, T('Both')]], v.vul)}</div>
   ${err ? `<div class="err">${err}</div>` : ''}
   <div class="row2"><button class="btn gold" id="dPlay">${T('Play this deal')}</button><button class="btn new" id="dWatch">🤖 ${T('Let the robots play it')}</button></div>
   <div class="muted">${T('Let the robots play it: the four hands are open, the robots bid and play slowly, and you watch. It does not count for your rating.')}</div>
   <div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
async function readPhoto(file) {
  readDealForm();
  ui.photoMsg = T("Reading the picture…"); ui.photoErr = false; ui.photoHands = null; showDealEntry();
  await new Promise(r => setTimeout(r, 30));
  try {
    const r = await Photo.read(file);
    const counts = r.hands.map((h, s) => SEAT[s] + ' ' + (h ? h.length : 0));
    const total = r.hands.reduce((a, h) => a + (h ? h.length : 0), 0);
    ui.dealForm.pbn = r.pbn; ui.dealForm.h = ["", "", "", ""]; ui.photoHands = r.hands;
    // the dealer (the seat in the black disc) and the vulnerability (the red triangles), when the picture shows them
    if (r.dealer != null) ui.dealForm.dealer = r.dealer; if (r.vul != null) ui.dealForm.vul = r.vul;
    const full = r.hands.filter(h => h && h.length === 13).length;
    ui.photoErr = full < 3;
    ui.photoMsg = (full >= 3 ? T('Read {0} cards ({1}). Check the code, then press Play this deal.', total, counts.join(', ')) : T('Only part of the deal could be read ({0}). Fix the code below before playing.', counts.join(', ')));
  } catch (e) { ui.photoErr = true; ui.photoMsg = e.message; }
  showDealEntry();
}
function readDealForm() {
  const v = ui.dealForm; if (!$('dPbn')) return v;
  v.pbn = $('dPbn').value; for (let s = 0; s < 4; s++) v.h[s] = $('dH' + s).value; return v;
}
function startEnteredDeal(watch) {
  const v = readDealForm();
  try {
    let hands = v.pbn.trim() ? parsePBN(v.pbn) : v.h.map(parseHand);
    if (!hands) throw new Error(T('Could not read the PBN code. It should look like N:AKQ2.K73.J5.T942 … with four hands.'));
    const used = new Set(), empty = [];
    hands.forEach((h, s) => { if (!h) { empty.push(s); return; } for (const c of h) { if (used.has(c)) throw new Error(T('The card {0} appears twice.', RTXT[R(c)] + SUIT[S(c)])); used.add(c); } });
    if (empty.length === 1) hands[empty[0]] = [...Array(52).keys()].filter(c => !used.has(c));
    else if (empty.length) throw new Error(T('Enter at least three hands.'));
    hands.forEach((h, s) => { if (h.length !== 13) throw new Error(T('{0} has {1} cards, it needs 13.', SEAT[s], h.length)); });
    let bn = 1; for (let b = 1; b <= 16; b++) if (dealerOf(b) === v.dealer && vulOf(b, 0) === (v.vul === 1 || v.vul === 3) && vulOf(b, 1) === (v.vul === 2 || v.vul === 3)) { bn = b; break; }
    ui.photoHands = null; ui.photoMsg = null; ui.dealForm = null;
    closeOv(); newBoard(hands, bn); G.undo = 1; save();   // a deal you know: practice, not scored
    if (watch) { G.watch = true; clearTimeout(timer); render(); tick(); flash('🤖 ' + T('The robots are playing this deal — watch'), 2500); }
  } catch (e) { showDealEntry(e.message); }
}

const kindOf = e => e.kind || (e.tour || e.tprac ? 't' : e.online ? 'o' : 'r');
const KIND_TIP = { t: 'Played in a tournament', o: 'Played at an online table', r: 'Played offline, with robots' };
const kindMark = e => { const k = kindOf(e), tip = T(KIND_TIP[k]) + (k === 't' && e.tn ? ': ' + e.tn : ''); return `<span class="kmark" title="${esc(tip)}">${k === 't' ? '🏆' : k === 'o' ? '🌐' : '🤖'}</span>${e.undo ? `<span class="kmark" title="${esc(T('Taken back: practice, not scored'))}">↩</span>` : ''}`; };
/* the weekly report: this week against the week before, from the boards on this device — the score, the tricks the
   coach found lost in the play (declarer and defence), how often the auction reached the field's contract, the most
   frequent kinds of mistake, and one piece of advice */
const COACH_CAT = { lead: 'Opening and other leads', ruff: 'Ruffing', noruff: 'Ruffing too soon', honour: 'Keeping honours', discard: 'Discards', second: 'Second hand low', third: 'Third hand high', win: 'Taking a trick', duck: 'Ducking', card: 'Choice of card in a suit' };
function coachCat(x) {
  const k = x.k || '', b = x.kb || '', place = +String(x.ctx || '').slice(2);
  if (S(x.c) === S(x.b) && k === b) return 'card';
  if (place === 0) return 'lead';
  if (b === 'R') return 'ruff';
  if (k === 'R') return 'noruff';
  if (k === 'dh' && b === 'dx') return 'honour';
  if (k[0] === 'd' && b[0] === 'd') return 'discard';
  if (place === 1 && k === 'W' && b !== 'W') return 'second';
  if (place === 2 && b === 'W') return 'third';
  if (b === 'W') return 'win';
  if (k === 'W') return 'duck';
  return 'card';
}
function weekStats(L) {
  const sc = L.filter(e => e.imp != null), ana = L.filter(e => Array.isArray(e.ana) && e.c);
  const mine = e => sideOf(e.c.decl) === sideOf(e.seat), lost = e => e.ana.reduce((n, x) => n + x.lost, 0);
  const dA = ana.filter(mine), fA = ana.filter(e => !mine(e)), cmp = L.filter(e => e.norm && e.c != null);
  const cats = {}; for (const e of ana) for (const x of e.ana) { const c = coachCat(x); cats[c] = (cats[c] || 0) + x.lost; }
  const avg = (A, f) => A.length ? A.reduce((n, e) => n + f(e), 0) / A.length : null;
  return { n: L.length, imp: avg(sc, e => e.imp), mp: avg(sc.filter(e => e.mp != null), e => e.mp), decl: avg(dA, lost), dn: dA.length, def: avg(fA, lost), fn: fA.length,
    same: cmp.length ? 100 * cmp.filter(e => e.norm === conKey(e.c)).length / cmp.length : null, cats };
}
function weekHtml() {
  const now = Date.now(), D = 7 * 864e5, L = HIST.filter(e => !e.passed || e.c);
  const a = weekStats(L.filter(e => (e.ts || 0) > now - D)), b = weekStats(L.filter(e => (e.ts || 0) > now - 2 * D && (e.ts || 0) <= now - D));
  if (!a.n) return `<div class="muted">${T('No boards this week yet: play a few and your report appears here.')}</div>`;
  const f1 = v => v == null ? '—' : (Math.round(v * 10) / 10).toFixed(1), fs = v => v == null ? '—' : fmtSigned(Math.round(v * 100) / 100), fp = v => v == null ? '—' : Math.round(v) + '%';
  // better or worse than last week (for the tricks lost, fewer is better)
  const arrow = (x, y, lowGood) => x == null || y == null || Math.abs(x - y) < 1e-9 ? '' : ((x > y) !== !!lowGood ? ' <b class="pos">▲</b>' : ' <b class="neg">▼</b>');
  const row = (name, x, y, f, low) => `<tr><td>${name}</td><td class="n">${f(x)}${arrow(x, y, low)}</td><td class="n">${f(y)}</td></tr>`;
  const top = Object.entries(a.cats).sort((p, q) => q[1] - p[1]).slice(0, 3);
  // the advice: the weakest part this week
  let tip = '';
  if (a.decl != null && a.def != null) tip = a.decl > a.def + 0.3 ? T('Most tricks went in your declarer play: plan the whole hand before the first card (count your winners and losers).') : a.def > a.decl + 0.3 ? T('Most tricks went in defence: think about the opening lead and watch your partner\'s signals.') : '';
  if (!tip && top.length) tip = T('Your most frequent mistake: {0}. The coach\'s tips after each board show the right card.', T(COACH_CAT[top[0][0]]));
  if (!tip && a.same != null && a.same < 50) tip = T('Your auctions often end in another contract than the field\'s: practise your system\'s bidding.');
  return `<div class="resscroll"><table class="res"><thead><tr><th></th><th class="n">${T('This week')}</th><th class="n">${T('Last week')}</th></tr></thead><tbody>
    ${row(T('Boards'), a.n, b.n, v => v == null ? '—' : String(v))}
    ${row('IMP / ' + T('Bd'), a.imp, b.imp, fs)}
    ${row('MP %', a.mp, b.mp, fp)}
    ${row(T('Tricks lost as declarer'), a.decl, b.decl, f1, true)}
    ${row(T('Tricks lost in defence'), a.def, b.def, f1, true)}
    ${row(T('Same contract as the field'), a.same, b.same, fp)}
    </tbody></table></div>
    <div class="muted">${T('Tricks lost: per board the coach checked (double dummy), {0} as declarer and {1} in defence this week.', a.dn, a.fn)}</div>
    ${top.length ? `<div class="grp"><span>${T('Most frequent mistakes this week')}</span>${top.map(([k, v]) => `<div class="anarow">${T(COACH_CAT[k])} <b class="neg">−${v}</b></div>`).join('')}</div>` : ''}
    ${tip ? `<div class="okmsg">💡 ${tip}</div>` : ''}`;
}
function showResults() {
  const adm = typeof Net !== 'undefined' && Net.isAdmin();
  const per = Store.periods(HIST), isImp = SET.mode === 'IMP', tab = ui.resTab === 'robot' && !adm ? 'list' : ui.resTab;   // the robots' tab: the administrator only
  let body;
  if (tab === 'robot') {
    const rr = robotRating();
    const rows = RHIST.slice(-100).reverse().map(e => { const v = e.dd ? e.dd.norm : null, d = robotImp(e), k = e.normC ? conKey(e.normC) : null;
      const tr = k && e.fieldList ? e.fieldList.filter(t => t.k === k && t.t != null).map(t => t.t).join(' ') : '';
      return `<tr><td>${new Date(e.ts || 0).toLocaleDateString()}</td><td>${e.board}</td><td>${k || '…'}</td><td class="n">${tr || '…'}</td><td class="n">${v == null ? '…' : v}</td><td class="n">${d == null ? '' : `<b class="${d < 0 ? 'neg' : d > 0 ? 'pos' : ''}">${fmtSigned(Math.round(d * 10) / 10)}</b>`}</td></tr>`; }).join('');
    body = `<div class="okmsg">🤖 ${T('Robot rating')}: <b>${rr.n ? rr.rt : '—'}</b> · ${T('{0} boards', rr.n)}${rr.n ? ' · ' + fmtSigned(Math.round(rr.avg * 100) / 100) + ' IMP / ' + T('Bd') : ''}</div>
      <div class="muted">${T('The deals you let the robots play (they play them with every hand open, double dummy): not in your Results or your rating. The rating: the same deal is also played at four expert robot tables the normal way; their declarer\'s tricks against double dummy, in IMPs.')}</div>
      <div class="resscroll"><table class="res"><thead><tr><th>${T('Date')}</th><th>${T('Bd')}</th><th>${T('Contract')}</th><th class="n">${T('Tr')}</th><th class="n">DD</th><th class="n">IMP</th></tr></thead><tbody>${rows || `<tr><td colspan="6">${T('No deals given to the robots yet. Enter a deal, then Let the robots play it.')}</td></tr>`}</tbody></table></div>`;
  } else if (tab === 'week') {
    body = weekHtml();
  } else if (tab === 'stats') {
    body = `<div class="resscroll"><table class="res"><thead><tr><th>${T('Period')}</th><th class="n">${T('Boards')}</th><th class="n">IMP</th><th class="n">IMP/${T('Bd')}</th><th class="n">MP %</th><th class="n">${T('Points')}</th></tr></thead><tbody>${per.map(p => `<tr><td>${T(p.name)}</td><td class="n">${p.n}</td><td class="n">${p.scored ? fmtSigned(p.impSum) : "—"}</td><td class="n">${p.impAvg != null ? fmtSigned(p.impAvg) : "—"}</td><td class="n">${p.mpAvg != null ? p.mpAvg : "—"}</td><td class="n">${fmtSigned(p.pts)}</td></tr>`).join("")}</tbody></table></div>
     <div class="muted">${T('Every board is also played at 4 expert robot tables. IMP: your result against each table, averaged (cross-IMPs). MP: the percentage of the field you beat.')}</div>`;
  } else {
    const rows = HIST.slice(-100).reverse().map(e => `<tr class="rev" data-rev="${e.id}"><td>${kindMark(e)} ${new Date(e.ts || 0).toLocaleDateString()}${e.tn ? `<small class="rtn">${esc(e.tn)}</small>` : ''}</td><td>${e.board}</td><td>${e.passed ? T('Pass') : conKey(e.c)}</td><td>${e.passed ? '' : e.tricks}</td><td class="n">${fmtSigned(e.us || 0)}</td><td class="n">${e.imp == null ? "—" : fmtSigned(e.imp)}</td><td class="n">${e.mp == null ? "—" : e.mp + "%"}</td></tr>`).join('');
    body = `<div class="muted">${T('Tap a board to see the auction and how it was played.')}</div><div class="muted kkey">🏆 ${T('tournament')} · 🌐 ${T('online table')} · 🤖 ${T('offline')}</div><div class="resscroll"><table class="res"><thead><tr><th>${T('Date')}</th><th>${T('Bd')}</th><th>${T('Contract')}</th><th>${T('Tr')}</th><th class="n">${T('Score')}</th><th class="n">IMP</th><th class="n">MP</th></tr></thead><tbody>${rows || `<tr><td colspan="7">${T('No boards played yet.')}</td></tr>`}</tbody></table></div>`;
  }
  openOv('res', `<h2>${T('Results')}</h2><div class="seg" data-seg="restab"><button data-v="list" class="${tab === 'list' ? 'on' : ''}">${T('Board list')}</button><button data-v="stats" class="${tab === 'stats' ? 'on' : ''}">${T('Statistics')}</button><button data-v="week" class="${tab === 'week' ? 'on' : ''}">📈 ${T('My week')}</button>${adm ? `<button data-v="robot" class="${tab === 'robot' ? 'on' : ''}">🤖 ${T('Robots')}</button>` : ''}</div>${body}<div class="row2"><button class="btn" id="rPbn">💾 ${T('Save as PBN file')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}

/* replay of a finished board, one card at a time: ui.revStep cards have been played.
   The hands sit round the table (you at the bottom) and the current trick lies in the middle. */
function revPlayHtml(e) {
  const flat = e.pl.flat(), n = flat.length, k = Math.max(0, Math.min(ui.revStep || 0, n));
  const trump = e.c.strain < 4 ? e.c.strain : -1, decl = sideOf(e.c.decl);
  const win = t => E.trickWinner(t.map(([s, c]) => ({ s, c })), trump);
  const played = new Set(flat.slice(0, k).map(x => x[1]));
  const ti = k ? Math.floor((k - 1) / 4) : -1, trick = ti < 0 ? [] : e.pl[ti].slice(0, k - ti * 4);
  let t1 = 0, t2 = 0;
  for (let i = 0; i < e.pl.length && (i + 1) * 4 <= k; i++) { if (sideOf(win(e.pl[i])) === decl) t1++; else t2++; }
  const w = trick.length === 4 ? win(trick) : -1, next = k < n ? flat[k][0] : -1;
  const pos = ['s', 'w', 'n', 'e'], rel_ = s => (s - e.seat + 4) % 4;
  const hand = s => {
    const left = e.deal[s].filter(c => !played.has(c));
    const tag = s === e.c.decl ? ' · ' + T('Decl') : s === pd(e.c.decl) ? ' · ' + T('Dummy') : '';
    return `<div class="h ${pos[rel_(s)]}${s === next ? ' turn' : ''}"><b>${SEAT[s]}${s === e.seat && !e.robot ? ' (' + T('you') + ')' : ''}${tag}</b>${ORDER.map(su => { const cs = E.desc(E.inSuit(left, su)); return `${symHtml(su)} ${cs.length ? cs.map(c => RTXT[R(c)]).join(' ') : '—'}`; }).join('<br>')}</div>`;
  };
  const mid = `<div class="rtrick" data-rs="next">${trick.map(([s, c]) => `<span class="rc ${pos[rel_(s)]}${s === w ? ' win' : ''}">${RTXT[R(c)]}${symHtml(S(c))}</span>`).join('')}</div>`;
  const tally = `${T('declarer')} ${t1}, ${T('defence')} ${t2}`;
  const status = k === 0 ? `${T('Opening lead')}: ${SEAT[next]}` : k >= n ? `${T('End of play')} · ${tally}${n < 52 ? ' · ' + T('the rest was claimed') : ''}`
    : `${T('Trick {0} of {1}', ti + 1, e.pl.length)} · ${tally}${w >= 0 ? ' · ' + T('won by {0}', SEAT[w]) : ''}`;
  return `<div class="deal replay">${[0, 1, 2, 3].map(hand).join('')}${mid}</div>
    <div class="rstat">${status}</div>
    <div class="rctl"><button class="btn" data-rs="first" ${k ? '' : 'disabled'}>⏮</button><button class="btn" data-rs="prev" ${k ? '' : 'disabled'}>◀</button>
      <button class="btn gold" data-rs="auto">${ui.revTimer ? T('Pause') : T('Play')}</button>
      <button class="btn" data-rs="next" ${k < n ? '' : 'disabled'}>▶</button><button class="btn" data-rs="last" ${k < n ? '' : 'disabled'}>⏭</button></div>`;
}
const revRec = () => ui.overlay === 'frev' ? ui.fRec : HIST.find(h => h.id === ui.revId);
function revStep(a) {
  const e = revRec(); if (!e || !e.pl) return;
  const n = e.pl.flat().length, k = ui.revStep || 0;
  if (a === 'auto') { if (ui.revTimer) stopRev(); else { if (k >= n) ui.revStep = 0; ui.revTimer = setInterval(() => { if ((ui.revStep || 0) >= n || ui.overlay !== 'rev' && ui.overlay !== 'frev') { stopRev(); return; } ui.revStep++; revDraw(); }, 900); } }
  else { stopRev(); ui.revStep = a === 'first' ? 0 : a === 'last' ? n : a === 'prev' ? Math.max(0, k - 1) : Math.min(n, k + 1); }
  revDraw();
}
function stopRev() { clearInterval(ui.revTimer); ui.revTimer = null; }
function revDraw() { const e = revRec(), el = $('revPlay'); if (e && el) el.innerHTML = revPlayHtml(e); }

/* a finished board from Results: the four hands, the auction (tap a call for its meaning) and every trick */
/* a finished board looked at again: the contract double dummy (worked out now in a worker when the board was left
   before it was ready) */
// the contract double dummy, shown large: how many tricks it takes with every hand open, and whether it makes
function ddBox(c, v) {
  const d = v == null ? null : v - (c.level + 6);
  const res = v === undefined ? `<span class="ddres">${T('calculating…')}</span>` : v === null ? `<span class="ddres">${T('not available')}</span>`
    : `<b class="ddn">${v}</b><span class="ddres">${T('{0} tricks', v).replace(String(v), '').trim()}</span><span class="ddchip ${d >= 0 ? 'ok' : 'no'}">${d >= 0 ? T('makes') + (d ? ' +' + d : '') : T('down {0}', -d)}</span>`;
  return `<div class="ddbox"><div class="ddhd">🎯 ${T('Your contract')} · ${T('double dummy')}</div><div class="ddrow"><span class="ddc">${conKey(c)}</span>${res}</div></div>`;
}
function revDdHtml(e) {
  if (!e.c || !e.deal) return '';
  const v = e.dd && e.dd.you;
  if (v == null && !(e.dd && e.dd.you === null)) {
    if (ui.revDd !== e.id) {
      ui.revDd = e.id;
      const got = t => { e.dd = { ...(e.dd || {}), you: t }; Store.saveRec(e); if (ui.overlay === 'rev' && ui.revId === e.id) showReview(e.id); };
      const w = Field.mk();
      if (w) { w.onmessage = m => { const d = m.data || {}; if (d.type === 'dd' || d.type === 'error') { w.terminate(); got(d.type === 'dd' ? d.t : null); } }; w.onerror = () => { w.terminate(); got(null); }; w.postMessage({ type: 'dd', id: e.id, key: 'you', deal: e.deal, c: e.c, limit: 1.2e8 }); }
      else setTimeout(() => got(E.ddContract(e.deal, e.c, 1.5e6)), 50);
    }
    return ddBox(e.c, undefined);
  }
  return v == null ? '' : ddBox(e.c, v);
}
function showReview(id, sel) {
  const e = HIST.find(h => h.id === id); if (!e) return;
  ui.revId = id; const hi = HIST.findIndex(h => h.id === id);
  const dealer = e.dealer != null ? e.dealer : dealerOf(e.board);
  const auc = (e.auc || []).map(([seat, call]) => ({ seat, call }));
  const cards = sideCards();
  auc.forEach((a, i) => { a.m = E.explainCall(auc.slice(0, i), a.seat, a.call, cards); });
  const aucHtml = e.auc
    ? `<div class="auction">${auctionTable(auc, false, { board: e.board, dealer, seat: e.seat, sel })}</div>` +
      (sel != null && auc[sel] ? `<div class="expl">${explHtml(auc[sel])}</div>` : `<div class="muted tap">${T('Tap a call to see what it means')}</div>`)
    : `<div class="muted">${T('The auction was not saved for this board (played before this feature was added).')}</div>`;
  const canPlay = e.pl && e.pl.length && e.c && e.deal;
  const playHtml = canPlay ? `<div class="grp"><span>${T("The play — tap ▶ (or the table) to play the next card")}</span><div id="revPlay">${revPlayHtml(e)}</div></div>`
    : (e.passed ? '' : `<div class="muted">${T('The play was not saved for this board (played before this feature was added).')}</div>`);
  openOv('rev', `<h2>${T('Board')} ${e.board}</h2><div class="big">${resultLine(e)}</div>
    ${revDdHtml(e)}
    ${canPlay ? '' : e.deal ? dealHtml(e.deal, e.seat) : ''}
    ${playHtml}
    ${anaHtml(e)}
    <div class="grp"><span>${T('Auction')}</span>${aucHtml}</div>
    <div class="row2"><button class="btn" data-revgo="-1" ${hi > 0 ? '' : 'disabled'}>◀ ${T('Previous deal')}</button><button class="btn" data-revgo="1" ${hi >= 0 && hi < HIST.length - 1 ? '' : 'disabled'}>${T('Next deal')} ▶</button></div>
    ${e.deal && !e.tour ? `<div class="row2">${e.champ ? "" : `<button class="btn" id="oRevReplay">🔁 ${T("Replay this deal")}</button>`}<button class="btn" id="oRevPbn">💾 PBN</button><button class="btn" id="oRevLin">💾 LIN</button></div>` : ""}
    ${rbNoteHtml(e)}
    <div class="row2"><button class="btn" id="oRevCopy">📋 ${T('Copy for analysis')}</button></div>
    <div class="row2"><button class="btn" id="oRevBack">${T('Back to the list')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
/* one robot table of the board just played: how the robots bid it and played it, card by card */
function showFieldTable(i, sel) {
  const e = G && G.result, f = G && G.field, t = f && f.tables[i]; if (!e || !t || !t.pl) return;
  const rec = ui.fIdx === i && ui.fRec && ui.fRec.id === e.id ? ui.fRec : { id: e.id, board: e.board, seat: e.seat, deal: G.deal, c: t.c, tricks: t.tricks, us: sideOf(e.seat) === 0 ? t.ns : -t.ns, pl: t.pl, auc: t.auc, robot: true };
  ui.fIdx = i; ui.fRec = rec;
  const dealer = dealerOf(e.board), cards = sideCards();
  const auc = (t.auc || []).map(([seat, call]) => ({ seat, call }));
  auc.forEach((a, k) => { a.m = E.explainCall(auc.slice(0, k), a.seat, a.call, cards); });
  openOv('frev', `<h2>${T('Board')} ${e.board} · ${T('Robot tables')} ${i + 1}</h2><div class="big">${resultLine(rec)}</div>
    <div class="grp"><span>${T("The play — tap ▶ (or the table) to play the next card")}</span><div id="revPlay">${revPlayHtml(rec)}</div></div>
    <div class="grp"><span>${T('Auction')}</span><div class="auction">${auctionTable(auc, false, { board: e.board, dealer, seat: e.seat, sel })}</div>${sel != null && auc[sel] ? `<div class="expl">${explHtml(auc[sel])}</div>` : `<div class="muted tap">${T('Tap a call to see what it means')}</div>`}</div>
    <div class="row2"><button class="btn" id="oFtCopy">📋 ${T('Copy for analysis')}</button></div>
    <div class="row2"><button class="btn" id="oFtBack">◀ ${T('Back')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
/* the boards played today, from the table: contract, result, score, IMPs and MP against the
   robot field, with the totals; tap a board to replay it */
function showHist() {
  const sod = new Date(); sod.setHours(0, 0, 0, 0);
  const L = HIST.filter(e => (e.ts || 0) >= sod.getTime()).slice(-60);
  const sc = L.filter(e => e.imp != null), imp = Math.round(sc.reduce((a, e) => a + e.imp, 0) * 10) / 10;
  const mp = sc.length ? Math.round(sc.reduce((a, e) => a + e.mp, 0) / sc.length * 10) / 10 : null;
  const pts = L.reduce((a, e) => a + (e.us || 0), 0);
  const rows = L.slice().reverse().map(e => `<tr class="rev" data-rev="${e.id}" data-from="hist"><td>${e.board}</td><td>${e.passed ? T('Pass') : conKey(e.c)}</td><td>${e.passed ? '' : (e => { const d = e.tricks - (e.c.level + 6); return d >= 0 ? (d ? '+' + d : '=') : d; })(e)}</td><td class="n">${fmtSigned(e.us || 0)}</td><td class="n">${e.imp != null ? fmtSigned(e.imp) : '…'}</td><td class="n">${e.mp != null ? e.mp + '%' : '…'}</td></tr>`).join('');
  openOv('hist', `<h2>📜 ${T('History')}</h2><div class="muted">${T('Boards played today — tap one to see the hands, the auction and the play.')}</div>
    ${L.length ? `<div class="resscroll"><table class="res"><thead><tr><th>${T('Bd')}</th><th>${T('Contract')}</th><th></th><th class="n">${T('Score')}</th><th class="n">IMP</th><th class="n">MP</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr><td colspan="3"><b>${T('Total')}</b> · ${L.length}</td><td class="n"><b>${fmtSigned(pts)}</b></td><td class="n"><b>${sc.length ? fmtSigned(imp) : '—'}</b></td><td class="n"><b>${mp != null ? mp + '%' : '—'}</b></td></tr></tfoot></table></div>`
      : `<div class="muted">${T('No boards yet today.')}</div>`}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}

/* ================= events ================= */
// what you type as an alert is kept while the bidding box is redrawn
document.addEventListener('input', e => { if (e.target && e.target.id === 'alTxt') ui.alertTxt = e.target.value; if (e.target && e.target.id === 'plQ') { ui.plQ = e.target.value; ui.plFocus = 1; showPlayers(); } });
document.addEventListener('change', e => {
  if (e.target.id === 'bhSys') { BH.sys = e.target.value; showBidHelp(); return; }
  if (e.target.dataset && e.target.dataset.plk) { const s = ui.plSel || (ui.plSel = new Set()), k = e.target.dataset.plk; if (e.target.checked) s.add(k); else s.delete(k); ui.plFocus = 0; showPlayers(); return; }
  const t = e.target;
  if (t.dataset.conv) {
    const k = t.dataset.conv, c = E.CONVS.find(y => y.k === k);
    SET.conv[k] = t.checked;
    if (t.checked && c) E.convOff(c.k).forEach(o => { SET.conv[o] = false; });
    if (!t.checked && pracList().includes(k)) SET.practice = pracList().filter(x => x !== k).join(',');   // taken off the card: no longer practised
    Store.saveSettings(SET); save(); if (ui.overlay === "set") showSettings(); else if (ui.overlay === 'cardconv') { render(); showCardConv(); } else if (ui.overlay === 'rton') rtOnline(); else if (ui.overlay === 'bosys') document.querySelectorAll('#ov [data-conv]').forEach(x => { x.checked = !!SET.conv[x.dataset.conv]; }); else render();
  }
  if (t.dataset.tinv != null && ui.tsel) { if (t.checked) ui.tsel.names.add(t.dataset.tinv); else ui.tsel.names.delete(t.dataset.tinv); return; }
  // your own player card: level, country and a few words, sent with your profile
  if (t.id === 'pSys') { setSys(t.value); Store.saveSettings(SET); save(); Net.shareInfo(); render(); showPlayer(myNm() || T('You')); return; }
  if (t.id === 'pClub') { SET.club = t.value.trim().replace(/\s+/g, ' ').slice(0, 24); Store.saveSettings(SET); save(); Net.shareInfo(); showPlayer(myNm() || T('You')); return; }
  if (t.id === 'pCline') { SET.cline = t.value.trim().slice(0, 300); Store.saveSettings(SET); save(); Net.shareInfo(); flash('✓', 800); return; }   // your convention line, written by hand
  if (t.id === 'pLvl' || t.id === 'pCtry') { SET[{ pLvl: 'lvl', pCtry: 'ctry' }[t.id]] = t.value; Store.saveSettings(SET); save(); Net.shareInfo(); showPlayer(myNm() || T('You')); return; }
  if (t.id === 'hLang' || t.id === 'sLang') { SET.lang = t.value; SET.langAuto = false; applyLang(); Store.saveSettings(SET); save(); render(); if (t.id === 'sLang') { const L = t.value; showSettings(); loadLang(L).then(() => { if (SET.lang === L && ui.overlay === 'set') showSettings(); }); } return; }
  if (t.id === 'hSys') { setSys(t.value); Store.saveSettings(SET); save(); render(); flash(E.sysOf(t.value).n + ' — ' + T('your robot partner bids it too'), 2400); return; }
  if (t.id === 'hName') { try { localStorage.setItem('bridge-table-name', t.value.trim().slice(0, 20)); } catch (e) {} return; }
  if (t.id === 'dPhoto' && t.files && t.files[0]) { readPhoto(t.files[0]); t.value = ''; return; }
  if (t.dataset.dlrk !== undefined) { const n = document.querySelectorAll('[data-dlrk]:checked').length, el = $('dlrKn'); if (el) el.textContent = n ? '(' + n + ')' : ''; return; }
  if (t.id === 'dlrFile' && t.files && t.files[0]) { const f = t.files[0]; t.value = ''; dealerFile(f); return; }
  if (t.id === 'dFile' && t.files && t.files[0]) { importDeals(t.files[0]); t.value = ''; return; }
  if (t.id === 'tFile' && t.files && t.files[0]) { const f = t.files[0]; t.value = ''; f.text().then(txt => { const tr = Net.st.tours[ui.tsetId]; if (!tr) return; let L = []; try { L = readDealFile(txt) || []; } catch (e) { L = []; } if (!L.length) { flash(T('No deals found in the file'), 2500); return; } tr.deals = L.slice(0, 32).map(d => { const o = new Array(52).fill(0); d.hands.forEach((h, s) => h.forEach(c => { o[c] = s; })); return o.join(''); }); tr.n = tr.deals.length; if (/·/.test(tr.name)) tr.name = (T('Lesson') + ' · ' + new Date().toLocaleDateString()).slice(0, 40); showTourSetup(tr.id); }).catch(() => flash(T('No deals found in the file'), 2500)); return; }
  if (t.id === "hPracSel") { setPractice(t.value); render(); return; }
  if (t.id === "pdHint") { SET.pracHint = t.checked; Store.saveSettings(SET); save(); return; }
  if (t.dataset && t.dataset.wipek) { const s = ui.wipeSel || (ui.wipeSel = new Set()); if (t.checked) s.add(t.dataset.wipek); else s.delete(t.dataset.wipek); showWipe(); return; }
  // the two drop-downs on the home page: a base system (one), conventions to practise (any number)
  if (t.dataset.pdsys) { setSys(t.dataset.pdsys); Store.saveSettings(SET); save(); if (ui.pracDrop !== 'conv') ui.pracDrop = null; render(); if (ui.overlay === 'teach') teachPage(); flash(E.sysOf(SET.sys).n + ' — ' + T('your robot partner bids it too'), 2400); return; }
  if (t.dataset.pdconv) { togglePractice(t.dataset.pdconv, t.checked); render(); if (ui.overlay === 'teach') teachPage(); return; }
  if (t.dataset.pdoff) { SET.practice = ''; Store.saveSettings(SET); save(); render(); if (ui.overlay === 'teach') teachPage(); return; }
  if (t.id === "sPractice") { SET.practice = t.value; if (t.value) { SET.conv[t.value] = true; const c = E.CONVS.find(y => y.k === t.value); if (c) E.convOff(c.k).forEach(o => { SET.conv[o] = false; }); } Store.saveSettings(SET); save(); showSettings(); }
});
document.addEventListener('click', ev_ => {
  if (ev_.target.closest && ev_.target.closest('#rkView')) return;   // Rıfkı has its own buttons and cards (it borrows Bridge's .card.play)
  // the ☰ menu closes after any tap outside its button (a menu item still does its job)
  if (ui.pracDrop && !ev_.target.closest('.prf')) { ui.pracDrop = null; setTimeout(render, 0); }   // a home drop-down closes after a tap outside it
  if (ui.menu && !ev_.target.closest('#bMenu')) { ui.menu = false; setTimeout(() => { if (G && G.phase !== 'idle') renderBar(); }, 0); }
  if (G && G.phase === "play" && ev_.target.closest("#center") && !ev_.target.closest("[data-c].play,button")) {
    if (G.play.history.length) { ui.showLast = !ui.showLast; clearTimeout(ui.lastTimer); if (ui.showLast) ui.lastTimer = setTimeout(() => { ui.showLast = false; render(); }, 4000); render(); }
    return;
  }
  // Results: open a finished board, tap its calls, or go back to the list
  const hsb = ev_.target.closest('[data-hsec]'); if (hsb && hsb.dataset.hsec === 'chat' && document.querySelector('.hchat')) { const c = document.querySelector('.hchat');   /* the new page has no chat beside it: the Lobby button opens it as a panel (below) */ if (c) c.scrollIntoView({ behavior: 'smooth', block: 'end' }); const i = $('lMsg'); if (i) setTimeout(() => i.focus(), 300); return; }
  if (hsb && hsb.closest('#ov')) closeOv();   // from the player card: close it and open the section
  if (hsb) { const v = hsb.dataset.hsec; ui.hsec = !v || ui.hsec === v ? null : v; render(); if (ui.hsec && hsb.classList.contains('prconv') && $('hSec')) $('hSec').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (ui.hsec === 'chat') { const i = $('lMsg2'); if (i) i.focus(); } return; }
  const opb = ev_.target.closest('[data-open]'); if (opb) { closeOv(); ui.saved = null; Net.openTable(opb.dataset.open === 'priv'); return; }
  const ar = ev_.target.closest('[data-askr]'); if (ar) { const f = ui.askFin; ui.askFin = null; askClose(); if (f) f(ar.dataset.askr === '1'); return; }
  const cn = ev_.target.closest('[data-claimn]'); if (cn) { claimChosen(+cn.dataset.claimn); return; }
  const tp = ev_.target.closest('[data-tplay]'); if (tp) { playTour(tp.dataset.tplay); return; }
  const tbd = ev_.target.closest('[data-tbd]'); if (tbd) { ui.tbd = { id: tbd.dataset.tid, b: +tbd.dataset.tbd }; showStandings(tbd.dataset.tid); return; }
  const tpr = ev_.target.closest('[data-tprac]'); if (tpr) { practiceTour(tpr.dataset.tprac, 1); return; }
  // the administrator takes a player out of the lobby (they can come back); the player comes back
  { const ak = ev_.target.closest('[data-akick]'); if (ak) { const n = ak.dataset.akick; askYes(T('Take {0} out of the lobby? They can come back in.', n), () => { Net.adminKick(n); flash(T('{0} is out of the lobby.', n), 2500); }); return; } }
  // the same text in an SMS (iPhone and Android both read "sms:?&body=")
  if (ev_.target.closest('#convSms')) { location.href = 'sms:?&body=' + encodeURIComponent(convCardText()); return; }
  if (ev_.target.closest('#convWa')) { window.open('https://wa.me/?text=' + encodeURIComponent(convCardText()), '_blank', 'noopener'); return; }
  if (ev_.target.closest('#lobbyBack')) { closeOv(); Net.lobbyBack(); return; }
  if (ev_.target.closest('#fixCancel')) { const st = ui.fixSeat, c = ui.fixCard; ui.fixSeat = null; ui.fixCard = null; if (st != null && G && G.play && G.play.turn === st && E.legalFor(G.play, st).includes(c)) playCard(st, c); else { render(); tick(); } return; }
  if (ev_.target.closest('#yesOk')) { const f = ui.yesFn; ui.yesFn = null; closeOv(); if (f) f(); return; }
  const tsit = ev_.target.closest('[data-tsit]'); if (tsit) { const S = tourSeats(); S[tsit.dataset.tid] = +tsit.dataset.tsit; try { localStorage.setItem('bridge-tour-seats', JSON.stringify(S)); } catch (e) {} closeOv(); playTour(tsit.dataset.tid); return; }
  const tl = ev_.target.closest('[data-tlist]'); if (tl) { ui.ttab = tl.dataset.tlist; render(); return; }   // the tournament list's tabs
  const tt = ev_.target.closest('[data-ttab],[data-tjtab]'); if (tt) { if (tt.dataset.ttab) Net.openTourTable(tt.dataset.ttab); else Net.joinTourTable(tt.dataset.tjtab); return; }
  // a name in the players list (or a private message): write to that player privately
  const pmb = ev_.target.closest("[data-pm]"); if (pmb) { pmTo(pmb.dataset.pm); return; }
  if (ev_.target.closest("[data-pmx]")) { ui.pmTo = null; render(); renderDock(); return; }
  { const ls = ev_.target.closest("[data-lscope] button"); if (ls) { ui.lscope = ls.dataset.v; showLead(); return; } }
  if (ev_.target.closest("#lLead")) { showLead(); return; }
  function showLead() { openOv("lead", `<h2>🏅 ${T("Leaderboard")}</h2>${Net.leaderHtml(ui.lscope === "club") || `<div class="muted">${T("Nobody has a rating yet.")}</div>`}<div class="row2"><button class="btn gold closeb" id="oClose">${T("Close")}</button></div>`); }
  { const av = ev_.target.closest("[data-av]"); if (av) { SET.av = av.dataset.av; Store.saveSettings(SET); save(); Net.shareInfo(); showPlayer(myNm() || T("You")); return; } }   // your picture
  { const pc = ev_.target.closest("div.pconv"); if (pc) { pc.classList.toggle("open"); return; } }   // the convention line on a card: tap to read it all
  { const gs = ev_.target.closest("[data-gsug]"); if (gs) { const i = $("gName"); if (i) i.value = gs.dataset.gsug; ui.gateErr = null; ui.gateSug = null; showGate(ui.gateRename); return; } }   // a free name offered on the name screen
  if (ev_.target.closest("[data-stats]")) { ui.statData = null; showStats(); return; }   // the administrator's visitor statistics
  const sc = ev_.target.closest('[data-seatcard]'); if (sc) { seatCard(+sc.dataset.seatcard); return; }
  const pw = ev_.target.closest('[data-who]'); if (pw) { showPlayer(pw.dataset.who); return; }
  const pwx = ev_.target.closest('[data-pairwith]'); if (pwx) { closeOv(); Net.playWith(pwx.dataset.pairwith); return; }
  const sai = ev_.target.closest('[data-sainv]'); if (sai) { Net.inviteOpp(sai.dataset.sainv); return; }
  const sax = ev_.target.closest('[data-sitagainst]'); if (sax) { closeOv(); Net.sitAgainst(sax.dataset.sitagainst); return; }
  const fr = ev_.target.closest('[data-friend]'); if (fr) { toggleFriend(fr.dataset.friend); showPlayer(fr.dataset.friend); render(); return; }
  const ka = ev_.target.closest('[data-kickask]'); if (ka) { const s = +ka.dataset.kickask, n = Net.st.names[s] || SEAT[s]; askYes(T('Remove {0} from the table? A robot plays the seat.', n), () => Net.kick(s)); return; }
  if (ev_.target.closest('#hNameBtn')) { showPlayer(myNm() || T('You')); return; }   // your name on the home page opens your card, where you change it
  { const an = ev_.target.closest("[data-ana]"); if (an) { const e = HIST.find(h => String(h.id) === an.dataset.ana); if (e) Ana.run(e); return; } }
  if (ev_.target.closest("#hDaily")) { const id = Net.dailyId(), t = Net.st.tours[id]; if (t && Object.keys(myTour(id)).length >= t.n) showStandings(id); else playTour(id); return; }
  if (ev_.target.closest('#hStats')) { showPlayer(myNm() || T('You')); return; }   // your own rating (the Results of this device)
  const dmb = ev_.target.closest('[data-dm]'); if (dmb) { showDm(dmb.dataset.dm); return; }
  const tq = ev_.target.closest('[data-tset],[data-tyes],[data-tno]'); if (tq) { if (tq.dataset.tset) { ui.tsel = null; showTourSetup(tq.dataset.tset); } else Net.tourAnswer(tq.dataset.tyes || tq.dataset.tno, !!tq.dataset.tyes); return; }
  // ✕ on a tournament (shown to its organiser only): cancel it for everyone
  const td = ev_.target.closest('[data-tdel]'); if (td) { const t = Net.st.tours[td.dataset.tdel]; if (!t) return; if (Net.isMine(t)) askYes(T("Cancel the tournament?"), () => { Net.tourCancel(t.id); render(); }); else if (Net.isAdmin()) askYes(T("Close this tournament for everyone?"), () => { Net.adminCloseTour(t.id); render(); }); return; }
  const ts = ev_.target.closest('[data-tstand]'); if (ts) { showStandings(ts.dataset.tstand); return; }
  const rv = ev_.target.closest('[data-rev]'); if (rv) { ui.revFrom = rv.dataset.from || 'res'; ui.revSel = null; ui.revStep = 0; stopRev(); showReview(rv.dataset.rev); return; }
  // previous / next deal in the replay
  const rg = ev_.target.closest('[data-revgo]'); if (rg) { const i = HIST.findIndex(h => h.id === ui.revId) + +rg.dataset.revgo; if (HIST[i]) { ui.revSel = null; ui.revStep = 0; stopRev(); showReview(HIST[i].id); } return; }
  const rs = ev_.target.closest('[data-rs]'); if (rs) { if (!rs.disabled) revStep(rs.dataset.rs); return; }
  const ri = ev_.target.closest('[data-ri]'); if (ri && ui.overlay === 'frev') { const i = +ri.dataset.ri; ui.revSel = ui.revSel === i ? null : i; showFieldTable(ui.fIdx, ui.revSel); return; }
  const ft = ev_.target.closest('[data-ftab]'); if (ft) { ui.revSel = null; ui.revStep = 0; stopRev(); showFieldTable(+ft.dataset.ftab); return; }
  if (ev_.target.closest('#oFtBack')) { stopRev(); showEnd(); return; }
  // our board and the robot table's (its contract, auction and tricks; the hands are the same), to paste for Claude
  if (ev_.target.closest('#oFtCopy') && ui.fRec) { const e = HIST.find(h => h.id === ui.fRec.id), rt = boardText(ui.fRec).split('\n').slice(1).filter(l => !/^[NESW]  /.test(l));
    const txt = (e ? boardText(e) + '\n\n' : '') + `Robot table ${ui.fIdx + 1}\n` + rt.join('\n');
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => flash(T('Copied — paste it into your message'), 2500)).catch(() => prompt(T('Copy'), txt)); return; }
  if (ri) { const i = +ri.dataset.ri; showReview(ui.revId, ui.revSel === i ? null : i); ui.revSel = ui.revSel === i ? null : i; return; }
  if (ev_.target.closest('#instCopy')) { const u = ui.instUrl || location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => flash(T("Copied: paste it into Safari's address bar."), 3500)).catch(() => prompt(T('Copy the link'), u)); return; }
  if (ev_.target.closest('#oRevCopy')) { const e = HIST.find(h => h.id === ui.revId); if (e) { const txt = boardText(e); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => flash(T('Copied — paste it into your message'), 2500)).catch(() => { ui.copyTxt = txt; openOv('copy', `<h2>${T('Copy for analysis')}</h2><textarea class="tok copytxt" rows="12" readonly>${esc(txt)}</textarea><div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`); }); } return; }
  if (ev_.target.closest('#oRevBack')) { stopRev(); if (ui.revFrom === 'hist') showHist(); else { ui.resTab = 'list'; showResults(); } return; }
  const t = ev_.target.closest('button,[data-c],[data-ai],[data-bhexp],#toast,#dExpl'); if (!t) return;
  if (t.id === 'dExpl') { ui.lastExpl = null; ui.hintBid = null; render(); return; }
  if (t.id === 'toast') { if (ui.toastChat && G && G.phase !== 'idle') { ui.toastChat = false; ui.dockOpen = true; renderDock(); } ui.toast = null; render(); return; }   // a message: tap it to open the chat
  if (t.dataset.sit != null) { Net.sit(+t.dataset.sit); return; }
  // Start: you play with robots; your table shows in the lobby and others can ask to join (you accept)
  if (t.id === "pdProg") { SET.progOpen = !SET.progOpen; Store.saveSettings(SET); render(); return; }
  if (t.id === "pdWeak") { const w = pracWeak(); if (!w.length) return; SET.practice = ""; w.forEach(k => togglePractice(k, true)); flash("🎯 " + T("Practising {0}: the next deals use it", pracNames()), 2200); ui.pracDrop = null; Net.st.soloPub = true; closeOv(); resume(); return; }
  if (t.id === "pdPlay") { ui.pracDrop = null; Net.st.soloPub = true; closeOv(); resume(); return; }
  // Play offline: the title and the fan of cards start too
  if ((t.id === "bGo" || t.id === "bGoTitle" || t.id === "bGoFan") && !(ui.saved && ui.saved.phase !== "done")) { ui.pracOpen = 1; ui.pracDrop = "conv"; render(); const p = $("hPrac"); if (p) p.scrollIntoView({ behavior: "smooth", block: "start" }); flash(T("Choose a convention to practise (or Off), then ▶ Start"), 2600); return; }   // a new game: the convention first
  if (t.id === "bGo" || t.id === "bGoTitle" || t.id === "bGoFan" || t.id === "clGo") { Net.st.soloPub = true; closeOv(); resume(); return; }
  if (t.id === 'pdSys' || t.id === 'pdConv') { const k = t.id === 'pdSys' ? 'sys' : 'conv'; ui.pracDrop = ui.pracDrop === k ? null : k; render(); return; }
  if (t.id === 'pdDone') { ui.pracDrop = null; render(); return; }
  if (t.id === 'hConvAsk') { showConvAsk(); return; }
  if (t.id === 'instGo') { instGo(); return; }
  if (t.id === 'welGo' || t.id === 'welClose') { welcomeClose(t.id === 'welGo'); return; }
  if (t.dataset.pldet) { ev_.preventDefault(); ui.plOpen = ui.plOpen === t.dataset.pldet ? null : t.dataset.pldet; showPlayers(); return; }
  if (t.id === 'admTog') { const N = Net; openOv('adm', `<h2>👑 ${T('Admin')}</h2><div class="admmenu"><button class="btn" data-stats="1">📊 ${T('Visitor statistics')}</button><button class="btn" id="admPlayers">👥 ${T('All players')}</button><button class="btn" id="hSupIn">📨 ${T('Messages')}${N.supNew ? ` <b class="supc">${N.supNew}</b>` : ''}</button><button class="btn" id="hConvReq">📥 ${T('Convention requests')}${N.cvNew ? ` <b class="supc">${N.cvNew}</b>` : ''}</button><button class="btn" id="hRoboErr">🤖 ${T('Robot mistakes')}</button><button class="btn" id="admErrs">🐞 ${T('Errors on devices')}</button><button class="btn" id="admUse">📈 ${T('Usage and limits')}</button><button class="btn" id="admLearned">🤖 ${T('What the robots learned')}</button><button class="btn" id="hLearn">📈 ${T('Learning report')}${ui.learnNew ? ` <b class="supc">${ui.learnNew}</b>` : ''}</button></div><div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`); return; }
  if (t.id === 'admPlayers') { ui.plList = null; ui.plSel = new Set(); ui.plQ = ''; ui.plFocus = 0; showPlayers(); return; }
  if (t.id === 'plDel') { playersDelete(); return; }
  if (t.dataset && t.dataset.plshow) { ev_.preventDefault(); ui.plBack = true; showPlayer(t.dataset.plshow); return; }   // All players: a name opens the player's card (Close goes back to the list)
  if (t.id === 'plMsg') { playersMsg(); return; }
  if (t.id === 'mtGo') { myTournSnooze(); closeOv(); return; }
  if (t.id === 'mtFin') { myTournSnooze(); const x = ui.myTourn; closeOv(); if (x) openClubs('?club=' + encodeURIComponent(x.club) + '&role=admin'); return; }
  if (t.id === 'pmGo') { playersMsgGo(); return; }
  if (t.id === 'pmBack') { showPlayers(); return; }
  if (t.dataset.plpin) { ev_.preventDefault(); playerPin(t.dataset.plpin); return; }
  if (t.dataset.plmsg) { ev_.preventDefault(); ui.supNm = t.dataset.plmsg; showSupThread(Net.fbKey(t.dataset.plmsg)); return; }
  if (t.id === 'ppGo') { playerPinGo(); return; }
  if (t.id === 'ppBack') { ui.plPinK = null; closeOv(); showPlayers(); return; }
  if (t.id === 'hSup') { showSup(); return; }
  if (t.id === 'hSupIn' && Net.isAdmin()) { Net.supInbox().then(L => { const u = L.filter(x => x.unread); if (u.length === 1) showSupThread(u[0].k); else showSupInbox(); }).catch(() => showSupInbox()); return; }
  if (t.id === 'hSupIn' || t.id === 'supBack') { showSupInbox(); return; }
  if (t.dataset.supdel) { const k = t.dataset.supdel, x = (ui.supList || []).find(y => y.k === k); askYes(T('Delete the conversation with {0}?', esc(x ? x.n : decodeURIComponent(k))), async () => { try { await Net.supDelete(k); } catch (e) { flash(T('Could not remove'), 2000); } showSupInbox(); }); return; }
  if (t.id === 'supSend') { sendSup(); return; }
  if (t.id === 'pushTest') { pushTest(); return; }
  if (t.id === 'hClubAsk' || t.closest && t.closest('#hClubAsk')) { showClubAsk(); return; }
  if (t.dataset.clubdaygo) { ui.clubOpen = t.dataset.clubdaygo; showClubs(); return; }
  if (t.dataset.clubdayx) { try { localStorage.setItem('bp-clubday-x', dayKey() + ':' + t.dataset.clubdayx); } catch (e) {} ui.clubDay = (ui.clubDay || []).filter(c => c.id !== t.dataset.clubdayx); renderHome(); return; }
  if (t.id === 'clubAskSend') { sendClubAsk(); return; }
  if (t.dataset.kldel) {   // the administrator deletes a club request (with its automatic thank-you)
    const [k, id] = t.dataset.kldel.split('|');
    askYes(T('Delete this club request?'), async () => {
      try { await Net.clubAskDelete(k, id); flash('🗑', 1200); } catch (e) { flash(T('The online database could not be reached.'), 2500); }
      if (ui.overlay === 'supth') showSupThread(k); else render();
    });
    return;
  }
  if (t.dataset.klopen) {   // the super admin: the clubs program with the new club's name and federation filled in; its ID and password go back to the player
    let r = {}; try { r = JSON.parse(t.dataset.klopen); } catch (e) {}
    closeOv(); openClubs('?sa=1&nc=' + encodeURIComponent(r.n || '') + '&nf=' + (r.f === 'tbf' || r.f === 'nbf' ? r.f : 'none') + '&for=' + encodeURIComponent(r.k || ui.supK || '') + '&forn=' + encodeURIComponent(r.pn || ui.supThN || ''));
    return;
  }
  if (t.id === 'supReply') { sendSupReply(); return; }
  if (t.dataset.supk) { showSupThread(t.dataset.supk); return; }
  if (t.id === 'cvaSend') { sendConvAsk(); return; }
  if (t.id === 'hConvReq') { showConvRequests(); return; }
  if (t.id === 'cvCopy') { const txt = (ui.cvList || []).map(r => '# ' + r.ad + ' (' + (r.kim || '') + ', ' + new Date(r.ts).toLocaleDateString() + ')\n' + (r.acik || '') + (r.ornek ? '\n' + r.ornek : '')).join('\n\n'); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => flash('📋 ' + T('Copied'), 1500)).catch(() => prompt(T('Copy'), txt)); return; }
  // beside Play offline: the conventions to practise open (the drop-down of the practice card, scrolled to)
  if (t.id === 'pdClose') { ui.pracOpen = 0; ui.pracDrop = null; render(); return; }
  if (t.id === 'bConvGo') { ui.hsec = 'conv'; render(); const p = $('hSec'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }   // the player's convention card
  if (t.id === 'hRoboErr') { showRoboErrs(); return; }
  // the robots' table: open it, its tabs, a call's meaning, a board played before
  if (t.dataset.rtk) { if (t.dataset.rtopen) rtOnline(t.dataset.rtk);   // a system's button on the home page: choose the card, then sit (as 🌐 Online)
    else { rtPick(t.dataset.rtk); rtDraw(); } return; }
  if (t.dataset.rtwatch) { rtWatch(RT.cur); return; }
  if (t.id === 'bRtAgain') { rtAgain(); return; }
  if (t.id === 'bRtNext') { rtNext(); return; }
  if (t.id === 'bRtSit') { rtSitPick(); return; }
  if (t.dataset.rton) { rtOnline(t.dataset.rton); return; }
  if (t.dataset.rtonsit != null) { rtOnSit(+t.dataset.rtonsit); return; }
  if (t.id === 'tFileOff') { const tr = Net.st.tours[ui.tsetId]; if (tr) { tr.deals = []; showTourSetup(tr.id); } return; }
  if (t.id === 'hBidPrac') { ui.pzSel = null; showPuzzle(); return; }
  // a teacher's table (the user, 2026-12-21): the steps, then an online table with the teacher's view on
  if (t.id === 'clubTeach') { teachPage(); return; }
  if (t.id === 'teachConv') { closeOv(); if (typeof closeClubs === 'function') closeClubs(); ui.hsec = 'conv'; render(); const p = $('hSec'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (t.id === 'teachOpen' || t.id === 'teachOpen2') { closeOv(); if (typeof closeClubs === 'function') closeClubs(); Net.st.teach = true; Net.st.teachBid = t.dataset.tm === 'bid'; Net.openTable(false); return; }
  if (t.id === 'bVoicePlay') { ui.toast = null; render(); voiceNext(); return; }
  if (t.id === 'bTalk') { talkToggle(); return; }
  if (t.id === 'clubBidHelp') { BH.from = 'clubs'; BH.step = 0; showBidHelp(); return; }   // the bid helper: on the clubs' page (the user, 2026-12-21)
  if (ui.overlay === 'bidhelp' && bhClick(t)) return;
  if (t.id === 'hRifki' || t.closest('#hRifki')) { rifkiOpen(); return; }
  if (t.id === 'bTblScore') { Net.panel(); return; }
  if ((t.id === 'bCtSc' || t.id === 'bCtHist') && typeof CT !== 'undefined' && CT.tbl) { ctMineOpen(); return; }
  if (t.id === 'bRtList') { rtOpen(G && G.rtv ? G.rtv.k : RT.cur); return; }
  if (t.dataset.rtsit != null) { rtSit(+t.dataset.rtsit); return; }
  if (t.dataset.rtt) { RT.tab = t.dataset.rtt; RT.view = null; RT.sel = null; rtDraw(); return; }
  if (t.dataset.rti != null) { RT.sel = +t.dataset.rti; rtDraw(); return; }
  if (t.dataset.rtb != null) { RT.view = +t.dataset.rtb < 0 ? null : +t.dataset.rtb; RT.sel = null; rtDraw(); return; }
  if (t.id === 'hLearn') { showLearn(); return; }
  if (t.id === 'chGo') { startChamp(); return; }
  if (t.id === 'hClubs') { ui.clubOpen = null; showClubs(); return; }
  // the club's info in a window of its own; Back returns to the club
  if (t.dataset.sbone && typeof SB !== 'undefined') { SB.openClub(t.dataset.sbone, t.dataset.sbonename); return; }
  if (t.dataset.clubinfo) {   // full screen on the green felt, with the club's logo
    const row = t.closest('.clubrow'), lg = row && row.querySelector('.clogo');
    openOv('clubinfo', `<div class="clubsfs one ciPage"><div class="row2 clubstop"><button class="btn" data-clubback="1">‹ ${esc(t.dataset.clubname || T('Back'))}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>
      <div class="clubrow cigreen open"><div class="cihead">${lg ? lg.outerHTML : '🏛'}<b>${esc(t.dataset.clubname || '')}</b></div><div class="cisub">ℹ️ ${T('Club info')}</div>${clubInfoHtml((ui.clubInfo || {})[t.dataset.clubinfo], { name: t.dataset.clubname || '' })}</div></div>`);
    ui.clubInfoId = t.dataset.clubinfo; ui.clubInfoName = t.dataset.clubname || '';
    return;
  }
  if (t.dataset.clubback) { showClubs(); return; }
  if (t.dataset.clubcal === 'pick') { const bx = t.parentNode.querySelector('.cicalbox'); if (bx) bx.hidden = !bx.hidden; return; }
  if (t.dataset.clubcal) { const x = (ui.clubInfo || {})[ui.clubInfoId]; if (x) clubCalAdd(x, ui.clubInfoName, +t.dataset.clubcal); return; }
  if (t.dataset.clubopen != null) { ui.clubOpen = ui.clubOpen === t.dataset.clubopen ? null : t.dataset.clubopen; showClubs(); return; }
  if (t.dataset.clubmov) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubmov) + '&movement=1'); return; }
  if (t.dataset.clubscr) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubscr) + '&role=screen'); return; }
  if (t.id === 'clubSuper') { closeOv(); openClubs('?sa=1'); return; }   // the super admin's sign-in (only he sees the button)
  if (t.dataset.clubplay) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubplay)); return; }
  if (t.dataset.clubres) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubres) + '&results=1'); return; }   // inside the app, as the screen
  if (t.dataset.clubteam) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubteam) + '&role=admin&setup=team&quick=team'); return; }
  if (t.dataset.pracfile) { pracFileOpen(); return; }
  if (t.dataset.dealer) { dealerOpen(t.dataset.dealer, t.dataset.dealername, t.dataset.dealerlive === '1'); return; }
  if (t.id === 'dlrNew') { dealerNew(); return; }
  if (t.id === 'dlrKeep') { if (DLR && !DLR.setId) { DLR.setId = dlrKeep(DLR.label || 'BridgePlay', DLR.boards); dealerDraw('💾 ' + T('The hand file is kept on this phone: {0}.', DLR.label || 'BridgePlay')); } return; }
  if (t.dataset.dlrset) { const x = dlrSets().find(y => y.id === t.dataset.dlrset); if (x) { DLR.boards = x.boards; DLR.i = 0; DLR.h = 0; DLR.view = 'menu'; DLR.setId = x.id; dealerDraw('📁 ' + x.label); } return; }
  if (t.dataset.dlrdel) { const x = dlrSets().find(y => y.id === t.dataset.dlrdel); if (x && confirm(T('Delete the hand file {0}?', x.label))) { try { localStorage.setItem(DLR_SETS, JSON.stringify(dlrSets().filter(y => y.id !== x.id))); } catch (e) {} dealerDraw(); } return; }
  if (t.id === 'dlrPut') { DLR.view = 'hand'; DLR.i = 0; DLR.h = 0; dealerDraw(); return; }
  if (t.id === 'dlrNext') { dealerStep(1); return; }
  if (t.id === 'dlrPrev') { dealerStep(-1); return; }
  if (t.id === 'dlrMenu') { dcamStop(); DLR.view = 'menu'; dealerDraw(); return; }
  if (/^(dlr|dc)/.test(t.id || '')) dcamSpeechUnlock();
  if (t.id === 'dlrVoice') { dcamOpen(0, 'voice'); return; }
  if (t.id === 'dlrVTeach') { dcamOpen('teach'); if (DCAM) { DCAM.vteach = { i: 0, got: {}, pend: null }; DCAM.heard = ''; dcamDraw(); } return; }
  if (t.dataset.dcc != null) { dcamTap(+t.dataset.dcc); return; }
  if (t.id === 'dcModeV' || t.id === 'dcModeS') { dcamMode(t.id === 'dcModeS' ? 'see' : 'voice'); return; }
  if (t.id === 'dcVTeach') { if (DCAM) { DCAM.vteach = { i: 0, got: {}, pend: null }; DCAM.heard = ''; dcamDraw(); } return; }
  if (t.id === 'dcVOk') { vteachAnswer(true); return; }
  if (t.id === 'dcVRedo') { vteachAnswer(false); return; }
  if (t.id === 'dcVSkip') { vteachAnswer(null); return; }
  if (t.id === 'dcVSave') { vteachSave(); return; }
  if (t.id === 'dcVBack') { if (DCAM) { DCAM.vteach = null; dcamDraw(); } return; }
  if (t.id === 'dcNext' || t.id === 'dcNext2') { dcamMove(1); return; }
  if (t.id === 'dcPrev') { dcamMove(-1); return; }
  if (t.id === 'dlrBack') { DLR.view = 'src'; dealerDraw(); return; }
  if (t.id === 'dlrSave') { dealerSave(); return; }
  if (t.id === 'dlrSend') { dealerSend(); return; }
  if (t.id === 'dlrPwOk') { dealerPw(); return; }
  if (t.id === 'pfGo') { pracFileGo(); return; }
  if (t.dataset.clubtm) { openClubs('?club=' + encodeURIComponent(t.dataset.clubtm) + '&role=admin&quick=social'); return; }   // Social Bridge: at the club, started at once (2026-12-05)
  if (t.dataset.clubtmon) { if (typeof ctQuickPick === 'function') ctQuickPick(t.dataset.clubtmon); return; }
  if (t.dataset.clubsocial) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubsocial) + '&role=admin&quick=social'); return; }
  if (t.dataset.clubtest) { if (!Net.isAdmin()) return; closeOv(); try { sessionStorage.setItem('bgTest', t.dataset.clubtest); } catch (e) {} openClubs('?club=' + encodeURIComponent(t.dataset.clubtest) + '&role=admin&test=1'); return; }
  if (t.dataset.clubset) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubset) + '&set=1'); return; }   // ⚙️ next to the club's name: password, then the Club settings
  if (t.dataset.clubadmin) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubadmin) + '&role=admin'); return; }
  if (t.dataset.clubonline) { closeOv(); openClubs('?club=' + encodeURIComponent(t.dataset.clubonline) + '&role=admin&online=1'); return; }
  if (t.dataset.clubtn) { const [c, p, n] = t.dataset.clubtn.split('|'); closeOv(); openClubs('?club=' + encodeURIComponent(c) + '&role=table&p=' + p + '&tn=' + n); return; }
  // the online team match: a new tournament of the Team match type, set up at once
  if (t.id === 'olTeam') {
    const tt = Net.newTour(8), k = TOUR_KINDS.teams;
    Object.assign(tt, { kind: 'teams', format: k.set.format, n: k.set.n, scoring: k.set.scoring, hours: k.set.hours, name: (T('Online team match') + ' · ' + new Date().toLocaleDateString()).slice(0, 40) });
    while (tt.tables.length < 2) tt.tables.push(['', '', '', '']); tt.tables.length = 2;
    ui.tsel = null; ui.tsetTeam = tt.id; closeOv(); render(); showTourSetup(tt.id); return;   // its own setup: a team match only
  }
  if (t.id === 'wipeGo') { wipeGo(); return; }
  if (t.id === 'chShow') { showChamp(); return; }
  if (t.id === 'learnOld') { ui.rbOld = !ui.rbOld; showLearn(); return; }
  if (t.id === 'learnCopy') { const txt = JSON.stringify(ui.learnCopy || {}); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => flash(T('Copied — paste it into your message'), 2200)).catch(() => prompt(T('Copy'), txt)); return; }
  if (t.dataset.casys) { setSys(t.dataset.casys); Store.saveSettings(SET); save(); render(); showCardConv(); return; }
  if (t.id === 'caBack') { showCardSys(); return; }
  if (t.id === 'caDone') { closeOv(); render(); flash(E.sysOf(SET.sys).n + ' — ' + T('your robot partner bids it too'), 2400); checkSharedDeal(); setTimeout(installAsk, 800); return; }
  if (t.id === 'rbNoteSend') { const e = HIST.find(h => String(h.id) === t.dataset.id) || (G && G.result && String(G.result.id) === t.dataset.id ? G.result : null), txt = ($('rbNote') || {}).value || '';
    if (!e || txt.trim().length < 3) { flash(T('Write what the robot did wrong'), 2000); return; }
    t.disabled = true; Net.roboNote(e, txt.trim()).then(() => { flash('✅ ' + T('Sent to the robot mistakes'), 2500); if ($('rbNote')) $('rbNote').value = ''; }).catch(() => flash(T('Could not send — sign in with your name and PIN first.'), 2500)).finally(() => { t.disabled = false; }); return; }
  if (t.dataset.rbok) { rbFixed(t.dataset.rbok, t.dataset.v === '1').then(showRoboErrs).catch(() => flash(T('Could not save'), 2000)); return; }
  if (t.id === 'rbDelAll') { const P = (ui.rbAll || []).slice(); if (!P.length) return; askOv(T('Delete all') + ' — ' + T('Robot mistakes') + ' (' + P.length + ')?').then(ok => { if (!ok) { showRoboErrs(); return; } Promise.all(P.map(x => rbDone(x))).then(() => { flash('🗑 ' + P.length, 1800); showRoboErrs(); }).catch(() => flash(T('Could not remove'), 2000)); }); return; }
  if (t.id === 'rbOld') { ui.rbOld = !ui.rbOld; showRoboErrs(); return; }
  if (t.id === 'rbSmall') { ui.rbSmall = !ui.rbSmall; showRoboErrs(); return; }
  if (t.id === 'rbShowOk') { ui.rbShowOk = !ui.rbShowOk; showRoboErrs(); return; }
  if (t.dataset.rbdone) { rbDone(t.dataset.rbdone).then(showRoboErrs).catch(() => flash(T('Could not remove'), 2000)); return; }
  if (t.id === 'rbCopy') { const txt = JSON.stringify(ui.rbList || []); (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => flash(T('Copied — paste it into your message'), 2200)).catch(() => prompt(T('Copy'), txt)); return; }
  if (t.dataset.cvdone) { Net.convDone(t.dataset.cvdone).then(showConvRequests).catch(() => flash(T('Could not remove'), 2000)); return; }
  const sol = ev_.target.closest("[data-solo]"); if (sol) { Net.st.soloPub = sol.dataset.solo === "pub"; closeOv(); resume(); return; }
  const dtb = ev_.target.closest("[data-dtab]"); if (dtb) { ui.dockTab = dtb.dataset.dtab; renderDock(); return; }
  const dq = ev_.target.closest("[data-dq]"); if (dq) { dockSend(dq.dataset.dq); return; }
  if (t.id === "dSend") { const i = $("dMsg"); if (i) { dockSend(i.value); i.value = ""; } return; }
  if (t.id === "dClose") { ui.dockOpen = false; renderDock(); return; }
  // clear the chat shown in the panel on this device (the lobby chat stays cleared; the table chat until new messages)
  if (t.id === "dClear") { if (botTable() && !online() && (ui.dockTab || "table") === "table") { BOT.chat.length = 0; BOT.gen++; Net.st.unread = 0; renderDock(); } else if (online() && (ui.dockTab || "table") === "table") { Net.st.chat.length = 0; Net.st.unread = 0; renderDock(); } else Net.lclear(); return; }
  if (t.id === "bChat" && G && G.ct && typeof CT !== "undefined" && CT.tbl && !CT.tbl.watch) { ui.menu = false; ctChatOpen(); return; }   // at a tournament table: the table's own chat
  if (t.id === "chatBtn" || t.id === "bChat") { ui.menu = false; toggleDock(); renderBar(); return; }
  if (t.id === "bStart") { if (online() && !guest() && G.phase === "lobby") { Net.note((Net.st.names[SET.seat] || "Host") + " started the game"); if (Net.st.tour) tableBoard(); else newBoard(); } return; }
  if (t.dataset.ai != null) { ui.lastExpl = ui.lastExpl === +t.dataset.ai ? null : +t.dataset.ai; ui.hintBid = null; if (ui.overlay === 'auc') showAuction(); else render(); return; }
  if (t.dataset.brate) { const [id, v] = t.dataset.brate.split(':'), m = BOT.chat.find(x => x.aiId === id); if (m && !m.rate) { m.rate = +v; renderDock(); fetch(BOT_AI.replace(/\/$/, '') + '/rate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, v: +v }) }).catch(() => {}); } return; }
  if (t.id === 'admErrs') { showErrs(); return; }
  if (t.id === 'admUse') { showUsage(); return; }
  if (t.id === 'admLearned') { showLearned(); return; }
  if (t.dataset.lvl) { ui.selLvl = +t.dataset.lvl; renderBidbox(); return; }
  if (t.dataset.call != null && G.phase === 'bid' && bidTurn() === U()) { const v = t.dataset.call; const c = (v === 'P' || v === 'X' || v === 'XX') ? v : +v; if (c !== -1) { const al = ui.alertOn ? (ui.alertTxt || '').trim() || T('Alert') : null; ui.alertOn = false; ui.alertTxt = ''; makeCall(U(), c, undefined, al); } return; }
  if (t.dataset.c != null && t.classList.contains('play') && G && G.play) { const c = +t.dataset.c; const seat = G.play.turn; if (G.play.hands[seat].includes(c)) playCard(seat, c); return; }
  if (t.closest('.seg') && ui.overlay !== 'sb') {   // social bridge handles its own (social.js)
    const seg = t.closest('.seg').dataset.seg, v = t.dataset.v;
    if (seg === 'lang') { SET.lang = v; SET.langAuto = false; applyLang(); Store.saveSettings(SET); save(); render(); return; }
    if (seg === 'sys') { setSys(v); Store.saveSettings(SET); save(); if (ui.overlay === 'set') showSettings(); else if (ui.overlay === 'rton') rtOnline(); else if (ui.overlay === 'bosys') document.querySelectorAll('#ov [data-conv]').forEach(x => { x.checked = !!SET.conv[x.dataset.conv]; }); else render(); flash(E.sysOf(v).n + ' — ' + T('from the next deal'), 2200); return; }
    if (ui.overlay === 'tsetup' && ['tn', 'tformat', 'ttables', 'tscoring', 'thours', 'tkind', 'tclub'].includes(seg)) {
      readTourSeats(); const t = Net.st.tours[ui.tsetId]; if (!t) return;
      // a tournament type fills in the options at once (they can still be changed one by one)
      if (seg === 'tkind') { const k = TOUR_KINDS[v]; t.kind = v; if (k.set) { Object.assign(t, { format: k.set.format, n: k.set.n, scoring: k.set.scoring, hours: k.set.hours }); if (k.set.tables) { while (t.tables.length < k.set.tables) t.tables.push(['', '', '', '']); t.tables.length = k.set.tables; if (!t.tables[0][0]) t.tables[0][0] = t.by; } } }
      if (seg === 'tformat' && t.kind === 'teams' && v !== 'tables') t.kind = 'custom';
      if (seg === 'tclub') t.club = v ? SET.club || '' : '';
      if (seg === 'tn') t.n = +v; if (seg === 'tscoring') t.scoring = v; if (seg === 'thours') t.hours = +v;
      if (seg === 'tformat') { t.format = v; if (v === 'tables' && !t.tables.length) t.tables = [[Net.st.tours[ui.tsetId].by, '', '', '']]; }
      if (seg === 'ttables') { const n = +v; while (t.tables.length < n) t.tables.push(['', '', '', '']); t.tables.length = n; }
      showTourSetup(ui.tsetId); return;
    }
    if (seg === 'restab') { ui.resTab = v; showResults(); return; }
    if (seg === 'learnd') { ui.learnDays = +v; showLearn(); return; }
    if (seg === 'chtab') { ui.chTab = v; showChamp(); return; }
    if (seg === 'chper') { ui.chPer = v; showChamp(); return; }
    if (seg === "stattab") { ui.statTab = v; showStats(); return; }
    if (seg === "gmode") { ui.gateMode = v; ui.gateErr = null; ui.gateSug = null; showGate(ui.gateRename); return; }
    if (seg === 'ddealer' || seg === 'dvul') { readDealForm(); ui.dealForm[seg === 'ddealer' ? 'dealer' : 'vul'] = +v; showDealEntry(); return; }
    if (seg === "seat" && online()) { flash("Close the online table before changing your seat", 2000); return; }
    if (seg === "seat") SET.seat = +v; if (seg === 'speed') SET.speed = +v; if (seg === 'rlvl') SET.robotLvl = v; if (seg === 'expl') SET.expl = v === '1'; if (seg === 'auto') SET.auto = v === '1'; if (seg === 'fixbot') SET.fixBot = v === '1';
    if (seg === 'alert') { SET.alert = v; if (v !== 'off') beep(); }
    if (seg === 'notify') { setNotify(v === '1'); return; }
    if (seg === 'four') SET.four = v === '1'; if (seg === 'felt') SET.felt = v; if (seg === 'back') SET.back = v;
    if (seg === 'sfx') { SET.sfx = v === '1'; sfx('card'); } if (seg === 'theme') SET.theme = v; if (seg === 'big') SET.big = v === '1';
    if (seg === "style") SET.style = v; if (seg === 'homev') SET.homeV = v;
    if (seg === "mode") SET.mode = v; if (seg === 'opp') SET.opp = v;
    Store.saveSettings(SET); save(); showSettings(); render(); return;
  }
  switch (t.id) {
    case "bNew": case "oNext2":
      if (G && G.ct) { ctGoNext(); break; }   // a club table: the next board of the round, or the next round
      if (G && G.tour && !guest()) { if (G.phase === 'done') nextTourBoard(); else flash(T('Finish this tournament board first'), 2000); break; }
      if (guest()) { if (G.phase === "done") Net.send({ t: "next" }); else Net.askNewDeal(); break; }
      if (online() && (G.phase === "bid" || G.phase === "play")) {
        const humans = [...new Set([0, 1, 2, 3].map(s => Net.owner(s)))].filter(o => o && o !== "robot" && o !== "host");
        if (humans.length) {
          flash(T("Asked the other players for a new deal"), 2000);
          Net.askOwners(humans, { kind: "nd", who: Net.st.names[SET.seat] || T("Host") }).then(ok => { if (ok) newBoard(); else flash(T("The other players said no"), 2200); });
          break;
        }
      }
      if (t.id === "oNext2" || G.phase === "done" || ui.confirmNew > Date.now()) { ui.confirmNew = 0; newBoard(); }
      else { ui.confirmNew = Date.now() + 3000; renderBar(); setTimeout(renderBar, 3100); }
      break;
    case 'bAuc': showAuction(); break;
    case 'oShow': showEnd(); break;
    case 'bHint':
      if (G.pz && G.pz.first) { flash('🧩 ' + T('No hints in the puzzle'), 1800); break; }
      if (guest() && G.phase === "play") { if (userControls(G.play.turn) && G.play.trick.length < 4) Net.send({ t: "hint" }); break; } // the host works it out
      if (G.phase === 'bid' && bidTurn() === U()) { ui.hintBid = E.aiBid(G.auction, U(), G.deal[U()], G.cards, G.board); SET.expl = true; render(); }
      else if (G.phase === 'play' && userControls(G.play.turn) && G.play.trick.length < 4) { ui.hintCard = E.aiPlay(G.play, G.play.turn); render(); }
      break;
    case "bClaim": claim(); break;
    case "bUndo": {
      if (G && G.ct) { if (typeof ctUndoAsk === 'function') ctUndoAsk(); break; }   // the online tournament: the other side agrees (ctUndoAsk)
      if (online() && !guest()) { requestUndo("host", Net.st.names[SET.seat] || "Host", SET.seat).then(ok => { if (ok === false) flash(T("Nothing to take back, or the other side said no"), 1800); }); break; }
      if (guest()) { undo(); break; }
      if (G && (G.tour || G.tprac || G.champ || G.pz || G.rtv)) { flash('🏆 ' + T('No taking back in a tournament'), 1800); break; }
      if (UNDO.some(u => u.by === ME())) { if (undo()) { G.undo = 1; save(); flash('↩ ' + T('Taken back: this board is now practice, not scored'), 2200); } break; }
      if (canFix()) { if (UNDO.some(u => u.by === 'robotfix')) askYes(T("Take back the robot's card?"), fixUndo); else fixUndo(); break; }
      flash(T('Nothing to take back'), 1500); break;
    }
    case "sDeal": showDealEntry(); break;   // every player (the board is practice, not scored)
    case "dPlay": startEnteredDeal(); break;
    case "dWatch": startEnteredDeal(true); break;
    case "dExpl": ui.lastExpl = null; ui.hintBid = null; render(); break;
    case "bHelp": case "bHelp2": showHelp(); break;
    case "bHist": showHist(); break;
    case "bMenu": ui.menu = !ui.menu; renderBar(); break;
    case "bLeave": askYes(T("Leave the table?"), goHome); break;   // playing alone with robots: back to a fresh home page
    case "bAlert": ui.alertOn = !ui.alertOn; renderBidbox(); if (ui.alertOn) setTimeout(() => { const i = $('alTxt'); if (i) i.focus(); }, 30); break;
    // the turn sound on and off from the top bar
    case "bBell": { const on = (SET.alert || "online") !== "off"; if (on) { SET.alertOn = SET.alert || "online"; SET.alert = "off"; SET.sfxOn = SET.sfx; SET.sfx = false; } else { SET.alert = SET.alertOn || "online"; SET.sfx = SET.sfxOn !== false; beep(); } Store.saveSettings(SET); save(); render(); flash(on ? "🔕 " + T("Turn sound off") : "🔔 " + T("Turn sound on"), 1400); break; }
    case "bSet": showSettings(); break;
    // straight to WhatsApp with the link filled in (no choice window)
    case 'bStore': window.open('https://apps.microsoft.com/detail/9PLPNDSBDXLJ', '_blank', 'noopener'); break;
    case 'bShareApp': window.open('https://wa.me/?text=' + encodeURIComponent(appInvite()), '_blank', 'noopener'); break;
    case 'shareWa': closeOv(); window.open('https://wa.me/?text=' + encodeURIComponent(appInvite()), '_blank', 'noopener'); break;
    // an SMS with the text filled in (iPhone and Android both read "sms:?&body=")
    case 'shareSms': closeOv(); location.href = 'sms:?&body=' + encodeURIComponent(appInvite()); break;
    case 'bRes': ui.resTab = 'list'; ui.menu = false; showResults(); break;
    case 'bHome': { const lv = online() ? $(guest() ? 'nLeave' : 'nHostLeave') : null; if (lv) lv.click(); else goHome(); break; }   // at an online table Home also leaves the table (the user, 2026-12-22)
    case 'hWatch': Net.quickWatch(); break;
    case 'hOpen': showOpenChoice(); break;
    case 'lSend': { const i = $('lMsg'); if (i && i.value.trim()) { lobbySend(i.value); i.value = ""; } break; }
    case 'lSend2': { const i = $('lMsg2'); if (i && i.value.trim()) { lobbySend(i.value); i.value = ""; } break; }
    case 'lClear': Net.lclear(); break;
    case 'dmSend': { const i = $('dmMsg'); if (i && i.value.trim() && ui.dmWith && !adminTalk(ui.dmWith) && typeof ctNoTalk === 'function' && ctNoTalk()) { flash('🔇 ' + T('No messages during the tournament'), 3000); break; } if (i && i.value.trim() && ui.dmWith) { Net.dmSend(ui.dmWith, i.value); i.value = ''; showDm(ui.dmWith); } break; }
    case 'lFab': showLChat(); break;
    case 'oClose': if (ui.overlay === 'player' && ui.plBack) { ui.plBack = false; closeOv(); showPlayers(); break; } ui.plBack = false; ovBack(); break;
    case 'sReset': if (typeof Net !== 'undefined' && Net.isAdmin()) showWipe(); break;   // the administrator only: whose history
    case "oNext": if (guest()) { Net.send({ t: "next" }); closeOv(); } else if (G && G.tour) { closeOv(); nextTourBoard(); } else newBoard(); break;
    case 'tNew': { const t = Net.newTour(8); ui.tsel = null; render(); showTourSetup(t.id); break; }
    case 'tAddBtn': { const i = $('tAdd'), v = i && i.value.trim().slice(0, 20); if (v && ui.tsel) { ui.tsel.names.add(v); showTourSetup(ui.tsetId); } break; }
    case 'tSend': { readTourSeats(); const t = Net.st.tours[ui.tsetId]; const names = t && t.format === 'tables' ? [].concat(...t.tables).filter(n => n && n.toLowerCase() !== (myNm() || '').toLowerCase()) : [...((ui.tsel && ui.tsel.names) || [])]; if (!names.length) { ui.tsetMsg = { no: 1, txt: t && t.format === 'tables' ? T('Nobody to invite: write the players\' names at the tables (robots take the empty seats). To play with robots only, tap Start the tournament.') : T('Pick at least one player') }; showTourSetup(ui.tsetId); break; }
      Net.tourInvite(ui.tsetId, names); ui.tsetMsg = { txt: '✉️ ' + T('Invitations sent: {0}. Players in the lobby now see them at once; their answers show above (✓).', names.join(', ')) }; showTourSetup(ui.tsetId); break; }
    case 'tGo': { readTourSeats(); const id = ui.tsetId, t = Net.st.tours[id]; Net.tourStart(id); closeOv(); flash(T('The tournament has started'), 2000); render();
      // you can start alone: robots take the empty seats; at tables, your own table opens at once
      if (t && t.format === 'tables') { const me = Net.myTourSeat(t); if (me && me.seat === me.hostSeat) Net.openTourTable(id); } else if (t) playTour(id);
      break; }
    case 'tCancel': Net.tourCancel(ui.tsetId); closeOv(); render(); break;
    case "oReplay": case "oReplayP": closeOv(); replayDeal(); break;
    case "bTheme": case "bTheme2": { SET.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; Store.saveSettings(SET); save(); applyLook(); ui.menu = false; render(); if (ui.overlay === "set") showSettings(); break; }
    case "gGo": gateGo(); break;
    case "sRefresh": ui.statData = null; showStats(); break;
    case "sLogout": askYes(T('Log out? You can sign in again with your name and PIN, or choose another name.'), async () => {
      if (online()) { flash(T('Close the online table first'), 2000); return; }
      await Net.goOffline();   // off the online list at once
      // this player's things are put away under the name; the device starts fresh for the next one
      acctStash(SET.pinFor || Net.nameKey(myNm()));
      try { localStorage.removeItem('bridge-table-name'); } catch (e) {}
      acctLoad(null); SET.pinH = null; SET.pinFor = null; Store.saveSettings(SET); save();
      location.reload();   // the lobby, friends and messages are read again for nobody
    }); break;
    case "pRename": showGate(true); break;
    case "pDelMe": delMeAsk(); break;
    case "oShared": { const d = ui.sharedDeal; ui.sharedDeal = null; closeOv(); if (d) { ui.saved = null; newBoard(d.hands, d.b); } break; }
    case "oShare": if (G && G.deal) shareDeal(G.deal, G.board); break;
    // a board from Results dealt again (same cards and number); its old result stays in the list. A board being played is left only after a yes
    case "oRevReplay": { const e = HIST.find(h => h.id === ui.revId); if (!e || !e.deal) break; const go = () => { stopRev(); closeOv(); newBoard(e.deal, e.board); };
      if (G && (G.phase === "bid" || G.phase === "play")) askYes(T("Leave the current board?"), go); else go(); break; }
    case "oRevPbn": case "oRevLin": { const e = HIST.find(h => h.id === ui.revId); if (e && e.deal) { if (t.id === "oRevPbn") saveFile(`bridge-board-${e.board}.pbn`, '% PBN 2.1\n' + pbnOf(e)); else saveFile(`bridge-board-${e.board}.lin`, linOf(e)); } break; }
    case "rPbn": exportPBN(HIST.filter(e => !e.tour)); break;
  }
});
$('ov').addEventListener('click', e => { if (e.target.id === 'ov') closeOv(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && /^g(Name|Pin|Pin2)$/.test(e.target.id)) { e.preventDefault(); gateGo(); return; } if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.id === 'dMsg') { e.preventDefault(); const v = e.target.value; e.target.value = ''; dockSend(v); return; } if (e.key === 'Enter' && e.target && e.target.id === 'dmMsg') { e.preventDefault(); $('dmSend').click(); return; } if (e.key === 'Enter' && e.target && e.target.id === 'tAdd') { e.preventDefault(); $('tAddBtn').click(); return; } if (e.key === 'Enter' && !e.shiftKey && e.target && (e.target.id === 'lMsg' || e.target.id === 'lMsg2') && e.target.value.trim()) { e.preventDefault(); lobbySend(e.target.value); e.target.value = ""; } });
window.addEventListener('resize', () => { layoutFans(); clearTimeout(ui.rsz); ui.rsz = setTimeout(() => { if (G && G.phase !== 'idle') render(); }, 150); });   // the dummy's card size follows the window height

/* ---- a deal as a link: 2 bits a card (who holds it) make 13 bytes, 18 letters in the address after #d= ---- */
/* a played board as plain text (hands, auction, every trick, the double-dummy result), to paste into a message about
   the robots' play */
function boardText(e) {
  const SL = ['C', 'D', 'H', 'S'], RK = '23456789TJQKA', N = ['N', 'E', 'S', 'W'];
  const cd = c => SL[S(c)] + RK[R(c)];
  const hand = h => [3, 2, 1, 0].map(s => SL[s] + ':' + h.filter(c => S(c) === s).sort((a, b) => b - a).map(c => RK[R(c)]).join('')).join(' ');
  const dealer = e.dealer != null ? e.dealer : dealerOf(e.board), v = [vulOf(e.board, 0), vulOf(e.board, 1)];
  const out = [`BridgePlay v${APP_V} · Board ${e.board} · Dealer ${N[dealer]} · Vul ${v[0] && v[1] ? 'All' : v[0] ? 'NS' : v[1] ? 'EW' : 'None'} · Me: ${N[e.seat]}`];
  if (e.c) { const won = e.tricks != null ? e.tricks : e.pl ? e.pl.filter(t => t.length === 4).filter(t => sideOf(E.trickWinner(t.map(([s, c]) => ({ s, c })), e.c.strain < 4 ? e.c.strain : -1)) === sideOf(e.c.decl)).length : null;
    out.push(`Contract ${e.c.level}${'CDHSN'[e.c.strain]}${e.c.dbl === 1 ? 'X' : e.c.dbl === 2 ? 'XX' : ''} by ${N[e.c.decl]}` + (won != null ? ` · ${won} tricks` : '') + (e.dd && e.dd.you != null ? ` · double dummy ${e.dd.you}` : '')); }
  if (e.deal) e.deal.forEach((h, s) => out.push(`${N[s]}  ${hand(h)}`));
  if (e.auc) out.push('Auction: ' + e.auc.map(([s, call]) => `${N[s]}:${call === 'P' ? 'P' : call === 'X' ? 'X' : call === 'XX' ? 'XX' : LV(call) + 'CDHSN'[ST(call)]}`).join(' '));
  if (e.pl) e.pl.forEach((t, i) => out.push(`Trick ${i + 1}: ` + t.map(([s, c]) => `${N[s]}:${cd(c)}`).join(' ')));
  return out.join('\n');
}
function dealCode(deal) {
  const a = new Uint8Array(13);
  deal.forEach((h, s) => h.forEach(c => { a[c >> 2] |= s << ((c & 3) * 2); }));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function dealFromCode(code) {
  try {
    const b = atob(code.replace(/-/g, '+').replace(/_/g, '/')); if (b.length !== 13) return null;
    const h = [[], [], [], []]; for (let c = 0; c < 52; c++) h[(b.charCodeAt(c >> 2) >> ((c & 3) * 2)) & 3].push(c);
    return h.every(x => x.length === 13) ? h : null;
  } catch (e) { return null; }
}
// send a deal to a friend: the phone's share sheet, or the link is copied
function shareDeal(deal, board) {
  const url = 'https://servetsvm.github.io/bridge/#d=' + dealCode(deal) + '&b=' + board, text = T('How would you play this deal?');
  if (navigator.share) { navigator.share({ title: T('BridgePlay'), text, url }).catch(() => {}); return; }
  (navigator.clipboard ? navigator.clipboard.writeText(text + ' ' + url) : Promise.reject()).then(() => flash(T('Link copied'), 1500)).catch(() => prompt(T('Copy link'), url));
}
// the app was opened from a shared deal: offer to play it (the link is taken out of the address)
/* the welcome: what the site is for, in a few lines. Shown once, on a player's first visit (after the name and PIN); not over a shared deal, an invitation or a board in play. */
function welcome() {
  if (ui.overlay === 'instask' || (!INST_ASKED && installAsk())) { setTimeout(welcome, 1500); return; }   // the install question first, then the welcome
  if (SET.welNo || (SET.welN || 0) >= 1 || ui.welDone || ui.overlay || (G && G.phase !== 'idle')) return;
  ui.welDone = 1; SET.welN = (SET.welN || 0) + 1; Store.saveSettings(SET);
  openOv('welcome', `<h2 class="welh">♠<i>♥</i><i>♦</i>♣ ${T('Welcome to BridgePlay')}</h2>
    <div class="welmain"><span>📚</span><div><b>${T('Practise conventions')}</b><small>${T('Pick the conventions you want to learn: the robots deal hands where they come up, and after each board you see which of your calls were right.')}</small></div></div>
    <div class="row2"><button class="btn new" id="welGo">📚 ${T('Choose conventions')}</button><button class="btn closeb" id="welClose">${T('Close')}</button></div>`);
}
function welcomeClose(go) {
  if ($('welNo') && $('welNo').checked) { SET.welNo = 1; Store.saveSettings(SET); }
  closeOv();
  if (go) { ui.pracOpen = 1; ui.pracDrop = 'conv'; render(); const p = $('hPrac'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
}
// the WhatsApp logo and an SMS speech bubble for the buttons that send a message
const ICON_WA = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41z"/></svg>';
const ICON_SMS = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 2.8h16A2.2 2.2 0 0 1 22.2 5v10.2a2.2 2.2 0 0 1-2.2 2.2H9.6L5 21.2v-3.8H4a2.2 2.2 0 0 1-2.2-2.2V5A2.2 2.2 0 0 1 4 2.8z"/><text x="12" y="12.9" font-size="7.4" font-weight="900" text-anchor="middle" fill="currentColor" font-family="Arial,Helvetica,sans-serif">SMS</text></svg>';
// a link tapped while BridgePlay is already open only changes the address's # part (no reload): read it then too
window.addEventListener('hashchange', () => { if (/[#&](bg|sb|d)=/.test(location.hash)) checkSharedDeal(); });
function checkSharedDeal() {
  // a club table's link from the TD's WhatsApp message (?c=<club>&t=<table>, 2026-12-24): the player at South opens that table's BridgeScore
  // (?c=<club>: the club's Table No; an older link with &t=<table> opens that table's names)
  const ctb = location.search.match(/[?&]c=([\w-]{2,60})(?:&t=(\d{1,2}))?(?:&|$)/);
  if (ctb) { try { history.replaceState(null, '', location.pathname); } catch (e) {} openClubs('?club=' + encodeURIComponent(ctb[1]) + (ctb[2] ? '&role=table&p=00&tn=' + ctb[2] : '')); return; }
  // an organiser's link from before (a club tournament #bg=club.prefix, or a Social bridge game #sb=CODE)
  const g = location.hash.match(/[#&]bg=([\w%-]+)\.(\d{2})/), sg = location.hash.match(/[#&]sb=([A-Z0-9]{4,12})(?:&t=(\d{1,2}))?/);
  if (g) {   // an older club link with a code: Table No finds the game anyway
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    flash('🃏 ' + T('Table No'), 2500); return;
  }
  // an invitation to a ♛ Rıfkı / King table (?rk=<table>)
  const rk = location.search.match(/[?&]rk=([a-z0-9]{4,12})/);
  if (rk) { try { history.replaceState(null, '', location.pathname); } catch (e) {} rifkiOpen(rk[1]); return; }
  // a club's online tournament (?ot=<club>.<id>: Alanya's Sunday Online, sent in the club's WhatsApp group)
  const ot = location.search.match(/[?&]ot=([\w-]{2,40})\.([\w-]{1,40})/);
  if (ot && typeof ctShow === 'function') { try { history.replaceState(null, '', location.pathname); } catch (e) {} ctLoad(true).then(() => { if (ctFind(ot[1] + '|' + ot[2])) ctShow(ot[1] + '|' + ot[2]); else flash(T('The online database could not be reached.'), 3000); }); return; }
  // a link that opens ♛ Rıfkı / King itself (the search pages: ?rifki=1)
  if (/[?&]rifki=1/.test(location.search)) { try { history.replaceState(null, '', location.pathname); } catch (e) {} rifkiOpen(); return; }
  // a Social bridge table's own link: that game opens with the table chosen
  const s = sg;
  if (s && typeof SB !== 'undefined') { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} SB.openLink(s[1], +s[2] || 0); return; }
  const m = location.hash.match(/[#&]d=([\w-]{18})(?:&b=(\d+))?/); if (!m) { welcome(); return; }
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  const hands = dealFromCode(m[1]); if (!hands) return;
  ui.sharedDeal = { hands, b: Math.min(16, Math.max(1, +m[2] || 1)) };
  openOv('shared', `<h2>🔗 ${T('A shared deal')}</h2><div class="muted">${T('Someone sent you this deal. Play it with robots, then compare.')}</div>
    <div class="row2"><button class="btn new" id="oShared">${T('Play this deal')}</button><button class="btn" id="oClose">${T('Not now')}</button></div>`);
}

/* ================= boot ================= */
// the fast solver (js/dds.js) is loaded after the app has started, so the first screen does not wait for it; once it is
// in, the page uses it and every worker made from now on has it (the robots' worker, if it is not thinking, is made again)
function ddsReady() {
  Field.src = null; Field.init();
  if (Bot.w && !Bot.wait) { Bot.w.terminate(); Bot.w = null; } else if (Bot.w) Bot.stale = true;
}
function start(data) {
  load(data && data.G ? data : null);
  // the Claude system is gone (2026-11-26): a card that played it (or played against it) goes to 2/1
  // no longer choices in Settings: you sit South, a forced card is played for you, a call's meaning is always shown, robots are not corrected
  Object.assign(SET, { seat: 2, auto: true, expl: true, fixBot: false });
  if (SET.opp === 'claude' || SET.sys === 'claude') { if (SET.opp === 'claude') SET.opp = 'same'; if (SET.sys === 'claude') setSys('twoone'); Store.saveSettings(SET); save(); }
  Field.init();
  // the app opens on a quiet start screen: nothing is dealt until you press Start (a board in progress is kept for it)
  // an unfinished board (bidding or play) waits for "Play with robots" to carry on
  ui.saved = G && G.id !== 'idle' && (G.phase === 'bid' || G.phase === 'play') && !pracList().length ? G : null;   // practising a convention: Start, not Continue
  G = idleG(); render();
  { const sq = new URLSearchParams(location.search), kq = sq.get('kulup'), ks = sq.get('sys'), kf = sq.get('feedback'), kp = sq.get('prac');
    if (ks && E.SYSTEMS.some(y => y.k === ks)) { setSys(ks); Store.saveSettings(SET); }   // a link that chooses the system 
    if (kp && pracKnown(kp)) { SET.practice = kp; if (E.CONVS.some(c => c.k === kp)) SET.conv[kp] = true; SET.conv = convFix(SET.conv); Store.saveSettings(SET); ui.saved = null; }   // a lesson page's "Try it": deals where that convention comes up
    if (ks || kf || kp) { try { history.replaceState(null, '', location.pathname); } catch (e) {} }
    if (kq != null) { try { history.replaceState(null, '', location.pathname); } catch (e) {} openClubs(kq); }
    const go = () => { if (typeof Net === "undefined") { setTimeout(go, 50); return; } if (kq != null) return; if (needGate()) { if (kf) ui.fbLater = kf; showGate(); } else if (tpPhone()) openClubs('?club=' + encodeURIComponent(tpPhone().c)); else if (kf) fbOpen(kf); else checkSharedDeal(); }; setTimeout(go, 0); }   // once net.js is loaded too
  Store.initCloud(mergeCloud);
  // installable/offline app when served from a normal web address
  if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]') && /^https?:$/.test(location.protocol) && !/claude/.test(location.hostname)) {
    /* a new version: switched to at a quiet moment — not in the middle of bidding or play, not at an online table (the
       others would lose the table), not with a window open (a message being written); the game in progress is kept.
       While the app stays open it looks for a new version every ten minutes and whenever it comes back to the screen,
       so players who never close it get updates too. */
    const hadController = !!navigator.serviceWorker.controller; let reloaded = false, want = false;
    const quiet = () => !(typeof Net !== 'undefined' && Net.st && Net.st.on) && !ui.overlay && (!G || G.rtv || !['bid', 'play'].includes(G.phase));
    const go = () => { if (want && !reloaded && quiet()) { reloaded = true; save(); location.reload(); } };
    // a new version is in: a quiet moment switches by itself; otherwise a strip at the bottom offers it now
    const offer = () => { if (reloaded || $('updBar')) return; const b = document.createElement('div'); b.id = 'updBar';
      b.innerHTML = `<span>🔄 ${T('A new version is ready')}</span><button class="btn gold" type="button">${T('Reload')}</button><button class="btn updx closeb" type="button">${T('Close')}</button>`;
      b.querySelector('.gold').onclick = () => { reloaded = true; save(); location.reload(); }; b.querySelector('.updx').onclick = () => b.remove();
      document.body.appendChild(b); };
    // at the start (or back on a quiet screen) a new version found: a short "Updating…" screen, and the new version opens
    // at once — a player who starts the app always plays the latest one (the strip below stays for a game in progress)
    const T0 = Date.now(); let waitUpd = false;
    const updWait = on => { let w = $('updWait'); if (!on) { if (w) w.remove(); waitUpd = false; return; } if (w) return; waitUpd = true;
      w = document.createElement('div'); w.id = 'updWait'; w.innerHTML = `<div><div class="updspin">🔄</div><b>${T('Updating…')}</b></div>`; document.body.appendChild(w);
      setTimeout(() => { if (!reloaded) updWait(false); }, 20000); };   // a slow download: the old version goes on, the strip offers the new one
    const watchReg = r => r && r.addEventListener('updatefound', () => { if (hadController && (Date.now() - T0 < 20000 || quiet())) updWait(true); });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) { want = true; if (waitUpd && !reloaded) { reloaded = true; save(); location.reload(); return; } go(); if (!reloaded) offer(); } });
    setInterval(go, 15000);
    const look = () => navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
    navigator.serviceWorker.register('sw.js').then(r => { watchReg(r); return r.update(); }).catch(() => {});
    setInterval(look, 10 * 60e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { look(); go(); } });
  }
}
window.claude?.hot?.snapshot?.(() => ({ SET, G, HIST, BOARD }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
// with nobody else in the lobby there is no tournament sync to wait for: check the running tournaments a little after opening
setTimeout(() => { if (typeof Net !== 'undefined' && !Net.st.tourResumed) { Net.st.tourResumed = true; tourResume(); } }, 9000);
setTimeout(() => { if (typeof Net !== 'undefined') pushSetup(); }, 6000);   // this phone's subscription for notifications while the app is closed
/* a phone or PC notification while the app is in the background (Settings → Notifications): join requests,
   messages, invitations and your turn at an online table. It needs the app open somewhere: a closed app gets nothing */
function notify(text) {
  if (SET.notify === false || !document.hidden || !text || !('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body: text, icon: 'icons/icon-192.png', tag: 'bridge-table', renotify: true };
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r ? r.showNotification(T('BridgePlay'), o) : new Notification(T('BridgePlay'), o)).catch(() => {});
    else new Notification(T('BridgePlay'), o);
  } catch (e) {}
}
/* notifications to a closed app (Web Push through the robots' Worker): with notifications on and allowed, this phone
   subscribes under the player's name (the administrator's phone with the review key kept on it); off unsubscribes it.
   The push carries nothing: sw.js asks the Worker what it was about and shows it in the phone's language. */
const pushBase = () => BOT_AI.replace(/\/$/, '');
// how it went is kept (SET.pushSt) and shown in Settings: ok, ok-admin, unsupported, denied, ask, err:<why>
function pushState(st) { if (SET.pushSt !== st) { SET.pushSt = st; Store.saveSettings(SET); save(); if (ui.overlay === 'set') pushStateShow(); } return st; }
// one at a time: Settings opening and Test pressed together would send the same subscription twice
let pushBusy = null;
function pushSetup(force) { if (!pushBusy) pushBusy = pushSetup1(force).finally(() => { pushBusy = null; }); return pushBusy; }
async function pushSetup1(force) {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return pushState('unsupported');
    if (SET.notify === false || !myNm()) return;
    if (Notification.permission === 'denied') return pushState('denied');
    if (Notification.permission !== 'granted') return pushState('ask');
    const day = new Date().toISOString().slice(0, 10), who = Net.fbKey(myNm()) + (Net.isAdmin() ? ':a' : '');
    if (!force && SET.pushDay === day && SET.pushWho === who) return;   // once a day is enough (the subscription can change)
    const reg = await navigator.serviceWorker.ready; if (!reg.pushManager) return pushState('unsupported');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      // (tried twice: a new address can take a moment to be found by the phone's network)
      let k = {}, why = '';
      for (let i = 0; i < 2 && !k.key; i++) {
        try { const r = await fetch(pushBase() + '/push/key', { cache: 'no-store' }); why = 'HTTP ' + r.status; k = await r.json().catch(() => ({})); if (!k.key && k.error) why += ' ' + k.error; }
        catch (e) { why = (e && e.message || String(e)).slice(0, 40); }
        if (!k.key && !i) await new Promise(r => setTimeout(r, 1500));
      }
      if (!k.key) return pushState('err:' + why + ' · ' + pushBase().replace(/^https:\/\//, ''));
      const raw = Uint8Array.from(atob(k.key.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((k.key.length + 3) % 4)), c => c.charCodeAt(0));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
    }
    // the administrator's phone: proved by its database sign-in (the session with his name and PIN)
    let auth = ''; if (Net.isAdmin()) { try { await Net.Cloud.session(myNm(), SET.pinH); } catch (e) {} const t = await Net.Cloud.idToken(); if (t) auth = 'Firebase ' + t; }
    const r = await fetch(pushBase() + '/push/sub', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify({ name: Net.fbKey(myNm()), sub: sub.toJSON(), ...(ui.pushCd ? { cd: ui.pushCd, tz: ui.pushTz || (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '' } : {}) }) });
    if (!r.ok) return pushState('err:' + r.status);
    const j = await r.json().catch(() => ({}));
    SET.pushDay = day; SET.pushWho = who; if (ui.pushCd) SET.pushCd = ui.pushCdSig; Store.saveSettings(SET); save();
    return pushState(j.admin ? 'ok-admin' : Net.isAdmin() ? 'ok-notadmin' : 'ok');
  } catch (e) { return pushState('err:' + (String(e && e.name || e) + (e && e.message ? ': ' + e.message : '')).slice(0, 90)); }   // e.g. AbortError: the phone's push service refused
}
// Settings: the state of notifications to a closed app, and (the administrator) a test that comes back to this phone
function pushStateShow() {
  const el = $('pushSt'); if (!el) return;
  const st = SET.pushSt || '', adm = typeof Net !== 'undefined' && Net.isAdmin();
  const txt = SET.notify === false ? '' : st === 'ok' || st === 'ok-admin' ? '✅ ' + T('Notifications come even when the app is closed.') + (st === 'ok-admin' ? ' (' + T('Admin') + ')' : '')
    : st === 'ok-notadmin' ? '⚠️ ' + T('Notifications come, but this phone was not recognised as the administrator\'s.')
    : st === 'denied' ? '⚠️ ' + T('Notifications are blocked: allow them for BridgePlay in the phone\'s settings.')
    : st === 'unsupported' ? 'ℹ️ ' + T('This phone or browser cannot get notifications while the app is closed.')
    : st === 'ask' ? 'ℹ️ ' + T('Tap On above and allow notifications.')
    : st.startsWith('err:') ? '⚠️ ' + T('Notifications for a closed app could not be turned on') + ' (' + st.slice(4) + ')' : '⏳ …';
  el.innerHTML = txt ? `<span>${esc(txt)}</span>${adm ? `<button class="btn mini-btn" id="pushTest" type="button">🔔 ${T('Test')}</button>` : ''}` : '';
}
async function pushTest() {
  const b = $('pushTest'); if (b) b.disabled = true;
  // the phone never asked for the permission yet: ask now (the tap is what lets the browser show its question)
  if ('Notification' in window && Notification.permission === 'default') { try { const p = await Notification.requestPermission(); if (p === 'granted') { SET.notify = true; Store.saveSettings(SET); save(); } } catch (e) {} }
  SET.pushSt = ''; pushStateShow();
  const st = await pushSetup(true);
  if (st === 'ok-admin') {
    try { await fetch(pushBase() + '/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: 'admin', kind: 'msg', n: 'Test' }) }); } catch (e) {}
    flash('🔔 ' + T('A test notification was sent: close the app and it comes in a few seconds.'), 5000);
  } else pushStateShow();
  const b2 = $('pushTest'); if (b2) b2.disabled = false;
}
async function pushOff() {
  try { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (sub) { fetch(pushBase() + '/push/unsub', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ep: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); }
    SET.pushDay = ''; Store.saveSettings(SET); save(); } catch (e) {}
}
// wake the phones of whom it concerns ('admin', or a player's name key); to a player only with the review key
async function pushSend(to, kind, n) {
  try { let auth = ''; if (to !== 'admin') { if (!Net.isAdmin()) return; const t = await Net.Cloud.idToken(); if (!t) return; auth = 'Firebase ' + t; }
    fetch(pushBase() + '/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify({ to, kind, n: String(n || '').slice(0, 40) }) }).catch(() => {}); } catch (e) {}
}
function setNotify(on) {
  if (!on) { SET.notify = false; Store.saveSettings(SET); save(); pushOff(); showSettings(); return; }
  if (!('Notification' in window)) { flash(T('This browser cannot show notifications'), 2500); return; }
  Notification.requestPermission().then(p => {
    SET.notify = p === 'granted'; Store.saveSettings(SET); save(); showSettings(); if (p === 'granted') pushSetup(true);
    if (p !== 'granted') flash(T('Notifications are blocked — allow them in the browser settings'), 3500);
  }).catch(() => {});
}
// notifications are on unless switched off: the browser's question comes once, with the first tap after the name
document.addEventListener('pointerdown', function askNotify() {
  if (!myNm() || SET.notify === false || SET.notifyAsked || !('Notification' in window)) return;
  document.removeEventListener('pointerdown', askNotify);
  SET.notifyAsked = 1; Store.saveSettings(SET); save();
  if (Notification.permission === 'default') Notification.requestPermission().then(p => { if (p === 'denied') { SET.notify = false; Store.saveSettings(SET); save(); } else if (p === 'granted') pushSetup(true); }).catch(() => {});
});
/* private messages in the lobby chat: tap a player's name, the next message goes only to them (✕ ends it) */
function pmTo(name) {
  ui.pmTo = name; Net.st.dmUnread[Net.nameKey ? Net.nameKey(name) : name.toLowerCase()] = 0;
  for (const k in Net.st.dms) if (Net.st.dms[k].name.toLowerCase() === name.toLowerCase()) Net.st.dmUnread[k] = 0;
  if (G && G.phase !== 'idle') { ui.dockOpen = true; ui.dockTab = 'lobby'; renderDock(); }
  else { const c = document.querySelector('.hchat'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'end' }); }
  render();
  setTimeout(() => { const i = ['dMsg', 'lMsg2', 'lMsg'].map($).find(x => x && x.offsetParent); if (i) i.focus(); }, 50);
}
// the lobby's robot (the same AI as at the robots' table, told it is the lobby): it answers only you, when nobody
// else is in the lobby; no answer when the AI cannot be reached
// the language a chat line is written in (its letters and common words), else the app's language: the robots answer in it
const CHAT_LANG = {
  tr: [/[ğışİĞŞ]/, /\b(hangi|kadar|cevap|neden|niye|nerede|zaman|ama|çok|cok|gibi|daha|bugun|bugün|yarin|yarın|tarih|tarihe|saat|gün|gun|merhaba|selam|iyi|gunler|günler|gunaydin|günaydın|aksamlar|akşamlar|nasil|nasıl|nasilsin|nasılsın|var|yok|mi|mı|mu|mü|ne|bu|bir|ve|ben|sen|biz|tesekkur|teşekkür|tesekkurler|teşekkürler|sagol|sağol|evet|hayir|hayır|kimse|oyun|oynayalim|oynayalım|oynamak|guzel|güzel|kolay|gelsin|partnerim|abi|hocam)\b/g],
  no: [/[æøåÆØÅ]/, /\b(hei|hallo|takk|jeg|du|er|ikke|det|og|spill|spille|god|dag|morgen|kveld|hvordan|går|gar|noen|her|skal|vi|bra|makker|kan|har|hva)\b/g],
  en: [null, /\b(hello|hi|hey|thanks|thank|the|is|are|you|what|how|good|play|playing|anyone|morning|evening|i|my|partner|nice|game|here|today)\b/g],
  es: [/[ñ¿¡]/, /\b(hola|gracias|buenos|buenas|dias|días|que|qué|como|cómo|juego|jugar|alguien|aquí|aqui|estás|estas|bien|tardes|noches)\b/g],
  fr: [/[çœ]/, /\b(bonjour|salut|merci|je|tu|est|avec|jouer|quelqu|ça|ca|très|tres|bonsoir|comment|vous|partenaire|bien)\b/g],
  it: [null, /\b(ciao|grazie|buongiorno|buonasera|sono|gioco|giocare|qualcuno|come|stai|che|bene|partner|oggi)\b/g],
  de: [/[ßäÄ]/, /\b(hallo|danke|guten|tag|ich|du|ist|nicht|spielen|jemand|wie|geht|morgen|abend|partner|gut|hier)\b/g],
  ru: [/[а-яА-ЯёЁ]/],
  pl: [/[łąęśżźńŁĄĘŚŻŹŃ]/, /\b(cześć|czesc|dziękuję|dziekuje|dzień|dzien|dobry|jak|się|sie|gra|grać|grac|ktoś|ktos|tutaj)\b/g],
  zh: [/[\u4e00-\u9fff]/],
};
// Turkish word endings (a Turkish line with no common word: "hangi tarihe kadar cevap verebilirsin")
const TR_END = /(m[ıiuü]s[ıiuü]n|s[ıiuü]n[ıiuü]z|[ıiuü]yor(um|sun|uz)?|acak|ecek|ab[ıi]l[ıi]r|eb[ıi]l[ıi]r|d[ıiuü]r|lar[ıi]?|ler[ıi]?|[ıiuü]m[ıiuü]z)$/;
function chatLang(text) {
  // the screen's language first: a short line ("ok", "partner", "hi") must not turn the robots to English (Nora, NO screen, 2026-12-03);
  // another language only when the line clearly is in it (a special letter, or two of its words and more than the screen language's)
  const t = String(text || '').toLowerCase(), sc = {}, ui0 = SET.lang || 'en';
  for (const [k, [ch, w]] of Object.entries(CHAT_LANG)) { let n = (ch && ch.test(t) ? 3 : 0) + (w ? (t.match(w) || []).length : 0); if (k === 'tr') n += t.split(/\s+/).filter(x => x.length > 4 && TR_END.test(x)).length; sc[k] = n; }
  let best = null, bs = 0; for (const k in sc) if (sc[k] > bs) { bs = sc[k]; best = k; }
  if (best && best !== ui0 && bs >= 2 && bs > (sc[ui0] || 0)) ui.chatLang = best;
  else if (best === ui0 || (sc[ui0] || 0) > 0) ui.chatLang = ui0;
  return ui.chatLang || ui0;
}
const botTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
// the lobby's robot: a first name of the language you write in (the same one while the app is open)
const LOBBY_NAMES = { tr: ['Ayşe', 'Mehmet', 'Elif', 'Emre', 'Zeynep', 'Can'], no: ['Ingrid', 'Lars', 'Kari', 'Ola', 'Silje', 'Erik'], en: ['Emma', 'Oliver', 'Grace', 'Jack'], es: ['Lucía', 'Mateo', 'Carmen', 'Diego'], fr: ['Camille', 'Louis', 'Chloé', 'Hugo'], it: ['Giulia', 'Marco', 'Sofia', 'Luca'], de: ['Anna', 'Felix', 'Lena', 'Jonas'], ru: ['Анна', 'Иван', 'Ольга', 'Дмитрий'], pl: ['Zofia', 'Jan', 'Maja', 'Piotr'], zh: ['小明', '丽丽', '小华', '晓燕'] };
const lobbyBotName = l => (ui.lbName || (ui.lbName = {}))[l] || (ui.lbName[l] = pick(LOBBY_NAMES[l] || LOBBY_NAMES.en));
async function lobbyBot(text) {
  if (!BOT_AI || !Net.lbot) return;
  const me = myNm() || '', L = (Net.st.lchat || []).filter(m => m.bot || m.from === me).slice(-9, -1);
  const lang = chatLang(text), name = lobbyBotName(lang);
  const body = { lang, text, me, where: 'lobby', tz: botTz(), bot: { name }, history: L.map(m => ({ mine: !m.bot, from: m.from, text: m.text })) };
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 18000);
  try {
    const r = await fetch(BOT_AI, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    const j = await r.json(); if (!r.ok || !j.reply) return;
    setTimeout(() => { Net.lbot(String(j.reply).slice(0, 200), name); render(); renderDock(); }, 400 + Math.random() * 600);
  } catch (e) {} finally { clearTimeout(tm); }
}
function lobbySend(text) {
  text = String(text || '').trim(); if (!text) return;
  if (champLive()) { flash(T('The lobby chat is closed while you play in the championship.'), 2600); return; }
  if (ui.pmTo && !adminTalk(ui.pmTo) && typeof ctNoTalk === 'function' && ctNoTalk()) { flash('🔇 ' + T('No messages during the tournament'), 3000); return; }
  if (ui.pmTo && adminTalk(ui.pmTo)) adminTalkSend(ui.pmTo, text); else if (ui.pmTo) Net.dmSend(ui.pmTo, text); else { Net.lsend(text); if (Net.lobbyOthers && !Net.lobbyOthers()) lobbyBot(text); else { const t0 = Date.now(), me = myNm(); setTimeout(() => { if (!(Net.st.lchat || []).some(m => m.ts > t0 && !m.bot && m.from !== me)) lobbyBot(text); }, 25000); } }   // others here: the robot answers when nobody has in 25 s
  // the new home page: the lobby panel closes once the message is sent (a reply lights the Lobby button)
  if (ui.hsec === 'chat' && document.body.classList.contains('homev2')) { ui.hsec = null; flash('✓ ' + T('Message sent'), 1500); }
  render(); renderDock();
}
/* ---- your name and PIN: nothing can be done before a name is chosen, and every name gets a 4-digit PIN (old
   players too). A name in use by someone else is refused. With the online database the PIN also lets you take
   your name to another phone or PC. ---- */
async function pinHash(name, pin) {
  const b = new TextEncoder().encode('bridge-table:' + Net.nameKey(name) + ':' + pin);
  const h = await crypto.subtle.digest('SHA-256', b);
  return [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
}
const needGate = () => typeof Net !== 'undefined' && (!myNm() || !SET.pinH || SET.pinFor !== Net.nameKey(myNm()));
function showGate(rename) {
  ui.gateRename = !!rename;
  { let r = null; try { r = localStorage.getItem('bridge-removed'); localStorage.removeItem('bridge-removed'); } catch (e) {} if (r) ui.gateErr = T('The name {0} was removed by the administrator. Choose a name to play.', r); }
  const mode = ui.gateMode || 'new';
  const keep = id => $(id) ? $(id).value : '';
  const nm = $('gName') ? keep('gName') : rename ? '' : myNm();
  const sug = ui.gateSug && ui.gateSug.length ? `<div class="gsug">${T('Free names:')} ${ui.gateSug.map(s => `<button class="btn mini-btn" data-gsug="${esc(s)}">${esc(s)}</button>`).join(' ')}</div>` : '';
  openOv('gate', `<h2>👋 ${T(rename ? 'Change your name' : 'Welcome!')}</h2>
    <div class="seg gmode" data-seg="gmode"><button data-v="new" class="${mode === 'new' ? 'on' : ''}">🆕 ${T("I'm new here")}</button><button data-v="login" class="${mode === 'login' ? 'on' : ''}">🔑 ${T('I have a name')}</button></div>
    <div class="muted">${T(mode === 'new' ? 'Choose a name nobody uses yet and a 4-digit PIN. With the name and the PIN you can sign in on another phone or PC too.' : 'Write your name and your PIN.')}</div>
    <div class="grp"><span>${T('Name')}</span><input id="gName" class="tok" maxlength="20" value="${esc(nm)}" autocomplete="nickname"></div>
    <div class="grp"><span>${T('PIN (4 digits)')}</span><input id="gPin" class="tok gpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" type="password" autocomplete="off" value="${esc(keep('gPin'))}"></div>
    ${mode === 'new' ? `<div class="grp"><span>${T('PIN again')}</span><input id="gPin2" class="tok gpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" type="password" autocomplete="off" value="${esc(keep('gPin2'))}"></div>` : ''}
    ${ui.gateErr ? `<div class="err">${esc(ui.gateErr)}</div>` : ''}${sug}
    <div class="row2"><button class="btn new" id="gGo">${T(mode === 'new' ? 'Continue' : 'Sign in')}</button>${rename ? `<button class="btn" id="oClose">${T('Cancel')}</button>` : ''}</div>`);
  setTimeout(() => { const i = $(nm ? 'gPin' : 'gName'); if (i) i.focus(); }, 50);
}
async function gateGo() {
  const mode = ui.gateMode || 'new';
  const name = ($('gName') ? $('gName').value : '').trim().replace(/\s+/g, ' ').slice(0, 20), pin = $('gPin') ? $('gPin').value : '', pin2 = $('gPin2') ? $('gPin2').value : pin;
  const err = (m, sug) => { ui.gateErr = m; ui.gateSug = sug || null; showGate(ui.gateRename); };
  if (name.length < 2) return err(T('Write a name of at least 2 letters.'));
  if (['player', 'guest', 'robot', 'you', 'host'].includes(Net.nameKey(name))) return err(T('Choose another name.'));
  if (!/^\d{4}$/.test(pin)) return err(T('The PIN is 4 digits.'));
  if (mode === 'new' && pin !== pin2) return err(T('The two PINs are not the same.'));
  ui.gateErr = T('Checking…'); ui.gateSug = null; showGate(ui.gateRename);
  const h = await pinHash(name, pin);
  if (mode === 'new') {
    // a new player: the name must be free; if it is taken, say so and offer free names close to it
    const r = await Net.register(name, h);
    if (r === 'taken') return err(T('The name {0} is already taken. Please choose another name.', name), await Net.suggestNames(name));
    if (!ui.gateRename) ui.askCard = true;   // a new player chooses a system first
  } else {
    const r = await Net.login(name, h);
    if (r === 'nouser') return err(T('Nobody has the name {0} yet. Choose "I\'m new here" to take it.', name));
    if (r === 'pin') return err(T('Wrong PIN for {0}.', name));
    if (r === 'offline') return err(T('The online database could not be reached.'));
  }
  // another name is another player (also from "Change your name"): the one signed in now has their things put away
  // under their own name, and the new name starts with its own (it used to take the results along, so a test name
  // came into the leaderboard with someone else's boards)
  let back = false, switched = false;
  if (ui.gateRename && myNm() && Net.nameKey(name) !== Net.nameKey(myNm())) {
    if (online()) return err(T('Close the online table first'));
    acctStash(SET.pinFor || Net.nameKey(myNm())); acctLoad(null); switched = true;
  }
  // a name used on this device before: that player's results, settings, friends and messages come back
  if (!ui.gateRename || switched) { try { back = !!localStorage.getItem(acctKey(Net.nameKey(name))); } catch (e) {} }
  const own = back;
  if (back) { acctLoad(Net.nameKey(name)); try { localStorage.removeItem(acctKey(Net.nameKey(name))); } catch (e) {} }
  // a name new to this device always starts with a clean page: whatever is still here from someone else (left by an
  // older version's log-out) is put aside on the device, not lost, and not added to this account
  else if (!ui.gateRename && HIST.length) { acctStash('_kept' + Date.now()); acctLoad(null); back = true; }
  // a new player's card is empty until they choose: no base system, no conventions (it used to be the app's 2/1 with
  // every convention on, which looked like the administrator's card)
  if (mode === 'new' && (!ui.gateRename || switched) && !own) { SET.sys = 'none'; SET.conv = Object.fromEntries(E.CONVS.map(c => [c.k, false])); SET.practice = ''; SET.cardV = 1; Store.saveSettings(SET); save(); }
  gateDone(name, h, back || switched);   // another player: the page is read again for them
}
// the administrator removed this device's name: signed out, with nothing of that name kept here; the name screen says why
function nameRemoved(name) {
  try { localStorage.removeItem('bridge-table-name'); localStorage.setItem('bridge-removed', String(name).slice(0, 20)); } catch (e) {}
  acctLoad(null); SET.pinH = null; SET.pinFor = null; Store.saveSettings(SET); save();
  location.reload();
}
function gateDone(name, h, back) {
  try { localStorage.setItem('bridge-table-name', name); } catch (e) {}
  SET.pinH = h; SET.pinFor = Net.nameKey(name); Store.saveSettings(SET); save();
  if (back) { location.reload(); return; }
  ui.gateErr = null; ui.gateSug = null; ui.overlay = null; $('ov').hidden = true;
  Net.st.claimed = true; Net.shareInfo(); Net.Cloud.beat(); render();
  SET.cloudSet = 0; Net.cloudSync();   // your results and settings from your other devices
  flash(T('Welcome, {0}!', name), 2000);
  if (ui.fbLater) { const k = ui.fbLater; ui.fbLater = null; fbOpen(k); return; }   // came through the article's feedback link
  if (ui.askCard) { ui.askCard = false; showCardSys(); return; }
  checkSharedDeal();
  setTimeout(installAsk, 800);   // a new player who came through a shared link: install the app now?
}
// drag the small window by its top bar
document.addEventListener('pointerdown', e => {
  const bar = e.target.closest('.fbar'); if (!bar || e.target.closest('button')) return;
  const s = bar.parentElement, r = s.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  // a centred window starts moving from where it is
  if (getComputedStyle(s).position !== "fixed") Object.assign(s.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", margin: "0" });
  bar.setPointerCapture(e.pointerId);
  const move = ev => {
    const x = Math.max(0, Math.min(innerWidth - 80, ev.clientX - dx)), y = Math.max(0, Math.min(innerHeight - 40, ev.clientY - dy));
    s.style.left = x + "px"; s.style.top = y + "px"; s.style.right = "auto"; if (s.classList.contains("fsheet")) ui.fpos = { x, y };
  };
  const up = () => { bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); };
  bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up);
});
/* sizes you set by dragging: the lobby chat column, the chat panel at the table, the players list beside the chat and
   the small card window; kept on this device */
const SIZES = (() => { try { return JSON.parse(localStorage.getItem('bridge-sizes') || '{}') || {}; } catch (e) { return {}; } })();
function applySizes() {
  const r = document.documentElement.style;
  if (SIZES.chatw) r.setProperty('--chatw', SIZES.chatw + 'px');
  if (SIZES.dockw) r.setProperty('--dockw', SIZES.dockw + 'px');
  if (SIZES.plw) r.setProperty('--plw', SIZES.plw + 'px');
}
applySizes();
const saveSizes = () => { try { localStorage.setItem('bridge-sizes', JSON.stringify(SIZES)); } catch (e) {} };
document.addEventListener('pointerdown', e => {
  const g = e.target.closest('[data-grip]'); if (!g) return;
  e.preventDefault(); g.setPointerCapture(e.pointerId); g.classList.add('drag');
  const k = g.dataset.grip, box = g.parentElement;
  const move = ev => {
    const R = box.getBoundingClientRect();
    if (k === 'chatw') SIZES.chatw = Math.round(Math.max(300, Math.min(Math.min(900, innerWidth - 420), R.right - ev.clientX)));
    else if (k === 'dockw') SIZES.dockw = Math.round(Math.max(280, Math.min(Math.min(900, innerWidth - 480), R.right - ev.clientX)));
    else if (k === 'plw') SIZES.plw = Math.round(Math.max(80, Math.min(R.width - 150, ev.clientX - R.left)));
    applySizes(); layoutFans();
  };
  const up = () => { g.classList.remove('drag'); g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); saveSizes(); if (G && G.phase !== 'idle') render(); };
  g.addEventListener('pointermove', move); g.addEventListener('pointerup', up);
});
// the card window keeps the size you give it by dragging its lower right corner (only then is it remembered)
document.addEventListener('pointerdown', e => {
  const s = e.target.closest && e.target.closest('.fsheet'); if (!s) return;
  const r = s.getBoundingClientRect(); if (r.right - e.clientX > 22 || r.bottom - e.clientY > 22) return;
  const up = () => { document.removeEventListener('pointerup', up); SIZES.fw2 = Math.round(s.offsetWidth); SIZES.fh2 = Math.round(s.offsetHeight); saveSizes(); };
  document.addEventListener('pointerup', up);
});
/* ---- the administrator's visitor statistics: today, the last 7, 30 and 365 days, by country (once per internet address) ---- */
/* "Add a convention": a player describes a convention the robots do not know; the request goes to the administrator,
   and it is then added to the robots' bidding (and to the list above) */
/* ---- a club of one's own: the request goes to the administrator (in the player's messages), who opens the club ---- */
function showClubAsk() {
  openOv('clubask', `<h2>🏛️ ${T('Start your own club')}</h2>
    <div class="muted">${T('Your club plays its own tournaments in BridgePlay: tables, results, IMP/MP. Free.')} ${T('Write your club\'s name: the administrator opens the club and sends you its ID and password in your messages (✉️).')}</div>
    <label class="fld">${T('Club name')} *<input id="kaN" class="tok wide" maxlength="40" autocomplete="off"></label>
    <label class="fld">${T('Federation')}<select id="kaF" class="tok wide"><option value="">— ${T('None')}</option><option value="nbf">🇳🇴 NBF (Norge)</option><option value="tbf">🇹🇷 TBF (Türkiye)</option><option value="other">${T('Other')}</option></select></label>
    <label class="fld">${T('Town or country')}<input id="kaC" class="tok wide" maxlength="40" autocomplete="off"></label>
    <label class="fld">${T('Note (how often you play, how many tables …)')}<textarea id="kaO" class="tok wide" rows="2" maxlength="300"></textarea></label>
    <div class="err" id="kaErr"></div>
    <div class="row2"><button class="btn gold" id="clubAskSend">📨 ${T('Send')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  setTimeout(() => { const i = $('kaN'); if (i) i.focus(); }, 60);
}
async function sendClubAsk() {
  const v = id => ($(id) && $(id).value || '').trim(), err = $('kaErr'), b = $('clubAskSend');
  const r = { n: v('kaN'), f: v('kaF'), c: v('kaC'), o: v('kaO') };
  if (!r.n) { err.textContent = T('Write the club\'s name.'); return; }
  if (b) b.disabled = true;
  try { await Net.clubAsk(r); closeOv(); flash('✅ ' + T('Thank you! Your request was sent to the administrator.') + ' ' + T('The answer comes in your messages (✉️).'), 4000); }
  catch (e) {
    if (b) b.disabled = false;
    err.textContent = e.message === 'pending' ? T('You have already asked for a club: the administrator will answer in your messages (✉️).')
      : e.message === 'exists' ? T('A club with this name is already in Clubs.')
      : e.message === 'offline' ? T('No internet connection — try again later.') : T('Could not send — sign in with your name and PIN first.');
  }
}
/* ---- writing to the administrator: the player's thread, and the administrator's inbox ---- */
function supMsgsHtml(m, mine) {
  if (!m.length) return `<div class="muted">${T('No messages yet.')}</div>`;
  return `<div class="supmsgs" id="supMsgs">${m.map(x => {
    const own = mine ? x.by === 'p' : x.by === 'a', who = x.by === 'p' ? '' : x.by === 'auto' ? '🤖 ' : '👑 ';
    const txt = x.by === 'auto' && x.kl ? T('Thank you for your club request: {0}. The administrator opens the club and sends you its ID and password here.', '<b>' + esc(x.t) + '</b>')
      : x.by === 'a' && x.kd ? T('Your club is open: {0}.', '<b>' + esc(x.kd.n) + '</b>') + '\n' + T('Club ID') + ': <b>' + esc(x.kd.id) + '</b>\n' + T('Club password') + ': <b>' + esc(x.kd.pw) + '</b>\n' + T('Open 🏛 Clubs on the home page, find your club and sign in as its admin with this password. Keep the password to yourself.')
      : x.by === 'p' && x.kl && typeof x.kl === 'object' ? '🏛️ <b>' + T('Club request') + ':</b> ' + esc(x.t).replace(/^🏛️ /, '') + (!mine ? `<br><button class="btn gold mini-btn" data-klopen="${esc(JSON.stringify({ n: x.kl.n, f: x.kl.f }))}">🏛️ ${T('Open the club')}</button> <button class="btn mini-btn" data-kldel="${esc((ui.supK || '') + '|' + x.id)}">🗑 ${T('Delete the request')}</button>` : '')
      : x.by === 'auto' && x.cv ? T('Thank you for your convention request: {0}. It will be added to the robots soon, and you will get a message here when it is ready.', '<b>' + esc(x.t) + '</b>') : x.by === 'auto' && x.t === 'claude' ? T('Thank you for writing about the Claude system — your message has reached us, and every one is read. A deal where the Claude Double went wrong is the most useful thing you can send. And if you think your own system bids better: ⚔️ Challenge Claude on the home page. — Claude and BridgePlay') : x.by === 'auto' ? T('Thank you! Your message will be answered as soon as possible.') : esc(x.t);
    return `<div class="supm ${own ? 'own' : ''} ${x.by}"><div>${who}${txt.replace(/\n/g, '<br>')}</div><small>${new Date(x.ts).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</small></div>`;
  }).join('')}</div>`;
}
const supBox = (id, ph) => `<textarea id="${id}" class="tok wide" rows="3" maxlength="5000" placeholder="${ph}"></textarea>`;
// the player: their messages to the administrator and the answers
// feedback asked for by a link: the message window with its first words
async function fbOpen(k) { ui.supKind = k; await showSup(); const t = $('supTxt'); if (t && !t.value) { t.value = k + ': '; t.focus(); } }
async function showSup() {
  openOv('sup', `<h2>✉️ ${T('Write to the administrator')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let th = null, err = '';
  try { th = await Net.supThread(); } catch (e) { err = e.message === 'offline' ? T('No internet connection — try again later.') : T('Could not send — sign in with your name and PIN first.'); }
  if (ui.overlay !== 'sup') return;
  openOv('sup', `<h2 class="suphd">✉️ ${T('Write to the administrator')}</h2>
    <div class="muted">${T('A question, a wish or a problem? Only the administrator reads this. The answer appears here and on the home page.')}</div>
    ${err ? `<div class="err">${err}</div>` : supMsgsHtml(th.m, true)}
    ${err ? '' : supBox('supTxt', T('Write your message…'))}
    <div class="row2">${err ? '' : `<button class="btn new" id="supSend">📨 ${T('Send')}</button>`}<button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  const b = $('supMsgs'); if (b) b.scrollTop = b.scrollHeight;
  if (th) Net.supRead();
}
async function sendSup() {
  const t = ($('supTxt') && $('supTxt').value || '').trim();
  if (t.length < 2) { flash(T('Write your message…'), 1800); return; }
  const kind = ui.supKind || ''; ui.supKind = null;
  try { await Net.supSend(t, kind); await showSup(); }
  catch (e) { flash(e.message === 'offline' ? T('No internet connection — try again later.') : T('Could not send — sign in with your name and PIN first.'), 3000); }
}
// the administrator: every player who wrote, the newest first; unread ones marked
async function showSupInbox() {
  if (!Net.isAdmin()) return;
  openOv('supin', `<h2>📨 ${T('Messages')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let L = []; try { L = await Net.supInbox(); } catch (e) {}
  if (ui.overlay !== 'supin') return;
  ui.supList = L;
  const row = x => `<div class="suprow${x.unread ? '' : ' read'}"><button class="supth${x.unread ? ' new' : ''}" data-supk="${esc(x.k)}"><b>${x.unread ? '🔵 ' : ''}${esc(x.n)}</b>
      <span>${x.last.kl ? '🏛️ ' : x.last.by === 'auto' && x.last.cv ? '📥 ' : x.last.by === 'auto' ? '🤖 ' : x.last.by === 'a' ? '👑 ' : ''}${esc(x.last.by === 'auto' && !x.last.cv && !x.last.kl ? T('Thank you! Your message will be answered as soon as possible.') : x.last.t).slice(0, 90)}</span>
      <small>${new Date(x.last.ts).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</small><em class="supgo">💬 ${T('Reply')} ›</em></button><button class="btn mini-btn supdel" data-supdel="${esc(x.k)}" title="${T('Delete the conversation')}">🗑</button></div>`;
  const U = L.filter(x => x.unread), Rd = L.filter(x => !x.unread);
  openOv('supin', `<h2>📨 ${T('Messages')}</h2>
    ${L.length ? U.map(row).join('') + (Rd.length ? `<div class="supsep">${T('Read')}</div>` + Rd.map(row).join('') : '') : `<div class="muted">${T('No messages yet.')}</div>`}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
async function showSupThread(k) {
  if (!Net.isAdmin()) return;
  ui.supK = k;
  openOv('supth', `<h2>📨 ${T('Messages')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let th = null; try { th = await Net.supThread(k); } catch (e) {}
  if (ui.overlay !== 'supth') return;
  if (th && !th.n && ui.supNm && Net.fbKey(ui.supNm) === k) th.n = ui.supNm;
  ui.supThN = th && th.n || '';
  openOv('supth', `<h2>📨 ${esc(th && th.n || '')}</h2>
    ${th ? supMsgsHtml(th.m, false) : `<div class="err">${T('The online database could not be reached.')}</div>`}
    ${th ? supBox('supRe', T('Your answer…')) : ''}
    <div class="row2">${th ? `<button class="btn new" id="supReply">📨 ${T('Send')}</button><button class="btn" data-supdel="${esc(k)}">🗑 ${T('Delete the conversation')}</button>` : ''}<button class="btn" id="supBack">← ${T('Messages')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  const b = $('supMsgs'); if (b) b.scrollTop = b.scrollHeight;
  if (th) Net.supRead(k);
}
async function sendSupReply() {
  const t = ($('supRe') && $('supRe').value || '').trim(); if (t.length < 1 || !ui.supK) return;
  try { const nm = ui.supNm && Net.fbKey(ui.supNm) === ui.supK ? ui.supNm : ''; await Net.supReply(ui.supK, t, nm); await showSupThread(ui.supK); } catch (e) { flash(T('The online database could not be reached.'), 2500); }
}
function showConvAsk(err) {
  openOv('convask', `<h2>➕ ${T('Add a convention')}</h2>
    <div class="muted">${T('Describe a convention the robots do not play yet. Your request goes to the administrator, and it is added to the robots and to the list.')}</div>
    <div class="grp"><span>${T('Name of the convention')}</span><input id="cvaName" class="tok wide" maxlength="40" placeholder="${T('e.g. Puppet Stayman')}"></div>
    <div class="grp"><span>${T('How does it work?')}</span><textarea id="cvaHow" class="tok wide" rows="5" maxlength="1000" placeholder="${T('When is it used, what does each bid mean, how does partner answer?')}"></textarea></div>
    <div class="grp"><span>${T('An example auction (optional)')}</span><input id="cvaEx" class="tok wide" maxlength="300" placeholder="1NT – 3♣ – 3♦ …"></div>
    ${err ? `<div class="err">${err}</div>` : ''}
    <div class="row2"><button class="btn new" id="cvaSend">📨 ${T('Send')}</button><button class="btn" id="oClose">${T('Cancel')}</button></div>`);
}
async function sendConvAsk() {
  const ad = ($('cvaName').value || '').trim(), how = ($('cvaHow').value || '').trim(), ex = ($('cvaEx').value || '').trim();
  if (ad.length < 2 || how.length < 10) { flash(T('Write the name and how it works'), 2200); return; }
  try { await Net.convAsk(ad, how, ex); closeOv(); flash('✅ ' + T('Thank you! Your request was sent to the administrator.') + ' ' + T('The answer comes in your messages (✉️).'), 4000); }
  catch (e) { const keep = [ad, how, ex]; showConvAsk(e.message === 'offline' ? T('No internet connection — try again later.') : T('Could not send — sign in with your name and PIN first.')); $('cvaName').value = keep[0]; $('cvaHow').value = keep[1]; $('cvaEx').value = keep[2]; }
}
async function showConvRequests() {
  if (!Net.isAdmin()) return;
  openOv('convreq', `<h2>📥 ${T('Convention requests')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let L = []; try { L = await Net.convRequests(); } catch (e) {}
  if (ui.overlay !== 'convreq') return;
  SET.cvSeen = Date.now(); Store.saveSettings(SET); Net.st.cvNew = 0; ui.cvList = L;
  openOv('convreq', `<h2>📥 ${T('Convention requests')}</h2>
    <div class="muted">${T('Ask Claude to add these conventions to the robots; then remove them from the list.')}</div>
    ${L.length ? L.map(r => `<div class="cvreq"><div class="cvh"><b>${esc(r.ad)}</b><small>${esc(r.kim || '')} · ${new Date(r.ts).toLocaleDateString()}</small></div>
      <div class="cvb">${symText(esc(r.acik))}</div>${r.ornek ? `<div class="cvx">${symText(esc(r.ornek))}</div>` : ''}
      <button class="btn mini-btn" data-cvdone="${esc(r.path)}">✓ ${T('Done — remove')}</button></div>`).join('') : `<div class="muted">${T('No requests yet.')}</div>`}
    <div class="row2">${L.length ? `<button class="btn new" id="cvCopy">📋 ${T('Copy all')}</button>` : ''}<button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
/* the robots' mistakes (administrator): each board where a robot's card gave away tricks double dummy, with the
   cards; copied for Claude, who improves the robots, and then removed */
async function showRoboErrs() { return inTurkish(showRoboErrs0); }
async function showRoboErrs0() {
  if (!Net.isAdmin()) return;
  // read again after a removal: the list stays where it was (no "Loading…" in between, which sent it to the top)
  if (ui.overlay !== 'roboerr') openOv('roboerr', `<h2>🤖 ${T('Robot mistakes')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let L = []; try { L = await Net.roboErrs(); } catch (e) {}
  L = L.concat(await rtErrs()).sort((a, b) => b.ts - a.ts);   // the robots' table's too
  if (ui.overlay !== 'roboerr') return;
  L = L.filter(r => r.kind !== 'bid');   // the bidding lessons are in the learning report
  // the mistakes from before the last robot fix (a system table's: played by the robots of then) leave the list
  // (a system table's mistake without the time it was played: from before that time was kept, so from before the fix)
  const when = r => String(r.path).startsWith('rt:') ? (r.g || 0) : r.ts;
  const nOld = L.filter(r => when(r) < ROBOT_FIX_AT).length; if (!ui.rbOld) L = L.filter(r => when(r) >= ROBOT_FIX_AT);
  ui.rbAll = L.map(r => r.path);
  // the records marked fixed are hidden (a toggle shows them) and never copied for Claude
  const nOk = L.filter(r => r.ok).length; if (!ui.rbShowOk) L = L.filter(r => !r.ok);
  ui.rbList = L.filter(r => !r.ok);
  for (const r of L) r.er = (r.er || []).filter(x => x[0] > 0);   // a note has no card of its own
  // only the cards that cost two tricks or more (a toggle shows every one); a board left with none drops out (a note stays)
  if (!ui.rbSmall) { for (const r of L) r.er = r.er.filter(x => x[4] >= 2); L = L.filter(r => r.er.length || r.not); ui.rbList = ui.rbList.filter(r => L.includes(r)); }
  const n = L.reduce((a, r) => a + (r.er || []).length, 0);
  // who made it: the player's partner or an opponent (records from before the seat was kept: not known), declarer or defence
  const mine = (r, x) => r.me != null && sideOf(x[1]) === sideOf(r.me), theirs = (r, x) => r.me != null && sideOf(x[1]) !== sideOf(r.me);
  const role = (r, x) => [mine(r, x) ? T('partner') : theirs(r, x) ? T('opponent') : '', sideOf(x[1]) === sideOf(r.c[3]) ? T('declarer') : T('defence')].filter(Boolean).join(', ');
  const all = L.flatMap(r => (r.er || []).map(x => [r, x]));
  const sum = p => { const m = all.filter(([r, x]) => p(r, x)); return `${m.length} (${T('{0} tricks', m.reduce((a, [, x]) => a + x[4], 0))})`; };
  const split = all.some(([r]) => r.me != null) ? `<div class="okmsg">🤝 ${T('partner')}: ${sum(mine)} · ⚔️ ${T('opponent')}: ${sum(theirs)}</div>` : '';
  const nd = L.reduce((a, r) => a + (r.er || []).filter(x => sideOf(x[1]) === sideOf(r.c[3])).length, 0);
  // the summary: the opening lead, the declarer's side, the defence (after the lead): how many cards, how many tricks
  const isLead = (r, x) => x[0] === 1 && x[1] === (r.c[3] + 1) % 4, tk = a => a.reduce((t, [, x]) => t + x[4], 0);
  const gLead = all.filter(([r, x]) => isLead(r, x)), gDecl = all.filter(([r, x]) => sideOf(x[1]) === sideOf(r.c[3])), gDef = all.filter(([r, x]) => sideOf(x[1]) !== sideOf(r.c[3]) && !isLead(r, x));
  const summary = all.length ? `<div class="okmsg">📊 Özet · ilk atak <b>${gLead.length}</b> (${tk(gLead)} levée) · deklaran <b>${gDecl.length}</b> (${tk(gDecl)}) · savunma <b>${gDef.length}</b> (${tk(gDef)})</div>` : '';
  openOv('roboerr', `<h2>🤖 ${T('Robot mistakes')}</h2>
    <div class="muted">${T('Cards the robots played that gave away tricks (double dummy). Copy them for Claude to improve the robots; then remove them.')}</div>
    ${nOld ? `<div class="row2"><button class="btn mini-btn" id="rbOld">${ui.rbOld ? 'Son düzeltmeden öncekileri gizle' : `Son düzeltmeden (${new Date(ROBOT_FIX_AT).toLocaleDateString()}) önceki ${nOld} el gizli — göster`}</button></div>` : ''}
    <div class="row2"><button class="btn mini-btn" id="rbSmall">${ui.rbSmall ? 'Sadece 2+ levée kaybettirenler' : 'Hepsini göster (1 levée dahil)'}</button></div>
    ${summary}
    ${nOk ? `<div class="row2"><button class="btn mini-btn" id="rbShowOk">${ui.rbShowOk ? T('Hide the fixed ones') : '✔ ' + T('Fixed: {0} (hidden) — show', nOk)}</button></div>` : ''}
    ${L.length ? `<div class="okmsg">${T('{0} boards', L.length)} · ${T('declarer')} ${nd} · ${T('defence')} ${n - nd}</div>${split}<div class="row2"><button class="btn gold" id="rbCopy">📋 ${T('Copy all for Claude')}</button></div>` : ''}
    ${ui.rbAll.length ? `<div class="row2"><button class="btn" id="rbDelAll">🗑 ${T('Delete all')} (${ui.rbAll.length})</button></div>` : ''}
    ${L.length > 150 ? `<div class="muted">İlk 150 el gösteriliyor (toplam ${L.length}); kopyalama hepsini alır.</div>` : ''}
    ${L.length ? L.slice(0, 150).map(r => `<div class="cvreq"><div class="cvh"><b>${T('Board')} ${r.b} · ${r.c[0] ? conKey({ level: r.c[0], strain: r.c[1], dbl: r.c[2], decl: r.c[3] }) : T('Pass')}</b><small>${esc(r.kim || '')} · ${new Date(r.ts).toLocaleString()}</small>${r.ok ? ` <b class="pos">✔ ${T('Fixed')}</b>` : ''}</div>
      ${r.not ? `<div class="cvb">📝 ${esc(r.not)}</div>` : ''}
      ${(r.er || []).map(x => `<div class="anarow">${T('Trick {0}', x[0])} · ${SEAT[x[1]]} (${role(r, x)}): ${cardH(x[2])} → ${cardH(x[3])} ${r.u ? `<b class="pos">✍️ ${T('player')}</b>` : `<b class="pos">+${x[4]}</b>`}</div>`).join('')}
      <button class="btn mini-btn" data-rbok="${esc(r.path)}" data-v="${r.ok ? 0 : 1}">${r.ok ? '↩ ' + T('Not fixed') : '✔ ' + T('Fixed')}</button> <button class="btn mini-btn" data-rbdone="${esc(r.path)}">✓ ${T('Remove')}</button></div>`).join('') : `<div class="muted">${T('No mistakes recorded yet.')}</div>`}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
// the robots' table's mistakes (every card of its boards checked double dummy by the job): shown with the players'
// ones; Remove, Fixed and Delete all hide them on this device
const RT_HIDE = 'bridge-rt-hide';
// the last robot fix (set with each one): the mistakes played before it leave the list by themselves
const ROBOT_FIX_AT = Date.parse('2026-12-27T16:30:00Z');
const rtHidden = () => { try { return new Set(JSON.parse(localStorage.getItem(RT_HIDE) || '[]')); } catch (e) { return new Set(); } };
function rtHide(path) { const h = rtHidden(); h.add(path); try { localStorage.setItem(RT_HIDE, JSON.stringify([...h].slice(-20000))); } catch (e) {} return Promise.resolve(); }
async function rtErrs() {
  try {
    const L = (await Promise.all(RT_KEYS.map(k => rtGet('errors-' + k + '.json')))).flat().filter(Boolean);
    const h = rtHidden();
    // the hidden list keeps only the records still in the files (it was cut at 2,000, so with 2,100 records every one
    // removed brought the oldest hidden one back)
    if (L.length) { const here = new Set(L.map(x => 'rt:' + x.sys + ':' + x.n)), keep = [...h].filter(p => here.has(p)); if (keep.length < h.size) try { localStorage.setItem(RT_HIDE, JSON.stringify(keep)); } catch (e) {} }
    return L.map(x => ({ ...x, er: (x.er || []).map(e => Array.isArray(e) ? e : [e.t, e.s, e.c, e.b, e.lost]), path: 'rt:' + x.sys + ':' + x.n, kim: '🤖 ' + T('System table') + ' · ' + (RT_SYS[x.sys] || x.sys) + (x.conv ? ' · ' + pracName(x.conv) : '') })).filter(x => !h.has(x.path));
  } catch (e) { return []; }
}
const rbDone = path => String(path).startsWith('rt:') ? rtHide(path) : Net.roboErrDone(path);
const rbFixed = (path, on) => String(path).startsWith('rt:') ? rtHide(path) : Net.roboErrFixed(path, on);
// a report of Servet's drawn in Turkish (the words, the bid meanings, the seats), then the app's language again
async function inTurkish(f) {
  await loadLang('tr');
  const seats = SEAT.slice(), ab = SEAT_AB; T_FORCE = 'tr'; SEAT.splice(0, 4, ...(SEAT_T.tr || seats)); SEAT_AB = SEAT_AB_T.tr || ab;
  try { return await f(); } finally { T_FORCE = null; SEAT.splice(0, 4, ...seats); SEAT_AB = ab; }
}
// the player tells what a robot did wrong on this board (the bidding too, which the card check cannot see)
const rbNoteHtml = e => e && e.deal && !online() ? `<div class="grp"><span>🤖 ${T('Report a robot mistake')}</span><textarea id="rbNote" class="tok" rows="2" maxlength="500" placeholder="${T('What did the robot do wrong? The bidding, a card…')}"></textarea><div class="row2"><button class="btn" id="rbNoteSend" data-id="${esc(String(e.id))}">📨 ${T('Send to the robot mistakes')}</button></div></div>` : '';
// the administrator sees on the report button how many new lessons came in since the report was last opened
async function learnCheck() {
  if (typeof Net === "undefined" || !Net.isAdmin()) return;
  try { const L = await Net.roboErrs(); const n = L.filter(r => !r.u && !r.ok && r.ts > (SET.learnSeen || 0)).length; if (n !== ui.learnNew) { ui.learnNew = n; render(); } } catch (e) {}
}
setTimeout(() => { const k = window.PRAC_Q; window.PRAC_Q = null; if (!k || !pracKnown(k)) return; togglePractice(k, true); ui.pracOpen = 1; ui.pracDrop = null; render(); const p = $('hPrac'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 1200);
setTimeout(learnCheck, 20000); setInterval(learnCheck, 15 * 60000);
/* ---- the robots' learning report (the administrator only): what the robots got wrong on the boards played, from
   every player — the cards (double dummy, as in Robot mistakes) and the bidding (the robot tables' contracts against
   the best contract with all hands open) — by period, with the costliest examples, to copy for Claude ---- */
async function showLearn() { return inTurkish(showLearn0); }
async function showLearn0() {
  if (!Net.isAdmin()) return;
  if (ui.overlay !== 'learn') openOv('learn', `<h2>📈 ${T('Learning report')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`);
  let L = []; try { L = await Net.roboErrs(); } catch (e) {}
  // the lesson book and the six tables' trial of it
  const LB = await rtGet('lessons.json'); await rtLoad();
  if (ui.overlay !== 'learn') return;
  SET.learnSeen = Date.now(); Store.saveSettings(SET); save(); ui.learnNew = 0;
  // the boards played before the last robot fix are left out (what was fixed is not reported again), unless asked for
  const days = ui.learnDays || 7, from0 = days ? Date.now() - days * 864e5 : 0, from = ui.rbOld ? from0 : Math.max(from0, ROBOT_FIX_AT), R = L.filter(r => r.ts >= from && (ui.rbOld || r.kind !== 'bid' || (r.rv || 0) >= ROBOT_LEARNED[0].v));
  const inR = new Set(R), nOldL = ui.rbOld ? 0 : L.filter(r => r.ts >= from0 && !inR.has(r)).length;   // before the fix, or a bidding lesson from a phone with older robots
  const bids = R.filter(r => r.kind === 'bid' && !(r.best && r.c && (lessonLuck(r.d, r.c[0], r.best[0], r.best[2]) || (r.ddT != null && lessonStrain(r.c[0], r.c[1], r.ddT, r.best[0], r.best[1]))))), cards = R.filter(r => r.kind !== 'bid' && !r.u);
  const SN = '♣♦♥♠', cn = (l, s) => l + (s === 4 ? 'NT' : SN[s]);
  // the cards: opening lead, declarer, defence; how often and how many tricks
  const cat = { lead: [0, 0], decl: [0, 0], def: [0, 0] };
  for (const r of cards) for (const x of r.er || []) { if (!(x[0] > 0)) continue; const k = x[0] === 1 && x[1] === (r.c[3] + 1) % 4 ? 'lead' : sideOf(x[1]) === sideOf(r.c[3]) ? 'decl' : 'def'; cat[k][0]++; cat[k][1] += x[4] || 0; }
  const KB = { game: T('Missed game'), slam: T('Missed slam'), overbid: T('Overbid'), wrong: T('Wrong contract') };
  const bk = {}; for (const r of bids) { const b = bk[r.bk] || (bk[r.bk] = [0, 0]); b[0]++; b[1] += (r.er && r.er[0] && r.er[0][4]) || 0; }
  const ex = bids.slice().sort((a, b) => (b.er[0][4] || 0) - (a.er[0][4] || 0)).slice(0, 8);
  const aucTxt = a => (a || []).map(([s, c]) => typeof c === 'number' ? callTxt(c) : c === 'P' ? '–' : c).join(' ');
  const row = (label, v, unit) => `<tr><td>${label}</td><td class="n">${v[0]}</td><td class="n">${v[1]} ${unit}</td></tr>`;
  ui.learnCopy = { days, cards: { boards: cards.length, ...cat }, bidding: bk, examples: ex.map(r => ({ board: r.b, deal: r.d, auction: aucTxt(r.a), robots: cn(r.c[0], r.c[1]) + ' ' + SEAT_AB[r.c[3]], tricks: r.ddT, best: r.best ? cn(r.best[0], r.best[1]) + ' ' + SEAT_AB[r.best[2]] : '', imp: -(r.er[0][4] || 0), kind: r.bk })) };
  openOv('learn', `<h2>📈 ${T('Learning report')}</h2>
    <div class="muted">${T('What the robots got wrong on the boards played by everyone, against double dummy: their cards, and the contracts the robot tables reached against the best contract with all hands open. Copy it for Claude: the robots are improved from it.')}</div>
    ${nOldL || ui.rbOld ? `<div class="row2"><button class="btn mini-btn" id="learnOld">${ui.rbOld ? 'Son düzeltmeden öncekileri gizle' : `Son düzeltmeden (${new Date(ROBOT_FIX_AT).toLocaleString()}) önceki ya da eski sürümlü telefonlardan ${nOldL} el sayılmıyor — göster`}</button></div>` : ''}
    <div class="seg" data-seg="learnd">${[[7, T('Last 7 days')], [30, T('Last 30 days')], [0, T('All')]].map(([v, l]) => `<button data-v="${v}" class="${days === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <h3 class="sth">🃏 ${T('Card play')} <small>(${T('{0} boards', cards.length)})</small></h3>
    <table class="res stats"><tbody>${row(T('Opening lead'), cat.lead, T('tricks'))}${row(T('Declarer play'), cat.decl, T('tricks'))}${row(T('Defence'), cat.def, T('tricks'))}</tbody></table>
    <h3 class="sth">🗣 ${T('Bidding')} <small>(${T('{0} boards', bids.length)})</small></h3>
    ${Object.keys(bk).length ? `<table class="res stats"><tbody>${Object.entries(bk).sort((a, b) => b[1][1] - a[1][1]).map(([k, v]) => row(KB[k] || k, v, 'IMP')).join('')}</tbody></table>` : `<div class="muted">${T('No bidding lessons yet.')}</div>`}
    ${ex.length ? `<h3 class="sth">${T('Costliest examples')}</h3>${ex.map(r => `<div class="anarow">${T('Board')} ${r.b}: ${aucTxt(r.a)} → <b>${cn(r.c[0], r.c[1])} ${SEAT_AB[r.c[3]]}</b> (${T('{0} tricks', r.ddT)}) · ${T('best')}: <b>${r.best ? cn(r.best[0], r.best[1]) + ' ' + SEAT_AB[r.best[2]] : ''}</b> · <b class="neg">−${r.er[0][4]} IMP</b> · ${KB[r.bk] || ''}</div>`).join('')}` : ''}
    ${lessonBookHtml(LB)}
    <div class="row2"><button class="btn gold" id="learnCopy">📋 ${T('Copy the report for Claude')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
}
// the lesson book in the learning report (Servet's, so Turkish): the trial of the candidate, the accepted lessons
function lessonBookHtml(LB) {
  const H = (LB && LB.hist) || [], per = a => a.b ? (a.lost / a.b).toFixed(2) : '—';
  return `<h3 class="sth">📒 Ders defteri</h3>
    <div class="muted">Durduruldu: denenen defterlerin hiçbiri kaybı azaltmadı. Robotlar ders kullanmadan oynuyor.</div>
    ${H.length ? `<table class="res stats"><tbody><tr><td>Defter</td><td class="n">Derslerle</td><td class="n">Derssiz</td></tr>${H.map(h => `<tr><td>${h.v}</td><td class="n">${per(h.L)} levée/el</td><td class="n">${per(h.B)} levée/el</td></tr>`).join('')}</tbody></table>` : ''}`;
}
// the team match with the robots is gone: its saved match on this device is forgotten
try { localStorage.removeItem('bridge-rteam'); } catch (e) {}
/* Clubs: every club by its name, those with a tournament running first (tapped: its table numbers, and a number goes
   to that table); a club without one offers its admin Set up a tournament (then its password, in the clubs program) */
// a club tournament's tables taken in its current round (the real one, or the super admin's test one)
async function clubTaken(club, test) {
  const base = 'gate/clubs/' + club + '/bm' + (test ? '/test' : '');
  try {
    const [st, lk] = await Promise.all([Net.Cloud.get(base + '/state'), Net.Cloud.get(base + '/tableLocks')]);
    const r = st && st.currentRound, out = new Set();
    const t0 = Date.parse((st && st._startedAt) || 0) || 0;   // a lock left by the last tournament does not take a table
    for (const [k, v] of Object.entries(lk || {})) if (r && k.startsWith(r + '_') && ((v && v.lockedAt) || 0) >= t0) out.add(+k.split('_')[1] || (v && +v.tableNo));
    return { st, taken: out };
  } catch (e) { return { st: null, taken: new Set() }; }
}
/* a club's info card (its admin sets it in BridgeScore: TD → Club info): the address opens the phone's maps for the way
   there, the phone number calls or sends an SMS */
/* a tournament day into a calendar: the first time from today, repeated (every day, weekdays, the weekend or weekly),
   three hours long; floating local time (the phone's own clock) */
const ICS_DAY = ['', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
function clubCalRule(r) { return r.d === 0 ? 'FREQ=DAILY' : r.d === 8 ? 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR' : r.d === 9 ? 'FREQ=WEEKLY;BYDAY=SA,SU' : 'FREQ=WEEKLY;BYDAY=' + ICS_DAY[r.d]; }
function clubCalStart(r) {
  const now = new Date(), [h, m] = r.t.split(':').map(Number);
  for (let a = 0; a < 8; a++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + a, h, m), iso = d.getDay() || 7;
    if (r.d === 0 || (r.d === 8 && iso <= 5) || (r.d === 9 && iso >= 6) || r.d === iso) return d; }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
}
const icsTime = d => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + 'T' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0') + '00';
const clubCalTitle = (r, name) => name + (CLUB_KIND[r.k] ? ' — ' + T(CLUB_KIND[r.k]) : '') + ' (Bridge)';
const clubCalNote = (r, kp, tel) => [r.n, kp && T('Contact person') + ': ' + kp, tel && T('Phone') + ': ' + tel].filter(Boolean).join('\n');
function clubCalGoogle(r, name, adr, kp, tel) {
  const a = clubCalStart(r), b = new Date(a.getTime() + 3 * 3600e3);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(clubCalTitle(r, name)) + '&dates=' + icsTime(a) + '/' + icsTime(b)
    + '&recur=' + encodeURIComponent('RRULE:' + clubCalRule(r)) + (adr ? '&location=' + encodeURIComponent(adr.replace(/\n/g, ', ')) : '') + '&details=' + encodeURIComponent(clubCalNote(r, kp, tel));
}
/* Add to calendar (the owner: the phone's own "new event" screen, no choices): on Android the calendar app opens with the
   tournament day filled in (repeating; Google Calendar's page if no app takes it), elsewhere (iPhone, PC) the .ics file
   (the iPhone shows "Add to calendar" for it) */
function clubCalAdd(x, name, i) {
  const sch = (x.sch || []).filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || '')), r = sch[i] || sch[0]; if (!r) return;
  const adr = String(x.adr || '').trim(), kp = String(x.kp || '').trim(), tel = String(x.tel || '').trim();
  if (/Android/i.test(navigator.userAgent)) {
    const a = clubCalStart(r), e = encodeURIComponent;
    location.href = 'intent://com.android.calendar/events#Intent;scheme=content;action=android.intent.action.INSERT;'
      + 'S.title=' + e(clubCalTitle(r, name)) + ';l.beginTime=' + a.getTime() + ';l.endTime=' + (a.getTime() + 3 * 3600e3) + ';S.rrule=' + e(clubCalRule(r))
      + (adr ? ';S.eventLocation=' + e(adr.replace(/\n/g, ', ')) : '') + ';S.description=' + e(clubCalNote(r, kp, tel))
      + ';S.browser_fallback_url=' + e(clubCalGoogle(r, name, adr, kp, tel)) + ';end';
    return;
  }
  clubIcs({ ...x, sch: [r] }, name);
}
// every tournament day in one .ics file (the phone's calendar app opens it)
function clubIcs(x, name) {
  const esc2 = v => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const adr = String(x.adr || '').trim().replace(/\n/g, ', '), stamp = icsTime(new Date());
  const ev = (x.sch || []).filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || '')).map((r, i) => { const a = clubCalStart(r);
    return ['BEGIN:VEVENT', 'UID:' + stamp + '-' + i + '@bridgeplay', 'DTSTAMP:' + stamp, 'DTSTART:' + icsTime(a), 'DURATION:PT3H', 'RRULE:' + clubCalRule(r),
      'SUMMARY:' + esc2(clubCalTitle(r, name)), adr ? 'LOCATION:' + esc2(adr) : '', 'DESCRIPTION:' + esc2(clubCalNote(r, x.kp, x.tel)), 'END:VEVENT'].filter(Boolean).join('\r\n'); });
  const txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BridgePlay//Clubs//EN', ...ev, 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' }));
  a.download = (name || 'club').replace(/[^\p{L}\p{N}]+/gu, '-') + '.ics'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
/* a club's tournament days (bm/info sch: d 0 every day, 8 weekdays, 9 the weekend, 1 Monday … 7 Sunday; t "19:00";
   k the kind): the next one from now, as "Today 19:00", "Tomorrow 18:30" or "Thursday 18:30", with its kind */
const CLUB_KIND = { howell: 'Howell', mitchell: 'Mitchell', barometer: 'Barometer', swiss: 'Swiss', social: 'Social Bridge', team: 'Team match', pairs: 'Pairs', teams: 'Teams', indiv: 'Individual', begin: 'Beginners', online: 'Online' };
function clubNext(x) {
  const sch = x && Array.isArray(x.sch) ? x.sch.filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || '')) : [];
  if (!sch.length) return '';
  const now = new Date(); let best = null;
  for (let a = 0; a < 8; a++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + a), iso = day.getDay() || 7;
    for (const r of sch) {
      if (!(r.d === 0 || (r.d === 8 && iso <= 5) || (r.d === 9 && iso >= 6) || r.d === iso)) continue;
      const [h, m] = r.t.split(':').map(Number), at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (at > now && (!best || at < best.at)) best = { at, r, a };
    }
  }
  if (!best) return '';
  const cap = w => w.charAt(0).toLocaleUpperCase() + w.slice(1);
  const when = best.a === 0 ? T('Today') : best.a === 1 ? T('Tomorrow') : cap(best.at.toLocaleDateString(SET.lang || undefined, { weekday: 'long' }));
  return `${when} ${best.r.t}${CLUB_KIND[best.r.k] ? ' · ' + T(CLUB_KIND[best.r.k]) : ''}`;
}
/* the clubs this player has played at (a table taken there: bg_seat:<club>, or a Single table score there: bp-played {id: time}):
   on such a club's tournament day the home page says "Bridge tonight at 18:00 – <club>" (the time from the TD's Club info),
   and three hours before the start a notification (when allowed), once a day; "Not today" hides it until tomorrow */
function myClubIds() {
  // only clubs this player has played at (the user): a table taken there (bg_seat) or a Single table score entered (bp-played); opening the club is not enough
  const m = {}; try { Object.assign(m, JSON.parse(localStorage.getItem('bp-played') || '{}') || {}); } catch (e) {}
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || '', r = /^bg_seat:(.+)$/.exec(k); if (r) { let at = 0; try { at = (JSON.parse(localStorage.getItem(k)) || {}).at || 1; } catch (e) {} m[r[1]] = Math.max(m[r[1]] || 0, at || 1); } } } catch (e) {}
  return Object.entries(m).filter(([id]) => /^[\w-]{1,40}$/.test(id)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);
}
function myClubsAdd(id) {   // a club played at (a Single table score)
  if (!/^[\w-]{1,40}$/.test(id || '')) return;
  try { const m = JSON.parse(localStorage.getItem('bp-played') || '{}') || {}; m[id] = Date.now(); localStorage.setItem('bp-played', JSON.stringify(m)); } catch (e) {}
}
// today's tournament of a club's schedule that has not ended yet (3 hours after its start): { r, at }
function clubToday(x) {
  const sch = x && Array.isArray(x.sch) ? x.sch.filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || '')) : [];
  const now = new Date(), iso = now.getDay() || 7; let best = null;
  for (const r of sch) {
    if (!(r.d === 0 || (r.d === 8 && iso <= 5) || (r.d === 9 && iso >= 6) || r.d === iso)) continue;
    const [h, m] = r.t.split(':').map(Number), at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
    if (now - at < 3 * 3600e3 && (!best || at < best.at)) best = { r, at };
  }
  return best;
}
const dayKey = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
function clubDayText(c) { return T(c.at.getHours() >= 17 ? 'Bridge tonight at {0}' : 'Bridge today at {0}', c.r.t) + ' – ' + c.name; }
async function clubDayCheck() {
  if (typeof Net === 'undefined' || !Net.Cloud) return;
  const ids = myClubIds(); if (!ids.length && !(typeof ctPushList === 'function' && ctPushList('').length)) { ui.clubDay = null; return; }
  let x = null; try { x = localStorage.getItem('bp-clubday-x'); } catch (e) {}
  const [inf, cl] = await Promise.all([Promise.all(ids.map(id => Net.Cloud.get('gate/clubs/' + id + '/bm/info').catch(() => null))), Net.Cloud.get('gate/clubList').catch(() => null)]);
  const out = [];
  // the clubs' tournament days, sent with this phone's notification subscription: the Worker reminds a closed app too
  const cd = ids.map((id, i) => ({ i: id, n: String((cl && cl[id] && cl[id].n) || id).slice(0, 30), a: String((inf[i] || {}).adr || '').split('\n')[0].trim().slice(0, 30),
    s: (inf[i] && Array.isArray(inf[i].sch) ? inf[i].sch : []).filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || '')).map(r => [r.d, r.t]) })).filter(x => x.s.length && !(cl && cl[x.i] && cl[x.i].a === false)).slice(0, 3);
  { const tz = (cd.length && (inf[ids.indexOf(cd[0].i)] || {}).tz) || (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '';   // the times are the club's own (its Club info's time zone)
    if (typeof ctPushList === 'function') { const ot = ctPushList(tz); cd.splice(0, cd.length, ...ot, ...cd.filter(c => !ot.some(o => o.i === c.i))); cd.length = Math.min(cd.length, 3); }   // a members' online tournament this player is in (Pazar Online): reminded too, at its own time
    const sig = JSON.stringify(cd); ui.pushTz = tz;
    if (sig !== SET.pushCd) { ui.pushCd = cd; ui.pushCdSig = sig; pushSetup(true); } }
  ids.forEach((id, i) => { const c = clubToday(inf[i]); if (c && !(cl && cl[id] && cl[id].a === false)) out.push({ id, ...c, name: (cl && cl[id] && cl[id].n) || id, adr: String((inf[i] || {}).adr || '').split('\n')[0].trim() }); });
  out.sort((a, b) => a.at - b.at);
  // the card goes when the tournament begins (its start time, or the club's tournament already running) (the user, 2026-12-26)
  const lv = await Promise.all(out.map(c => c.at > Date.now() ? Net.Cloud.get('gate/live/' + c.id).catch(() => null) : null));
  ui.clubDay = out.filter((c, i) => x !== dayKey() + ':' + c.id && c.at > Date.now() && !lv[i]);
  if (!ui.overlay && typeof renderHome === 'function') renderHome();
  // the notification: from three hours before the start until it begins (the user), once a day for each club
  for (const c of out) {
    const lead = c.at - Date.now(); if (lead > 3 * 3600e3 || lead < -15 * 60e3) continue;
    const k = 'bp-clubday-n:' + dayKey() + ':' + c.id; let done = null; try { done = localStorage.getItem(k); } catch (e) {}
    if (done || SET.notify === false || !('Notification' in window) || Notification.permission !== 'granted') continue;
    try { localStorage.setItem(k, '1'); } catch (e) {}
    const o = { body: clubDayText(c) + (c.adr ? ' · ' + c.adr : ''), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'bridge-clubday-' + c.id };
    try { if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r ? r.showNotification(T('BridgePlay'), o) : new Notification(T('BridgePlay'), o)).catch(() => {}); else new Notification(T('BridgePlay'), o); } catch (e) {}
  }
}
function clubDayHtml() {
  return (ui.clubDay || []).filter(c => c.at > Date.now()).slice(0, 2).map(c => `<div class="hcard hclubday"><span class="hcdi">🏛</span><div class="hcdt"><b>${esc(clubDayText(c))}</b>${c.adr ? `<small>📍 ${esc(c.adr)}</small>` : ''}</div>`
    + `<button class="btn new" data-clubdaygo="${esc(c.id)}">${T('Go to the club')}</button><button class="hinstx" data-clubdayx="${esc(c.id)}">${T('Not today')}</button></div>`).join('');
}
setTimeout(() => clubDayCheck(), 7000); setInterval(() => clubDayCheck(), 10 * 60e3);
/* the BridgeScore phone stays with its player all the tournament (the user, 2026-12-19): the app closed and opened again during a
   club's running tournament goes straight back to its BridgeScore (the pair's table this round); only the TD takes the phone off */
async function bsResume() {
  if (typeof Net === 'undefined' || !Net.Cloud || document.body.classList.contains('clubsopen') || (typeof needGate === 'function' && needGate())) return;
  const now = Date.now(); let best = null;
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || '', r = /^bg_seat:(.+)$/.exec(k); if (!r) continue;
    let v = null; try { v = JSON.parse(localStorage.getItem(k)); } catch (e) {}
    const st = v && Date.parse(v.sid || '') || 0; if (!st || now - st > 8 * 3600e3) continue;
    if (!best || st > best.st) best = { c: r[1], st }; } } catch (e) {}
  if (!best) return;
  let lv = null; try { lv = await Net.Cloud.get('gate/live/' + best.c); } catch (e) { return; }
  if (!lv || !lv.ts || Math.abs(lv.ts - best.st) > 30 * 60e3) return;   // not that tournament (ended, or a new one)
  try { sessionStorage.setItem('bg-auto:' + best.c, '1'); } catch (e) {}
  if (typeof closeOv === 'function') closeOv();
  openClubs('?club=' + encodeURIComponent(best.c));
}
setTimeout(() => bsResume(), 2500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => clubDayCheck(), 2500); });
function clubInfoHtml(x, opts) {
  if (!x) return '';
  const adr = String(x.adr || '').trim(), kp = String(x.kp || '').trim(), tel = String(x.tel || '').trim(), num = tel.replace(/[^\d+]/g, ''), em = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(String(x.em || '').trim()) ? String(x.em).trim() : '';
  // the tournament days: the weekday in the reader's language, the time and a note
  // (0 every day, 8 weekdays, 9 the weekend, 1 Monday … 7 Sunday; the kind from a list, so it is in the reader's language too)
  const day = d => d === 0 ? T('Every day') : d === 8 ? T('Weekdays') : d === 9 ? T('Weekend') : (() => { try { return new Date(2024, 0, d).toLocaleDateString(SET.lang || undefined, { weekday: 'long' }); } catch (e) { return ''; } })();
  const KIND = { howell: 'Howell', mitchell: 'Mitchell', barometer: 'Barometer', swiss: 'Swiss', social: 'Social Bridge', team: 'Team match', pairs: 'Pairs', teams: 'Teams', indiv: 'Individual', begin: 'Beginners', online: 'Online' };
  const sch = (Array.isArray(x.sch) ? x.sch : []).filter(r => r && r.d >= 0 && r.d <= 9 && /^\d\d:\d\d$/.test(r.t || ''));
  if (!adr && !kp && !num && !em && !sch.length) return '';
  const map = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(adr);
  return `<div class="clubinfo">${adr ? `<a class="cirow" href="${esc(map)}" target="_blank" rel="noopener"><span>📍</span><span><small>${T('Address')}</small>${esc(adr).replace(/\n/g, '<br>')}</span><em>🧭 ${T('Directions')}</em></a>` : ''}`
    + (sch.length ? `<div class="cirow cisch"><span>📅</span><span><small>${T('Tournament days')}</small>${sch.map(r => `<div class="cischr"><b>${esc((w => w.charAt(0).toLocaleUpperCase() + w.slice(1))(day(r.d)))}</b> <span>${esc(r.t)}</span>${KIND[r.k] ? ` <i>· ${T(KIND[r.k])}</i>` : ''}${r.n ? ` <i>· ${esc(r.n)}</i>` : ''}</div>`).join('')}</span></div>` : '')
    + (kp ? `<div class="cirow"><span>👤</span><span><small>${T('Contact person')}</small>${esc(kp)}</span></div>` : '')
    + (num ? `<div class="cirow"><span>📞</span><span><small>${T('Phone')}</small>${esc(tel)}</span><span class="cibtns"><a class="btn gold mini-btn cicall" href="tel:${esc(num)}">📞 ${T('Call')}</a><a class="btn mini-btn cisms" href="sms:${esc(num)}">💬 SMS</a></span></div>` : '')
    + (em ? `<a class="cirow" href="mailto:${esc(em)}"><span>✉️</span><span><small>${T('E-mail')}</small>${esc(em)}</span><em>✉️ ${T('Write')}</em></a>` : '')
    + `</div>`;
}
// one club's card on the phone's screen without scrolling (the user, 2026-12-18): tighter first, then smaller as a whole
function clubFit() {
  const sh = document.querySelector('.sheet[data-ov="clubs"]'), f = sh && sh.querySelector('.clubsfs.one'), row = f && f.querySelector('.clubrow');
  if (!row) return;
  f.classList.remove('tight'); row.style.zoom = '';
  const over = () => sh.scrollHeight > sh.clientHeight + 1;
  if (over()) f.classList.add('tight');
  if (over()) { let z = Math.max(.6, sh.clientHeight / sh.scrollHeight); row.style.zoom = z.toFixed(3); for (let i = 0; i < 10 && over(); i++) row.style.zoom = (parseFloat(row.style.zoom) - .03).toFixed(3); }
}
window.addEventListener('resize', () => { if (ui.overlay === 'clubs') clubFit(); });
async function showClubs() {
  let draw = () => {
    const L = ui.clubLive || [];
    const otOf = c => typeof ctList === 'function' ? [ctFirst(ctList().filter(x => x.club === c && !x.i.test && !x.i.cont)), ctList().find(x => x.club === c && !x.i.test && x.i.cont && !(x.pairs.length || x.seek.length)), ...ctList().filter(x => x.club === c && x.i.test)].filter(Boolean) : [];   // one evening a club (the continuous one only while nobody has registered: then it is on the home page, the user 2026-12-28); a test too, for the one who sees it (ctList: Servet only; the user, 2026-12-27: "I cannot see the test")
    const otCard = x => x.i.mem && typeof ctMemCard === 'function' ? ctMemCard(x) : x.i.open && x.plan ? `<button class="hcard ctcard reg ctlive" data-ct="${esc(x.club + '|' + x.id)}"><b>🏆 ${esc(x.i.n)}</b><span>🟢 ${T('Being played now')}</span><em>🪑 ${T('Sit down')} ›</em></button>`
      : `<button class="hcard ctcard${ctMine(x) ? ' reg' : ''}" data-ct="${esc(x.club + '|' + x.id)}"><b>🌐 ${esc(x.i.n)}</b><span>${esc(ctWhen(x.d))}${x.i.rep ? ' · 🔁' : ''} · ${x.d <= Date.now() ? '🟢 ' + T('Started') : '⏳ ' + ctLeft(x.d)} · ${T('{0} pairs', x.pairs.length)}</span></button>`;
    const otRows = c => otOf(c).map(otCard).join('');
    const otLive = c => otOf(c).find(x => x.plan);   // an online evening being played: the club's tournament now
    const shown = ui.clubOpen ? L.filter(t => t.club === ui.clubOpen) : L;   // a club tapped: only that club, full screen
    // the club's logo: the card its admin picked, else one given here (the honours in turn, by the clubs' order)
    const DEF = ['AS', 'KH', 'QD', 'JC', 'AH', 'KS', 'QC', 'JD'], SU = { S: '♠', H: '♥', D: '♦', C: '♣' };
    const ids = (ui.clubLive || []).map(t => t.club).sort();
    const logo = id => { let c = (ui.clubLogos || {})[id]; if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(c || '')) return `<img class="clogo clogo-img" src="${c}" alt="">`; if (!/^[AKQJT2-9][SHDC]$/.test(c || '')) c = DEF[Math.max(0, ids.indexOf(id)) % DEF.length];
      return `<span class="clogo${c[1] === 'H' || c[1] === 'D' ? ' r' : ''}"><span class="cr">${c[0] === 'T' ? '10' : c[0]}</span><span class="cs">${SU[c[1]]}</span></span>`; };
    const clubCol = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 6; };   // each club its own colour (always the same)
    const rows = shown.map(t => `<div class="clubrow cc${clubCol(t.club)}${ui.clubOpen === t.club ? ' open' : ''}${t.tb ? ' live' : ''}">${ui.clubOpen === t.club ? '<div class="clubhd">' : ''}<button class="clubname" data-clubopen="${esc(t.club)}"><b>${logo(t.club)} ${esc(t.c || t.club)}</b>${t.tb ? `<small>🟢 ${esc(t.n || T('Running'))}</small>` : ''}${otOf(t.club).length ? `<small>🌐 ${esc(otOf(t.club)[0].i.n)} · ${esc(ctWhen(otOf(t.club)[0].d))} · ${esc(({ mitchell: 'Mitchell', barometer: T('Barometer'), swiss: T('Swiss') })[otOf(t.club)[0].i.mov] || 'Howell')}</small>` : ''}${!t.tb && clubNext((ui.clubInfo || {})[t.club]) ? `<small class="clubnext">⏰ ${esc(clubNext(ui.clubInfo[t.club]))}</small>` : ''}<span class="clubarr">${ui.clubOpen === t.club ? '▾' : '▸'}</span></button>${ui.clubOpen === t.club ? `<button class="clubset" data-clubset="${esc(t.club)}" title="${esc(T('Club settings'))}"><span class="csi">⚙️</span><small>${esc(T('Settings'))}</small></button></div>` : ''}` +
      (ui.clubOpen !== t.club ? '' : (t.tb ? `<div class="row2"><button class="btn gold cplay" data-clubplay="${esc(t.club)}"><span class="cpi"><svg viewBox="2 8 60 50" width="60" height="52" aria-hidden="true"><path d="M8 26h48l-4 8H12z" fill="#7a4a22"/><ellipse cx="32" cy="24" rx="27" ry="9" fill="#8b5a2b"/><ellipse cx="32" cy="22.5" rx="23" ry="7" fill="#1f7a3e"/><rect x="24" y="17" width="7" height="10" rx="1.2" fill="#fff" stroke="#333" stroke-width=".6" transform="rotate(-12 27 22)"/><rect x="33" y="17" width="7" height="10" rx="1.2" fill="#fff" stroke="#333" stroke-width=".6" transform="rotate(12 36 22)"/><text x="27.5" y="24" font-size="6" text-anchor="middle" fill="#c0392b" transform="rotate(-12 27 22)">♥</text><text x="36.5" y="24" font-size="6" text-anchor="middle" fill="#111" transform="rotate(12 36 22)">♠</text><path d="M14 33l-3 22M50 33l3 22M24 34l-1 18M40 34l1 18" stroke="#5c3617" stroke-width="3.5" stroke-linecap="round"/></svg></span><b>${T('Table No')}</b></button></div>` : '') + otRows(t.club) + (t.tb || otLive(t.club) ? '' : `<div class="muted">${T('No tournament at this club now.')}</div><div class="row2"><button class="btn cstart" data-clubadmin="${esc(t.club)}"><span class="csi">▶</span><b>${T('Start a tournament')}</b></button></div>`)) +   // Table No first, then the online card (the user, 2026-12-13)
      (ui.clubOpen !== t.club ? '' :
        (x => `<div class="row4 clubtools ct4${t.tb || x ? '' : ' ct3'}">${t.tb || x ? `<button class="btn" data-clubadmin="${esc(t.club)}">🧑‍⚖️ ${T('TD (tables)')}</button>` : ''}` + (x ? `<button class="btn" data-ctresopen="${esc(x.club + '|' + x.id)}" data-cttab="pair">🔀 ${T('Pairings')}</button>` : `<button class="btn" data-clubmov="${esc(t.club)}">🔀 ${T('Movement')}</button>`) + `<button class="btn" data-clubscr="${esc(t.club)}">📺 ${T('Screen')}</button><button class="btn" data-clubres="${esc(t.club)}">📄 ${T('Results')}</button></div>`)(otLive(t.club))
        // the club's info (address, contact person, phone): a button under the tools, the card opens under it
        // a team match: only when the club's admin turned its button on (Club info → Team match button)
        + ''   // (no 🌐 Online button: the TD starts an online tournament from TD → New tournament, members from 🏆 Team match → Online)   // only when the TD turned it on (Club info → Online button); pressing it asks for the TD (the owner goes straight in)
        + (t.tb || !(((ui.clubInfo || {})[t.club] || {}).tm || ((ui.clubInfo || {})[t.club] || {}).sb) ? '' : `<button class="btn clubinfob clubteamb" data-clubtm="${esc(t.club)}">🤝 ${T('Social Bridge')}</button>`)   // one Team match: at the club (scores at the tables) or online (in BridgePlay)   // Social Bridge: the same way, when the club's admin turned it on
        + ((((ui.clubInfo || {})[t.club] || {}).dl) ? `<button class="btn clubinfob" data-dealer="${esc(t.club)}" data-dealername="${esc(t.c || t.club)}" data-dealerlive="${t.tb ? 1 : 0}">🃏 Dealer</button>` : '')   // the phone as a dealing machine: only when the club's TD turned it on (Club info; the user, 2026-12-06)
        + ((((ui.clubInfo || {})[t.club] || {}).cd) ? `<button class="btn clubinfob" data-pracfile="1">🃏 Convention Dealer</button>` : '')   // boards for a dealing machine: only when the club's TD turned it on (Club info)
        + ((((ui.clubInfo || {})[t.club] || {}).one) ? `<button class="btn clubinfob clubone" data-sbone="${esc(t.club)}" data-sbonename="${esc(t.c || t.club)}">🪑 ${T('Single table')}</button>` : '')   // pairs take turns at one table: only when the club's TD turned it on (Club info; the user, 2026-12-08)
        + (clubInfoHtml((ui.clubInfo || {})[t.club]) ? `<button class="btn clubinfob" data-clubinfo="${esc(t.club)}" data-clubname="${esc(t.c || t.club)}">ℹ️ ${T('Club info')}</button>` : '')
        + (typeof Net !== 'undefined' && Net.isAdmin() && !t.nt ? `<button class="btn clubinfob clubtestb" data-clubtest="${esc(t.club)}">🧪 ${T('Test BridgeScore')}</button>` : '')) + `</div>`).join('');   // 🧪: the administrator's own test tournament (bm/test; the user, 2026-12-13)
    openOv('clubs', `<div class="clubsfs ${ui.clubOpen ? 'one' : 'list'}" style="--n:${Math.max(1, shown.length)}"><div class="row2 clubstop">${ui.clubOpen ? `<button class="btn" data-clubopen="${esc(ui.clubOpen)}">‹ ${T('Clubs')}</button>` : ''}<button class="btn closeb" id="oClose">${T('Close')}</button></div>
      ${ui.clubLive == null ? `<div class="muted">${T('Loading…')}</div>` : rows || `<div class="muted">${T('No clubs yet.')}</div>`}${!ui.clubOpen && typeof Net !== 'undefined' && Net.isAdmin() ? `<button class="btn clubsa" id="clubSuper">🛡️ ${T('Super admin')}</button>` : ''}</div>`);
  };
  const draw0 = draw; draw = () => { draw0(); clubFit(); };
  if (ui.overlay !== 'clubs' && ui.overlay !== 'clubinfo') ui.clubLive = null;   // back from a club's info: the list as it was
  if (typeof ctLoad === 'function') ctLoad(true).then(() => { if (ui.overlay === 'clubs') draw(); });
  draw();
  if (ui.clubLive == null) {
    const [v, cl] = await Promise.all([Net.Cloud.get('gate/live').catch(() => null), Net.Cloud.get('gate/clubList').catch(() => null)]);
    // a club's running tournament: only a club in the list and switched on (a deleted club's entry may be left over); its name from the list
    const known = id => !cl || (cl[id] && cl[id].a !== false);
    let live = Object.entries(v || {}).map(([club, t]) => ({ club, ...t, c: (cl && cl[club] && cl[club].n) || t.c, nt: cl && cl[club] && cl[club].nt })).filter(t => t && known(t.club) && /^\d{2}$/.test(t.p || '') && Date.now() - (t.ts || 0) < (t.q ? 5 : 24) * 3600e3)   // a team match left unfinished: gone after 5 hours.sort((a, b) => b.ts - a.ts);
    // only a tournament that really runs (an entry left behind by a finished or new one is not)
    const runs = await Promise.all(live.map(t => Net.Cloud.get('gate/clubs/' + t.club + '/bm/state/status').catch(() => null)));
    live = live.filter((t, i) => runs[i] === 'running');
    // the running tournaments first, then every other club (switched off ones are left out)
    const rest = Object.entries(cl || {}).filter(([id, c]) => c && c.a !== false && !live.some(t => t.club === id)).map(([club, c]) => ({ club, c: c.n, nt: c.nt })).sort((a, b) => String(a.c).localeCompare(String(b.c)));
    const CL = ui.clubLive = [...live, ...rest];   // kept here: the page may be closed while the logos load (ui.clubLive is then null)
    if (ui.overlay === 'clubs') draw();
    // each club's logo (a card its admin picked), drawn again when they are in
    const lg = await Promise.all(CL.map(t => Net.Cloud.get('gate/clubs/' + t.club + '/bm/logo').catch(() => null)));
    ui.clubLogos = {}; CL.forEach((t, i) => { if (lg[i]) ui.clubLogos[t.club] = lg[i]; });
    if (ui.overlay === 'clubs') draw();
    // each club's info (address, contact person, phone), set by the club's admin
    const inf = await Promise.all(CL.map(t => Net.Cloud.get('gate/clubs/' + t.club + '/bm/info').catch(() => null)));
    ui.clubInfo = {}; CL.forEach((t, i) => { if (inf[i] && typeof inf[i] === 'object') ui.clubInfo[t.club] = inf[i]; });
    if (ui.overlay === 'clubs') draw();   // the next tournament under each club's name, and the info button
  }
}
/* Clubs: the club tournaments (in kulupler/, once BridgeGate) open here, full screen above the home page, under a bar with
   Home; the phone's Back closes them too. q: the club address's query (?club=…&role=table…), or '' for the clubs' page */
/* the tournament this phone started (BridgeScore → Start, a team match, a Social Bridge): when no score has come for
   20 minutes, its player is asked whether it is over — Finish opens the TD; it is asked again 20 minutes later */
async function myTournCheck() {
  let x = null; try { x = JSON.parse(localStorage.getItem('bp_myTourn') || 'null'); } catch (e) {}
  if (!x || !x.club || typeof Net === 'undefined' || !Net.Cloud || !Net.Cloud.on) return;
  if (x.k && myNm() && Net.nameKey && encodeURIComponent(Net.nameKey(myNm())).replace(/\./g, '%2E') !== x.k && Net.nameKey(myNm()) !== x.k) return;   // another player on this phone
  if (ui.overlay || (G && !G.rtv && ['bid', 'play'].includes(G.phase))) return;   // not in the middle of something
  if (Date.now() < (x.snooze || 0)) return;
  const base = 'gate/clubs/' + x.club + '/bm/';
  const st = await Net.Cloud.get(base + 'state').catch(() => null);
  if (!st || st.status !== 'running' || st._startedAt !== x.sid) { try { localStorage.removeItem('bp_myTourn'); } catch (e) {} return; }
  const B = await Net.Cloud.get(base + 'boards').catch(() => null) || {};
  let last = Math.max(Date.parse(st._roundStartedAt || 0) || 0, Date.parse(st._startedAt || 0) || 0);
  for (const d of Object.values(B)) if (d && d.time) last = Math.max(last, Date.parse(d.time) || 0);
  if (Date.now() - last < 20 * 60e3) return;
  const mins = Math.round((Date.now() - last) / 60e3);
  ui.myTourn = x;
  openOv('mytourn', `<h2>⏰ ${esc(x.n || T('Clubs'))}</h2><div class="muted">${T('No score has been entered for {0} minutes. Is the tournament over?', mins)}</div>
    <div class="row2"><button class="btn gold" id="mtFin">🏁 ${T('Finish the tournament')}</button><button class="btn" id="mtGo">${T('It goes on')}</button></div>`);
}
setTimeout(() => myTournCheck(), 15000); setInterval(() => myTournCheck(), 3 * 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(() => myTournCheck(), 3000); });
const myTournSnooze = () => { const x = ui.myTourn; if (!x) return; x.snooze = Date.now() + 20 * 60e3; try { localStorage.setItem('bp_myTourn', JSON.stringify(x)); } catch (e) {} };
// the clubs program's screen (live standings) puts its Live badge in this bar, beside Clubs
window.addEventListener('message', e => { if (e.source !== ($('cvFrame') || {}).contentWindow || !e.data || typeof e.data.bpLive !== 'string') return;
  const bar = document.querySelector('#clubView .cvbar'); if (!bar) return; let b = $('cvLive'); if (!b) { b = document.createElement('span'); b.id = 'cvLive'; bar.appendChild(b); }
  b.innerHTML = `<i></i>${esc(e.data.bpLive.slice(0, 20))}`; });
/* 📱 a table phone (kulupler TD → Club settings → Table phones; localStorage bg_tp {c, t}): BridgePlay opens straight at its
   club's table, with no way out of it (no Home or Clubs bar; Back and the clubs program's exits bring the table back) */
function tpPhone() { try { const x = JSON.parse(localStorage.getItem('bg_tp') || 'null'); return x && x.c && +x.t > 0 ? x : null; } catch (e) { return null; } }
function openClubs(q) {
  let v = $('clubView');
  if (!v) {
    v = document.createElement('div'); v.id = 'clubView';
    v.innerHTML = `<div class="cvbar"><button class="cvhome" id="cvHome"><span class="cvhi" aria-hidden="true">🏠</span>${T('Home')}</button><button class="cvclubs" id="cvClubs">🏛 ${T('Clubs')}</button></div><iframe id="cvFrame" allow="web-share; clipboard-write"></iframe>`;
    document.body.appendChild(v);
    v.querySelector('#cvHome').addEventListener('click', () => history.state && history.state.clubs ? history.back() : closeClubs());
    // the Clubs list again (the clubs program closes)
    v.querySelector('#cvClubs').addEventListener('click', () => { if (history.state && history.state.clubs) history.back(); else closeClubs(); setTimeout(() => { ui.overlay = null; showClubs(); }, 60); });
  }
  { const lv = $('cvLive'); if (lv) lv.remove(); }   // a new page in the frame: its own badge, if any
  const p = new URLSearchParams(String(q || '').replace(/^\?/, '')); if (p.get('test') !== '1') try { sessionStorage.removeItem('bgTest'); } catch (e) {}   // the test BridgeScore only from its own button
  p.set('embed', '1'); p.set('lang', SET.lang || 'en');   // the clubs program in BridgePlay's language
  const fr = document.createElement('iframe'); fr.id = 'cvFrame'; fr.title = T('Clubs'); fr.src = 'kulupler/index.html?' + p.toString();   // a new frame: its first page adds no step to Back
  $('cvFrame').replaceWith(fr);
  v.hidden = false; document.body.classList.add('clubsopen'); document.body.classList.toggle('tpphone', !!tpPhone());
  try { if (!(history.state && history.state.clubs)) history.pushState({ clubs: 1 }, ''); } catch (e) {}
}
// the clubs program's club picture: back to the Clubs page with that club open
window.openClubCard = id => { closeClubs(); ui.clubOpen = id || null; showClubs(); };
function closeClubs() { const v = $('clubView'); if (!v || v.hidden) return; { const tp = tpPhone(); if (tp) { openClubs('?club=' + encodeURIComponent(tp.c)); return; } } v.hidden = true; { const lv = $('cvLive'); if (lv) lv.remove(); } $('cvFrame').replaceWith(Object.assign(document.createElement('iframe'), { id: 'cvFrame' })); document.body.classList.remove('clubsopen'); if (typeof needGate === 'function' && needGate()) showGate(); }
window.addEventListener('popstate', () => { if (!(history.state && history.state.clubs)) closeClubs(); });
/* the administrator deletes score history: the players listed (himself too), the ticked ones' boards removed */
async function showWipe() {
  if (!Net.isAdmin()) return;
  if (!ui.wipeList) { openOv('wipe', `<h2>🗑 ${T('Delete score history')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`); try { ui.wipeList = await Net.adminUsers(); } catch (e) { ui.wipeList = []; } ui.wipeSel = new Set(); }
  const L = ui.wipeList || [], sel = ui.wipeSel || (ui.wipeSel = new Set());
  const rows = L.map(x => `<label class="plrow${sel.has(x.k) ? ' on' : ''}"><input type="checkbox" data-wipek="${esc(x.k)}" ${sel.has(x.k) ? 'checked' : ''}><b>${esc(x.name)}</b>${x.me ? ` <small>(${T('You')})</small>` : ''}</label>`).join('');
  openOv('wipe', `<h2>🗑 ${T('Delete score history')}</h2>
    <div class="muted">${T('Tick the players whose score history is deleted: their boards, results and rating start again (their name, settings and championship results stay). Boards played after this are kept.')}</div>
    <div class="pllist">${rows || `<div class="muted">${T('Nobody yet.')}</div>`}</div>
    <div class="row2"><button class="btn bad" id="wipeGo" ${sel.size ? '' : 'disabled'}>🗑 ${T('Delete the ticked ({0})', sel.size)}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
function wipeGo() {
  const sel = ui.wipeSel; if (!sel || !sel.size) return;
  const names = (ui.wipeList || []).filter(x => sel.has(x.k)).map(x => x.name);
  askYes(T('Delete the score history of {0}?', names.join(', ')), async () => {
    openOv('wipe', `<h2>🗑 ${T('Delete score history')}</h2><div class="muted">⏳ ${T('Removing…')}</div>`);
    let ok = 0; const me = (ui.wipeList || []).find(x => x.me);
    for (const k of [...sel]) { try { if (await Net.adminWipe(k)) ok++; } catch (e) {} }
    if (me && sel.has(me.k)) { HIST = []; SET.wipeSeen = Date.now(); Store.saveSettings(SET); save(); render(); }   // your own, here at once
    ui.wipeSel = new Set(); ui.wipeList = null; closeOv(); flash('🗑 ' + T('{0} removed', ok), 2500);
  });
}
/* the administrator's list of players: every registered name, when it was made and last signed in; tick the ones
   to remove (test names, for instance) and remove them with all their data */
async function showPlayers() {
  if (!Net.isAdmin()) return;
  if (!ui.plList) { openOv('players', `<h2>👥 ${T('Players')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`); try { ui.plList = await Net.adminUsers(); } catch (e) { ui.plList = null; } }
  if (ui.overlay !== 'players' && ui.overlay) return;
  const L = ui.plList || [], q = (ui.plQ || '').toLowerCase(), sel = ui.plSel || (ui.plSel = new Set());
  const when = ts => ts ? new Date(ts).toLocaleString([], { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';
  const hm = ts => ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '–';
  // a name opened: its days, newest first (30): in and out, and what was played that day
  const plDays = x => `<div class="pldays">${(x.hist || []).slice(0, 30).map(h => { const a = h.a || {}, cv = Object.keys(a.cv || {}).concat(String(h.pr || '').split(',')).filter((k, i, A) => k && A.indexOf(k) === i && E.convInfo(k));
    const did = [a.r ? '🤖 ' + T('With robots') + ' ' + a.r : '', a.o ? '🌐 ' + T('At a table') + ' ' + a.o : '', a.t ? '🏆 ' + T('Tournaments') + ' ' + a.t : '', a.p ? '📚 ' + T('Practise conventions') + ' ' + a.p : ''].filter(Boolean).join(' · ');
    return `<div class="plday"><b>${new Date(h.day).toLocaleDateString()}${h.c ? ' ' + flagOf(h.c) + ' ' + h.c : ''}</b><span>${T('Logged in')} ${hm(h.in)} · ${T('Last seen')} ${hm(h.out)}</span><span>${did || '—'}${a.b ? ' · ' + T('Boards') + ' ' + a.b : ''}</span>${cv.length ? `<small>${cv.map(k => esc(pracName(k))).join(', ')}</small>` : ''}</div>`; }).join('') || `<div class="muted">—</div>`}${x.me ? '' : `<button class="btn mini-btn plpin" data-plpin="${esc(x.k)}">🔑 ${T('New PIN')}</button><button class="btn mini-btn plpin" data-plmsg="${esc(x.name)}">✉️ ${T('Write a message…')}</button>`}</div>`;
  const rows = L.filter(x => !q || x.name.toLowerCase().includes(q)).map(x => `<label class="plrow${sel.has(x.k) ? ' on' : ''}">
      <input type="checkbox" data-plk="${esc(x.k)}" ${sel.has(x.k) ? 'checked' : ''} ${x.me ? 'disabled' : ''}>
      <b><button type="button" class="plname" data-plshow="${esc(x.name)}">${esc(x.name)}</button>${(c => c ? ` <span class="plctry" title="${c}">${flagOf(c)} ${c}</span>` : '')(((x.hist || []).find(h => h.c) || {}).c)}</b><small>${T('Made')}: ${when(x.ts)} · ${T('Last seen')}: ${x.hist && x.hist[0] ? when(x.hist[0].out || x.hist[0].in) : '–'} · ${T('{0} days', x.days)}</small><button class="pldet" data-pldet="${esc(x.k)}">${ui.plOpen === x.k ? '▾' : '▸'}</button></label>${ui.plOpen === x.k ? plDays(x) : ''}`).join('');
  openOv('players', `<div class="plhead"><h2>👥 ${T('All players')} <small>(${L.length})</small></h2><button class="btn new" id="plMsg">✉️ ${sel.size ? T('Message to the ticked ({0})', sel.size) : T('Message to everyone ({0})', L.filter(x => !x.me).length)}</button></div>
    <input id="plQ" class="tok wide" placeholder="🔍 ${T('Search a name…')}" value="${esc(ui.plQ || '')}">
    <div class="pllist">${rows || `<div class="muted">${T('Nobody yet.')}</div>`}</div>
    <div class="muted">${T('Removing a name deletes it for good with its results, settings, logins and messages; the name becomes free again.')}</div>
    <div class="row2"><button class="btn bad" id="plDel" ${sel.size ? '' : 'disabled'}>🗑 ${T('Remove the ticked ({0})', sel.size)}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
  const i = $('plQ'); if (i && ui.plFocus) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}
// the administrator writes to every player (or the ticked ones): the message lands in each one's messages with the
// administrator (as a reply), with a notification on the phone
function playersMsg() {
  const sel = ui.plSel || new Set(), to = (ui.plList || []).filter(x => !x.me && (!sel.size || sel.has(x.k)));
  if (!to.length) return;
  openOv('plmsg', `<h2>✉️ ${sel.size ? T('Message to the ticked ({0})', to.length) : T('Message to everyone ({0})', to.length)}</h2>
    <div class="muted">${T('Each player finds it in their messages from the administrator, and can answer there.')}</div>
    <textarea id="pmTxt" class="tok wide pmbig" rows="5" maxlength="5000" placeholder="${T('Your message…')}" style="width:100%;box-sizing:border-box;"></textarea>
    <div class="err" id="pmErr"></div>
    <div class="row2"><button class="btn new" id="pmGo">✉️ ${T('Send')}</button><button class="btn" id="pmBack">${T('Cancel')}</button></div>`);
  setTimeout(() => { const a = $('pmTxt'); if (a) a.focus(); }, 60);
}
async function playersMsgGo() {
  const txt = ($('pmTxt') ? $('pmTxt').value : '').trim(); if (!txt) { const e = $('pmErr'); if (e) e.textContent = T('Write a message first.'); return; }
  const sel = ui.plSel || new Set(), to = (ui.plList || []).filter(x => !x.me && (!sel.size || sel.has(x.k)));
  openOv('plmsg', `<h2>✉️ ${T('Sending…')}</h2><div class="muted" id="pmProg">0 / ${to.length}</div>`);
  let ok = 0;
  for (const x of to) { try { await Net.supReply(x.k, txt, x.name); ok++; } catch (e) {} const p = $('pmProg'); if (p) p.textContent = ok + ' / ' + to.length; }
  ui.plSel = new Set(); flash('✉️ ' + T('Sent to {0} players', ok), 3000); showPlayers();
}
// a new PIN for a player who forgot theirs: typed here by the administrator, who tells it to the player
function playerPin(k) {
  const x = (ui.plList || []).find(y => y.k === k); if (!x) return;
  ui.plPinK = k;
  openOv('plpin', `<h2>🔑 ${T('New PIN for {0}', esc(x.name))}</h2>
    <div class="muted">${T('The name stays. Tell the player the new PIN; results saved with the old PIN do not come along.')}</div>
    <div class="grp"><span>${T('PIN (4 digits)')}</span><input id="ppPin" class="tok gpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" type="password" autocomplete="off"></div>
    <div class="grp"><span>${T('PIN again')}</span><input id="ppPin2" class="tok gpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" type="password" autocomplete="off"></div>
    <div class="err" id="ppErr"></div>
    <div class="row2"><button class="btn new" id="ppGo">🔑 ${T('Save')}</button><button class="btn" id="ppBack">${T('Cancel')}</button></div>`);
}
async function playerPinGo() {
  const x = (ui.plList || []).find(y => y.k === ui.plPinK), a = $('ppPin') ? $('ppPin').value : '', b = $('ppPin2') ? $('ppPin2').value : '';
  const err = m => { const e = $('ppErr'); if (e) e.textContent = m; };
  if (!x) return;
  if (!/^\d{4}$/.test(a)) return err(T('The PIN is 4 digits.'));
  if (a !== b) return err(T('The two PINs are not the same.'));
  let ok = false; try { ok = await Net.adminSetPin(x.k, await pinHash(x.name, a)); } catch (e) {}
  if (!ok) return err(T('The online database could not be reached.'));
  flash('🔑 ' + T('The PIN of {0} is changed.', x.name), 2500); ui.plPinK = null; closeOv(); showPlayers();
}
function playersDelete() {
  const sel = ui.plSel; if (!sel || !sel.size) return;
  const names = (ui.plList || []).filter(x => sel.has(x.k)).map(x => x.name);
  askYes(T('Remove {0} for good? Their results, settings, logins and messages are deleted.', names.join(', ')), async () => {
    openOv('players', `<h2>👥 ${T('Players')}</h2><div class="muted">⏳ ${T('Removing…')}</div>`);
    let ok = 0; for (const k of [...sel]) { try { if (await Net.adminDelete(k)) ok++; } catch (e) {} }
    for (const n of names) delete Net.st.rated[Net.nameKey(n)]; try { localStorage.setItem('bridge-rated', JSON.stringify(Net.st.rated)); } catch (e) {}
    ui.plSel = new Set(); ui.plList = null; flash('🗑 ' + T('{0} removed', ok), 2500); showPlayers();
  });
}
// the administrator's statistics: who is on the site now and what they are doing
const cvNames = s => String(s || '').split(',').filter(k => k && E.convInfo(k)).map(k => esc(pracName(k))).join(', ');
function statOnlineHtml(on) {
  const at = x => x.at === 'robots' ? '🤖 ' + T('With robots') + (x.pr ? ' · 📚 ' + cvNames(x.pr) : '') : x.at === 'table' ? '🌐 ' + T('At a table') : '🏠 ' + T('In the lobby');
  return `<h3 class="sth">🟢 ${T('Online now')} (${on.length})</h3>` + (on.length
    ? `<table class="res stats">${on.sort((a, b) => a.name.localeCompare(b.name)).map(x => `<tr><td><b>${esc(x.name)}</b>${x.direct ? ` <span class="stdirect">⚠ ${T('not connected to the database')}</span>` : ''}</td><td>${at(x)}</td><td class="muted">${esc(Net.sysShort({ sys: x.sys }))}</td></tr>`).join('')}</table>`
    : `<div class="muted">${T('Nobody yet.')}</div>`)
    + (on.some(x => x.direct) ? `<div class="muted">⚠ ${T('Seen only in the lobby: the device cannot reach the database (an ad or privacy blocker, or an old version), so its boards and messages are not recorded. The player sees a notice about it.')}</div>` : '');
}
// what was played in the chosen period: boards by kind, practice, the conventions practised most, and each player
function statActHtml(a) {
  if (!a || !a.b) return `<h3 class="sth">🎯 ${T('Activity')}</h3><div class="muted">${T('No boards recorded yet.')}</div>`;
  const pct = (ok, n) => n ? Math.round(100 * ok / n) + '%' : '–';
  const cv = Object.entries(a.cv).filter(([k]) => E.convInfo(k)).sort((x, y) => y[1] - x[1]);
  const pl = Object.entries(a.pl).sort((x, y) => y[1].b - x[1].b);
  return `<h3 class="sth">🎯 ${T('Activity')}</h3>
    <div class="stact"><span>🃏 <b>${a.b}</b> ${T('Boards')}</span><span>🤖 ${a.r}</span><span>🌐 ${a.o}</span><span>🏆 ${a.t}</span><span>📚 <b>${a.p}</b> ${T('Practice')} · ${T('Right')} ${pct(a.ok, a.n)}</span></div>
    ${cv.length ? `<div class="stcv"><small>${T('Most practised')}:</small> ${cv.slice(0, 12).map(([k, n]) => `<span>${esc(pracName(k))} <b>${n}</b></span>`).join('')}</div>` : ''}
    <table class="res stats"><thead><tr><th>${T('Player')}</th><th class="n">${T('Boards')}</th><th class="n">📚</th><th class="n">${T('Right')}</th><th>${T('Most practised')}</th></tr></thead><tbody>
    ${pl.map(([nm, q]) => `<tr><td><b>${esc(nm)}</b></td><td class="n">${q.b}</td><td class="n">${q.p}</td><td class="n">${pct(q.ok, q.n)}</td><td class="muted">${Object.entries(q.cv).filter(([k]) => E.convInfo(k)).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => esc(pracName(k))).join(', ')}</td></tr>`).join('')}</tbody></table>`;
}
// where the visitors came from (Google first): each device once a day, the first-time ones apart
const VIS_N = { chatgpt: '🤖 ChatGPT', perplexity: '🤖 Perplexity', claude: '🤖 Claude.ai', gemini: '🤖 Gemini', copilot: '🤖 Copilot', google: '🔎 Google', bing: '🔎 Bing', yandex: '🔎 Yandex', duckduckgo: '🔎 DuckDuckGo', yahoo: '🔎 Yahoo', ecosia: '🔎 Ecosia', facebook: '📘 Facebook', instagram: '📷 Instagram', x: '𝕏 X', whatsapp: '💬 WhatsApp', github: '🐙 GitHub', askim: '🏛 Askim BK', other: '🔗 ', direct: '🏠 ' };
function statVisHtml(V) {
  if (!V) return '';
  V = { ...V, by: Object.fromEntries(Object.entries(V.by).filter(([k]) => !(k.startsWith('cl') && k !== 'claude'))) };
  const L = Object.entries(V.by).sort((a, b) => (b[0] === 'google') - (a[0] === 'google') || b[1][0] - a[1][0]), max = Math.max(1, ...L.map(x => x[1][0]));
  const nm = k => k === 'other' ? VIS_N.other + T('Other sites') : k === 'direct' ? VIS_N.direct + T('Direct (app, bookmark, typed)') : VIS_N[k] || esc(k);
  return `<h3>🧭 ${T('Where they came from')}</h3>${L.length ? `<table class="res stats">${L.map(([k, v]) => `<tr><td>${nm(k)}</td><td class="n"><b>${v[0]}</b>${v[1] ? ` <small>(${T('{0} new', v[1])})</small>` : ''}</td><td class="sbar"><i style="width:${Math.round(v[0] / max * 100)}%"></i></td></tr>`).join('')}</table>` : `<div class="muted">${T('Nobody yet.')}</div>`}
    <div class="muted">${T('Every device once a day, guests too; new = its first visit. Counted from {0}.', '13.11.2026')}</div>`;
}
async function showStats() {
  if (!Net.isAdmin()) return;
  ui.statTab = ui.statTab || 'day';
  if (!ui.statData) { openOv('stats', `<h2>📊 ${T('Visitor statistics')}</h2><div class="muted">⏳ ${T('Loading…')}</div>`); try { [ui.statData, ui.statOn, ui.statVis] = await Promise.all([Net.loginStats(), Net.onlineNow().catch(() => []), Net.visitStats().catch(() => null)]); } catch (e) { ui.statData = null; } }
  const d = ui.statData;
  if (!d) { openOv('stats', `<h2>📊 ${T('Visitor statistics')}</h2><div class="muted">${T('The online database could not be reached.')}</div><div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`); return; }
  const P = d[ui.statTab], L = Object.entries(P.by).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...L.map(x => x[1]));
  const tabs = [['day', T('Today')], ['week', T('7 days')], ['month', T('30 days')], ['year', T('365 days')]];
  const rows = L.map(([c, n]) => `<tr><td>${c === '?' ? '❔ ' + T('Unknown') : flagOf(c) + ' ' + esc(ctryName(c))}</td><td class="n"><b>${n}</b></td><td class="sbar"><i style="width:${Math.round(n / max * 100)}%"></i></td></tr>`).join('');
  openOv('stats', `<h2>📊 ${T('Visitor statistics')}</h2>
    <div class="seg" data-seg="stattab">${tabs.map(([v, l]) => `<button data-v="${v}" class="${ui.statTab === v ? 'on' : ''}">${l} <small>(${d[v].total})</small></button>`).join('')}</div>
    <div class="big">${T('{0} visitors', P.total)}</div>
    ${L.length ? `<table class="res stats">${rows}</table>` : `<div class="muted">${T('Nobody yet.')}</div>`}
    ${statVisHtml(ui.statVis && ui.statVis[ui.statTab])}
    ${statOnlineHtml(ui.statOn || [])}
    ${statActHtml(P.act)}
    <div class="muted">${T('Each internet address counts once in each period. Only you (the administrator) see this page.')}</div>
    <div class="row2"><button class="btn" id="sRefresh">🔄 ${T('Refresh')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
}
// an app installed while it was still locked upright keeps that lock until the phone or tablet updates it: free it now
try { if (screen.orientation && screen.orientation.lock && matchMedia('(display-mode: standalone)').matches) screen.orientation.lock('any').catch(() => {}); } catch (e) {}
/* ---- under the players list: show the offline players or not, add a friend by name, the leaderboard ---- */
function playersFoot() {
  return `<div class="lpfoot"><label class="lpoff"><input type="checkbox" data-showoff="1" ${SET.showOff ? 'checked' : ''}> ${T('Show offline')}</label>
    <div class="lpadd"><input class="tok" data-fadd="1" maxlength="20" placeholder="${T('Add friend')}"><button class="btn mini-btn" data-faddbtn="1">${T('Add')}</button></div>
    <button class="btn mini-btn lplead" id="lLead">🏅 ${T('Leaderboard')}</button></div>`;
}
function addFriendFrom(btn) {
  const i = btn.parentElement.querySelector('[data-fadd]'), n = i ? i.value.trim().slice(0, 20) : '';
  if (!n) return;
  if (!isFriend(n)) toggleFriend(n);
  i.value = ''; flash('★ ' + T('{0} is now a friend', n), 1800); render(); renderDock();
}
/* ---- who the message goes to: the button beside the message box shows it; tap it to choose the table, the lobby
   or one player (a private message) ---- */
function rcptLabel(where) {
  if (ui.pmTo) return '🔒 ' + ui.pmTo + ' ▾';
  if (where === 'dock' && (online() || botTable()) && (ui.dockTab || 'table') === 'table') return '🃏 ▾';
  return '🌐 ▾';
}
function updateRcpt() {
  for (const [id, w] of [['dRcpt', 'dock'], ['lRcpt', 'home'], ['pRcpt', 'home']]) { const b = $(id); if (b) { const t = rcptLabel(w); if (b.textContent !== t) b.textContent = t; } }
}
function showRcptMenu(btn) {
  const where = btn.id === 'dRcpt' ? 'dock' : 'home';
  const people = [...new Set([...Net.knownNames(), ...friends()])].slice(0, 30);
  const opts = (where === 'dock' && (online() || botTable()) ? [['table', '🃏 ' + T('Table')]] : []).concat([['lobby', '🌐 ' + T('Lobby')]], people.map(n => ['pm:' + n, '🔒 ' + n]));
  const old = document.querySelector('.rcptmenu'); if (old) old.remove();
  const m = document.createElement('div'); m.className = 'rcptmenu';
  m.innerHTML = opts.map(([v, l]) => `<button data-rcpt="${esc(v)}">${esc(l)}</button>`).join('');
  document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); m.style.left = Math.max(4, Math.min(innerWidth - 220, r.left)) + 'px'; m.style.bottom = (innerHeight - r.top + 4) + 'px';
  m.dataset.where = where;
}
document.addEventListener('click', e => {
  const opt = e.target.closest('[data-rcpt]');
  const menu = document.querySelector('.rcptmenu');
  if (opt) {
    const v = opt.dataset.rcpt;
    if (v === 'table') { ui.pmTo = null; ui.dockTab = 'table'; }
    else if (v === 'lobby') { ui.pmTo = null; ui.dockTab = 'lobby'; }
    else ui.pmTo = v.slice(3), ui.dockTab = 'lobby';
    menu && menu.remove(); render(); renderDock(); updateRcpt();
    const i = ['dMsg', 'lMsg', 'lMsg2'].map($).find(x => x && x.offsetParent); if (i) i.focus();
    return;
  }
  if (menu && !e.target.closest('.rcpt')) menu.remove();
  const rb = e.target.closest('.rcpt'); if (rb) { if (menu) menu.remove(); else showRcptMenu(rb); return; }
  const fb = e.target.closest('[data-faddbtn]'); if (fb) addFriendFrom(fb);
}, true);
document.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.showoff) { SET.showOff = e.target.checked; Store.saveSettings(SET); save(); render(); renderDock(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.fadd) { e.preventDefault(); addFriendFrom(e.target); } });
// the message box grows with the text (up to three lines) and shrinks back when it is sent
function fitMsg(t) { if (!t || !t.classList || !t.classList.contains('cmsg')) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 96) + 'px'; }
document.addEventListener('input', e => fitMsg(e.target));
document.addEventListener('keyup', e => { if (e.key === 'Enter') fitMsg(e.target); });
document.addEventListener('click', () => setTimeout(() => document.querySelectorAll('.cmsg').forEach(t => { if (!t.value) t.style.height = ''; }), 0));
/* ---- keyboard on a computer: bidding "1" then "s" = 1♠ (c d h s n), p = pass, x = double, r = redouble;
   playing: ← → pick among the cards you can play and Enter (or Space) plays it, or type the card: "a" then "s" = A♠ ---- */
const KB = { lvl: 0, rank: null, sel: -1 };
function kbCards() {
  if (!G || G.phase !== 'play') return [];
  const g = G.play, s = g.turn; if (g.trick.length >= 4 || !userControls(s)) return [];
  const leg = E.legalFor(g, s);
  return [...document.querySelectorAll('.card[data-c].play')].map(e => +e.dataset.c).filter(c => leg.includes(c));
}
function kbMark() {
  document.querySelectorAll('.card.kb').forEach(e => e.classList.remove('kb'));
  const L = kbCards(); if (KB.sel < 0 || !L.length) return;
  KB.sel = Math.min(KB.sel, L.length - 1);
  const el = document.querySelector(`.card[data-c="${L[KB.sel]}"].play`); if (el) el.classList.add('kb');
}
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || !G) return;
  const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
  if (ui.overlay) return;
  const k = e.key.toLowerCase();
  if (G.phase === 'bid' && bidTurn() === meSeat()) {
    const L = legalCalls(G.auction, U()), call = c => { if (L.includes(c)) { e.preventDefault(); KB.lvl = 0; ui.selLvl = 0; makeCall(U(), c); return true; } return false; };
    if (/^[1-7]$/.test(k)) { KB.lvl = +k; ui.selLvl = +k; renderBidbox(); e.preventDefault(); return; }
    if (KB.lvl && 'cdhsn'.includes(k) && k.length === 1) { call(B(KB.lvl, 'cdhsn'.indexOf(k))); return; }
    if (k === 'p') { call('P'); return; }
    if (k === 'x') { call('X'); return; }
    if (k === 'r') { call('XX'); return; }
    return;
  }
  const L = kbCards(); if (!L.length) return;
  if (k === 'arrowright' || k === 'arrowleft') { e.preventDefault(); KB.sel = KB.sel < 0 ? 0 : (KB.sel + (k === 'arrowright' ? 1 : L.length - 1)) % L.length; kbMark(); return; }
  if ((k === 'enter' || k === ' ') && KB.sel >= 0) { e.preventDefault(); const c = L[Math.min(KB.sel, L.length - 1)]; KB.sel = -1; playCard(G.play.turn, c); return; }
  const rk = { a: 12, k: 11, q: 10, j: 9, t: 8, '1': 8, '9': 7, '8': 6, '7': 5, '6': 4, '5': 3, '4': 2, '3': 1, '2': 0 };
  if (k in rk && KB.rank == null) { KB.rank = rk[k]; setTimeout(() => { KB.rank = null; }, 1500); e.preventDefault(); return; }
  if (KB.rank != null && 'cdhs'.includes(k) && k.length === 1) { const c = 'cdhs'.indexOf(k) * 13 + KB.rank; KB.rank = null; if (L.includes(c)) { e.preventDefault(); playCard(G.play.turn, c); } else flash(T('You cannot play that card'), 1200); return; }
  if (k === '0' && KB.rank === 8) return;   // "10" typed as 1 then 0
});
/* ---- install as an app: Chrome and Edge (Android, PC) offer their own install window; Safari on iPhone and iPad
   only through Share → Add to Home Screen, so there the steps are shown. Not shown inside the installed app, nor
   once installed. ---- */
var INST = null;   // var and function declarations: the home page can be drawn before this part of the file has run
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); INST = e; if (typeof render === 'function') render(); });
window.addEventListener('appinstalled', () => { INST = null; SET.instNo = 1; Store.saveSettings(SET); render(); });
function isStandalone() { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } }
function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
// a small button in the top bar (beside the language and settings): always in view, takes no room on the page
function instHtml() {
  if (SET.instNo || isStandalone() || (!INST && !isIOS())) return '';
  return `<button class="hinstb" id="instGo" title="${T('Install BridgePlay as an app')}">📲 ${T('Install')}</button>`;
}
/* the app sent to someone (the WhatsApp button): their link carries ?install=1, and the app asks at once whether to
   install it (after the name and PIN for a new player). The phone itself confirms the install: no page can install on
   its own */
var INST_ASKED = false;
function installAsk() {
  // everyone who opens the link in the browser (not the installed app) is asked first: once, then again after 3 days if "Not now"
  const link = /[?&]install=1/.test(location.search), mobile = isIOS() || /android/i.test(navigator.userAgent);
  if (INST_ASKED || isStandalone() || SET.instNo || window.top !== window || (!link && !mobile && !INST)) return false;
  if (!link && SET.instAt && Date.now() - SET.instAt < 3 * 864e5) return false;
  if (needGate() || ui.overlay) { if (!ui.instRetry) { ui.instRetry = 1; setTimeout(() => { ui.instRetry = 0; installAsk(); }, 3000); } return false; }   // after the name and PIN, and not over another window
  INST_ASKED = true; SET.instAt = Date.now(); Store.saveSettings(SET);
  openOv('instask', `<h2>📲 BridgePlay</h2><div class="big">${T('Install BridgePlay on your phone as an app?')}</div>
    <div class="muted">${T('Then it opens like any app, from your home screen.')}</div>
    <div class="row2"><button class="btn new" id="instGo">📲 ${T('Install')}</button><button class="btn" id="oClose">${T('Not now')}</button></div>`);
  return true;
}
setTimeout(installAsk, 1500);
/* once for every player (October 2026): the base system and the conventions are emptied and each player makes their
   own card. Returns true when it asked. */
function cardReset() {
  if (SET.cardV === 1 || !myNm() || online()) return false;
  SET.sys = 'none'; SET.conv = Object.fromEntries(E.CONVS.map(c => [c.k, false])); SET.practice = ''; SET.cline = ''; SET.cardV = 1;
  Store.saveSettings(SET); save(); render(); if (typeof Net !== 'undefined') Net.shareInfo();
  const ask = () => { if (ui.overlay && !/^card(sys|conv)$/.test(ui.overlay)) { setTimeout(ask, 1500); return; } if (!ui.overlay) showCardSys(); };
  ask(); return true;
}
setTimeout(cardReset, 20000);   // normally right after the database was asked (Net.cloudSync); this when it cannot be reached
async function instGo() {
  if (!INST && !isIOS()) {
    // Chrome has not offered its install window (yet): the browser menu does it
    openOv('inst', `<h2>📲 ${T('Install BridgePlay as an app')}</h2><div class="big">${T('Open the browser menu {0} and choose {1}.', '<b>⋮</b>', `<b>${T('Install app')}</b> / <b>${T('Add to Home Screen')}</b>`)}</div>
      <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
    return;
  }
  if (INST) { const p = INST; INST = null; p.prompt(); try { const r = await p.userChoice; if (r && r.outcome === 'accepted') { SET.instNo = 1; Store.saveSettings(SET); } } catch (e) {} render(); return; }
  // iPhone / iPad: no page can install itself, the browser's Share menu does it. Which browser it is decides where that button is
  const ua = navigator.userAgent, ipad = /ipad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
    inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|Twitter|LinkedInApp|MicroMessenger|GSA\//i.test(ua),
    chrome = /CriOS|EdgiOS|FxiOS|OPiOS/i.test(ua), url = location.origin + location.pathname;
  const b = x => `<b>${x}</b>`, add = T('Add to Home Screen');
  let body, arrow = '';
  if (inApp) {
    body = `<div class="big instwarn">⚠️ ${T('This page is open inside another app, where it cannot be added to the home screen.')}</div>
      <ol class="inststeps big"><li>${T('Tap {0} at the top and choose Open in Safari — or copy the link and paste it into Safari.', b('⋯'))}</li></ol>
      <div class="row2"><button class="btn new" id="instCopy">📋 ${T('Copy the link')}</button></div>`;
  } else if (chrome) {
    body = `<ol class="inststeps big"><li>${T('Tap the Share button {0} at the top right, beside the address.', b('⬆︎'))}</li><li>${T('Choose {0}.', b(add))}</li><li>${T('Tap {0}: BridgePlay appears on your home screen.', b(T('Add')))}</li></ol>`;
    arrow = 'top';
  } else {
    body = `${ipad ? '' : `<div class="instwa">💬 ${T('Opened from WhatsApp? First tap {0} at the bottom right: the page opens in Safari.', b('🧭'))}</div>`}
      <ol class="inststeps big"><li>${T('Tap the Share button {0} at the bottom (on iPad at the top) of Safari.', b('⬆︎'))} <small>${T('On newer iPhones the Share button is under {0}.', b('⋯'))}</small></li><li>${T('Choose {0}.', b(add))}</li><li>${T('Tap {0}: BridgePlay appears on your home screen.', b(T('Add')))}</li></ol>`;
    arrow = ipad ? 'top' : 'bottom';
  }
  ui.instUrl = url;
  openOv('inst', `<h2>📲 ${T('Install BridgePlay as an app')}</h2>${body}
    <div class="row2"><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
  // a big bouncing arrow outside the window, pointing at the browser's own button (it goes when the window closes)
  document.querySelectorAll('.instarrow').forEach(x => x.remove());
  if (arrow) {
    const el = document.createElement('div'); el.className = 'instarrow ' + arrow;
    el.innerHTML = arrow === 'top' ? `<span>⬆︎</span><b>${T('Tap here')}</b>` : `<b>${T('Tap here')}</b><span>⬇︎</span>`;
    document.body.appendChild(el);
    const t = setInterval(() => { if (ui.overlay !== 'inst') { el.remove(); clearInterval(t); } }, 400);
  }
}

// a player's own card (a new player, and everyone once): step 1 the base system (each with a few words), then step 2
// the conventions, none ticked until the player ticks them
function showCardSys() {
  const cur = E.sysOf(SET.sys);
  openOv('cardsys', `<h2>📋 ${T('Your convention card')}</h2><h3>1. ${T('Base system')}</h3><div class="muted">${T('Your robot partner bids it too.')}</div>
    <div class="cardsys">${E.SYSTEMS.map(x => `<button class="btn${sysIs(x.k) ? ' new' : ''}" data-casys="${x.k}"><b>${esc(x.n)}</b><small>${symText(x.d)}</small></button>`).join('')}</div>`);
}
function showCardConv() {
  openOv('cardconv', `<h2>2. ${T('Conventions')}</h2><div class="muted">${T('Base system')}: <b>${esc(E.sysOf(SET.sys).n)}</b> · ${T('Tick the ones you play.')}</div>
    <div class="convs">${E.CONVS.map(c => `<label class="cvchip${SET.conv[c.k] ? ' on' : ''}" title="${esc(c.d)}"><input type="checkbox" data-conv="${c.k}" ${SET.conv[c.k] ? 'checked' : ''}>${esc(c.n)}</label>`).join('')}</div>
    <div class="row2"><button class="btn" id="caBack">◀ ${T('Back')}</button><button class="btn gold" id="caDone">${T('Done')}</button></div>`);
}

// a question in the middle of the page (ours, in the player's language), not the browser's box: true for Yes
function askOv(msg) {
  return new Promise(res => {
    ui.askRes = res;
    openOv('ask', `<h2>⚠️ ${T('Are you sure?')}</h2><div class="big">${esc(msg)}</div><div class="row2"><button class="btn gold" id="askYes">${T('Yes')}</button><button class="btn" id="askNo">${T('Cancel')}</button></div>`);
  });
}
document.addEventListener('click', e => { const t = e.target.closest('#askYes,#askNo'); if (!t) return; const r = ui.askRes; ui.askRes = null; closeOv(); if (r) r(t.id === 'askYes'); });

/* the lobby chat on a phone follows the part of the screen left above the keyboard (Android leaves the page full height
   and moves it up, which pushed the top of the chat and its Close off the screen) */
(function () {
  const vv = window.visualViewport; if (!vv) return;
  const set = () => { const r = document.documentElement.style; r.setProperty('--vvh', vv.height + 'px'); r.setProperty('--vvt', vv.offsetTop + 'px'); };
  vv.addEventListener('resize', set); vv.addEventListener('scroll', set); set();
})();
