/* A club tournament the TD forgot to finish (asked by the owner, 2026-11-25): half an hour without a score → a message to
   the player who started it (state._by; else the club's owner) in their messages with the administrator; another half an hour
   (an hour in all, 2026-12-05) without a score → the tournament is finished here and its results archived, as the TD's Finish does.
   Every club's tournament being played (gate/clubs/<id>/bm/state, status running; not an online evening, not a test):
   a quick team match / Social Bridge (_quickTeam) goes to bm/teamArch/q<start>, any other to bm/archives (newest first);
   the club leaves the list of tournaments being played (gate/live/<id>) and its tables are free again. A tournament with
   no board played is finished without an archive. DRY=1 only prints what it would do. Needs FIREBASE_DB_SECRET. */
const DB = 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app';
const SECRET = process.env.FIREBASE_DB_SECRET, DRY = !!process.env.DRY;
const WARN = 30 * 60e3, CLOSE = 60 * 60e3;   // half an hour: the message; an hour: finished
if (!SECRET) { console.log('No FIREBASE_DB_SECRET'); process.exit(1); }
const url = p => `${DB}/${p}.json?auth=${SECRET}`;
// a dropped connection (GitHub's network, 2026-12-20) is tried again up to 3 times
const fetchR = async (u, o) => { for (let i = 0; ; i++) { try { return await fetch(u, o); } catch (e) { if (i >= 3) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); } } };
const get = async p => { const r = await fetchR(url(p)); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
const put = async (p, v) => { if (DRY) return; const r = await fetchR(url(p), { method: 'PUT', body: JSON.stringify(v) }); if (!r.ok) throw new Error('PUT ' + p + ' ' + r.status); };
const patch = async (p, v) => { if (DRY) return; const r = await fetchR(url(p), { method: 'PATCH', body: JSON.stringify(v) }); if (!r.ok) throw new Error('PATCH ' + p + ' ' + r.status); };
const del = async p => { if (DRY) return; await fetchR(url(p), { method: 'DELETE' }); };
const t = x => Date.parse(x || 0) || 0;
const msgId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const warnText = club => `⏰ ${club}: 30 dakikadır skor girilmedi. Turnuva bittiyse TD → Turnuvayı bitir. 30 dakika içinde skor girilmezse turnuva otomatik bitirilecek.\n`
  + `⏰ ${club}: ingen score på 30 minutter. Er turneringen ferdig, trykk TL → Avslutt turneringen. Uten score innen 30 minutter avsluttes den automatisk.\n`
  + `⏰ ${club}: no score for 30 minutes. If the tournament is over, TD → Finish the tournament. Without a score in 30 minutes it is finished automatically.`;
(async () => {
  // the Bridge Online trial tables (ot/_bo, js/clubtour.js boOpen): deleted 24 hours after they were opened, or half an hour after the last player (every app reads ot)
  try { const bo = await fetchR(`${DB}/ot/_bo.json?shallow=true&auth=${SECRET}`).then(r => r.json()) || {};
    for (const id of Object.keys(bo)) { const at = +(await get('ot/_bo/' + id + '/info/at').catch(() => 0)) || 0, hb = await get('ot/_bo/' + id + '/run/' + at + '/hb').catch(() => null) || {};
      const last = Math.max(at, ...Object.values(hb).map(Number).filter(Boolean));   // nobody there for half an hour: gone too
      const shut = +(await get('ot/_bo/' + id + '/run/' + at + '/kick/_all').catch(() => 0)) || 0;   // closed by its opener
      if (Date.now() - at > 24 * 3600e3 || Date.now() - last > 30 * 60e3 || (shut && Date.now() - shut > 2 * 60e3)) { console.log('Bridge Online trial table', id, DRY ? '(dry) would delete' : 'deleted'); await del('ot/_bo/' + id); } } } catch (e) { console.log('ot/_bo', e.message); }
  const list = await get('gate/clubList') || {};
  for (const id of Object.keys(list)) {
    const base = 'gate/clubs/' + id + '/bm';
    let s; try { s = await get(base + '/state'); } catch (e) { console.log(id, e.message); continue; }
    // finished on a phone but not written through (Alanya, 2026-12-23: state finished, no archive, still in the live list):
    // its archive and the live listing are mended here, the day it finished
    if (s && s.status === 'finished' && !s.online && !s._imported && Date.now() - t(s._finishedAt) < 24 * 3600e3) {
      try {
        const lv = await get('gate/live/' + id).catch(() => null);
        const B = await get(base + '/boards').catch(() => null) || {}, any = Object.values(B).some(d => d && d.status === 'done');
        if (any && !s._quickTeam) {
          const a = await get(base + '/archives').catch(() => null), arr = Array.isArray(a) ? a.filter(Boolean) : a ? Object.values(a) : [];
          if (!arr.some(x => x && x.state && x.state._startedAt === s._startedAt)) {
            const [pairs, movements, hands, dd] = await Promise.all(['pairs', 'movements', 'hands', 'dd'].map(k => get(base + '/' + k).catch(() => null)));
            arr.unshift({ state: { ...s }, boards: B, pairs: pairs || {}, movements: movements || {}, hands: hands || [], dd: dd || {}, finished: s._finishedAt });
            await put(base + '/archives', arr); console.log(id, '|', s.name, '| finished, not archived →', DRY ? '(dry) would archive' : 'archived');
          }
        }
        if (s._quickTeam && any) { const q = 'q' + (t(s._startedAt) || 0), have = await get(base + '/teamArch/' + q).catch(() => null);
          if (!have) { const [pairs, movements] = await Promise.all(['pairs', 'movements'].map(k => get(base + '/' + k).catch(() => null)));
            await put(base + '/teamArch/' + q, { state: { ...s }, boards: B, pairs: pairs || {}, movements: movements || {}, finished: s._finishedAt }); console.log(id, '| team match archived'); } }
        if (lv && (lv.ts || 0) < t(s._finishedAt)) { await del('gate/live/' + id); console.log(id, '| finished, still listed →', DRY ? '(dry) would unlist' : 'unlisted'); }
      } catch (e) { console.log(id, 'mend', e.message); }
      continue;
    }
    if (!s || s.status !== 'running' || s.online) continue;
    const B = await get(base + '/boards').catch(() => null) || {};
    let last = Math.max(t(s._roundStartedAt), t(s._startedAt)), any = 0;
    for (const d of Object.values(B)) { if (d && d.time) last = Math.max(last, t(d.time)); if (d && d.status === 'done') any++; }
    if (!last) continue;
    const idle = Date.now() - last, club = (list[id] && list[id].n) || id;
    // every board of every round played (a table can play the last round ahead of the others, and then nothing finished it:
    // Alanya, 2026-12-16): ten quiet minutes and the tournament is finished, no message first
    let full = false;
    if (s.movement !== 'social' && s.roundCount && idle >= 10 * 60e3) {
      const [mv0, pr0] = await Promise.all(['movements', 'pairs'].map(k => get(base + '/' + k).catch(() => null)));
      let n = 0, d = 0;
      for (const [k, m] of Object.entries(mv0 || {})) { const [r, tb] = k.split('_').map(Number); if (!m || r > s.roundCount) continue;
        if (((pr0 || {})[m.ns] || {}).isPhantom || ((pr0 || {})[m.ew] || {}).isPhantom) continue;
        for (let b = m.boardStart || 1; b <= (m.boardEnd || 0); b++) { n++; if ((B[tb + '_' + r + '_' + b] || {}).status === 'done') d++; } }
      full = n > 0 && d >= n;
      if (full) console.log('  every board played (' + d + '/' + n + ')');
    }
    console.log(id, '|', s.name, '| idle', Math.round(idle / 60e3), 'min | boards done', any, s._idleWarnAt ? '| warned' : '');
    // half an hour without a score: the message (once for this quiet spell)
    if (!full && idle >= WARN && !(t(s._idleWarnAt) > last)) {
      let k = s._by;
      if (!k) { const info = await get('gate/clubs/' + id + '/info').catch(() => null); k = info && info.owner; }
      if (k) {
        const now = Date.now();
        await put('destek/' + k + '/m/' + msgId(), { by: 'a', t: warnText(club), ts: now });
        await put('destek/' + k + '/ar', now);
      }
      await patch(base + '/state', { _idleWarnAt: new Date().toISOString() });
      console.log('  →', DRY ? '(dry) would message' : 'message to', k || '(nobody)');
      continue;
    }
    // half an hour after the message, still no score: finished
    if (full || (idle >= CLOSE && t(s._idleWarnAt) > last && Date.now() - t(s._idleWarnAt) >= 25 * 60e3)) {
      if (full) s.currentRound = s.roundCount;
      s.status = 'finished'; s._finishedAt = new Date().toISOString(); s._autoFinished = full ? 1 : 'idle';
      let [pairs, movements, hands, dd] = await Promise.all(['pairs', 'movements', 'hands', 'dd'].map(k => get(base + '/' + k).catch(() => null)));
      let Bx = B; const tr = socialTrim(s, B, pairs || {}, movements || {});   // Social Bridge: only the tables and the boards played
      if (tr) { Object.assign(s, tr.state); Bx = tr.boards; pairs = tr.pairs; movements = tr.movements; if (!DRY) { await put(base + '/boards', Bx); await put(base + '/pairs', pairs); await put(base + '/movements', movements); } }
      const rec = { state: { ...s }, boards: Bx, pairs: pairs || {}, movements: movements || {}, hands: hands || [], dd: dd || {}, finished: s._finishedAt };
      await put(base + '/state', s);
      if (any) {
        if (s._quickTeam) await put(base + '/teamArch/q' + (t(s._startedAt) || Date.now()), rec);
        else {
          const a = await get(base + '/archives').catch(() => null), arr = Array.isArray(a) ? a.filter(Boolean) : a ? Object.values(a) : [];
          if (!arr.some(x => x && x.state && x.state._startedAt === s._startedAt)) { arr.unshift(rec); await put(base + '/archives', arr); }
        }
      }
      await put(base + '/tableLocks', {});
      await del('gate/live/' + id);
      console.log('  →', DRY ? '(dry) would finish' : 'finished', any ? 'and archived' : '(no board played: not archived)');
    }
  }
})().catch(e => { console.log('error', e.message); process.exit(1); });

// the same as kulupler/core.js socialTrim (keep the two alike)
function socialTrim(st,B,P,M){
  if(!st||st.movement!=='social') return null;
  const r=st.currentRound||1, used=[]; let maxB=0;
  for(let t=1;t<=(st.tableCount||0);t++){ let any=false; for(const k in B){ const p=k.split('_'); if(+p[0]===t&&+p[1]===r&&(B[k]||{}).status==='done'){ any=true; if(+p[2]>maxB) maxB=+p[2]; } } if(any) used.push(t); }
  if(!used.length) return null;
  const nB={}, nP={}, nM={};
  used.forEach((t,i)=>{ const n=i+1, m=M[r+'_'+t]||{};
    for(const k in B){ const p=k.split('_'); if(+p[0]===t&&+p[1]===r&&+p[2]<=maxB) nB[n+'_'+r+'_'+p[2]]=B[k]; }
    for(const d of ['ns','ew']){ const o=P[m[d]||(d+'_'+t)]; if(o) nP[d+'_'+n]={...o,id:d+'_'+n,startTable:n}; }
    nM[r+'_'+n]={...m,ns:'ns_'+n,ew:'ew_'+n,boardStart:1,boardEnd:maxB}; });
  const s2={...st,tableCount:used.length,totalBoards:maxB,boardsPerRound:maxB,_setupPlayers:used.length*4};
  return {state:s2,boards:nB,pairs:nP,movements:nM};
}
