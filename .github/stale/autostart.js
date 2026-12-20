/* A club's tournament days started by themselves (asked by the owner, 2026-12-05): a row of the club's info
   (gate/clubs/<id>/bm/info/sch: {d, t:'19:00', a:1}) ticked "start a Social Bridge by itself" → from 30 minutes before its
   time (the club's clock: Turkey's for a TBF club, else Norway's) to an hour after it, a club with no tournament being played gets a
   Social Bridge set up and started here, as BridgePlay's Social Bridge button does: 10 tables, 24 boards (cut to those played
   when it ends), the players choose their table. Once a day a row (state._autoKey). The tournament really starts when its first table is
   taken (_waitFirst → table-play.js lockTable sets _startedAt); until then the idle clock (close.js) counts from the row's time. Runs with close.js every quarter of an hour; DRY=1 only prints. Needs FIREBASE_DB_SECRET. */
const DB = 'https://bridgetable-89b1a-default-rtdb.europe-west1.firebasedatabase.app';
const SECRET = process.env.FIREBASE_DB_SECRET, DRY = !!process.env.DRY;
if (!SECRET) { console.log('No FIREBASE_DB_SECRET'); process.exit(1); }
const url = p => `${DB}/${p}.json?auth=${SECRET}`;
// a dropped connection (GitHub's network, 2026-12-20) is tried again up to 3 times
const fetchR = async (u, o) => { for (let i = 0; ; i++) { try { return await fetch(u, o); } catch (e) { if (i >= 3) throw e; await new Promise(r => setTimeout(r, 3000 * (i + 1))); } } };
const get = async p => { const r = await fetchR(url(p)); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
const put = async (p, v) => { if (DRY) return; const r = await fetchR(url(p), { method: 'PUT', body: JSON.stringify(v) }); if (!r.ok) throw new Error('PUT ' + p + ' ' + r.status); };
const del = async p => { if (DRY) return; await fetchR(url(p), { method: 'DELETE' }); };
const BEFORE = 30, AFTER = 60, TABLES = 10, BOARDS = 24;

// the date, the weekday (1 Monday … 7 Sunday) and the minutes of the day on a club's clock
function clock(tz, now) {
  let f; try { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }); }
  catch (e) { return clock('Europe/Oslo', now); }
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  const wd = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday];
  return { date: `${p.year}-${p.month}-${p.day}`, wd, min: (+p.hour % 24) * 60 + +p.minute };
}
const dayOk = (d, wd) => d === 0 || (d === 8 && wd <= 5) || (d === 9 && wd >= 6) || d === wd;
const nameOf = tz => /Oslo/.test(tz) ? 'Sosial bridge' : /Istanbul/.test(tz) ? 'Sosyal Bridge' : 'Social Bridge';

(async () => {
  const list = await get('gate/clubList') || {}, now = new Date();
  for (const id of Object.keys(list)) {
    const base = 'gate/clubs/' + id + '/bm';
    let info; try { info = await get(base + '/info'); } catch (e) { continue; }
    const rows = (info && Array.isArray(info.sch) ? info.sch : []).filter(r => r && r.a && /^\d\d:\d\d$/.test(r.t || ''));
    if (!rows.length) continue;
    let fed = ''; try { fed = await get(base + '/opt/fed') || await get('gate/clubs/' + id + '/info/fed') || ''; } catch (e) {}
    const tz = /^Europe\/(Istanbul|Oslo)$/.test(info.tz || '') ? info.tz : fed === 'tbf' ? 'Europe/Istanbul' : 'Europe/Oslo', c = clock(tz, now);   // the club's clock chosen in its Club info, else its federation's country
    const row = rows.find(r => { const T = +r.t.slice(0, 2) * 60 + +r.t.slice(3); return dayOk(+r.d, c.wd) && c.min >= T - BEFORE && c.min < T + AFTER; });
    if (!row) continue;
    const key = c.date + '_' + row.t, club = (list[id] && list[id].n) || id;
    let s; try { s = await get(base + '/state') || {}; } catch (e) { console.log(id, e.message); continue; }
    if (s._autoKey === key) continue;                 // started once today for this row (and maybe finished since)
    if (s.status === 'running') { console.log(id, '| a tournament is being played: not started'); continue; }
    // the row's time as a moment: the idle clock starts there
    const T = +row.t.slice(0, 2) * 60 + +row.t.slice(3), at = new Date(now.getTime() + (T - c.min) * 60e3);
    const pairs = {}, movements = {};
    for (let t = 1; t <= TABLES; t++) {
      pairs['ns_' + t] = { id: 'ns_' + t, name: 'NS ' + t, dir: 'NS', startTable: t, isPhantom: false };
      pairs['ew_' + t] = { id: 'ew_' + t, name: 'EW ' + t, dir: 'EW', startTable: t, isPhantom: false };
      movements['1_' + t] = { ns: 'ns_' + t, ew: 'ew_' + t, boardStart: 1, boardEnd: BOARDS, social: true };
    }
    const st = { ...s, name: nameOf(tz), tableCount: TABLES, boardsPerRound: BOARDS, totalBoards: BOARDS, roundCount: 1, currentRound: 1,
      phantom: false, status: 'running', movement: 'social', scoring: 'BOTH', _setupPlayers: TABLES * 4,
      _quickTeam: true, _quickKind: 'social', _noLead: true, _by: '', _autoKey: key, _autoStart: 1, _waitFirst: 1,
      _startedAt: now.toISOString(), _roundStartedAt: (at > now ? at : now).toISOString() };
    for (const k of ['teams', '_teamPairs', '_teamAName', '_teamBName', '_teamScoring', 'online', '_finishedAt', '_autoFinished', '_idleWarnAt']) delete st[k];
    console.log(id, '|', club, '| start', st.name, 'for', row.t, tz, DRY ? '(dry)' : '');
    if (DRY) continue;
    let p = '00'; try { const x = await get('gate/clubs/' + id + '/secret/tprefix'); if (/^\d{2}$/.test(x || '')) p = x; } catch (e) {}
    await put(base + '/movements', movements); await put(base + '/pairs', pairs);
    for (const k of ['boards', 'approvals', 'tableLocks', 'boardLocks', 'ready', 'dd']) await put(base + '/' + k, {});
    await put(base + '/hands', []); await del(base + '/kicks'); await del(base + '/tdcalls');
    await put(base + '/state', st);
    await put('gate/live/' + id, { n: st.name.slice(0, 40), c: String(club).slice(0, 40), tb: TABLES, p, ts: Date.now(), k: {}, q: 1 });
  }
})().catch(e => { console.error(e); process.exit(1); });
