// A test copy of a club's members' online tournament (the user, 2026-12-26: "open me a test tournament for tomorrow").
// create: ot/<club>/<id> = the source's settings, name "Test", starts in N minutes, info.test (only Servet sees it);
//         the club's current tournament data is saved first (bm/otBak/<id>), because the evening is copied to the club.
// delete: the test is removed (and never copied again), its archive entry removed, the saved club data put back.
const DB = process.env.DB, S = process.env.SECRET, C = process.env.C, MODE = process.env.MODE;
const u = p => `${DB}/${p}.json?auth=${S}`;
const get = async p => (await fetch(u(p))).json();
const put = async (p, v) => { const r = await fetch(u(p), { method: 'PUT', body: JSON.stringify(v) }); console.log('put', p.split('/').slice(-2).join('/'), r.status); };
const del = async p => { const r = await fetch(u(p), { method: 'DELETE' }); console.log('del', p.split('/').slice(-2).join('/'), r.status); };
if (!/^[a-z0-9-]+$/.test(C || '')) throw new Error('bad club id');
const bm = `gate/clubs/${C}/bm`, KEYS = ['state', 'pairs', 'movements', 'boards', 'hands'];
if (MODE === 'create') {
  const src = process.env.SRC, min = Math.max(3, Math.min(120, +process.env.MIN || 10));
  const info = process.env.INFO ? JSON.parse(process.env.INFO) : await get(`ot/${C}/${src}/info`); if (!info || !info.n) throw new Error('no source tournament');   // INFO: the settings as JSON (the source was deleted)
  const id = 'test' + Date.now().toString(36);
  const bak = {}; for (const k of KEYS) bak[k] = await get(`${bm}/${k}`);
  await put(`${bm}/otBak/${id}`, { at: Date.now(), d: JSON.stringify(bak) });
  const ni = { ...info, n: 'Test · ' + info.n, at: Date.now() + min * 60e3, test: 1 }; delete ni.rep; delete ni.page;
  await put(`ot/${C}/${id}/info`, ni);
  const nb = process.env.BOTS === '1' ? 4 : Math.max(0, Math.min(15, +process.env.BOTS || 0));   // robot pairs nobody owns (the user, 2026-12-27: "4½ tables, I play too")
  if (nb) {
    const N = ['Feride', 'Rasim', 'Nevin', 'Tayfun', 'Solveig', 'Torleif', 'Matilda', 'Rupert', 'Ragnhild', 'Eivind', 'Imogen', 'Barnaby', 'Sigrid', 'Selma', 'Leyla', 'Haldun', 'Nermin', 'Cevdet', 'Perihan', 'Necdet', 'Gülten', 'Rıza', 'Muazzez', 'Şevket', 'Hikmet', 'Saadet', 'Tülin', 'Fikret', 'Mübeccel', 'Ziya'];
    if (process.env.PLAY !== '1') await put(`ot/${C}/${id}/run/${ni.at}/hb/servet`, -1);   // only watching: nothing played until he presses ▶
    for (let k = 0; k < nb; k++) await put(`ot/${C}/${id}/pairs/bot${k}`, { a: N[2 * k], b: N[2 * k + 1], ka: '', kb: '', d: ni.at, ts: Date.now() + k });
  }
  if (process.env.PLAY === '1') await put(`ot/${C}/${id}/seek/servet`, { n: 'Servet', d: ni.at, ts: Date.now() + 99 });   // he plays too: a robot partner, his pair the last
  console.log('TEST', id, 'starts', new Date(ni.at).toISOString(), 'mov', ni.mov, 'sys', ni.sys);
} else if (MODE === 'make') {   // a club's online tournament from the settings given (INFO, JSON): written as it is (the user, 2026-12-27: the continuous Alanya Online)
  const info = JSON.parse(process.env.INFO || 'null'); if (!info || !info.n) throw new Error('INFO?');
  const id = 'c' + Date.now().toString(36); await put(`ot/${C}/${id}/info`, { ...info, at: +info.at || Date.now(), ts: Date.now() });
  console.log('MADE', id);
} else if (MODE === 'delay') {   // a start moved later (the user, 2026-12-27): ID, MIN minutes; every pair/seek registered for the next start moves with it
  const t = await get(`ot/${C}/${process.env.ID}`) || {}, now = Date.now(), add = Math.max(1, Math.min(120, +process.env.MIN || 5)) * 60e3;
  const ds = [...new Set(Object.values(t.pairs || {}).map(p => p && +p.d).filter(d => d > now - 60e3))].sort((a, b) => a - b), D = ds[0];
  if (!D || (t.run && t.run[D] && t.run[D].plan)) throw new Error('no start to move');
  for (const [k, p] of Object.entries(t.pairs || {})) if (p && +p.d === D) await put(`ot/${C}/${process.env.ID}/pairs/${k}/d`, D + add);
  for (const [k, p] of Object.entries(t.seek || {})) if (p && +p.d > 0 && +p.d <= D) await put(`ot/${C}/${process.env.ID}/seek/${k}/d`, D + add);
  console.log('MOVED', new Date(D).toISOString(), '->', new Date(D + add).toISOString());
} else if (MODE === 'unlink') {   // a player took a wrong member name (the user, 2026-12-28: "Gürsel faiz" chose C Karadağ): ID tournament, SRC the player's key; only an unregistered link (d 0) is removed
  const k = process.env.SRC, p = `ot/${C}/${process.env.ID}/seek/${k}`, v = await get(p);
  if (!/^[\w-]{1,40}$/.test(k || '') || !v) throw new Error('no such link'); console.log('link', JSON.stringify(v));
  if (v.d) throw new Error('looking for a partner: not removed'); await del(p);
} else if (MODE === 'delete') {
  const L = await get(`ot/${C}`) || {};
  for (const id of Object.keys(L).filter(k => /^test/.test(k) && L[k] && !L[k].info)) await del(`ot/${C}/${id}`);   // a late robot move after deleting: only that left
  for (const id of Object.keys(L).filter(k => /^test/.test(k) && L[k] && L[k].info && L[k].info.test)) {
    await put(`${bm}/otGone/${id}`, true); await del(`ot/${C}/${id}`);
    const arc = await get(`${bm}/archives`);
    if (Array.isArray(arc)) { const n = arc.filter(a => !(a && a.state && a.state.online && a.state.online.tid === id)); if (n.length !== arc.length) await put(`${bm}/archives`, n); }
    const st = await get(`${bm}/state`), b = await get(`${bm}/otBak/${id}`);
    const gone = bk => { const t = bk && bk.state && bk.state.online && bk.state.online.tid; return t && !L[t]; };   // a copy of an online tournament that was deleted meanwhile: not put back
    if (b && b.d && (!st || !st.online || st.online.tid === id) && !gone(JSON.parse(b.d))) { const bak = JSON.parse(b.d); for (const k of KEYS) bak[k] == null ? await del(`${bm}/${k}`) : await put(`${bm}/${k}`, bak[k]); }
    await del(`${bm}/otBak/${id}`); console.log('removed', id);
  }
} else if (MODE === 'clear') {   // the club still shows the copy of an online tournament that was deleted: remove that copy (the archive stays)
  const st = await get(`${bm}/state`), L = await get(`ot/${C}`) || {}, tid = st && st.online && st.online.tid;
  if (!tid || L[tid]) { console.log('nothing to clear', tid || '-'); }
  else { for (const k of [...KEYS, 'approvals', 'tableLocks', 'dd', 'ready', 'kicks']) await del(`${bm}/${k}`); await del(`gate/live/${C}`); await put(`${bm}/otGone/${tid}`, true); console.log('cleared copy of', tid); }
} else if (MODE === 'end') {   // finish a running tournament now (as the TD's Finish now): the boards played count
  const id = process.env.ID; if (!/^[a-z0-9]+$/.test(id || '')) throw new Error('bad id');
  const info = await get(`ot/${C}/${id}/info`); if (!info) throw new Error('no tournament');
  const runs = Object.keys(await get(`ot/${C}/${id}/run`) || {}).map(Number).filter(d => d <= Date.now()).sort((a, b) => b - a);
  if (!runs.length) throw new Error('not started'); await put(`ot/${C}/${id}/run/${runs[0]}/seats/_end`, Date.now()); console.log('ended', id, runs[0]);
} else if (MODE === 'now') {   // the test starts now; its registrations move with it (Servet seeks a partner if he is not in it)
  const L = await get(`ot/${C}`) || {}, src = process.env.SRC;
  for (const id of Object.keys(L).filter(k => /^test/.test(k) && L[k] && L[k].info && L[k].info.test)) {
    const t = L[id], old = t.info.at, at = Date.now() - 30e3;
    await put(`ot/${C}/${id}/info/at`, at);
    for (const g of ['pairs', 'seek']) for (const [k, v] of Object.entries(t[g] || {})) if (v && v.d === old) await put(`ot/${C}/${id}/${g}/${k}/d`, at);
    const inIt = Object.values(t.pairs || {}).some(p => p && (p.ka === 'servet' || p.kb === 'servet')) || (t.seek || {}).servet;
    if (!inIt) { const s0 = await get(`ot/${C}/${src}/seek/servet`); if (s0) await put(`ot/${C}/${id}/seek/servet`, { ...s0, d: at, ts: Date.now() }); }
    console.log('started', id, 'pairs', Object.keys(t.pairs || {}).length, 'seek', Object.keys(t.seek || {}), 'servet in', !!inIt);
  }
} else throw new Error('mode create|delete|now');
