/* ♛ Rıfkı online: its own Firebase project (rifki-38001), apart from BridgePlay's. Anonymous sign-in (REST),
   reads and writes by REST, a table followed live with Server-Sent Events (polling when they cannot open).
   window.RKNET = { uid, get, put, patch, del, listen, serverNow }. The settings below are public (they are in every web page). */
(function () {
  'use strict';
  const CFG = { key: 'AIzaSyCo5ZIyhGV1YYVqRCIrEPZ_C54DygikBOo', db: 'https://rifki-38001-default-rtdb.europe-west1.firebasedatabase.app' };
  const AK = 'rk-auth';
  let A = null, skew = 0;   // the sign-in {uid, tok, rt, exp}; server time − this phone's time
  const loadA = () => { try { return JSON.parse(localStorage.getItem(AK) || 'null'); } catch (e) { return null; } };
  const saveA = () => { try { localStorage.setItem(AK, JSON.stringify(A)); } catch (e) {} };
  // one sign-in at a time: requests that start together (the home page reads several things at once) wait for the same
  // one, instead of each making its own new anonymous user (a phone had five of them)
  let inFlight = null;
  function token() {
    A = A || loadA();
    if (A && A.tok && A.exp > Date.now() + 60000) return Promise.resolve(A.tok);
    if (!inFlight) inFlight = token2().finally(() => { inFlight = null; });
    return inFlight;
  }
  async function token2() {
    A = loadA() || A;   // another tab of this phone may have signed in meanwhile
    if (A && A.tok && A.exp > Date.now() + 60000) return A.tok;
    if (A && A.rt) {
      const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + CFG.key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(A.rt) });
      if (r.ok) { const j = await r.json(); A = { uid: j.user_id, tok: j.id_token, rt: j.refresh_token, exp: Date.now() + (+j.expires_in || 3600) * 1000 }; saveA(); return A.tok; }
      // only a refresh token the server no longer knows makes a new sign-in: anything else (no network, a busy server) is tried
      // again later, so this phone keeps its seats (a new sign-in is a stranger at the table; the user was thrown out)
      let bad = false; try { const j = await r.json(); bad = r.status === 400 && /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|MISSING_REFRESH_TOKEN|INVALID_GRANT_TYPE/.test(JSON.stringify(j)); } catch (e) {}
      if (!bad) throw new Error('refresh ' + r.status);
    }
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + CFG.key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
    if (!r.ok) throw new Error('auth ' + r.status);
    const j = await r.json(); A = { uid: j.localId, tok: j.idToken, rt: j.refreshToken, exp: Date.now() + (+j.expiresIn || 3600) * 1000 }; saveA();
    return A.tok;
  }
  const url = async (p, q) => CFG.db + '/' + p + '.json?auth=' + encodeURIComponent(await token()) + (q ? '&' + q : '');
  async function req(method, p, body, q) {
    const r = await fetch(await url(p, q), { method, headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) { const e = new Error(method + ' ' + p + ' ' + r.status); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  }
  const get = (p, q) => req('GET', p, undefined, q);
  const put = (p, v) => req('PUT', p, v);
  const patch = (p, v) => req('PATCH', p, v);
  const del = p => req('DELETE', p);
  // the server's clock (written and read back once): hearts and seats are judged by it, as the rules are
  async function syncClock(p) {
    try { const t0 = Date.now(); await put(p, { '.sv': 'timestamp' }); const v = await get(p); if (typeof v === 'number') skew = v - (t0 + Date.now()) / 2; } catch (e) {}
  }
  const serverNow = () => Date.now() + skew;
  /* follow one path live: onData(tree) on every change. Returns stop(). SSE first; polling every 2.5 s if it fails */
  function listen(p, onData) {
    let tree = null, es = null, stopped = false, poll = null, fails = 0;
    const setAt = (path, data) => {
      if (path === '/' || path === '') { tree = data; return; }
      const ks = path.split('/').filter(Boolean); if (tree == null || typeof tree !== 'object') tree = {};
      let o = tree; for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
      const last = ks[ks.length - 1]; if (data == null) delete o[last]; else o[last] = data;
    };
    const pollGo = () => { if (poll || stopped) return; const f = async () => { try { tree = await get(p); onData(tree); } catch (e) {} }; f(); poll = setInterval(f, 2500); };
    const open = async () => {
      if (stopped) return;
      if (typeof EventSource === 'undefined' || fails > 3) return pollGo();
      let u; try { u = await url(p); } catch (e) { fails++; setTimeout(open, 3000); return; }
      es = new EventSource(u);
      const on = ev => { try { const d = JSON.parse(ev.data); if (d) { setAt(d.path, d.data); onData(tree); } fails = 0; } catch (e) {} };
      es.addEventListener('put', on);
      es.addEventListener('patch', ev => { try { const d = JSON.parse(ev.data); for (const k in (d.data || {})) setAt((d.path === '/' ? '' : d.path) + '/' + k, d.data[k]); onData(tree); } catch (e) {} });
      es.addEventListener('auth_revoked', () => { es.close(); A && (A.exp = 0); open(); });
      es.addEventListener('cancel', () => { es.close(); fails++; setTimeout(open, 3000); });
      es.onerror = () => { if (es.readyState === 2) { fails++; setTimeout(open, 3000); } };
    };
    open();
    return () => { stopped = true; if (es) es.close(); if (poll) clearInterval(poll); };
  }
  window.RKNET = { uid: () => (A || loadA() || {}).uid || '', ready: token, get, put, patch, del, listen, syncClock, serverNow, CFG };
})();
