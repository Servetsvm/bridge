/* BridgePlay — play online with friends.
   One device hosts the table: the rules, the robots and the scoring run there. Friends join through a link
   (…/bridge/#join-CODE) and sit as partner or opponents; empty seats are robots.
   Devices talk directly (WebRTC), found through the free PeerJS service. Each player is sent only the cards
   they are allowed to see. */
const Net = (() => {
  'use strict';
  // ?ns=name in the address gives a separate lobby (for testing without disturbing real players)
  // on this computer's own test server (localhost) the app always uses a test lobby, so tests never reach real players
  const NS = (location.search.match(/[?&]ns=([a-z0-9]{1,12})/i) || [])[1] || (/^(localhost|127.0.0.1)$/.test(location.hostname) ? 'dev' : undefined);
  const PREFIX = 'bridgetable-' + (NS ? NS.toLowerCase() + '-' : ''), LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
  // connection helpers: several public STUN servers, and the PeerJS relay (TURN) also over TCP, for mobile networks
  // that block direct (UDP) connections
  const PEER_OPT = { config: { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] },
    { urls: ["turn:eu-0.turn.peerjs.com:3478", "turn:us-0.turn.peerjs.com:3478", "turn:eu-0.turn.peerjs.com:3478?transport=tcp", "turn:us-0.turn.peerjs.com:3478?transport=tcp"], username: "peerjs", credential: "peerjsp" }] } };
  /* Every open app holds one of ROOMS fixed addresses ("rooms"): its table, played alone with robots, is then
     listed in everyone's lobby. When someone asks to join and the player accepts, that table goes online
     and the player is its host. */
  const ROOMS = 20, ROOM = k => PREFIX + 'room-' + k;
  const st = { chat: [], unread: 0, on: false, host: false, guest: false, me: 'local', seat: 2, code: null, peer: null, conn: null, conns: new Map(), seats: {}, names: {}, ctl: null, savedG: null, msg: '', wake: null, want: 'partner' };
  const NAME_KEY = 'bridge-table-name';
  const myName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } };
  // a random id for this tab (kept across reloads), so a host can recognise a returning player
  // this device's id: a host recognises a returning player by it (also after the app was closed and opened again)
  const devTok = () => devId();
  // the host code is never stored: it has to be typed each time (an older version kept it; forget that copy)
  try { localStorage.removeItem('bridge-table-pin'); } catch (e) {}
  const setName = n => { try { localStorage.setItem(NAME_KEY, n); } catch (e) {} };
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function loadLib() {
    return new Promise((res, rej) => {
      if (window.Peer) return res();
      const s = document.createElement('script'); s.src = LIB;
      s.onload = () => window.Peer ? res() : (s.remove(), rej(new Error('Could not load the online module. Check the internet connection.'))); s.onerror = () => rej(new Error('Could not load the online module. Check the internet connection.'));
      document.head.appendChild(s);
    });
  }
  // players join from the plain app address; the host accepts each one
  const link = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  /* who plays a seat: a human's id, or 'robot'. The declaring side's humans also play the dummy. */
  function owner(seat) {
    if (st.guest) return st.ctl ? st.ctl[seat] : 'robot';
    if (st.force && st.force.seat === seat && st.force.key === turnKey()) return 'robot';
    // a player whose connection dropped keeps the seat, but a robot plays it until they are back
    // a player who sat down during a board takes the seat when that board ends: the robot finishes it (laterSeat)
    const at = s => (st.seats[s] && !(st.away && st.away[s]) && !laterSeat(s) ? st.seats[s] : null);
    if (G && G.phase === 'play' && G.play) { const d = G.play.contract.decl, dm = G.play.dummy; if (seat === d || seat === dm) return at(d) || 'robot'; }   // declarer's player plays both hands; a robot declarer plays dummy too (the human dummy only watches)
    return at(seat) || 'robot';
  }
  /* the players (ids) whose phone has not been heard from for 20 s (pings come every 10 s): the app shows
     "…'s phone is not answering" instead of "… is thinking" */
  function quietIds() {
    if (!st.host) return [];
    const now = Date.now(), q = [];
    for (const id of Object.values(st.seats || {})) { if (id === 'host') continue; const c = st.conns.get(id); if (!c || !c._seen || now - c._seen > 20000) q.push(id); }
    return q;
  }
  function quiet(id) {
    if (!id || id === 'robot' || id === st.me) return false;
    if (st.host) return quietIds().includes(id);
    if (!st.guest) return false;
    if (id === 'host') return !!st.lastHost && Date.now() - st.lastHost > 20000;
    return (st.quiet || []).includes(id);
  }
  /* the host lets a robot make this one call or card for a player who is taking long (the player keeps the seat) */
  const turnKey = () => G ? G.id + ':' + G.auction.length + ':' + (G.play ? G.play.history.length * 4 + G.play.trick.length : 0) : '';
  function forceRobot(seat, who) {
    if (!st.host || !G) return;
    st.force = { seat: +seat, key: turnKey() };
    addChat(null, '🤖 ' + who + ': a robot made this ' + (G.phase === 'bid' ? 'call' : 'play'));
    broadcast();
  }
  const laterSeat = s => !!(st.later && st.later[s] && G && st.later[s] === G.id && (G.phase === 'bid' || G.phase === 'play'));
  /* the state a player may see: hidden hands become face-down placeholders */
  function viewFor(id) {
    const v = JSON.parse(JSON.stringify(G));
    for (let s = 0; s < 4; s++) {
      const show = G.phase === 'done' || id === '*watch' || owner(s) === id || (laterSeat(s) && st.seats[s] === id) || (G.play && G.play.dummyShown && s === G.play.dummy);
      if (show) continue;
      v.deal[s] = v.deal[s].map(() => -1);
      if (v.play) v.play.hands[s] = v.play.hands[s].map(() => -1);
    }
    v.ctl = [0, 1, 2, 3].map(owner); v.names = st.names; v.bots = st.botNames || {}; v.away = Object.keys(st.away || {}).map(Number); v.score = st.score; v.profs = st.profs || {};
    v.watchers = [...(st.watch || new Map()).values()].map(w => w.name); v.later = [0, 1, 2, 3].filter(laterSeat);
    v.tbid = st.teach && st.teachBid ? 1 : 0;
    v.teach = st.teach ? (st.names[[0, 1, 2, 3].find(s => st.seats[s] === 'host')] || '?') : '';   // a teacher's table: the student is told the teacher sees the hand
    // where each player's own table opens: if the host disappears, the players left move to the first of them
    v.ks = Object.fromEntries([0, 1, 2, 3].map(s => [s, st.seats[s] === 'host' ? (st.slot ? st.slot.k : 0) : (st.ks || {})[(st.toks || {})[s]] || 0]));
    return v;
  }
  function broadcast() {
    if (!st.host || !G) return;
    for (const [id, c] of st.conns) if (c.open) { try { c.send({ t: 'state', v: viewFor(id) }); } catch (e) {} }
    // spectators see all four hands
    if (st.watch && st.watch.size) { const w = viewFor('*watch'); for (const x of st.watch.values()) if (x.conn.open) { try { x.conn.send({ t: 'state', v: w }); } catch (e) {} } }
  }
  function send(m) { if (st.conn && st.conn.open) st.conn.send(m); }
  async function wakeOn() { try { st.wake = await navigator.wakeLock.request('screen'); } catch (e) {} }
  function wakeOff() { try { st.wake && st.wake.release(); } catch (e) {} st.wake = null; }

  /* ---- your table's address (room) and the lobby ---- */
  // the same promise for everyone who asks while a claim is running (so the lobby waits for our own address)
  function claimSlot() { if (st.slot || !navigator.onLine) return Promise.resolve(); return st.claimP || (st.claimP = claimSlot0().finally(() => { st.claimP = null; })); }
  async function claimSlot0() {
    st.claiming = true;
    try { await loadLib(); } catch (e) { st.claiming = false; st.slotErr = 'lib'; return; }
    st.slotErr = 'rooms';   // stays if no room could be taken (why is noted below: shown in the online record for the administrator)
    for (let k = 1; k <= ROOMS && !st.slot; k++) {
      const p = await new Promise(res => {
        const p = new Peer(ROOM(k), PEER_OPT); let opened = false;
        const t = setTimeout(() => { st.slotErr = 'timeout'; try { p.destroy(); } catch (e) {} res(null); }, 8000);
        p.on('open', () => { opened = true; clearTimeout(t); res(p); });
        // taken by another player: try the next room (only while claiming — later errors, such as asking an
        // empty room in the lobby, must not give the address away)
        p.on('error', e => { if (opened) return; st.slotErr = (e && e.type) || 'error'; clearTimeout(t); try { p.destroy(); } catch (x) {} res(null); });
      });
      if (!p) continue;
      st.slot = { peer: p, k };
      const onConn = conn => {
        st.jin = { from: '?', c: 1, t: Date.now(), ...(conn.fb ? { fb: 1 } : {}) };   // a request reached this address (the name follows with hello; report)
        conn.on('data', d => onSlotData(conn, d)); conn.on('close', () => drop(conn)); conn.on('error', () => drop(conn)); };
      p.on('connection', conn => {
        if (conn.metadata && conn.metadata.probe) { st.slotSeen = Date.now(); setTimeout(() => { try { conn.close(); } catch (e) {} }, 300); return; }   // this phone's own check (slotCheck)
        onConn(conn);
        // the guest may not get a direct line through: listen on the database line it named too (closes itself if unused)
        const rl = conn.metadata && conn.metadata.rl;
        if (typeof rl === 'string' && /^[a-z0-9]{6,16}$/.test(rl)) bellLine(rl);
      });
      // the guest also rings a bell in the database (rl/room-k/_b/<line>): it reaches this phone even when its
      // connection service is down (often on mobile data), and the table's messages then go through the database
      const rung = new Set(), bellLine = rl => { if (rung.has(rl)) return; rung.add(rl); const L = fbLine('room-' + k, rl, 'b'); onConn(L); L.start().idleClose(60000); };
      const bell = async () => {
        if (!st.slot || st.slot.peer !== p) { clearInterval(bt); return; }
        if (document.hidden && !st.host && !(G && (G.phase === 'bid' || G.phase === 'play'))) return;
        let b = null; try { b = await dbReq('rl/room-' + k + '/_b'); } catch (e) { return; }
        for (const rl in b || {}) {
          dbReq('rl/room-' + k + '/_b/' + rl, { method: 'DELETE' }).catch(() => {});
          if (/^[a-z0-9]{6,16}$/.test(rl) && Date.now() - (+b[rl] || 0) < 90000) bellLine(rl);
        }
      }, bt = setInterval(bell, 4000);
      p.on('disconnected', () => { try { if (!p.destroyed) p.reconnect(); } catch (e) {} });
      p.on('close', () => { if (st.slot && st.slot.peer === p) st.slot = null; });
      // the address can be lost (e.g. the phone slept and the service gave it away): drop it, keepSlot takes a new one
      p.on('error', e => { if (e && ['unavailable-id', 'server-error', 'socket-closed'].includes(e.type) && !st.host) { try { p.destroy(); } catch (x) {} if (st.slot && st.slot.peer === p) st.slot = null; } });
    }
    st.claiming = false;
  }
  // what the lobby sees of this table
  function tableInfo() {
    return { t: 'info', dbt: G && G.ct ? 1 : 0, k: st.slot ? st.slot.k : 0, away: Object.keys(st.away || {}).map(Number), host: (st.host ? st.names[SET.seat] : '') || myName() || 'Player', names: st.host ? st.names : { [SET.seat]: myName() || 'Player' }, online: st.host, busy: st.guest, phase: G ? (G.watch ? 'idle' : G.phase) : null, board: G ? G.board : 0, ct: G && G.phase === 'play' && G.play && G.play.contract ? (c => [c.level, c.strain, c.dbl || 0, c.decl, G.play.tricks[sideOf(c.decl)], G.play.tricks[0] + G.play.tricks[1]])(G.play.contract) : null,
      prof: prof(), profs: st.host ? st.profs || {} : {}, watchers: st.watch ? st.watch.size : 0, priv: !!(st.host && st.priv), tour: st.host && st.tour ? st.tour : null, pub: !st.host && !!st.soloPub && !(G && G.champ), champ: G && G.champ && (G.phase === 'bid' || G.phase === 'play') ? 1 : 0, solo: !st.host && !st.guest, tplay: tplay(), pc: !st.host && !st.guest && typeof pracList === 'function' && pracList().length ? 1 : 0, pcl: !st.host && !st.guest && typeof pracList === 'function' ? pracList().join(',') : '' };
  }
  // an individual tournament board played here: shown on this table in the lobby, and others can join the tournament
  function tplay() {
    const g = !st.host && !st.guest && G && G.tour && G.tour.table == null ? G.tour : null, t = g && st.tours[g.id];
    return t && t.format !== 'tables' && t.state === 'live' ? { id: t.id, name: t.name, b: g.b, n: t.n } : null;
  }
  /* a player's profile, shown next to their name: boards played today and the average IMPs (or MP %) */
  function prof() {
    const p = Store.periods(HIST)[0];
    // with the system this player bids, and the rating over each period (today, week, month, year, all time)
    return { n: p.n, imp: p.impAvg, mp: p.mpAvg, sys: SET.sys || "twoone", conv: { ...SET.conv }, cardV: SET.cardV === 1 ? 1 : 0, per: Store.periods(HIST).map(x => [x.n, x.impAvg, x.mpAvg]),
      lvl: SET.lvl || '', ctry: SET.ctry || '', about: String(SET.about || '').slice(0, 80), lang: SET.lang || 'en', joined: SET.joined || '', logins: SET.logins || 0, cline: String(SET.cline || '').slice(0, 300), av: SET.av || '', club: String(SET.club || '').trim().slice(0, 24), pz: SET.pz && SET.pz.t ? { r: Math.round(SET.pz.r), s: SET.pz.s, t: SET.pz.t } : undefined, ...ratingOf(HIST) };   // the player card: level, country, a few words
  }
  /* the rating: 1500 plus 150 × the IMPs won against the robot field over the last 200 scored boards, shrunk for a
     player with few boards (so ten lucky boards do not make a champion). Every app sends its own; the lobby keeps the
     ratings it has seen for a week, for the leaderboard */
  function ratingOf(H) {
    const L = (H || []).filter(e => e.imp != null).slice(-200), s = L.reduce((a, e) => a + e.imp, 0);
    return { rt: Math.round(1500 + 150 * s / (L.length + 20)), rtn: L.length };
  }
  st.rated = (() => { try { return JSON.parse(localStorage.getItem('bridge-rated') || '{}') || {}; } catch (e) { return {}; } })();
  function noteRating(name, p) {
    if (!name || !p || !p.rt || !p.rtn) return;
    st.rated[nameKey(name)] = { name: String(name).slice(0, 20), rt: p.rt, rtn: p.rtn, ctry: p.ctry || '', club: p.club || '', ts: Date.now() };
    for (const k in st.rated) if (Date.now() - st.rated[k].ts > 7 * 864e5) delete st.rated[k];
    try { localStorage.setItem('bridge-rated', JSON.stringify(st.rated)); } catch (e) {}
  }
  // the ten best ratings among the players seen this week (you included)
  // club: only the players of your club (the club ranking)
  function leaderHtml(club) {
    const me = prof(), ck = nameKey(SET.club || ''); club = club && ck;
    let L = Object.entries(st.rated).filter(([k]) => k !== nameKey(myName() || '')).map(([, r]) => r);
    if (me.rtn) L.push({ name: myName() || T('You'), rt: me.rt, rtn: me.rtn, ctry: me.ctry, club: me.club, me: true });
    if (club) L = L.filter(r => r.club && nameKey(r.club) === ck);
    const tabs = ck ? `<div class="seg" data-lscope><button data-v="all" class="${club ? '' : 'on'}">🌍 ${T('Everyone')}</button><button data-v="club" class="${club ? 'on' : ''}">🏛 ${esc(SET.club)}</button></div>` : '';
    if (!L.length) return tabs;
    L.sort((a, b) => b.rt - a.rt);
    const top = L.slice(0, 10), mine = L.findIndex(r => r.me);
    const row = (r, i) => `<tr class="${r.me ? 'meRow' : ''}"><td>${i + 1}</td><td><b class="pname${typeof champMark === 'function' && champMark(r.name) ? ' champgold' : ''}" data-who="${esc(r.name)}">${esc(r.name)}${typeof champMark === 'function' ? champMark(r.name) : ''}</b>${typeof rankOf === 'function' ? ' ' + rankOf(profOf(r.name) || { rt: r.rt, rtn: r.rtn, n: r.rtn }, r.name) : ''}</td><td class="n"><b>${r.rt}</b></td><td class="n">${r.rtn}</td></tr>`;
    return `${tabs}<div class="grp leader"><span>🏅 ${club ? T('Club ranking — this week') : T('Leaderboard — this week')}</span><div class="resscroll"><table class="res"><thead><tr><th>#</th><th>${T('Player')}</th><th class="n">${T('Rating')}</th><th class="n">${T('boards')}</th></tr></thead><tbody>${top.map(row).join('')}${mine >= 10 ? row(L[mine], mine) : ''}</tbody></table></div>
      <div class="muted">${T('Rating: 1500 + your IMPs against the robot tables over your last 200 boards.')}</div></div>`;
  }

  // the pictures a player can choose for the player card and the lists
  const AVATARS = ['🦁', '🐯', '🦊', '🐻', '🐼', '🐨', '🐸', '🐵', '🦉', '🦅', '🐬', '🐙', '🦄', '🐝', '🐞', '🌹', '🌻', '🌵', '⭐', '🌙', '☀️', '⚡', '🔥', '❄️', '🍀', '🎩', '👑', '🎯', '🎲', '🏆', '⚓', '🚀'];
  // a profile received from another app, kept to the fields we know
  const num = v => v == null || !isFinite(+v) ? null : Math.round(+v * 100) / 100;
  function cleanProf(q, conv) {
    if (!q || typeof q !== 'object') return null;
    // a card from before the one-time new card (October 2026) is not shown: no system, conventions or card line
    if (q.cardV !== 1) q = { ...q, sys: undefined, conv: undefined, cline: '' };
    return { n: +q.n || 0, imp: num(q.imp), mp: num(q.mp), sys: typeof q.sys === 'string' ? q.sys.slice(0, 12) : undefined,
      conv: conv && q.conv && typeof q.conv === 'object' ? Object.fromEntries(E.CONVS.map(c => [c.k, !!q.conv[c.k]])) : undefined,
      per: Array.isArray(q.per) ? q.per.slice(0, 5).map(r => Array.isArray(r) ? [+r[0] || 0, num(r[1]), num(r[2])] : [0, null, null]) : undefined,
      lvl: ['beg', 'int', 'adv', 'exp', 'wc'].includes(q.lvl) ? q.lvl : '', ctry: /^[A-Z]{2}$/.test(q.ctry || '') ? q.ctry : '',
      about: typeof q.about === 'string' ? q.about.slice(0, 80) : '', lang: typeof q.lang === 'string' ? q.lang.slice(0, 3) : '',
      joined: /^\d{4}-\d{2}-\d{2}$/.test(q.joined || '') ? q.joined : '', logins: Math.max(0, Math.min(1e6, +q.logins || 0)),
      cline: typeof q.cline === "string" ? q.cline.slice(0, 300) : "", cardV: q.cardV === 1 ? 1 : 0, club: typeof q.club === "string" ? q.club.slice(0, 24) : "", av: AVATARS.includes(q.av) ? q.av : "", pz: q.pz && typeof q.pz === 'object' && +q.pz.t > 0 ? { r: Math.max(0, Math.min(4000, Math.round(+q.pz.r || 0))), s: Math.max(0, Math.min(1e6, +q.pz.s || 0)), t: Math.max(0, Math.min(1e6, +q.pz.t || 0)) } : undefined, rt: Math.max(0, Math.min(4000, Math.round(+q.rt || 0))), rtn: Math.max(0, Math.min(200, Math.round(+q.rtn || 0))) };
  }
  // where a player is: at a table (whose, online or with robots) or just in the lobby
  // at a board: bidding, card play, or a finished board still on the screen (the next one comes from there); not the home page
  const inPlay = t => t.phase === 'bid' || t.phase === 'play' || t.phase === 'done';
  function whereIs(name) {
    const k = nameKey(name);
    for (const t of (st.tables || [])) if ((t.online || inPlay(t)) && (nameKey(t.host) === k || Object.values(t.names || {}).some(n => nameKey(n) === k))) return { host: t.host, online: t.online, phase: t.phase, own: nameKey(t.host) === k };   // someone on the home page is just in the lobby
    return (st.roomOf || {})[k] != null ? { lobby: true } : null;
  }
  // the profile of a player seen in the lobby (from the table information)
  function profOf(name) {
    const k = nameKey(name);
    for (const t of (st.tables || [])) { if (nameKey(t.host) === k && t.prof) return cleanProf(t.prof, true); for (const s in (t.names || {})) if (nameKey(t.names[s]) === k && t.profs && t.profs[s]) return cleanProf(t.profs[s], true); }
    for (const m of (st.lchat || []).slice().reverse()) if (nameKey(m.from) === k && m.p) return cleanProf(m.p, true);   // from the lobby chat
    if (k === nameKey(myName() || '')) return prof();
    const pr = (st.present || {})[k]; if (pr && pr.p) return cleanProf(pr.p, true);
    const co = st.cloud && st.cloud.on && st.cloud.on.find(x => nameKey(x.name) === k); if (co && co.p) return cleanProf(co.p, true);
    const kn = st.known && st.known[k]; if (kn && kn.p) return cleanProf(kn.p, true);   // also a profile kept by an older version (its old card is not shown)
    return null;
  }
  const sysShort = p => p && p.sys ? ({ twoone: '2/1', sayc: 'SAYC', acol: 'Acol', sef: 'SEF', precision: 'Precision', polish: 'Polish' })[p.sys] || '' : '';
  function profTxt(p) {
    if (!p) return "";
    const s = p.sys && p.cardV === 1 ? ({ twoone: "2/1", sayc: "SAYC", acol: "Acol", sef: "SEF", precision: "Precision", polish: "Polish" })[p.sys] || "" : "";
    const st = p.n ? `${p.n} ${T("boards")}${p.imp != null ? " · " + (p.imp > 0 ? "+" : "") + p.imp + " IMP" : p.mp != null ? " · " + p.mp + "%" : ""}` : "";
    return [s, st].filter(Boolean).join(" · ");
  }

  /* ---- tournaments: the same deals for everyone (from a shared number), played alone with robots from
     South; results travel along the lobby lines and every app works out the same ranking ---- */
  const devId = () => { try { let t = localStorage.getItem('bridge-dev-id'); if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('bridge-dev-id', t); } return t; } catch (e) { return st.devId || (st.devId = Math.random().toString(36).slice(2)); } };
  st.tours = {}; st.tres = {};
  function saveTours() { try { localStorage.setItem('bridge-tours', JSON.stringify({ tours: st.tours, res: st.tres })); } catch (e) {} }
  /* A tournament starts in 'setup': its organiser invites players by name; each invited player accepts or
     declines; the organiser presses Start ('live') and only then can the players play. Only the organiser's
     device changes a tournament (a higher version number v replaces the older copy everywhere). */
  const obj20 = o => { const r = {}; for (const k in (o || {})) r[String(k).slice(0, 40)] = String(o[k]).slice(0, 20); return r; };
  function cleanTour(t) {
    return { id: String(t.id).slice(0, 30), name: String(t.name || '').slice(0, 40), by: String(t.by || '').slice(0, 20), byKey: String(t.byKey || '').slice(0, 40),
      n: Math.min(32, Math.max(1, +t.n || 8)), seed: (+t.seed >>> 0) || 1, ts: +t.ts || Date.now(),
      state: ['setup', 'live', 'off'].includes(t.state) ? t.state : 'live',
      inv: (Array.isArray(t.inv) ? t.inv : []).slice(0, 40).map(x => String(x).slice(0, 20)),
      joined: obj20(t.joined), declined: obj20(t.declined), v: +t.v || 0,
      // options: format "ind" (everyone alone with robots) or "tables" (players sit together; seats N E S W named
      // in advance, empty = robot), ranking by matchpoints or IMPs, and how many hours the tournament is kept
      kind: ['speed', 'robot', 'daylong', 'pairs', 'imppairs', 'teams', 'custom'].includes(t.kind) ? t.kind : 'custom',
      format: t.format === "tables" ? "tables" : "ind", scoring: t.scoring === "imp" ? "imp" : "mp", hours: [3, 24, 72].includes(+t.hours) ? +t.hours : 72, club: String(t.club || "").slice(0, 24),
      tables: (Array.isArray(t.tables) ? t.tables : []).slice(0, 8).map(r => [0, 1, 2, 3].map(s => String((r || [])[s] || "").slice(0, 20))),
      // a teacher's own deals (a lesson): for each board the seat (0-3) of each of the 52 cards
      deals: (Array.isArray(t.deals) ? t.deals : []).slice(0, 32).map(x => String(x)).filter(x => /^[0-3]{52}$/.test(x)) };
  }
  // tournaments made by test devices while the app was being built (they reached the real lobby by mistake)
  const TEST_KEYS = ['hdr4fnhkte9muzjte04', '8bx5flpiljomv046g5q', 'yzx7gpx2u5emuzjw34j'];
  function mergeTour(t) {
    // test devices' tournaments, and old ones without an organiser key (nobody could ever close them), are dropped
    if (!t || !t.id || !t.byKey || TEST_KEYS.includes(t.byKey) || t.byKey === "daily") return false;   // each app makes the daily one itself
    if (Date.now() - (+t.ts || 0) > ([3, 24, 72].includes(+t.hours) ? +t.hours : 72) * 3600e3) return false;   // kept for the chosen time
    const cur = st.tours[t.id];
    if (cur && ((+t.v || 0) <= cur.v || (cur.byKey && t.byKey !== cur.byKey))) return false;
    st.tours[t.id] = cleanTour(t);
    return true;
  }
  function mergeRes(id, key, r) {
    if (!st.tours[id] || !r || !key) return false;
    const R = st.tres[id] || (st.tres[id] = {}), ns = {};
    for (const b in (r.ns || {})) if (+b >= 1 && +b <= st.tours[id].n) ns[b] = +r.ns[b] || 0;
    // f: the score of each board against the robot field (10 robot tables): [IMP, MP %]
    const f = {};
    for (const b in (r.f || {})) if (+b >= 1 && +b <= st.tours[id].n && Array.isArray(r.f[b])) f[b] = [num(r.f[b][0]) || 0, num(r.f[b][1]) || 0];
    const c = {};
    for (const b in (r.c || {})) if (+b >= 1 && +b <= st.tours[id].n) c[b] = String(r.c[b]).slice(0, 16);
    const cur = R[key], size = x => Object.keys(x.ns || {}).length + Object.keys(x.f || {}).length + Object.keys(x.c || {}).length;
    if (cur && size(cur) >= size({ ns, f, c })) return false;   // results only grow
    R[key] = { name: String(r.name || 'Player').slice(0, 40), ns, f, c, dir: r.dir === 'NS' || r.dir === 'EW' ? r.dir : undefined };
    return true;
  }
  try { const d = JSON.parse(localStorage.getItem('bridge-tours') || '{}'); for (const id in (d.tours || {})) if (/^daily-/.test(id)) st.tours[id] = cleanTour(d.tours[id]); else mergeTour(d.tours[id]); for (const id in (d.res || {})) for (const k in d.res[id]) mergeRes(id, k, d.res[id][k]); } catch (e) {}
  /* the daily tournament: every app makes the same one by itself from the date (UTC), with the same 8 boards for
     everyone; it is played alone with robots, results travel like any tournament's and it is kept three days */
  const ymd = d => d.toISOString().slice(0, 10);
  // who opened a tournament: a player's name, or the daily one opened by the program itself
  const tourBy = t => t.byKey === 'daily' ? '🤖 ' + T('Opened automatically every day') : '👤 ' + T('started by {0}', esc(t.by || '?'));
  const dailyId = (d = new Date()) => 'daily-' + ymd(d);
  /* the administrator can close any tournament, the daily one too; the closing travels along the lobby lines */
  const dailyOff = () => { try { return JSON.parse(localStorage.getItem('bridge-daily-off') || '[]') || []; } catch (e) { return []; } };
  function closeTourLocal(id) {
    if (/^daily-/.test(id)) { const L = dailyOff(); if (!L.includes(id)) { L.push(id); try { localStorage.setItem('bridge-daily-off', JSON.stringify(L.slice(-10))); } catch (e) {} } }
    const t = st.tours[id]; if (!t) return;
    t.state = 'off'; t.v = (t.v || 0) + 1000; saveTours(); renderL();
  }
  function adminCloseTour(id) { if (!isAdmin()) return; closeTourLocal(id); meshSend({ t: 'tadmin', id, by: myName() }); }
  // the daily tournament is no more (the live system tables took its place): the ones kept on this device go
  function ensureDaily() {
    let n = 0; for (const k of Object.keys(st.tours)) if (/^daily-/.test(k) || st.tours[k].byKey === 'daily') { delete st.tours[k]; n++; }
    if (n) saveTours();
  }
  ensureDaily(); setInterval(() => { ensureDaily(); }, 10 * 60e3);

  function meshSend(m) { for (const c of (st.mesh || new Map()).values()) if (c.open) { try { c.send(m); } catch (e) {} } }
  const isMine = t => !!t && t.byKey === devId();
  // an individual tournament is open to everyone in the lobby: anyone can join and play its boards while it is kept
  const openTour = t => !!t && t.format !== 'tables' && t.state !== 'off' && !(t.byKey === 'daily' && t.id !== dailyId()) && (!t.club || nameKey(t.club) === nameKey(SET.club || ''));   // an earlier day's daily one only shows its ranking
  // the organiser publishes a new version of the tournament
  function pubTour(t) { t.v = (t.v || 0) + 1; saveTours(); meshSend({ t: 'tour', tour: t }); renderL(); }
  function newTour(n) {
    const me = myName() || 'Player';
    const t = cleanTour({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: me + ' · ' + new Date().toLocaleDateString(), by: me, byKey: devId(), n,
      seed: (Math.random() * 4294967295) >>> 0, ts: Date.now(), state: 'setup', inv: [], joined: { [devId()]: me }, declined: {}, v: 1,
      format: 'tables', kind: 'pairs', tables: [[me, '', '', ''], ['', '', '', '']] });   // two tables to start with; every seat can be typed in
    st.tours[t.id] = t; saveTours(); renderL(); return t;
  }
  function tourInvite(id, names) {
    const t = st.tours[id]; if (!isMine(t)) return;
    const seen = new Set(); t.inv = names.map(x => String(x).trim().slice(0, 20)).filter(x => x && !seen.has(nameKey(x)) && seen.add(nameKey(x)));
    pubTour(t);
  }
  function tourStart(id) { const t = st.tours[id]; if (!isMine(t)) return; t.state = 'live'; pubTour(t); }
  function tourCancel(id) { const t = st.tours[id]; if (!isMine(t)) return; t.state = 'off'; pubTour(t); }
  // an invited player answers; the organiser records it and publishes the new list
  function tourAnswer(id, ok) {
    const t = st.tours[id]; if (!t) return;
    const key = devId(), name = myName() || 'Player';
    if (ok) { t.joined[key] = name; delete t.declined[key]; } else { t.declined[key] = name; delete t.joined[key]; }
    saveTours(); meshSend({ t: 'tjoin', id, key, name, ok: !!ok }); renderL();
  }
  // is this player invited to a tournament that is still being set up (and has not answered yet)?
  const invitedTo = t => !!t && t.state === 'setup' && !isMine(t) && !t.joined[devId()] && !t.declined[devId()] && t.inv.some(x => nameKey(x) === nameKey(myName() || ''));
  // a board finished at a tournament table: the result counts for that table's N-S pair and its E-W pair
  function tourTableResult(id, ti, b, ns, con) {
    const t = st.tours[id]; if (!t) return;
    const R = st.tres[id] || (st.tres[id] = {}), row = t.tables[ti] || [];
    const nm = (a, c) => [row[a], row[c]].map(x => x || 'Robot').join(' & ');
    for (const [dir, val, a, c] of [['NS', ns, 0, 2], ['EW', -ns, 1, 3]]) {
      const key = 'T' + ti + dir, cur = R[key] || (R[key] = { name: (ti + 1) + ' · ' + nm(a, c), dir, ns: {} });
      cur.ns[b] = val; if (con) (cur.c || (cur.c = {}))[b] = con;
      meshSend({ t: 'tres', id, key, r: cur });
    }
    saveTours(); renderL();
  }
  // where a player sits in a tournament played at tables (the first named player of a table opens it)
  function myTourSeat(t, name) {
    const k = nameKey(name || myName() || '');
    for (let ti = 0; ti < t.tables.length; ti++) for (let s = 0; s < 4; s++) if (t.tables[ti][s] && nameKey(t.tables[ti][s]) === k) {
      const hs = [0, 1, 2, 3].find(x => t.tables[ti][x]);
      return { ti, seat: s, hostSeat: hs, host: t.tables[ti][hs] };
    }
    return null;
  }
  // open your tournament table: a private online table, the other players are invited straight to their seats
  async function openTourTable(id) {
    const t = st.tours[id], me = t && myTourSeat(t); if (!me || st.on) return;
    st.seatBak = SET.seat; SET.seatHome = SET.seat; SET.seat = me.seat;
    await host(false);   // listed in the lobby: a newcomer can ask for a robot's seat (you accept)
    if (!st.host) { SET.seat = st.seatBak; st.seatBak = null; delete SET.seatHome; return; }
    st.tour = { id, ti: me.ti }; st.invSeat = {};
    t.tables[me.ti].forEach((n, s) => {
      if (!n || s === me.seat) return;
      const k = nameKey(n); st.invited.push(k); st.invSeat[k] = s;
      meshSend({ t: 'tblinv', k: st.slot.k, host: myName() || 'Host', to: n, priv: true, tour: t.name, seat: s });
    });
    closeOv(); render();
  }
  // a player of a tournament table joins it (the table's own address is in the lobby information)
  function joinTourTable(id) {
    const t = st.tours[id], me = t && myTourSeat(t); if (!me) return;
    const tb = (st.tables || []).find(x => x.tour && x.tour.id === id && x.tour.ti === me.ti);
    if (!tb) { flash(T('Waiting for {0} to open the table', me.host), 2500); if (!st.finding) findTables(); return; }
    st.offer = tb; st.want = 'any'; st.msg = '';
    join('room-' + tb.k, myName() || 'Guest', 'any');
  }
  /* ---- private messages to one player in the lobby (sent along that player's own lobby line) ---- */
  st.dms = {}; try { st.dms = JSON.parse(localStorage.getItem('bridge-dms') || '{}') || {}; } catch (e) {}
  st.dmUnread = {}; st.dmSeen = new Set();
  // mail: a message to a player who is not in the lobby waits here and is delivered when they come (kept 7 days)
  st.dmOut = []; try { st.dmOut = JSON.parse(localStorage.getItem('bridge-dm-out') || '[]') || []; } catch (e) {}
  try { st.dmSeen = new Set(JSON.parse(localStorage.getItem('bridge-dm-seen') || '[]')); } catch (e) {}
  const saveOut = () => { try { localStorage.setItem('bridge-dm-out', JSON.stringify(st.dmOut)); localStorage.setItem('bridge-dm-seen', JSON.stringify([...st.dmSeen].slice(-300))); } catch (e) {} };
  function deliverOut() {
    const now = Date.now();
    st.dmOut = st.dmOut.filter(m => now - m.ts < 7 * 864e5);
    for (const m of st.dmOut) {
      if (m.tried && now - m.tried < 15000) continue;
      const c = dmConn(m.to); if (!c) continue;
      m.tried = now; try { c.send(m); } catch (e) {}
    }
    saveOut();
  }
  function dmAcked(d) {
    if (!d || nameKey(d.to) !== nameKey(myName() || '')) return;
    const n = st.dmOut.length; st.dmOut = st.dmOut.filter(m => m.id !== d.id);
    if (st.dmOut.length === n) return;
    for (const k in st.dms) for (const x of st.dms[k].list) if (x.id === d.id) x.ok = true;
    saveDms(); saveOut(); if (ui.overlay === 'dm') showDm(ui.dmWith);
  }
  function saveDms() { try { localStorage.setItem('bridge-dms', JSON.stringify(st.dms)); } catch (e) {} }
  function addDm(other, m) {
    const k = nameKey(other), L = st.dms[k] || (st.dms[k] = { name: other, list: [] });
    L.name = other; L.list.push(m); if (L.list.length > 100) L.list.shift(); saveDms();
  }
  function dmConn(name) {
    const k = nameKey(name), t = (st.tables || []).find(x => nameKey(x.host) === k || Object.values(x.names || {}).some(n => nameKey(n) === k));
    const r = (st.roomOf || {})[k] ?? (t && t.k);
    const c = r != null && (st.mesh || new Map()).get(ROOM(r));
    return c && c.open ? c : null;
  }
  function dmSend(name, text) {
    text = String(text || '').trim().slice(0, 300); if (!text) return;
    const m = { t: 'dm', id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), from: myName() || 'Player', to: name, text, ts: Date.now() };
    const c = dmConn(name);
    if (c) { m.tried = Date.now(); try { c.send(m); } catch (e) {} }
    else flash('✉ ' + T('{0} is not in the lobby — the message is delivered when they come', name), 3000);
    st.dmOut.push(m); saveOut();   // kept until the other app confirms it arrived
    addDm(name, { id: m.id, from: m.from, text, ts: m.ts, me: true });
  }
  function gotDm(d) {
    if (!d || !d.text || nameKey(d.to) !== nameKey(myName() || '')) return;
    meshSend({ t: 'dmack', id: d.id, to: d.from });   // tell the sender it arrived (also when it came twice)
    if (st.dmSeen.has(d.id)) return;
    st.dmSeen.add(d.id); saveOut();
    const from = String(d.from || 'Player').slice(0, 20), text = String(d.text).slice(0, 300);
    addDm(from, { from, text, ts: +d.ts || Date.now(), me: false });
    if (ui.overlay === 'dm' && nameKey(ui.dmWith || '') === nameKey(from)) showDm(from);
    else { const k = nameKey(from); st.dmUnread[k] = (st.dmUnread[k] || 0) + 1; st.lunread = (st.lunread || 0) + 1; flash('✉ ' + from + ': ' + text.slice(0, 60), 3500); ui.toastChat = true; beep(); renderL(); }
  }
  // an individual board played: the score for your side (dir 'EW' when you sit East or West) and, once the
  // robot tables have played it, your IMPs and MP % against them
  function tourResult(id, b, ns, dir, f, con) {
    const t = st.tours[id]; if (!t) return;
    const R = st.tres[id] || (st.tres[id] = {}), key = devId();
    const me = R[key] || (R[key] = { name: myName() || 'Player', ns: {} });
    me.name = myName() || me.name; me.ns[b] = ns; if (dir === 'EW') me.dir = 'EW';
    if (f) (me.f || (me.f = {}))[b] = f;
    if (con) (me.c || (me.c = {}))[b] = con;   // the contract and result, shown under "Other tables"
    saveTours(); meshSend({ t: 'tres', id, key, r: me });
  }
  function onTourData(d) {
    if (d.t === 'tour') {
      const fresh = d.tour && !st.tours[d.tour.id], was = d.tour && st.tours[d.tour.id] && st.tours[d.tour.id].state;
      if (mergeTour(d.tour)) { saveTours(); const t = st.tours[d.tour.id];
        // the organiser pressed Start: registered players sit down
        if (t.state === 'live' && was === 'setup') setTimeout(() => tourAutoStart(t), 300);
        if (invitedTo(t)) flash(T('{0} invites you to a tournament', t.by), 3500); else if (fresh && openTour(t) && t.state === 'live') flash('🏆 ' + T('{0} started a tournament — everyone can play it', t.by), 3500); renderL(); }
      return true;
    }
    if (d.t === 'tjoin') {
      const t = st.tours[d.id];
      if (isMine(t) && d.key) { const name = String(d.name || 'Player').slice(0, 20); if (d.ok) { t.joined[d.key] = name; delete t.declined[d.key]; } else { t.declined[d.key] = name; delete t.joined[d.key]; } pubTour(t); }
      return true;
    }
    if (d.t === 'tres') { if (mergeRes(d.id, d.key, d.r)) { saveTours(); renderL(); } return true; }
    if (d.t === 'tsync') {
      if (!st.tourResumed) { st.tourResumed = true; setTimeout(() => tourResume(), 2500); }   // back online: return to a running tournament table
      let ch = false;
      for (const id in (d.tours || {})) ch = mergeTour(d.tours[id]) || ch;
      for (const id of (Array.isArray(d.dailyOff) ? d.dailyOff : [])) if (/^daily-[\d-]{10}$/.test(id) && !dailyOff().includes(id)) { closeTourLocal(id); ch = true; }
      for (const id in (d.res || {})) for (const k in d.res[id]) ch = mergeRes(id, k, d.res[id][k]) || ch;
      if (ch) { saveTours(); renderL(); }
      return true;
    }
    return false;
  }
  // names of the other players seen in the lobby (tables and recent chat), to pick from when inviting
  function knownNames() {
    const me = nameKey(myName() || ''), out = new Map();
    for (const t of (st.tables || [])) for (const n of [t.host, ...Object.values(t.names || {})]) if (n) out.set(nameKey(n), n);
    for (const m of (st.lchat || [])) if (Date.now() - m.ts < 6 * 3600e3) out.set(nameKey(m.from), m.from);
    // players whose app answered lately and still has an open lobby line
    const lines = st.mesh || new Map();
    for (const k in (st.present || {})) { const p = st.present[k], c = lines.get(ROOM(p.k)); if (Date.now() - p.ts < 3 * 60e3 && (!c || c.open)) out.set(k, p.name); }
    out.delete(me); out.delete(nameKey('Player'));
    return [...out.values()].sort((a, b) => a.localeCompare(b));
  }
  /* The lobby is a small mesh: every open app keeps a line to every other room it has found. The lines carry
     table information (who sits where) and the lobby chat. A request is 'inforeq' ('info' without a room
     number from older versions); the answer is 'info' with the room number k. */
  function onLobbyData(conn, d) {
    if (d.t === 'inforeq' || (d.t === 'info' && d.k == null)) { try { conn.send(tableInfo()); } catch (e) {} meshAdd(conn); return true; }
    if (d.t === 'info') { gotInfo(d); return true; }
    // an app was closed: it leaves the lobby lists at once (it comes back with the next scan if it was only reloaded)
    if (d.t === 'gone') { const k = nameKey(d.host || ''); if (k && st.present) delete st.present[k]; if (k && st.roomOf) delete st.roomOf[k]; if (d.k) st.tables = (st.tables || []).filter(t => t.k !== d.k); if (st.cloud && st.cloud.on) st.cloud.on = st.cloud.on.filter(x => nameKey(x.name) !== k); renderL(); render(); return true; }
    if (d.t === 'lchat') { addL(d.m); return true; }
    if (d.t === 'lhist') { (d.list || []).forEach(m => addL(m, true)); renderL(); return true; }
    if (d.t === 'tblinv') { gotTableInvite(d); return true; }
    if (d.t === 'dm') { gotDm(d); return true; }
    if (d.t === 'akick') { if (nameKey(d.by) === 'servet' && nameKey(d.n) === nameKey(myName()) && !isAdmin()) kickedOut(); return true; }
    if (d.t === 'tadmin') { if (nameKey(d.by) === 'servet') closeTourLocal(d.id); return true; }
    if (d.t === 'dmack') { dmAcked(d); return true; }
    if (onTourData(d)) return true;
    return false;
  }
  function onSlotData(conn, d) {
    if (!d || !d.t) return;
    conn._seen = Date.now();
    if (d.t === 'hello') st.jin = { from: String(d.name || '').slice(0, 20), want: d.want || '', t: Date.now() };   // who reached this table last (report)
    if (onLobbyData(conn, d)) return;
    if (d.t === 'hello' && !st.host && G && G.ct) { try { conn.send({ t: 'declined' }); } catch (e) {} return; }   // at a table on the database (the 🧪 trial, a club evening): joined from its own line, not here
    if (d.t === 'hello' && st.guest) { try { conn.send({ t: 'declined' }); } catch (e) {} return; }   // sitting at someone else's table
    onHostData(conn, d);
  }
  // keep a lobby line (once per other app) and share the recent chat with it
  function meshAdd(conn) {
    const m = st.mesh || (st.mesh = new Map()), old = m.get(conn.peer);
    if (old === conn) return;
    m.set(conn.peer, conn);
    conn.on('close', () => { if (m.get(conn.peer) === conn) { m.delete(conn.peer); renderL(); } });
    // ask the newcomer who they are, so they show in the lobby at once (not only after the next scan)
    try { conn.send({ t: 'inforeq' }); } catch (e) {}
    try { conn.send({ t: 'lhist', list: (st.lchat || []).slice(-30) }); conn.send({ t: 'tsync', tours: st.tours, res: st.tres, dailyOff: dailyOff() }); } catch (e) {}
    renderL(); deliverOut();
  }
  function gotInfo(d) {
    if (st.slot && d.k === st.slot.k) return;   // our own table
    if (st.collect && !st.collect.some(o => o.k === d.k)) st.collect.push(d);
    if (d.host) (st.roomOf || (st.roomOf = {}))[nameKey(d.host)] = d.k;   // each player's own lobby line (also when sitting elsewhere)
    // everyone who answered is in the lobby, also a player sitting at someone else's table (who has no table of their own)
    if (d.host) (st.present || (st.present = {}))[nameKey(d.host)] = { name: String(d.host).slice(0, 20), ts: Date.now(), k: d.k, p: d.prof ? cleanProf(d.prof, true) : undefined };
    if (d.host && d.prof) noteRating(d.host, cleanProf(d.prof));
    if (d.host) noteSeen(d.host, d.prof ? cleanProf(d.prof, true) : null);
    if (d.busy) { st.tables = (st.tables || []).filter(t => t.k !== d.k); }
    else st.tables = [...(st.tables || []).filter(t => t.k !== d.k), d].sort((a, b) => a.k - b.k);   // show each table as soon as it answers
    render(); panelRefresh(); deliverOut();
  }
  // the tables in the lobby: ask every room who is there (rooms nobody holds simply do not answer)
  async function findTables() {
    if (st.out || st.finding) return; st.finding = true; render(); panelRefresh();
    const out = st.collect = [];
    try {
      await loadLib();
      await claimSlot();   // use our own address, so the lines stay open for chat and tournaments
      // our own room's address keeps the lines open for the chat; without one, a short-lived address is used
      const own = st.slot && !st.slot.peer.destroyed ? st.slot.peer : null;
      const p = own || await new Promise(res => { const p = new Peer(PEER_OPT); p.on('open', () => res(p)); p.on('error', () => res(null)); setTimeout(() => res(null), 8000); });
      if (p) {
        const mesh = st.mesh || (st.mesh = new Map());
        for (let k = 1; k <= ROOMS; k++) {
          if (st.slot && st.slot.k === k) continue;
          const have = mesh.get(ROOM(k));
          if (have && have.open) { try { have.send({ t: 'inforeq' }); } catch (e) {} continue; }
          const c = p.connect(ROOM(k), { reliable: true });
          c.on('open', () => { c.send({ t: 'inforeq' }); if (own) meshAdd(c); });
          c.on('data', d => { if (d && d.t) onLobbyData(c, d); if (!own && d && d.t === 'info') { try { c.close(); } catch (e) {} } });
        }
        await new Promise(res => setTimeout(res, 8000));
        if (!own) { try { p.destroy(); } catch (e) {} }
      }
    } catch (e) {}
    st.tables = out.filter(t => !t.busy).sort((a, b) => a.k - b.k); st.tablesAt = Date.now(); st.finding = false; st.collect = null;
    render(); panelRefresh();
  }
  // the lobby list, used on the home page and in the Online panel
  // a private table is never listed (only invited players come)
  // listed: public online tables, and players at a board with robots who chose "open to others" (never someone on
  // the home page, a private table, or a player who chose to play alone)
  // what is practised at a robot table: the conventions by name (a key this app does not know is left out)
  const pcText = x => T('practising conventions') + (() => { const n = String(x.pcl || '').split(',').filter(k => typeof pracKnown === 'function' && pracKnown(k)).map(k => esc(pracName(k))); return n.length ? ': ' + n.join(', ') : ''; })();
  const listed = t => !t.dbt && (t.online || ((t.pub || t.tplay || t.solo) && inPlay(t)));   // every table in play shows (alone with robots: no joining)
  function tablesHtml() {
    // tables in play are listed: online tables, and players at a board with robots (not someone on the home page)
    // not your own name at a board on another of your devices (it is you; you are here)
    let L = st.tables && st.tables.filter(t => listed(t) && (t.online || nameKey(t.host || "") !== nameKey(myName() || "")));
    // a player at the robots the direct lines did not reach (a phone network often blocks them): from the online list, drawn the same way
    { const have = new Set((L || []).flatMap(t => [t.host, ...Object.values(t.names || {})]).filter(Boolean).map(nameKey));
      const C = (st.cloud && Cloud.on && st.cloud.on || []).filter(x => x.at === 'robots' && x.tbi && x.name && nameKey(x.name) !== nameKey(myName()) && !have.has(nameKey(x.name)))
        .map(x => ({ k: x.tbi.k || 0, host: x.name, names: x.tbi.n || {}, pub: !!x.tbi.pub, phase: x.tbi.ph, board: x.tbi.b, ct: x.tbi.ct, prof: x.p || {}, pc: x.pc, pcl: x.pcl, solo: 1, cl: 1 }));
      if (C.length) L = [...(L || []), ...C]; }
    // only players working on conventions are listed here (the user, 2026-12-28): the others are joined by the names under Bridge Online
    if (L) L = L.filter(t => t.pc);
    // each table is one line: open (🔓, an online table anyone may ask to join, or a player at the robots who chose
    // "open to others") or closed (🔒), whose table it is and what is played there, the players, and the buttons
    const pn = n => nameKey(n) === nameKey(myName()) ? `<b class="pname" data-who="${esc(n)}">${esc(n)}</b>` : `<b class="pname" data-who="${esc(n)}" title="${T('Player card')}">${esc(n)}</b>`;   // the player's card: info + convention card (the user, 2026-12-05; it has 💬 Message too)
    const line = (open, title, state, people, extra, btns) => `<div class="otour otbl ${open ? 'op' : 'cl'}"><div><b>${open ? '🔓' : '🔒'} ${title}</b>`
      + `<small><span class="ostat">${open ? T('Open table') : T('Closed table')}</span> · ${state}</small>${extra}${people ? `<small>👥 ${people}</small>` : ''}</div><div class="otb">${btns}</div></div>`;
    let rows = !L ? '' : L.map(t => {
      const nm = t.names || {}, humans = [0, 1, 2, 3].filter(x => nm[x]).map(x => nm[x]), robots = 4 - humans.length;
      // a tournament is named on its table: an individual one can be joined (you play the same boards at your own table)
      const tp = t.tplay && typeof t.tplay === 'object' ? t.tplay : null, tt = t.tour && st.tours[t.tour.id];
      const tinfo = tp ? `<small class="ttour">🏆 ${esc(String(tp.name || '').slice(0, 40))} · ${T('board {0}', (+tp.b || 0) + '/' + (+tp.n || 0))}</small>`
        : tt ? `<small class="ttour">🏆 ${esc(tt.name)} · ${T('Table {0}', (+t.tour.ti || 0) + 1)}</small>` : '';
      const open = t.online ? !t.priv : !!(t.pub || tp);
      // who sits where, the system and conventions played, and where the board is (the auction or the contract and tricks)
      const seatN = ['North', 'East', 'South', 'West'], hs = [0, 1, 2, 3].filter(x => nm[x]);
      const people = (hs.length ? hs.map(x => `${pn(nm[x])} (${typeof SEAT !== 'undefined' ? SEAT[x] : T(seatN[x])})`).join(', ') : pn(t.host)) + (robots > 0 && hs.length ? ` + ${robots} ${T('Robot')}` : '');
      const pf = t.prof || {}, sysN = pf.sys && typeof E !== 'undefined' && E.sysOf ? String(E.sysOf(pf.sys).n || '').replace(/ \(.*\)/, '') : '';
      const cv = typeof E !== 'undefined' && E.CONVS ? E.CONVS.filter(c => (pf.conv || {})[c.k]).map(c => c.n) : [], cvT = cv.length > 6 ? cv.slice(0, 6).join(', ') + ` +${cv.length - 6}` : cv.join(', ');
      const sysLine = sysN ? `<small class="ttour">🤖 ${esc(sysN)}${cvT ? ' · 📚 ' + esc(cvT) : ''}</small>` : '';
      const ct = Array.isArray(t.ct) ? t.ct : null, where = t.phase === 'bid' ? T('Auction in progress') : ct ? `${T('Contract')}: ${ct[0]}${['♣', '♦', '♥', '♠', 'NT'][ct[1]] || ''}${ct[2] === 2 ? 'XX' : ct[2] ? 'X' : ''} ${typeof SEAT !== 'undefined' ? SEAT[ct[3]] : T(seatN[ct[3]] || '')}, ${T('tricks')} ${ct[4]}/${ct[5]}` : '';
      const state = `${t.online ? '🌐 ' + T('online') : t.champ ? '🏆 ' + T('in the championship') : t.pc ? pcText(t) : '🤖 ' + T('playing with robots')}${t.phase === 'lobby' ? ' · ' + T('waiting to start') : t.board && t.phase !== 'idle' && !tp ? ' · ' + T('board {0}', t.board) : ''}${where && !tp ? ' · ' + where : ''}${t.watchers ? ' · 👁 ' + t.watchers : ''}`;
      const btns = t.champ || (t.cl && !(t.pub && t.k)) ? '' : (tp ? `<button class="btn new" data-tjoin="${esc(String(tp.id))}">🏆 ${T('Join the tournament')}</button>` : `<button class="btn gold" data-jt="${t.k}">${T('Ask to join')}</button>`) + (t.online && !t.priv ? `<button class="btn" data-jw="${t.k}">👁 ${T('Watch')}</button>` : '');
      // only who plays there, and Sit down (an open table: you sit at once; a closed one: its name alone)
      if (tp) return line(open, T("{0}'s table", esc(t.host)), state, people, tinfo, btns);
      // four people there: full — watch it; a free seat: sit down
      const full = [0, 1, 2, 3].every(x => nm[x]);
      if (full) return `<div class="otour otbl cl"><div><b>🔒 ${pn(t.host)}</b><small>${T('Full')}</small></div><div class="otb">${t.k && !t.priv && !t.champ ? `<button class="btn" data-jw="${t.k}">👁 ${T('Watch')}</button>` : ''}</div></div>`;
      // a robot's seat free (not a private table, a championship or a tournament board): anyone sits down there
      const sit = (t.k || t.pc) && !t.champ && !tp;
      // a player practising conventions: a table on the database (js/clubtour.js prInvite), not this player's phone (the user, 2026-12-28)
      const sitB = t.pc && typeof prSitAsk === 'function' ? `<button class="btn gold" data-prsit="${esc(t.host)}" data-prpcl="${esc(t.pcl || '')}">🪑 ${T('Sit down')}</button>` : `<button class="btn gold" data-jsit="${t.k}">🪑 ${T('Sit down')}</button>`;
      const sysS = pf.sys && typeof RT_SHORT !== 'undefined' && typeof E !== 'undefined' ? (RT_SHORT[E.sysOf(pf.sys).k] || sysN) : sysN;   // the system the player's card bids (Servet · 2/1)
      return `<div class="otour otbl ${sit ? 'op' : 'cl'}"><div><b>${sit ? '🔓' : '🔒'} ${pn(t.host)}${sysS ? ` <span class="otsys">· ${esc(sysS)}</span>` : ''}</b>${t.cl && !t.k && !t.pc ? `<small>🤖 ${T('playing with robots')} · ${T('nobody can sit at their table now')}</small>` : ''}</div><div class="otb">${sit ? sitB : ''}</div></div>`;
    }).join('');
    // the players the online list has at a board with robots, whose table the direct lines have not found
    const seen = new Set((L || []).flatMap(t => [t.host, ...Object.values(t.names || {})]).filter(Boolean).map(nameKey));
    const R = (st.cloud && Cloud.on && st.cloud.on || []).filter(x => x.at === 'robots' && x.pc && x.name && nameKey(x.name) !== nameKey(myName()) && !seen.has(nameKey(x.name)));
    rows += R.map(x => {
      const k = st.roomOf && st.roomOf[nameKey(x.name)];
      return line(true, T("{0}'s table", esc(x.name)), x.pc ? pcText(x) : T('playing with robots'), `${pn(x.name)} + 3 ${T('Robot')}`, '', typeof prSitAsk === 'function' ? `<button class="btn gold" data-prsit="${esc(x.name)}" data-prpcl="${esc(x.pcl || '')}">🪑 ${T('Sit down')}</button>` : k ? `<button class="btn gold" data-jt="${k}">${T('Ask to join')}</button>` : '');
    }).join('');
    // the players the online list has at an online table the direct lines have not found: one line for each table
    // (players sitting together carry the same names), so nobody playing is missing from the lobby
    const TB = (st.cloud && Cloud.on && st.cloud.on || []).filter(x => false && x.at === 'table' && x.name && nameKey(x.name) !== nameKey(myName()) && !seen.has(nameKey(x.name)));
    // a player named on another's table (that one has the newer app, this one not yet) is not a table of their own
    const atTb = new Set(TB.flatMap(x => x.tb && x.tb.n ? x.tb.n.split(', ').map(nameKey) : []));
    // the table's owner (who carries its room number, tb.k) is the line kept, so others can sit down from it
    const tbs = new Map(); for (const x of TB) { if (!(x.tb && x.tb.n) && atTb.has(nameKey(x.name))) continue; const key = (x.tb && x.tb.n) || nameKey(x.name); const o = tbs.get(key); if (!o || (!(o.tb && o.tb.k) && x.tb && x.tb.k)) tbs.set(key, x); }
    rows += [...tbs.values()].map(x => {
      const k = (st.roomOf && st.roomOf[nameKey(x.name)]) || (x.tb && x.tb.k), ppl = x.tb && x.tb.n ? x.tb.n.split(', ').map(pn).join(', ') : pn(x.name);
      const pv = !!(x.tb && x.tb.pv), full = x.tb && x.tb.c >= 4;
      // an open online table with a free seat: Sit down (as at a table with robots); full: watch it; closed: ask to join
      const btn = !k ? '' : full ? (pv ? '' : `<button class="btn" data-jw="${k}">👁 ${T('Watch')}</button>`) : `<button class="btn gold" data-jsit="${k}">🪑 ${T('Sit down')}</button>`;
      return line(!pv && !full, T("{0}'s table", esc(x.name)), `${T('online')}${full ? ' · ' + T('Full') : ''}`, ppl, '', btn);
    }).join('');
    if (rows) rows = `<div class="otours tlist">${rows}</div>`;
    if (typeof boTablesHtml === 'function') rows += boTablesHtml();   // 🧪 the trial tables on the database (js/clubtour.js)
    // the tournaments that are open: an individual one is played at each player's own table, so it is listed here
    // even while nobody is at a board (join it from here)
    const me = devId(), live = Object.values(st.tours).filter(t => t.state !== 'off' && Date.now() < t.ts + t.hours * 3600e3 && (openTour(t) || t.joined[me] || isMine(t))).sort((a, b) => (a.state === 'live' ? 0 : 1) - (b.state === 'live' ? 0 : 1) || b.ts - a.ts);   // running ones first, newest first
    const tours = live.filter(t => isMine(t) || t.joined[me] || Math.max(Object.keys(t.joined).length, Object.keys(st.tres[t.id] || {}).length) > 0).map(t => {   // an empty tournament is shown to its organiser only
      const k = typeof TOUR_KINDS !== 'undefined' && TOUR_KINDS[t.kind] && t.kind !== 'custom' ? `${TOUR_KINDS[t.kind].icon} ${T(TOUR_KINDS[t.kind].n)}` : t.format === 'tables' ? T('{0} tables', t.tables.length) : T('individual');
      const players = Math.max(Object.keys(t.joined).length, Object.keys(st.tres[t.id] || {}).length);
      const btn = t.state === 'setup' ? (isMine(t) ? `<button class="btn gold" data-tset="${t.id}">${T('Players and start')}</button>` : t.joined[me] ? `<span class="muted">${T('Waiting for {0} to start', esc(t.by))}</span>` : `<button class="btn new" data-tyes="${t.id}">${T('Register')}</button>`)
        : t.format === 'tables' ? `<button class="btn" data-tstand="${t.id}">${T('Standings')}</button>`
        : `<button class="btn new" data-tplay="${t.id}">${t.joined[me] ? T('Play') : T('Join and play')}</button>`;
      return `<div class="otour"><div><b>🏆 ${esc(t.name)}</b><small>${k} · ${T('{0} boards', t.n)} · ${T('{0} players', players)} · ${t.state === 'setup' ? T('Registering') : T('Running')}</small><small class="tby">${tourBy(t)}</small></div><div class="otb">${btn}${isAdmin() || isMine(t) ? `<button class="btn tdel" data-tdel="${t.id}" title="${T("Close")}">✕</button>` : ""}</div></div>`;
    }).join('');
    const empty = !rows && !tours ? `<div class="muted">${T('No other tables are open right now.')}</div>` : '';
    const b = st.beatSt, bst = b ? `<div class="muted" style="font-size:11px;opacity:.7">🔌 ${new Date(b.at).toTimeString().slice(0, 5)} ${b.s === 'ok' ? '✓' : '⚠️ ' + esc(b.s)}</div>` : '';
    return `<div class="tables">${tours ? `<div class="otours">${tours}</div>` : ''}${rows}${empty}<button class="btn" id="nFind" ${st.finding ? 'disabled' : ''}>${st.finding ? T('Looking for tables…') : L ? T('Refresh the list') : T('Show open tables')}</button></div>`;
  }
  /* ---- lobby chat: everyone with the app open can talk; each message goes along every lobby line ---- */
  const lclearTs = () => { try { return +localStorage.getItem('bridge-lobby-cleared') || 0; } catch (e) { return 0; } };
  function addL(m, quiet) {
    if (!m || !m.id || !m.text) return;
    const L = st.lchat || (st.lchat = []);
    if ((+m.ts || 0) <= lclearTs()) return;   // cleared on this device: older messages do not come back from the others
    if (L.some(x => x.id === m.id)) return;
    L.push({ id: String(m.id).slice(0, 40), from: String(m.from || 'Player').slice(0, 20), text: String(m.text).slice(0, 200), ts: +m.ts || Date.now(), p: cleanProf(m.p), ...(m.bot ? { bot: 1 } : {}) });
    if (!m.bot) { noteRating(m.from, L[L.length - 1].p); noteSeen(m.from, L[L.length - 1].p); }
    L.sort((a, b) => a.ts - b.ts); if (L.length > 100) L.splice(0, L.length - 100);
    try { localStorage.setItem('bridge-lobby-chat', JSON.stringify(L.slice(-50))); } catch (e) {}
    if (!quiet) { if (m.from !== (myName() || 'Player') && ui.overlay !== 'lchat') st.lunread = (st.lunread || 0) + 1; renderL(); }
  }
  function lsend(text) {
    text = String(text || '').trim(); if (!text) return;
    if (!navigator.onLine) { flash(T('You are offline'), 1500); return; }
    const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), from: myName() || 'Player', text: text.slice(0, 200), ts: Date.now(), p: prof() };
    addL(m);
    for (const c of (st.mesh || new Map()).values()) if (c.open) { try { c.send({ t: 'lchat', m }); } catch (e) {} }
  }
  // the lobby's robot answers you when nobody else is here: its line stays on this device (the others never see it)
  function lbot(text, name) { addL({ id: 'bot' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), from: String(name || T('Robot')).slice(0, 20), text: String(text || '').slice(0, 200), ts: Date.now(), bot: 1 }); }
  // the other players in the lobby now (their app answered lately on an open lobby line)
  function lobbyOthers() {
    const me = nameKey(myName() || ''), lines = st.mesh || new Map(); let n = 0;
    for (const k in (st.present || {})) { const p = st.present[k], c = lines.get(ROOM(p.k)); if (k !== me && Date.now() - p.ts < 3 * 60e3 && (!c || c.open)) n++; }
    return n;
  }
  // the lobby chat with your private messages in it (another colour, only you and the other player see them)
  function lchatHtml() {
    const me = myName() || "Player", L = (st.lchat || []).map(m => ({ ...m, pub: true }));
    for (const c of Object.values(st.dms || {})) for (const m of c.list) L.push({ from: m.from, to: m.me ? c.name : me, text: m.text, ts: m.ts, me: m.me, ok: m.ok, id: m.id });
    L.sort((a, b) => a.ts - b.ts);
    return L.length ? L.slice(-80).map(m => m.pub && m.bot ? `<div class="cm bot"><b>${esc(m.from)}</b> ${esc(m.text)}</div>` : m.pub
      ? `<div class="cm${m.from === me ? " me" : ""}"><b class="pname" data-who="${esc(m.from)}">${esc(m.from)}</b> ${esc(m.text)}</div>`
      : `<div class="cm pm${m.me ? " me" : ""}" data-pm="${esc(m.me ? m.to : m.from)}" title="${T("Reply privately")}">🔒 <b>${esc(m.me ? T("to {0}", m.to) : m.from)}</b> ${esc(m.text)}${m.me && m.id ? (m.ok ? " ✓" : " ⏳") : ""}</div>`).join("")
      : `<div class="muted">${T("No messages yet — say hello!")}</div>`;
  }
  /* ---- the small online database (Firebase Realtime Database, used through its web address only): names with
     their PIN, who logged in each day and who is online. Without it (DB_URL empty) the lobby works as before and
     names are only checked against the players in the lobby. ---- */
  // test lobbies (?ns=…, and this computer's test server) keep their data apart under test/<name>/
  const DB_URL = 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app' + (NS ? '/test/' + NS.toLowerCase() : '');
  const fbKey = n => encodeURIComponent(encodeURIComponent(nameKey(n)).replace(/\./g, '%2E'));
  const today = () => new Date().toISOString().slice(0, 10);
  /* every device signs in to the database with a hidden guest account (Firebase anonymous sign-in, no password).
     The database rules then let each player change only their own name, online line and results, and nobody can
     read the PINs: a session (sess/<account>) is accepted only with the right PIN, and it decides what you may write. */
  const API_KEY = 'AIzaSyDNugZ1tf4rXu7lDYzyZg9v1V3is7xz_Mc';
  const Auth = {
    tok: null, exp: 0, uid: null, p: null,
    async token(force) {
      if (!force && this.tok && Date.now() < this.exp - 60e3) return this.tok;
      return this.p || (this.p = this.fresh().finally(() => { this.p = null; }));
    },
    async fresh() {
      let rt = null; try { rt = localStorage.getItem('bridge-auth-rt'); } catch (e) {}
      const keep = (tok, ref, uid, sec) => { this.tok = tok; this.exp = Date.now() + (+sec || 3600) * 1000; if (this.uid !== uid) st.sess = null; this.uid = uid; try { localStorage.setItem('bridge-auth-rt', ref); } catch (e) {} return tok; };
      if (rt) {   // the same account as before (a new one only when it was cleaned up after 30 days unused)
        try {
          const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(rt) });
          if (r.ok) { const d = await r.json(); return keep(d.id_token, d.refresh_token, d.user_id, d.expires_in); }
        } catch (e) {}
      }
      const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
      if (!r.ok) throw new Error('auth ' + r.status);
      const d = await r.json(); return keep(d.idToken, d.refreshToken, d.localId, d.expiresIn);
    },
  };
  // the name as the database rules see it (the key of users/…, online/…)
  const ruleKey = n => decodeURIComponent(fbKey(n));
  async function dbReq(path, opt, retry) {
    const [p, q] = path.split('?'); let tok = null; try { tok = await Auth.token(retry); } catch (e) {}
    const r = await fetch(DB_URL + '/' + p + '.json' + (q || tok ? '?' : '') + (q || '') + (tok ? (q ? '&' : '') + 'auth=' + tok : ''), opt);
    if (r.status === 401 && !retry && tok && Date.now() > Auth.exp - 300e3) return dbReq(path, opt, true);   // an old token: once more with a new one
    if (!r.ok) throw new Error('db ' + r.status);
    return r.json();
  }
  // where this player is now (the online list): at an online table, at the robots (watching them is not playing; a finished board on the screen is still at the table), or in the lobby
  const whereNow = () => st.on ? 'table' : G && G.ct ? 'ct' : G && !G.watch && (G.phase === 'bid' || G.phase === 'play' || G.phase === 'done') ? (G.champ ? 'champ' : 'robots') : 'lobby';
  const Cloud = {
    get on() { return !!DB_URL && navigator.onLine; },
    get: path => dbReq(path),
    put: (path, v) => dbReq(path, { method: 'PUT', body: JSON.stringify(v) }),
    patch: (path, v) => dbReq(path, { method: 'PATCH', body: JSON.stringify(v) }),
    // this device's database account (the hidden guest sign-in)
    async uid() { try { await Auth.token(); } catch (e) {} return Auth.uid; },
    // this device's database sign-in (the robots' Worker checks the administrator with it)
    async idToken() { try { await Auth.token(); } catch (e) {} return Auth.tok || ''; },
    uidNow: () => Auth.uid,
    /* live changes under a path (Firebase streaming): cb() after each change, so the app reads at once instead of waiting
       for its next poll. Reconnects by itself (a new sign-in when the old one ran out); live() says whether it is open. */
    listen(path, cb) {
      let es = null, closed = false, ok = 0;
      const go = async force => {
        if (closed) return; let tok = ''; try { tok = await Auth.token(force); } catch (e) {}
        if (closed || typeof EventSource === 'undefined') return;
        try { es && es.close(); } catch (e) {}
        es = new EventSource(DB_URL + '/' + path + '.json' + (tok ? '?auth=' + tok : ''));
        const again = f => { ok = 0; try { es.close(); } catch (e) {} if (!closed) setTimeout(() => go(f), 3000); };
        const hit = () => { ok = Date.now(); try { cb(); } catch (e) {} };
        es.addEventListener('put', hit); es.addEventListener('patch', hit);
        es.addEventListener('keep-alive', () => { ok = Date.now(); });
        es.addEventListener('auth_revoked', () => again(true)); es.addEventListener('cancel', () => again(true));
        es.onopen = () => { ok = Date.now(); };
        es.onerror = () => { ok = 0; if (es.readyState === 2) again(false); };
      };
      go(false);
      return { close() { closed = true; ok = 0; try { es && es.close(); } catch (e) {} }, live: () => !!ok && Date.now() - ok < 75e3 };
    },
    // is the name registered? (only the name can be read, never the PIN)
    async exists(name) { return (await Cloud.get('users/' + fbKey(name) + '/name')) != null; },
    claim: (name, pin) => Cloud.put('users/' + fbKey(name), { name: String(name).slice(0, 20), pin, ts: Date.now() }),
    /* sign this device in as the player: the rules accept the session only when the PIN is right. Returns true or false.
       (With the database rules from before the sessions, the PIN is still compared here.) */
    async session(name, pin) {
      const k = ruleKey(name);
      try { await Auth.token(); } catch (e) {}
      if (st.sess === Auth.uid + ':' + k + ':' + pin) return true;
      try { await Cloud.put('sess/' + Auth.uid, { k, pin, ts: Date.now() }); st.sess = Auth.uid + ':' + k + ':' + pin; return true; }
      catch (e) {
        if (!/db 40[13]/.test(e.message)) throw e;
        try { const u = await Cloud.get('users/' + fbKey(name)); if (u && u.pin) { const ok = u.pin === pin; if (ok) st.sess = Auth.uid + ':' + k + ':' + pin; return ok; } } catch (x) {}
        return false;
      }
    },
    // this device says it is here (every minute): in the lobby or at a table; the first time each day it also logs in
    async beat() {
      const name = myName(), bs = v => { st.beatSt = { at: Date.now(), s: v }; };   // how the last try went (shown small under Open tables)
      if (st.out || !Cloud.on || !name || !SET.pinH) { bs(st.out ? 'out' : !Cloud.on ? 'offline' : !name ? 'noname' : 'nopin'); return; }
      const w = whereNow(); st.beatW = w; st.beatAt = Date.now();
      try {
        // a name no longer in the database was removed by the administrator: this device signs out (it used to take
        // the name again, for names chosen before the database existed; they are all in it now)
        if (!(await Cloud.exists(name))) { bs('noname-db'); if (typeof nameRemoved === 'function' && !st.on) nameRemoved(name); return; }
        if (!(await Cloud.session(name, SET.pinH))) {
          if (st.claimed) { bs('session'); st.sess = null; return; }   // was signed in already: a passing error, not a wrong PIN (tried again next time)
          { SET.pinH = null; Store.saveSettings(SET); save(); ui.gateErr = T('This name is registered with another PIN. If it is yours, enter your PIN.'); showGate(); return; }
        }
        st.claimed = true;
        // taken out of the lobby by the administrator (online/<name>/kick): stay out until the player comes back
        try { const kk = await Cloud.get('online/' + fbKey(name) + '/kick'); if (kk && kk > kickSeen()) { setKickSeen(kk); kickedOut(); return; } } catch (e) {}
        const pc = w === 'robots' && typeof pracList === 'function' && pracList().length ? 1 : 0;   // practising conventions
        const ti = w === 'robots' ? tableInfo() : null;
        await Cloud.put('online/' + fbKey(name), { name, ts: Date.now(), at: w, p: prof(), pc, rs: st.slot ? st.slot.k + (st.slot.peer.destroyed ? 'x' : st.slot.peer.disconnected ? 'd' : st.slot.peer.open ? 'o' : '?') : '',   // this phone's address and whether the connection service still has it (report)
          ...(ti ? { tbi: { k: ti.k || 0, ...(ti.k ? {} : { e: String(st.slotErr || (st.claiming ? 'claiming' : 'none')).slice(0, 24) }), pub: ti.pub ? 1 : 0, ph: ti.phase || '', b: ti.board || 0, ct: ti.ct || null, n: ti.names || {} } } : {}), ...(pc ? { pcl: pracList().join(',') } : {}), ...(st.jlog && Date.now() - st.jlog.t < 864e5 ? { jl: st.jlog } : {}), ...(st.jin && Date.now() - st.jin.t < 864e5 ? { ji: st.jin } : {}), ...(w === 'table' ? { tb: { n: Object.values(st.names || {}).filter(Boolean).map(v => String(v).slice(0, 20)).sort().join(', ').slice(0, 90), pv: st.priv ? 1 : 0, ...(st.host && st.slot && st.slot.k ? { k: st.slot.k, c: Object.values(st.names || {}).filter(Boolean).length } : {}) } } : {}) });
        bs('ok');
        if (st.cloudFail) { st.cloudFail = 0; render(); }
        if (st.loggedDay !== today()) { await Cloud.put('logins/' + today() + '/' + fbKey(name), { name, ts: Date.now(), ...(await ipTag()), ...(SET.act && SET.act.d === today() ? { a: actOut() } : {}) }); st.loggedDay = today(); st.prSent = ''; }
        if (!st.leAt || Date.now() - st.leAt > 5 * 60e3) { st.leAt = Date.now(); Cloud.put('logins/' + today() + '/' + fbKey(name) + '/le', st.leAt).catch(() => {}); }
        // the conventions being practised now: kept with the day's login, which only the administrator can read
        { const pr = w === 'robots' && typeof pracList === 'function' ? pracList().join(',') : ''; if (pr !== (st.prSent || '')) { await Cloud.put('logins/' + today() + '/' + fbKey(name) + '/pr', pr || null); st.prSent = pr; } }
        supCheck();   // a new message for you (the administrator: from a player)
        pruneKnown();
        const [on, users, logins] = await Promise.all([Cloud.get('online'), isAdmin() ? Cloud.get('users').catch(() => null) : null, isAdmin() ? Cloud.get('logins/' + today()).catch(() => null) : null]);   // the number of players and the logins: the administrator only
        st.cloud = { on: Object.values(on || {}).filter(x => x && Date.now() - x.ts < 3 * 60e3), users: users ? Object.keys(users).length : null, names: users ? Object.values(users).filter(u => u && u.name).map(u => String(u.name).slice(0, 20)) : null, logins: logins ? new Set(Object.values(logins).map(x => (x && x.ip) || 'n:' + nameKey(x && x.name))).size : null };   // one per internet address
        for (const x of Object.values(on || {})) if (x && x.name && x.p && Date.now() - x.ts < 7 * 864e5) noteSeen(x.name, cleanProf(x.p, true));
        renderL();
      } catch (e) { bs('err ' + String(e && e.message || e).slice(0, 40)); st.cloudFail = (st.cloudFail || 0) + 1; if (st.cloudFail === 2) render(); }   // the database cannot be reached (a blocker, or no connection): the home page says so
    },
  };
  /* ---- the database line: some networks (often mobile data) block the direct line between two phones. The phone
     that wants to sit then sends the table's messages through the database instead: rl/<room>/<line>/a (guest → host)
     and b (host → guest), each message a JSON string (the database would change arrays and empty values); the reader
     deletes what it has read. The guest rings the host's address as before, with the line's name (metadata rl), so the
     host knows where to listen; nothing is checked while no one needs it. ---- */
  function fbLine(room, id, side) {   // side 'a': this phone is the guest (writes a, reads b); 'b': the host
    const base = 'rl/' + room + '/' + id, out = side, inn = side === 'a' ? 'b' : 'a', hs = {}, seen = new Set();
    let es = null, closed = false, q = Promise.resolve(), idle = null;
    const emit = (ev, x) => (hs[ev] || []).slice().forEach(f => { try { f(x); } catch (e) { console.error(e); } });
    const one = (k, v) => {
      if (closed || !v || seen.has(k)) return; seen.add(k);
      dbReq(base + '/' + inn + '/' + k, { method: 'DELETE' }).catch(() => {});
      let d; try { d = JSON.parse(v.s); } catch (e) { return; }
      L.got = Date.now();
      if (d && d.t === '__x') { end(false); return; }
      emit('data', d);
    };
    const got = (path, data) => {
      const ks = String(path || '/').split('/').filter(Boolean);
      if (!ks.length) { if (data && typeof data === 'object') Object.keys(data).sort().forEach(k => one(k, data[k])); return; }
      if (ks.length === 1) { if (data && typeof data === 'object' && !('s' in data)) Object.keys(data).sort().forEach(k => one(k, data[k])); else one(ks[0], data); }
    };
    async function listen(force) {
      if (closed) return;
      let tok = ''; try { tok = await Auth.token(force); } catch (e) {}
      if (closed) return;
      try { es && es.close(); } catch (e) {}
      es = new EventSource(DB_URL + '/' + base + '/' + inn + '.json' + (tok ? '?auth=' + tok : ''));
      const again = f => { try { es.close(); } catch (e) {} if (!closed) setTimeout(() => listen(f), 2000); };
      es.addEventListener('put', e => { try { const m = JSON.parse(e.data); got(m.path, m.data); } catch (x) {} });
      es.addEventListener('patch', e => { try { const m = JSON.parse(e.data); for (const k in m.data || {}) got((m.path === '/' ? '' : m.path) + '/' + k, m.data[k]); } catch (x) {} });
      es.addEventListener('auth_revoked', () => again(true));
      es.addEventListener('cancel', () => again(true));
      es.onerror = () => { if (es.readyState === 2) again(false); };
    }
    function end(tell) {
      if (closed) return;
      if (tell) L.send({ t: '__x' });
      closed = true; L.open = false; clearTimeout(idle);
      try { es && es.close(); } catch (e) {}
      if (tell) q.then(() => setTimeout(() => dbReq(base, { method: 'DELETE' }).catch(() => {}), 20000));
      emit('close');
    }
    const L = { peer: 'fb-' + id, metadata: {}, open: false, fb: true, got: 0,
      on(ev, f) { (hs[ev] || (hs[ev] = [])).push(f); return L; },
      send(d) { if (closed && !(d && d.t === '__x')) return; const s = JSON.stringify(d); q = q.then(() => dbReq(base + '/' + out, { method: 'POST', body: JSON.stringify({ s }) })).catch(() => {}); },
      close() { end(true); },
      start() { listen(false); L.open = true; setTimeout(() => emit('open'), 0); return L; },
      // the host's side closes itself when the guest never uses it (they found the direct line after all)
      idleClose(ms) { idle = setTimeout(() => { if (!L.got && !closed) { closed = true; L.open = false; try { es && es.close(); } catch (e) {} } }, ms); return L; },
    };
    return L;
  }
  /* today's logins are counted once per internet address (several names from the same place count once), and the
     administrator sees which countries they come from. The address and its country come from country.is; only the
     country and a short one-way code of the address are stored, never the address itself. */
  // asked once per page; the first visit also uses the country to open in its language
  let whereP = null;
  function where() {
    if (!whereP) whereP = (async () => {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 5000);
      return await (await fetch('https://api.country.is/', { signal: ctl.signal })).json();
    })().catch(() => ({}));
    return whereP;
  }
  const country = async () => { const c = (await where()).country; return /^[A-Z]{2}$/.test(c || '') ? c : null; };
  async function ipTag() {
    try {
      const { ip, country } = await where();
      if (!ip) return {};
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bridge-ip:' + ip));
      return { ip: [...new Uint8Array(h)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join(''), c: /^[A-Z]{2}$/.test(country || '') ? country : null };
    } catch (e) { return {}; }
  }
  /* a player asks for a convention the robots do not know yet: kept under istek/<player>/<id> (only the
     administrator can read the list); the requests are then added to the robots by hand */
  async function convAsk(ad, acik, ornek) {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) throw new Error('offline');
    if (!(await Cloud.session(name, SET.pinH))) throw new Error('signin');
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await Cloud.put('istek/' + fbKey(name) + '/' + id, { ad: String(ad).slice(0, 40), acik: String(acik).slice(0, 1000), ornek: String(ornek || '').slice(0, 300), kim: name, ts: Date.now() });
    // the automatic thank-you in the player's messages (by 'auto' with cv: shown in the reader's own language, with the name)
    try {
      const k = fbKey(name), now = Date.now();
      await Cloud.put('destek/' + k + '/n', String(name).slice(0, 20));
      await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'auto', cv: 1, t: String(ad).slice(0, 40), ts: now });
      await Cloud.put('destek/' + k + '/pr', now + 1);
    } catch (e) {}
  }
  /* a player asks for a club of their own: the request is a message in their thread with the administrator
     (destek/<player>/m, kl: { n name, f federation, c town, o note }), with an automatic thank-you (kl: 1). One open
     request at a time: until the administrator answers it (his message with kd, the club opened) or 14 days pass.
     The club is opened by the super admin in the clubs program, from the request. */
  async function clubAsk(r) {
    const k = await supMine(), name = myName(), now = Date.now();
    const kl = { n: String(r.n || '').trim().slice(0, 40), f: ['nbf', 'tbf'].includes(r.f) ? r.f : 'other', c: String(r.c || '').trim().slice(0, 40), o: String(r.o || '').trim().slice(0, 300) };
    if (!kl.n) throw new Error('name');
    const th = await Cloud.get('destek/' + k).catch(() => null) || {};
    const m = Object.values(th.m || {}).filter(x => x && x.ts).sort((a, b) => a.ts - b.ts);
    const lastAsk = [...m].reverse().find(x => x.by === 'p' && x.kl && typeof x.kl === 'object');
    if (lastAsk && now - lastAsk.ts < 14 * 864e5 && !m.some(x => x.ts > lastAsk.ts && x.by === 'a')) throw new Error('pending');
    try {   // a club of that name already in Clubs
      const list = await Cloud.get('gate/clubList') || {}, low = kl.n.toLocaleLowerCase();
      if (Object.values(list).some(x => x && String(x.n || '').toLocaleLowerCase() === low)) throw new Error('exists');
    } catch (e) { if (e.message === 'exists') throw e; }
    const fed = { nbf: 'NBF', tbf: 'TBF', other: '—' }[kl.f];
    const t = '🏛️ ' + kl.n + (kl.c ? ' · ' + kl.c : '') + ' · ' + fed + (kl.o ? '\n' + kl.o : '');
    await Cloud.put('destek/' + k + '/n', String(name).slice(0, 20));
    await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'p', t, kl, ts: now });
    await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'auto', kl: 1, t: kl.n, ts: now + 1 });
    if (typeof pushSend === 'function') pushSend('admin', 'club', kl.n);
    await Cloud.put('destek/' + k + '/pr', now + 2);
    st.supNew = 0;
  }
  async function convRequests() {
    if (!Cloud.on || !isAdmin()) return [];
    const all = await Cloud.get('istek') || {}, out = [];
    for (const [k, list] of Object.entries(all)) for (const [id, r] of Object.entries(list || {})) if (r && r.ad) out.push({ ...r, path: k + '/' + id });
    return out.sort((a, b) => b.ts - a.ts);
  }
  const convDone = path => Cloud.put('istek/' + path, null);
  /* a robot's card that gave away tricks (double dummy), sent after the board: roboterr/<player>/<board> with the
     deal, the auction, the play and the mistakes [trick, seat, card, better card, tricks lost]; only the
     administrator reads the list */
  // user: corrections the player made in the robots' place (kept beside the double-dummy check of the same board)
  async function roboErr(e, list, user) {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) return;
    if (!(await Cloud.session(name, SET.pinH))) return;
    await Cloud.put('roboterr/' + fbKey(name) + '/' + String(e.id).replace(/[.#$\[\]\/]/g, '_') + (user ? '_u' : ''), { ...(user ? { u: 1 } : {}), kim: name, ts: Date.now(), b: e.board, me: e.seat, sys: SET.sys || '',
      c: [e.c.level, e.c.strain, e.c.dbl || 0, e.c.decl], d: e.deal, a: e.auc || [], p: e.pl, er: list.slice(0, 20).map(x => [x.t, x.s, x.c, x.b, x.lost]) });
  }
  /* the championship: champ/<round>/<board>/<player> = that player's result (from South), written once; anyone signed
     in reads the whole championship to rank it */
  async function champGet() { if (!Cloud.on) return null; return (await Cloud.get('champ')) || {}; }
  async function champPut(r, b, x) {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) throw new Error('offline');
    if (!(await Cloud.session(name, SET.pinH))) throw new Error('signin');
    const ip = await ipTag();
    await Cloud.put('champ/' + r + '/' + b + '/' + fbKey(name), { n: String(name).slice(0, 20), ts: Date.now(), ...(ip.ip ? { ip: ip.ip } : {}), ...x });
  }
  // a bidding lesson from the robot tables of a board (kept with the robot mistakes; only the administrator reads them)
  async function roboBid(id, i, deal, board, x) {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) return;
    if (!(await Cloud.session(name, SET.pinH))) return;
    await Cloud.put('roboterr/' + fbKey(name) + '/' + String(id).replace(/[.#$\[\]\/]/g, '_') + '_b' + i, { kind: 'bid', bk: x.kind, kim: name, ts: Date.now(), b: board, me: 2, sys: SET.sys || '',
      c: [x.c.level, x.c.strain, x.c.dbl || 0, x.c.decl], d: deal, a: x.auc, p: 0, er: [[0, -2, 0, 0, x.loss]], ddT: x.tr, best: [x.best.l, x.best.s, x.best.d], ...(x.rv ? { rv: x.rv } : {}) });
  }
  // a note from the player on a board (what the robot did wrong): kept with the board like a mistake, without a card
  async function roboNote(e, text) {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) throw new Error('offline');
    if (!(await Cloud.session(name, SET.pinH))) throw new Error('signin');
    await Cloud.put('roboterr/' + fbKey(name) + '/' + String(e.id).replace(/[.#$\[\]\/]/g, '_') + '_n' + Date.now().toString(36), { not: String(text).slice(0, 500), kim: name, ts: Date.now(), b: e.board, me: e.seat, sys: SET.sys || '',
      c: e.c ? [e.c.level, e.c.strain, e.c.dbl || 0, e.c.decl] : [0, 4, 0, 0], d: e.deal, a: e.auc || [], p: e.pl && e.pl.length ? e.pl : 0, er: [[0, -1, 0, 0, 0]] });
  }
  async function roboErrs() {
    if (!Cloud.on || !isAdmin()) return [];
    const all = await Cloud.get('roboterr') || {}, out = [];
    for (const [k, list] of Object.entries(all)) for (const [id, r] of Object.entries(list || {})) if (r && r.er) out.push({ ...r, path: k + '/' + id });
    return out.sort((a, b) => b.ts - a.ts);
  }
  const roboErrDone = path => Cloud.put('roboterr/' + path, null);
  // fixed: the record stays (the learning report still counts it) but leaves the list of mistakes
  const roboErrFixed = (path, on) => Cloud.patch('roboterr/' + path, { ok: on === false ? null : Date.now() });
  // the administrator's visitor statistics: every day's logins (once per internet address in each period), by country
  /* what was played today (for the administrator's statistics, to see how the site is used): boards with robots, at
     online tables and in tournaments, practice boards, the conventions that came up and how often the player's calls
     were right. Kept on this device for the day and sent with the day's login (logins/<day>/<player>/a). */
  function noteBoard(x) {
    const d = today();
    if (!SET.act || SET.act.d !== d) SET.act = { d, b: 0, r: 0, o: 0, t: 0, p: 0, ok: 0, n: 0, cv: {} };
    const a = SET.act; a.b++; a[x.mode] = (a[x.mode] || 0) + 1;
    if (x.cv && x.cv.length) { a.p++; x.cv.forEach(k => { a.cv[k] = (a.cv[k] || 0) + 1; }); }
    a.ok += x.ok || 0; a.n += x.n || 0;
    Store.saveSettings(SET);
    clearTimeout(st.actT); st.actT = setTimeout(actPush, 4000);
  }
  const actOut = () => { const a = SET.act; return { b: a.b, r: a.r, o: a.o, t: a.t, p: a.p, ok: a.ok, n: a.n, cv: { ...a.cv } }; };
  async function actPush() {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH || !SET.act || SET.act.d !== today()) return;
    try { if (await Cloud.session(name, SET.pinH)) await Cloud.put('logins/' + today() + '/' + fbKey(name) + '/a', actOut()); } catch (e) {}
  }
  // who is on the site now and what they are doing (the online list, fresh in the last three minutes)
  async function onlineNow() {
    if (!Cloud.on || !isAdmin()) return [];
    const [on, lg] = await Promise.all([Cloud.get('online'), Cloud.get('logins/' + today()).catch(() => null)]), now = Date.now();
    const L = Object.entries(on || {}).filter(([, x]) => x && x.name && now - x.ts < 180e3)
      .map(([k, x]) => ({ name: x.name, at: x.at || 'lobby', pr: x.at === 'robots' && lg && lg[k] && lg[k].pr || '', sys: x.p && x.p.cardV === 1 && x.p.sys || '' }));
    // and those the lobby sees directly (as in the players list): a player without a PIN, or on an older version
    const me = nameKey(myName());
    for (const n of [...knownNames(), ...(st.tables || []).filter(listed).flatMap(t => [t.host, ...Object.values(t.names || {})])]) if (n && nameKey(n) !== me && !['robot', 'player'].includes(nameKey(n)) && !L.some(x => nameKey(x.name) === nameKey(n))) {
      const w = whereIs(n), p = profOf(n);
      L.push({ name: n, at: !w || w.lobby ? 'lobby' : w.online ? 'table' : 'robots', pr: '', sys: p && p.sys || '', direct: 1 });
    }
    return L;
  }
  /* writing to the administrator: one private thread per player, destek/<player> = { n: name, m: { id: { by, t, ts } },
     pr: when the player last read it, ar: when the administrator last read it }. by: 'p' the player, 'a' the
     administrator, 'auto' the automatic thank-you. Only the player and the administrator can read the thread. */
  const supId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  async function supMine() {
    const name = myName(); if (!Cloud.on || !name || !SET.pinH) throw new Error('offline');
    if (!(await Cloud.session(name, SET.pinH))) throw new Error('signin');
    return fbKey(name);
  }
  /* a long message goes in parts of at most 1000 characters (the database takes 1000 a message), cut at a line or a
     space; the parts follow each other in the conversation */
  function supParts(txt) {
    let t = String(txt); const out = [];
    while (t.length > 1000) { let c = t.lastIndexOf('\n', 1000); if (c < 600) c = t.lastIndexOf(' ', 1000); if (c < 600) c = 1000; out.push(t.slice(0, c).trimEnd()); t = t.slice(c).replace(/^[ \n]+/, ''); }
    if (t || !out.length) out.push(t);
    return out;
  }
  async function supSend(txt, kind) {
    const k = await supMine(), name = myName(), now = Date.now();
    const th = await Cloud.get('destek/' + k).catch(() => null) || {};
    const last = Object.values(th.m || {}).sort((a, b) => a.ts - b.ts).pop();
    await Cloud.put('destek/' + k + '/n', String(name).slice(0, 20));
    { const P = supParts(txt); for (let i = 0; i < P.length; i++) await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'p', t: P[i], ts: now - P.length + 1 + i }); }
    // the automatic thank-you, once for each new question (not after every line of a message sent in parts)
    // (a message about the Claude system, from its article: the thank-you says so, in the reader's own language)
    if (!last || last.by !== 'p' || kind === 'claude') await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'auto', t: kind === 'claude' ? 'claude' : '', ts: now + 1 });
    if (typeof pushSend === 'function') pushSend('admin', 'msg', name);   // the administrator's phone, even with the app closed
    await Cloud.put('destek/' + k + '/pr', now + 1);
    st.supNew = 0;
  }
  // a thread: the player's own, or (the administrator) any player's
  async function supThread(k) {
    if (k && !isAdmin()) return null;
    const key = k || await supMine(), th = await Cloud.get('destek/' + key) || {};
    return { k: key, n: th.n || '', pr: th.pr || 0, ar: th.ar || 0, m: Object.entries(th.m || {}).filter(([, x]) => x && x.ts).map(([id, x]) => ({ ...x, id })).sort((a, b) => a.ts - b.ts) };
  }
  // marks the thread read: the player's own, or (the administrator) a player's
  async function supRead(k) {
    try {
      if (k && isAdmin()) await Cloud.put('destek/' + k + '/ar', Date.now());
      else if (!k) await Cloud.put('destek/' + await supMine() + '/pr', Date.now());
    } catch (e) {}
    st.supChk = 0; supCheck();
  }
  async function supReply(k, txt, n) {
    if (!isAdmin()) return;
    if (n) try { await Cloud.put('destek/' + k + '/n', String(n).slice(0, 20)); } catch (e) {}   // a conversation the administrator starts: the player's name on it
    { const P = supParts(txt), now = Date.now(); for (let i = 0; i < P.length; i++) await Cloud.put('destek/' + k + '/m/' + supId(), { by: 'a', t: P[i], ts: now + i }); }
    await Cloud.put('destek/' + k + '/ar', Date.now());
    if (typeof pushSend === 'function') pushSend(k, 'reply');   // the player's phone, even with the app closed
  }
  /* the administrator deletes a club request (a test, or one not wanted): the request and its automatic thank-you go;
     a thread with nothing else in it goes too */
  async function clubAskDelete(k, id) {
    if (!isAdmin() || !k || !id) return false;
    const th = await Cloud.get('destek/' + k) || {}, m = th.m || {}, ask = m[id];
    const del = [id, ...Object.entries(m).filter(([, x]) => x && x.by === 'auto' && x.kl === 1 && ask && x.ts > ask.ts && x.ts - ask.ts < 5000).map(([i]) => i)];
    if (Object.keys(m).every(i => del.includes(i))) await Cloud.put('destek/' + k, null);
    else for (const i of del) await Cloud.put('destek/' + k + '/m/' + i, null);
    st.supChk = 0; supCheck();
    return true;
  }
  // the administrator deletes a conversation (the player's thread with every message)
  async function supDelete(k) {
    if (!isAdmin() || !k) return false;
    await Cloud.put('destek/' + k, null);
    st.supChk = 0; supCheck();
    return true;
  }
  // the administrator's inbox: every thread, the newest first, with whether the player wrote since it was last read
  async function supInbox() {
    if (!Cloud.on || !isAdmin()) return [];
    const all = await Cloud.get('destek') || {};
    return Object.entries(all).map(([k, th]) => {
      const m = Object.entries(th.m || {}).filter(([, x]) => x && x.ts).map(([id, x]) => ({ ...x, id })).sort((a, b) => a.ts - b.ts), last = m[m.length - 1];
      // a club request not answered yet (no message from the administrator after it)
      const ask = [...m].reverse().find(x => x.by === 'p' && x.kl && typeof x.kl === 'object'), kl = ask && !m.some(x => x.ts > ask.ts && x.by === 'a') ? { ...ask.kl, ts: ask.ts, id: ask.id } : null;
      return { k, n: th.n || decodeURIComponent(k), last, kl, unread: m.some(x => x.by === 'p' && x.ts > (th.ar || 0)) };
    }).filter(x => x.last).sort((a, b) => b.last.ts - a.last.ts);
  }
  /* new messages (looked at on arrival and every two minutes): for the administrator the threads with a player's
     message not read yet, for a player the administrator's answers not read yet. The home page shows a notice. */
  async function supCheck() {
    if (!Cloud.on || !myName() || !SET.pinH || Date.now() - (st.supChk || 0) < 50e3) return;
    st.supChk = Date.now();
    try {
      let n = 0;
      if (isAdmin()) {
        const box = await supInbox(); n = box.filter(x => x.unread).length;
        // club requests waiting for the administrator: a notice (and a phone notification with the app in the background) for each new one
        const kr = box.filter(x => x.kl).map(x => ({ k: x.k, n: x.n, kl: x.kl })).sort((a, b) => b.kl.ts - a.kl.ts);
        const seen = +SET.klSeen || 0, fresh = kr.filter(x => x.kl.ts > seen);
        if (fresh.length) {
          const txt = '🏛️ ' + T('New club request') + ': ' + fresh.map(x => x.kl.n + ' (' + x.n + ')').join(', ');
          if (typeof flash === 'function') flash(txt, 6000);
          SET.klSeen = Math.max(...fresh.map(x => x.kl.ts)); try { Store.saveSettings(SET); } catch (e) {}
        }
        if (JSON.stringify(kr) !== JSON.stringify(st.klReq || [])) { st.klReq = kr; if (typeof render === 'function') render(); }
      }
      else { const th = await supThread(); n = th.m.filter(x => x.by === 'a' && x.ts > th.pr).length; }
      if (n > (st.supNew || 0) && typeof flash === 'function') flash('✉️ ' + (isAdmin() ? T('{0} new messages from players', n) : T('The administrator answered you')), 5000);   // seen on any screen, not only the home page
      if (n !== (st.supNew || 0)) { st.supNew = n; if (typeof render === 'function') render(); }
      if (isAdmin()) { const seen = +SET.cvSeen || 0, c = (await convRequests()).filter(r => (r.ts || 0) > seen).length; if (c > (st.cvNew || 0) && typeof flash === 'function') flash('📥 ' + T('{0} new convention requests', c), 5000); if (c !== (st.cvNew || 0)) { st.cvNew = c; if (typeof render === 'function') render(); } }
    } catch (e) {}
  }
  /* the administrator's list of every registered name (when it was made, when it last signed in, on how many days),
     and removing a name with everything kept for it: the name and PIN, the saved results and settings, the online
     line, the logins, the messages and the convention requests. The name is then free again. */
  const seg = k => encodeURIComponent(k);   // a key as stored, made safe for the address
  async function adminUsers() {
    if (!Cloud.on || !isAdmin()) return [];
    const [users, logins] = await Promise.all([Cloud.get('users'), Cloud.get('logins').catch(() => null)]);
    const last = {}, days = {}, hist = {};
    for (const [day, L] of Object.entries(logins || {})) for (const [k, x] of Object.entries(L || {})) { days[k] = (days[k] || 0) + 1; if (!last[k] || day > last[k]) last[k] = day; (hist[k] = hist[k] || []).push({ day, in: x && x.ts || 0, out: x && x.le || 0, a: x && x.a || null, pr: x && x.pr || '', c: x && /^[A-Z]{2}$/.test(x.c || '') ? x.c : '' }); }
    for (const k in hist) hist[k].sort((a, b) => b.day.localeCompare(a.day));
    return Object.entries(users || {}).filter(([, u]) => u && u.name).map(([k, u]) => ({ k, name: u.name, ts: u.ts || 0, last: last[k] || '', days: days[k] || 0, hist: hist[k] || [], me: k === ruleKey(myName()) }))
      .sort((a, b) => (b.last || '').localeCompare(a.last || '') || b.ts - a.ts);
  }
  // this player leaves (logs out): off the online list now, and no more beats from this page
  async function goOffline() {
    const name = myName(); st.out = true; if (!Cloud.on || !name) return;
    try { await Promise.race([Promise.all([Cloud.put('online/' + fbKey(name), null), Cloud.put('logins/' + today() + '/' + fbKey(name) + '/le', Date.now())]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  }
  // the administrator wipes a player's score history: the boards in the database, and a mark for the player's devices
  async function adminWipe(k) {
    if (!isAdmin()) return false;
    const u = await Cloud.get('users/' + seg(k)).catch(() => null); if (!u || !u.pin) return false;
    await Cloud.patch('data/' + seg(u.pin), { hist: [], wipe: Date.now() });
    return true;
  }
  // the administrator gives a player a new PIN (the player forgot it): the name stays; the PIN is typed by the
  // administrator on their own device and only its one-way code is stored
  async function adminSetPin(k, pinH) {
    if (!isAdmin() || !/^[0-9a-f]{32}$/.test(pinH || '')) return false;
    await Cloud.put('users/' + seg(k) + '/pin', pinH);
    return true;
  }
  async function adminDelete(k) {
    if (!isAdmin() || k === ruleKey(myName())) return false;
    const u = await Cloud.get('users/' + seg(k)).catch(() => null), logins = await Cloud.get('logins?shallow=true').catch(() => null) || {};
    const jobs = ['online/', 'destek/', 'istek/', 'roboterr/'].map(p => Cloud.put(p + seg(k), null).catch(() => {}));
    if (u && u.pin) jobs.push(Cloud.put('data/' + seg(u.pin), null).catch(() => {}));
    for (const day of Object.keys(logins)) jobs.push(Cloud.put('logins/' + day + '/' + seg(k), null).catch(() => {}));
    await Promise.all(jobs);
    await Cloud.put('users/' + seg(k), null);   // the name last: if anything above failed, it can be tried again
    if (u && u.name) { delete st.known[nameKey(u.name)]; try { localStorage.setItem('bridge-known', JSON.stringify(st.known)); } catch (e) {} }
    return true;
  }
  /* where visitors come from: each device once a day (players and guests alike) writes its source — a search engine,
     a social site, another site, or none (typed, a bookmark, the installed app); '+' marks a device's very first visit.
     Only the source is kept, never the page it came from. */
  const REF = (() => { try { return document.referrer || ''; } catch (e) { return ''; } })();
  const refSrc = r => {
    let h = ''; try { h = r ? new URL(r).hostname.toLowerCase() : ''; } catch (e) {}
    if (!h || h === location.hostname) return 'direct';
    const M = [['chatgpt', /(^|\.)(chatgpt\.com|openai\.com)$/], ['perplexity', /perplexity\.ai$/], ['claude', /(^|\.)claude\.ai$/], ['gemini', /gemini\.google\.com$/], ['copilot', /copilot\.microsoft\.com$/], ['google', /(^|\.)google\./], ['bing', /(^|\.)bing\.com$/], ['yandex', /(^|\.)yandex\./], ['duckduckgo', /duckduckgo\.com$/], ['yahoo', /yahoo\./], ['ecosia', /ecosia\.org$/],
      ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me)$/], ['instagram', /instagram\.com$/], ['x', /(^|\.)(t\.co|twitter\.com|x\.com)$/], ['whatsapp', /whatsapp\./], ['github', /github\.(com|io)$/], ['askim', /(^|\.)askimbk\.org$/]];
    for (const [k, re] of M) if (re.test(h)) return k;
    return 'other';
  };
  async function noteVisit() {
    if (!Cloud.on) return;
    const day = today(); let last = '', first = false;
    try { last = localStorage.getItem('bridge-visit-day') || ''; first = !localStorage.getItem('bridge-visit-first'); } catch (e) {}
    if (last === day) return;
    try {
      const uid = await Cloud.uid(); if (!uid) return;
      await Cloud.put('visits/' + day + '/' + uid, refSrc(REF) + (first ? '+' : ''));
      try { localStorage.setItem('bridge-visit-day', day); localStorage.setItem('bridge-visit-first', day); } catch (e) {}
    } catch (e) {}
  }
  setTimeout(noteVisit, 5000);
  // the administrator: the sources by period (visitors and first-time visitors)
  async function visitStats() {
    if (!Cloud.on || !isAdmin()) return null;
    const all = await Cloud.get('visits') || {}, now = Date.now(), out = {};
    for (const [p, days] of Object.entries({ day: 1, week: 7, month: 30, year: 365 })) {
      const from = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10), by = {};
      let total = 0, fresh = 0;
      for (const day in all) if (day >= from) for (const v of Object.values(all[day] || {})) {
        if (typeof v !== 'string') continue; const nw = v.endsWith('+'), k = v.replace('+', '');
        const b = by[k] || (by[k] = [0, 0]); b[0]++; if (nw) { b[1]++; fresh++; } total++;
      }
      out[p] = { total, fresh, by };
    }
    return out;
  }
  async function loginStats() {
    if (!Cloud.on || !isAdmin()) return null;
    const all = await Cloud.get('logins') || {}, now = Date.now(), out = {};
    const periods = { day: 1, week: 7, month: 30, year: 365 };
    for (const [p, days] of Object.entries(periods)) {
      const from = new Date(now - (days - 1) * 864e5).toISOString().slice(0, 10), seen = new Map();
      for (const day in all) if (day >= from) for (const x of Object.values(all[day] || {})) {
        if (!x) continue; const k = x.ip || 'n:' + nameKey(x.name);
        if (!seen.has(k) || (!seen.get(k) && x.c)) seen.set(k, x.c || seen.get(k) || '');
      }
      const by = {}; for (const c of seen.values()) by[c || '?'] = (by[c || '?'] || 0) + 1;
      // what was played in the period: totals, the conventions practised and each player's share
      const act = { b: 0, r: 0, o: 0, t: 0, p: 0, ok: 0, n: 0, cv: {}, pl: {} };
      for (const day in all) if (day >= from) for (const x of Object.values(all[day] || {})) {
        const a = x && x.a; if (!a) continue;
        const q = act.pl[x.name] || (act.pl[x.name] = { b: 0, p: 0, ok: 0, n: 0, cv: {} });
        for (const f of ['b', 'r', 'o', 't', 'p', 'ok', 'n']) act[f] += a[f] || 0;
        q.b += a.b || 0; q.p += a.p || 0; q.ok += a.ok || 0; q.n += a.n || 0;
        for (const [k, v] of Object.entries(a.cv || {})) { act.cv[k] = (act.cv[k] || 0) + v; q.cv[k] = (q.cv[k] || 0) + v; }
      }
      out[p] = { total: seen.size, by, act };
    }
    return out;
  }
  setInterval(() => Cloud.beat(), 60e3); setTimeout(() => Cloud.beat(), 3000);
  /* the online list follows the player at once: a change of place (sat down, left the table, a new board) is written
     within a few seconds, not at the next minute; and while the home page or the lobby is on the screen the list of the
     others is read again every 15 seconds (it used to be once a minute, so a player who had left still showed at a table) */
  setInterval(() => {
    if (document.hidden || st.out || st.beating) return;
    if (st.beatAt && whereNow() !== st.beatW) { st.beating = true; Promise.resolve(Cloud.beat()).finally(() => { st.beating = false; }); return; }
    if (st.cloud && Cloud.on && (document.body.classList.contains('athome') || (typeof lobbyOpen === 'function' && lobbyOpen())) && Date.now() - (st.onAt || 0) > 15e3) {
      st.onAt = Date.now();
      Cloud.get('online').then(on => { if (!st.cloud) return; st.cloud.on = Object.values(on || {}).filter(x => x && Date.now() - x.ts < 3 * 60e3); renderL(); }).catch(() => {});
    }
  }, 3000);
  /* the app goes to the background (another app, the screen locked): off the online list at once (it is written again
     as soon as the app is back); a player hosting an online table stays, the guests are still at that table */
  document.addEventListener('visibilitychange', () => {
    const name = myName(); if (!name || st.out) return;
    if (document.visibilityState === 'visible') { if (st.gone) { st.gone = false; Cloud.beat(); } return; }
    if (st.on || (G && G.ct) || !Cloud.on || !SET.pinH || !st.claimed) return;
    st.gone = true; st.beatW = null;
    try { fetch(DB_URL + '/online/' + fbKey(name) + '.json' + (Auth.tok ? '?auth=' + Auth.tok : ''), { method: 'DELETE', keepalive: true }); } catch (e) {}
  });
  // the app is closed (or reloaded): tell the lobby at once and take this player off the online list
  window.addEventListener('pagehide', () => {
    const name = myName(); if (!name) return;
    const msg = { t: 'gone', k: st.slot ? st.slot.k : 0, host: name };
    for (const c of (st.mesh || new Map()).values()) { try { if (c.open) c.send(msg); } catch (e) {} }
    if (Cloud.on && SET.pinH) { try { fetch(DB_URL + '/online/' + fbKey(name) + '.json' + (Auth.tok ? '?auth=' + Auth.tok : ''), { method: 'DELETE', keepalive: true }); } catch (e) {} }
  });
  /* the administrator takes a player out of the lobby: the player's app closes its lobby lines and leaves the online
     list, and stays out until the player taps "Back to the lobby" (or opens the app again) */
  const kickSeen = () => { try { return +localStorage.getItem('bridge-kick-seen') || 0; } catch (e) { return 0; } };
  const setKickSeen = v => { try { localStorage.setItem('bridge-kick-seen', String(v)); } catch (e) {} };
  function kickedOut() {
    if (st.out) return;
    st.out = true;
    const name = myName(), msg = { t: 'gone', k: st.slot ? st.slot.k : 0, host: name };
    for (const c of (st.mesh || new Map()).values()) { try { if (c.open) c.send(msg); c.close(); } catch (e) {} }
    st.mesh = new Map(); st.present = {}; st.tables = [];
    try { if (st.slot && st.slot.peer) st.slot.peer.destroy(); } catch (e) {}
    st.slot = null;
    if (Cloud.on && name) Cloud.put('online/' + fbKey(name), null).catch(() => {});
    renderL(); render();
    openOv('out', `<h2>${T('Out of the lobby')}</h2><div class="big">${T('The administrator took you out of the lobby.')}</div>
      <div class="muted">${T('You can go on playing with robots. To come back to the lobby, tap below.')}</div>
      <div class="row2"><button class="btn new" id="lobbyBack">${T('Back to the lobby')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
  }
  async function lobbyBack() {
    const name = myName();
    try { const kk = await Cloud.get('online/' + fbKey(name) + '/kick'); if (kk) setKickSeen(kk); } catch (e) {}
    st.out = false; keepSlot(); findTables(); Cloud.beat(); renderL();
  }
  function adminKick(name) {
    if (!isAdmin() || !name) return;
    meshSend({ t: 'akick', n: name, by: myName() });
    if (Cloud.on) Cloud.put('online/' + fbKey(name) + '/kick', Date.now()).catch(() => {});
    const k = nameKey(name); if (st.present) delete st.present[k];
    if (st.cloud && st.cloud.on) st.cloud.on = st.cloud.on.filter(x => nameKey(x.name) !== k);
    renderL();
  }
  // the real administrator: Servet, with the PIN checked
  const isAdmin = () => nameKey(myName()) === 'servet' && !!SET.pinH;
  const loginsToday = () => st.cloud && st.cloud.logins != null ? st.cloud.logins : Object.values(st.known).filter(x => x.day === today()).length + 1;
  /* everyone seen in the lobby lately (kept a week, for the offline list) and today (for the administrator's count) */
  st.known = (() => { try { return JSON.parse(localStorage.getItem('bridge-known') || '{}') || {}; } catch (e) { return {}; } })();
  function noteSeen(name, p) {
    if (!name || ['player', 'guest', 'robot'].includes(nameKey(name))) return;
    const k = nameKey(name), cur = st.known[k];
    if (cur && Date.now() - cur.ts < 60e3 && (!p || cur.p)) return;
    st.known[k] = { name: String(name).slice(0, 20), ts: Date.now(), day: today(), p: p || (cur && cur.p) || undefined };
    for (const x in st.known) if (Date.now() - st.known[x].ts > 7 * 864e5) delete st.known[x];
    try { localStorage.setItem('bridge-known', JSON.stringify(st.known)); } catch (e) {}
  }
  // names no longer registered (removed by the administrator) leave this device's list of players seen this week:
  // checked a few at a time, every ten minutes; those in the lobby right now are left alone
  async function pruneKnown() {
    if (!Cloud.on || Date.now() - (st.pruneAt || 0) < 600e3) return;
    st.pruneAt = Date.now();
    const here = new Set(knownNames().map(nameKey)); let changed = false, n = 0;
    for (const k of Object.keys(st.known)) {
      if (here.has(k) || n >= 25) continue; n++;
      try { if (!(await Cloud.exists(st.known[k].name))) { delete st.known[k]; changed = true; } } catch (e) { return; }
    }
    if (changed) { try { localStorage.setItem('bridge-known', JSON.stringify(st.known)); } catch (e) {} renderL(); }
  }
  /* the players beside the lobby chat: friends first, then those playing, those waiting in the lobby, and last the
     ones seen this week who are offline. Tap a name to write to that player privately in the chat. */
  // what a player in the lobby is doing: at a table, practising conventions, playing with robots, or waiting
  function statusOf(n) {
    const cloudOn = st.cloud && Cloud.on ? st.cloud.on : null;
    const w = whereIs(n), c = cloudOn && cloudOn.find(x => nameKey(x.name) === nameKey(n)), prac = c && c.pc;
    if (c && c.at === 'champ') return { s: 'play', at: '🏆 ' + T('in the championship') };
    if (w && !w.lobby) return { s: 'play', at: w.online ? T("At {0}'s table", w.host) : prac ? T('practising conventions') : T('playing with robots') };
    // at the robots, but their phone has no table address (it could not reach the connection service): nobody can sit there
    const shut = !!(c && c.at === 'robots' && c.tbi && !c.tbi.k);
    if (c && c.at !== 'lobby') return { s: 'play', shut, at: (c.at === 'table' || c.at === 'ct' ? T('at a table') : prac ? T('practising conventions') : T('playing with robots')) + (shut ? ' · ' + T('nobody can sit at their table now') : '') };
    return { s: 'lobby', at: T('waiting in the lobby') };
  }
  // since when each player has been waiting in the lobby without playing (as this app has seen it): after a quarter of
  // an hour with no board played today they show 💤 and how long they have waited
  const idleSince = new Map(), IDLE_MIN = 15;
  function idleMins(n, s) {
    const k = nameKey(n);
    if (s !== 'lobby') { idleSince.delete(k); return 0; }
    if (!idleSince.has(k)) idleSince.set(k, Date.now());
    const m = Math.floor((Date.now() - idleSince.get(k)) / 60000), p = profOf(n);
    return m >= IDLE_MIN && !(p && p.n > 0) ? m : 0;
  }
  function lobbyGroups() {
    const me = nameKey(myName()), here = new Map(knownNames().map(n => [nameKey(n), n]));
    const cloudOn = st.cloud && Cloud.on ? st.cloud.on : null;
    if (cloudOn) for (const x of cloudOn) if (nameKey(x.name) !== me && !here.has(nameKey(x.name))) here.set(nameKey(x.name), x.name);
    // a player whose table is listed under the open tables is here too (playing), even if nothing else has heard from them lately
    for (const t of (st.tables || []).filter(listed)) for (const n of [t.host, ...Object.values(t.names || {})]) if (n && nameKey(n) !== me && !['robot', 'player'].includes(nameKey(n)) && !here.has(nameKey(n))) here.set(nameKey(n), n);
    const status = statusOf;
    const fr = (typeof friends === 'function' ? friends() : []);
    const off = new Map(), reg = st.cloud && Cloud.on && st.cloud.names;   // the administrator: every registered name
    if (reg) { for (const n of reg) if (nameKey(n) !== me && !here.has(nameKey(n))) off.set(nameKey(n), n); }
    else {
      for (const k in st.known) if (k !== me && !here.has(k)) off.set(k, st.known[k].name);
      for (const f of fr) if (nameKey(f) !== me && !here.has(nameKey(f))) off.set(nameKey(f), f);
    }
    const G_ = { friends: [], play: [], lobby: [], off: [] };
    for (const [k, n] of here) { const s = status(n), idle = idleMins(n, s.s); if (idle) s.at = T('waiting {0} min without playing', idle); (fr.some(f => nameKey(f) === k) ? G_.friends : s.s === 'play' ? G_.play : G_.lobby).push({ n, ...s, idle }); }
    if (SET.showOff) for (const [k, n] of off) (fr.some(f => nameKey(f) === k) ? G_.friends : G_.off).push({ n, s: 'off' });
    for (const g in G_) G_[g].sort((a, b) => a.n.localeCompare(b.n));
    G_.nOff = reg ? off.size : null;
    return G_;
  }
  function playersHtml() {
    const g = lobbyGroups(), all = [...g.friends, ...g.play, ...g.lobby, ...g.off];
    const nOn = 1 + all.filter(x => x.s !== 'off').length, nPlay = all.filter(x => x.s === 'play').length + (G && G.phase !== 'idle' ? 1 : 0);
    const nOff = g.nOff != null ? g.nOff : all.filter(x => x.s === 'off').length;
    const row = x => `<div class="lp st-${x.s}"><button class="lpn" data-pm="${esc(x.n)}" title="${T('Private message')}"><i class="dot"></i><span>${(p => p && p.av ? p.av + ' ' : '')(profOf(x.n))}<span class="${typeof champMark === 'function' && champMark(x.n) ? 'champgold' : ''}">${esc(x.n)}${typeof champMark === 'function' ? champMark(x.n) : ''}</span>${typeof rankOf === 'function' ? ' ' + rankOf(profOf(x.n), x.n) : ''}${x.idle ? ` <span title="${T('waiting {0} min without playing', x.idle)}">💤</span>` : ''}${st.dmUnread[nameKey(x.n)] ? ` <b class="badge">${st.dmUnread[nameKey(x.n)]}</b>` : ''}</span>${x.at ? `<small>${esc(x.at)}</small>` : ''}</button>`
      + `<button class="lpi" data-who="${esc(x.n)}" title="${T('Player card')}">ⓘ</button>${st.host && x.s === 'lobby' ? `<button class="lpi" data-tblinv="${esc(x.n)}" title="${T('Invite to my table')}">＋</button>` : ''}</div>`;
    const sec = (title, L) => L.length ? `<div class="lph">${title}</div>${L.map(row).join('')}` : '';
    const admin = isAdmin() ? `<div class="ladmin" data-stats="1" title="${T('Visitor statistics')}">👑 ${T('Logins today')}: <b>${loginsToday()}</b></div>` : '';
    return `<div class="lcount"><span title="${T('Online')}">🟢 ${nOn}</span><span title="${T('Playing')}">🎮 ${nPlay}</span><span title="${T('Offline')}">⚪ ${nOff}</span></div>${admin}
      ${sec('★ ' + T('Friends'), g.friends)}${sec('🎮 ' + T('Playing'), g.play)}${sec('🟢 ' + T('In the lobby'), g.lobby)}${sec('⚪ ' + T('Offline'), g.off)}
      ${all.length ? '' : `<div class="muted">${T('Nobody else is in the lobby right now.')}</div>`}`;
  }
  /* is this name free? Taken when someone else in the lobby uses it now, or (with the database) when it belongs to
     someone with another PIN. Returns 'ok', 'new' (free, not yet registered), 'taken' or 'pin' (yours, wrong PIN) */
  async function checkName(name, pinH) {
    const k = nameKey(name);
    // with the database the PIN decides (the same player may sign in on a second device); without it, a name in use is refused
    if (!Cloud.on) return k !== nameKey(myName()) && knownNames().some(n => nameKey(n) === k) ? 'taken' : 'ok';
    try {
      if (!(await Cloud.exists(name))) { await Cloud.claim(name, pinH); await Cloud.session(name, pinH); return 'new'; }
      return (await Cloud.session(name, pinH)) ? 'ok' : 'pin';
    } catch (e) { return 'ok'; }
  }

  /* a new player takes a name (refused when it is taken, with free names suggested); a player who has one signs in
     with it and the PIN */
  async function nameFree(name) {
    const k = nameKey(name);
    if (k !== nameKey(myName()) && knownNames().some(n => nameKey(n) === k)) return false;
    if (!Cloud.on) return true;
    try { return !(await Cloud.exists(name)); } catch (e) { return true; }
  }
  async function register(name, pinH) {
    if (!(await nameFree(name))) return 'taken';
    if (Cloud.on) { try { await Cloud.claim(name, pinH); await Cloud.session(name, pinH); } catch (e) {} }
    return 'ok';
  }
  async function login(name, pinH) {
    if (!Cloud.on) return 'offline';
    try { await Auth.token(); } catch (e) { return 'offline'; }   // the device could not sign in to the database: not a wrong PIN
    try { if (!(await Cloud.exists(name))) return 'nouser'; return (await Cloud.session(name, pinH)) ? 'ok' : 'pin'; } catch (e) { return 'offline'; }
  }
  // free names close to the one asked for (Servet2, Servet_NO, Servet35 …)
  async function suggestNames(name) {
    const base = String(name).trim().slice(0, 16), ctry = SET.ctry || '', out = [];
    const tries = [base + '2', base + '3', ctry ? base + '_' + ctry : null, base + (10 + Math.floor(Math.random() * 89)), base + '.' + (new Date().getFullYear() % 100)].filter(Boolean);
    for (const t of tries) { if (out.length >= 3) break; if (await nameFree(t)) out.push(t.slice(0, 20)); }
    return out;
  }

  /* your results on every device: kept in the database under a key made from your name and PIN (only someone who
     knows both can find them). Boards from both sides are merged; your settings come along to a new device. */
  const SYNC_KEYS = ['sys', 'conv', 'cardV', 'cardTs', 'lvl', 'ctry', 'cline', 'four', 'felt', 'back', 'theme', 'big', 'mode', 'opp', 'speed', 'expl', 'auto', 'alert', 'sfx', 'style', 'pracN', 'pracS', 'pracHint', 'pz', 'bo'];
  let syncing = null, syncT = null;
  async function cloudSync() {
    if (!Cloud.on || !SET.pinH || syncing) return syncing;
    syncing = (async () => {
      const path = 'data/' + SET.pinH;
      let remote = null; try { if (!(await Cloud.session(myName(), SET.pinH))) return; remote = await Cloud.get(path); } catch (e) { return; }
      // the administrator wiped this player's score history: the boards from before it go here too
      if (remote && remote.wipe && remote.wipe > (SET.wipeSeen || 0)) { HIST = HIST.filter(h => (h.ts || 0) > remote.wipe); SET.wipeSeen = remote.wipe; Store.saveSettings(SET); save(); render(); }
      let rh = remote && Array.isArray(remote.hist) ? remote.hist.filter(Boolean) : [];
      // boards from before the season stay out (kept aside on this device); the database is written again without them
      const rOld = typeof oldSeason === 'function' ? rh.filter(oldSeason) : [];
      if (rOld.length) { seasonArchive(rOld); rh = rh.filter(h => !oldSeason(h)); }
      const map = new Map(rh.map(r => [r.id, r])); let localNew = rOld.length > 0;
      for (const l of HIST) { const r = map.get(l.id); if (!r) { map.set(l.id, l); localNew = true; continue; } const m = { ...r, ...l }; if (l.imp == null && r.imp != null) { m.imp = r.imp; m.mp = r.mp; } map.set(l.id, m); if (l.imp != null && r.imp == null) localNew = true; }
      const merged = [...map.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
      const gotNew = merged.length > HIST.length;
      if (gotNew) { HIST = merged; BOARD = Math.max(BOARD, ...HIST.map(h => h.board || 0)); }
      // the robots' chart, the same on every device: the boards of both kept (one copy of each)
      let robotNew = false;
      if (typeof RHIST !== 'undefined') {
        const rr = remote && Array.isArray(remote.robot) ? remote.robot.filter(Boolean) : [], rm = new Map(rr.map(r => [r.id, r]));
        for (const l of RHIST) { const r = rm.get(l.id); if (!r || (l.dd && l.dd.norm != null && !(r.dd && r.dd.norm != null))) { rm.set(l.id, { ...r, ...l }); robotNew = true; } }
        const before = RHIST.length; RHIST = [...rm.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-300);
        if (RHIST.length !== before) { saveRH(); render(); }
      }
      // settings: a device that has not had them yet takes them from the database
      if (remote && remote.set && !SET.cloudSet) { for (const k of SYNC_KEYS) if (remote.set[k] !== undefined) SET[k] = remote.set[k]; SET.cloudSet = 1; if (typeof applyLang === 'function') applyLang(); }
      if (gotNew || (remote && remote.set && SET.cloudSet === 1)) { SET.cloudSet = 2; Store.saveSettings(SET); save(); render(); }
      // the convention card: the newer one wins (made on another device: taken; made here: sent)
      const rs = remote && remote.set, rt = (rs && rs.cardTs) || 0;
      if (rt > (SET.cardTs || 0)) { SET.sys = rs.sys; SET.conv = (typeof convFix === 'function' ? convFix : x => x)({ ...E.ALL_ON, ...(rs.conv || {}) }); SET.cardV = rs.cardV; SET.cardTs = rt; SET.practice = ''; if (typeof bwkMine === 'function') bwkMine(); if (typeof cardSeen === 'function') cardSeen(); Store.saveSettings(SET); save(); render(); }
      // Bridge Online: how far into the day's deals this player has come, the furthest of the devices (never a deal twice)
      const rbo = rs && rs.bo, dnow = new Date().toISOString().slice(0, 10), boOut = !!(SET.bo && SET.bo.d === dnow && !(rbo && rbo.d === dnow && rbo.n >= SET.bo.n));
      if (rbo && rbo.d === dnow && !(SET.bo && SET.bo.d === dnow && SET.bo.n >= rbo.n)) { SET.bo = { d: rbo.d, n: +rbo.n || 0 }; Store.saveSettings(SET); save(); }
      if (localNew || robotNew || !remote || (SET.cardTs || 0) > rt || boOut) {
        const set = {}; for (const k of SYNC_KEYS) if (SET[k] !== undefined) set[k] = SET[k];
        try { await Cloud.put(path, { v: 1, updated: Date.now(), name: myName(), hist: merged.slice(-400).map(Store.compact), set, robot: (typeof RHIST !== 'undefined' ? RHIST : []).slice(-200).map(e => ({ id: e.id, ts: e.ts, board: e.board, seat: e.seat, c: e.c || null, tricks: e.tricks ?? null, dd: e.dd || null, normC: e.normC || null, fieldList: e.fieldList || null })) }); } catch (e) {}
        SET.cloudSet = 2;
      }
      if (typeof cardReset === 'function' && cardReset()) cloudSyncSoon();   // the one-time new card, once the database's card is known (and then sent)
    })().finally(() => { syncing = null; });
    return syncing;
  }
  const cloudSyncSoon = () => { clearTimeout(syncT); syncT = setTimeout(cloudSync, 4000); };
  setTimeout(() => cloudSync(), 6000);

  const lobbyCount = () => 1 + [...(st.mesh || new Map()).values()].filter(c => c.open).length;
  // redraw what shows lobby things: the home page, the chat window (phones) and the tournament set-up
  const renderL = () => { if (typeof renderDock === 'function') renderDock(); if (G && G.phase === 'idle') render(); if (ui.overlay === 'lchat') showLChat(); if (ui.overlay === 'tsetup') showTourSetup(ui.tsetId); };
  // clear the lobby chat on this device
  function lclear() { st.lchat = []; st.lunread = 0; st.dms = {}; saveDms(); try { localStorage.removeItem('bridge-lobby-chat'); localStorage.setItem('bridge-lobby-cleared', String(Date.now())); } catch (e) {} renderL(); }
  try { (JSON.parse(localStorage.getItem('bridge-lobby-chat') || '[]') || []).forEach(m => addL(m, true)); } catch (e) {}
  /* ---- "seat me at a table": ask the best table that still has a robot for a seat ---- */
  function quickJoin() {
    if (!navigator.onLine) { flash(T('You are offline'), 1500); return; }
    const L = (st.tables || []).filter(t => listed(t) && !t.priv && !t.tplay && Object.keys(t.names || {}).length < 4);
    if (!L.length) { flash(T('No table has a free seat right now.'), 2500); if (!st.finding) findTables(); return; }
    // tables already online with friends first (more people to play with), then players alone
    L.sort((a, b) => (b.online - a.online) || (Object.keys(b.names || {}).length - Object.keys(a.names || {}).length) || a.k - b.k);
    const t = L[0], name = myName() || 'Guest';
    st.offer = t; st.want = 'any'; st.msg = '';
    flash(T('Asked {0} for a seat…', t.host), 2000);
    join('room-' + t.k, name, 'any');
  }
  // watch the most interesting table: an online table with the most people at it, already playing
  function quickWatch() {
    if (!navigator.onLine) { flash(T('You are offline'), 1500); return; }
    if (st.on) { flash(T('Leave the table you are at first'), 2000); return; }
    // online tables and players at a board (a tournament board first: the organiser's own table before the others)
    const playing = t => t.phase === 'play' || t.phase === 'bid';
    const L = (st.tables || []).filter(t => !t.priv && !t.busy && (t.online || (playing(t) && (t.pub || t.solo || t.tplay))));
    if (!L.length) { flash(T('No table to watch right now.'), 2500); if (!st.finding) findTables(); return; }
    const people = t => Object.keys(t.names || {}).length - (t.away || []).length;
    // a tournament you have finished first (you may watch it), one you have not played last (its player would turn you away)
    const tourRank = t => { const id = (t.tplay && t.tplay.id) || (t.tour && t.tour.id), tr = id && st.tours[id]; if (!tr) return 0; const mine = (st.tres[id] || {})[devId()]; return mine && Object.keys(mine.ns || {}).length >= tr.n ? 1 : -1; };
    L.sort((a, b) => tourRank(b) - tourRank(a) || people(b) - people(a) || (playing(b) - playing(a)) || (b.watchers || 0) - (a.watchers || 0));
    const t = L[0];
    st.offer = t; st.want = 'watch'; st.msg = '';
    flash('👁 ' + T("{0}'s table", t.host), 2000);
    join('room-' + t.k, myName() || 'Guest', 'watch');
  }
  // this player's own table goes online: they become its host (requests are accepted one by one)
  function becomeHost() {
    if (st.host || !st.slot) return !!st.host;
    const ms = typeof U === 'function' ? U() : SET.seat;   // the seat you play now (in a tournament, the seat you chose there)
    // the robots keep the names they had at this player's table (until a person takes their seat)
    let bots = {}; try { if (typeof seatName === 'function') for (const q of [0, 1, 2, 3]) if (q !== ms) bots[q] = seatName(q); } catch (e) {}
    st.botNames = bots;
    Object.assign(st, { peer: st.slot.peer, on: true, host: true, guest: false, me: 'host', code: 'room-' + st.slot.k, seats: { [ms]: 'host' }, names: { [ms]: myName() || 'Host' }, msg: '' });
    wakeOn(); ping(); st.score = { ns: 0, ew: 0, n: 0 }; st.asks = {}; st.profs = { [ms]: prof() }; st.watch = new Map();
    // a player alone on the home page (no board on the table) whose open table someone sat at: the first board is dealt
    // by itself (seatPlayer), the newcomer does not wait for a host who may not be looking
    st.autoGo = !G || G.phase === 'idle';
    if (!G || G.phase === 'idle') { clearTimeout(timer); G = lobbyG(); }
    save(); return true;
  }

  /* ---- host ---- */
  // the table owner opens an empty waiting room on purpose (with the host code)
  async function host(priv, silent) {
    st.priv = !!priv; st.invited = [];
    st.msg = 'Opening the table…'; if (silent) flash(T('Opening the table…'), 2000); else panel();
    try {
      for (let i = 0; i < 3 && !st.slot; i++) { await claimSlot(); if (!st.slot && i < 2) await new Promise(r => setTimeout(r, 1500)); }
      if (!st.slot) throw new Error('Could not reach the connection service. Try again in a moment.');
      becomeHost(); st.autoGo = !!st.teach;   // a teacher's table: the first deal starts as soon as the student sits
      // the table starts as an empty waiting room: no cards until everyone is seated and the host presses Start
      clearTimeout(timer); G = lobbyG(); save();
    } catch (e) { st.msg = e.message; if (silent) flash(T(e.message), 3500); }
    if (!silent) panel(); render(); tick();
  }
  // the host removes a player: a robot takes the seat and that player cannot come back to this table
  function kick(s) {
    if (!st.host) return; const id = st.seats[s]; if (!id || id === 'host') return;
    const who = st.names[s] || SEAT[s], c = st.conns.get(id), tok = (st.toks || {})[s];
    if (tok) (st.banned || (st.banned = [])).push(tok);
    st.conns.delete(id); delete st.seats[s]; delete st.names[s]; if (st.toks) delete st.toks[s];
    if (st.away && st.away[s]) { clearTimeout(st.away[s].t); delete st.away[s]; }
    if (c) { try { c.send({ t: 'kick' }); } catch (e) {} setTimeout(() => { try { c.close(); } catch (e) {} }, 500); }
    addChat(null, who + ' was removed from the table; a robot plays ' + SEAT[s]);
    broadcast(); panelRefresh(); render(); tick();
  }
  // a seated guest moves to another empty seat while the table waits for Start
  // a voice message: the guest's goes to the host, the host's to every seated guest
  function voice(a, mt) {
    if (!st.on || typeof a !== 'string' || a.length >= 280000) return false;
    if (st.guest) { send({ t: 'vo', a, mt }); return true; }
    const n = myTableName(); let k = 0;
    for (const [id, c] of st.conns) if (c.open && (!st.watch || !st.watch.has(id))) { try { c.send({ t: 'vo', a, mt, n }); k++; } catch (e) {} }
    return k > 0;
  }
  function sit(s) { if (st.guest) { send({ t: 'sit', s }); flash(T("Asked the host to move you to {0}", SEAT[s]), 2000); } }
  /* seat a player: back is the seat a returning player gets back, otherwise a free seat is chosen
     (the partner's or an opponent's seat as they asked, or any free one) */
  // names are unique at a table: "Servet", "SERVET" and "Sérvet" count as the same name
  const nameKey = n => String(n || '').trim().toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/\s+/g, '');
  function nameTaken(n, except) {
    const k = nameKey(n || 'Guest');
    const names = st.host ? st.names : { [SET.seat]: myName() || 'Player' };   // before going online, only the player is at the table
    const watching = [...(st.watch || new Map()).values()].map(w => w.name);
    const used = Object.keys(names).filter(s => +s !== except).map(s => names[s]).concat(Object.values(st.pending || {}).map(p => p.d.name), watching);
    return used.some(u => nameKey(u) === k);
  }
  function seatPlayer(conn, d, back) {
    everAdd(d.tok);
    const hs = SET.seat, away = st.away || (st.away = {}), toks = st.toks || (st.toks = {});
    if (back != null) { const old = st.conns.get(st.seats[back]); st.conns.delete(st.seats[back]); if (old && old !== conn) { try { old.close(); } catch (e) {} } }
    const free = [0, 1, 2, 3].filter(s => !st.seats[s]);
    const pref = (d.want === 'partner' || (st.teach && d.want !== 'watch') ? [(hs + 2) % 4] : d.want === 'opp' ? [(hs + 1) % 4, (hs + 3) % 4] : []).filter(s => free.includes(s));
    const assigned = st.invSeat && st.invSeat[nameKey(d.name)];   // a tournament table seats each player where the organiser put them
    const s = back != null ? back : assigned != null && free.includes(assigned) ? assigned : pref.length ? pref[0] : free[0];
    if (s == null) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
    if (back != null && away[s]) { clearTimeout(away[s].t); delete away[s]; }
    if (d.tok) { for (const k in toks) if (toks[k] === d.tok) delete toks[k]; toks[s] = d.tok; }
    st.seats[s] = conn.peer; st.names[s] = String(d.name || 'Guest').slice(0, 20); st.conns.set(conn.peer, conn);
    (st.profs || (st.profs = {}))[s] = cleanProf(d.prof, true);
    // the card this player bids (whatever the card's age): what their robot partner plays
    (st.psys || (st.psys = {}))[s] = d.prof && typeof d.prof.sys === 'string' ? { sys: d.prof.sys.slice(0, 12), conv: d.prof.conv && typeof d.prof.conv === 'object' ? Object.fromEntries(E.CONVS.map(c => [c.k, !!d.prof.conv[c.k]])) : null } : null;
    // the newcomer's side bids their own card from now on (their robot partner too): at once if the board is still being bid
    if (G && (G.phase === 'bid' || G.phase === 'lobby') && typeof sideCards === 'function') G.cards = sideCards();
    // a new player arriving in the middle of a board: the robot finishes this board, they play from the next one
    const mid = back == null && G && (G.phase === 'bid' || G.phase === 'play') && !G.tour && !G.champ && !st.tour;
    if (mid) (st.later || (st.later = {}))[s] = G.id; else if (st.later) delete st.later[s];
    conn.send({ t: 'welcome', seat: s, id: conn.peer, code: st.code, chat: st.chat.slice(-50) });
    addChat(null, st.names[s] + (back != null ? ' is back' : ' joined as ' + SEAT[s] + (mid ? ' — a robot finishes this board, they play from the next one' : '')));
    ping();
    broadcast(); panelRefresh(); render(); tick();
    if (st.autoGo && G && G.phase === 'lobby' && !st.tour) setTimeout(() => {
      if (!st.autoGo || !st.host || !G || G.phase !== 'lobby' || st.tour || typeof newBoard !== 'function') return;
      st.autoGo = false; addChat(null, (st.names[SET.seat] || 'Host') + ' started the game'); newBoard();
    }, 3000);
  }
  // the host answers a join request
  function accept(id) {
    setTimeout(reqRefresh, 50);
    const p = st.pending && st.pending[id]; if (!p) return; delete st.pending[id];
    if (nameTaken(p.d.name)) { try { p.conn.send({ t: 'nametaken' }); } catch (e) {} setTimeout(() => { try { p.conn.close(); } catch (e) {} }, 500); panelRefresh(); render(); return; }
    if (!p.conn.open) { panelRefresh(); render(); return; }
    if (p.d.want === 'watch') { if (!st.host) becomeHost(); if (st.host) addWatcher(p.conn, p.d); return; }   // a player alone with robots can be watched too
    becomeHost();   // the first accepted player turns this table into an online table
    seatPlayer(p.conn, p.d, null);
  }
  // a spectator: sees all four hands, cannot bid or play, can chat
  // the devices that have been at this player's table (sat or watched): only they may watch a board played alone
  function everAdd(tok) {
    if (!tok) return; let L = []; try { L = JSON.parse(localStorage.getItem('bridge-ever-toks') || '[]') || []; } catch (e) {}
    if (!L.includes(tok)) { L.push(tok); try { localStorage.setItem('bridge-ever-toks', JSON.stringify(L.slice(-200))); } catch (e) {} }
  }
  const everHas = tok => { try { return !!tok && (JSON.parse(localStorage.getItem('bridge-ever-toks') || '[]') || []).includes(tok); } catch (e) { return false; } };
  function addWatcher(conn, d) {
    everAdd(d.tok);
    const name = String(d.name || 'Guest').slice(0, 20);
    (st.watch || (st.watch = new Map())).set(conn.peer, { conn, name });
    if (d.tok) { const w = st.watchToks || (st.watchToks = []); if (!w.includes(d.tok)) w.push(d.tok); }
    try { conn.send({ t: 'welcome', seat: SET.seat, watch: true, id: conn.peer, code: st.code, chat: st.chat.slice(-50) }); } catch (e) {}
    addChat(null, name + ' is watching 👁');
    ping(); broadcast(); panelRefresh(); render();
  }
  // requests answered on this device, remembered for 30 minutes by name: 'no' (declined) or 'later' (window closed)
  function reqMute(name, kind) {
    let m = {}; try { m = JSON.parse(localStorage.getItem('bridge-req-mute') || '{}') || {}; } catch (e) {}
    const now = Date.now(); for (const k in m) if (now - m[k].ts > 30 * 60e3) delete m[k];
    const k = nameKey(name || 'Guest');
    if (kind) { m[k] = { kind, ts: now }; try { localStorage.setItem('bridge-req-mute', JSON.stringify(m)); } catch (e) {} }
    return m[k] ? m[k].kind : null;
  }
  // close the request window without answering: the request waits in the Online panel and does not pop up again
  function reqLater(id) {
    const p = st.pending && st.pending[id]; if (p) { p.quiet = true; reqMute(p.d.rq ? "rq:" + p.d.rq : p.d.name, 'later'); }
    if (ui.overlay === 'req') closeOv(); showReq(); panelRefresh();
  }
  function decline(id) {
    setTimeout(reqRefresh, 50);
    const p = st.pending && st.pending[id]; if (!p) return; delete st.pending[id];
    reqMute(p.d.rq ? "rq:" + p.d.rq : p.d.name, 'no');
    try { p.conn.send({ t: 'declined' }); } catch (e) {} setTimeout(() => { try { p.conn.close(); } catch (e) {} }, 500);
    panelRefresh(); render();
  }
  /* a join request opens its own window (with a sound), so it is not missed during play; when it is answered
     the next one, if any, is shown */
  function showReq() {
    if (G && G.champ && (G.phase === 'bid' || G.phase === 'play')) { for (const id of Object.keys(st.pending || {})) decline(id); return; }
    const pend = Object.entries(st.pending || {}).filter(([, p]) => !p.quiet);
    if (!pend.length) { if (ui.overlay === 'req') closeOv(); return; }
    if (ui.overlay && ui.overlay !== 'req' && ui.overlay !== 'net' && ui.overlay !== 'lchat') { flash(String(pend[0][1].d.name || 'Guest').slice(0, 20) + ' — ' + T('Asking to join'), 3000); return; }
    const [id, p] = pend[0], name = esc(String(p.d.name || 'Guest').slice(0, 20));
    const what = p.d.want === 'watch' ? T('wants to watch your table') : T('wants to join your table');
    openOv('req', `<h2>🔔 ${name}</h2><div class="big">${what}${p.d.want === 'opp' ? ' ' + T('(opponent)') : p.d.want === 'partner' ? ' ' + T('(partner)') : ''}</div>
      ${p.d.prof && profTxt(p.d.prof) ? `<div class="muted">${esc(profTxt(p.d.prof))}</div>` : ''}
      ${pend.length > 1 ? `<div class="muted">+${pend.length - 1} ${T('more waiting')}</div>` : ''}
      <div class="row2"><button class="btn new" data-accept="${esc(id)}">${T('Accept')}</button><button class="btn" data-decline="${esc(id)}">${T('Decline')}</button></div>
      <div class="row2"><button class="btn" data-reqlater="${esc(id)}">✕ ${T('Close — answer later')}</button></div>`);
  }
  const reqRefresh = () => { if (ui.overlay === 'req') showReq(); else panelRefresh(); };
  /* invitations to your table: sent along the lobby lines to a player by name; they join with one tap and sit
     down without waiting (this is the way into a private table) */
  // seat: where the invited player sits (your partner's seat when you play together)
  function inviteToTable(name, seat) {
    if (!st.host || !st.slot) { flash(T('Open an online table first'), 2000); return; }
    const inv = st.invited || (st.invited = []); if (!inv.includes(nameKey(name))) inv.push(nameKey(name));
    if (seat != null) (st.invSeat || (st.invSeat = {}))[nameKey(name)] = seat;
    meshSend({ t: 'tblinv', k: st.slot.k, host: myName() || 'Host', to: name, priv: !!st.priv, partner: seat != null && seat === (SET.seat + 2) % 4 });
    flash(T('Invitation sent to {0}', name), 2000); render();
  }
  function gotTableInvite(d) {
    if (!d || nameKey(d.to) !== nameKey(myName() || '') || st.on) return;
    st.tinv = d; beep();
    openOv('tinv', `<h2>🔔 ${esc(d.host)}</h2><div class="big">${d.partner ? '🤝 ' + T('wants to play with you as partners') : T('invites you to their table')}</div>
      <div class="row2"><button class="btn new" id="tinvYes">${T('Join')}</button><button class="btn" id="oClose">${T('Not now')}</button></div>`);
  }
  function joinInvite() {
    const d = st.tinv; if (!d) return; st.tinv = null;
    st.offer = { k: d.k, host: d.host, names: {} }; st.want = 'any'; st.msg = '';
    join('room-' + d.k, myName() || 'Guest', 'any');
  }
  // the players seen in the lobby; with your table open, each can be invited with one tap
  function peopleHtml() {
    const names = knownNames();
    if (!names.length) return `<div class="muted">${T("Nobody else is in the lobby right now.")}</div>`;
    const sent = st.invited || [];
    const un = n => st.dmUnread[nameKey(n)] ? ` <span class="badge">${st.dmUnread[nameKey(n)]}</span>` : "";
    return `<div class="people">${names.map(n => `<div class="person"><b class="pname" data-who="${esc(n)}" title="${T('Player card')}">${esc(n)}</b><span class="pbtns"><button class="btn" data-dm="${esc(n)}" title="${T("Message")}">💬${un(n)}</button>${st.host ? (sent.includes(nameKey(n)) ? `<span class="muted">${T('invited')}</span>` : `<button class="btn gold" data-tblinv="${esc(n)}">${T('Invite to my table')}</button>`) : ''}</span></div>`).join('')}</div>
      ${st.host ? '' : `<div class="muted">${T('Open an online table to invite players to it.')}</div>`}`;
  }
  function onHostData(conn, d) {
    if (!d || !d.t) return;
    const seatOf = id => +Object.keys(st.seats).find(s => st.seats[s] === id);
    // a seated player asks to move to an empty seat: the host decides (between boards or in the waiting room)
    if (d.t === 'sit') {
      const from = seatOf(conn.peer), to = +d.s;
      if (Number.isNaN(from) || !(to >= 0 && to < 4) || st.seats[to] || !G || !(G.phase === 'lobby' || G.phase === 'done')) { try { conn.send({ t: 'movedeclined' }); } catch (e) {} return; }
      (st.moves || (st.moves = {}))[conn.peer] = { from, to };
      flash(T("{0} wants to move to {1}", st.names[from] || SEAT[from], SEAT[to]), 3000); panel(); render();
      return;
    }
    if (d.t === 'hello') {
      if (d.tok && +d.k > 0) (st.ks || (st.ks = {}))[d.tok] = +d.k;   // where this player's own table would open (for a hand-over)
      if (d.tok && (st.banned || []).includes(d.tok)) { conn.send({ t: 'kick' }); setTimeout(() => conn.close(), 500); return; }
      // spectators: a player alone with robots can be watched while at a board (they accept); a spectator who comes back is let in again at once
      // a board played with robots may be watched by anyone who asks (the player accepts or declines); a tournament
      // board only by someone who has been at this table before or has already played all the tournament's boards,
      // so nobody sees the deals before playing them
      const atBoard = G && (G.phase === 'bid' || G.phase === 'play' || G.phase === 'done'), tourId = G && G.tour && G.tour.table == null && G.tour.id;
      const playedAll = id => { const r = (st.tres[id] || {})[d.tok], t = st.tours[id]; return !!(r && t && Object.keys(r.ns || {}).length >= t.n); };
      if (d.want === 'watch' && !st.host && (!atBoard || (tourId && !everHas(d.tok) && !playedAll(tourId)))) { try { conn.send({ t: 'declined' }); } catch (e) {} return; }
      if (d.want === 'watch' && d.tok && (st.watchToks || []).includes(d.tok)) { addWatcher(conn, d); return; }
      const away = st.away || (st.away = {});
      // a player coming back after a dropped connection gets the seat that was kept for them
      // (recognised by the device token, even before this side has noticed the old connection died)
      const toks = st.toks || (st.toks = {});
      const byTok = d.tok ? Object.keys(toks).find(k => toks[k] === d.tok && st.seats[k] && st.seats[k] !== 'host') : null;
      const back = byTok != null ? +byTok : d.seat != null && away[d.seat] ? +d.seat : null;
      // a new player waits until the host accepts them
      if (back == null) {
        if (nameTaken(d.name)) { conn.send({ t: 'nametaken' }); setTimeout(() => conn.close(), 500); return; }
        // someone you invited sits down at once; a private table (🔒 in the lobby) takes no spectators, others ask the host
        // a tournament table always takes its own players back, at the seat the organiser gave them
        const inv = (st.invited || []).includes(nameKey(d.name)) || !!(st.tour && st.invSeat && st.invSeat[nameKey(d.name)] != null);
        if (inv && st.host && d.want !== 'watch') { st.invited = st.invited.filter(x => x !== nameKey(d.name)); seatPlayer(conn, d, null); return; }
        // a spectator asks too: the host (or the player at a tournament board) accepts or declines
        if (st.priv && st.host && !inv && d.want === 'watch') { try { conn.send({ t: 'declined' }); } catch (e) {} return; }
        // a request answered recently (also before a page refresh) is not asked again: declined stays declined,
        // "later" waits quietly in the Online panel
        // an open table: whoever comes sits down at once, nobody is asked (the first player can remove them with ✕)
        if (d.want === 'watch' && !st.priv && !(G && G.champ) && !(G && G.tour) && !st.tour && (st.host || !st.guest)) { if (!st.host) becomeHost(); if (st.host) { addWatcher(conn, d); return; } }
        if (d.want !== 'watch' && !(G && G.champ) && !(G && G.tour) && !st.tour && (st.host || !st.guest)) {
          if (!st.host) becomeHost();
          if (st.host) { seatPlayer(conn, d, null); flash(T('{0} sat down at your table (✕ by the name removes them)', String(d.name || 'Guest').slice(0, 20)), 4000); return; }
        }
        const mu = reqMute(d.rq ? "rq:" + d.rq : d.name);
        if (mu === 'no') { try { conn.send({ t: 'declined' }); } catch (e) {} setTimeout(() => { try { conn.close(); } catch (e) {} }, 500); return; }
        (st.pending || (st.pending = {}))[conn.peer] = { conn, d, quiet: mu === 'later' };
        conn.send({ t: 'wait' });
        conn.on('close', () => { if (st.pending && st.pending[conn.peer]) { delete st.pending[conn.peer]; reqRefresh(); render(); } });
        if (mu === 'later') { panelRefresh(); return; }
        showReq(); beep();
        return;
      }
      seatPlayer(conn, d, back);
      return;
    }
    // a spectator may only chat
    const wt = st.watch && st.watch.get(conn.peer);
    if (wt) { if (d.t === 'chat') addChat(wt.name + ' 👁', d.text); if (d.t === 'leave') { st.watch.delete(conn.peer); addChat(null, wt.name + ' stopped watching'); broadcast(); panelRefresh(); render(); } return; }
    const seat = seatOf(conn.peer); if (Number.isNaN(seat)) return;
    // a guest asks for a new deal during play, or for the table score to be reset: the host decides
    if (d.t === 'ndreq' || d.t === 'rsreq') { (st.asks || (st.asks = {}))[conn.peer] = { kind: d.t === 'ndreq' ? 'nd' : 'rs', seat }; flash((st.names[seat] || SEAT[seat]) + ' ' + T(d.t === 'ndreq' ? 'asks for a new deal' : 'asks to reset the table score'), 3000); panel(); render(); return; }
    const who = st.names[seat] || SEAT[seat];
    if (d.t === 'leave') { delete st.seats[seat]; delete st.names[seat]; if (st.toks) delete st.toks[seat]; if (st.away && st.away[seat]) { clearTimeout(st.away[seat].t); delete st.away[seat]; } st.conns.delete(conn.peer); addChat(null, who + ' left the table — a robot plays ' + SEAT[seat]); broadcast(); panelRefresh(); render(); tick(); return; }
    if (d.t === "chat") { addChat(who, d.text); return; }
    if (d.t === 'vo') { if (typeof d.a === 'string' && d.a.length < 280000 && typeof playVoice === 'function') playVoice(d.a, d.mt, who); return; }   // a voice message (a teacher's table)
    if (d.t === "undo") { requestUndo(conn.peer, who, seat); return; }   // the other side may say no
    if (d.t === "claim") {   // a guest's claim, for their side (the seat on lead if it is theirs, else their own seat: defenders claim too)
      const cs = owner(G.play.turn) === conn.peer ? G.play.turn : [0, 1, 2, 3].find(s => owner(s) === conn.peer);
      if (G.phase === "play" && !G.play.trick.length && cs != null) { const left = G.play.hands[G.play.turn].length, n = Number.isFinite(+d.n) ? Math.max(0, Math.min(+d.n, left)) : left; requestClaim(cs, n, who); } return; }
    if (d.t === "askreply") { const f = askP[d.id]; if (f && f.who.includes(conn.peer)) f.fin(!!d.ok); return; }
    if (d.t === "replay") { if (G.phase === "done") { addChat(null, who + " asked to replay this deal"); replayDeal(); } return; }
    if (d.t === "hint") { if (G.phase === "play" && owner(G.play.turn) === conn.peer && G.play.trick.length < 4) conn.send({ t: "hint", c: E.aiPlay(G.play, G.play.turn), id: G.id }); return; }
    if (d.t === "call" && G.phase === "bid" && owner(bidTurn()) === conn.peer) makeCall(bidTurn(), d.call, undefined, d.al ? String(d.al).slice(0, 120) : undefined);
    else if (d.t === 'card' && G.phase === 'play' && owner(G.play.turn) === conn.peer) playCard(G.play.turn, d.c);
    else if (d.t === 'next' && G.phase === 'done') nextDeal();
  }
  // a guest's connection dropped: a robot plays the seat at once, and the seat is kept for them for 10 minutes
  // (they get it back without asking when they return)
  function drop(conn) {
    const wt = st.watch && st.watch.get(conn.peer);
    if (wt && wt.conn === conn) { st.watch.delete(conn.peer); addChat(null, wt.name + ' stopped watching'); broadcast(); panelRefresh(); render(); return; }
    if (st.conns.get(conn.peer) !== conn) return;
    const s = Object.keys(st.seats).find(k => st.seats[k] === conn.peer);
    st.conns.delete(conn.peer);
    if (s == null || !st.host) return;
    const away = st.away || (st.away = {}), who = st.names[s] || SEAT[s];
    if (st.moves) delete st.moves[conn.peer];
    addChat(null, who + ' lost the connection — a robot plays ' + SEAT[s] + ' until they are back');
    away[s] = { t: setTimeout(() => {
      if (!away[s] || st.seats[s] !== conn.peer) return;
      delete away[s]; delete st.seats[s]; delete st.names[s]; if (st.toks) delete st.toks[s];
      addChat(null, who + ' did not come back — the seat is free');
      broadcast(); panelRefresh(); render(); tick();
    }, 600000) };
    broadcast(); panelRefresh(); render(); tick();
  }
  // the host answers a request to change seats
  function moveAnswer(id, ok) {
    const m = st.moves && st.moves[id]; if (!m) return; delete st.moves[id];
    const c = st.conns.get(id);
    if (ok && !st.seats[m.to] && st.seats[m.from] === id && G && (G.phase === 'lobby' || G.phase === 'done')) {
      const from = m.from, to = m.to;
      st.seats[to] = st.seats[from]; st.names[to] = st.names[from]; delete st.seats[from]; delete st.names[from];
      const toks = st.toks || {}; if (toks[from]) { toks[to] = toks[from]; delete toks[from]; }
      try { c && c.send({ t: 'seat', seat: to }); } catch (e) {}
      addChat(null, st.names[to] + ' moved to ' + SEAT[to]);
    } else { try { c && c.send({ t: 'movedeclined' }); } catch (e) {} }
    broadcast(); panelRefresh(); render(); tick();
  }
  /* ---- when the host leaves during a board, the table can go on: the board (with every hand) goes to one player,
     who opens the table at their own address; the others are told to reconnect there, and robots play their seats
     until they are back. The guests' addresses are learnt when they sit down (hello). ---- */
  function hoCandidate(any) {   // any: also between boards (the host leaves the table)
    if (!st.host || !G || G.phase === 'idle' || (!any && G.phase === 'lobby') || G.tour) return null;
    const ks = st.ks || {}, toks = st.toks || {};
    for (const s of [0, 1, 2, 3]) {
      const id = st.seats[s]; if (!id || id === 'host' || (st.away && st.away[s])) continue;
      const c = st.conns.get(id), k = ks[toks[s]];
      if (c && c.open && k) return { s, c, k, name: st.names[s] || SEAT[s] };
    }
    return null;
  }
  function handOver(any) {
    const h = hoCandidate(any); if (!h) return false;
    const hs = +Object.keys(st.seats).find(k => st.seats[k] === 'host'), names = { ...st.names }, toks = { ...(st.toks || {}) };
    delete names[hs]; delete toks[hs];   // the host's seat: a robot plays it
    const code = 'room-' + h.k, from = st.names[hs] || myName() || 'Host';
    try { h.c.send({ t: 'handover', g: JSON.parse(JSON.stringify(G)), names, toks, score: st.score, profs: st.profs || {}, chat: (st.chat || []).slice(-50), priv: !!st.priv, from }); } catch (e) { return false; }
    for (const [id, c] of st.conns) if (c !== h.c && c.open) { try { c.send({ t: 'moveto', code, host: h.name }); } catch (e) {} }
    stop(true);
    return true;
  }
  // you were given the table: open it at your own address with the same board, seats and score
  async function takeOver(d) {
    const mySeat = st.seat, old = st.conn, oldPeer = st.peer;
    Object.assign(st, { guest: false, on: false, rejoin: null, conn: null, reconnecting: false }); forgetTable();
    try { old && old.close(); } catch (e) {} setTimeout(() => { try { oldPeer && oldPeer.destroy(); } catch (e) {} }, 300);
    await claimSlot();
    if (!st.slot) { G = st.savedG && st.savedG.phase !== 'lobby' && !gHidden(st.savedG) ? st.savedG : idleG(); st.savedG = null; flash(T('The host left and the table could not be moved.'), 3500); render(); tick(); return; }
    st.seatBak = SET.seat; SET.seatHome = SET.seat; SET.seat = mySeat;
    becomeHost();
    G = d.g; st.savedG = null; st.priv = !!d.priv;
    st.names = { ...d.names, [mySeat]: myName() || 'Host' }; st.score = d.score || st.score; st.profs = { ...(d.profs || {}), [mySeat]: prof() };
    st.chat = Array.isArray(d.chat) ? d.chat : []; st.toks = {}; st.away = {};
    for (const s in d.names) {
      if (+s === mySeat) continue;
      st.seats[s] = 'moved-' + s; if (d.toks && d.toks[s]) st.toks[s] = d.toks[s];
      // a robot plays the seat until its player is back (two minutes)
      const who = d.names[s];
      st.away[s] = { t: setTimeout(() => { if (!st.away[s] || st.seats[s] !== 'moved-' + s) return; delete st.away[s]; delete st.seats[s]; delete st.names[s]; delete st.toks[s]; addChat(null, who + ' did not come back — the seat is free'); broadcast(); panelRefresh(); render(); tick(); }, 120000) };
    }
    addChat(null, T('{0} left — {1} now hosts the table', d.from, myName() || 'Host'));
    flash(T('{0} left — you now host the table', d.from), 3500);
    save(); broadcast(); panelRefresh(); render(); tick(); shareInfo();
  }
  function stop(moved) {   // moved: the table was handed to a player (the others were told where it went)
    if (st.seatBak != null) { SET.seat = st.seatBak; st.seatBak = null; } delete SET.seatHome; st.tour = null; st.invSeat = {}; st.autoGo = false;
    if (!moved) for (const c of st.conns.values()) { try { c.send({ t: 'bye' }); } catch (e) {} }
    for (const w of (st.watch || new Map()).values()) { try { w.conn.send({ t: 'bye' }); } catch (e) {} setTimeout(() => { try { w.conn.close(); } catch (e) {} }, 500); }
    st.watch = new Map(); st.watchToks = []; st.priv = false; st.invited = [];
    for (const a of Object.values(st.away || {})) clearTimeout(a.t); st.away = {};
    const cs = [...st.conns.values()];   // close a moment later so the goodbye arrives first (the room address is kept)
    setTimeout(() => { for (const c of cs) { try { c.close(); } catch (e) {} } }, 500);
    wakeOff();
    Object.assign(st, { on: false, host: false, guest: false, me: 'local', peer: null, conn: null, conns: new Map(), seats: {}, names: {}, ctl: null, code: null, msg: '' });
    if (G && G.phase === "lobby") { G = idleG(); render(); shareInfo(); return; }   // nobody started: back to the start screen
    render(); tick(); shareInfo();   // the lobby sees at once that the table is closed
  }

  /* ---- guest ---- */
  // retry: reconnecting after a dropped connection (screen locked, app switched, network blip) — same seat, no join screen
  async function join(code, name, want, retry, auto, quick) {   // quick: the seat is already chosen, no join window (only a short note)
    setName(name);
    // each request you make has its own number; automatic tries (reconnecting, coming back after a refresh) reuse it,
    // so the host is not asked again for a request already answered, but a new request of yours is always asked
    let rq = null; try { rq = localStorage.getItem("bridge-req-id"); } catch (e) {}
    if (!(retry || auto) || !rq) { rq = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); try { localStorage.setItem("bridge-req-id", rq); } catch (e) {} }
    if (!retry && !auto) { st.msg = T("Connecting to table {0}…", code); if (quick) flash(T("Connecting to table {0}…", (st.offer && st.offer.host) || code), 4000); else showJoin(code); }   // coming back after a refresh: nothing pops up
    try {
      await loadLib();
      const peer = await new Promise((res, rej) => { const p = new Peer(PEER_OPT); p.on('open', () => res(p)); p.on('error', e => rej(new Error('Could not reach the connection service (' + (e.type || 'error') + ').'))); });
      // the request also names a database line, used when the direct line does not open (some mobile networks)
      const rid = Math.random().toString(36).slice(2, 12).padEnd(8, '0'), conn0 = peer.connect(PREFIX + code, { reliable: true, metadata: { rl: rid } });
      // ring the table's bell in the database too: the request reaches the host even when its connection service is down
      if (/^room-\d{1,2}$/.test(code)) dbReq('rl/' + code + '/_b/' + rid, { method: 'PUT', body: JSON.stringify(Date.now()) }).catch(() => {});
      let conn = conn0, viaFb = false;
      st.joinPeer = peer;
      let welcomed = false, failed = false, waiting = false;
      const jlog = r => { if (!retry && !auto) st.jlog = { to: code, r: String(r).slice(0, 60), t: Date.now(), ice: st.jice || '' }; };
      const fail = msg => { if (welcomed || failed) return; failed = true; jlog(msg); try { peer.destroy(); } catch (e) {} if (viaFb) { try { conn.close(); } catch (e) {} } if (retry) { retry(false); return; } forgetTable(); if (auto) { st.msg = ''; st.waiting = false; return; } st.msg = msg; if (quick) { openOv('net', `<h2>⚔️ ${T('Could not sit down')}</h2><p>${esc(T(msg))}</p><div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`); try { Cloud.beat(); } catch (e) {} return; } showJoin(code); };
      setTimeout(() => { if (!welcomed && !waiting) fail('The table could not be reached. Check the link, and that the host still has the app open. Some mobile networks block direct connections — try Wi-Fi.'); }, retry ? 8000 : 25000);
      peer.on('error', e => { st.jice = 'peer:' + (e && e.type || ''); if (e.type === 'peer-unavailable') { if (/^room-\d{1,2}$/.test(code)) toFb(); else fail('That table is not open any more.'); } });
      // the direct line did not open: the table's messages go through the database (this phone then starts with it next time)
      const toFb = () => {
        if (viaFb || welcomed || failed || conn0.open) return;
        viaFb = true; st.fbPref = true; st.jice = (st.jice || '') + ' fb';
        conn = fbLine(code, rid, 'a'); wire(conn); conn.start();
        setTimeout(() => { try { conn0.close(); } catch (e) {} }, 5000);
      };
      setTimeout(toFb, st.fbPref ? 1500 : 5000);
      // how far the direct line got (for the report in the online record): new → checking → connected / failed
      try { conn0.on('iceStateChanged', x => { st.jice = 'ice:' + x; if (x === 'failed' || x === 'disconnected') toFb(); }); } catch (e) {}
      conn0.on('error', e => { st.jice = 'conn:' + (e && e.type || e && e.message || ''); toFb(); });
      peer.on('disconnected', () => { try { if (!peer.destroyed) peer.reconnect(); } catch (e) {} });
      function wire(c) {
      c.on('open', () => { if (c === conn) c.send({ t: 'hello', name, want, rq, sit: st.sitNow ? 1 : undefined, tok: devTok(), prof: prof(), seat: retry ? st.seat : undefined, k: st.slot ? st.slot.k : undefined }); });
      c.on('data', d => {
        if (!d || c !== conn) return;
        st.lastHost = Date.now();
        if (d.t === 'welcome') {
          welcomed = true; clearTimeout(timer); jlog('ok');
          st.waiting = false; st.watching = !!d.watch;
          rememberTable({ code, name, want, watch: !!d.watch });
          Object.assign(st, { peer, conn, on: true, guest: true, host: false, me: typeof d.id === 'string' && d.id ? d.id : peer.id, seat: d.seat, code, msg: "", savedG: st.savedG || (G && G.phase === "idle" ? ui.saved : gHidden(G) ? null : G), chat: d.chat || st.chat || [], unread: 0, rejoin: { code, name, want } });
          if (retry) retry(true); else closeOv();
          wakeOn(); ping();
        } else if (d.t === 'state') applyState(d.v);
        else if (d.t === "full") fail("That table is full.");
        else if (d.t === "chat") gotChat(d.m);
        else if (d.t === 'vo') { if (typeof d.a === 'string' && d.a.length < 280000 && typeof playVoice === 'function') playVoice(d.a, d.mt, d.n); }
        else if (d.t === "seat") { st.seat = d.seat; render(); }
        else if (d.t === "askno") flash(T('The host said no'), 2500);
        else if (d.t === "ask") { st.askId = d.id; askLocal(d.a || {}, ok => { send({ t: 'askreply', id: d.id, ok }); askClose(); }); }
        else if (d.t === "askdone") { if (st.askId === d.id) askClose(); }
        else if (d.t === 'ping') { st.quiet = Array.isArray(d.q) ? d.q.map(String) : []; }
        else if (d.t === "nudge") nudged(+d.s || 0);
        else if (d.t === "movedeclined") flash('The host did not agree to the move', 2500);
        else if (d.t === "wait") { waiting = true; st.waiting = true; st.msg = 'Waiting for the host to accept you…'; if (!auto) showJoin(code); }
        else if (d.t === "nametaken") { waiting = false; st.waiting = false; failed = true; try { peer.destroy(); } catch (e) {} if (viaFb) { try { c.close(); } catch (e) {} } st.msg = T("The name {0} is already used at this table. Choose another name.", name); showJoin(code); }
        else if (d.t === "declined") { waiting = false; st.waiting = false; failed = true; try { peer.destroy(); } catch (e) {} if (viaFb) { try { c.close(); } catch (e) {} } st.msg = 'The host did not accept the request.'; showJoin(code); }
        else if (d.t === "kick") { st.rejoin = null; if (st.guest) leave('The host removed you from the table.'); else { st.msg = 'The host removed you from this table.'; showJoin(code); } }
        else if (d.t === "bye") { st.rejoin = null; if (st.guest) leave('The host closed the table.'); }
        else if (d.t === "handover" && st.guest && st.conn === conn) takeOver(d);
        else if (d.t === "moveto" && st.guest && typeof d.code === "string" && /^room-\d+$/.test(d.code)) { if (st.rejoin) { st.rejoin = { ...st.rejoin, code: d.code }; rememberTable({ code: d.code, name: st.rejoin.name, want: st.rejoin.want }); } flash(T("{0} now hosts the table — moving there…", d.host), 3000); }
        else if (d.t === "hint" && G && d.id === G.id && G.phase === "play") { ui.hintCard = d.c; render(); }
      });
      c.on('close', () => { if (st.guest && st.conn === c) lost(); });
      }
      wire(conn0);
    } catch (e) { if (!retry && !auto) st.jlog = { to: code, r: String(e.message).slice(0, 60), t: Date.now() }; if (retry) retry(false); else if (quick) { st.msg = e.message; openOv('net', `<h2>⚔️ ${T('Could not sit down')}</h2><p>${esc(T(e.message))}</p><div class="row2"><button class="btn closeb" id="oClose">${T('Close')}</button></div>`); try { Cloud.beat(); } catch (x) {} } else { st.msg = e.message; showJoin(code); } }
  }
  /* the table you sit at is remembered on the device: if the app is closed or the phone drops out, opening
     the app again takes you straight back to the same table and seat (the host knows you by your device id) */
  const LAST_KEY = 'bridge-last-table';
  function rememberTable(t) { try { localStorage.setItem(LAST_KEY, JSON.stringify({ ...t, ts: Date.now() })); } catch (e) {} }
  function forgetTable() { try { localStorage.removeItem(LAST_KEY); } catch (e) {} }
  function touchTable() { try { const t = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); if (t && Date.now() - t.ts > 30000) { t.ts = Date.now(); localStorage.setItem(LAST_KEY, JSON.stringify(t)); } } catch (e) {} }
  function autoRejoin() {
    if (st.on || st.waiting || /#join-/.test(location.hash)) return;
    let t = null; try { t = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (e) {}
    if (!t || !t.code) return;
    if (Date.now() - t.ts > 10 * 60000) { forgetTable(); return; }   // the host keeps a seat for 10 minutes
    st.want = t.watch ? 'watch' : t.want || 'partner'; st.offer = null; st.sitNow = true;   // an open table seats you back at once
    flash(T('Going back to your table…'), 2500);
    join(t.code, t.name, st.want, undefined, true);
    // that table is not there any more (or waits for its host to answer): give up quietly, the table is forgotten
    setTimeout(() => { if (st.on || !st.waiting) return; st.waiting = false; st.msg = ''; try { st.joinPeer && st.joinPeer.destroy(); } catch (e) {} forgetTable(); if (typeof ui !== 'undefined' && ui.overlay === 'net') closeOv(); render(); }, 15000);
  }
  // the connection dropped: keep the table on screen and try to get back in for two minutes
  /* the host's app is gone and did not come back: the players left keep their table. The first of them (by seat)
     opens it at their own address with the same players and score, and starts a new board when everyone is back;
     the others reconnect there. (The board that was being played cannot go on: only the host had all the hands.) */
  function fallback(r) {
    const g = G, ks = g && g.ks, ctl = st.ctl || (g && g.ctl), names = st.names || {};
    if (!ks || !ctl || st.fellBack) return false;
    const left = [0, 1, 2, 3].filter(s => ctl[s] && ctl[s] !== 'host' && ctl[s] !== 'robot' && names[s] && ks[s]);
    if (left.length < 2 || !left.includes(st.seat)) return false;
    st.fellBack = true;
    const succ = left[0], code = 'room-' + ks[succ];
    if (succ !== st.seat) { st.rejoin = { ...r, code }; rememberTable({ code, name: r.name, want: r.want }); flash(T('{0} now hosts the table — moving there…', names[succ]), 3000); return 'retry'; }
    const mySeat = st.seat, score = st.score, old = st.peer;
    Object.assign(st, { guest: false, on: false, rejoin: null, conn: null, reconnecting: false }); forgetTable();
    try { old && old.destroy(); } catch (e) {}
    claimSlot().then(() => {
      if (!st.slot || st.slot.k !== ks[mySeat]) { leave('Could not get back to the table. Open the invite link again to rejoin.'); return; }
      st.seatBak = SET.seat; SET.seatHome = SET.seat; SET.seat = mySeat; G = null; st.ctl = null;
      becomeHost(); if (score) st.score = score;
      st.invited = left.filter(s => s !== mySeat).map(s => nameKey(names[s])); st.invSeat = Object.fromEntries(left.filter(s => s !== mySeat).map(s => [nameKey(names[s]), s]));
      addChat(null, T('The host left — {0} now hosts the table', myName() || 'Host'));
      flash(T('The host left — you now host the table. Start a new board when everyone is back.'), 4500);
      save(); panel(); render(); tick(); shareInfo();
    });
    return true;
  }
  function lost() {
    if (st.reconnecting || !st.rejoin) { if (!st.reconnecting) leave('The connection to the table was lost.'); return; }
    st.reconnecting = true; st.conn = null;
    const t0 = Date.now(), until = t0 + 120000, r = st.rejoin;
    const tryOnce = () => {
      if (!st.guest || st.rejoin !== r) { st.reconnecting = false; return; }
      // after a minute without the host, the players left go on at the first player's table (when this device is online)
      if (Date.now() > t0 + 60000 && navigator.onLine !== false) { const f = fallback(r); if (f === 'retry') { st.reconnecting = false; st.conn = null; lost(); return; } if (f) { st.reconnecting = false; return; } }
      if (Date.now() > until) { st.reconnecting = false; leave('Could not get back to the table. Open the invite link again to rejoin.'); return; }
      flash('Connection lost — reconnecting…', 2500);
      try { st.peer && st.peer.destroy(); } catch (e) {}
      join(r.code, r.name, r.want, ok => { if (ok) { st.reconnecting = false; flash('Back at the table', 1500); } else setTimeout(tryOnce, 2500); });
    };
    tryOnce();
  }
  // a small message every 10 s keeps mobile networks from closing an idle connection
  let pingT = null;
  function ping() {
    clearInterval(pingT);
    pingT = setInterval(() => {
      // the host pings every 10 s: 45 s of silence means its app is gone (a closed app does not always close the line)
      if (st.guest && st.conn && st.lastHost && Date.now() - st.lastHost > 45000 && !st.reconnecting) { const c = st.conn; st.lastHost = 0; try { c.close(); } catch (e) {} if (st.conn === c) lost(); return; }
      if (st.guest) { if (st.conn && st.conn.open) { try { st.conn.send({ t: 'ping' }); } catch (e) {} } }
      // a player or spectator silent for 45 s has closed the app or lost the network: a robot takes over the seat
      if (st.host) {
        const now = Date.now(); for (const c of [...st.conns.values(), ...[...(st.watch || new Map()).values()].map(w => w.conn)]) if (c._seen && now - c._seen > 45000) { c._seen = 0; try { c.close(); } catch (e) {} drop(c); }
        // the host pings too (it used to send nothing while a player thought, so after 45 s every guest dropped and reconnected);
        // q = the seats whose phone has not answered for 20 s, shown to everyone at the table
        const q = quietIds();
        for (const c of st.conns.values()) if (c.open) { try { c.send({ t: 'ping', q }); } catch (e) {} } for (const w of (st.watch || new Map()).values()) if (w.conn.open) { try { w.conn.send({ t: 'ping', q }); } catch (e) {} }
      }
      else if (!st.guest) clearInterval(pingT);
    }, 10000);
  }
  // back from the lock screen or another app: reconnect at once if the line went dead meanwhile
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (st.guest && !st.reconnecting && !(st.conn && st.conn.open)) lost();
    if ((st.guest || st.host) && (!st.wake || st.wake.released)) wakeOn();
    if (st.host && st.peer && st.peer.disconnected && !st.peer.destroyed) { try { st.peer.reconnect(); } catch (e) {} }
  });
  function applyState(v) {
    clearTimeout(timer);
    if (v.phase !== "done") HIST = HIST.filter(h => !(h.id === v.id && h.online)); // a finished board was taken back
    st.ctl = v.ctl; st.later = Array.isArray(v.later) ? v.later.map(Number) : []; st.teachBy = typeof v.teach === 'string' ? v.teach.slice(0, 30) : ''; st.teachBid = !!v.tbid; st.names = v.names || {}; st.botNames = v.bots || {}; st.away = Object.fromEntries((Array.isArray(v.away) ? v.away : []).map(s => [+s, {}])); st.score = v.score || null;
    touchTable();
    G = v;
    if (G.phase === 'done' && G.result) {
      // keep the board in your own results and statistics
      let e = HIST.find(h => h.id === G.id);
      if (!e) {
        const r = G.result; if (r.bo) { render(); return; }   // a teacher's bidding-only board: not in the results
        e = { ...r, seat: st.seat, us: sideOf(st.seat) === 0 ? r.ns : -r.ns, imp: null, mp: null, online: true, kind: G.tour ? 't' : 'o' };
        if (G.tour && st.tours && st.tours[G.tour.id] && st.tours[G.tour.id].name) e.tn = String(st.tours[G.tour.id].name).slice(0, 40);
        HIST.push(e); SEEN.add(E.dealKey(G.deal)); saveSeen();
        noteBoard({ mode: G.tour ? 't' : 'o' });   // a board at a friend's table counts in your day's activity
      }
      if (e.imp == null && G.field && G.field.done) applyField(e, G.field);
      Store.saveRec(e); save();
    }
    render();
    if (ui.overlay === 'end') showEnd();
  }
  function leave(msg) {
    forgetTable();
    // leave the table first, then close the line: closing can report "connection lost" at once, and that
    // must not start a reconnection
    const c = st.conn, p = st.peer, back = st.savedG;
    Object.assign(st, { on: false, guest: false, me: 'local', peer: null, conn: null, ctl: null, names: {}, code: null, savedG: null, rejoin: null, reconnecting: false, watching: false, fellBack: false });
    try { if (c && c.open && !msg) c.send({ t: 'leave' }); } catch (e) {}   // tell the host, so the seat is freed at once
    setTimeout(() => { try { c && c.close(); } catch (e) {} try { p && p.destroy(); } catch (e) {} }, 300);
    wakeOff();
    G = back && back.phase !== "lobby" && !gHidden(back) ? back : idleG(); render(); tick();   // never a guest's view (hidden hands) as this device's own board
    if (msg) flash(msg, 3000);
  }

  /* ---- chat (the host relays every message to the whole table) ---- */
  const myTableName = () => st.names[st.guest ? st.seat : SET.seat] || myName() || 'Me';
  function addChat(from, text) {
    text = String(text || '').trim().slice(0, 200); if (!text || !st.host) return;
    const m = { from, text, ts: Date.now() };
    st.chat.push(m); if (st.chat.length > 200) st.chat.shift();
    for (const c of st.conns.values()) if (c.open) { try { c.send({ t: 'chat', m }); } catch (e) {} }
    gotChat(m, true);
  }
  function gotChat(m, mine) {
    if (!mine) { st.chat.push(m); if (st.chat.length > 200) st.chat.shift(); }
    if (typeof renderDock === 'function') renderDock();
    if (ui.overlay === 'chat') { chatPanel(); return; }
    if (m.from !== myTableName() && !(ui.dockOpen || dockWide())) { st.unread++; flash((m.from ? m.from + ': ' : '') + m.text, 2600); ui.toastChat = true; }
    renderBar();
  }
  function sendChat(text) {
    text = String(text || '').trim(); if (!text) return;
    if (st.host) addChat(myTableName(), text); else send({ t: 'chat', text });
  }
  const QUICK = ['Hi!', 'Well played', 'Thanks partner', 'Sorry partner', 'Good luck', 'Ready?', 'One more?', '👍', '😂', '🙈'];
  // the table chat as a list (for the chat column)
  function tchatHtml() {
    const t = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return st.chat.slice(-80).map(m => m.from ? `<div class="cm${m.from === myTableName() ? ' me' : ''}"><b>${esc(m.from)}</b> ${esc(m.text)}<small>${t(m.ts)}</small></div>` : `<div class="cm sys">${esc(m.text)}<small>${t(m.ts)}</small></div>`).join('') || `<div class="muted">${T('No messages yet — say hello!')}</div>`;
  }
  function chatPanel() {
    const draft = document.getElementById('nMsg'); if (draft) st.draft = draft.value;
    st.unread = 0;
    const t = ts => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const list = st.chat.slice(-60).map(m => m.from ? `<div class="cm${m.from === myTableName() ? ' me' : ''}"><b>${esc(m.from)}</b> ${esc(m.text)}<small>${t(m.ts)}</small></div>` : `<div class="cm sys">${esc(m.text)}<small>${t(m.ts)}</small></div>`).join('') || '<div class="muted">No messages yet — say hello!</div>';
    openOv('chat', `<h2>Table chat</h2><div class="chatlist" id="nList">${list}</div>
      <div class="quick">${QUICK.map(q => `<button data-q="${esc(T(q))}">${esc(T(q))}</button>`).join('')}</div>
      <div class="row2"><input class="tok" id="nMsg" maxlength="200" placeholder="Write a message…" value="${esc(st.draft || '')}"><button class="btn gold" id="nSend">Send</button></div>
      <div class="row2"><button class="btn" id="oClose">Close</button></div>`);
    const L = document.getElementById('nList'); if (L) L.scrollTop = L.scrollHeight;
    renderBar();
  }

  /* ---- questions to players (a claim, a robot claim, an undo): the first answer decides; no answer in 90 s = no.
     "host" is this device (asked on screen), other owners are asked over their line. ---- */
  const askP = {};
  function askOwners(owners, a) {
    return new Promise(res => {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let done = false;
      const fin = ok => { if (done) return; done = true; delete askP[id]; askClose(); for (const o of owners) { const c = st.conns.get(o); if (c && c.open) { try { c.send({ t: 'askdone', id }); } catch (e) {} } } res(ok); };
      askP[id] = { fin, who: owners };
      for (const o of owners) {
        if (o === 'host' || o === 'local') askLocal(a, fin);
        else { const c = st.conns.get(o); if (c && c.open) { try { c.send({ t: 'ask', id, a }); } catch (e) {} } }
      }
      setTimeout(() => fin(false), 90000);
    });
  }

  /* ---- table score (NS against EW, points of every board played at this online table) ---- */
  // the double-dummy best score of a board for North-South (as the system tables: the side with the higher score that
  // makes, no sacrifices): tab[seat][strain] = tricks
  function ddPar(tab, bn) {
    const top = [null, null];
    for (let d = 0; d < 4; d++) for (let t = 0; t < 5; t++) {
      const tr = tab[d] && tab[d][t]; if (!(tr >= 7)) continue;
      for (let l = 1; l <= tr - 6; l++) { const sc = E.scoreOf(l, t, 0, E.vulOf(bn, d), tr), sd = E.sideOf(d); if (!top[sd] || sc > top[sd]) top[sd] = sc; }
    }
    const ns = top[0] || 0, ew = top[1] || 0; return ns >= ew ? ns : -ew;
  }
  /* the table score, double dummy: each board's North-South score against the best one with all hands open, in IMPs
     (a side that does better than double dummy wins them) and in MP (better 100%, the same 50%, worse 0%); the points
     are kept as well */
  function boardDone(e) {
    if (!st.host || !e) return;
    const s = st.score || (st.score = { ns: 0, ew: 0, n: 0 });
    if (e.ns > 0) s.ns += e.ns; else s.ew -= e.ns || 0;
    s.n++; s.ins = s.ins || 0; s.iew = s.iew || 0; s.wait = (s.wait || 0) + 1; broadcast();
    const t0 = Date.now(), score = s;
    const take = () => {
      if (st.score !== score) return;   // the score was reset meanwhile
      const tab = (e.dd && e.dd.tab) || (G && G.result === e && G.field && G.field.dd && G.field.dd.tab);
      if (tab) { const d = (e.ns || 0) - ddPar(tab, e.board), imp = E.imps(d); if (imp > 0) score.ins += imp; else score.iew -= imp; score.mp = (score.mp || 0) + (d > 0 ? 100 : d === 0 ? 50 : 0); score.mpn = (score.mpn || 0) + 1; score.wait--; broadcast(); panelRefresh(); if (typeof render === 'function') render(); }
      else if (Date.now() - t0 < 180e3) setTimeout(take, 2000);
      else { score.wait--; broadcast(); }
    };
    take();
  }
  function scoreHtml() {
    const s = st.score; if (!st.on) return '';
    // a scoreboard: the two sides side by side (yours marked, the side ahead lit), the MP split as a bar, then the points
    let line = '—';
    if (s) {
      const me = st.watching || typeof U !== 'function' ? -1 : (U() & 1), ins = s.ins || 0, iew = s.iew || 0;
      const mp = s.mpn ? Math.round(s.mp / s.mpn) : null;
      const side = (k, imp, other) => `<div class="tss${imp > other ? ' lead' : ''}${me === k ? ' me' : ''}"><em>${k ? 'EW' : 'NS'}${me === k ? ` <small>${T('You')}</small>` : ''}</em><b>${imp}</b><i>IMP</i></div>`;
      line = `<div class="tsb">${side(0, ins, iew)}<div class="tsv">–</div>${side(1, iew, ins)}</div>`
        + (mp != null ? `<div class="tsmp"><div class="tsbar"><i style="width:${mp}%"></i></div><div class="tsl"><b>${mp}%</b><span>MP</span><b>${100 - mp}%</b></div></div>` : '')
        + `<div class="tsl tspt"><b>${s.ns}</b><span>${T('Points')}</span><b>${s.ew}</b></div>`
        + `<div class="tsf">${s.n} ${T('boards')} · ${T('double dummy')}${s.wait ? ' ⏳' : ''}</div>`;
    }
    const btns = st.host ? `<button class="btn" id="nRst">${T('Reset the score')}</button>`
      : st.watching ? '' : `<button class="btn" id="nRstQ">${T('Ask to reset the score')}</button>${G && (G.phase === 'bid' || G.phase === 'play') ? `<button class="btn" id="nNdQ">${T('Ask for a new deal')}</button>` : ''}`;
    return `<div class="grp tscore"><span>${T('Table score')}</span>${line}<div class="row2">${btns}</div></div>`;
  }
  // the host answers a guest's request (a new deal during play, or a fresh score)
  function askAnswer(id, ok) {
    const a = st.asks && st.asks[id]; if (!a) return; delete st.asks[id];
    const who = st.names[a.seat] || SEAT[a.seat], c = st.conns.get(id);
    if (!ok) { try { c && c.send({ t: 'askno' }); } catch (e) {} panelRefresh(); render(); return; }
    if (a.kind === 'rs') { st.score = { ns: 0, ew: 0, n: 0 }; addChat(null, 'The table score was reset (asked by ' + who + ')'); broadcast(); }
    else { addChat(null, 'New deal (asked by ' + who + ')'); newBoard(); }
    panelRefresh(); render();
  }
  function resetScore() { if (!st.host) return; st.score = { ns: 0, ew: 0, n: 0 }; addChat(null, 'The table score was reset'); broadcast(); panelRefresh(); render(); }
  function askNewDeal() { send({ t: 'ndreq' }); flash(T('Asked the host for a new deal'), 2000); }

  /* ---- screens ---- */
  // players asking to join this table, each with Accept / Decline
  function pendHtml() {
    const pend = Object.entries(st.pending || {}), mv = Object.entries(st.moves || {});
    const moves = mv.length ? `<div class="grp"><span>${T('Asking to change seats')}</span>${mv.map(([id, m]) => `<div class="helprow"><span><b>${esc(st.names[m.from] || SEAT[m.from])}</b> ${SEAT[m.from]} → ${SEAT[m.to]}</span><span><button class="btn gold" data-mva="${esc(id)}">${T('Accept')}</button> <button class="btn" data-mvd="${esc(id)}">${T('Decline')}</button></span></div>`).join('')}</div>` : '';
    const join = pend.length ? `<div class="grp"><span>${T('Asking to join')}</span>${pend.map(([id, p]) => `<div class="helprow"><span><b>${esc(String(p.d.name || 'Guest').slice(0, 20))}</b> ${p.d.want === 'opp' ? T('(opponent)') : p.d.want === 'watch' ? '👁 ' + T('Watch') : p.d.want === 'any' ? '' : T('(partner)')}</span><span><button class="btn gold" data-accept="${esc(id)}">${T('Accept')}</button> <button class="btn" data-decline="${esc(id)}">${T('Decline')}</button></span></div>`).join('')}</div>` : '';
    const asks = Object.entries(st.asks || {}).map(([id, a]) => `<div class="helprow"><span><b>${esc(st.names[a.seat] || SEAT[a.seat])}</b> ${T(a.kind === 'nd' ? 'asks for a new deal' : 'asks to reset the table score')}</span><span><button class="btn gold" data-aska="${esc(id)}">${T('Accept')}</button> <button class="btn" data-askd="${esc(id)}">${T('Decline')}</button></span></div>`).join('');
    return (asks ? `<div class="grp">${asks}</div>` : '') + moves + join;
  }
  function panel() {
    if (st.guest) {
      openOv('net', `<h2>${T('Online table')}</h2><div>${st.watching ? '👁 ' + T('You are watching this table.') : T("You sit <b>{0}</b>. The host's device runs the table; robots fill the empty seats.", SEAT[st.seat])}</div>
        ${!st.watching && G && (G.phase === 'lobby' || G.phase === 'done') ? `<div class="grp"><span>${T('Move to another seat (the host decides)')}</span><div class="row2">${[0, 1, 2, 3].filter(s => s !== st.seat && !(st.names || {})[s]).map(s => `<button class="btn" data-sit="${s}">${SEAT[s]}</button>`).join('') || `<span class="muted">${T('No free seat')}</span>`}</div></div>` : ''}
        ${scoreHtml()}
        <div class="row2"><button class="btn" id="nLeave">🚪 ${T('Leave the table')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
      return;
    }
    if (st.host && st.teach) {
      const L = link(), wa = 'https://wa.me/?text=' + encodeURIComponent(T('Bridge: open {0} and ask to join my table', L)), stu = [0, 1, 2, 3].find(s => st.seats[s] && st.seats[s] !== 'host');
      openOv('net', `<h2>🎓 ${T('Teacher table')}</h2>
        ${pendHtml()}
        <div class="teachst1">${stu != null ? '✅ ' + esc(T('{0} is at your table', st.names[stu] || SEAT[stu])) : '1. ' + T('Send the link to your student: they sit as your partner.')}</div>
        ${stu != null ? '' : `<div class="row2"><a class="btn gold" href="${wa}" target="_blank" rel="noopener">${T('Send on WhatsApp')}</a><button class="btn" id="nCopy">${T('Copy link')}</button></div>`}
        <div class="grp"><span>${T('What do you practise?')}</span><div class="seg2"><button data-tmode="bid" class="${st.teachBid ? 'on' : ''}">🗣 ${T('Bidding only')}</button><button data-tmode="play" class="${st.teachBid ? '' : 'on'}">🃏 ${T('Bidding and play')}</button></div></div>
        <div class="muted">🎤 ${T('Tap the microphone button at the top to talk, tap it again to stop. Your student does the same.')}</div>
        ${st.msg ? `<div class="err">${esc(T(st.msg))}</div>` : ''}
        <div class="row2"><button class="btn" id="nStop">${T('Close the table')}</button><button class="btn gold" id="oClose">${T('Done')}</button></div>`);
      return;
    }
    if (st.host) {
      const L = link(), wa = 'https://wa.me/?text=' + encodeURIComponent(T('Bridge: open {0} and ask to join my table', L));
      openOv('net', `<h2>${T('Your online table')}</h2>
        ${pendHtml()}
        <div class="grp"><span>👥 ${T('Invite players')}${st.priv ? ' · 🔒 ' + T('Private table') : ''}</span>${peopleHtml()}</div>
        <div class="row2"><a class="btn gold" href="${wa}" target="_blank" rel="noopener">${T('Send on WhatsApp')}</a><button class="btn" id="nCopy">${T('Copy link')}</button></div>
        <button class="btn${st.teach ? ' gold' : ''} teachb" id="nTeach">🎓 ${T('Teacher table')}: ${st.teach ? T('On') : T('Off')}</button>
        <div class="muted">${T('Teacher table: you see your partner\'s hand and the robots\' hands, and the robot\'s suggestion when it is your student\'s turn. Your student sees only their own hand.')}</div>
        <div class="grp seats"><span>${T('Seats')}</span>${[0, 1, 2, 3].map(s => `<div class="helprow"><span><b>${SEAT[s]}</b></span><span>${st.seats[s] === 'host' ? esc(st.names[s]) + ' (' + T('you') + ')' : st.seats[s] ? esc(st.names[s]) + ` <button class="btn" data-kick="${s}">${T('Remove')}</button>` : `<i>${T('Robot')}</i>`}</span></div>`).join('')}</div>
        <div class="muted">${T('Anyone who opens the app link while your table is open can ask to join; you accept or decline each request. Keep this app open while you play: your device runs the table. Robots play any seat that is empty or whose player leaves.')}</div>
        ${st.msg ? `<div class="err">${esc(T(st.msg))}</div>` : ''}
        ${scoreHtml()}
        <div class="row2"><button class="btn" id="nStop">${T('Close the table')}</button><button class="btn gold" id="oClose">${T('Done')}</button></div>`);
      return;
    }
    openOv('net', `<h2>${T('Play online')}</h2>
      ${pendHtml()}
      <div class="muted">${T('Open your own online table (players sit down at once; you can remove one with ✕), or sit down at one of the tables below.')}${st.slot ? '' : ' (' + T('connecting…') + ')'}</div>
      <div class="grp"><span>${T('Your name')}</span><input class="tok wide" id="nName" maxlength="20" readonly value="${esc(myName())}" placeholder="${T('Your name')}"></div>
      <div class="grp"><span>${T('Open tables')}</span>${tablesHtml()}</div>
      ${st.msg ? `<div class="${/…$/.test(st.msg) ? 'okmsg' : 'err'}">${esc(T(st.msg))}</div>` : ''}
      <div class="row2"><button class="btn new" id="nStart">${T('Open an online table')}</button><button class="btn gold closeb" id="oClose">${T('Close')}</button></div>`);
  }
  const panelRefresh = () => { if (ui.overlay === 'net') panel(); };
  function showJoin(code) {
    st.joinCode = code;
    const offer = st.offer && 'room-' + st.offer.k === code ? st.offer : null;
    openOv('net', `<h2>${offer ? T("Join {0}'s table", esc(offer.host)) : T('Join table {0}', esc(code))}</h2>
      ${offer ? `<div class="muted">${[0, 1, 2, 3].map(s => SEAT[s] + ': ' + esc((offer.names || {})[s] || T('Robot'))).join(' · ')}. ${T('You sit down at once.')}</div>` : ''}
      <div class="grp"><span>${T('Your name')}</span><input class="tok wide" id="nName" maxlength="20" readonly value="${esc(myName())}" placeholder="${T('Your name')}"></div>
      <div class="grp"><span>${T('Sit as')}</span><div class="seg2">${[['partner', T("The host's partner")], ['opp', T('An opponent')], ['any', T('Any free seat')], ['watch', '👁 ' + T('Watch')]].map(([v, l]) => `<button data-want="${v}" class="${st.want === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${st.msg ? `<div class="${/…$/.test(st.msg) ? 'okmsg' : 'err'}">${esc(T(st.msg))}</div>` : ''}
      <div class="row2">${st.waiting ? '' : `<button class="btn gold" id="nJoin">${T('Join')}</button>`}<button class="btn" id="${st.waiting ? 'nCancel' : 'oClose'}">${st.waiting ? T('Cancel') : T('Not now')}</button></div>`);
  }

  document.addEventListener('click', ev => {
    const t = ev.target.closest('button'); if (!t) return;
    if (t.dataset.q) { sendChat(t.dataset.q); return; }
    if (t.dataset.tmode && st.host) { st.teachBid = t.dataset.tmode === 'bid'; broadcast(); panel(); render(); return; }
    if (t.dataset.kick != null) { kick(+t.dataset.kick); return; }
    if (t.dataset.aska) { askAnswer(t.dataset.aska, true); return; }
    if (t.dataset.askd) { askAnswer(t.dataset.askd, false); return; }
    if (t.dataset.accept) { accept(t.dataset.accept); return; }
    if (t.dataset.decline) { decline(t.dataset.decline); return; }
    if (t.dataset.tblinv) { inviteToTable(t.dataset.tblinv); return; }
    if (t.id === 'tinvYes') { joinInvite(); return; }
    if (t.dataset.mva) { moveAnswer(t.dataset.mva, true); return; }
    if (t.dataset.mvd) { moveAnswer(t.dataset.mvd, false); return; }
    if (t.dataset.reqlater) { reqLater(t.dataset.reqlater); return; }
    if (t.dataset.tjoin) { const id = t.dataset.tjoin; if (!st.tours[id]) { flash(T('This tournament has not reached you yet — try again in a moment'), 2500); findTables(); return; } closeOv(); playTour(id); return; }
    // Sit down at an open table: first as the player's partner or as an opponent, then seated at once
    // already at a table (an online one, or a club evening's): no second table
    if ((t.dataset.jsit || t.dataset.jsw) && (st.on || (typeof CT !== 'undefined' && CT.tbl && !CT.tbl.watch))) { flash(T('You are already sitting at a table: leave it first.'), 3000); return; }
    if (t.dataset.jsit) { const k = t.dataset.jsit, tb = (st.tables || []).find(x => x.k === +k), h = tb ? tb.host : '';
      openOv('net', `<h2>🪑 ${T('Sit down')}${h ? ' · ' + esc(h) : ''}</h2><div class="row2"><button class="btn gold" data-jsw="${k}|partner">🤝 ${T('Partner')}</button><button class="btn" data-jsw="${k}|opp">⚔️ ${T('Opponent')}</button></div><div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`); return; }
    if (t.dataset.jsw) { const [k, w] = t.dataset.jsw.split('|'), tb = (st.tables || []).find(x => x.k === +k); st.offer = tb || null; st.msg = ''; st.want = w; st.sitNow = true; closeOv(); join('room-' + k, myName() || 'Guest', w, null, false, true); return; }
    if (t.dataset.jt) { const tb = (st.tables || []).find(x => x.k === +t.dataset.jt); st.offer = tb || null; st.msg = ''; st.sitNow = false; showJoin('room-' + t.dataset.jt); return; }
    if (t.dataset.jw) { const tb = (st.tables || []).find(x => x.k === +t.dataset.jw); st.offer = tb || null; st.msg = ''; st.want = 'watch'; st.sitNow = false; showJoin('room-' + t.dataset.jw); join('room-' + t.dataset.jw, myName() || 'Guest', 'watch'); return; }
    if (t.dataset.want) { st.want = t.dataset.want; const n = document.getElementById('nName'); if (n) setName(n.value.trim()); showJoin(st.joinCode); return; }
    switch (t.id) {
      case "bNet": panel(); break;
      case "nTeach": st.teach = !st.teach; broadcast(); if (ui.overlay === 'net') panel(); else { ui.menu = false; flash('🎓 ' + T('Teacher table') + ': ' + T(st.teach ? 'On' : 'Off'), 1800); } render(); break;
      case "nSend": { const i = document.getElementById("nMsg"); if (i && i.value.trim()) { sendChat(i.value); st.draft = ""; i.value = ""; } break; }
      case 'nStart': {
        const n = document.getElementById('nName');
        setName((n && n.value.trim()) || myName() || 'Host');
        closeOv(); if (typeof ui !== 'undefined') ui.saved = null; if (!st.on) host(false); else panel(); break;   // the table opens at once
      }
      case 'nFind': findTables(); Cloud.beat(); break;
      case 'nCancel': st.waiting = false; st.msg = ''; try { st.joinPeer && st.joinPeer.destroy(); } catch (e) {} closeOv(); break;
      case 'nStop': {
        // during a board with other players: hand the table to one of them, or close it for everyone
        const h = hoCandidate();
        if (h) { openOv('handq', `<div class="big">${T('Close the table?')}</div><div class="muted">${T('{0} can host the table, so the others go on playing (robots play your seat).', esc(h.name))}</div>
          <div class="row2"><button class="btn new" id="nHand">👥 ${T('Hand the table to {0}', esc(h.name))}</button><button class="btn" id="nStopAll">✖ ${T('Close it for everyone')}</button></div><div class="row2"><button class="btn" id="oClose">${T('Cancel')}</button></div>`); break; }
        if (ui.overlay === 'net') { stop(); closeOv(); } else askYes(T('Close the table?'), () => { stop(); closeOv(); goHome(); }); break;
      }
      case 'nHand': if (!handOver()) stop(); closeOv(); goHome(); break;
      case 'nStopAll': stop(); closeOv(); goHome(); break;
      // the host leaves: the table goes on with another player as host (or closes when nobody else is there)
      case 'nHostLeave': { const h = hoCandidate(true); if (h) askYes(T('Leave the table? {0} will host it and the others go on playing.', h.name), () => { handOver(true); closeOv(); goHome(); }); else askYes(T('Nobody else is at the table — leaving closes it. Leave?'), () => { stop(); closeOv(); goHome(); }); break; }
      case 'nLeave': if (ui.overlay === 'net') { leave(); closeOv(); } else askYes(T('Leave the table?'), () => { leave(); closeOv(); }); break;
      case 'nRst': resetScore(); break;
      case 'nRstQ': send({ t: 'rsreq' }); flash(T('Ask to reset the score') + ' ✓', 1500); break;
      case 'nNdQ': askNewDeal(); closeOv(); break;
      case 'nCopy': { const L = link(); (navigator.clipboard ? navigator.clipboard.writeText(L) : Promise.reject()).then(() => flash('Link copied', 1200)).catch(() => { const i = document.getElementById('nLink'); if (i) { i.select(); } }); break; }
      case 'nJoin': { st.sitNow = false; const n = document.getElementById('nName'); const name = (n && n.value.trim()) || 'Guest'; st.msg = ''; join(st.joinCode, name, st.want); break; }
    }
  });
  document.addEventListener("keydown", ev => { if (ev.key === "Enter" && ev.target && ev.target.id === "nMsg") { ev.preventDefault(); const i = ev.target; if (i.value.trim()) { sendChat(i.value); st.draft = ""; i.value = ""; } } });
  // opened through an invite link
  function boot() {
    const m = location.hash.match(/^#join-([A-Za-z0-9-]{4,10})$/i);
    // a new invite while sitting at another table: leave that one cleanly first (stops any reconnect attempts)
    if (m && st.guest) leave();
    if (m) { history.replaceState(null, '', location.pathname); st.savedG = null; setTimeout(() => showJoin(m[1]), 300); }
  }
  boot();
  setTimeout(autoRejoin, 700);
  window.addEventListener('hashchange', boot);
  // take a room so this table shows up in the lobby, and look at the other tables
  setTimeout(() => { claimSlot().then(() => { if (!st.tables) findTables(); }); }, 800);
  window.addEventListener('online', () => claimSlot());
  // keep this table listed (take an address again if it was lost) and keep the lobby list fresh
  function keepSlot() {
    if (st.out || !navigator.onLine) return;
    if (!st.slot) claimSlot();
    else if (st.slot.peer.disconnected && !st.slot.peer.destroyed) { try { st.slot.peer.reconnect(); } catch (e) {} }
    else slotCheck();
  }
  // The address can look held while the connection service no longer delivers anything to it (the phone slept, the
  // line dropped silently): others then cannot sit at this table. Once a minute the phone knocks on its own address
  // from a second connection; if the knock does not arrive, the address is given up and a new one taken.
  async function slotCheck() {
    const sl = st.slot;
    if (!sl || !sl.peer.open || st.probing || document.visibilityState !== 'visible' || Date.now() - (st.slotChk || 0) < 60000) return;
    st.probing = true; st.slotChk = Date.now();
    try {
      if (!st.probe || st.probe.destroyed || st.probe.disconnected) {
        try { st.probe && st.probe.destroy(); } catch (e) {}
        st.probe = await new Promise(res => { const q = new Peer(PEER_OPT); const t = setTimeout(() => { try { q.destroy(); } catch (e) {} res(null); }, 8000); q.on('open', () => { clearTimeout(t); res(q); }); q.on('error', () => { clearTimeout(t); res(null); }); });
        if (!st.probe) return;   // the service cannot be reached at all: nothing to conclude about the address
      }
      const t0 = Date.now(); let c = null;
      try { c = st.probe.connect(ROOM(sl.k), { metadata: { probe: 1 }, reliable: true }); } catch (e) { return; }
      await new Promise(r => setTimeout(r, 10000));
      try { c && c.close(); } catch (e) {}
      if ((st.slotSeen || 0) >= t0 || st.slot !== sl || st.host || st.guest) return;
      // the knock did not arrive: take a new address and tell the others at once
      st.slotErr = 'deaf'; try { sl.peer.destroy(); } catch (e) {} if (st.slot === sl) st.slot = null;
      await claimSlot(); try { Cloud.beat(); } catch (e) {}
    } finally { st.probing = false; }
  }
  const lobbyOpen = () => document.visibilityState === 'visible' && !st.guest && ((G && G.phase === 'idle') || ui.overlay === 'net');
  // the lobby lines also carry tournaments and chat, so they are rebuilt during play too when none is open
  setInterval(() => { keepSlot(); if (!st.finding && (lobbyOpen() || (document.visibilityState === 'visible' && lobbyCount() <= 1 && st.slot))) findTables(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepSlot(); if (lobbyOpen()) findTables(); } });
  // a player who keeps the table waiting gets a sound and a note (the host's own seat: on this device)
  function nudge(id, secs) {
    if (id === st.me || id === 'host') { nudged(secs); return; }
    const c = st.conns.get(id); if (c && c.open) { try { c.send({ t: 'nudge', s: secs }); } catch (e) {} }
  }
  /* play together: open a table that is listed in the lobby (if yours is not open yet) and invite the other
     player to the seat opposite you; the two free seats are left for opponents (robots play them meanwhile) */
  // sit at a player's table as an opponent (the user, 2026-12-05: on the player card): their open table if they have one,
  // else they are invited to yours, at an opponent's seat
  async function sitAgainst(name) {
    if (st.guest || (typeof CT !== 'undefined' && CT.tbl && !CT.tbl.watch)) { flash(T('You are already sitting at a table: leave it first.'), 3000); return; }
    // their table: found in the lobby, or (mobile networks often hide it) from their minute record online/<name>
    let tb = (st.tables || []).find(x => x.host && nameKey(x.host) === nameKey(name) && x.k);
    // their record, read now (the list kept here can be a minute old)
    let rec = null; if (!tb && Cloud.on) { try { rec = await Cloud.get('online/' + fbKey(name)); } catch (e) {} }
    if (!rec) rec = (st.cloud && st.cloud.on || []).find(x => x.name && nameKey(x.name) === nameKey(name)) || null;
    if (rec && Date.now() - (rec.ts || 0) > 3 * 60e3) rec = null;
    if (!tb && rec && rec.tbi && rec.tbi.k) tb = { k: rec.tbi.k, host: rec.name, names: rec.tbi.n || {}, pub: !!rec.tbi.pub, solo: 1, cl: 1 };
    if (tb && !st.host) { st.offer = tb; st.msg = ''; st.want = 'opp'; st.sitNow = true; join('room-' + tb.k, myName() || 'Guest', 'opp', null, false, true); return; }
    // playing with robots, but their phone has no table address (it could not reach the connection service): nobody can
    // sit at that table. Say so instead of opening a table of yours unasked
    if (!tb && !st.host && rec && rec.at === 'robots' && rec.tbi && !rec.tbi.k) {
      openOv('net', `<h2>⚔️ ${esc(name)}</h2><p>${T('{0} is playing with robots, but their phone could not open an online table, so nobody can sit at it now. You can open your table and invite them; the invitation reaches them only once their phone connects.', esc(name))}</p><div class="row2"><button class="btn gold" data-sainv="${esc(name)}">📨 ${T('Open my table and invite')}</button><button class="btn closeb" id="oClose">${T('Close')}</button></div>`);
      return;
    }
    // no table of theirs: open yours without the table window and invite them as an opponent
    if (!st.host) { await host(false, true); if (!st.host) return; }
    inviteToTable(name, (SET.seat + 1) % 4);
  }
  async function inviteOpp(name) { closeOv(); if (!st.host) { await host(false, true); if (!st.host) return; } inviteToTable(name, (SET.seat + 1) % 4); }
  async function playWith(name) {
    if (st.guest) { flash(T('Leave the table you are at first'), 2000); return; }
    if (!st.host) { await host(false, true); if (!st.host) return; }
    inviteToTable(name, (SET.seat + 2) % 4);
  }
  // tell the lobby at once what is played here (e.g. a tournament board started)
  const shareInfo = () => { if (st.slot) meshSend(tableInfo()); };
  // a tournament starts: leave this table quietly (host: hand it over, or close it; guest: leave)
  function tourLeave() { try { if (st.host) { if (!handOver(true)) stop(); } else if (st.guest) leave(); } catch (e) {} }
  return { tourLeave, voice, statusOf, quiet, forceRobot, adminKick, lobbyBack, get out() { return !!st.out; }, st, owner, whereIs, shareInfo, kick, nudge, playWith, sitAgainst, inviteOpp, quickWatch, broadcast, send, panel, sit, askOwners, profOf, sysShort, sendChat, tchatHtml, QUICK, openTable: priv => { if (!st.on) host(priv); else panel(); }, peopleHtml, joinInvite, inviteToTable, tourTableResult, myTourSeat, openTourTable, joinTourTable, dmSend, tablesHtml, findTables, pendHtml, lsend, lbot, lobbyOthers, lchatHtml, lobbyCount, quickJoin, boardDone, askNewDeal, scoreHtml, newTour, tourResult, devId, prof, profTxt, tourInvite, tourStart, tourCancel, dailyId, tourBy, ensureDaily, playersHtml, AVATARS, checkName, register, login, suggestNames, cloudSync, cloudSyncSoon, isAdmin, loginsToday, loginStats, visitStats, noteBoard, onlineNow, supSend, supThread, supRead, supReply, supDelete, supInbox, supCheck, adminUsers, adminDelete, adminSetPin, adminWipe, goOffline, pruneKnown, get supNew() { return st.supNew || 0; }, get cvNew() { return st.cvNew || 0; }, get klReq() { return st.klReq || []; }, get cloudBad() { return (st.cloudFail || 0) >= 2; }, convAsk, clubAsk, clubAskDelete, convRequests, convDone, roboErr, roboNote, roboErrs, roboErrDone, roboErrFixed, roboBid, champGet, champPut, ipTag, fbKey, country, leaderHtml, Cloud, nameKey, ruleKey, adminCloseTour, tourAnswer, invitedTo, isMine, openTour, knownNames, lclear, note: t => addChat(null, t), get on() { return st.on; }, get host() { return st.host; }, get guest() { return st.guest; }, get me() { return st.me; } };
})();
