/* BridgeGate — online club tournaments, played in BridgePlay (pairs against each other, each at home).
   The club's director sets one up here: its name, the day and the start time, the number of boards and the boards in
   each round, MP or IMP, the base system and the conventions everyone (robots too) bids with, and whether it comes
   back every week. Players register as pairs in BridgePlay; a player without a partner goes on the "looking for a
   partner" list, and the director can pair two of them here.
   Kept in the database at ot/<club>/<id>: info, pairs/<pair> { a, b, ka, kb, d }, seek/<player key> { n, d }.
   d = the start of the occurrence registered for (a weekly tournament has a new one each week). */
'use strict';
const OT = { list: null, meta: null, busy: false };
const otRoot = () => FB_BASE.replace(/\/gate$/, '');
async function otUrl(p) { const token = await authToken(); return otRoot() + '/ot/' + encodeURIComponent(CLUB_ID) + (p || '') + '.json' + (token ? '?auth=' + token : ''); }
// the next start of a tournament: its date, or for a weekly one the first week whose start is not more than 4 hours ago
function otNext(i) { let t = +i.at || 0; if (i.rep) while (t + 4 * 3600e3 < Date.now()) t += 7 * 864e5; return t; }
const otWhen = t => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
async function otLoad() {
  try { const r = await fetch(await otUrl(''), { cache: 'no-store' }); OT.list = r.ok ? (await r.json()) || {} : {}; OT.ok = r.ok; OT.at = Date.now(); } catch (e) { OT.list = OT.list || {}; OT.ok = false; }
}
// the director's page (any tab): the club's online tournaments read again every 20 seconds, for the robots and the club's tabs
async function otFresh() { if (CLUB_ID && document.getElementById('adminContent') && (!OT.list || Date.now() - (OT.at || 0) > 20e3)) await otLoad(); }
// the systems and conventions, as the boards made automatically know them (kulupler/dealgen.js)
function otMeta() {
  if (OT.meta) return Promise.resolve(OT.meta);
  return new Promise(res => { let w; try { w = new Worker('dealgen.js'); } catch (e) { res(null); return; }
    w.onmessage = e => { if (e.data && e.data.meta) { OT.meta = e.data.meta; w.terminate(); res(OT.meta); } };
    w.postMessage({ meta: true }); setTimeout(() => res(OT.meta), 8000); });
}
const OT_MOV = { mitchell: 'Mitchell — NS fixed, EW moves', howell: 'Howell — all pairs move', barometer: 'Barometer — every table plays the same boards each round, then the pairs move', swiss: 'Swiss — pairings adapt to standings each round' };
// the form of an online tournament (also in Tournament Setup under 🌐 Online): what is played first, then when and how
function otFormHtml(M, ed) {
  const d0 = new Date(Date.now() + 864e5), ymd = d0.toISOString().slice(0, 10);
  if (ed) setTimeout(() => {   // a tournament to change: its values in the form
    const set = (id, v) => { const e = document.getElementById(id); if (e && v != null) e.value = v; }, at = new Date(otNext(ed));
    set('otSys', ed.sys); set('otName', ed.n); set('otDay', at.getFullYear() + '-' + String(at.getMonth() + 1).padStart(2, '0') + '-' + String(at.getDate()).padStart(2, '0')); set('otTime', String(at.getHours()).padStart(2, '0') + ':' + String(at.getMinutes()).padStart(2, '0'));
    set('otBpr', ed.bpr); set('otPlayers', ed.np || 16); set('otRounds', Math.max(1, Math.round((ed.b || 18) / (ed.bpr || 3)))); set('otMov', ed.mov || 'howell');
    const t = OT.list && OT.list[OT.edit], run = t && t.run && t.run[otNext(ed)];
    if (run && run.plan) {
      for (const id of ['otDay', 'otTime', 'otRounds', 'otBpr', 'otMov']) { const e = document.getElementById(id); if (e) e.disabled = true; }
      const e = document.getElementById('otTime'), note = document.createElement('div');
      note.style.cssText = 'font-size:0.75rem;color:var(--gold);margin:4px 0;'; note.innerHTML = '🟢 <span>The tournament is under way: the day, the time, the boards and the movement stay as they are (the tables already made); the other changes are saved without starting again.</span>';
      if (e) e.closest('.field-row').after(note);
    }
    const ck = (id, v) => { const e = document.getElementById(id); if (e) e.checked = !!v; }; ck('otRep', ed.rep); ck('otWatch', ed.watch);
    document.querySelectorAll('[data-otconv]').forEach(x => { x.checked = (ed.conv || []).includes(x.dataset.otconv); });
    otPreview();
  }, 0);
  return `<div class="field-row">
        <div class="field"><label>Number of Players</label><input type="number" id="otPlayers" value="16" min="4" max="120" step="2" oninput="otPreview()"><div style="font-size:0.72rem;color:var(--text3);margin-top:3px;" id="otPHint"></div></div>
        <div class="field"><label>Boards per Round</label><input type="number" id="otBpr" value="3" min="1" max="8" oninput="otPreview()"></div>
      </div>
      <div class="field"><label>Number of Rounds</label><input type="number" id="otRounds" value="6" min="1" max="20" oninput="otPreview()"><div style="font-size:0.72rem;color:var(--text3);margin-top:3px;" id="otCalc"></div></div>
      <div class="field"><label>Movement</label><select id="otMov" onchange="otPreview()">${Object.entries(OT_MOV).map(([k, n]) => `<option value="${k}" ${k === 'howell' ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <div style="font-size:0.72rem;color:var(--text3);margin-top:3px;">Mitchell: NS fixed, EW moves; the boards go round the tables, so each table plays its own boards. Howell: everyone moves; the boards go round the tables too. Barometer: like Howell, but every round all the tables play the same boards at the same time (one copy of the boards per table). Swiss: the pairing is made again from the standings after every round; all the tables play the same boards. In Mitchell, Howell and Barometer the North-South pair of table 1 stays seated (e.g. for a player in a wheelchair).</div>
        <div style="font-size:0.72rem;color:var(--text3);margin-top:3px;">The pairs register in BridgePlay; an odd number of pairs gets a robot pair, a pair can also play with a robot partner.</div></div>
      <div class="field"><label>Scoring</label><select id="otSc" onchange="otPreview()"><option value="both">IMP - MP</option></select></div>
      <div class="field"><label>Hand file (optional)</label><input type="file" id="otDeals" accept=".pbn,.lin,.bri,.dup,.dlm,.dge,.rbn,.rbx,.csv,.txt" onchange="otDealsFile(this)"><div id="otDealsInfo" style="font-size:0.72rem;color:var(--text3);margin-top:3px;">${ed && ed.deals ? '✅ ' + ed.deals.length + ' <span>boards from the hand file</span>' : '<span>The boards of a dealing machine (Duplimate BRI / DUP, Dealer4 DLM, DGE) or a PBN / LIN file: the evening is played with them. Without a file the boards are dealt at random.</span>'}</div></div>
      <div style="margin:12px 0 4px;padding-top:10px;border-top:1px solid var(--border);font-size:0.72rem;color:var(--text3);text-transform:uppercase;letter-spacing:1px;">🌐 <span>Online (from home)</span></div>
      <div class="field"><label>Base system</label><select id="otSys" onchange="otPreview()">${M.systems.map(s => `<option value="${s.k}">${cleanData(s.n)}</option>`).join('')}</select></div>
      <div style="font-size:0.78rem;color:var(--text2);margin:6px 0 2px;">Conventions everyone plays (the robots too):</div>
      <div style="max-height:220px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:6px;">${M.convs.filter(x => x.basic).map(x => `<label style="display:block;"><input type="checkbox" data-otconv="${x.k}" onchange="otPreview()"> ${cleanData(x.n)}</label>`).join('')}${M.convs.filter(x => !x.basic).map(x => `<label style="display:block;"><input type="checkbox" data-otconv="${x.k}" onchange="otPreview()"> ${cleanData(x.n)}</label>`).join('')}</div>
      <div class="field"><label>Name</label><input id="otName" maxlength="60" placeholder="Empty: the system and the conventions" oninput="otPreview()"></div>
      <div class="field-row"><div class="field"><label>Day</label><input id="otDay" type="date" value="${ymd}" onchange="otPreview()"></div><div class="field"><label>Start time</label><input id="otTime" type="time" value="19:00" onchange="otPreview()"></div></div>
      <label style="display:block;margin:6px 0;"><input id="otRep" type="checkbox" onchange="otPreview()"> 🔁 <span>Every week at this time</span></label>
      <label style="display:block;margin:6px 0;"><input id="otWatch" type="checkbox" checked> 👁 <span>Spectator mode: players may watch the tables</span></label>
      <div id="otPrev" class="card" style="margin:8px 0;background:var(--bg3,rgba(0,0,0,.05));"></div>
      ${ed ? '' : `<button class="btn btn-green btn-full" style="margin-top:6px;" onclick="otStartOpen()">▶ <span>Start now — empty seats are played by robots</span></button>
      <div style="font-size:0.72rem;color:var(--text3);margin:4px 0 8px;">No registration: the players sit down in BridgePlay (Clubs → this club → 🌐 Online); a player who comes later takes a robot's seat.</div>`}
      <button class="btn btn-gold btn-full" style="margin-top:6px;" onclick="otSave()">${ed ? '💾 <span>Save the changes</span>' : '🚀 <span>Create Tournament</span>'}</button>`;
}
// the form read: what the tournament will be called and how it is played
function otRead() {
  const v = id => (document.getElementById(id) || {}).value || '', M = OT.meta || { systems: [], convs: [] };
  const conv = [...document.querySelectorAll('[data-otconv]')].filter(x => x.checked).map(x => x.dataset.otconv);
  const sysN = ((M.systems.find(x => x.k === v('otSys')) || {}).n || v('otSys')).replace(/ \(.*\)$/, '');
  const auto = sysN + (conv.length ? ' · ' + conv.map(k => (M.convs.find(x => x.k === k) || {}).n || k).join(', ') : '');
  return { deals: OT.deals || (OT.edit && OT.list && OT.list[OT.edit] && OT.list[OT.edit].info.deals) || null, n: (v('otName').trim() || auto).slice(0, 60), at: Date.parse(v('otDay') + 'T' + (v('otTime') || '19:00')), bpr: Math.min(8, Math.max(1, +v('otBpr') || 3)), b: Math.min(8, Math.max(1, +v('otBpr') || 3)) * Math.min(20, Math.max(1, +v('otRounds') || 6)),
    sc: 'both', sys: v('otSys') || 'sayc', conv, mov: OT_MOV[v('otMov')] ? v('otMov') : 'howell', rep: (document.getElementById('otRep') || {}).checked ? 1 : 0, watch: (document.getElementById('otWatch') || {}).checked ? 1 : 0, sysN, np: Math.min(120, Math.max(4, +v('otPlayers') || 16)) };
}
// the line shown before saving: "SAYC · RKCB 0314, Stayman · Sat 14 Nov 20:00 / 18 boards · 3 boards a round · MP · Howell"
window.otPreview = function () {
  const el = document.getElementById('otPrev'); if (!el) return;
  const i = otRead(), M = OT.meta || { convs: [] }, c = document.getElementById('otCalc');
  if (c) c.textContent = '→ ' + i.bpr + ' × ' + (i.b / i.bpr) + ' = ' + i.b + ' ' + (window.i18nText ? i18nText('boards') : 'boards');
  const ph = document.getElementById('otPHint'); if (ph) ph.textContent = '→ ' + Math.floor(i.np / 2) + ' ' + otL('pairs') + ' · ' + Math.ceil(i.np / 4) + ' ' + otL('tables') + (i.np % 4 ? ' (' + otL('a robot pair at one') + ')' : '');
  el.innerHTML = `<b>${cleanData(i.n)}</b>${i.at ? ' · ' + otWhen(i.at) : ''}${i.rep ? ' · 🔁' : ''}<div style="font-size:0.8rem;">${i.np} <span>players</span> · ${i.b} <span>boards</span> · ${i.bpr} <span>boards a round</span> · ${(i.sc === 'imp' ? 'IMP' : i.sc === 'both' ? 'IMP - MP' : 'MP')} · ${cleanData(i.sysN)}${i.conv.length ? ' · ' + i.conv.map(k => cleanData((M.convs.find(x => x.k === k) || {}).n || k)).join(', ') : ''} · ${cleanData(OT_MOV[i.mov].split(' — ')[0])}</div>`;
};
// Tournament Setup with 🌐 Online chosen: the online tournament's form in place of the club room's
let setupOnline = false;
window.setSetupOnline = function (on) { setupOnline = !!on; OT.edit = null; otRerender(); };
// the whole setup drawn again (the form too): another tournament to change, saved, cancelled
function otRerender() { OT.force = true; renderAdminTab(); }
// only the tournaments' list above the form (registrations, live state)
async function otManageRefresh() {
  const m = document.getElementById('otManage'); if (!m) return;
  if (m.querySelector('[id^=otpf-] input')) return;   // a pair being changed there
  await otLoad(); m.innerHTML = otManageHtml(OT.meta || { systems: [], convs: [] });
}
const otRefresh = () => { if (adminTab === 'setup' && setupOnline) renderAdminTab(); };
// Tournament Setup with "Online (from home)": the club's online tournaments (to change, start now, players), then the form
function otSetupCard() {
  setTimeout(async () => {
    await Promise.all([otLoad(), otMeta()]);
    const box = document.getElementById('otSetupBox'); if (!box) return;
    const M = OT.meta || { systems: [{ k: 'sayc', n: 'SAYC' }], convs: [] }, ed = OT.edit && OT.list && OT.list[OT.edit] && OT.list[OT.edit].info;
    const orph = otOrphan();
    box.innerHTML = (orph ? `<div class="card"><b>🌐 ${cleanData(orph.name || '')}</b> <small>· 🟢 <span>Round</span> ${orph.currentRound || '?'}/${orph.roundCount || '?'}</small><div style="font-size:0.78rem;color:var(--text2);margin:4px 0 8px;"><span>This tournament is still shown at the club, but its online tournament is gone.</span></div><button class="btn btn-sm btn-red" onclick="otOrphanDelete()">🗑 <span>Delete</span></button></div>` : '') + `<div id="otManage">${otManageHtml(M)}</div>` + '' + `<div class="card" id="otFormBox"><div class="card-title">${ed ? '✏️ <span>Change the tournament</span>' : '<span>⚙️</span> <span>Tournament Setup</span>'}</div>${otFormHtml(M, ed)}${ed ? '<div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;"><button class="btn btn-sm" onclick="setSetupOnline(true)">✖ <span>Cancel</span></button><button class="btn btn-sm btn-red" onclick="otDelete(OT.edit)">🗑 <span>Delete</span></button></div>' : ''}</div>`;
    otPreview();
    clearTimeout(OT.liveT); OT.liveT = setTimeout(function again() { if (!(adminTab === 'setup' && setupOnline)) return; otManageRefresh(); OT.liveT = setTimeout(again, 20000); }, 20000);   // only the list above the form   // new registrations and the live state, every 20 seconds
  }, 0);
  return `<div class="card"><div class="card-title" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span>⚙️</span> Tournament Setup
      <span style="margin-left:auto;display:flex;gap:6px;"><button class="btn btn-sm" onclick="setSetupOnline(false)">🏛 <span>At the club</span></button><button class="btn btn-sm btn-gold" disabled>🌐 <span>Online (from home)</span></button></span></div>
    <div style="font-size:0.78rem;color:var(--text2);margin-bottom:8px;">Played in BridgePlay: pairs against each other, each at home. Players register as pairs in BridgePlay and see the tournament there and here before it starts.</div></div>
    <div id="otSetupBox">⏳</div>`;
}
// the state of an evening: each round's tables with the boards finished there
function otLiveHtml(t, d) {
  const run = t.run && t.run[d], P = run && run.plan && (otP() ? otP().ctFill(otP().ctSeatsApply ? otP().ctSeatsApply(run.plan, run.seats) : run.plan, run.t) : run.plan); if (!P) return '';
  const T_ = run.t || {}, done = (r, ti) => Object.values((T_[r + '_' + ti] || {}).res || {}).filter(Boolean).length;
  const cur = P.rounds.findIndex((tb, r) => tb.some((x, ti) => done(r, ti) < P.bpr));
  const pn = p => p.robot ? '🤖' : cleanData(p.a || '🤖') + ' – ' + cleanData(p.b || '🤖');   // an open evening's empty seat: the robot
  return `<div style="margin-top:6px;font-size:0.8rem;"><b>🟢 <span>Live</span></b> · ${cur < 0 ? '🏁 <span>Finished</span>' : '<span>Round</span> ' + (cur + 1) + '/' + P.rounds.length}
    ${P.rounds.map((tb, r) => r < Math.max(0, cur) - 1 || (cur >= 0 && r > cur) ? '' : `<div style="margin-top:4px;"><span>Round</span> ${r + 1}: ${tb.map(([a, b], ti) => { const n = done(r, ti); return `<span style="display:inline-block;margin:2px 6px 2px 0;padding:2px 6px;border-radius:6px;background:${n >= P.bpr ? 'rgba(31,122,46,.18)' : 'rgba(212,160,23,.2)'};"><span>Table</span> ${ti + 1}: ${pn(P.pairs[a])} / ${pn(P.pairs[b])} · ${n}/${P.bpr}</span>`; }).join('')}</div>`).join('')}</div>`;
}
// the tournaments: what is played, the pairs (change a player, remove, add), the partner search, live, and the buttons
function otManageHtml(M) {
  const L = Object.entries(OT.list || {}).filter(([, t]) => t && t.info).sort((a, b) => otNext(a[1].info) - otNext(b[1].info));
  if (!L.length) return '';
  return L.map(([id, t]) => {
    const i = t.info, d = otNext(i), started = !!(t.run && t.run[d] && t.run[d].plan);
    const P = Object.entries(t.pairs || {}).filter(([, p]) => p && p.d === d), S = Object.entries(t.seek || {}).filter(([, p]) => p && p.d === d);
    return `<div class="card"><b>🌐 ${cleanData(i.n)}</b> <small>· ${otWhen(d)}${i.rep ? ' · 🔁 <span>every week</span>' : ''}${started ? ' · 🟢 <span>Started</span>' : ''}</small>
      <div style="font-size:0.78rem;color:var(--text2);">${i.b} <span>boards</span> · ${i.bpr} <span>boards a round</span> · ${(i.sc === 'imp' ? 'IMP' : i.sc === 'both' ? 'IMP - MP' : 'MP')} · ${cleanData((M.systems.find(x => x.k === i.sys) || {}).n || i.sys)}${(i.conv || []).length ? ' · ' + (i.conv || []).map(k => cleanData((M.convs.find(x => x.k === k) || {}).n || k)).join(', ') : ''} · ${cleanData((OT_MOV[i.mov] || OT_MOV.howell).split(' — ')[0])}${i.watch ? ' · 👁' : ''}</div>
      <div style="margin-top:6px;"><b>${P.length}</b> <span>pairs registered</span></div>
      ${P.map(([pid, p], k) => `<div style="display:flex;align-items:center;gap:6px;margin:2px 0;" id="otp-${id}-${pid}">${k + 1}. ${cleanData(p.a)} – ${cleanData(p.b)} <button class="btn btn-sm" onclick="otPairForm('${id}','${pid}')">✏️</button>${started ? '' : `<button class="btn btn-sm btn-red" onclick="otPairDel('${id}','${pid}')">🗑</button>`}</div>`).join('')}
      ${started ? '' : `<div style="margin-top:4px;"><button class="btn btn-sm" onclick="otPairForm('${id}','')">➕ <span>Add a pair</span></button></div>`}<div id="otpf-${id}"></div>
      ${S.length ? `<div style="margin-top:4px;">🔎 <span>Looking for a partner</span>: ${S.map(([k, p]) => `<label style="margin-right:8px;"><input type="checkbox" data-otseek="${id}|${cleanData(k)}|${cleanData(p.n)}"> ${cleanData(p.n)}</label>`).join('')}<button class="btn btn-sm" onclick="otPairUp('${id}',${d})">🤝 <span>Pair the two ticked</span></button></div>` : ''}
      ${otLiveHtml(t, d)}
      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">${started ? '' : `<button class="btn btn-sm btn-gold" onclick="otStartNow('${id}')">▶ <span>Start now</span></button>`}<button class="btn btn-sm" onclick="otEdit('${id}')">✏️ <span>Change</span></button>${started ? `<button class="btn btn-sm btn-gold" onclick="otOpenRes('${id}',${d},'live')">👁 <span>Watch</span></button>` : ''}<button class="btn btn-sm" onclick="otResults('${id}')">📊 <span>Results</span></button><button class="btn btn-sm" onclick="otRefresh()">🔄</button><button class="btn btn-sm btn-red" onclick="otDelete('${id}')">🗑 <span>Delete</span></button></div></div>`;
  }).join('');
}
window.otEdit = function (id) { OT.edit = id; otRerender(); setTimeout(() => { const f = document.getElementById('otSys'); if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 300); };
const otPut = async (p, v, m) => { const r = await fetch(await otUrl(p), { method: m || 'PUT', headers: { 'Content-Type': 'application/json' }, body: v === undefined ? undefined : JSON.stringify(v) }); if (!r.ok) throw new Error(r.status); };
// the registrations of the occurrence old go to the occurrence nw (a new day or time, or started now)
async function otMove(id, old, nw) {
  if (old === nw) return; const t = (OT.list || {})[id] || {};
  for (const [pid, p] of Object.entries(t.pairs || {})) if (p && p.d === old) await otPut('/' + id + '/pairs/' + pid + '/d', nw);
  for (const [k, p] of Object.entries(t.seek || {})) if (p && p.d === old) await otPut('/' + id + '/seek/' + encodeURIComponent(k) + '/d', nw);
}
window.otSave = async function () {
  if (OT.busy) return;
  const f = otRead(), { n } = f, ed = OT.edit && OT.list && OT.list[OT.edit];
  const run0 = ed && ed.run && ed.run[otNext(ed.info)], started = !!(run0 && run0.plan);
  // under way: the start stays as it is; the same day and minute as before: the start to the second kept too
  const at = ed && (started || Math.floor(f.at / 6e4) === Math.floor(otNext(ed.info) / 6e4)) ? ed.info.at : f.at;
  if (!at || (!ed && at < Date.now())) { toast('❌ The start must be in the future'); return; }
  if (f.deals && f.deals.length < f.b) { toast('❌ ' + otL('The hand file has fewer boards than the tournament')); return; }
  const info = { ...(ed ? ed.info : {}), ...(f.deals ? { deals: f.deals.slice(0, f.b) } : {}), n, at, b: f.b, bpr: f.bpr, np: f.np, sc: f.sc, sys: f.sys, conv: f.conv, mov: f.mov, rep: f.rep, watch: f.watch,
    st: ed ? ed.info.st || 'reg' : 'reg', cn: String(CLUB_NAME || '').slice(0, 40), by: String((me() || {}).name || '').slice(0, 20), ts: ed ? ed.info.ts || Date.now() : Date.now() };
  OT.busy = true;
  try {
    const id = OT.edit || Date.now().toString(36), old = ed ? otNext(ed.info) : 0;
    await otPut('/' + id + '/info', info);
    if (ed) await otMove(id, old, otNext(info));   // the pairs registered stay registered at the new time
    toast('✅ Saved'); OT.edit = null; OT.deals = null; otRerender();
  } catch (e) { toast('❌ Could not save'); } finally { OT.busy = false; }
};
// start now: the start is set to now and the evening's plan is made at once (from the pairs registered)
/* 🌐 Online started at once (2026-11-27): no registration — the plan's pairs start empty (robots), the players sit down in
   BridgePlay and take the robots' seats; the evening is the club's like any online one (results, the club's tabs) */
window.otStartOpen = async function () {
  if (OT.busy) return;
  const f = otRead(), P = otP();
  if (f.deals && f.deals.length < f.b) { toast('❌ ' + otL('The hand file has fewer boards than the tournament')); return; }
  if (!P || !P.ctMakePlan) { toast('❌ Open it from BridgePlay (Clubs)'); return; }
  if (!await otAsk(otL('Start the tournament now?'))) return;
  const at = Date.now() - 1000, id = Date.now().toString(36);
  const info = { ...(f.deals ? { deals: f.deals.slice(0, f.b) } : {}), n: f.n, at, b: f.b, bpr: f.bpr, np: f.np, sc: f.sc, sys: f.sys, conv: f.conv, mov: f.mov, rep: 0, watch: f.watch, open: true,
    st: 'reg', cn: String(CLUB_NAME || '').slice(0, 40), by: String((me() || {}).name || '').slice(0, 20), ts: Date.now() };
  OT.busy = true;
  try {
    await otPut('/' + id + '/info', info);
    const plan = P.ctMakePlan({ id, d: at, i: info, pairs: [] });
    if (plan) await otPut('/' + id + '/run/' + at, plan, 'PATCH');
    toast('▶ ' + otL('Started')); OT.list = null; renderAdminTab(); if (P.ctLoad) P.ctLoad(true);
  } catch (e) { toast('❌ Could not start'); } finally { OT.busy = false; }
};
// the TD console's Online (from home): an open evening that starts now, robots in the empty seats (the TD's own system)
window.otStartQuick = async function (o) {
  if (OT.busy) return false;
  const P = otP(); if (!P || !P.ctMakePlan) { toast('❌ Open it from BridgePlay (Clubs)'); return false; }
  if (!await otAsk(otL('Start the tournament now?'))) return false;
  let sys = 'sayc'; try { const pr = P.Net && P.Net.prof && P.Net.prof(); if (pr && pr.sys) sys = pr.sys; } catch (e) {}
  const M = OT.meta || { systems: [] }, sysN = ((M.systems.find(x => x.k === sys) || {}).n || sys).replace(/ \(.*\)$/, '');
  const bpr = Math.min(8, Math.max(1, +o.bpr || 3)), b = Math.max(bpr, +o.b || bpr * 6), np = Math.min(120, Math.max(4, +o.np || 8));
  const at = Date.now() - 1000, id = Date.now().toString(36);
  const info = { n: ('Online · ' + sysN).slice(0, 60), at, b, bpr, np, sc: 'both', sys, conv: [], mov: OT_MOV[o.mov] ? o.mov : 'howell', rep: 0, watch: 1, open: true,
    st: 'reg', cn: String(CLUB_NAME || '').slice(0, 40), by: String((me() || {}).name || '').slice(0, 20), ts: Date.now() };
  OT.busy = true;
  try {
    await otPut('/' + id + '/info', info);
    const plan = P.ctMakePlan({ id, d: at, i: info, pairs: [] });
    if (plan) await otPut('/' + id + '/run/' + at, plan, 'PATCH');
    toast('▶ ' + otL('Started')); OT.list = null; if (P.ctLoad) P.ctLoad(true); return true;
  } catch (e) { toast('❌ Could not start'); return false; } finally { OT.busy = false; }
};
window.otStartNow = async function (id) {
  const t = (OT.list || {})[id]; if (!t || !await otAsk(otL('Start the tournament now?'))) return;
  const old = otNext(t.info), nw = Date.now() - 1000, P = otP();
  try {
    await otPut('/' + id + '/info/at', nw);
    await otMove(id, old, nw);
    if (P) {
      const pairs = Object.entries(t.pairs || {}).filter(([, p]) => p && p.d === old).map(([pid, p]) => ({ pid, ...p, d: nw }));
      const plan = pairs.length ? P.ctMakePlan({ id, d: nw, i: { ...t.info, at: nw }, pairs }) : null;
      if (plan) await otPut('/' + id + '/run/' + nw, plan, 'PATCH');
    }
    toast('▶ Started'); renderAdminTab(); if (P && P.ctLoad) P.ctLoad(true);
  } catch (e) { toast('❌ Could not start'); }
};
// the club's own copy of an online evening (otMirror: the top bar's round, Players, Tables, Boards …) away with it
async function otClearMirror(ids) {
  const st = getState(), o = st && st.online; if (!o || (ids && !ids.includes(o.tid))) return;
  await Promise.all(['state', 'pairs', 'boards', 'movements', 'approvals', 'hands', 'dd', 'tableLocks'].map(k => DB.del(k)));
  Object.keys(_cache).filter(k => k !== 'playerdb').forEach(k => delete _cache[k]);
  if (typeof refreshTopbar === 'function') refreshTopbar();
}
// an evening still shown at the club (the copy) whose online tournament is gone
const otOrphan = () => { const st = getState(), o = st && st.online; return OT.ok && o && o.tid && !(OT.list || {})[o.tid] && st.status !== 'finished' ? st : null; };
window.otOrphanDelete = async function () {
  const st = otOrphan(); if (!st) return;
  if (!await otAsk(otL('Delete this online tournament with its registrations?') + '<br><b>' + cleanData(st.name || '') + '</b>')) return;
  try { await otPut('/' + st.online.tid, undefined, 'DELETE'); } catch (e) {}
  try { await otClearMirror(); toast('🗑'); OT.edit = null; await otLoad(); renderAdminTab(); } catch (e) { toast('❌ Could not delete'); }
};
// every test tournament of this club away (the real ones are not touched)
window.otDelete = async function (id) {
  if (!await otAsk(otL('Delete this online tournament with its registrations?'))) return;
  try { await otPut('/' + id, undefined, 'DELETE'); await otClearMirror([id]); toast('🗑'); OT.edit = null; await otLoad(); renderAdminTab(); } catch (e) { toast('❌ Could not delete'); }
};
// a player's key as BridgePlay keeps it (a robot partner has none)
const otKey = n => /^robot$/i.test(String(n).trim()) ? '' : (otP() && otP().Net && otP().Net.ruleKey ? otP().Net.ruleKey(n) : String(n).trim().toLowerCase());
// a pair: its two players (to add one, or to change a player — once started, the new player takes the seats)
window.otPairForm = function (id, pid) {
  const t = (OT.list || {})[id], p = pid && t.pairs[pid], box = document.getElementById('otpf-' + id); if (!box) return;
  box.innerHTML = `<div class="field-row" style="margin-top:6px;"><div class="field"><label>1</label><input id="otpa-${id}" maxlength="20" value="${p ? cleanData(p.a) : ''}"></div><div class="field"><label>2</label><input id="otpb-${id}" maxlength="20" value="${p ? cleanData(p.b) : ''}" placeholder="Robot"></div></div>
    <div style="font-size:0.72rem;color:var(--text3);">The players' names in BridgePlay (Robot for a robot partner).</div>
    <button class="btn btn-sm btn-gold" onclick="otPairSave('${id}','${pid || ''}')">💾 <span>Save</span></button> <button class="btn btn-sm" onclick="document.getElementById('otpf-${id}').innerHTML=''">✖</button>`;
};
window.otPairSave = async function (id, pid) {
  const t = (OT.list || {})[id], d = otNext(t.info), A = (document.getElementById('otpa-' + id).value || '').trim().slice(0, 20), Bn = (document.getElementById('otpb-' + id).value || '').trim().slice(0, 20) || 'Robot';
  if (!A) { toast('❌ Name'); return; }
  const old = pid && t.pairs[pid], np = { a: A, b: Bn, ka: otKey(A), kb: otKey(Bn), d, ts: old ? old.ts || Date.now() : Date.now() };
  try {
    await otPut('/' + id + '/pairs/' + (pid || Date.now().toString(36)), np);
    // started: the plan's pair gets the new players, and they may write at every table that pair plays
    const run = t.run && t.run[d];
    if (old && run && run.plan) {
      const k = run.plan.pairs.findIndex(q => q.ka === old.ka && q.kb === old.kb && !q.robot);
      if (k >= 0) {
        await otPut('/' + id + '/run/' + d + '/plan/pairs/' + k, { a: np.a, b: np.b, ka: np.ka, kb: np.kb });
        const add = {}; (run.plan.mov === 'swiss' ? [...Array(run.plan.nr || 1).keys()].map(r => run.plan.rounds[0]) : run.plan.rounds).forEach((tb, r) => tb.forEach(([x, y], ti) => { if (run.plan.mov === 'swiss' || x === k || y === k) { add[r + '_' + ti] = {}; for (const key of [np.ka, np.kb]) if (key) add[r + '_' + ti][key] = 1; } }));
        for (const [tbl, ks] of Object.entries(add)) if (Object.keys(ks).length) await otPut('/' + id + '/run/' + d + '/m/' + tbl, ks, 'PATCH');
      }
    }
    toast('✅ ' + A + ' – ' + Bn); renderAdminTab();
  } catch (e) { toast('❌ Could not save'); }
};
window.otPairDel = async function (id, pid) {
  const p = ((OT.list || {})[id] || {}).pairs[pid]; if (!p || !await otAsk(otL('Remove this pair?') + '<br><b>' + cleanData(p.a) + ' – ' + cleanData(p.b) + '</b>')) return;
  try { await otPut('/' + id + '/pairs/' + pid, undefined, 'DELETE'); renderAdminTab(); } catch (e) { toast('❌'); }
};
// two players looking for a partner become a pair
window.otPairUp = async function (id, d) {
  const S = [...document.querySelectorAll('[data-otseek^="' + id + '|"]')].filter(x => x.checked).map(x => x.dataset.otseek.split('|'));
  if (S.length !== 2) { toast('❌ Tick two players'); return; }
  const [[, ka, a], [, kb, b]] = S;
  try {
    await otPut('/' + id + '/pairs/' + Date.now().toString(36), { a, b, ka, kb, d, ts: Date.now() });
    for (const k of [ka, kb]) await otPut('/' + id + '/seek/' + encodeURIComponent(k), undefined, 'DELETE');
    toast('🤝 ' + a + ' – ' + b); renderAdminTab();
  } catch (e) { toast('❌ Could not pair'); }
};
// the club gate (players): the online tournaments of every club coming up, with the pairs registered
async function otUpcomingHtml() {
  let all = {};
  try { const token = await authToken(); const r = await fetch(otRoot() + '/ot.json' + (token ? '?auth=' + token : ''), { cache: 'no-store' }); all = r.ok ? (await r.json()) || {} : {}; } catch (e) {}
  const L = [];
  for (const [club, T] of Object.entries(all)) for (const [id, t] of Object.entries(T || {})) {
    if (!t || !t.info) continue; const d = otNext(t.info); if (d + 4 * 3600e3 < Date.now() || d - Date.now() > 14 * 864e5) continue;
    L.push({ club, id, i: t.info, d, n: Object.values(t.pairs || {}).filter(p => p && p.d === d).length });
  }
  if (!L.length) return '';
  L.sort((a, b) => a.d - b.d);
  return `<div style="font-size:0.72rem;color:var(--text3);margin:8px 0 4px;">🌐 Online club tournaments</div>` + L.map(x => `<div class="bg-entry" style="padding:8px 10px;"><b>🏛 ${cleanData(x.i.cn || x.club)} — ${cleanData(x.i.n)}</b><div style="font-size:0.78rem;">${otWhen(x.d)} · ${x.n} <span>pairs registered</span>${x.i.rep ? ' · 🔁' : ''}</div><div style="font-size:0.72rem;color:var(--text3);">Register as a pair on BridgePlay's home page.</div></div>`).join('');
}

// the results, double dummy, rating and watching are worked out by BridgePlay (the page the clubs program runs in)
window.otResults = function (id) {
  const P = window.parent; if (!P || P === window || typeof P.ctShowResults !== 'function') { toast('❌'); return; }
  P.CT.adminView = true;   // the director may always watch
  P.ctLoad(true).then(() => { if (typeof P.closeClubs === 'function') P.closeClubs(); P.ctShowResults(CLUB_ID, id); });
};


/* ---- the other admin tabs for the online tournaments (Movement, Tables, Boards, History, Log) ----
   The plan, the scores and the double dummy are BridgePlay's own (the page the clubs program runs in). */
const otP = () => (window.parent && window.parent !== window && typeof window.parent.ctScore === 'function') ? window.parent : null;
// the evenings of this club: started ones (with their plan) newest first, and the next one coming up
function otEvenings() {
  const out = [];
  for (const [id, t] of Object.entries(OT.list || {})) {
    if (!t || !t.info) continue;
    for (const [d, run] of Object.entries(t.run || {})) if (run && run.plan) out.push({ id, d: +d, i: t.info, plan: otP() ? otP().ctFill(otP().ctSeatsApply ? otP().ctSeatsApply(run.plan, run.seats) : run.plan, run.t) : run.plan, run, t });   // an open evening: who sits where
  }
  return out.sort((a, b) => b.d - a.d);
}
function otComing() {
  const L = Object.entries(OT.list || {}).filter(([, t]) => t && t.info).map(([id, t]) => ({ id, t, i: t.info, d: otNext(t.info) })).filter(x => !(x.t.run && x.t.run[x.d]) && x.d - Date.now() < 14 * 864e5 && x.d + 4 * 3600e3 > Date.now());
  return L.sort((a, b) => a.d - b.d)[0] || null;
}
const otPn = p => p.robot ? '🤖 Robot' : cleanData(p.a || '🤖') + ' – ' + cleanData(p.b || '🤖');
let otCss = false;
function otStyle() {   // the hands and the double dummy table as BridgePlay draws them
  if (otCss) return; otCss = true;
  const st = document.createElement('style');
  st.textContent = '.otbox table{border-collapse:collapse;margin:4px 0}.otbox td,.otbox th{border:1px solid var(--border);padding:2px 6px;font-size:.8rem;text-align:center}.otbox .deal{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;font-size:.78rem;margin:6px 0}.otbox .deal .h.n{grid-column:2}.otbox .deal .h.w{grid-column:1;grid-row:2}.otbox .deal .h.e{grid-column:3;grid-row:2}.otbox .deal .h.s{grid-column:2;grid-row:3}.otbox .red,.otbox .rd{color:#c4122f}.otbox .gm{font-weight:700}';
  document.head.appendChild(st);
}
function otTabSlot(tab) {
  setTimeout(async () => { await otLoad(); const box = document.getElementById('otTabBox'); if (box && adminTab === tab) box.innerHTML = otTabHtml(tab); otStyle(); }, 0);
  return '<div id="otTabBox" class="otbox"></div>';
}
function otTabHtml(tab) {
  const P = otP(), E = otEvenings(), cur = E[0], come = otComing();
  if (!E.length && !come) return '';
  const head = x => `<div class="card-title">🌐 ${cleanData(x.i.n)} <small>· ${otWhen(x.d)}</small></div>`;
  if (!cur) return `<div class="card">${head(come)}<div style="color:var(--text3);">Starts ${otWhen(come.d)}.</div></div>`;
  if (tab === 'tables') return `<div class="card">${head(cur)}${otPresenceHtml(cur)}${P ? `<div style="margin-top:6px;"><button class="btn btn-sm" onclick="otOpenRes('${cur.id}',${cur.d},'live')">👁 <span>Watch</span></button></div>` : ''}</div>`;
  return '';
}
// the full results (ranking, boards, rating, watching) in BridgePlay
window.otOpenRes = function (id, d, tab) {
  const P = otP(); if (!P) return;
  P.CT.adminView = true;
  P.ctLoad(true).then(() => { if (typeof P.closeClubs === 'function') P.closeClubs(); P.ctShowResults(CLUB_ID, id, d, tab); });
};

// the players of the evening: here (their app in the last 90 seconds) or away (the robot plays for them)
function otPresenceHtml(x) {
  const hb = (x.run && x.run.hb) || {}, now = Date.now(), L = [];
  for (const p of x.plan.pairs) if (!p.robot) for (const [n, k] of [[p.a, p.ka], [p.b, p.kb]]) if (k) { const ts = +hb[k] || 0; L.push({ n, on: now - ts < 90e3, ts }); }
  const bot = x.run && +x.run.bot, botTxt = bot ? '<div style="margin-top:4px;">🤖 <span>Server robots</span>: ' + (now - bot < 120e3 ? '🟢 ' : '⚪ ') + new Date(bot).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '</div>' : '';
  if (!L.length) return botTxt;
  return botTxt + '<div style="margin-top:8px;font-size:0.8rem;"><b><span>Players</span></b>' + L.map(p => '<div>' + (p.on ? '🟢 ' : '🔴 ') + cleanData(p.n) + (p.on ? '' : ' · <span>away: the robot plays for them</span>' + (p.ts ? ' · <span>last seen</span> ' + new Date(p.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')) + '</div>').join('') + '</div>';
}
// a board of the online evening in the club's list of boards (key table_round_board): its bidding and play, or its
// double dummy, in a pop-up
async function otClubBoard(key) {
  const st = getState(), o = st.online, P = otP(); if (!o || !P) return null;
  if (!OT.list || !OT.list[o.tid]) await otLoad();
  const t = (OT.list || {})[o.tid], run = t && t.run && t.run[o.d]; if (!run || !run.plan) return null;
  const r = await fetch(await otUrl('/' + o.tid + '/run/' + o.d + '/t'), { cache: 'no-store' }), tmap = r.ok ? (await r.json()) || {} : {};
  const [tb, rd, bn] = key.split('_').map(Number);
  return { P, plan: P.ctFill(run.plan, tmap), list: (tmap[(rd - 1) + '_' + (tb - 1)] || {}).a, r: rd - 1, bn, ti: tb - 1 };
}
const otPop = (title, html) => { otStyle(); openModal(title, '<div class="otbox" style="overflow-x:auto;">' + html + '</div>', '<button class="btn btn-gold" onclick="closeModal()">' + otL('OK') + '</button>'); };
window.otClubPlay = async function (key) {
  const x = await otClubBoard(key); if (!x) return;
  otPop('👁 ' + otL('Bidding and play'), x.P.ctPlayHtml(x.plan, x.r, x.list, x.bn, x.ti));
};
window.otClubDD = async function (key) {
  const x = await otClubBoard(key); if (!x) return;
  otPop('🎯 ' + otL('Board') + ' ' + x.bn, '⏳'); setTimeout(() => { const m = document.getElementById('modalBody'); if (m) m.innerHTML = '<div class="otbox" style="overflow-x:auto;">' + x.P.ctDDHtml(x.plan, x.bn) + '</div>'; }, 30);
};

/* the director's page open: every table of a running evening where nobody sits is played on by its robots from here
   (one call or card at a time; written only where nothing is yet, so a player's own app is never overwritten) */
OT.headBusy = false;
async function otRobots() {
  const P = otP(); if (OT.headBusy || !P || !P.ctHeadStep || !document.getElementById('adminContent')) return;
  await otFresh(); if (!OT.list) return;
  OT.headBusy = true;
  try {
    for (const [id, t] of Object.entries(OT.list)) {
      if (!t || !t.info) continue;
      for (const [d, run] of Object.entries(t.run || {})) {
        if (!run || !run.plan || Date.now() - +d > 6 * 3600e3 || +d > Date.now()) continue;
        if (t.info.lobby && !run.go) continue;   // a Team match still in its lobby: not started
        const base = '/' + id + '/run/' + d, get = async q => { const r = await fetch(await otUrl(base + q), { cache: 'no-store' }); return r.ok ? r.json() : null; };
        if (await get('/plan/bpr') == null) continue;   // deleted meanwhile: nothing written
        const tmap = await get('/t') || {}, plan = P.ctFill(P.ctSeatsApply ? P.ctSeatsApply(run.plan, run.seats) : run.plan, tmap), r = P.ctCurRound(plan, tmap); if (r < 0) continue;
        const hb = await get('/hb') || {};
        for (const k of Object.keys(await get('/kick') || {})) delete hb[k];   // a player taken off the table: the robots play the seat
        if (t.info.wait && !hb[t.info.wait]) continue;   // Servet's test: nothing played before he sits down
        for (let ti = 0; ti < plan.rounds[r].length; ti++) {
          if (!P.ctTableEmpty(plan, r, ti, hb) || (P.ctIdle && P.ctIdle(plan, r, ti))) continue;   // an open evening's table nobody sits at: not played
          const tb = tmap[r + '_' + ti] || {}, st = P.ctHeadStep(plan, r, tb.a, tb.res, ti); if (!st) continue;
          const q = base + '/t/' + r + '_' + ti + (st.res ? '/res/' + st.res : '/a/' + st.n);
          if (await get(q.slice(base.length)) != null) continue;   // written meanwhile by another app: the next look reads it
          await fetch(await otUrl(q), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(st.v || st.a) });
          // one step at each table, every table at once
        }
      }
    }
  } catch (e) {} finally { OT.headBusy = false; }
}
setInterval(otRobots, 1500);

/* Servet's online test, on the test page (BridgePlay → Clubs → Test → Beykoz → Admin): an online evening played with
   robots, its system and conventions chosen here. Start asks which table he sits at first; only then is the evening
   made: he is North-South at that table in round 1 (a robot partner), robots sit everywhere else, nothing is played
   until he has sat down, and BridgePlay seats him there at once */
function otTestCard() {
  setTimeout(async () => {
    await Promise.all([otLoad(), otMeta()]);
    const box = document.getElementById('otTestBox'); if (!box) return;
    const M = OT.meta || { systems: [{ k: 'sayc', n: 'SAYC' }], convs: [] }, L = otL;
    const running = Object.entries(OT.list || {}).filter(([, t]) => t && t.info && t.info.test);
    box.innerHTML = `<div class="card-title"><span>🌐</span> <span>Online test with robots</span></div>
      ${running.map(([id, t]) => `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;padding:8px;border:1px solid var(--border);border-radius:8px;"><span style="flex:1;min-width:140px;">🟢 <b>${cleanData(t.info.n)}</b></span><button class="btn btn-sm btn-gold" onclick="otTestGoSit('${id}')">🪑 <span>Sit down at your table</span></button><button class="btn btn-sm btn-red" onclick="otDelete('${id}')">🗑 <span>Delete</span></button></div>`).join('')}
      <div class="field-row">
        <div class="field"><label>Number of Players</label><input type="number" id="otPlayers" value="16" min="4" max="60" step="4"></div>
        <div class="field"><label>Boards per Round</label><input type="number" id="otBpr" value="3" min="1" max="8"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Number of Rounds</label><input type="number" id="otRounds" value="6" min="1" max="20"></div>
        <div class="field"><label>Movement</label><select id="otMov">${Object.entries(OT_MOV).map(([k, n]) => `<option value="${k}" ${k === 'howell' ? 'selected' : ''}>${n.split(' — ')[0]}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Base system</label><select id="otSys">${M.systems.map(s => `<option value="${s.k}">${cleanData(s.n)}</option>`).join('')}</select></div>
      <div style="font-size:0.78rem;color:var(--text2);margin:6px 0 2px;">Conventions everyone plays (the robots too):</div>
      <div style="max-height:200px;overflow:auto;border:1px solid var(--border);border-radius:8px;padding:6px;">${M.convs.map(x => `<label style="display:block;"><input type="checkbox" data-otconv="${x.k}"> ${cleanData(x.n)}</label>`).join('')}</div>
      <label style="display:flex;align-items:center;gap:8px;margin:10px 0 4px;cursor:pointer;"><input type="checkbox" id="otTkBm"> 📟 <span>I use the BridgeScore (at my table)</span></label>
      <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
        <button class="btn btn-gold" onclick="otTestStart()">▶ <span>Start the test tournament</span></button>
        <a class="btn btn-sm" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;color:var(--text);background:var(--surface2);border:1px solid var(--border);padding:8px 12px;border-radius:10px;font-weight:600;font-size:0.85rem;" href="https://github.com/Servetsvm/bridge/actions/workflows/clubs.yml" target="_blank" rel="noopener noreferrer">🤖 <span>Start the server robots</span></a>
      </div>
      <div style="font-size:0.75rem;color:var(--text3);margin-top:6px;">${L('You choose your table first; robots sit at all the other seats. While you play, your own app plays the robots of the other tables.')}</div>`;
  }, 0);
  return '<div class="card" id="otTestBox" style="border:2px dashed var(--gold);">⏳</div>';
}
// the robot pairs of the test (made-up names); their order is the plan's order (by ts)
function otTestPairs(np, at) {
  const N = ['Ingrid', 'Lars', 'Sofia', 'Mateo', 'Yuki', 'Omar', 'Elif', 'Jonas', 'Chloé', 'Viktor', 'Ananya', 'Kenji', 'Hanna', 'Karim', 'Amara', 'Felix', 'Leila', 'Tomás', 'Mei', 'Pavel'];
  while (N.length < 2 * np) N.push('Robot ' + (N.length + 1));
  return [...Array(np).keys()].map(k => ({ pid: 'r' + k, a: N[2 * k] + ' 🤖', b: N[2 * k + 1] + ' 🤖', ka: '', kb: '', d: at, ts: at + k }));
}
// Start: the tables as they will be, and the question which one he sits at
window.otTestStart = function () {
  // the server robots' page in a new tab, now while the tap is fresh (a later one would be blocked)
  try { window.open('https://github.com/Servetsvm/bridge/actions/workflows/clubs.yml', '_blank', 'noopener'); } catch (e) {}
  const P = otP(); if (!P) return;
  let my = null; try { const [n, k] = P.eval('[myNm(), ctMe()]'); if (n && k) my = { n: String(n).slice(0, 20), k }; } catch (e) {}
  if (!my) { toast('❌ ' + otL('Sign in with your name first.')); return; }
  const f = otRead(), np = Math.max(2, Math.floor(f.np / 2)), tables = Math.ceil(np / 2);
  OT.testNew = { f, np, my, bm: !!(document.getElementById('otTkBm') || {}).checked };
  openModal('🪑 ' + otL('Which table do you sit at?'), `<div style="font-size:0.85rem;color:var(--text2);margin-bottom:10px;">${otL('Nothing is played until you sit down.')}</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">${[...Array(tables).keys()].map(t => `<button class="btn btn-gold" style="min-height:52px;font-size:1.2rem;" onclick="otTestSit(${t})">${t + 1}</button>`).join('')}</div>`,
    '<button class="btn" onclick="closeModal()">' + otL('Cancel') + '</button>');
};
// the table chosen: the evening made with him North-South there in round 1, then BridgePlay seats him
window.otTestSit = async function (ti) {
  const P = otP(), x = OT.testNew; if (!P || !x) return; closeModal(); OT.testNew = null;
  const { f, np, my, bm } = x, id = Date.now().toString(36), at = Date.now() - 1000;
  const info = { n: '🧪 Test · ' + f.sysN, at, b: f.b, bpr: f.bpr, np: f.np, sc: 'both', sys: f.sys, conv: f.conv, mov: f.mov, rep: 0, watch: 1, test: 1, ...(bm ? { bm: 1 } : {}), wait: my.k, st: 'reg', cn: String(CLUB_NAME || '').slice(0, 40), by: String((me() || {}).name || '').slice(0, 20), ts: at };
  const pairs = otTestPairs(np, at);
  // his pair: the one at North-South of the chosen table in round 1 (the plan's order is the pairs' order)
  const pre = P.ctMakePlan({ id, d: at, i: info, pairs }), tb = pre && pre.plan.rounds[0][ti];
  const pi = tb ? tb[0] : 0; if (pairs[pi]) Object.assign(pairs[pi], { pid: 'me', a: my.n, ka: my.k });
  try {
    await otPut('/' + id + '/info', info);
    for (const p of pairs) { const { pid, ...v } = p; await otPut('/' + id + '/pairs/' + pid, v); }
    const plan = P.ctMakePlan({ id, d: at, i: info, pairs });
    await otPut('/' + id + '/run/' + at, plan, 'PATCH');
    toast('🧪 ' + info.n + ' · ' + otL('Table') + ' ' + (ti + 1));
    await otLoad();
    // BridgePlay: to the table now
    otTestGoSit(id);
  } catch (e) { toast('❌ Could not start'); }
};
// to the table in BridgePlay: its own function does it (this page goes away when the clubs window closes)
window.otTestGoSit = function (id) {
  const P = otP(); if (!P) return;
  try { P.eval('(k => ctLoad(true).then(() => { if (typeof closeClubs === "function") closeClubs(); ctSit(k); }))')(CLUB_ID + '|' + id); } catch (e) { toast('❌'); }
};
// a question on our own page (in the page's language), not the browser's box: true for Yes
const otL = v => window.i18nText ? i18nText(v) : v;
function otAsk(msg) {
  return new Promise(res => {
    window._otAns = v => { closeModal(); res(v); };
    openModal('⚠️ ' + otL('Are you sure?'), '<div style="font-size:1rem;line-height:1.5;">' + msg + '</div>',
      '<button class="btn btn-gold" onclick="_otAns(true)">' + otL('Yes') + '</button> <button class="btn" onclick="_otAns(false)">' + otL('Cancel') + '</button>');
  });
}

/* the online evening is the club's tournament: its pairs, tables, finished boards and hands written into the club's own
   data every few seconds while the director's page is open (the GitHub run does the same when it is closed), so
   Players, Movement, Tables, Boards, History, Log, the screen and PBN show it as a tournament at the club; a score the
   director corrects in Boards goes back to the evening (its ranking in BridgePlay); at its end it is archived */
OT.mirBusy = false;
async function otMirror() {
  const P = otP(); if (OT.mirBusy || !P || !P.ctMirror || typeof role === 'undefined' || role !== 'admin' || !CLUB_ID) return;
  await otFresh(); if (!OT.list) return;
  let best = null;
  if (typeof bgTestOn === 'function' && bgTestOn()) return;
  const gone = await DB.get('otGone') || {};   // evenings the director deleted: never copied again   // the test page: its own test tournament at the club, not the online one
  for (const [id, t] of Object.entries(OT.list)) for (const [d, run] of Object.entries((t && t.run) || {})) if (!gone[id] && run && run.plan && +d <= Date.now() && Date.now() - +d < 8 * 3600e3) { const test = !!(t && t.info && t.info.test); if (!best || (best.test && !test) || (best.test === test && +d > best.d)) best = { id, d: +d, t, run, test }; }
  if (!best) return;
  OT.mirBusy = true;
  try {
    const base = '/' + best.id + '/run/' + best.d, r = await fetch(await otUrl(base + '/t'), { cache: 'no-store' }), tmap = r.ok ? (await r.json()) || {} : {};
    const plan = P.ctFill(P.ctSeatsApply ? P.ctSeatsApply(best.run.plan, best.run.seats) : best.run.plan, tmap), M = P.ctMirror(plan, best.t.info || {}, tmap, best.d, best.id); if (!M) return;
    const s = await DB.get('state') || {}, mine = !!(s.online && s.online.tid === best.id && +s.online.d === best.d);
    if (!mine && s.status === 'running') {
      if (!s.online) return;   // a tournament at the club is being played
      const cur = OT.list[s.online.tid], live = cur && cur.run && cur.run[s.online.d] && Date.now() - +s.online.d < 8 * 3600e3 && P.ctCurRound(P.ctFill(cur.run[s.online.d].plan, cur.run[s.online.d].t), cur.run[s.online.d].t) >= 0;
      if (live && !(cur.info && cur.info.test && !best.test)) return;   // another evening still played: its copy stays (a test gives way to a real one)
    }
    if (mine) {   // the director's corrections in Boards: to the evening too
      const cb = await DB.get('boards') || {}, SN = ['♣', '♦', '♥', '♠', 'NT'];
      for (const [k, v] of Object.entries(cb)) {
        if (!v || !(v.manualEdit || (v.adjusted && !v.online))) continue;
        const m = M.boards[k]; if (m && m.nsScore === v.nsScore) continue;
        const [ti, rr, bn] = k.split('_').map(Number);
        const o = v.level && SN.includes(v.suit) && 'NESW'.includes(v.declarer || '-') ? { c: [+v.level, SN.indexOf(v.suit), ['', 'X', 'XX'].indexOf(v.doubled || ''), 'NESW'.indexOf(v.declarer)], tr: +v.level + 6 + (+v.result || 0), ns: +v.nsScore || 0, adj: 1 } : v.contract === 'PASS' ? { pass: 1, ns: 0, adj: 1 } : { ns: +v.nsScore || 0, adj: 1 };
        await otPut(base + '/t/' + (rr - 1) + '_' + (ti - 1) + '/res/' + bn, o);
        M.boards[k] = { ...v };
      }
    }
    const same = (k, v) => JSON.stringify(_cache[k]) === JSON.stringify(v);
    if (!mine) { await DB.set('approvals', {}); await DB.set('tableLocks', {}); await DB.set('dd', {}); addLog('ok', '🌐 Online evening', M.state.name); }
    for (const k of ['pairs', 'movements', 'boards', 'hands']) if (!same(k, M[k])) await DB.set(k, M[k]);
    const ns = mine ? { ...s, ...M.state } : M.state, wasDone = mine && s.status === 'finished';
    if (!same('state', ns)) await DB.set('state', ns);
    if (M.state.status === 'finished' && !wasDone) {   // the evening is over: in History like a tournament at the club
      const arc = await DB.get('archives') || [];
      if (!arc.some(a => a && a.state && a.state.online && a.state.online.tid === best.id && +a.state.online.d === best.d)) {
        arc.unshift({ state: { ...ns, _finishedAt: new Date().toISOString() }, boards: M.boards, pairs: M.pairs, movements: M.movements, hands: M.hands, dd: _cache['dd'] || {}, finished: new Date().toISOString() });
        await DB.set('archives', arc); addLog('ok', 'Tournament finished & archived', M.state.name);
      }
    }
    if (typeof refreshTopbar === 'function') refreshTopbar();
  } catch (e) {} finally { OT.mirBusy = false; }
}
setInterval(otMirror, 6000);

// a hand file for the online evening: read as the club's own hand files are (kulupler/dealfiles.js)
window.otDealsFile = function (inp) {
  const f = inp.files && inp.files[0], box = document.getElementById('otDealsInfo'); if (!f) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      const res = readDealFile(f.name, new Uint8Array(e.target.result)), L = (res.hands || []).sort((a, b) => (+a.board || 0) - (+b.board || 0)).map(h => h.deal).filter(d => /^[NESW]:/.test(d));
      if (!L.length) { OT.deals = null; box.textContent = '❌ ' + otL('No boards found in this file'); return; }
      OT.deals = L; box.innerHTML = '✅ ' + L.length + ' ' + otL('boards from the hand file') + (res.format ? ' (' + res.format + ')' : '') + (res.bad ? ' · ' + res.bad + ' ✗' : '');
    } catch (x) { OT.deals = null; box.textContent = '❌ ' + x.message; }
  };
  r.readAsArrayBuffer(f); inp.value = '';
};

/* ---- the TD console's members' tournament (the user, 2026-12-13: "Pazar Online" set up and run from TD → New tournament → Online):
   only the club's members play, they register in BridgePlay (a partner or Looking for a partner), it starts by itself at its
   time (the first phone opened then makes the plan from those registered). From the same screen: the time changed, ended now
   (seats/_end: every phone stops, the boards played count and it goes to the results), deleted. ---- */
window.otMemCreate = async function (o) {
  if (OT.busy) return false;
  if (!await otAsk(otL('Create this members\' tournament?') + '<br><b>' + cleanData(o.n) + '</b><br>' + (o.cont ? '🔁 ' + otL('Always open') : cleanData(otWhen(o.at)) + (o.rep ? ' · 🔁' : '')))) return false;
  const id = Date.now().toString(36);
  const info = { n: o.n, at: o.at, rep: o.rep ? true : 0, mov: OT_MOV[o.mov] ? o.mov : 'howell', b: o.b, bpr: o.bpr, np: 0, sys: o.sys, conv: [], sc: 'mp', mem: 1, watch: 0, ...(o.cont ? { cont: 1 } : {}),
    st: 'reg', cn: String(CLUB_NAME || '').slice(0, 40), by: String((me() || {}).name || '').slice(0, 20), ts: Date.now() };
  OT.busy = true;
  try { await otPut('/' + id + '/info', info); toast('✅ ' + otL('Saved')); await otLoad(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true); return true; }
  catch (e) { toast('❌ ' + otL('Could not save')); return false; } finally { OT.busy = false; }
};
const otTdRedraw = () => { if (typeof drawSetup === 'function' && typeof TDC !== 'undefined' && TDC.w && TDC.w.where === 'online') drawSetup(); else if (typeof tdcDraw === 'function') tdcDraw(); };
// each members' tournament of the club: its next time, the pairs registered, played now or over
function otMemListHtml() {
  const L = Object.entries(OT.list || {}).filter(([, t]) => t && t.info && t.info.mem);
  if (!OT.list || Date.now() - (OT.at || 0) > 60e3) { if (!OT.memLd) { OT.memLd = 1; otLoad().then(() => { OT.memLd = 0; otTdRedraw(); }); } if (!OT.list) return `<div class="bm3-note">⏳</div>`; }
  if (!L.length) return '';
  return `<div class="bm3-step">👥 ${otL('Members\' tournaments')}</div>` + L.map(([id, t]) => {
    const P0 = otP(), d = t.info.cont && P0 && P0.ctContD ? P0.ctContD(t).d : otNext(t.info), run = (t.run || {})[d], ended = run && run.seats && +run.seats._end, pl = run && run.plan, now = Date.now();
    const np = Object.values(t.pairs || {}).filter(p => p && p.d === d).length, sk = Object.values(t.seek || {}).filter(p => p && p.d === d && !(p.k === '')).length;
    const st = ended ? '🏁 ' + otL('Ended by the TD') : pl ? '▶ ' + otL('Being played') : d <= now ? '⏳ ' + otL('Starting') : '📝 ' + otL('Registration open');
    return `<div style="border:1px solid var(--border,#ccc);border-radius:12px;padding:10px 12px;margin:6px 0;background:var(--card,#fff)">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-size:1.05rem">${cleanData(t.info.n || '')}</b><small>${cleanData(t.info.mov || 'howell')} · ${+t.info.b || 0} ${otL('boards')}</small></div>
      <div style="margin:3px 0">${t.info.cont ? '🔁 ' + otL('Always open') + ' · ' + otL('It starts 15 minutes after the first pair registers') : `🕐 ${cleanData(otWhen(d))}${t.info.rep ? ' · 🔁 ' + otL('Every week') : ''}`}</div>
      <div style="margin:3px 0">${st} · 👥 ${np} ${otL('pairs')}${sk ? ' · 🔎 ' + sk : ''}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${pl || ended || t.info.cont ? '' : `<button class="btn" style="min-height:44px;font-size:.95rem" onclick="otMemAt('${id}')">⏰ ${otL('Change the day and time')}</button>`}
        ${pl && !ended ? `<button class="btn" style="min-height:44px;font-size:.95rem;background:#c0392b;color:#fff;font-weight:700" onclick="otEndNow('${id}',${d})">⏹ ${otL('End now')}</button>` : ''}
        ${pl || ended ? '' : `<button class="btn" style="min-height:44px;font-size:.95rem;background:#fff8e1;border:2px solid #d4a017;font-weight:700" onclick="otMemEdit('${id}')">✏️ ${otL('Change the tournament')}</button>`}
        ${pl || ended ? '' : otMemBoardsRow(id, t.info)}
        <button class="btn" style="min-height:44px;font-size:.95rem" onclick="otMemDel('${id}')">🗑 ${otL('Delete')}</button></div></div>`;
  }).join('');
}
window.otMemListHtml = otMemListHtml;
// a new day and time: the pairs registered (and those looking for a partner) move with it
window.otMemAt = function (id) {
  const t = (OT.list || {})[id]; if (!t) return;
  const d0 = new Date(otNext(t.info)), z = n => String(n).padStart(2, '0');
  openModal('⏰ ' + otL('Change the day and time'), `<div style="display:flex;gap:8px;flex-wrap:wrap"><input type="date" id="otmD" class="tdc-in" value="${d0.getFullYear()}-${z(d0.getMonth() + 1)}-${z(d0.getDate())}" style="flex:1 1 150px"><input type="time" id="otmT" class="tdc-in" value="${z(d0.getHours())}:${z(d0.getMinutes())}" style="flex:0 1 120px"></div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">${otL('Cancel')}</button><button class="btn btn-gold" onclick="otMemAtOk('${id}')">💾 ${otL('Save')}</button>`);
};
/* change a members' tournament before it starts (the user, 2026-12-26): name, system, movement, boards a round, total boards, every week;
   the day and time stay with ⏰, the registered pairs are kept */
window.otMemEdit = function (id) {
  const t = (OT.list || {})[id]; if (!t) return; const i = t.info || {};
  const SY = (typeof TDC_SYS !== 'undefined' ? TDC_SYS : [['twoone', '2/1']]), opt = (L, v) => L.map(([k, n]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${n}</option>`).join('');
  const st = 'width:100%;margin:4px 0 10px', lb = t => `<div style="font-weight:700;margin-top:4px">${t}</div>`;
  openModal('✏️ ' + otL('Change the tournament'), `${lb(otL('Name'))}<input id="otmN" class="tdc-in" maxlength="40" value="${cleanData(i.n || '')}" style="${st}">
    ${lb(otL('System'))}<select id="otmS" class="tdc-sel" style="${st}">${opt(SY, i.sys)}</select>
    ${lb(otL('Movement'))}<select id="otmM" class="tdc-sel" style="${st}">${opt([['howell', 'Howell'], ['mitchell', 'Mitchell'], ['barometer', otL('Barometer')], ['swiss', otL('Swiss')]], i.mov || 'howell')}</select>
    ${lb(otL('Boards per round'))}<select id="otmP" class="tdc-sel" style="${st}">${opt([1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, n]), i.bpr || 3)}</select>
    ${lb(otL('Total boards'))}<select id="otmB" class="tdc-sel" style="${st}">${opt(Array.from({ length: 29 }, (_, k) => [k + 8, k + 8]), i.b || 24)}</select>
    ${lb('⏱ ' + otL('Time a board'))}<select id="otmT" class="tdc-sel" style="${st}">${opt([3, 4, 5, 6, 7, 8, 10].map(n => [n, n + ' ' + otL('min')]), +i.bt || 6)}</select>
    <label style="display:flex;gap:10px;align-items:center;font-size:1rem"><input type="checkbox" id="otmR" ${i.rep ? 'checked' : ''} style="width:22px;height:22px"> 🔁 ${otL('Every week')}</label>`,
    `<button class="btn btn-ghost" onclick="closeModal()">${otL('Cancel')}</button><button class="btn btn-gold" onclick="otMemEditOk('${id}')">💾 ${otL('Save')}</button>`);
};
window.otMemEditOk = async function (id) {
  const t = (OT.list || {})[id], g = k => document.getElementById(k); if (!t) return;
  const n = String(g('otmN').value || '').trim().slice(0, 40); if (!n) { toast('❌ ' + otL('Name')); return; }
  const ch = { n, sys: g('otmS').value, mov: OT_MOV[g('otmM').value] ? g('otmM').value : 'howell', bpr: +g('otmP').value, b: +g('otmB').value, bt: +g('otmT').value || 6, rep: g('otmR').checked ? true : 0 };
  closeModal();
  try { await otPut('/' + id + '/info', ch, 'PATCH'); toast('✅ ' + otL('Saved')); await otLoad(); otTdRedraw(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true); }
  catch (e) { toast('❌ ' + otL('Could not save')); }
};
/* the boards of a members' tournament (the user, 2026-12-26): 🎲 random (from the evening's seed), 📂 a hand file, or 🎯 made with the
   conventions chosen for its system, each convention on at least one board (kulupler/dealgen.js, one board at a time aimed at it);
   info.deals = 'N:…' strings, info.conv = the conventions (the robots play them too), info.dk = 'file' | 'conv'.
   The double dummy needs nothing: it is worked out when a board is opened in the results. */
// on the card (the user, 2026-12-26: "no way to delete or change the conventions"): what the boards are, the conventions by name,
// ✏️ change and 🗑 remove (back to random boards)
function otMemBoardsRow(id, i) {
  const has = i.deals && i.deals.length, cv = i.dk === 'conv', nm = k => (((OT.meta || {}).convs || []).find(c => c.k === k) || {}).n || k;
  if (!OT.meta && cv) otMeta().then(otTdRedraw);
  const box = 'border:2px solid #2e7d4f;background:#e8f5e9;border-radius:12px;padding:8px 10px;margin-top:6px;width:100%';
  const bt = 'min-height:44px;font-size:.95rem;font-weight:700';
  const what = has ? (cv ? '🎯 ' + otL('Conventions') + ' (' + (i.conv || []).length + ')' : '📂 ' + otL('Hand file') + ' (' + i.deals.length + ')') : '🎲 ' + otL('Random boards');
  return `<div style="${box}"><div style="font-weight:700;font-size:1rem">🃏 ${otL('Boards')}: ${what}</div>
    ${cv ? `<div style="margin:4px 0;font-size:.92rem">${(i.conv || []).map(k => cleanData(nm(k))).join(' · ')}</div>` : ''}
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn" style="${bt};background:#fff8e1;border:2px solid #d4a017" onclick="otMemBoards('${id}')">✏️ ${otL(has ? 'Change' : 'Choose the boards')}</button>
    ${has ? `<button class="btn" style="${bt};background:#fdecea;border:2px solid #c0392b;color:#a93226" onclick="otMemBoardsDel('${id}')">🗑 ${otL(cv ? 'Remove the conventions' : 'Remove the hand file')}</button>` : ''}</div></div>`;
}
window.otMemBoardsDel = async function (id) {
  const t = (OT.list || {})[id]; if (!t) return;
  if (!await otAsk(otL(t.info.dk === 'conv' ? 'Remove the conventions' : 'Remove the hand file') + '?<br>' + otL('Random boards'))) return;
  try { await otPut('/' + id + '/info', { deals: null, dk: null, conv: null }, 'PATCH'); toast('✅ ' + otL('Saved')); await otLoad(); otTdRedraw(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true); }
  catch (e) { toast('❌ ' + otL('Could not save')); }
};
window.otMemBoards = async function (id) {
  const t = (OT.list || {})[id]; if (!t) return; const i = t.info || {};
  OT.bId = id; OT.deals = null; OT.bMode = i.deals && i.deals.length ? (i.dk === 'conv' ? 'conv' : 'file') : 'rnd';
  openModal('🃏 ' + otL('Boards'), '⏳', ''); await otMeta(); otMemBoardsDraw();
};
function otMemBoardsDraw() {
  const t = (OT.list || {})[OT.bId]; if (!t) return; const i = t.info || {}, M = OT.meta || { systems: [], convs: [] }, md = OT.bMode;
  const sy = M.systems.find(x => x.k === i.sys) || { n: i.sys || '', on: [] }, on = new Set(sy.on || []), mine = new Set(i.dk === 'conv' ? i.conv || [] : []);
  const cv = M.convs.filter(c => !c.basic).sort((a, b) => (on.has(b.k) - on.has(a.k)) || a.n.localeCompare(b.n));
  const tab = (k, n) => `<button class="bm3-key${md === k ? ' active' : ''}" onclick="OT.bMode='${k}';otMemBoardsDraw()">${n}</button>`;
  const body = `<div class="bm3-keys k3" style="margin-bottom:10px">${tab('rnd', '🎲 ' + otL('Random'))}${tab('file', '📂 ' + otL('Hand file'))}${tab('conv', '🎯 ' + otL('Conventions'))}</div>
    ${md === 'rnd' ? `<div class="bm3-note">${otL('Random boards')}: ${+i.b || 0} · ${otL('the double dummy is worked out when a board is opened in the results')}</div>` : ''}
    ${md === 'file' ? `<input type="file" accept=".pbn,.lin,.bri,.dup,.dlm,.dge,.rbn,.rbx,.csv,.txt" onchange="otDealsFile(this)" style="width:100%;font-size:1rem"><div id="otDealsInfo" class="bm3-note" style="margin-top:6px">${i.dk !== 'conv' && i.deals && i.deals.length ? '✅ ' + i.deals.length + ' ' + otL('boards from the hand file') : 'PBN, LIN, BRI, DUP, DLM, DGE'}</div>` : ''}
    ${md === 'conv' ? `<div class="bm3-note">${cleanData(sy.n)} · ${+i.b || 0} ${otL('boards')}: ${otL('each convention chosen comes up on at least one board')}</div>
      <div style="max-height:46vh;overflow-y:auto;border:1px solid #ccc;border-radius:10px;padding:4px 8px;margin-top:6px">${cv.map(c => `<label style="display:flex;gap:10px;align-items:center;padding:7px 0;font-size:1rem;border-bottom:1px solid #eee"><input type="checkbox" data-otbc="${c.k}" ${mine.has(c.k) ? 'checked' : ''} style="width:22px;height:22px;flex:none">${cleanData(c.n)}${on.has(c.k) ? ' <small style="color:#2e7d4f">· ' + cleanData(sy.n) + '</small>' : ''}</label>`).join('')}</div>
      <div id="otbMsg" class="bm3-note" style="margin-top:6px;font-weight:700"></div>` : ''}`;
  openModal('🃏 ' + otL('Boards') + ' · ' + cleanData(i.n || ''), body, `<button class="btn btn-ghost" onclick="OT.bStop=1;closeModal()">${otL('Cancel')}</button><button class="btn btn-gold" id="otbOk" onclick="otMemBoardsOk()">💾 ${otL(md === 'conv' ? 'Make the boards' : 'Save')}</button>`);
}
// one board for one convention (none: any board)
function otGenOne(sys, convs, board, ms) {
  return new Promise(res => { let w; try { w = new Worker('dealgen.js'); } catch (e) { res(null); return; }
    const tm = setTimeout(() => { w.terminate(); res(null); }, ms + 15000);
    w.onmessage = e => { if (e.data && e.data.done) { clearTimeout(tm); w.terminate(); res(e.data.done[0] || null); } };
    w.onerror = () => { clearTimeout(tm); w.terminate(); res(null); };
    w.postMessage({ n: 1, from: board, sys, convs, ms }); });
}
const otPbnOf = cards => { const RK = 'AKQJT98765432'; return 'N:' + cards.map(h => [3, 2, 1, 0].map(su => h.filter(c => ((c / 13) | 0) === su).map(c => c % 13).sort((a, b) => b - a).map(r => RK[12 - r]).join('')).join('.')).join(' '); };
window.otMemBoardsOk = async function () {
  const id = OT.bId, t = (OT.list || {})[id]; if (!t || OT.busy) return; const i = t.info || {}, md = OT.bMode, nb = +i.b || 24;
  let ch;
  if (md === 'rnd') ch = { deals: null, dk: null, conv: [] };
  else if (md === 'file') {
    if (!OT.deals) { toast('❌ ' + otL('Choose a hand file')); return; }
    if (OT.deals.length < nb) { toast('❌ ' + otL('The hand file has fewer boards than the tournament')); return; }
    ch = { deals: OT.deals.slice(0, nb), dk: 'file', conv: [] };
  } else {
    const ks = [...document.querySelectorAll('[data-otbc]:checked')].map(x => x.getAttribute('data-otbc')), msg = document.getElementById('otbMsg'), say = v => { if (msg) msg.textContent = v; };
    if (!ks.length) { toast('❌ ' + otL('Choose at least one convention')); return; }
    if (ks.length > nb) { toast('❌ ' + otL('More conventions than boards') + ' (' + ks.length + ' > ' + nb + ')'); return; }
    OT.busy = true; OT.bStop = 0; const ok = document.getElementById('otbOk'); if (ok) ok.disabled = true;
    document.querySelectorAll('[data-otbc]').forEach(x => { x.disabled = true; });
    const deals = [], miss = [];
    try {
      for (let b = 1; b <= nb && !OT.bStop; b++) {
        say('⏳ ' + otL('Making the boards…') + ' ' + b + '/' + nb);
        const aim = ks[(b - 1) % ks.length];
        let got = await otGenOne(i.sys, [aim], b, 3000);
        if (b <= ks.length && !(got && got.used && got.used.includes(aim))) { const g2 = await otGenOne(i.sys, [aim], b, 6000); if (g2 && g2.used && g2.used.includes(aim)) got = g2; else miss.push(aim); }
        if (!got) got = await otGenOne(i.sys, [], b, 500);
        if (!got) { say('❌'); return; }
        deals.push(otPbnOf(got.cards));
      }
    } finally { OT.busy = false; }
    if (OT.bStop) return;
    if (miss.length) { const nm = k => ((OT.meta.convs.find(c => c.k === k) || {}).n || k); toast('⚠️ ' + otL('Did not come up') + ': ' + miss.map(nm).join(', '), 6000); }
    ch = { deals, dk: 'conv', conv: ks };
  }
  closeModal();
  try { await otPut('/' + id + '/info', ch, 'PATCH'); toast('✅ ' + otL('Saved')); OT.deals = null; await otLoad(); otTdRedraw(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true); }
  catch (e) { toast('❌ ' + otL('Could not save')); }
};
window.otMemAtOk = async function (id) {
  const t = (OT.list || {})[id], dv = document.getElementById('otmD')?.value, tv = document.getElementById('otmT')?.value, at = new Date(dv + 'T' + tv).getTime();
  if (!t || !dv || !tv || isNaN(at)) return; if (at < Date.now()) { toast('❌ ' + otL('The start must be in the future')); return; }
  closeModal();
  try {
    const old = otNext(t.info); await otPut('/' + id + '/info/at', at); await otMove(id, old, at);
    toast('✅ ' + otL('Saved')); await otLoad(); otTdRedraw(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true);
  } catch (e) { toast('❌ ' + otL('Could not save')); }
};
// ended by the TD (a table stuck, players gone…): every phone leaves the table, the boards played count, the results are kept
window.otEndNow = async function (id, d) {
  if (!await otAsk(otL('End the tournament now? The boards already played count; the tables still playing stop.'))) return;
  try { await otPut('/' + id + '/run/' + d + '/seats/_end', Date.now()); toast('🏁 ' + otL('Ended')); await otLoad(); OT.at = 0; setTimeout(() => { if (typeof otMirror === 'function') otMirror(); }, 300); otTdRedraw(); }
  catch (e) { toast('❌ ' + otL('Could not save')); }
};
window.otMemDel = async function (id) {
  if (!await otAsk(otL('Delete this online tournament with its registrations?') + '<br><b>' + cleanData(((OT.list || {})[id] || {}).info?.n || '') + '</b>')) return;
  try { await otPut('/' + id, undefined, 'DELETE'); await otClearMirror([id]); toast('🗑'); await otLoad(); otTdRedraw(); const P = otP(); if (P && P.ctLoad) P.ctLoad(true); } catch (e) { toast('❌ ' + otL('Could not delete')); }
};
