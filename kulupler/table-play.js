// no opening lead asked: a team match / Social Bridge, or the club's TD turned it off (Club settings → Opening lead)
function bmNoLead(){ return !!(getState()._noLead || (typeof CLUB_INFO!=='undefined' && CLUB_INFO && CLUB_INFO.nl)); }
//  TABLE LOCK SYSTEM — Soft warning only
//  tableLocks: { "round_tableNo": { lockedAt } }
// ══════════════════════════════════════════════════════
const getTableLocks=()=>_cache['tableLocks']||{};
const setTableLocks=l=>DB.setDiff('tableLocks',l);

function tableLockKey(tableNo){
  return bmRndOf(tableNo)+'_'+tableNo;
}
// this phone (one BridgeScore a table, the user 2026-12-05): its id goes with its table locks
const BM_DEV=(()=>{ try{ let d=localStorage.getItem('bg_dev'); if(!d){ d=Math.random().toString(36).slice(2,10); localStorage.setItem('bg_dev',d); } return d; }catch(e){ return 'x'+Math.random().toString(36).slice(2,8); } })();
function lockTable(tableNo,round){
  window._bgSatAt=window._bgSatAt||Date.now();
  const locks=getTableLocks(), u=(typeof me==='function'&&me())||{};
  locks[(round||bmRndOf(tableNo))+'_'+tableNo]={lockedAt:Date.now(),tableNo,by:BM_DEV,n:String(u.name||'').slice(0,30)};
  { const sn=bgOwnName(); if(sn) locks[(round||bmRndOf(tableNo))+'_'+tableNo].s=sn.slice(0,40); }   // the club name chosen South (the user, 2026-12-26: shown on the table numbers, not the BridgePlay name)
  setTableLocks(locks);
  // a Social Bridge opened by the club's calendar (.github/stale/autostart.js) starts when its first table is taken
  const s=getState(); if(s._waitFirst&&s.status==='running'){ const now=new Date().toISOString(); s._startedAt=now; s._roundStartedAt=now; delete s._waitFirst; setState(s); }
}
function unlockTable(tableNo){
  const locks=getTableLocks(), l=locks[tableLockKey(tableNo)];
  if(l&&l.by&&l.by!==BM_DEV) return;   // another phone's BridgeScore: not this one's to free
  delete locks[tableLockKey(tableNo)];
  setTableLocks(locks);
}
function unlockAllMyTables(){
  // No device ID — just clear any lock this session placed
  if(bmTableNo)unlockTable(bmTableNo);
}
// the table's BridgeScore on another phone (round: the next one, for a pair on its way): its lock, else null
function bmLockOther(tableNo,round){
  const s=getState(), l=getTableLocks()[(round||bmRndOf(tableNo))+'_'+tableNo];
  if(!l||(l.lockedAt||0)<(Date.parse(s._startedAt||0)||0)||l.by===BM_DEV) return null;
  if(!l.by){ const sv=bmSeatOf(CLUB_ID); if(sv&&+sv.t===+tableNo&&sv.sid===s._startedAt) return null; }   // an older lock: this phone's own when its seat says so
  return l;
}
// this table's BridgeScore is on another phone: this one only shows it (the scores are entered there); ↻ tries again, the TD may take it over
// tables of this round with no BridgeScore yet: one of the players there opens it (the user, 2026-12-17: two phones at table 2, none at table 3)
function bmNoPhoneHtml(r){
  const L=window.i18nText?i18nText:x=>x, s=getState(), mv=getMovements(), lk=getTableLocks(), t0=Date.parse(s._startedAt||0)||0, ph=getPairs?getPairs():{};
  const free=[]; for(let t=1;t<=(+s.tableCount||0);t++){ const m=mv[r+'_'+t]; if(!m||!m.ns||!m.ew) continue; const isPh=x=>{ const p=(ph||{})[x]; return p&&p.isPhantom; }; if(isPh(m.ns)||isPh(m.ew)) continue;
    const l=lk[r+'_'+t]; if(!l||(l.lockedAt||0)<t0) free.push(t); }
  return free.length?`<div class="bm3-note" style="margin:0 12px 12px;font-size:1.05rem;text-align:center;line-height:1.4;color:#b45309">📱 ${L('No BridgeScore yet at')} ${free.map(t=>L('Table')+' '+t).join(', ')}: ${L('one of the players there opens it')}.</div>`:'';
}
window.bmViewer=function(t,nextR,l){
  if(bmPollInterval){ clearInterval(bmPollInterval); bmPollInterval=null; }
  bmTableNo=null; window.bmCodeTable=null; window._bmPin=null;
  const L=window.i18nText?i18nText:x=>x, s=getState(), VR=nextR||bmRndOf(t);
  if(!nextR) bmSeatSave(t);   // the pair is at this table this round: the phone knows where the pair goes next
  // the round over: this phone follows its pair to the next table by itself (its BridgeScore there, or this screen again)
  clearInterval(window._bmViewT); window._bmViewT=setInterval(async()=>{
    if(!document.querySelector('.bm3-viewer')){ clearInterval(window._bmViewT); return; }
    try{ await Promise.all(['state','movements','tableLocks','boards','pairs'].map(k=>DB.get(k))); }catch(e){ return; }
    const s2=getState(); if(s2.status!=='running') return;
    const mine=bgMine(s2,getMovements());
    if(mine&&!mine.t&&!mine.wait&&(+s2.currentRound||0)>VR){ clearInterval(window._bmViewT); bgByeOut(t); return; }   // its pair sits out now: out of BridgeScore
    if(!mine||!mine.t||mine.wait||bmRndOf(mine.t)<=VR) return;
    clearInterval(window._bmViewT); bmSide=mine.sd;
    const o=bmLockOther(mine.t); if(o){ bmViewer(mine.t,0,o); return; }
    lockTable(mine.t); bmTableNo=mine.t; window.bmCodeTable=mine.t; renderTableDetail(mine.t);
  },5000);
  document.getElementById('panelContent').innerHTML=`<div class="bm3 bm3w bm3-viewer"><div class="bm3-screen">
    <div class="bm3-display" style="text-align:center"><div class="bm3-contract" style="font-size:2.6rem">${L('Table')} ${t}</div><div class="bm3-sub" style="justify-content:center"><span>${L('Round')} ${nextR||s.currentRound}</span></div></div>
    <div class="bm3-note" style="margin:14px 12px;font-size:1.15rem;text-align:center;line-height:1.4">📱 ${L("This table's BridgeScore is on another phone")}${l&&(l.s||l.n)?': <b>'+cleanData(l.s||l.n)+'</b>':''}.<br>${L('The scores are entered there: you only play.')}</div>${bmNoPhoneHtml(VR)}
    <div class="bm3-actions"><button class="bm3-cancel" onclick="bmViewerTd(${t},${nextR||0})">🔑 TD</button><button class="bm3-ok" onclick="bmViewerRetry(${t},${nextR||0})">↻ ${L('Try again')}</button></div>
    ${tpHere()?'':`<button class="btn btn-full" style="margin-top:12px;min-height:56px;font-size:1.15rem;font-weight:700" onclick="bmViewerOther()">🔢 ${L('Choose another table')}</button>`}
  </div></div>`;
};
/* the user, 2026-12-12 (a phone wanted table 2 and was kept on table 3's "another phone" screen): back to the table numbers,
   all free to choose; this phone's own tables this round are let go and its seat is forgotten */
window.bmViewerOther=async function(){
  clearInterval(window._bmViewT); if(bmPollInterval){ clearInterval(bmPollInterval); bmPollInterval=null; }
  let lk={}; try{ lk=await DB.get('tableLocks')||{}; }catch(e){}
  let ch=0; Object.keys(lk).forEach(x=>{ if(+x.split('_')[0]===bmRndOf(+x.split('_')[1])&&lk[x]&&lk[x].by===BM_DEV){ delete lk[x]; ch=1; } });
  if(ch){ _cache['tableLocks']=lk; try{ await DB.set('tableLocks',lk); }catch(e){} }
  bmSeatForget(); bmTableNo=null; window.bmCodeTable=null;
  try{ sessionStorage.setItem('bg-free:'+CLUB_ID,'1'); sessionStorage.removeItem('bg-auto:'+CLUB_ID); }catch(e){}
  const q=new URLSearchParams(location.search), o=new URLSearchParams(); o.set('club',CLUB_ID); o.set('role','table'); o.set('p',window.bmCodePrefix||'00'); ['embed','lang'].forEach(k=>{ if(q.get(k)) o.set(k,q.get(k)); });
  try{ await endSession(); }catch(e){}
  location.replace(location.pathname+'?'+o.toString());
};
window.bmViewerRetry=async function(t,nextR){ try{ await DB.get('tableLocks'); await DB.get('state'); }catch(e){} const s=getState(); if(nextR&&nextR<=bmRndOf(t)) nextR=0; const l=bmLockOther(t,nextR||0); if(l){ bmViewer(t,nextR,l); toast('📱 '+(window.i18nText?i18nText("This table's BridgeScore is on another phone"):'')); return; } lockTable(t,nextR||0); bmTableNo=t; window.bmCodeTable=t; if(nextR) bmShowWaiting(t,nextR); else renderTableDetail(t); };
// the TD gives the table to this phone: the phone that held it is sent off (kicks), so only one phone enters scores
// (the user, 2026-12-17: after a TD takeover both phones at table 2 could still enter scores)
async function bmKickOld(t,r){ try{ const k=(r||bmRndOf(t))+'_'+t, kk=(await DB.get('kicks'))||{}; kk[k]=Date.now(); await DB.set('kicks',kk); }catch(e){} window._bgSatAt=Date.now()+1; }
window.bmViewerTd=async function(t,nextR){ if(!await bmTdAuth()) return; const s=getState(); if(nextR&&nextR<=bmRndOf(t)) nextR=0; await bmKickOld(t,nextR||0); lockTable(t,nextR||0); bmTableNo=t; window.bmCodeTable=t; addLog('warn','TD: table taken over by this phone','T'+t); if(nextR) bmShowWaiting(t,nextR); else renderTableDetail(t); };
function isTableLocked(tableNo){
  const locks=getTableLocks(), l=locks[tableLockKey(tableNo)];
  return !!l&&(l.lockedAt||0)>=(Date.parse(getState()._startedAt||0)||0);   // a lock from the last tournament does not count
}
let bmTableNo=null;
// a round's boards in the order this table plays them: from its first board (m.off: a 2–3 table Howell, each table starting elsewhere)
/* boards shared with another table this round (Howell for 2–3 tables, or a copied set; the user 2026-12-05: two tables need not
   play the same board at the same time): like Social Bridge, a board open at one table is busy at the other, which plays another */
function bmLockSet(m,tableNo,round,mv){
  if(!m) return false; if(m.social||m.teamMatch) return true; if(!m.boardStart) return false; mv=mv||getMovements();
  for(const k in mv){ if(!k.startsWith(round+'_')||+k.split('_')[1]===+tableNo) continue; const o=mv[k]; if(o&&o.boardStart===m.boardStart) return true; }
  return false;
}
function bmOrder(m,dEnd){ const a=[], b0=m.boardStart||1, b1=m.boardEnd||dEnd; for(let b=b0;b<=b1;b++) a.push(b); const o=(+m.off||0)%(a.length||1); return o?a.slice(o).concat(a.slice(0,o)):a; }
/* a table goes on to the next round without waiting for the others (the user, 2026-12-12): once its own boards are played,
   the two pairs coming to it next round have finished their tables and the table that had its next boards has finished them
   (nobody and no board still in play is needed there). One round ahead at most; every phone works it out the same way. */
function bmTblDone(t,r,mv,B,P){ const m=mv[r+'_'+t]; if(!m) return true; if((P[m.ns]||{}).isPhantom||(P[m.ew]||{}).isPhantom) return true;
  const bs=bmOrder(m,m.boardEnd||m.boardStart); return bs.length>0&&bs.every(b=>(B[t+'_'+r+'_'+b]||{}).status==='done'); }
function bmEarlyOk(t,R,mv,B,P){
  const r=R-1, m=mv[R+'_'+t]; if(!m||m.social||m.teamMatch||!m.boardStart) return false;
  // the user, 2026-12-16: once that table has finished its own boards the phone takes it at once (no waiting for the pair
  // or the boards coming there: they come to the table anyway)
  return bmTblDone(t,r,mv,B,P);
}
// the round a table plays now: the tournament's round, or the next one when the table may go on (above). The phone at a table
// keeps its round (window._bmPin) until its players start the next one: its pair may be leaving that table
function bmRndOf(t,raw){ const s=getState(), r=+s.currentRound||0;
  if(!raw&&window._bmPin&&+window._bmPin.t===+t&&window._bmPin.sid===s._startedAt) return window._bmPin.r;
  if(!t||s.status!=='running'||s.online||!(r<(+s.roundCount||0))||(_cache['opt']||{}).nr||(typeof bgTestOn==='function'&&bgTestOn())) return r;
  return bmEarlyOk(+t,r+1,getMovements()||{},getBoards()||{},getPairs()||{})?r+1:r; }
let bmSide='ns'; // 'ns' or 'ew' — which side is this device
let boardForm={level:null,suit:null,declarer:null,result:0,doubled:'',leadSuit:'',leadRank:'',isPass:false};
let bmPollInterval=null;
let bmTableState='select'; // 'select'|'confirm'|'play'|'approve'|'round_over'|'waiting'|'new_players'

function renderTablePanel(){
  const s=getState();
  const c=document.getElementById('panelContent');
  // If already in a table session, just refresh that table
  // But not if we're in new players / name entry screen
  if(!bmTableNo&&document.querySelector('.bm3-viewer')) return;   // showing another phone's table: stays until ↻ / TD
  if(bmTableNo){
    const inNameScreen=!!document.getElementById('ns1inp');
    if(inNameScreen) return; // don't disturb name entry
    renderTableDetail(bmTableNo);
    return;
  }
  // Release lock on current table if any
  bmTableState='select';
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  if(s.status==='setup'){
    c.innerHTML=`<div class="empty-state"><div class="empty-icon">⏳</div><div style="font-weight:600;margin-bottom:4px;">Tournament not started</div><div style="font-size:0.82rem;">Ask the director to start the tournament</div>${window.bmCodeTable?`<div style="margin-top:10px;font-size:1.4rem;font-weight:700;color:var(--gold);">Table ${window.bmCodeTable}</div>`:''}</div>`;
    return;
  }
  if(window.bmCodeTable){
    let n=window.bmCodeTable;
    { const sv=bmSeatOf(CLUB_ID); if(sv&&sv.c===window._bgCode&&sv.sid&&sv.sid===s._startedAt&&+sv.r===+bmRndOf(+sv.t)&&+sv.t>0&&+sv.t<=s.tableCount) n=window.bmCodeTable=+sv.t; }
    if(n<1||n>s.tableCount){ c.innerHTML=`<div class="empty-state"><div class="empty-icon">❌</div><div style="font-weight:600;">Table ${n} is not in this tournament</div></div>`; return; }
    const seat=bmSeatOf(CLUB_ID);
    if(seat&&seat.sd&&seat.sid===s._startedAt&&+seat.t===+n&&(seat.pid||+seat.r===+bmRndOf(n))) { const m=(getMovements()||{})[bmRndOf(n)+'_'+n]||{}; bmSide=seat.pid&&m.ew===seat.pid?'ew':seat.pid&&m.ns===seat.pid?'ns':+seat.r>+bmRndOf(n)?seat.sd:'ns'; }   // the pair this phone goes with (kept when the phone slept); not a side from an older round
    { const o=bmLockOther(n); if(o){ bmViewer(n,0,o); return; } }   // one BridgeScore a table
    // names just typed on the name screen for this table (also after the phone moved here by itself): saved first (bmShowNewPlayers)
    let pn=null; try{ pn=JSON.parse(sessionStorage.getItem(BG_PENDING)||'null'); }catch(e){}
    if(!(pn&&+pn.t===+n)&&seat&&+seat.t===+n&&+seat.r===+bmRndOf(n)&&seat.sid&&seat.sid===s._startedAt&&Date.now()-seat.at<12*3600e3){ lockTable(n); bmTableNo=n; renderTableDetail(n); return; }   // back at its table (the phone slept)
    lockTable(n); bmTableNo=n; bmShowNewPlayers(n, bmRndOf(n));
    return;
  }
  c.innerHTML=`
    <div class="bm-device">
      <div class="bm-lcd" style="text-align:center;">
        <div class="bm-lcd-row inv" style="display:inline-block;margin-bottom:6px;">BridgeGate · Round ${String(s.currentRound).padStart(2,'0')}</div>
        <div class="bm-lcd-row" style="text-align:center;color:var(--text);">Select your table number</div>
      </div>
      <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
        <input type="number" id="tableInput" min="1" max="${s.tableCount}" inputmode="numeric"
          style="font-size:2rem;text-align:center;padding:12px;width:140px;background:var(--surface2);border:2px solid var(--border2);border-radius:var(--radius);color:var(--text);outline:none;font-family:'DM Sans',sans-serif;">
        <div style="display:flex;gap:8px;">
          <button class="btn btn-ghost" onclick="bmSetSide('ns');bmSelectTable()">🔵 NS Side</button>
          <button class="btn btn-ghost" onclick="bmSetSide('ew');bmSelectTable()">🟡 EW Side</button>
        </div>
        <button class="btn btn-gold" style="min-width:180px;" onclick="bmSelectTable()">SELECT TABLE →</button>
      </div>
    </div>`;
  setTimeout(()=>document.getElementById('tableInput')?.focus(),80);
}

/* A player's phone, from BridgePlay's "Table No" (the organiser's link brings the club and the table code prefix):
   first the four players (member number or name), then the table number; the table signs in with prefix + number
   and its names go to the pairs sitting there, so the admin's Players list fills itself. */
const BG_PENDING='bg-pending-names';
/* a phone that has sat at a table in this tournament (anyone, the TD too; the user, 2026-12-05): its pair's table this round,
   from the movement — never the table numbers again (no going back to the old table); a mix-up: the TD's password opens them */
function bgMine(s,mv){
  const sv=bmSeatOf(CLUB_ID); if(!(sv&&sv.sid&&s&&sv.sid===s._startedAt&&+sv.t>0&&+sv.r>0)) return bgMineByName(s,mv);
  // the table's own phone (its owner plays elsewhere or not at all; the user, 2026-12-12): it stays at its table every round
  if(sv.fx) return bmRndOf(+sv.t)>=+sv.r?{t:+sv.t,sd:'ns',fx:1}:{t:+sv.t,sd:'ns',fx:1,wait:+sv.r};
  const m0=(mv||{})[sv.r+'_'+sv.t]||{};
  const pid=sv.pid||m0[sv.sd==='ew'?'ew':'ns']; if(!pid) return bgMineByName(s,mv);
  // OK pressed at the end of a round (the user, 2026-12-05): the seat is the next round's table, which may wait for the other tables
  if(+sv.r>(+s.currentRound||0)){
    let c=null; for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[sv.r+'_'+t]; if(m&&(m.ns===pid||m.ew===pid)){ c={t,sd:m.ew===pid?'ew':'ns'}; break; } }
    if(!c) return {t:0};   // the pair sits out that round
    return bmRndOf(c.t)>=+sv.r?c:{...c,wait:+sv.r};
  }
  return bgPairAt(s,mv,pid);
}
/* the phone's own player (the user, 2026-12-23: not the BridgePlay name, it gave too many problems): the name chosen at South
   when this phone first opened the BridgeScore in this tournament; that player is at the bottom and the phone goes with their pair */
const bgOwnKey=()=>'bg_me:'+CLUB_ID;
function bgOwnSet(n){ try{ const sid=getState()._startedAt||'', o=JSON.parse(localStorage.getItem(bgOwnKey())||'null'); if(o&&o.sid===sid&&o.n) return; localStorage.setItem(bgOwnKey(),JSON.stringify({sid,n})); }catch(e){}
  try{ bgSouthClaim(); }catch(e){}
  // this phone's table lock this round: its South's club name (the table numbers show it)
  try{ const L=getTableLocks()||{}; let ch=0; for(const k of Object.keys(L)) if(L[k]&&L[k].by===BM_DEV&&+k.split('_')[0]>=(+getState().currentRound||0)&&L[k].s!==String(n).slice(0,40)){ L[k].s=String(n).slice(0,40); ch=1; } if(ch) setTableLocks(L); }catch(e){} }
const bgOwnSeat=seats=>bgOwnFind(seats)||'S';
function bgOwnName(){ try{ const o=JSON.parse(localStorage.getItem(bgOwnKey())||'null'), sid=getState()._startedAt||''; return o&&o.sid===sid&&o.n?String(o.n):''; }catch(e){ return ''; } }
function bgOwnFind(seats){
  for(const c of [bgOwnName()].filter(Boolean)){ const f=foldName(c).trim(); if(!f) continue;
    for(const k of ['S','W','N','E']){ const a=foldName((seats||{})[k]||'').trim(); if(a&&(nameKey(a)===nameKey(f)||a.startsWith(f+' ')||f.startsWith(a+' '))) return k; } }
  return '';
}
// [top, left, right, bottom] with that seat at the bottom (clockwise: bottom, left, top, right)
const BG_ROT={S:['N','W','E','S'],W:['E','N','S','W'],N:['S','E','W','N'],E:['W','S','N','E']};
const bgOwnArea=seats=>{ const [t,l,r,b]=BG_ROT[bgOwnSeat(seats)]; return {[t]:'n',[l]:'w',[r]:'e',[b]:'s'}; };
/* whose phone is this: 'ns' or 'ew' when its owner (bgOwnName) sits at this table (the name, or "Umut" for "Umut Kaya"),
   '' when not (a TD's or a test phone; the user, 2026-12-12: two such phones went with the same pair to one table) */
function bmMeIn(m){
  const f=foldName(bgOwnName()).trim(); if(!f||!m) return '';
  const P=getPairs()||{}, hit=id=>{ const p=P[id]; if(!p||p.isPhantom) return false;
    return splitPairName(p.name||'').some(x=>{ const a=foldName(x).trim(); return a&&(nameKey(a)===nameKey(f)||a.startsWith(f+' ')||f.startsWith(a+' ')); }); };
  const ns=hit(m.ns), ew=hit(m.ew); return ns&&!ew?'ns':ew&&!ns?'ew':'';
}
// a pair's table now: this round's, or (its table finished) the next round's, playing at once when that table may go on
function bgPairAt(s,mv,pid){
  const at=R=>{ for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[R+'_'+t]; if(!m) continue; if(m.ns===pid) return {t,sd:'ns'}; if(m.ew===pid) return {t,sd:'ew'}; } return null; };
  const R=+s.currentRound||1, c=at(R), B=getBoards()||{}, P=getPairs()||{};
  if(!c||bmTblDone(c.t,R,mv,B,P)){ const n=R<(+s.roundCount||0)?at(R+1):null; if(n) return bmRndOf(n.t)>R?n:(c?{...n,wait:R+1}:{t:0}); }
  return c||{t:0};   // the pair sits out this round
}
/* a phone that never entered scores (the table's BridgeScore was on another phone; the user, 2026-12-05): its player's pair
   found by its owner's name (bgOwnName) among the pairs' names; once its table has played all its boards, the next round's table */
function bgMineByName(s,mv){
  const nm=bgOwnName().trim().toLowerCase(); if(!nm||!s||!mv) return null;
  // the same name, or (one pair only) a name that begins with it: "Umut" signed in, "Umut Kaya" at the table
  const P=getPairs()||{}, ids=Object.keys(P).filter(id=>P[id]&&!P[id].isPhantom), hs=id=>splitPairName(P[id].name||'').map(x=>String(x).trim().toLowerCase()).filter(Boolean);
  let pid=ids.find(id=>hs(id).includes(nm));
  if(!pid){ const L=ids.filter(id=>hs(id).some(x=>x.startsWith(nm+' ')||nm.startsWith(x+' '))); if(L.length===1) pid=L[0]; }
  if(!pid) return null;
  const at=R=>{ for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[R+'_'+t]; if(!m) continue; if(m.ns===pid) return {t,sd:'ns',m}; if(m.ew===pid) return {t,sd:'ew',m}; } return null; };
  return bgPairAt(s,mv,pid);
}
window.bgMineNow=async function(){ try{ const [s,mv]=await Promise.all([DB.get('state'),DB.get('movements'),DB.get('pairs'),DB.get('boards')]); return s&&s.status==='running'?bgMine(s,mv||{}):null; }catch(e){ return null; } };
// the waiting table tapped: the round started if every table has played, then that table's players and BridgeScore
window.bgWaitTap=async function(prefix,t){
  try{ await bgAutoNextRound(); }catch(e){}
  const s=await DB.get('state')||{}, mine=bgMine(s,await DB.get('movements')||{});
  if(mine&&!mine.wait&&mine.t){ bgPlayerNames(prefix,mine.t); return; }
  toast('⏳ '+(window.i18nText?i18nText('Table')+' '+t+': '+i18nText('not free yet — its BridgeScore opens by itself when its game ends.'):'')); bgPlayerEntry(prefix);
};
// the user, 2026-12-08: the phone showed the wrong table ("Masanız: 2"); the player taps the right free table and sits there,
// no TD password. This phone's own lock this round is released (that table is free again) and its seat record forgotten.
window.bgSwitchTable=async function(prefix,n){
  let lk={}; try{ lk=await DB.get('tableLocks')||{}; }catch(e){}
  const s=getState(); let ch=0;
  Object.keys(lk).forEach(x=>{ if(+x.split('_')[0]===bmRndOf(+x.split('_')[1])&&+x.split('_')[1]!==+n&&lk[x]&&lk[x].by===BM_DEV){ delete lk[x]; ch=1; } });
  if(ch){ _cache['tableLocks']=lk; try{ await DB.set('tableLocks',lk); }catch(e){} }
  try{ localStorage.removeItem('bg_seat:'+CLUB_ID); }catch(e){}
  window._bgFree=1; bgPlayerNames(prefix,n);
};
window.bgEntryTd=async function(prefix){ if(!await bmTdAuth()) return; window._bgFree=1; bgPlayerEntry(prefix); };
// the tournament now running: its table numbers; a tap asks for the four players at that table
window.bgPlayerEntry=async function(prefix){
  document.body.classList.add('bg-device'); window._bmPin=null;
  try{ if(sessionStorage.getItem('bg-free:'+CLUB_ID)){ sessionStorage.removeItem('bg-free:'+CLUB_ID); window._bgFree=1; } }catch(e){}   // "Choose another table": every number
  const box=document.querySelector('#loginScreen .login-box'); if(!box) return;
  ['clubGate','loginForm'].forEach(id=>{const el=document.getElementById(id); if(el) el.style.display='none';});
  let pe=document.getElementById('playerEntry');
  if(!pe){ pe=document.createElement('div'); pe.id='playerEntry'; box.appendChild(pe); }
  const s=await DB.get('state')||{};
  try{ await Promise.all([DB.get('pairs'),DB.get('boards'),DB.get('movements'),DB.get('opt')]); }catch(e){}
  // the tables taken this round are not offered (a table gone on to the next round: that round's lock)
  const lk=await DB.get('tableLocks')||{}, t0=Date.parse(s._startedAt||0)||0, lkR=k=>{ const [r,t]=k.split('_'); return +r===bmRndOf(+t); }, taken=new Set(Object.keys(lk).filter(k=>lkR(k)&&((lk[k]&&lk[k].lockedAt)||0)>=t0).map(k=>+k.split('_')[1]));
  { const sv=bmSeatOf(CLUB_ID); if(sv&&sv.sid&&sv.sid===s._startedAt) taken.delete(+sv.t); }   // this phone's own table (it was closed): offered again
  if(s.status!=='running'){ pe.innerHTML=`<div class="empty-state"><div class="empty-icon">⏳</div><div style="font-weight:600;margin-bottom:4px;">Tournament not started</div><div style="font-size:0.82rem;">Ask the director to start the tournament</div></div><button class="btn-primary" onclick="bgPlayerEntry('${prefix}')">↻</button>`; return; }
  try{ await Promise.all([DB.get('pairs'),DB.get('boards')]); }catch(e){}
  // the table numbers: free green, taken red with the first name of the phone holding its BridgeScore
  const keysHtml=(skip,free)=>Array.from({length:s.tableCount||0},(_,i)=>i+1).filter(n=>n!==skip).map(n=>{
      // a taken table shows whose phone holds its BridgeScore (the user, 2026-12-05: Nora had table 1, it was not shown at all)
      if(!taken.has(n)) return `<button class="bm3-key tfree" onclick="${free}('${prefix}',${n})">${n}</button>`;
      const l=lk[bmRndOf(n)+'_'+n]||{};
      return `<button class="bm3-key tbusy" style="display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1" onclick="bgTakenTap('${prefix}',${n})">${n}<small style="font-size:.85rem;font-weight:600;margin-top:4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">📱 ${cleanData((x=>x?bgFirst(x):String(l.n||'').split(' ')[0]||'🔒')((typeof southOf==='function'?southOf(getMovements&&getMovements(),getPairs(),bmRndOf(n)+'_'+n):'')||l.s))}</small></button>`; }).join('');
  { let mine=window._bgFree?null:bgMine(s,await DB.get('movements')||{}); const L=window.i18nText?i18nText:x=>x;
    // this phone already took a table this round (chose it, maybe gave no names; the user 2026-12-05: Nora's phone closed and
    // reopened sat at another table): that table is its own, no other
    if(!mine&&!window._bgFree){ const k=Object.keys(lk).find(k=>lkR(k)&&lk[k]&&lk[k].by===BM_DEV&&(lk[k].lockedAt||0)>=t0); if(k) mine={t:+k.split('_')[1],sd:''}; }
    if(mine){ if(mine.t&&mine.sd) bmSide=mine.sd;
      // came here by OK at the end of a round: the new table's BridgeScore opens by itself once its round has started
      { let a=null; try{ a=sessionStorage.getItem('bg-auto:'+CLUB_ID); }catch(e){}
        if(a&&!mine.wait&&mine.t&&bmRndOf(mine.t)>=+a){ try{ sessionStorage.removeItem('bg-auto:'+CLUB_ID); }catch(e){} bgPlayerNames(prefix,mine.t); return; }
        if(a&&!mine.wait&&!mine.t){ try{ sessionStorage.removeItem('bg-auto:'+CLUB_ID); }catch(e){} } }
      if(mine.wait){   // the next round has not started: the other tables are still playing (checked again every 5 seconds)
        // every phone waiting here also starts the next round once every table has played (the user, 2026-12-05: the other tables
        // had finished and the round did not start — the table that entered the last score had left)
        clearTimeout(window._bgWaitT); window._bgWaitT=setTimeout(async()=>{ if(!document.getElementById('bgWaitBox')) return; try{ await bgAutoNextRound(); }catch(e){} if(!document.getElementById('bgWaitBox')) return;
          // the table is free now: its BridgeScore opens by itself
          const x=await bgMineNow(); if(x&&!x.wait&&x.t){ bgPlayerNames(prefix,x.t); return; } bgPlayerEntry(prefix); },4000);
        pe.innerHTML=`<div class="bm-lcd" style="text-align:center;margin-bottom:10px;"><div class="bm-lcd-row inv" style="display:inline-block;">${cleanData(s.name||'BridgeGate')} · ${L('Round')} ${mine.wait}</div><div class="bm-lcd-row" style="text-align:center;color:var(--text);">${L('Your table')}</div></div>
          <button id="bgWaitBox" class="bm3-key" style="width:100%;min-height:150px;font-size:3rem;background:#1f5d36;color:#fff;border:0;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center" onclick="bgWaitTap('${prefix}',${mine.t})"><small style="font-size:1.1rem;font-weight:600">${L('Table')}</small>${mine.t}<small style="font-size:1rem;font-weight:600">${mine.sd==='ew'?L('East–West'):L('North–South')}</small><small style="font-size:1rem;font-weight:600;margin-top:6px;opacity:.9">👆 ${L('Open the BridgeScore of table')} ${mine.t}</small></button>
          ${(()=>{ const m=(getMovements()||{})[mine.wait+'_'+mine.t]||{}, P=getPairs()||{}, op=P[mine.sd==='ew'?m.ns:m.ew], bd=m.boardStart?(m.boardEnd&&m.boardEnd!==m.boardStart?m.boardStart+'–'+m.boardEnd:m.boardStart):'';
            return `<div class="bm3-note" style="margin:12px 2px 0;text-align:center;font-size:1.15rem;line-height:1.5">${bd?`🂠 ${L('Boards')}: <b>${bd}</b>`:''}${op?`<br>⚔️ ${L('Opponents')}: <b>${op.isPhantom?'—':cleanData(bgPairFirst(op.name))}</b>`:''}</div>`; })()}
          ${(()=>{ // which tables keep this round from starting (the user, 2026-12-17: three phones waited, table 3 had never entered round 1)
            const mv=getMovements()||{}, B=getBoards()||{}, P=getPairs()||{}, r0=+s.currentRound||1, w=[];
            for(let r=r0;r<mine.wait;r++) for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[r+'_'+t]; if(!m||bmTblDone(t,r,mv,B,P)) continue;
              const bs=bmOrder(m,m.boardEnd||m.boardStart); w.push(`${L('Table')} ${t} · ${L('Round')} ${r}: ${bs.filter(b=>(B[t+'_'+r+'_'+b]||{}).status==='done').length}/${bs.length}`); }
            return w.length?`<div class="bm3-note" style="margin:14px 2px 8px;text-align:center;font-size:1.1rem;line-height:1.5">⏳ ${L('Waiting for the scores of')}<br><b style="color:#b3261e">${w.join('<br>')}</b></div>`
              :`<div class="bm3-note" style="margin:14px 2px 8px;text-align:center;font-size:1.05rem">⏳ ${L('Table')} ${mine.t}: ${L('not free yet — its BridgeScore opens by itself when its game ends.')}</div>`; })()}
          <button class="btn-primary" style="width:100%" onclick="bgPlayerEntry('${prefix}')">↻ ${L('Try again')}</button>
          <button class="btn" style="width:100%;margin-top:10px" onclick="bgEntryTd('${prefix}')">🔑 ${L('TD: choose another table')}</button>`;
        return; }
      pe.innerHTML=`<div class="bm-lcd" style="text-align:center;margin-bottom:10px;"><div class="bm-lcd-row inv" style="display:inline-block;">${cleanData(s.name||'BridgeGate')} · ${L('Round')} ${mine.t?bmRndOf(mine.t):s.currentRound}</div><div class="bm-lcd-row" style="text-align:center;color:var(--text);">${mine.t?L('Your table'):L('Your pair sits out this round')}</div></div>
        ${mine.t?`<button class="bm3-key" style="width:100%;min-height:150px;font-size:3rem;background:#1f5d36;color:#fff;border:0;border-radius:16px;display:flex;flex-direction:column;align-items:center;justify-content:center" onclick="bgPlayerNames('${prefix}',${mine.t})"><small style="font-size:1.1rem;font-weight:600">${L('Table')}</small>${mine.t}${mine.sd?`<small style="font-size:1rem;font-weight:600">${mine.sd==='ew'?L('East–West'):L('North–South')}</small>`:''}<small style="font-size:1rem;font-weight:600;margin-top:6px;opacity:.9">👆 ${L('Open the BridgeScore of table')} ${mine.t}</small></button>`:`<button class="btn-primary" onclick="bgPlayerEntry('${prefix}')">↻</button>`}
        <button class="btn" style="width:100%;margin-top:14px" onclick="bgEntryTd('${prefix}')">🔑 ${L('TD: choose another table')}</button>`;
      return; } }
  pe.innerHTML=`<div class="bm-lcd" style="text-align:center;margin-bottom:10px;"><div class="bm-lcd-row inv" style="display:inline-block;">${s.name||'BridgeGate'}</div><div class="bm-lcd-row" style="text-align:center;color:var(--text);">Select your table number</div></div>
    <div class="bm3-keys k4" style="padding:0;">${keysHtml(0,'bgPlayerNames')}</div>`;
};
// a taken table tapped: the player whose name is on it (their phone closed, or another phone of theirs) takes its BridgeScore here;
// anyone else is told the BridgeScore is on that phone
window.bgTakenTap=async function(prefix,n){
  let lk={}; try{ lk=await DB.get('tableLocks')||{}; }catch(e){}
  const s=getState(), k=bmRndOf(n)+'_'+n, l=lk[k], u=(typeof me==='function'&&me())||{};
  const norm=x=>String(x||'').trim().toLocaleLowerCase();
  if(l&&l.n&&u.name&&norm(l.n)===norm(String(u.name).slice(0,30))){
    // this phone's other tables this round are freed: one table a phone
    Object.keys(lk).forEach(x=>{ if(x!==k&&+x.split('_')[0]===bmRndOf(+x.split('_')[1])&&lk[x]&&lk[x].by===BM_DEV) delete lk[x]; });
    lk[k]={...l,lockedAt:Date.now(),by:BM_DEV}; _cache['tableLocks']=lk; await DB.set('tableLocks',lk);
    // the old phone (if it is still open) leaves the table, as when the TD frees it: one BridgeScore a table
    try{ const kk=(await DB.get('kicks'))||{}; kk[k]=Date.now(); await DB.set('kicks',kk); }catch(e){}
    window._bgSatAt=Date.now()+1;
    bgPlayerNames(prefix,n); return; }
  bgTakenHere(prefix,n,l);
};
// the four players at the chosen table, drawn as the table: North at the top, South at the bottom, West and East at the sides
const BG_SEATS={N:'North',S:'South',E:'East',W:'West'};
// only the first name on the BridgeScore's screens (the user, 2026-12-08: the full names were too long)
// the first name; an initial ("T Demir", "T.Demir") goes with the surname
const bgFirst=x=>{ const w=String(x||'').trim().split(/\s+/); return (w[0]&&w[1]&&w[0].replace(/\.$/,'').length<=1?w[0]+' '+w[1]:w[0])||''; };
const bgPairFirst=n=>{ const [a,b]=splitPairName(n||''); return [bgFirst(a),bgFirst(b)].filter(Boolean).join(' & ')||cleanData(n||''); };
// a table someone else sat at this round (its lock is newer than the tournament's start): not this phone's player's
window.bgTableTaken=async function(n){
  try{ const [st,lk]=await Promise.all([DB.get('state'),DB.get('tableLocks')]); const s=st||{}, l=(lk||{})[bmRndOf(n)+'_'+n], t0=Date.parse(s._startedAt||0)||0;
    if(!l||((l.lockedAt)||0)<t0) return false;
    if(l.by) return l.by!==BM_DEV;   // one BridgeScore a table: another phone's, whoever's pair this is
    if(!window._bgFree){ const mine=bgMine(s,await DB.get('movements')||{}); if(mine&&+mine.t===+n) return false; }   // the pair's table this round: theirs too
    const sv=bmSeatOf(CLUB_ID); return !(sv&&+sv.t===+n&&sv.sid&&sv.sid===s._startedAt);
  }catch(e){ return false; }
};
// the table chosen: this phone takes its BridgeScore at once (the user 2026-12-05: two phones sat at table 1, neither had
// pressed Continue yet); another phone there already: this one is told so and only plays
window.bgClaim=async function(prefix,n){
  try{ await Promise.all([DB.get('state'),DB.get('tableLocks')]); }catch(e){}
  const e=window._bgEntry; if(!e||e.n!==n) return;
  const o=bmLockOther(n); if(o){ bgTakenHere(prefix,n,o); return; }
  if(!window._bgFree){ const s=getState(), lk=getTableLocks(), t0=Date.parse(s._startedAt||0)||0;
    const k=Object.keys(lk).find(k=>+k.split('_')[0]===bmRndOf(+k.split('_')[1])&&+k.split('_')[1]!==+n&&lk[k]&&lk[k].by===BM_DEV&&(lk[k].lockedAt||0)>=t0);
    if(k){ window._bgEntry=null; toast('🔒 '+(window.i18nText?i18nText('Your table'):'')+': '+k.split('_')[1]); bgPlayerEntry(prefix); return; } }
  // no club player's name on this phone yet (the user, 2026-12-26): the table is taken only once South chooses their name (bgSouthClaim)
  if(!window._bgFree&&!bgKnown()) return;
  lockTable(n);
};
// this phone has a club player's name this tournament, or sat at a table in it (its pair's phone, gone on with it)
function bgKnown(){ if(bgOwnName()) return true; try{ const sv=bmSeatOf(CLUB_ID); return !!(sv&&sv.sid&&sv.sid===getState()._startedAt); }catch(e){ return false; } }
// South chose their club name: this phone takes the table now, unless another phone took it meanwhile
async function bgSouthClaim(){
  const e=window._bgEntry; if(!e||!e.n) return;
  try{ await DB.get('tableLocks'); }catch(x){}
  const l=getTableLocks()[bmRndOf(e.n)+'_'+e.n]; if(l&&l.by===BM_DEV) return true;
  const o=bmLockOther(e.n); if(o){ bgTakenHere(e.prefix,e.n,o); return false; }
  lockTable(e.n); return true;
}
window.bgTakenHere=function(prefix,n,l){
  window._bgEntry=null;
  const pe=document.getElementById('playerEntry'); if(!pe) return;
  const L=window.i18nText?i18nText:x=>x;
  pe.innerHTML=`<div class="pe-tno">${L('Table')} ${n}</div>
    <div class="bm3-note" style="margin:14px 4px;font-size:1.15rem;text-align:center;line-height:1.4">📱 ${L("This table's BridgeScore is on another phone")}${l&&(l.s||l.n)?': <b>'+cleanData(l.s||l.n)+'</b>':''}.<br>${L('The scores are entered there: you only play.')}</div>${bmNoPhoneHtml(bmRndOf(n))}
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;"><button class="btn" style="margin:0" onclick="bgTakenTd('${prefix}',${n})">🔑 TD</button><button class="btn-primary" style="margin:0" onclick="bgPlayerNames('${prefix}',${n})">↻ ${L('Try again')}</button></div>
    <button class="btn btn-ghost" style="width:100%;margin-top:10px" onclick="bgPlayerEntry('${prefix}')">‹ ${L('Back')}</button><span id="bgTakenMark" hidden></span>`;
  // this phone only plays: when its table has played all its boards it shows the pair's next table (the user, 2026-12-05)
  clearInterval(window._bgTakenT); window._bgTakenT=setInterval(async()=>{
    if(!document.getElementById('bgTakenMark')){ clearInterval(window._bgTakenT); return; }
    try{ const [s,mv]=await Promise.all([DB.get('state'),DB.get('movements'),DB.get('pairs'),DB.get('boards')]); const x=s&&s.status==='running'?bgMineByName(s,mv||{}):null;
      if(x&&(x.wait||(x.t&&x.t!==+n))){ clearInterval(window._bgTakenT); bgPlayerEntry(prefix); } }catch(e){}
  },8000);
};
window.bgTakenTd=async function(prefix,n){ if(!await bmTdAuth()) return; window._bgFree=1; await bmKickOld(n); lockTable(n); window._bgEntry={prefix,n,seats:{N:'',S:'',E:'',W:''}}; addLog('warn','TD: table taken over by this phone','T'+n); bgPlayerNames(prefix,n); };
window.bgPlayerNames=function(prefix,n){
  document.body.classList.add('bg-device');
  let pe=document.getElementById('playerEntry');
  if(!pe){ const box=document.querySelector('#loginScreen .login-box'); if(!box) return; ['clubGate','loginForm'].forEach(id=>{const el=document.getElementById(id); if(el) el.style.display='none';}); pe=document.createElement('div'); pe.id='playerEntry'; box.appendChild(pe); }
  // BridgeScore: Fixed / Roaming (the user, 2026-12-09): asked once per tournament, on the first table chosen; Fixed = a table phone
  // a new table, a new round at the same table (a phone that only viewed, its pair back at the same number) or a new tournament: the names start afresh
  { const e0=window._bgEntry, r0=bmRndOf(n), sid=getState()._startedAt;
    if(!e0||e0.n!==n||(e0.sid&&sid&&e0.sid!==sid)){ window._bgEntry={prefix,n,r:r0,sid,seats:{N:'',S:'',E:'',W:''}}; bgClaim(prefix,n); }
    else if(e0.r&&r0&&e0.r!==r0){ e0.r=r0; e0.pre=0; e0.warned=0; e0.seats={N:'',S:'',E:'',W:''}; }   // this round's pairs: their names again
    else{ if(!e0.r) e0.r=r0; if(!e0.sid) e0.sid=sid; } }
  const st=window._bgEntry.seats;
  // the pairs' names known from an earlier round: already in their seats (the players only check them)
  if(!window._bgEntry.pre){ const m1=getMovements()[bmRndOf(n)+'_'+n], P=getPairs();
    if(m1&&P&&Object.keys(P).length){ window._bgEntry.pre=1; if(!st.N&&!st.S&&!st.E&&!st.W){ const [a,b]=splitPairName((P[m1.ns]||{}).name||''), [c,d]=splitPairName((P[m1.ew]||{}).name||''); const dn=x=>bgNoName(x)?'':x; st.N=dn(a); st.S=dn(b); st.E=dn(c); st.W=dn(d); } }
    else if(!window._bgPairLoad){ window._bgPairLoad=1; Promise.all([DB.get('pairs'),DB.get('movements'),DB.get('state')]).then(()=>{ window._bgPairLoad=0; if(window._bgEntry&&window._bgEntry.n===n&&!window._bgEntry.pre){ window._bgEntry.pre=1; bgPlayerNames(prefix,n); } }).catch(()=>{ window._bgPairLoad=0; }); } }
  // the club's member list (the user, 2026-12-16): South chooses the table, then their own name from the list and sits
  if(!('playerdb' in _cache)&&!window._bgDbLoad&&!window._bgEntry.dbTry){ window._bgDbLoad=1; window._bgEntry.dbTry=1; DB.get('playerdb').then(()=>{ window._bgDbLoad=0; if(window._bgEntry&&window._bgEntry.n===n&&bgMemOn()) bgPlayerNames(prefix,n); }).catch(()=>{ window._bgDbLoad=0; }); }
  if(bgMemOn()&&!window._bgEntry.sAsked&&!st.S&&(window._bgEntry.pre||bmRndOf(n)<=1)){ bgSeatEdit('S',1); return; }
  const miss=bgMissNames(n), red=k=>miss.includes(k==='N'||k==='S'?'ns':'ew')&&!st[k];
  const ar=bgOwnArea(st), seat=k=>`<button class="pe-pos pe-${k}" style="grid-area:${ar[k]};${red(k)?'border:3px solid #c0392b;background:#fdecea':''}" onclick="bgSeatEdit('${k}')"><small>${BG_SEATS[k]}</small><b>${st[k]?cleanData(bgFirst(st[k])):red(k)?'<span style="color:#c0392b">＋</span>':'＋'}</b></button>`;
  // the boards this table plays first: fetched from the board box before sitting down
  const s0=getState(), R0=bmRndOf(n), mv=getMovements()[R0+'_'+n];
  if(!mv&&!window._bgMovLoad&&!window._bgEntry.mvTry){ window._bgMovLoad=1; window._bgEntry.mvTry=1; Promise.all([DB.get('movements'),DB.get('state')]).then(()=>{ window._bgMovLoad=0; if(window._bgEntry&&window._bgEntry.n===n) bgPlayerNames(prefix,n); }).catch(()=>{ window._bgMovLoad=0; }); }
  const brd=mv?`<div class="pe-boards"><div><span>Boards</span> <b>${bName(mv.boardStart)}${mv.boardEnd!==mv.boardStart?' – '+bName(mv.boardEnd):''}</b></div><small>Take these boards to the table</small></div>`:'';
  const Lt=window.i18nText?i18nText:x=>x;
  const warn=miss.some(sd=>sd==='ns'?!st.N||!st.S:!st.E||!st.W)?`<div style="background:#fdecea;color:#a93226;border:2px solid #c0392b;border-radius:12px;padding:10px 12px;margin:8px 0;font-weight:800;font-size:1.1rem;text-align:center">⚠️ ${Lt('Enter the names of the pair coming from the bye')}</div>`:'';
  pe.innerHTML=`<div class="pe-tno">${Lt('Table')} ${n}<small>${Lt('Round')} ${R0||1}</small></div>${brd}${warn}<div class="pe-table">${seat('N')}${seat('W')}<div class="pe-mid">Table ${n}</div>${seat('E')}${seat('S')}</div>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:12px;">${tpHere()?`<button class="btn btn-ghost" onclick="tpTd()">🔑 TD</button>`:`<button class="btn btn-ghost" onclick="bgLeaveEntry('${prefix}')">🚪 Leave the table</button>`}<button class="btn-primary" style="margin:0;" onclick="bgPlayerSit()">Continue →</button></div>`;
};
// one seat: a member number (its name is shown at once) or a name; OK goes back to the table
// every club (the user, 2026-12-17: "as in Alanya Briç"): South chooses the table, then their name from the club's member list;
// a club with no list yet starts empty and the TD adds each new player (🆕)
const bgMemOn=()=>true;
window.bgSeatEdit=function(k,first){
  window._bgSeatK=k; if(!('playerdb' in _cache)) DB.get('playerdb');
  if(bgMemOn()) return bgSeatMem(k,first);
  bgFreshPairs().then(()=>{ if(window._bgSeatK===k&&(document.getElementById('peInput')?.value||'').trim()) bgSeatLook(); });   // the other tables' names now
  const pe=document.getElementById('playerEntry'), e=window._bgEntry; if(!pe||!e) return;
  // Cancel (red) left of the table, OK right of it (the user, 2026-12-05): both in sight above the name list
  pe.innerHTML=`<div style="display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;margin-bottom:10px;"><button class="btn" style="margin:0;background:#c0392b;color:#fff;border:0;font-weight:700;font-size:1.1rem;min-height:56px" onclick="bgPlayerNames('${e.prefix}',${e.n})">✕ Cancel</button><div class="bm-lcd" style="text-align:center;margin:0;"><div class="bm-lcd-row inv" style="display:inline-block;">Table ${e.n}</div><div class="bm-lcd-row" style="text-align:center;color:var(--text);">${BG_SEATS[k]}</div></div><button class="btn-primary" style="margin:0;font-size:1.1rem;min-height:56px" onclick="bgSeatOk('${k}')">✓ OK</button></div>
    <input id="peInput" class="pe-input" maxlength="40" autocomplete="off" placeholder="${(typeof fedNone==='function'&&fedNone())?i18nText('Name and surname'):'Member number or name'}" value="${cleanData(e.seats[k]||'')}" oninput="bgSeatLook()" onkeydown="if(event.key==='Enter')bgSeatOk('${k}')">
    <div id="peFound" class="pe-found"></div>`;
  setTimeout(()=>document.getElementById('peInput')?.focus(),80);
};
// a seat from the club's member list only (the user, 2026-12-16): the whole list under a search box; a new player: the TD
// adds them to the members (club password) and they sit there
function bgSeatMem(k,first){
  const pe=document.getElementById('playerEntry'), e=window._bgEntry; if(!pe||!e) return;
  const L=window.i18nText?i18nText:x=>x;
  const top=first?`<div class="pe-tno">${L('Table')} ${e.n}<small>${L('Round')} ${bmRndOf(e.n)||1}</small></div><div style="text-align:center;font-weight:800;font-size:1.25rem;margin:6px 0 10px">🧭 ${L(BG_SEATS[k])}: ${L('choose your name')}</div>`
    :`<div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;margin-bottom:10px;"><div class="bm-lcd" style="text-align:center;margin:0;"><div class="bm-lcd-row inv" style="display:inline-block;">${L('Table')} ${e.n}</div><div class="bm-lcd-row" style="text-align:center;color:var(--text);">${BG_SEATS[k]}</div></div><button class="btn" style="margin:0;background:#c0392b;color:#fff;border:0;font-weight:700;font-size:1.1rem;min-height:56px" onclick="bgPlayerNames('${e.prefix}',${e.n})">✕ ${L('Cancel')}</button></div>`;
  pe.innerHTML=`${top}<input id="peInput" class="pe-input" maxlength="40" autocomplete="off" placeholder="🔍 ${fedNone()?L('Search'):L('Name or member number')}" oninput="bgMemDraw()" onkeydown="if(event.key==='Enter'){const b=document.querySelectorAll('#peFound .pe-pick:not([disabled])');if(b.length===1)b[0].click();}">
    <div id="peFound" class="pe-found pe-list" style="max-height:52vh;overflow:auto"></div>
    <button class="btn" style="width:100%;margin-top:10px;min-height:54px;font-weight:800;background:#fff7e0;border:2px solid #d4a017;color:#7a5a00" onclick="bgSeatNew('${k}')">🆕 ${L('New player?')} 🔑 TD</button>
    ${first?`<button class="btn btn-ghost" style="width:100%;margin-top:8px" onclick="bgLeaveEntry('${e.prefix}')">‹ ${L('Back')}</button>`:''}`;
  bgMemDraw();
  bgFreshPairs().then(()=>{ if(window._bgSeatK===k) bgMemDraw(); });
}
window.bgMemDraw=function(){
  const out=document.getElementById('peFound'), e=window._bgEntry, k=window._bgSeatK; if(!out||!e) return;
  const v=(document.getElementById('peInput')?.value||'').trim(), words=foldName(v).split(/[\s.\-]+/).filter(Boolean);
  const C=clubNames().filter(n=>words.every(w=>foldName(n).split(/[\s.\-]+/).some(p=>p.startsWith(w)))).sort((a,b)=>a.localeCompare(b,'tr'));
  window._bgPicks=C;
  out.innerHTML=C.map((n,i)=>{ const w=bgWhere(e,k,n); return w?`<button type="button" class="pe-pick" disabled style="opacity:.55;display:flex;justify-content:space-between;align-items:center"><span>👤 ${cleanData(n)}</span><b style="color:#a93226;font-size:.95rem">🔒 ${cleanData(w)}</b></button>`:`<button type="button" class="pe-pick" style="min-height:50px;font-size:1.1rem" onclick="bgSeatPickName(${i})">👤 ${cleanData(n)}</button>`; }).join('')
    ||`<div class="pe-found no">${(window.i18nText?i18nText:x=>x)(clubNames().length?'Not in the club list':'The club list is empty: the TD adds each new player')}</div>`;
  // a club with a federation (the user, 2026-12-17): the federation's member number, or a name, finds the federation's members too
  clearTimeout(window._bgFedT); if(fedNone()||!v) return;
  window._bgFedT=setTimeout(async()=>{
    let F=[]; try{ if(/^\d{1,8}$/.test(v)){ const nm=await memberName(v); if(nm) F=[{num:v,name:nm}]; } else if(v.length>=2) F=await memberSearch(v); }catch(x){}
    if((document.getElementById('peInput')?.value||'').trim()!==v||!F.length) return;
    const ck=new Set(C.map(nameKey)), rows=F.filter(m=>!ck.has(nameKey(m.name))).slice(0,30); if(!rows.length) return;
    if(!C.length) out.innerHTML='';
    out.insertAdjacentHTML('beforeend',rows.map(m=>{ const w=bgWhere(e,k,m.name); return w?`<button type="button" class="pe-pick" disabled style="opacity:.55;display:flex;justify-content:space-between;align-items:center"><span>👤 ${cleanData(m.name)} <small>${cleanData(m.num)}</small></span><b style="color:#a93226;font-size:.95rem">🔒 ${cleanData(w)}</b></button>`:`<button type="button" class="pe-pick" style="min-height:50px;font-size:1.1rem" onclick="bgSeatPick('${cleanData(m.num)}')">🏳️ ${cleanData(m.name)} <small>${cleanData(m.num)}</small></button>`; }).join(''));
  },250);
};
// a new player: the TD (club password) adds them to the club's members; they sit in this seat
window.bgSeatNew=async function(k){
  const e=window._bgEntry; if(!e) return;
  _tdOk=0; const ok=await bmTdAuth(); if(!ok) return;   // the club password every time, from every account
  const pe=document.getElementById('playerEntry'); if(!pe||!window._bgEntry) return;
  const L=window.i18nText?i18nText:x=>x, typed=(document.getElementById('peInput')?.value||'').trim();
  pe.innerHTML=`<div class="pe-tno">${L('Table')} ${e.n}<small>${BG_SEATS[k]}</small></div>
    <div style="font-weight:800;font-size:1.15rem;margin:8px 0">🆕 ${L('New member: name and surname')}</div>
    <input id="peNew" class="pe-input" maxlength="40" autocomplete="off" autofocus value="${cleanData(typed)}" onkeydown="if(event.key==='Enter')bgSeatNewOk('${k}')">
    <div id="peFound" class="pe-found"></div>
    <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-top:12px"><button class="btn" style="margin:0;background:#c0392b;color:#fff;border:0;font-weight:700" onclick="_tdOk=0;bgSeatEdit('${k}',${!e.sAsked&&k==='S'?1:0})">✕ ${L('Cancel')}</button><button class="btn-primary" style="margin:0" onclick="bgSeatNewOk('${k}')">✓ ${L('Save')}</button></div>`;
  setTimeout(()=>{ const i=document.getElementById('peNew'); if(i){ i.focus(); try{ i.click(); }catch(x){} } },80);
};
window.bgSeatNewOk=async function(k){
  const e=window._bgEntry; if(!e) return;
  const v=clubNameFix((document.getElementById('peNew')?.value||'').trim()).slice(0,40), out=document.getElementById('peFound');
  if(v.split(/\s+/).filter(Boolean).length<2){ if(out){ out.className='pe-found no'; out.textContent='❓ '+(window.i18nText?i18nText('Name and surname'):''); } return; }
  await bgFreshPairs(); if(bgDupName(e,k,v)) return;
  try{ await PlayerDB.save([v]); }catch(x){}
  _tdOk=0;   // the TD's password only for this one member
  if(!e.sAsked) bgOwnSet(v); e.seats[k]=v; e.sAsked=1; bgPlayerNames(e.prefix,e.n);
};
// a member number typed: its name under the box (or that it is unknown, so a name can be typed instead)
let _bgLookT=0;
window.bgSeatLook=function(){
  clearTimeout(_bgLookT);
  _bgLookT=setTimeout(async()=>{
    const v=(document.getElementById('peInput')?.value||'').trim(), out=document.getElementById('peFound'); if(!out) return;
    if(!/^\d{1,8}$/.test(v)||fedNone()){
      // a name or surname: the club's members it fits (Turkish letters or not), then the federation's members with their numbers
      if(!v){ out.textContent=''; return; }
      const C=clubNameSearch(v), L=fedNone()||v.length<2?[]:await memberSearch(v);
      if((document.getElementById('peInput')?.value||'').trim()!==v) return;
      const ck=new Set(C.map(nameKey));
      out.className='pe-found pe-list'; window._bgPicks=C;
      // the user, 2026-12-12: a name already at another table shows that table (grey, not chosen)
      const e=window._bgEntry, k=window._bgSeatK, wh=n=>e&&k?bgWhere(e,k,n):'';
      out.innerHTML=C.map((n,i)=>{ const w=wh(n); return w?`<button type="button" class="pe-pick" disabled style="opacity:.55;display:flex;justify-content:space-between;align-items:center"><span>👤 ${cleanData(n)}</span><b style="color:#a93226;font-size:.95rem">🔒 ${cleanData(w)}</b></button>`:`<button type="button" class="pe-pick" onclick="bgSeatPickName(${i})">👤 ${cleanData(n)}</button>`; }).join('')
        +L.filter(m=>!ck.has(nameKey(m.name))).map(m=>`<button type="button" class="pe-pick" onclick="bgSeatPick('${m.num}')">👤 ${m.name} <small>${m.num}</small></button>`).join('');
      return;
    }
    const name=await memberName(v);
    if((document.getElementById('peInput')?.value||'').trim()!==v) return;
    out.textContent=name?'👤 '+name:'❓ '+v; out.className='pe-found'+(name?' ok':' no');
  },250);
};
// one of the club's members chosen: seated at once
// the pairs' names as they are now (the other tables may have entered theirs a moment ago; the user's test: duplicates got through)
const bgFreshPairs=async()=>{ try{ await Promise.all([DB.get('pairs'),DB.get('movements')]); }catch(e){} };
/* the user, 2026-12-12: a name already entered (another seat here, or a pair at another table) is not taken again */
// where a name already sits: '' (free), else "Table n" (this table's other seat, or the table of the pair it is in)
function bgWhere(e,k,v){
  const key=nameKey(v); if(!key||bgNoName(v)) return '';
  const L=window.i18nText?i18nText:x=>x;
  if(Object.keys(e.seats).some(k2=>k2!==k&&nameKey(e.seats[k2]||'')===key)) return L('Table')+' '+e.n;
  const R=bmRndOf(e.n), mv=getMovements()||{}, here=mv[R+'_'+e.n]||{}, P=getPairs()||{};
  for(const id in P){ if(id===here.ns||id===here.ew||!P[id]||P[id].isPhantom) continue;
    if(splitPairName(P[id].name||'').some(x=>nameKey(x)===key)){ let t=0; for(const mk in mv){ if(+mk.split('_')[0]===+R&&(mv[mk].ns===id||mv[mk].ew===id)){ t=+mk.split('_')[1]; break; } } return t?L('Table')+' '+t:'☕'; } }
  return '';
}
function bgDupName(e,k,v){
  const where=bgWhere(e,k,v);
  if(!where) return false;
  try{ clearTimeout(_bgLookT); }catch(x){}   // the name search would write over the message
  const out=document.getElementById('peFound'); const msg='⛔ '+i18nText('This name is already entered')+' ('+where+')';
  if(out){ out.className='pe-found no'; out.textContent=msg; } toast(msg);
  return true;
}
window.bgSeatPickName=async function(i){ const e=window._bgEntry, k=window._bgSeatK, n=(window._bgPicks||[])[i]; if(!e||!k||!n) return; await bgFreshPairs(); if(bgDupName(e,k,n)) return; if(!e.sAsked) bgOwnSet(n.slice(0,40)); e.seats[k]=n.slice(0,40); e.sAsked=1; bgPlayerNames(e.prefix,e.n); };
// a member chosen from the names found: seated at once
window.bgSeatPick=async function(num){
  const e=window._bgEntry, k=window._bgSeatK; if(!e||!k) return;
  const name=await memberName(num); if(!name) return; await bgFreshPairs(); if(bgDupName(e,k,name)) return;
  try{ await PlayerDB.save([name]); }catch(x){}   // a federation member seated: in the club's list from now on
  if(!e.sAsked) bgOwnSet(name.slice(0,40)); e.seats[k]=name.slice(0,40); e.sAsked=1; bgPlayerNames(e.prefix,e.n);
};
window.bgSeatOk=async function(k){
  const e=window._bgEntry; if(!e) return;
  let v=(document.getElementById('peInput')?.value||'').trim();
  if(!fedNone()&&/^\d{1,8}$/.test(v)){
    let name=await memberName(v);
    if(!name){
      // not in the list: the player's name, kept with the number for the next time
      const nm=(document.getElementById('peName')?.value||'').trim();
      if(!nm){ const out=document.getElementById('peFound'); if(out){ out.className='pe-found no'; out.innerHTML=`❓ ${v}<input id="peName" class="pe-input" maxlength="40" autocomplete="off" placeholder="${i18nText('Name and surname')}" style="margin-top:8px;" onkeydown="if(event.key==='Enter')bgSeatOk('${k}')">`; setTimeout(()=>document.getElementById('peName')?.focus(),50); } return; }
      name=nm.slice(0,60); addMember(v,name);
    }
    v=name;
  }
  else v=clubNameFix(v);   // the club's spelling of a member typed without Turkish letters ("c karadag" → "C.Karadağ")
  if(v){ await bgFreshPairs(); if(bgDupName(e,k,v)) return; }
  e.seats[k]=v.slice(0,40);
  bgPlayerNames(e.prefix,e.n);
};
// sign this phone in at that table (prefix + number); its names go to the pairs sitting there
/* a pair with no names yet after round 1 (it sat out — the bye — when the names were entered; the user, 2026-12-12):
   its seats are red and a warning asks for the names; "Pair 7" (the program's own name) counts as no name */
const bgNoName=x=>!String(x||'').trim()||/^\s*(pair|çift|par|paar|paire|pareja|coppia|para|пара)\s*\d+\s*$/i.test(String(x||''));
function bgMissNames(n){
  const R=bmRndOf(n); if(!(R>1)) return [];
  const m=getMovements()[R+'_'+n]||{}, P=getPairs()||{};
  return ['ns','ew'].filter(sd=>{ const p=P[m[sd]]; return p&&!p.isPhantom&&splitPairName(p.name||'').every(bgNoName); });
}
window.bgPlayerSit=async function(){
  const e=window._bgEntry; if(!e) return;
  // the round moved on while the names were on the screen: this round's names first
  if(e.r&&bmRndOf(e.n)&&e.r!==bmRndOf(e.n)){ bgPlayerNames(e.prefix,e.n); return; }
  // names missing for the pair from the bye: asked once more before going on
  { const st=e.seats, miss=bgMissNames(e.n).filter(sd=>sd==='ns'?!st.N||!st.S:!st.E||!st.W);
    if(miss.length&&!e.warned){ e.warned=1; toast('⚠️ '+(window.i18nText?i18nText('Enter the names of the pair coming from the bye'):'')); return; } }
  // once more with the names as they are now: two tables typing the same name at the same time
  await bgFreshPairs();
  for(const k of ['N','S','E','W']){ const v=e.seats[k]; if(v&&bgDupName(e,k,v)){ bgPlayerNames(e.prefix,e.n); return; } }
  // a phone with no club player's name takes no table (the user, 2026-12-26): South's name must be there (filled in from an earlier round: the pair's phone); the table is taken now
  if(!window._bgFree&&!bgKnown()){ if(!e.seats.S){ { const L2=window.i18nText?i18nText:x=>x; toast('🧭 '+L2(BG_SEATS.S)+': '+L2('choose your name')); } return; } }
  if(!window._bgFree){ try{ await DB.get('tableLocks'); }catch(x){} const l=getTableLocks()[bmRndOf(e.n)+'_'+e.n]; if(!(l&&l.by===BM_DEV)&&!bmLockOther(e.n)) lockTable(e.n); }   // free: this phone's now (held by another phone: it views, as before)
  { const ow=bgOwnFind(e.seats);
    if(ow) bmSide=ow==='E'||ow==='W'?'ew':'ns';   // which pair this phone goes with: its owner's (chosen at South first)   // the player who opened it on this phone
    // not a player here: the pair it came with (its seat says this table), else the opener's pair, North–South (the user, 2026-12-17)
    // its pair must be at this table this round (an old seat — a viewer whose pair sat out — does not count)
    else { const sv=bmSeatOf(CLUB_ID), m=(getMovements()||{})[bmRndOf(e.n)+'_'+e.n]||{}, ok=sv&&sv.sid===getState()._startedAt&&+sv.t===+e.n;
      bmSide=ok&&sv.pid&&m.ew===sv.pid?'ew':'ns'; } }
  if(await bgTableTaken(e.n)){ const l=(getTableLocks()||{})[bmRndOf(e.n)+'_'+e.n]; if(l&&l.by){ bgTakenHere(e.prefix,e.n,l); return; } toast('🔒 '+i18nText('This table is taken')); window._bgEntry=null; bgPlayerEntry(e.prefix); return; }
  try{ sessionStorage.setItem(BG_PENDING,JSON.stringify({t:e.n,...e.seats})); }catch(err){}
  window._bgEntry=null;
  document.getElementById('playerEntry')?.remove();
  document.getElementById('loginForm').style.display='block';
  window._bgWantTable=e.n; selRole('table');
  const cl=document.getElementById('clubLinks'); if(cl) cl.style.display='none';
  // the table's code from the running tournament (no code to type); a club without codes: prefix + table number
  let lv=null; try{ const r=await fetch(await fbRootUrl('/live/'+CLUB_ID+'.json'),{cache:'no-store'}); lv=r.ok?await r.json():null; }catch(err){}
  // a quick team match (a member started it): no codes, the player's BridgePlay session is enough
  const sq=getState(); if(!(lv&&lv.q)&&sq&&sq._quickTeam&&sq.status==='running') lv={...(lv||{}),q:1};   // a quick team match whose listing has no mark (or none at all): no code either
  // a member signed in to BridgePlay sits without a code (every tournament since 2026-11-27); a phone with nobody signed in
  // still uses the table's code
  if(window.bridgeUser&&window.bridgeUser()){ window._quickSeat=e.n; const w=document.getElementById('pwWrap'); if(w) w.style.display='none'; await doLogin(); if(document.getElementById('app').style.display!=='flex'&&w) w.style.display='block'; return; }
  const code=lv&&lv.k?lv.k['t'+e.n]:lv?e.prefix+String(e.n).padStart(2,'0'):null;
  if(code){
    const inp=document.getElementById('pwInput'), w=document.getElementById('pwWrap'); inp.value=code; if(w) w.style.display='none';
    await doLogin();
    // not signed in (a tournament started before the codes went with it): the player types the code
    if(document.getElementById('app').style.display!=='flex'){ if(w) w.style.display='block'; inp.value=''; inp.focus(); }
    return;
  }
  setTimeout(()=>document.getElementById('pwInput')?.focus(),80);   // no code known: the player types it
};


window.bmSetSide=function(side){bmSide=side;};
window.bmSelectTable=async function(){
  const s=getState();
  const n=parseInt(document.getElementById('tableInput')?.value||'');
  if(isNaN(n)||n<1||n>s.tableCount){toast('❌ Enter a valid table number (1-'+s.tableCount+')');return;}
  { const o=bmLockOther(n); if(o){ bmViewer(n,0,o); return; } }   // one BridgeScore a table
  lockTable(n);
  bmTableNo=n;
  bmShowNewPlayers(n, bmRndOf(n));
};

function renderTableDetail(tableNo){
  refreshTopbar(); bmSeatSave(tableNo);
  const s=getState(), R=bmRndOf(tableNo);
  window._bmPin={t:+tableNo,r:R,sid:s._startedAt};
  const movements=getMovements();const pairs=getPairs();const boards=getBoards();
  const mk=R+'_'+tableNo;
  const m=movements[mk]||{};
  const nsPair=pairs[m.ns]||{name:'—',id:m.ns};
  const ewPair=pairs[m.ew]||{name:'—',id:m.ew};
  const isPhantom=nsPair.isPhantom||ewPair.isPhantom;

  const boardList=[];
  for(const b of bmOrder(m,3)){
    const key=tableNo+'_'+R+'_'+b;
    boardList.push({boardNo:b,key,data:boards[key]||null});
  }
  const doneCount=boardList.filter(x=>x.data&&x.data.status==='done').length;
  const totalBoards=boardList.length;
  const nsNum=m.ns?m.ns.replace(/[^0-9]/g,''):'?';
  const ewNum=m.ew?m.ew.replace(/[^0-9]/g,''):'?';
  const lcdLine1=`RND ${String(R).padStart(2,' ')}  NS:${nsNum.padStart(2,' ')} EW:${ewNum.padStart(2,' ')} B${m.boardStart||'?'}-${m.boardEnd||'?'}`;

  const approvals=getApprovals();
  // Find the next (first un-done) board to play
  // Social Bridge: a board another table is playing now (taken in the last 40 minutes and not finished there) is busy
  // A team match: the two tables of a match play the same boards — a board the other table has open is busy there too
  // (its own key: match + board), and the second table starts half way through the boards, so the two do not meet
  const social=!!m.social, team=!!m.teamMatch, lk=b=>team?(m.matchId||'M')+'_'+b:b, locks=bmLockSet(m,tableNo,R,movements)?(_cache['boardLocks']||{}):{}, busyAt=b=>{ const l=locks[lk(b)]; if(!l||+l.t===+tableNo||Date.now()-(l.at||0)>40*60e3) return 0; return boards[l.t+'_'+R+'_'+b]?.status==='done'?0:+l.t; };
  const order=team&&m.mirrorTable&&+m.mirrorTable<+tableNo?(()=>{ const h=Math.floor(boardList.length/2); return [...boardList.slice(h),...boardList.slice(0,h)]; })():boardList;
  const nextBoard=order.find(bl=>!(bl.data&&bl.data.status==='done')&&!busyAt(bl.boardNo))||order.find(bl=>!(bl.data&&bl.data.status==='done'));
  const approvalPending=boardList.find(bl=>{
    const apk=tableNo+'_'+R+'_'+bl.boardNo;
    const ap=approvals[apk];
    return ap&&ap.status==='pending';
  });

  let boardsHTML='';
  if(approvalPending){
    const apk=tableNo+'_'+R+'_'+approvalPending.boardNo;
    const ap=approvals[apk];
    boardsHTML=`<div class="board-item pending">
      <span class="bi-num">Board ${bName(approvalPending.boardNo)}</span>
      <span class="bi-contract">${ap.contract||'—'}</span>
      <span style="font-size:0.72rem;color:var(--gold);">⏳ Awaiting approval</span>
      ${bmSide!==ap.side
        ?`<button class="btn btn-green btn-sm" onclick="bmApproveScore('${apk}')">✅ OK</button>`
        :`<button class="btn btn-red btn-sm" onclick="bmCancelApproval('${apk}')">✕</button>`}
    </div>`;
  } else if(nextBoard){
    boardsHTML=`<div class="board-item pending" style="border-color:var(--gold);cursor:pointer;" onclick="bmEnterBoard(${nextBoard.boardNo})">
      <span class="bi-num" style="color:var(--gold);font-size:1rem;">Board ${bName(nextBoard.boardNo)}</span>
      <span class="bi-contract" style="color:var(--text2);font-size:0.8rem;">${doneCount+1} of ${totalBoards} (next)</span>
      <span style="font-size:0.78rem;color:var(--text3);"></span>
      <button class="btn btn-gold btn-sm" onclick="event.stopPropagation();bmEnterBoard(${nextBoard.boardNo})">Enter ↵</button>
    </div>`;
  }
  // a played board's MP % and IMP against the other tables that have finished it (from this table's side)
  const cmpOf=bl=>{
    if(!(bl.data&&bl.data.status==='done'&&typeof bl.data.nsScore==='number')) return '';
    const o=getOtherTablesSameBoard(bl.boardNo,tableNo,R); if(!o.length) return '';
    let mp=0,imp=0; o.forEach(x=>{mp+=bl.data.nsScore>x.nsScore?2:bl.data.nsScore===x.nsScore?1:0; imp+=scoreToIMP(bl.data.nsScore-x.nsScore);});
    let pct=Math.round(mp/(2*o.length)*1000)/10, im=imp/o.length;
    if(bmSide==='ew'){ pct=Math.round((100-pct)*10)/10; im=-im; }
    return scoringShows().byImp?`IMP ${fmtImp(im)}`:`${pct} %`;
  };

  const allDone=doneCount===totalBoards&&totalBoards>0;
  if(allDone)unlockTable(tableNo); // Remove lock — table finished
  window._bgEndOf=allDone&&R<s.roundCount?R:null;
  if(allDone&&R<s.roundCount) bgAutoNextRound();
  if(allDone&&R>=s.roundCount) (s.currentRound>=s.roundCount?bgQuickFinish():bgAutoNextRound());   // the last round's boards all played: the tournament ends by itself (results archived); played ahead of the others: the round before must finish first, then it ends
  let actionHTML='';
  // a table phone: the round's end (where the pairs go) comes by itself a little after the last board
  if(allDone&&typeof tpHere==='function'&&tpHere()) tpEndMark(s._startedAt,R);
  if(allDone&&typeof tpHere==='function'&&tpHere()&&!window._tpEndT) window._tpEndT=setTimeout(()=>{ window._tpEndT=null; if(document.getElementById('app').style.display==='flex') tpGo(); },25000);
  if(allDone){
    if(R<s.roundCount){
      actionHTML=`<button class="btn btn-gold btn-full" style="margin-top:10px;" onclick="bmShowRoundOver(${tableNo},${R})">▶ Round Complete — Continue</button>`;
    } else {
      actionHTML=`<div class="next-round-card">
        <div class="nr-title">🏁 Tournament Finished</div>
        <div class="nr-main" style="font-size:1rem;margin-bottom:8px;">All boards completed</div>
        <div class="nr-detail" style="margin-bottom:14px;">Results can be viewed on the Screen display</div>
        <button class="btn btn-ghost btn-full" onclick="doLogout()" style="font-size:0.82rem;">← Log Out</button>
      </div>`;
    }
  }

  // the four players round the table (North at the top), as on a BridgeScore
  const [pN,pS]=splitPairName(nsPair.isPhantom?'':nsPair.name), [pE,pW]=splitPairName(ewPair.isPhantom?'':ewPair.name);
  // the boards of this round as large tiles: a played one with its score, the next one to tap
  const tiles=boardList.map(bl=>{
    const done=bl.data&&bl.data.status==='done', pend=approvalPending&&approvalPending.boardNo===bl.boardNo;
    const isNext=!done&&!pend&&!approvalPending&&nextBoard&&nextBoard.boardNo===bl.boardNo;
    const score=done&&typeof bl.data.nsScore==='number'?(bl.data.nsScore>0?'+':'')+bl.data.nsScore+' NS':done?'✓':'';
    const cmp=cmpOf(bl);
    const busy=!done&&!pend&&busyAt(bl.boardNo);
    return `<button class="sbb${done?' me':''}${isNext?' some':''}${pend?' pend':''}${busy?' busy':''}" ${done?`onclick="bmShowOthers(${bl.boardNo},1)"`:!pend&&!approvalPending&&!busy?`onclick="bmEnterBoard(${bl.boardNo})"`:'disabled'}><b>${bName(bl.boardNo)}</b><small>${done?'✓ '+score:pend?'⏳':busy?'🔒 '+busy:isNext?'▶':'—'}</small>${cmp?`<i>${cmp}</i>`:''}</button>`;
  }).join('');
  document.getElementById('panelContent').innerHTML=`
    <div class="bm3t">
      <div class="bm3t-pairs"><div><i>NS ${nsNum}</i><b>${[pN,pS].filter(Boolean).map(x=>cleanData(bgFirst(x))).join(' – ')||'—'}</b></div><div><i>EW ${ewNum}</i><b>${[pE,pW].filter(Boolean).map(x=>cleanData(bgFirst(x))).join(' – ')||'—'}</b></div></div>
      ${isPhantom?`<div class="bm3t-note">👻 Phantom pair — sit out</div>`:''}
      ${allDone?`<div class="bm3-step">All Boards Complete ✓</div>`:''}
      <div class="sbgrid">${tiles}</div>
      ${nextBoard&&!approvalPending&&!allDone&&!isPhantom&&!busyAt(nextBoard.boardNo)?`<button class="btn btn-gold btn-full" style="margin:16px 0 4px;min-height:72px;font-size:1.35rem;font-weight:800" onclick="bmEnterBoard(${nextBoard.boardNo})">▶ ${(window.i18nText?i18nText('Board'):'Board')} ${bName(nextBoard.boardNo)} · ${(window.i18nText?i18nText('Enter the score'):'Enter the score')}</button>`:''}
      ${!isPhantom?`<div class="bm3t-cmp">${[['N',pN],['W',pW],['E',pE],['S',pS]].map(([d,n])=>`<div class="c${d}"><i>${(window.i18nText?i18nText({N:'North',S:'South',E:'East',W:'West'}[d]):{N:'North',S:'South',E:'East',W:'West'}[d])}</i><b>${cleanData(n?bgFirst(n):'—')}</b></div>`).join('')}<div class="cT">${(window.i18nText?i18nText('Table'):'Table')} ${tableNo}</div></div>`:''}
      ${approvalPending?`<div class="bm3t-pendrow">${boardsHTML}</div>`:''}
      <div id="boardsSection">${actionHTML}</div>
    </div>`;


  // the other tables' results and the double dummy are on each finished board's own screen (tap its tile)
  if(typeof DB!=='undefined'&&Date.now()-(window._bgHandsAt||0)>15000){ window._bgHandsAt=Date.now(); Promise.all([DB.get('hands'),DB.get('dd')]).catch(()=>{}); }

  // Auto-poll for approvals
  if(bmPollInterval)clearInterval(bmPollInterval);
  bmPollInterval=setInterval(()=>bmPollApprovals(tableNo),1500);
}

function bmPollApprovals(tableNo){
  const s=getState(), R=bmRndOf(tableNo);
  const m=getMovements()[R+'_'+tableNo]||{};
  if(bmLockSet(m,tableNo,R)&&Date.now()-(window._bgLockT||0)>5000){ window._bgLockT=Date.now(); const was=JSON.stringify(_cache['boardLocks']||{}); Promise.all([DB.get('boardLocks'),DB.get('boards')]).then(()=>{ if(JSON.stringify(_cache['boardLocks']||{})!==was&&document.querySelector('.sbgrid')&&!document.getElementById('modalBg')?.classList.contains('open')) renderTableDetail(tableNo); }).catch(()=>{}); }
  const approvals=getApprovals();
  const boards=getBoards();
  let needRefresh=false;
  for(let b=m.boardStart||1;b<=(m.boardEnd||3);b++){
    const apk=tableNo+'_'+R+'_'+b;
    const ap=approvals[apk];
    if(ap&&ap.status==='approved'&&!(boards[apk]?.status==='done')){
      // Approval came in — save the board
      const bs=getBoards();
      bs[apk]={...ap,status:'done',time:new Date().toISOString()};
      setBoards(bs);
      // Remove approval
      const aps=getApprovals();
      delete aps[apk];
      setApprovals(aps);
      needRefresh=true;
    }
  }
  if(needRefresh)renderTableDetail(tableNo);
}

window.bmApproveScore=function(apk){
  const aps=getApprovals();
  if(!aps[apk]||aps[apk].status!=='pending')return;
  aps[apk].status='approved';
  setApprovals(aps);
  const [tableNo,round,boardNo]=apk.split('_');
  const bs=getBoards();
  bs[apk]={...aps[apk],status:'done',time:new Date().toISOString()};
  setBoards(bs);
  delete aps[apk];setApprovals(aps);
  addLog('ok',`Board ${boardNo} approved`,`Table ${tableNo} Round ${round}`);
  toast('✅ Score confirmed!');
  renderTableDetail(parseInt(tableNo));
};

window.bmCancelApproval=function(apk){
  const aps=getApprovals();
  delete aps[apk];setApprovals(aps);
  const [tableNo]=apk.split('_');
  toast('Approval cancelled');
  renderTableDetail(parseInt(tableNo));
};

window.bmShowRoundOver=function(tableNo,rnd){
  if(typeof tpHere==='function'&&tpHere()){ tpGo(); return; }   // a table phone: its own round-end screen (every pair's way)
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  const s=getState(), cr=rnd||bmRndOf(tableNo);
  window._bgEndOf=cr;
  const movements=getMovements();const pairs=getPairs();
  const nextR=cr+1;
  if(nextR>s.roundCount){
    showTableFinalResults(tableNo);
    return;
  }

  // Current round info for who's playing right now at this table
  const curM=movements[cr+'_'+tableNo]||{};
  const curNS=pairs[curM.ns]||{name:'—'};
  const curEW=pairs[curM.ew]||{name:'—'};

  // Swiss: next round's pairing may not exist yet (still waiting on other
  // tables to finish). Show a polling "waiting for pairing" screen instead
  // of the move instructions until it's ready.
  if(s.movement==='swiss'&&!movements[nextR+'_1']){
    document.getElementById('panelContent').innerHTML=`
      <div class="bm-device" style="max-width:360px;">
        <div class="round-over-screen">
          <div class="ro-badge">⏳</div>
          <div class="ro-title">Round ${cr} Complete</div>
          <div class="ro-sub">Waiting for other tables to finish so Round ${nextR}'s pairing can be calculated…</div>
        </div>
      </div>`;
    if(bmPollInterval)clearInterval(bmPollInterval);
    bmPollInterval=setInterval(()=>{
      maybeAdvanceSwissRound(); // redundant trigger — safe/idempotent
      if(getMovements()[nextR+'_1']){
        clearInterval(bmPollInterval);bmPollInterval=null;
        bmShowRoundOver(tableNo,cr); // re-render now that pairing exists
      }
    },2000);
    return;
  }

  // Find each pair's own next-round table by searching for their ID directly
  // (movement-agnostic — works whether they land as NS or EW, at any table).
  function findNextTable(pairId){
    if(!pairId)return null;
    for(const mk in movements){
      if(!mk.startsWith(nextR+'_'))continue;
      const mv=movements[mk];
      if(mv.ns===pairId||mv.ew===pairId)return parseInt(mk.split('_')[1]);
    }
    return null;
  }
  const nsNextTable=findNextTable(curM.ns);
  const ewNextTable=findNextTable(curM.ew);
  const nsStays=nsNextTable===tableNo;
  const ewStays=ewNextTable===tableNo;
  const nextM=movements[nextR+'_'+tableNo]||{};

  const okBtns=bmMoveBtns(tableNo,nextR,curM,nsNextTable,ewNextTable);   // first: it knows whose phone this is
  // full screen (the user, 2026-12-17): your pair's way big on top, this table's two pairs in two rows, the boards, OK at the bottom
  document.getElementById('panelContent').innerHTML=`
    <div class="ro4">
      <div class="ro4-hd"><span class="ro4-bell">🔔</span><div><div class="ro4-tt">Round ${cr} Complete!</div><div class="ro4-st">${(window.i18nText?i18nText:x=>x)('Table')} ${tableNo}</div></div></div>
      <div class="ro4-body">${bgMoveGuideHtml(tableNo,cr,nextR,curM,nsNextTable,ewNextTable)}</div>
      <div class="ro4-ok">${okBtns}</div>
    </div>`;
  ro4Fit(); setTimeout(ro4Fit,300);   // after i18n turned the words into the phone's language
};
// the whole round-end screen on the phone without scrolling (the user, 2026-12-18): tighter steps, then smaller as a whole
window.ro4Fit=function(){
  const r=document.querySelector('.ro4'), b=r&&r.querySelector('.ro4-body'), g=b&&b.querySelector('.ro4-g'); if(!g) return;
  r.classList.remove('fit1','fit2'); g.style.zoom='';
  const over=()=>b.scrollHeight>b.clientHeight+1;
  if(over()) r.classList.add('fit1'); if(over()) r.classList.add('fit2');
  if(over()){ const z=Math.max(.6,b.clientHeight/b.scrollHeight); g.style.zoom=z.toFixed(3); for(let i=0;i<8&&over();i++) g.style.zoom=(parseFloat(g.style.zoom)-.03).toFixed(3); }
};
window.addEventListener('resize',()=>{ if(document.querySelector('.ro4')) ro4Fit(); });

/* the OK at the end of a round (the user, 2026-12-17): the phone always goes with its pair — the pair of the player
   signed in on it, else the pair of the player who opened its BridgeScore (South, the side it sat on). A table left
   without a phone is taken by whoever chooses its number; a pair sitting out next round: its phone leaves BridgeScore. */
function bmMoveBtns(tableNo,nextR,curM,nsNext,ewNext){
  const L=window.i18nText?i18nText:x=>x;
  const who=bmMeIn(curM)||(bmSide==='ew'?'ew':'ns'); window._bmWho=who;
  const big='min-height:60px;font-size:1.2rem;font-weight:800';
  bmSide=who; const n=who==='ew'?ewNext:nsNext;
  if(!n) return `<button class="btn btn-gold btn-full" style="${big}" onclick="bgByeOut(${tableNo})">OK — ☕ ${L('Sits out (bye)')}</button>`;
  return `<button class="btn btn-gold btn-full" style="${big}" onclick="bmSetSide('${who}');bgMoveTo(${n},${nextR},${tableNo})">OK — ${n!==tableNo?'➜ '+L('Table')+' '+n:L('Stay at this table')+' · '+L('Table')+' '+n}</button>`;
}
// the phone's pair sits out the next round: the phone leaves BridgeScore (its table is free for the phone of the pair coming there)
window.bgByeOut=async function(tableNo){
  window._bgEndOf=null; window._bmPin=null;
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  try{ const lk=await DB.get('tableLocks')||{}; let ch=0; Object.keys(lk).forEach(k=>{ if(lk[k]&&lk[k].by===BM_DEV){ delete lk[k]; ch=1; } }); if(ch){ _cache['tableLocks']=lk; await DB.set('tableLocks',lk); } }catch(e){}
  bmSeatForget(); bmTableNo=null; window.bmCodeTable=null;
  try{ await endSession(); }catch(e){}
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ bgToClubs(); return; } }catch(e){}
  const q=new URLSearchParams(location.search), o=new URLSearchParams(); o.set('club',CLUB_ID); o.set('role','table'); o.set('p',window.bmCodePrefix||'00'); ['embed','lang'].forEach(k=>{ if(q.get(k)) o.set(k,q.get(k)); });
  location.replace(location.pathname+'?'+o.toString());
};
/* the movement guide at the end of a round (the user, 2026-12-17: simpler than the compass of four boxes):
   this phone's pair big on top (the table it goes to, its side there, its boards), then this table's two pairs
   one row each, where this table's boards go, who keeps the BridgeScore, a pair coming back from the bye */
function bgMoveGuideHtml(tableNo,cr,nextR,curM,nsNext,ewNext){
  const L=window.i18nText?i18nText:x=>x, mv=getMovements(), P=getPairs(), mine=bmSide==='ew'?'ew':'ns', pid=curM[mine], to=pid?(mine==='ew'?ewNext:nsNext):null;
  const bdOf=m=>m&&m.boardStart?(m.boardEnd&&m.boardEnd!==m.boardStart?bName(m.boardStart)+'–'+bName(m.boardEnd):String(bName(m.boardStart))):'';
  // this table's boards: the table that plays them next round
  let bTo=null; if(curM.boardStart) for(const k in mv){ if(!k.startsWith(nextR+'_')) continue; const m=mv[k]; if(m.boardStart===curM.boardStart){ bTo=+k.split('_')[1]; break; } }
  const cur=bdOf(curM);
  const nmOf=id=>{ const q=P[id]; return q&&!q.isPhantom?splitPairName(q.name||'').map(x=>cleanData(bgFirst(x))).filter(Boolean).join(' – '):''; };
  const SD={ns:L('North-South'),ew:L('East-West')};
  // where a pair goes: {nt table, d side there, bd boards, stay}
  const way=(id,nt,d0)=>{ if(!nt) return null; const m=mv[nextR+'_'+nt]||{}; return {nt,d:m.ns===id?'ns':m.ew===id?'ew':d0,bd:bdOf(m),stay:nt===tableNo}; };
  const wNS=way(curM.ns,nsNext,'ns'), wEW=way(curM.ew,ewNext,'ew'), wMe=mine==='ew'?wEW:wNS;
  let hero='';
  if(pid&&P[pid]&&!P[pid].isPhantom){
    const nm=nmOf(pid);
    hero=wMe?`<div class="ro4-me${wMe.stay?' stay':''}"><div class="l">${L('Your pair')}${nm?' · '+nm:''}</div>
        <div class="a">${wMe.stay?L('Stay at this table'):'➜ '+L('Go to')}</div><div class="t">${L('Table')} ${wMe.nt}</div>
        <div class="s">${SD[wMe.d]}</div>${wMe.bd?`<div class="b">${L('Board')} ${wMe.bd}</div>`:''}</div>`
      :`<div class="ro4-me bye"><div class="l">${L('Your pair')}${nm?' · '+nm:''}</div><div class="t">☕</div><div class="s">${L('Sits out (bye)')}</div></div>`;
  }
  const row=(side,id,w)=>{ const nm=nmOf(id) && nmOf(id).split(' – ').join('<br>'); if(!nm) return '';
    const tag=!w?`<div class="ro4-tag bye">☕ ${L('Sits out (bye)')}</div>`
      :`<div class="ro4-tag${w.stay?' stay':''}"><b>${w.stay?'⟲':'➜'} ${L('Table')} ${w.nt}</b><small>${SD[w.d]}${w.bd?' · '+L('Board')+' '+w.bd:''}</small></div>`;
    return `<div class="ro4-row${id===pid?' me':''}"><div class="ro4-sd">${side==='ns'?L(BG_SEATS.N)[0]+'<br>'+L(BG_SEATS.S)[0]:L(BG_SEATS.E)[0]+'<br>'+L(BG_SEATS.W)[0]}</div><div class="ro4-nm">${nm}<small>${SD[side]}</small></div>${tag}</div>`; };
  const rows=row('ns',curM.ns,wNS)+row('ew',curM.ew,wEW);
  const bx=cur&&bTo?`<div class="ro4-bx"><span class="ic">📦</span><div><small>${L('Boards')} ${cur}</small><b>${bTo===tableNo?L('Stay at this table'):'➜ '+L('Table')+' '+bTo}</b></div></div>`:'';
  // who enters the scores at this phone's next table: a pair staying there keeps its phone's BridgeScore; else the first phone to open it
  let bsl='';
  if(to){ const nm=mv[nextR+'_'+to]||{}, cm=mv[cr+'_'+to]||{}, stays=[nm.ns,nm.ew].find(id=>id&&(id===cm.ns||id===cm.ew));
    bsl=`<div class="ro4-ph">📱 ${stays===pid?L('The BridgeScore stays on this phone'):stays?L('The BridgeScore is used by the phone of the pair that stays at that table'):L('The BridgeScore is used by the first phone that opens that table')}</div>`; }
  else if(pid&&P[pid]&&!P[pid].isPhantom) bsl=`<div class="ro4-ph bye">📱 ☕ ${L('Your pair sits out next round: BridgeScore closes on this phone.')}</div>`;
  // a pair coming back from the bye next round to this table (or this phone's next table): told now, its names are entered there
  // (the user, 2026-12-12)
  { const inR=(R,id)=>Object.keys(mv).some(k=>k.startsWith(R+'_')&&(mv[k].ns===id||mv[k].ew===id));
    [...new Set([tableNo,to].filter(Boolean))].forEach(t=>{ const nm=mv[nextR+'_'+t]||{};
      [nm.ns,nm.ew].forEach(id=>{ const q=P[id]; if(!q||q.isPhantom||inR(cr,id)) return;
        const nn=splitPairName(q.name||'').filter(x=>!bgNoName(x)).map(bgFirst).join(' & ');
        bsl+=`<div class="ro4-ph warn">☕➜ ${L('A pair comes from the bye to table')} ${t}${nn?' ('+cleanData(nn)+')':''}: ${L('enter their names there')}</div>`; }); }); }
  return `<div class="ro4-g">${hero}<div class="ro4-lab">${L('Everyone at this table')}</div>${rows}${bx}${bsl}</div>`;
}
// the names of a table not sat at yet: back to BridgePlay's Clubs (or this program's table numbers) to choose again
window.bgLeaveEntry=function(prefix){
  { const e=window._bgEntry; if(e&&e.n){ try{ unlockTable(e.n); }catch(err){} } }   // the table taken on choosing it: free again
  window._bgEntry=null;
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ const U=P.eval('ui'), id=CLUB_ID; P.closeClubs(); if(typeof P.showClubs==='function'){ U.clubOpen=id; U.clubLive=null; P.showClubs(); if(P.clubTaken) P.clubTaken(id).then(x=>{ (U.clubTaken=U.clubTaken||{})[id]=x.taken; P.showClubs(); }); } return; } }catch(e){}
  bgPlayerEntry(prefix);
};
// the director took this device off its table: back to BridgePlay's Clubs (no question asked)
window.bgKicked=async function(){
  if(tpHere()){ tpGo(); return; }   // a table phone stays at its table
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  bmTableNo=null; window.bmCodeTable=null; window._bgSatAt=null; bmSeatForget();   // taken off by the TD: it no longer goes with its pair
  try{ await endSession(); }catch(e){}
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ P.closeClubs(); if(typeof P.flash==='function') P.flash('🚪 '+(window.i18nText?i18nText('The director took you off the table.'):'The director took you off the table.'),3500); return; } }catch(e){}
  location.reload();
};
// the wrong table chosen: it is free again, and the player chooses again in BridgePlay's Clubs
window.bgLeaveTable=async function(){
  if(tpHere()){ tpTd(); return; }
  const L=window.i18nText?i18nText:x=>x;
  if(!await confirmDialog(L('Leave this table? It becomes free again and you choose your table again.'),{title:'🚪',confirmLabel:L('Leave the table'),danger:false})) return;
  if(!await bmTdAuth()) return;   // the phone stays with its player all the tournament: only the TD takes it off (the user, 2026-12-19)
  const t=bmTableNo; bmSeatForget(); if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  try{ if(t){ const lk=getTableLocks(); delete lk[tableLockKey(t)]; await DB.set('tableLocks',lk); } }catch(e){}   // written before the page goes away
  try{ if(typeof bgTestOn==='function'&&bgTestOn()) sessionStorage.removeItem('bgTestMine:'+CLUB_ID); }catch(e){}
  bmTableNo=null; window.bmCodeTable=null;
  try{ await endSession(); }catch(e){}
  // inside BridgePlay: back to its Clubs, with the tables as they are now
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ const U=P.eval('ui'), id=CLUB_ID; P.closeClubs(); if(typeof P.showClubs==='function'){ U.clubOpen=id; U.clubLive=null; P.showClubs(); if(P.clubTaken) P.clubTaken(id).then(x=>{ (U.clubTaken=U.clubTaken||{})[id]=x.taken; P.showClubs(); }); } return; } }catch(e){}
  location.reload();
};
// this device goes with its pair: the next round's table (the waiting screen there; the scores are entered there)
window.bgMoveTo=function(t,nextR,from,fx){
  window._bgEndOf=null; window._bmPin=null;
  // a test tournament: this table has seen where to go; the next round may start
  if(typeof bgTestOn==='function'&&bgTestOn()){ DB.get('ready').then(v=>{ const r=v||{}; r[(nextR-1)+'_'+from]=true; DB.set('ready',r); }).catch(()=>{}); }
  // the pair moves: this device leaves its table now (another device may take it) and goes with its player straight
  // to the new table (no number to type); there the new players confirm who sits where and the boards follow.
  // Whoever signs out leaves the table free: another player picks its number and goes on.
  const pid=fx?'':(getMovements()[(nextR-1)+'_'+from]||{})[bmSide==='ew'?'ew':'ns'];
  { const nm=getMovements()[nextR+'_'+t]||{}; if(pid) bmSide=nm.ew===pid?'ew':'ns'; }   // the side at the new table
  if(fx) bmSide='ns';
  // the user's way (2026-12-05): OK takes the player back to the club's card; there "Table No" shows the pair's new table
  // (once the round has started), and the first phone to take it there enters its scores
  if(role==='table'&&CLUB_ID&&!(typeof bgTestOn==='function'&&bgTestOn())){
    // no code kept (c ''): BridgePlay does not take the phone back to the old table; the table is chosen on the club's card
    try{ const sv=bmSeatOf(CLUB_ID)||{u:(me()||{}).key||'',c:window._bgCode||'',p:window.bmCodePrefix||'',sid:getState()._startedAt||''}; localStorage.setItem('bg_seat:'+CLUB_ID,JSON.stringify({...sv,c:'',t:t||from,r:nextR,sd:bmSide==='ew'?'ew':'ns',pid:pid||'',fx:fx?1:0,at:Date.now()})); }catch(e){}
    if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
    bmTableNo=null; window.bmCodeTable=null;
    // the user, 2026-12-12: fully automatic — no going back to the club's card; this page opens the new table's
    // "Table No" screen itself, which waits for the round and then opens that table's BridgeScore by itself
    try{ sessionStorage.setItem('bg-auto:'+CLUB_ID,String(nextR)); }catch(e){}
    const q=new URLSearchParams(location.search), o=new URLSearchParams(); o.set('club',CLUB_ID); o.set('role','table'); o.set('p',window.bmCodePrefix||'00'); ['embed','lang'].forEach(k=>{ if(q.get(k)) o.set(k,q.get(k)); });
    Promise.resolve().then(()=>endSession()).catch(()=>{}).then(()=>{ location.replace(location.pathname+'?'+o.toString()); });
    return;
  }
  t=t||from;
  if(t!==from){ try{ unlockTable(from); }catch(e){} bmTableNo=null; window.bmCodeTable=null; bgAutoSit(t,nextR,from); return; }
  // the pair stays: this phone keeps the table for the next round too (unless the arriving pair's phone took it first)
  { const o=bmLockOther(t,nextR); if(o){ bmViewer(t,nextR,o); return; } lockTable(t,nextR); }
  bmShowWaiting(t,nextR);
};
// the new table taken by this device; if another phone already has it open there, the player chooses: this phone
// too, or the table numbers (the old screen) to sit elsewhere
window.bgAutoSit=async function(t,nextR,from){
  const L=window.i18nText?i18nText:x=>x;
  // the new table already has its BridgeScore on another phone (the other pair's, there first): this one only shows it
  { const o=bmLockOther(t,nextR); if(o){ bmViewer(t,nextR,o); return; } }
  lockTable(t,nextR); bmTableNo=t; window.bmCodeTable=t;
  try{ if(typeof bgTestOn==='function'&&bgTestOn()) sessionStorage.setItem('bgTestMine:'+CLUB_ID,String(t)); }catch(e){}
  bmShowWaiting(t,nextR);
};
window.bmShowWaiting=function(tableNo,nextR){
  // nextR is passed explicitly — never computed from currentRound (which may already have advanced)
  const movements=getMovements();const pairs=getPairs();
  const nextM=movements[nextR+'_'+tableNo]||{};
  const nextNS=pairs[nextM.ns]||{name:'—',isPhantom:false};
  const nextEW=pairs[nextM.ew]||{name:'—',isPhantom:false};

  document.getElementById('panelContent').innerHTML=`
    <div class="bm-device" style="max-width:360px;">
      <div class="bm-lcd">
        <div class="bm-lcd-row inv">Table ${String(tableNo).padStart(2,' ')}  ·  Round ${String(nextR).padStart(2,' ')}</div>
        <div class="bm-lcd-row">Waiting for Players</div>
        <div class="bm-lcd-row blink">🔵 ${cleanData(bgPairFirst(nextNS.name))}  🟡 ${cleanData(bgPairFirst(nextEW.name))}</div>
        <div class="bm-lcd-row">Boards ${nextM.boardStart||'?'} – ${nextM.boardEnd||'?'}</div>
      </div>
      <div class="waiting-screen">
        <div class="waiting-icon">⏳</div>
        <div class="waiting-title">Waiting for players</div>
        <div class="waiting-sub">Please take your seats at Table ${tableNo}</div>
      </div>
      <button class="btn btn-gold btn-full" style="margin-top:16px;" onclick="bmShowNewPlayers(${tableNo},${nextR})">Players seated →</button>
    </div>`;
};

window.bmShowNewPlayers=function(tableNo,roundNo){
  bmTableNo=tableNo; // ensure set before subscribe fires
  const movements=getMovements();const pairs=getPairs();const s=getState();
  const m=movements[roundNo+'_'+tableNo]||{};
  // the players came in through "Table No" and gave their names first: they sit down at once
  let pend=null; try{ pend=JSON.parse(sessionStorage.getItem(BG_PENDING)||'null'); sessionStorage.removeItem(BG_PENDING); }catch(e){}
  if(pend&&+pend.t===+tableNo){
    const p=getPairs();
    if(m.ns&&p[m.ns]&&(pend.N||pend.S)) p[m.ns].name=joinPairName(pend.N||'',pend.S||'');
    if(m.ew&&p[m.ew]&&(pend.E||pend.W)) p[m.ew].name=joinPairName(pend.E||'',pend.W||'');
    setPairs(p);   // players' names are not added to the club's member list (only the TD adds members)
    if(pend.N||pend.S||pend.E||pend.W) addLog('ok','Player names entered',`T${tableNo} R${roundNo}: ${joinPairName(pend.N||'',pend.S||'')} vs ${joinPairName(pend.E||'',pend.W||'')}`);
    { const o=bmLockOther(tableNo,roundNo); if(o){ bmViewer(tableNo,0,o); return; } }
    lockTable(tableNo,roundNo); bmStartNewRound(tableNo,roundNo); return;
  }
  if(typeof bgTestOn==='function'&&bgTestOn()&&m.ns&&pairs[m.ns]){ const u=window.bridgeUser&&window.bridgeUser(), nm=u&&(u.name||u.key); const [a,b]=splitPairName(pairs[m.ns].name); if(nm&&a!==nm){ pairs[m.ns].name=joinPairName(nm,b||a); setPairs(pairs); } }
  const nsPair=pairs[m.ns]||{name:'',isPhantom:false};
  const ewPair=pairs[m.ew]||{name:'',isPhantom:false};
  const [ns1,ns2]=splitPairName(nsPair.name);
  const [ew1,ew2]=splitPairName(ewPair.name);
  const hasNames=ns1||ns2||ew1||ew2;

  // Determine if names already entered (from admin or previous entry)
  // Show editable fields always so players can confirm/correct
  document.getElementById('panelContent').innerHTML=`
    <div class="bm-device" style="max-width:380px;">
      <div class="new-players-screen">
        <div class="np-title">✅ Round ${roundNo} — Table ${tableNo}</div>
        <p style="font-size:0.78rem;color:var(--text2);text-align:center;margin-bottom:14px;">Please confirm or enter your names</p>

        <div style="background:var(--bluedim);border:1px solid rgba(91,155,213,0.25);border-radius:var(--radius-sm);padding:12px;margin-bottom:10px;">
          <div style="font-size:0.68rem;font-weight:700;color:var(--blue);letter-spacing:1px;text-transform:uppercase;margin-bottom:8px;">🔵 North-South</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <input id="ns1inp" value="${ns1}" data-member placeholder="Member number or name"
              style="padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.88rem;outline:none;font-family:inherit;width:100%;">
            <input id="ns2inp" value="${ns2}" data-member placeholder="Member number or name"
              style="padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.88rem;outline:none;font-family:inherit;width:100%;">
          </div>
        </div>

        <div style="background:var(--golddim);border:1px solid rgba(201,168,76,0.25);border-radius:var(--radius-sm);padding:12px;margin-bottom:14px;">
          <div style="font-size:0.68rem;font-weight:700;color:var(--gold);letter-spacing:1px;text-transform:uppercase;margin-bottom:8px;">🟡 East-West</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <input id="ew1inp" value="${ew1}" data-member placeholder="Member number or name"
              style="padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.88rem;outline:none;font-family:inherit;width:100%;">
            <input id="ew2inp" value="${ew2}" data-member placeholder="Member number or name"
              style="padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:0.88rem;outline:none;font-family:inherit;width:100%;">
          </div>
        </div>

        <div style="background:var(--surface2);border-radius:8px;padding:10px 12px;margin-bottom:14px;text-align:center;">
          <div style="font-size:0.65rem;color:var(--text3);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px;">Boards to play</div>
          <div style="font-size:1.3rem;font-weight:700;color:var(--gold);">B${m.boardStart||'?'} – B${m.boardEnd||'?'}</div>
          <div style="font-size:0.75rem;color:var(--text2);margin-top:2px;">${(m.boardEnd||3)-(m.boardStart||1)+1} boards this round</div>
        </div>

        <button class="btn btn-green btn-full" onclick="bmConfirmPlayersAndStart(${tableNo},${roundNo},'${m.ns||''}','${m.ew||''}')">✅ Confirm — Start Playing</button>
        <button class="btn btn-ghost btn-full" style="margin-top:8px;" onclick="bgLeaveTable()">🚪 Leave the table</button>
      </div>
    </div>`;

  // Focus first empty field + wire autocomplete
  setTimeout(()=>{
    const f=['ns1inp','ns2inp','ew1inp','ew2inp'].find(id=>!document.getElementById(id)?.value);
    if(f)document.getElementById(f)?.focus();
    // Autocomplete from PlayerDB
    const suggestions = PlayerDB.getAll();
    if(suggestions.length){
      ['ns1inp','ns2inp','ew1inp','ew2inp'].forEach(id=>{
        const inp = document.getElementById(id); if(!inp)return;
        inp.setAttribute('list','playerSuggestions');
      });
      let dl = document.getElementById('playerSuggestions');
      if(!dl){ dl=document.createElement('datalist'); dl.id='playerSuggestions'; document.body.appendChild(dl); }
      dl.innerHTML = suggestions.slice(0,50).map(n=>`<option value="${n.replace(/"/g,'&quot;')}">`).join('');
    }
  },80);
};

window.bmConfirmPlayersAndStart=async function(tableNo,roundNo,nsId,ewId){
  // a member number not yet turned into a name: look it up now
  const val=async id=>{ let v=(document.getElementById(id)?.value||'').trim(); if(/^[0-9]{1,8}$/.test(v)) v=(await memberName(v))||v; else v=clubNameFix(v); return v; };
  const ns1=await val('ns1inp'), ns2=await val('ns2inp'), ew1=await val('ew1inp'), ew2=await val('ew2inp');
  const p=getPairs();
  if(nsId&&p[nsId]){p[nsId].name=joinPairName(ns1,ns2);}
  if(ewId&&p[ewId]){p[ewId].name=joinPairName(ew1,ew2);}
  setPairs(p);
  if(ns1||ns2||ew1||ew2)addLog('ok','Player names entered',`T${tableNo} R${roundNo}: ${joinPairName(ns1,ns2)} vs ${joinPairName(ew1,ew2)}`);
  // Re-lock for the new round (unless another phone has this table's BridgeScore already)
  { const o=bmLockOther(tableNo,roundNo); if(o){ bmViewer(tableNo,0,o); return; } }
  lockTable(tableNo,roundNo);
  bmStartNewRound(tableNo,roundNo);
};

window.bmStartNewRound=function(tableNo,roundNo){
  window._bmPin=null;
  if(bmRndOf(tableNo,1)<roundNo){
    toast('⏳ The next round starts when every table has finished this round');
    if(bmPollInterval)clearInterval(bmPollInterval);
    bmPollInterval=setInterval(()=>{
      if(typeof bgAutoNextRound==='function') bgAutoNextRound();
      if(bmRndOf(tableNo,1)>=roundNo){
        clearInterval(bmPollInterval);bmPollInterval=null;
        bmTableNo=tableNo;
        renderTableDetail(tableNo);
      }
    },3000);
    return;
  }
  bmTableNo=tableNo;
  renderTableDetail(tableNo);
};


// ── Board Entry Form ──
window.bmEnterBoard=function(boardNo){
  const m0=bmXM()[bmRound()+'_'+bmTableNo]||{};
  if(bmLockSet(m0,bmTableNo,bmRound(),bmXM())&&bmTableNo&&!window._tdEdit){ const key=m0.teamMatch?(m0.matchId||'M')+'_'+boardNo:String(boardNo); (async()=>{ try{ const L=(await DB.get('boardLocks'))||{}, put=async(b,v)=>fetch(await fbUrl('/boardLocks/'+b+'.json'),{method:'PUT',body:JSON.stringify(v)});
    for(const [b,l] of Object.entries(L)) if(l&&+l.t===+bmTableNo&&b!==key) await put(b,null);
    await put(key,{t:bmTableNo,at:Date.now()}); const N={}; for(const [b,l] of Object.entries(L)) if(!(l&&+l.t===+bmTableNo)) N[b]=l; N[key]={t:bmTableNo,at:Date.now()}; _cache['boardLocks']=N; }catch(e){} })(); }
  const vuln=getVuln(boardNo);
  const key=bmTableNo+'_'+bmRound()+'_'+boardNo;
  const existing=bmXB()[key]||(window._tdEdit&&!bmArc()?getApprovals()[key]:null);   // the TD: a result still waiting for the OK is corrected too
  boardForm={level:null,suit:null,declarer:null,result:0,doubled:'',leadSuit:'',leadRank:'',isPass:false,vuln,boardNo};
  if(!existing)boardForm._startTime=Date.now();
  renderBoardForm(boardNo,vuln,existing);
};

// BridgeScore, one step a screen (each fits a phone): the contract → who played it (the compass: North at the top
// with the player's name, South below, East and West at the sides) → the opening lead → the tricks declarer took →
// the result to confirm. After the opponents' approval: the other tables' results on this board, then the next board
let bmStepNo = 'contract';
const BM_DIRS = ['N', 'E', 'S', 'W'];
function renderBoardForm(boardNo, vuln, existing) {
  if (bmPollInterval) { clearInterval(bmPollInterval); bmPollInterval = null; }
  if (existing && existing.notPlayed) boardForm.notPlayed = true;
  else if (existing && existing.contract === 'PASS') boardForm.isPass = true;
  else if (existing && !existing.adjusted && existing.level) Object.assign(boardForm, { level: existing.level, suit: existing.suit, declarer: existing.declarer, doubled: existing.doubled || '', result: existing.result || 0, leadSuit: existing.leadSuit || '', leadRank: existing.leadRank || '', _tricksSet: true });
  boardForm._editing = !!existing;
  bmStepNo = 'contract'; bm3Draw();
}
// the names of a pair's two players ("A & B" at the club, "A – B" online)
const bmNames = p => { const n = String((p && p.name) || ''); if (!n || /^(NS|EW|Pair|Par|Çift)\s*\d+$/i.test(n.trim())) return ['', '']; const x = n.includes(' & ') ? n.split(' & ') : n.split(/\s+[–-]\s+/); return [x[0] || '', x[1] || '']; };
const bmTricks = () => boardForm.level ? boardForm.level + 6 + (boardForm.result || 0) : null;
function bm3Score() { const f = boardForm; return f.notPlayed ? null : f.isPass ? 0 : f.level && f.suit && f.declarer ? calcScore(f.level, f.suit, f.declarer, f.result || 0, f.vuln, f.doubled) : null; }
/* no dealing machine (Swiss with one set of boards): the table that plays a board first deals it by hand; a board already
   played at another table this round is played as it is (the user, 2026-12-05) */
function bmDealNote(boardNo, editing) {
  const s = bmXS(); if (!s || !s._pb || editing || window._tdEdit) return '';
  const L = v => window.i18nText ? i18nText(v) : v, r = bmRound(), B = bmXB(), A = getApprovals() || {};
  const elsewhere = Object.keys(B).concat(Object.keys(A)).some(k => { const [t, rr, b] = k.split('_'); return +rr === +r && +b === +boardNo && +t !== +bmTableNo && ((B[k] || {}).status === 'done' || A[k]); });
  return `<div class="bm3-deal ${elsewhere ? 'played' : 'first'}" style="margin:2px 0 8px;padding:10px 12px;border-radius:10px;font-weight:700;font-size:1.02rem;line-height:1.35;${elsewhere ? 'background:#e8f0fb;color:#1d3f6e;border:1px solid #b9cdea' : 'background:#fff4d6;color:#6b4a00;border:1px solid #e8c766'}">🃏 ${L(elsewhere ? 'This board has been played at another table: do not deal, play the cards as they are' : 'You play this board first: shuffle and deal the cards')}</div>`;
}
// each suit its own colour: ♠ navy, ♥ red, ♦ orange, ♣ green
const bmSuitCls = x => ({ '♠': 'sS', '♥': 'sH', '♦': 'sD', '♣': 'sC' })[x] || '';
// the suits drawn (not a font's letter): some phones' fonts show ♠ ♥ ♦ ♣ tiny or not at all (the user, 2026-12-12)
const BM_SUIT_D = { '♠': 'M50 4C36 24 6 38 6 61c0 16 14 25 27 21 7-2 11-7 13-12-1 12-5 20-13 25h34c-8-5-12-13-13-25 2 5 6 10 13 12 13 4 27-5 27-21C94 38 64 24 50 4z',
  '♥': 'M50 93C30 75 5 59 5 33 5 18 17 7 31 7c9 0 16 5 19 13 3-8 10-13 19-13 14 0 26 11 26 26 0 26-25 42-45 60z',
  '♦': 'M50 3 89 50 50 97 11 50z',
  '♣': 'M50 6a21 21 0 0 0-20 28A21 21 0 1 0 44 68c-1 11-5 19-12 25h36c-7-6-11-14-12-25a21 21 0 1 0 14-34A21 21 0 0 0 50 6z' };
const bmSuitSvg = x => BM_SUIT_D[x] ? `<svg class="bmsv" viewBox="0 0 100 100" role="img" aria-label="${x}"><path d="${BM_SUIT_D[x]}"/></svg>` : x;
// a contract as text ("4♠X N +1", or "4S" from another program): its suit drawn in its own colour (the user, 2026-12-12)
const bmCtrHtml = c => cleanData(String(c || '').replace(/^(\d)([SHDC])(?=X|\s|$)/, (m, l, x) => l + { S: '♠', H: '♥', D: '♦', C: '♣' }[x])).replace(/[♠♥♦♣]\uFE0F?/g, m => `<span class="${bmSuitCls(m[0])}">${bmSuitSvg(m[0])}</span>`);
function bm3Draw() {
  // FX: the TD correcting a result on the results page (the same screens; results-page.js ccScoreEdit)
  const FX = window._bmFix, tNo = FX ? FX.t : bmTableNo, rNo = FX ? FX.r : bmRound();
  const L = v => window.i18nText ? i18nText(v) : v, f = boardForm, s = FX ? FX.s : bmXS(), boardNo = f.boardNo;
  const m = FX ? FX.m : (bmXM()[bmRound() + '_' + bmTableNo] || {}), P = FX ? FX.P : bmXP(), num = x => (x || '').replace(/[^0-9]/g, '') || '?';
  const vuln = f.vuln, vulCls = vuln === 'Both' ? 'both' : vuln === 'NS' ? 'ns' : vuln === 'EW' ? 'ew' : 'none', vulTxt = vuln === 'Both' ? 'BOTH VUL' : vuln === 'None' ? 'NO VUL' : vuln + ' VUL';
  const red = x => x === '♦' || x === '♥';
  const su = x => x ? `<span class="${bmSuitCls(x)}">${bmSuitSvg(x)}</span>` : '';
  const contr = f.notPlayed ? L('Not played') : f.isPass ? 'PASS' : f.level ? f.level + su(f.suit) + (f.doubled || '') + (f.declarer ? ' ' + f.declarer : '') : '—';
  const lead = f.leadSuit && f.leadRank ? su(f.leadSuit) + f.leadRank : '—', tr = bmTricks(), sc = bm3Score();
  const resTxt = f.isPass ? 'PASS' : tr == null || !f.declarer || bmStepNo === 'contract' || bmStepNo === 'decl' || bmStepNo === 'lead' || !f._tricksSet ? '—' : f.result === 0 ? '=' : f.result > 0 ? '+' + f.result : String(f.result);
  const key = (on, label, act, cls) => `<button class="bm3-key${cls ? ' ' + cls : ''}${on ? ' active' : ''}" onclick="${act}">${label}</button>`;
  let body = '', back = '', next = '';
  if (bmStepNo === 'contract') {
    body = `${bmDealNote(boardNo, f._editing)}<div class="bm3-step">${L('Contract')}</div>
      <div class="bm3-keys k4">${[1, 2, 3, 4, 5, 6, 7].map(l => key(f.level === l && !f.isPass, l, `bmSet('lvl',${l})`)).join('')}${key(f.isPass, 'PASS', "bmSet('pass')", 'pass')}</div>
      <div class="bm3-keys k1">${key(false, '⚖️ A · ' + L('Average'), "bmSet('adj')", 'np')}</div>
      <div class="bm3-keys k5">${['♣', '♦', '♥', '♠', 'NT'].map(x => key(f.suit === x && !f.isPass, bmSuitSvg(x), `bmSet('suit','${x}')`, 'suit ' + bmSuitCls(x))).join('')}</div>
      <div class="bm3-keys k3">${key(!f.doubled, '—', "bmSet('dbl','')")}${key(f.doubled === 'X', 'X', "bmSet('dbl','X')", 'dbl')}${key(f.doubled === 'XX', 'XX', "bmSet('dbl','XX')", 'dbl')}</div>`;
    back = `<button class="bm3-cancel" onclick="${FX ? 'sceClose()' : 'bmEntryCancel()'}">✕ ${L('Cancel')}</button>`;
    next = `<button class="bm3-ok" onclick="bmGo(1)"${f.isPass || f.notPlayed || (f.level && f.suit) ? '' : ' disabled'}>${L('Next')} ›</button>`;
  } else if (bmStepNo === 'decl') {
    const [n1, s1] = bmNames(P[m.ns]), [e1, w1] = bmNames(P[m.ew]), nm = { N: n1, S: s1, E: e1, W: w1 }, o = FX || window._tdEdit ? BG_ROT.S : BG_ROT[bgOwnSeat(nm)];
    const seat = d => `<button class="bm3-seat ${d === 'N' || d === 'S' ? 'ns' : 'ew'}${f.declarer === d ? ' active' : ''}" onclick="bmSet('decl','${d}')"><b>${d}</b><small>${cleanData(bgFirst(nm[d]))}</small></button>`;
    body = `<div class="bm3-step">${L('Who played the contract?')}</div>
      <div class="bm3-compass"><span></span>${seat(o[0])}<span></span>${seat(o[1])}<div class="bm3-tbl">${contr}</div>${seat(o[2])}<span></span>${seat(o[3])}<span></span></div>`;
    back = `<button class="bm3-cancel" onclick="bmGo(-1)">‹ ${L('Back')}</button>`;
    next = `<button class="bm3-ok" onclick="bmGo(1)"${f.declarer ? '' : ' disabled'}>${L('Next')} ›</button>`;
  } else if (bmStepNo === 'lead') {
    body = `<div class="bm3-step">${L('Opening lead')}</div>
      <div class="bm3-keys k4">${['♣', '♦', '♥', '♠'].map(x => key(f.leadSuit === x, bmSuitSvg(x), `bmSet('ls','${x}')`, 'suit ' + bmSuitCls(x))).join('')}</div>
      <div class="bm3-keys k7">${['A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2'].map(r => key(f.leadRank === r, r, `bmSet('lr','${r}')`)).join('')}</div>`;
    back = `<button class="bm3-cancel" onclick="bmGo(-1)">‹ ${L('Back')}</button>`;
    next = `<button class="bm3-ok" onclick="bmGo(1)"${f.leadSuit && f.leadRank ? '' : ' disabled'}>${L('Next')} ›</button>`;
  } else if (bmStepNo === 'tricks') {
    body = `<div class="bm3-step">${L('Tricks taken by declarer')}</div>
      <div class="bm3-keys k7 trk">${[...Array(14).keys()].map(t => key(tr === t && f._tricksSet, (t - f.level - 6 === 0 ? "=" : (t - f.level - 6 > 0 ? "+" : "") + (t - f.level - 6)) + `<small>${t}</small>`, `bmSet('tr',${t})`, t >= f.level + 6 ? 'res made' : 'res down')).join('')}</div>`;
    back = `<button class="bm3-cancel" onclick="bmGo(-1)">‹ ${L('Back')}</button>`;
    next = `<button class="bm3-ok" onclick="bmGo(1)"${f._tricksSet ? '' : ' disabled'}>${L('Next')} ›</button>`;
  } else {   // the result to confirm
    const rr = f.notPlayed ? L('Not played') : f.isPass ? L('Passed out') : f.result === 0 ? L('made exactly') : f.result > 0 ? '+' + f.result + ' ' + L('overtricks') : Math.abs(f.result) + ' ' + L('down');
    body = `<div class="bm3-step">${L('Check and confirm')}</div>
      <div class="bm3-final"><b>${rr}</b>${f.isPass || f.notPlayed ? '' : `<span>${tr} ${L('tricks')}</span>`}</div>`;
    back = `<button class="bm3-cancel" onclick="bmGo(-1)">‹ ${L('Back')}</button>`;
    next = `<button class="bm3-ok" onclick="${FX ? 'sceSave()' : `saveBoardAndSendApproval(${boardNo})`}">✓ OK</button>`;
  }
  (FX ? FX.el() : document.getElementById('panelContent')).innerHTML = `
    <div class="bm3 bm3w">
      <div class="bm3-screen">
        <div class="bm3-bar">${tpHere()?`<span class="td tp-no">${bmTableNo}</span>`:`<span class="td bm3-brand" data-i18n-ignore><i>Bridge</i><b>Score</b></span>`}<div class="ev"><b>${cleanData(s.name || 'Bridge Tournament')}</b>${L('Table')} ${tNo} – ${L('Round')} ${rNo}</div>${FX ? '' : bmBarBtns()}</div>
        <div class="bm3-head">
          <div class="bm3-board"><small>${L('Board')}</small><b>${bName(boardNo,s)}</b><span class="bm3-vul ${vulCls}">${vulTxt}</span></div>
          ${f._editing ? `<div class="bm3-edit">${L('editing')}</div>` : ''}
          <div class="bm3-pairs"><div><i>NS</i>${num(m.ns)}</div><div><i>EW</i>${num(m.ew)}</div></div>
        </div>
        <div class="bm3-display">
          <div class="bm3-contract">${contr}</div>
          <div class="bm3-sub"><span>${L('Lead')}: ${lead}</span><span>${L('Result')}: ${resTxt}</span></div>
          <div class="bm3-score"><small>NS</small><b>${sc == null || bmStepNo !== 'confirm' && !f.isPass ? '—' : (sc > 0 ? '+' : '') + sc}</b></div>
        </div>
        <div class="bm3-body">${body}</div>
        <div class="bm3-actions">${back}${next}</div>
      </div>
    </div>`;
}
const BM_STEPS = ['contract', 'decl', 'lead', 'tricks', 'confirm'];
window.bmGo = function (d) {
  const f = boardForm; let i = BM_STEPS.indexOf(bmStepNo) + d;
  if (f.isPass || f.notPlayed) i = d > 0 ? BM_STEPS.length - 1 : 0;   // passed out: from the contract straight to the result
  if (bmNoLead() && BM_STEPS[i] === 'lead') i += d > 0 ? 1 : -1;   // a team match: no opening lead asked
  bmStepNo = BM_STEPS[Math.max(0, Math.min(BM_STEPS.length - 1, i))]; bm3Draw();
};
// a key: the step's choice; a step with one choice goes on by itself
window.bmSet = function (k, v) {
  const f = boardForm;
  if (k === 'adj') { const X = window._bmFix; if (X) { bmAdjScreen(X.key, f.boardNo, (ns, ew) => sceSaveAdj(ns, ew), () => bm3Draw()); return; } (async () => { if (!await bmTdAuth()) return; bmAdjAsk(f.boardNo); })(); return; }
  if (k === 'np') { (async () => { if (!f.notPlayed && !window._bmFix && !await bmTdAuth()) return; f.notPlayed = !f.notPlayed; if (f.notPlayed) Object.assign(f, { isPass: false, level: null, suit: null, declarer: null, doubled: '', result: 0, leadSuit: '', leadRank: '' }); bm3Draw(); })(); return; }
  if (k !== 'dbl') f.notPlayed = false;
  if (k === 'lvl') { f.level = v; f.isPass = false; }
  else if (k === 'pass') { f.isPass = !f.isPass; if (f.isPass) Object.assign(f, { level: null, suit: null, declarer: null, doubled: '', result: 0, leadSuit: '', leadRank: '' }); }
  else if (k === 'suit') { f.suit = v; f.isPass = false; }
  else if (k === 'dbl') f.doubled = v;
  else if (k === 'decl') { f.declarer = v; bm3Draw(); setTimeout(() => { if (bmStepNo === 'decl') bmGo(1); }, 220); return; }
  else if (k === 'ls') f.leadSuit = v;
  else if (k === 'lr') { f.leadRank = v; if (f.leadSuit) { bm3Draw(); setTimeout(() => { if (bmStepNo === 'lead') bmGo(1); }, 220); return; } }
  else if (k === 'tr') { f.result = v - (f.level + 6); f._tricksSet = true; bm3Draw(); setTimeout(() => { if (bmStepNo === 'tricks') bmGo(1); }, 220); return; }
  bm3Draw();
};
// after the approval: the other tables' results on this board (and this table's), then the next board's number
window.bmShowOthers = function (boardNo, back) {
  if (bmPollInterval) { clearInterval(bmPollInterval); bmPollInterval = null; }
  const L = v => window.i18nText ? i18nText(v) : v, s = getState(), R = bmRndOf(bmTableNo), mine = getBoards()[bmTableNo + '_' + R + '_' + boardNo];
  const o = getOtherTablesSameBoard(boardNo, bmTableNo, R).filter(x => !x.pending);
  // each table's IMPs (North–South), cross-IMPs averaged over the other results, as in the standings (the user, 2026-12-12)
  const all = (mine ? [mine.nsScore] : []).concat(o.map(x => x.nsScore)).filter(x => typeof x === 'number');
  const impOf = sc => { if (typeof sc !== 'number' || all.length < 2) return ''; let t = 0, i = all.indexOf(sc); all.forEach((x, j) => { if (j !== i) t += scoreToIMP(sc - x); }); const v = Math.round(t / (all.length - 1) * 10) / 10; return `<i class="bm3-imp${v > 0 ? ' up' : v < 0 ? ' dn' : ''}">${v > 0 ? '+' : ''}${v.toLocaleString(document.documentElement.lang || undefined)} IMP</i>`; };
  // in a pairs tournament each result's percentage (North–South) on this board (the user, 2026-12-17); team match: IMPs
  const byImp = (() => { try { return !!scoringShows().byImp; } catch (e) { return false; } })();
  const pctOf = sc => { if (typeof sc !== 'number' || all.length < 2) return ''; let m = -1; all.forEach(x => { m += sc > x ? 2 : sc === x ? 1 : 0; }); const v = Math.round(m / ((all.length - 1) * 2) * 1000) / 10; return `<i class="bm3-imp${v > 50 ? ' up' : v < 50 ? ' dn' : ''}">${v.toLocaleString(document.documentElement.lang || undefined)} %</i>`; };
  const row = (t, c, sc, me) => `<div class="bm3-orow${me ? ' me' : ''}"><span>${L('Table')} ${t}</span><span class="bm3-octr">${bmCtrHtml(c)}</span><b>${typeof sc === 'number' ? (sc > 0 ? '+' : '') + sc : '—'}${byImp ? impOf(sc) : pctOf(sc)}</b></div>`;
  document.getElementById('panelContent').innerHTML = `
    <div class="bm3 bm3w"><div class="bm3-screen">
      <div class="bm3-bar">${tpHere()?`<span class="td tp-no">${bmTableNo}</span>`:`<span class="td bm3-brand" data-i18n-ignore><i>Bridge</i><b>Score</b></span>`}<div class="ev"><b>${cleanData(s.name || 'Bridge Tournament')}</b>${L('Table')} ${bmTableNo} – ${L('Round')} ${R}</div>${bmBarBtns()}</div>
      <div class="bm3-display"><div class="bm3-contract">${L('Board')} ${bName(boardNo)} ✓</div><div class="bm3-sub"><span>${L('Other tables on this board')}</span></div></div>
      <div class="bm3-body"><div class="bm3-others">${mine ? row(bmTableNo, mine.contract, mine.nsScore, true) : ''}${o.map(x => row(x.table, x.contract, x.nsScore)).join('') || `<div class="bm3-note">${L('No other table has finished this board yet.')}</div>`}</div></div>
      ${typeof ccShowDD === 'function' && (_cache['hands'] || []).some(h => String(h.board) === String(boardNo)) ? `<div class="bm3-tdtools" style="grid-template-columns:1fr"><button class="btn" onclick="ccShowDD('${boardNo}')">🎯 ${L('Double dummy')}</button></div>` : ''}
      <div class="bm3-actions">${back ? `<span></span><button class="bm3-ok" onclick="renderTableDetail(${bmTableNo})">‹ ${L('Table')}</button>` : `<span></span><button class="bm3-ok" onclick="bmAskNext()">${L('Continue')} ›</button>`}</div>
    </div></div>`;
};
// the next board: its number asked (the boards of this round not yet played here); none left: the table's screen
window.bmAskNext = function () {
  const L = v => window.i18nText ? i18nText(v) : v, s = getState(), R = bmRndOf(bmTableNo), m = getMovements()[R + '_' + bmTableNo] || {}, B = getBoards(), left = [];
  for (const b of bmOrder(m, 0)) if (!(B[bmTableNo + '_' + R + '_' + b] || {}).status) left.push(b);
  if (!left.length) { renderTableDetail(bmTableNo); return; }
  document.getElementById('panelContent').innerHTML = `
    <div class="bm3 bm3w"><div class="bm3-screen">
      <div class="bm3-bar">${tpHere()?`<span class="td tp-no">${bmTableNo}</span>`:`<span class="td bm3-brand" data-i18n-ignore><i>Bridge</i><b>Score</b></span>`}<div class="ev"><b>${cleanData(s.name || 'Bridge Tournament')}</b>${L('Table')} ${bmTableNo} – ${L('Round')} ${R}</div>${bmBarBtns()}</div>
      <div class="bm3-display"><div class="bm3-contract">${L('Next board number?')}</div></div>
      <div class="bm3-body"><div class="bm3-keys k4">${left.map(b => `<button class="bm3-key" onclick="bmEnterBoard(${b})">${b}</button>`).join('')}</div></div>
      <div class="bm3-actions"><button class="bm3-cancel" onclick="renderTableDetail(${bmTableNo})">${L('Table')}</button><span></span></div>
    </div></div>`;
};

// the scoring part of the BridgeScore screen, once the opening lead is complete (or PASS)
function bm3ShowScore(){
  const f=boardForm, show=(id,on)=>{ const el=document.getElementById(id); if(!el) return; const was=el.style.display!=='none'; el.style.display=on?'':'none'; if(on&&!was) el.scrollIntoView({behavior:'smooth',block:'start'}); };
  const nl=bmNoLead(), contract=!f.isPass&&f.level&&f.suit&&f.declarer, lead=contract&&(nl||f.leadSuit&&f.leadRank);
  show('bm3Lead',contract&&!nl); show('bm3Res',lead);
}
window.setRes=function(n){ boardForm.result=n; renderResTiles(); updateLCD(); updateScore(); };
// the result keys: every possible number of tricks for this contract (= made exactly, +1 … overtricks, -1 … down)
function renderResTiles(){
  const box=document.getElementById('resTiles'); if(!box) return;
  const lb=document.getElementById('resLabel');
  if(boardForm.isPass){ box.innerHTML='<div class="bm3-note">Passed out</div>'; if(lb) lb.textContent=''; return; }
  const l=boardForm.level;
  if(!l){ box.innerHTML='<div class="bm3-note">Choose the contract first</div>'; if(lb) lb.textContent=''; return; }
  const vals=[]; for(let v=7-l; v>=-(l+6); v--) vals.push(v);
  box.innerHTML=vals.map(v=>`<button class="bm3-key res${v>0?' over':v<0?' down':' made'}${v===boardForm.result?' active':''}" onclick="setRes(${v})">${v===0?'=':v>0?'+'+v:v}</button>`).join('');
  const r=boardForm.result;
  if(lb) lb.textContent=window.i18nText?window.i18nText(r>0?`+${r} overtrick${r>1?'s':''}`:r<0?`${Math.abs(r)} down`:'made exactly'):(r>0?`+${r} overtrick${r>1?'s':''}`:r<0?`${Math.abs(r)} down`:'made exactly');
}
function updateScore(){
  bm3ShowScore();   // the next step (lead, result) as soon as this one is complete
  const el=document.getElementById('spVal');if(!el)return;
  if(boardForm.isPass){ el.textContent='0'; el.className=''; return; }
  if(!boardForm.level||!boardForm.suit||!boardForm.declarer){el.textContent='—';el.className='';return;}
  const s=calcScore(boardForm.level,boardForm.suit,boardForm.declarer,boardForm.result,boardForm.vuln,boardForm.doubled);
  el.textContent=(s>0?'+':'')+s;
  el.className=s>0?'pos':s<0?'neg':'';
}
function updateLCD(){
  const lc=document.getElementById('lcdContr');const ll=document.getElementById('lcdLead');const lr=document.getElementById('lcdResult');
  if(!lc)return;
  let contr='—';
  if(boardForm.isPass)contr='PASS';
  else if(boardForm.level){
    const su=boardForm.suit?(boardForm.suit==='♦'||boardForm.suit==='♥'?`<span class="red">${boardForm.suit}</span>`:boardForm.suit):'';
    contr=boardForm.level+su+(boardForm.doubled||'')+(boardForm.declarer?' '+boardForm.declarer:'');
  }
  lc.innerHTML=contr;
  const lead=boardForm.leadSuit&&boardForm.leadRank?boardForm.leadSuit+boardForm.leadRank:boardForm.leadSuit||'—';
  const L=v=>window.i18nText?window.i18nText(v):v;
  ll.textContent=L('Lead: '+lead);
  const r=boardForm.result;
  lr.textContent=L('Result: '+(boardForm.isPass?'PASS':!boardForm.level?'—':r>0?'+'+r:r<0?String(r):'='));
}

// Save board and send to opponent for approval
window.saveBoardAndSendApproval=function(boardNo){
  const key=bmTableNo+'_'+bmRndOf(bmTableNo)+'_'+boardNo;
  let boardData={};
  const s=getState();

  if(boardForm.notPlayed){
    boardData={contract:'Not played',notPlayed:true,vuln:boardForm.vuln,adjusted:false};
  } else if(boardForm.isPass){
    boardData={contract:'PASS',nsScore:0,ewScore:0,level:null,suit:null,declarer:null,result:0,doubled:'',lead:'',vuln:boardForm.vuln,adjusted:false};
  } else {
    if(!boardForm.level||!boardForm.suit||!boardForm.declarer){toast('❌ Select level, suit and declarer');return;}
    if(!bmNoLead()&&(!boardForm.leadSuit||!boardForm.leadRank)){toast('❌ Choose the opening lead');return;}   // every result is entered with its opening lead
    const nsScore=calcScore(boardForm.level,boardForm.suit,boardForm.declarer,boardForm.result,boardForm.vuln,boardForm.doubled);
    const contract=boardForm.level+boardForm.suit+(boardForm.doubled||'')+' '+boardForm.declarer+(boardForm.result>0?' +'+boardForm.result:boardForm.result===0?' =':' '+boardForm.result);
    const lead=boardForm.leadSuit&&boardForm.leadRank?boardForm.leadSuit+boardForm.leadRank:'';
    boardData={contract,level:boardForm.level,suit:boardForm.suit,declarer:boardForm.declarer,result:boardForm.result,doubled:boardForm.doubled,lead,leadSuit:boardForm.leadSuit||'',leadRank:boardForm.leadRank||'',vuln:boardForm.vuln,nsScore,ewScore:-nsScore,adjusted:false};
  }
  if(boardForm._startTime){
    boardData.durationSec = Math.round((Date.now()-boardForm._startTime)/1000);
  }

  // the TD's correction: saved at once, back to where the TD came from
  if(window._tdEdit&&bmArc()){ const k2=bmTableNo+'_'+bmRound()+'_'+boardNo, a0=bmArc(), bd={...boardData,status:'done',td:true,manualEdit:true,time:new Date().toISOString()};
    (async()=>{ const j=await archiveChange(arcKey(a0),(A,i)=>{ const a=A[i]; a.boards=a.boards||{}; a.boards[k2]=bd; }); if(j>=0&&typeof TDC!=='undefined') TDC.arc=j; addLog('warn','TD: archived board corrected',(a0.state&&a0.state.name||'')+' '+k2+' '+(boardData.contract||'')); toast('✅ '+BM_L('Saved')); bmEntryCancel(); })(); return; }
  if(window._tdEdit){ const k2=bmTableNo+'_'+bmRound()+'_'+boardNo, bs=getBoards(); bs[k2]={...boardData,status:'done',td:true,manualEdit:true,time:new Date().toISOString()}; setBoards(bs); curArcSync(k2,bs[k2]); const A=getApprovals(); if(A[k2]){ delete A[k2]; setApprovals(A); } addLog('warn','TD: board corrected',k2+' '+(boardData.contract||'')); toast('✅ '+BM_L('Saved')); bmEntryCancel(); return; }
  // Store pending approval
  const aps=getApprovals();
  aps[key]={...boardData,status:'pending',side:bmSide,sentTime:new Date().toISOString()};
  setApprovals(aps);
  addLog('ok',`Board ${boardNo} sent for approval`,`Table ${bmTableNo} | ${boardData.contract}`);

  // Show approval waiting screen
  renderApprovalWaiting(boardNo,boardData,key);
};

function getOtherTablesSameBoard(boardNo,myTableNo,myRound){
  const boards=getBoards();const movements=getMovements();const pairs=getPairs();
  const approvals=getApprovals();
  const results=[];
  Object.entries(movements).forEach(([mk,m])=>{
    const parts=mk.split('_');if(parts.length!==2)return;
    const r=parseInt(parts[0]);const t=parseInt(parts[1]);
    // Skip my own table+round combo
    if(t===myTableNo&&r===myRound)return;
    if(boardNo>=m.boardStart&&boardNo<=m.boardEnd){
      const bkey=t+'_'+r+'_'+boardNo;
      const ns=pairs[m.ns]||{name:m.ns||'?'};
      const ew=pairs[m.ew]||{name:m.ew||'?'};
      // Check completed boards
      const bd=boards[bkey];
      if(bd&&bd.status==='done'&&typeof bd.nsScore==='number'){
        results.push({table:t,round:r,ns:ns.name,ew:ew.name,nsScore:bd.nsScore,contract:bd.contract||'?',pending:false});
        return;
      }
      // Don't show pending approvals as completed results
    }
  });
  return results;
}

function renderApprovalWaiting(boardNo,boardData,key){
  const s=getState();
  const nsScore=boardData.nsScore;
  const scoreStr=typeof nsScore==='number'?(nsScore>0?'+':'')+nsScore:boardData.notPlayed?'—':'PASS';
  const scoreColor=typeof nsScore==='number'?(nsScore>0?'var(--green)':nsScore<0?'var(--red)':'var(--gold)'):'var(--gold)';

  function buildOtherHTML(){
    // Don't show other tables' results on the approval screen — board isn't finished yet
    return '';
  }
  const otherTablesHTML=buildOtherHTML();
  const L=v=>window.i18nText?i18nText(v):v;
  document.getElementById('panelContent').innerHTML=`
    <div class="bm3 bm3w"><div class="bm3-screen">
      <div class="bm3-display"><div class="bm3-contract">${L('Board')} ${bName(boardNo)} · ${bmCtrHtml(boardData.contract||'PASS')}</div><div class="bm3-sub"><span>${L('Lead')}: ${bmCtrHtml(boardData.lead||'—')}</span></div><div class="bm3-score"><small>NS</small><b style="color:${scoreColor}">${scoreStr}</b></div></div>
      <div class="bm3-body"></div>
      <div class="bm3-actions"><button class="bm3-cancel" style="background:#c0392b;color:#fff;border-color:#c0392b;font-weight:700" onclick="bmCancelApproval('${key}');renderTableDetail(${bmTableNo});">‹ ${L('Back')}</button><button class="bm3-ok" style="margin:0;display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px;min-height:84px" onclick="bmSelfApprove('${key}',${bmTableNo})"><small style="font-size:.85rem;font-weight:600;opacity:.9">${L('Opponents')}</small><span style="font-size:1.45rem">✓ ${L('Accept')}</span></button></div>
    </div></div>`;

  // Poll for approval + refresh other tables info
  if(bmPollInterval)clearInterval(bmPollInterval);
  bmPollInterval=setInterval(()=>{
    const aps=getApprovals();
    const ap=aps[key];
    if(!ap||ap.status==='approved'){
      clearInterval(bmPollInterval);bmPollInterval=null;
      const bs=getBoards();
      if(!bs[key]||bs[key].status!=='done'){
        bs[key]={...boardData,status:'done',time:new Date().toISOString()};
        setBoards(bs);
        delete aps[key];setApprovals(aps);
      }
      addLog('ok','Board '+boardNo+' approved',boardData.contract||'PASS');
      toast('✅ Approved!');
      bmShowOthers(boardNo);
    }
  },1500);
};

// Quick self-approve (both sides agree, only one device)
window.bmSelfApprove=function(key,tableNo){
  const aps=getApprovals();
  const ap=aps[key];if(!ap)return;
  const bs=getBoards();
  bs[key]={...ap,status:'done',time:new Date().toISOString()};
  setBoards(bs);
  delete aps[key];setApprovals(aps);
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  addLog('ok',`Board approved (self)`,key);
  toast('✅ Score saved!');
  bmShowOthers(+String(key).split('_')[2]);
};

// ══════════════════════════════════════════════════════

// ══════════════════════════════════════════════════════
//  TD ON THE TABLE (BridgeScore): the players call the TD; the TD's menu opens with the club's password
// ══════════════════════════════════════════════════════
const BM_L=v=>window.i18nText?i18nText(v):v;
// the two buttons in the bar of every BridgeScore screen
window.bmBarBtns=()=>role==='table'&&bmTableNo?`<span class="bm3-tdbtns"><button type="button" class="bm3-tdcall" onclick="bmCallTD()">📣 ${BM_L('Call TD')}</button><button type="button" class="bm3-tdkey" onclick="bmTdMenu()">🧑‍⚖️ TD</button></span>`:'';
window.bmCallTD=async function(){
  if(!bmTableNo) return;
  if(!await confirmDialog(BM_L('Call the tournament director to this table?'),{title:'📣 '+BM_L('Call TD'),confirmLabel:'OK',danger:false})) return;
  await DB.set('tdcalls/'+bmTableNo,{t:bmTableNo,r:bmRndOf(bmTableNo),at:Date.now()});
  toast('📣 '+BM_L('The TD is called'));
};
// the TD's password: the club's password (checked by the database); it holds 10 minutes on this table
let _tdOk=0, _tdR=null;
function bmAskPw(){ return new Promise(res=>{
  window._tdPwRes=v=>{ window._tdPwRes=null; closeModal(); res(v); };
  openModal('🧑‍⚖️ TD',`<div class="field"><label>${BM_L('Club password')}</label><input id="tdPw" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" autofocus onkeydown="if(event.key==='Enter')_tdPwRes(this.value.trim())"></div>`,
    `<button class="btn btn-ghost" onclick="_tdPwRes('')">${BM_L('Cancel')}</button><button class="btn btn-gold" onclick="_tdPwRes(document.getElementById('tdPw').value.trim())">OK</button>`);
  [80,400].forEach(ms=>setTimeout(()=>{ const i=document.getElementById('tdPw'); if(i&&document.activeElement!==i){ i.focus(); try{ i.click(); }catch(x){} } },ms));
}); }
async function bmTdAuth(){
  if(Date.now()<_tdOk) return true;
  const pw=await bmAskPw(); if(!pw) return false;
  let ok=false; try{ ok=await startSession('admin',CLUB_ID,pw); }catch(e){}
  // only the check: this table keeps writing with its own session (not the TD's)
  { try{ const token=await authToken(); const uid=window._authUid; if(token&&uid) await fetch(FB_BASE+'/csess/'+uid+'.json?auth='+token,{method:'DELETE'}); }catch(e){} }
  if(!ok){ toast('❌ '+BM_L('Wrong password')); return false; }
  _tdOk=Infinity; return true;   // until the TD closes the menu
}
const bmTdText=d=>!d?'—':d.notPlayed?BM_L('Not played'):d.adjusted?'ADJ '+d.nsScore+' / '+d.ewScore:(d.contract||'')+(typeof d.nsScore==='number'?' · NS '+(d.nsScore>0?'+':'')+d.nsScore:'');
// the TD's menu: this table's rounds (‹ ›), each board's result with delete, not played and adjusted score
window.bmTdMenu=async function(r){
  if(!await bmTdAuth()) return;
  if(bmPollInterval){ clearInterval(bmPollInterval); bmPollInterval=null; }
  const s=getState(), t=bmTableNo, RT=bmRndOf(t)||1; _tdR=Math.max(1,Math.min(RT,r||_tdR||RT));
  const m=getMovements()[_tdR+'_'+t]||{}, B=getBoards(), P=getPairs(), num=x=>(x||'').replace(/[^0-9]/g,'')||'?';
  let rows='';
  for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){
    const k=t+'_'+_tdR+'_'+b, d=B[k];
    rows+=`<div class="bm3-tdrow"><b onclick="bmTdEdit(${b})">${b}</b><span onclick="bmTdEdit(${b})">${cleanData(bmTdText(d))} <i class="tdgo">✏️ ${BM_L('Correct')}</i></span><div>
      <button onclick="bmTdEdit(${b})" title="${BM_L('Enter again')}">✏️</button>
      <button onclick="bmTdNP('${k}')">${BM_L('Not played')}</button><button onclick="bmTdAdj('${k}',${b})">ADJ</button>
      ${d?`<button class="del" onclick="bmTdDel('${k}',${b})">🗑</button>`:''}</div></div>`;
  }
  document.getElementById('panelContent').innerHTML=`
    <div class="bm3 bm3w"><div class="bm3-screen">
      <div class="bm3-bar"><span class="td">🧑‍⚖️</span><div class="ev"><b>${BM_L('TD menu')}</b>${BM_L('Table')} ${t}</div></div>
      <div class="bm3-tdnav"><button onclick="bmTdMenu(${_tdR-1})"${_tdR>1?'':' disabled'}>‹</button><b>${BM_L('Round')} ${_tdR}</b><span>NS ${num(m.ns)} – EW ${num(m.ew)}</span><button onclick="bmTdMenu(${_tdR+1})"${_tdR<RT?'':' disabled'}>›</button></div>
      <div class="bm3-body"><div class="bm3-tdlist">${rows||`<div class="bm3-note">${BM_L('No boards')}</div>`}</div></div>
      <div class="bm3-tdtools"><button class="btn" onclick="bmTdTable()">🔢 ${BM_L('Change table')}</button><button class="btn" onclick="bmTdPlayers()">👥 ${BM_L('Players')}</button></div>
      <div class="bm3-actions"><span></span><button class="bm3-ok" onclick="bmTdClose()">${BM_L('Close')}</button></div>
    </div></div>`;
};
window.bmTdClose=()=>{ _tdR=null; _tdOk=0; renderTableDetail(bmTableNo); };
const bmTdPut=(k,v)=>{ const B=getBoards(); if(v) B[k]=v; else delete B[k]; setBoards(B); const A=getApprovals(); if(A[k]){ delete A[k]; setApprovals(A); } return curArcSync(k,v); };
window.bmTdDel=async function(k,b){
  if(!await confirmDialog(BM_L('Delete this board result? It cannot be undone; the board is entered again.'),{title:BM_L('Board')+' '+b,confirmLabel:BM_L('Delete')})) return;
  bmTdPut(k,null); addLog('warn','TD: result deleted',k); bmTdMenu(_tdR);
};
window.bmTdNP=function(k){ bmTdPut(k,{contract:'Not played',notPlayed:true,status:'done',td:true,time:new Date().toISOString()}); addLog('warn','TD: not played',k); bmTdMenu(_tdR); };
// correcting a score (the user, 2026-12-19): the old score is deleted first, then the board is entered again from an empty screen
window.bmTdEdit=async function(b){ const k=bmTableNo+'_'+_tdR+'_'+b;
  if(getBoards()[k]||getApprovals()[k]){ if(!await confirmDialog(BM_L('Delete the old score and enter it again?'),{title:BM_L('Board')+' '+b,confirmLabel:BM_L('Delete')})) return; await bmTdPut(k,null); addLog('warn','TD: result deleted',k); }
  window._tdEdit={back:'menu',r:_tdR}; bmEnterBoard(b); };
// an adjusted score: average minus, average or average plus for each side
window.bmTdAdj=function(k,b){ bmAdjScreen(k,b,(ns,ew)=>{ bmTdPut(k,{contract:`ADJ(${ns}/${ew})`,nsScore:ns,ewScore:ew,status:'done',adjusted:true,td:true,time:new Date().toISOString()}); addLog('warn','TD: adjusted score',k+' '+ns+'/'+ew); bmTdMenu(_tdR); },()=>bmTdMenu(_tdR)); };
// the adjusted score on a BridgeScore screen (used at a table and on the TD's screen)
let _adj=null;
// BridgeScore's "A · Average" key (the user, 2026-12-13): the TD gives this table an adjusted score (A / A+ / A-) right from the contract screen
window.bmAdjAsk=function(b){
  const ed=window._tdEdit, k=bmTableNo+'_'+(ed?bmRound():bmRndOf(bmTableNo))+'_'+b;
  bmAdjScreen(k,b,(ns,ew)=>{ const bd={contract:`ADJ(${ns}/${ew})`,nsScore:ns,ewScore:ew,status:'done',adjusted:true,td:true,time:new Date().toISOString()};
    if(ed&&bmArc()){ const a0=bmArc(); (async()=>{ const j=await archiveChange(arcKey(a0),(A,i)=>{ const a=A[i]; a.boards=a.boards||{}; a.boards[k]=bd; }); if(j>=0&&typeof TDC!=='undefined') TDC.arc=j; toast('✅ '+BM_L('Saved')); bmEntryCancel(); })(); return; }
    const B=getBoards(); B[k]=bd; setBoards(B); curArcSync(k,bd); const A=getApprovals(); if(A[k]){ delete A[k]; setApprovals(A); }
    addLog('warn','TD: adjusted score',k+' '+ns+'/'+ew); toast('✅ '+BM_L('Saved')); bmEntryCancel(); },()=>bm3Draw());
};
window.bmAdjScreen=function(k,b,ok,back,cur){
  const d=cur||{}; _adj={k,b,ok,back,ns:d.adjusted?d.nsScore:'A',ew:d.adjusted?d.ewScore:'A'}; bmAdjDraw();
};
const ADJ_OPT=[['A-','Average minus','40%'],['A','Average','50%'],['A+','Average plus','60%']];
function bmAdjDraw(){
  const x=_adj, row=side=>`<div class="bm3-step">${side==='ns'?'NS':'EW'}</div><div class="bm3-keys k3">${ADJ_OPT.map(([v,n,p])=>`<button class="bm3-key adjk${x[side]===v?' active':''}" onclick="bmAdjSet('${side}','${v}')"><b>${v}</b><small>${BM_L(n)} · ${p}</small></button>`).join('')}</div>`;
  (window._bmFix&&window._bmFix.el()||document.getElementById('panelContent')).innerHTML=`<div class="bm3 bm3w"><div class="bm3-screen">
    <div class="bm3-display"><div class="bm3-contract">${BM_L('Board')} ${bName(x.b)} · ADJ</div><div class="bm3-sub"><span>${BM_L('Adjusted score')}</span></div><div class="bm3-score"><small>NS / EW</small><b>${x.ns} / ${x.ew}</b></div></div>
    <div class="bm3-body">${row('ns')}${row('ew')}</div>
    <div class="bm3-actions"><button class="bm3-cancel" onclick="bmAdjBack()">‹ ${BM_L('Back')}</button><button class="bm3-ok" onclick="bmAdjOk()">✓ OK</button></div></div></div>`;
}
window.bmAdjSet=(side,v)=>{ _adj[side]=v; bmAdjDraw(); };
window.bmAdjOk=()=>{ const x=_adj; _adj=null; x.ok(x.ns,x.ew); };
window.bmAdjBack=()=>{ const x=_adj; _adj=null; x.back(); };
// a pair sat down at the wrong table: this BridgeScore becomes the right table
window.bmTdTable=function(){
  const n=getState().tableCount||0;
  openModal('🔢 '+BM_L('Change table'),`<div class="bm3-keys k4">${Array.from({length:n},(_,i)=>i+1).map(k=>`<button class="bm3-key${k===bmTableNo?' active':''}" onclick="bmTdTableOk(${k})">${k}</button>`).join('')}</div>`,`<button class="btn btn-ghost" onclick="closeModal()">${BM_L('Cancel')}</button>`);
};
window.bmTdTableOk=function(k){
  closeModal(); if(k===bmTableNo){ bmTdMenu(_tdR); return; }
  try{ unlockTable(bmTableNo); }catch(e){}
  bmTableNo=k; window.bmCodeTable=k; lockTable(k); addLog('warn','TD: table changed','→ '+k); _tdR=null; _tdOk=0; renderTableDetail(k);
};
// the players' names at this table: a member number (NBF / TBF) or a name
window.bmTdPlayers=function(){ tdNames(bmTableNo,_tdR,'menu'); };
// the TD's calls, on the TD's screen: each table that called, until the TD answers it
let _tdCallsSeen=0;
window.tdCallsShow=function(v){
  if(role!=='admin') return;
  let box=document.getElementById('tdCalls'); const L=Object.values(v||{}).filter(x=>x&&x.t).sort((a,b)=>a.at-b.at);
  if(!L.length){ if(box) box.remove(); return; }
  if(!box){ box=document.createElement('div'); box.id='tdCalls'; document.body.appendChild(box); }
  box.innerHTML=L.map(c=>`<div class="tdcall">📣 <b>${BM_L('Table')} ${c.t}</b> <span>${BM_L('calls the TD')}</span><button onclick="tdCallDone(${c.t})">✓</button></div>`).join('');
  const last=Math.max(...L.map(c=>c.at||0));
  if(last>_tdCallsSeen){ _tdCallsSeen=last; try{ const a=new (window.AudioContext||window.webkitAudioContext)(), o=a.createOscillator(), g=a.createGain(); o.frequency.value=880; g.gain.value=0.15; o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime+0.35); }catch(e){} if(navigator.vibrate) navigator.vibrate(300); }
};
window.tdCallDone=t=>{ DB.del('tdcalls/'+t); const v={..._cache['tdcalls']||{}}; delete v[t]; _cache['tdcalls']=v; tdCallsShow(v); };

// the round a board is entered for: the TD may correct an earlier one
// an archived tournament being corrected by the TD (its index), or the running one
const bmArc=()=>window._tdEdit&&window._tdEdit.arc!=null?getArchives()[window._tdEdit.arc]:null;
const bmXB=()=>{ const a=bmArc(); return a?(a.boards||{}):getBoards(); }, bmXM=()=>{ const a=bmArc(); return a?(a.movements||{}):getMovements(); };
const bmXP=()=>{ const a=bmArc(); return a?(a.pairs||{}):getPairs(); }, bmXS=()=>{ const a=bmArc(); return a?(a.state||{}):getState(); };
const bmRound=()=>(window._tdEdit&&window._tdEdit.r)||bmRndOf(bmTableNo);
// leaving a board's entry: the table, the TD's menu or the TD's screen
window.bmEntryCancel=function(){
  const e=window._tdEdit; window._tdEdit=null;
  if(!e){ renderTableDetail(bmTableNo); return; }
  if(e.back==='admin'){ bmTableNo=null; adminTab='tables'; renderAdminPanel(); return; }
  bmTdMenu(e.r);
};
// the TD's screen: ✏️ on a board opens the BridgeScore at that table and round
window.adminEditBoard=function(key){ const [t,r,b]=String(key).split('_').map(Number); if(!t||!r||!b) return; window._tdEdit={back:'admin',r}; bmTableNo=t; bmEnterBoard(b); };
// the names at a table as on the BridgeScore: the four seats round the table; a seat: a member number (NBF / TBF) or a name
let _tdN=null;
window.tdNames=function(t,r,back,arc){
  const a=arc!=null?getArchives()[arc]:null, s=a?a.state||{}:getState(); r=r||s.currentRound; const m=(a?a.movements||{}:getMovements())[r+'_'+t]||{}, P=a?a.pairs||{}:getPairs();
  const [N,S]=splitPairName((P[m.ns]||{}).name||''), [E,W]=splitPairName((P[m.ew]||{}).name||'');
  _tdN={t,r,ns:m.ns,ew:m.ew,back,arc,seats:{N,S,E,W}}; tdNamesDraw();
};
function tdNamesDraw(){
  const e=_tdN, st=e.seats, seat=k=>`<button class="pe-pos pe-${k}" onclick="tdSeatEdit('${k}')"><small>${BM_L(BG_SEATS[k])}</small><b>${st[k]?cleanData(bgFirst(st[k])):'＋'}</b></button>`;
  document.getElementById('panelContent').innerHTML=`<div class="bm3t tdnames"><div class="sbchg"><span class="sbtno">👥 ${BM_L('Table')} ${e.t}</span></div><div class="bm3t-info">${BM_L('Round')} ${e.r}</div>
    <div class="pe-table">${seat('N')}${seat('W')}<div class="pe-mid">${BM_L('Table')} ${e.t}</div>${seat('E')}${seat('S')}</div>
    <div class="bm3-actions"><button class="bm3-cancel" onclick="tdNamesBack()">✕ ${BM_L('Cancel')}</button><button class="bm3-ok" onclick="tdNamesSave()">✓ OK</button></div></div>`;
}
window.tdSeatEdit=function(k){
  _tdN.k=k;
  document.getElementById('panelContent').innerHTML=`<div class="bm3t tdnames"><div class="sbchg"><span class="sbtno">${BM_L('Table')} ${_tdN.t} · ${BM_L(BG_SEATS[k])}</span></div>
    <input id="tdpeInput" class="pe-input" maxlength="40" autocomplete="off" placeholder="${BM_L(fedNone()?'Name and surname':'Member number or name')}" value="${cleanData(_tdN.seats[k]||'')}" oninput="tdSeatLook()" onkeydown="if(event.key==='Enter')tdSeatOk()">
    <div id="tdpeFound" class="pe-found"></div>
    <div class="bm3-actions"><button class="bm3-cancel" onclick="tdNamesDraw()">✕ ${BM_L('Cancel')}</button><button class="bm3-ok" onclick="tdSeatOk()">✓ OK</button></div></div>`;
  setTimeout(()=>{ const i=document.getElementById('tdpeInput'); if(i){ i.focus(); i.select(); } },60);
};
window.tdNamesDraw=tdNamesDraw;
let _tdLookT=0;
window.tdSeatLook=function(){
  clearTimeout(_tdLookT);
  _tdLookT=setTimeout(async()=>{
    const v=(document.getElementById('tdpeInput')?.value||'').trim(), out=document.getElementById('tdpeFound'); if(!out) return;
    if(/^\d{1,8}$/.test(v)){ const n=await memberName(v); out.className='pe-found'+(n?' ok':' no'); out.textContent=n?'👤 '+n:'❓ '+v; return; }
    if(!v){ out.textContent=''; return; }
    const C=clubNameSearch(v), L=fedNone()||v.length<2?[]:await memberSearch(v); if((document.getElementById('tdpeInput')?.value||'').trim()!==v) return;
    const ck=new Set(C.map(nameKey)); window._tdPicks=C;
    out.className='pe-found pe-list'; out.innerHTML=C.map((n,i)=>`<button type="button" class="pe-pick" onclick="tdSeatPickName(${i})">👤 ${cleanData(n)}</button>`).join('')
      +L.filter(m=>!ck.has(nameKey(m.name))).map(m=>`<button type="button" class="pe-pick" onclick="tdSeatPick('${m.num}')">👤 ${m.name} <small>${m.num}</small></button>`).join('');
  },250);
};
window.tdSeatPickName=function(i){ const n=(window._tdPicks||[])[i]; if(n){ _tdN.seats[_tdN.k]=n.slice(0,40); tdNamesDraw(); } };
window.tdSeatPick=async function(num){ const n=await memberName(num); if(n){ _tdN.seats[_tdN.k]=n.slice(0,40); tdNamesDraw(); } };
window.tdSeatOk=async function(){ let v=(document.getElementById('tdpeInput')?.value||'').trim(); if(/^\d{1,8}$/.test(v)) v=(await memberName(v))||v; else v=clubNameFix(v); _tdN.seats[_tdN.k]=v.slice(0,40); tdNamesDraw(); };
window.tdNamesSave=async function(){
  const e=_tdN, st=e.seats, nm=P=>{ if(e.ns&&P[e.ns]) P[e.ns].name=joinPairName(st.N,st.S); if(e.ew&&P[e.ew]) P[e.ew].name=joinPairName(st.E,st.W); };
  if(e.arc!=null){ const a0=getArchives()[e.arc]; if(a0){ const j=await archiveChange(arcKey(a0),(A,i)=>{ A[i].pairs=A[i].pairs||{}; nm(A[i].pairs); }); if(j>=0&&typeof TDC!=='undefined') TDC.arc=j; } }
  else { const P=getPairs(); nm(P); setPairs(P); } PlayerDB.save([st.N,st.S,st.E,st.W].filter(Boolean)); addLog('ok','TD: names',joinPairName(st.N,st.S)+' vs '+joinPairName(st.E,st.W)); toast('✅ '+BM_L('Saved')); tdNamesBack();
};
window.tdNamesBack=function(){ const b=_tdN&&_tdN.back; _tdN=null; if(b==='admin'){ adminTab='tables'; renderAdminPanel(); } else bmTdMenu(_tdR); };

// the score screen fits the phone (the user 2026-12-05: Back / Next fell below the screen): the trick keys shrink until nothing scrolls
function bmFitScreen(){
  const keys=[...document.querySelectorAll('.bm3-keys.trk .bm3-key')]; if(!keys.length) return;
  const over=()=>Math.max(document.documentElement.scrollHeight,document.body.scrollHeight)>window.innerHeight+1;
  let h=88; keys.forEach(k=>{ k.style.minHeight=h+'px'; k.style.fontSize=''; });
  while(over()&&h>46){ h-=4; keys.forEach(k=>{ k.style.minHeight=h+'px'; if(h<70) k.style.fontSize='1.6rem'; }); }
}
bm3Draw=(o=>function(){ const r=o.apply(this,arguments); try{ bmFitScreen(); }catch(e){} return r; })(bm3Draw);
window.addEventListener('resize',()=>{ try{ bmFitScreen(); }catch(e){} });

/* ══════════════════════════════════════════════════════
   📱 TABLE PHONE (the user, 2026-12-09): a phone the club leaves on a table. It is made one in TD → Club settings →
   Table phones (the club's password), kept on this device (localStorage bg_tp {c: club, t: table}); BridgePlay then always
   opens it at that club and table, whatever the tournament (a new one too). It holds the table's BridgeScore (its lock;
   a player's phone that opens the table only follows it), the players only give their names (round 1) and enter scores.
   At the end of a round it tells every pair where to go and waits; the next round opens by itself. The club's TD turns it
   on or off for the club (bm/opt/tp). Every minute it writes bm/ready/tp<n> (time, battery) for the TD's screen.
   Nothing here is kept in its state: each screen is worked out from the tournament as it is now (a phone restarted
   anywhere comes back to the right screen).
   ══════════════════════════════════════════════════════ */
// tpOf, tpHere, tpSet, tpClear, tpUrl: club-auth.js (the sign-in needs them first)
window.tpGo=()=>{ clearTimeout(window._tpT); location.replace(tpUrl()); };
// the TD from the table phone: the club's password, then the TD's screen (Club settings → Table phones to undo it)
window.tpTd=()=>{ const q=new URLSearchParams(location.search), o=new URLSearchParams(); o.set('club',CLUB_ID); o.set('role','admin'); ['embed','lang'].forEach(k=>{ if(q.get(k)) o.set(k,q.get(k)); }); location.replace(location.pathname+'?'+o.toString()); };
const TPL=x=>window.i18nText?i18nText(x):x;
/* the round this table phone last finished (bg_tp_end {sid, R, ok}): its round-end screen stays until the next pairs sit
   down and tap Continue — the next round may start at once (this table was the last to finish) */
const tpEndOf=()=>{ try{ return JSON.parse(localStorage.getItem('bg_tp_end')||'null')||{}; }catch(e){ return {}; } };
window.tpEndMark=(sid,R)=>{ const e=tpEndOf(); if(e.sid===sid&&e.R===R) return; try{ localStorage.setItem('bg_tp_end',JSON.stringify({sid,R})); }catch(e){} };
window.tpEndOk=()=>{ const e=tpEndOf(); e.ok=1; try{ localStorage.setItem('bg_tp_end',JSON.stringify(e)); }catch(x){} clearTimeout(window._tpT); tpRun(); };
// the screen stays on (it lies on the table all evening)
let _tpWake=null;
async function tpWake(){ try{ if(document.visibilityState!=='visible'||!navigator.wakeLock||(_tpWake&&!_tpWake.released)) return; _tpWake=await navigator.wakeLock.request('screen'); }catch(e){} }
document.addEventListener('visibilitychange',()=>{ if(document.body.classList.contains('tp-on')) tpWake(); });
// its battery (Android; an iPhone tells nothing): a red strip below 20% while not charging, and the TD sees it
let _tpBat=null;
async function tpBattery(){ try{ if(!_tpBat&&navigator.getBattery){ _tpBat=await navigator.getBattery(); _tpBat.addEventListener('levelchange',tpBatShow); _tpBat.addEventListener('chargingchange',tpBatShow); } }catch(e){} tpBatShow(); return _tpBat; }
function tpBatShow(){
  let el=document.getElementById('tpBat'); const b=_tpBat, low=b&&!b.charging&&b.level<0.2;
  if(!low){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='tpBat'; document.body.appendChild(el); }
  el.textContent='🔋 '+Math.round(b.level*100)+'% — '+TPL('Plug in the charger');
}
// every minute: this table phone is alive (the TD's screen shows it)
async function tpBeat(){
  const tp=tpHere(); if(!tp) return;
  const b=await tpBattery(), x={at:Date.now(),d:BM_DEV,n:String(((typeof me==='function'&&me())||{}).name||'').slice(0,30)};
  if(b){ x.b=Math.round(b.level*100); x.c=b.charging?1:0; }
  try{ x.q=(typeof _writeQueue!=='undefined'&&_writeQueue.length)||0; }catch(e){}
  try{ await fetch(await fbUrl('/ready/tp'+tp.t+'.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)}); }catch(e){}
}
function tpStart(){
  const tp=tpHere(); if(!tp) return;
  document.body.classList.add('bg-device','tp-on');
  tpWake();
  try{ window.parent.document.body.classList.add('tpphone'); }catch(e){}   // BridgePlay's bar (Home, Clubs) goes
  if(!window._tpBeatT){ tpBeat(); window._tpBeatT=setInterval(tpBeat,60000); }
  // at the table (the BridgeScore open): a tournament deleted, finished or started anew sends it back to its own screen
  if(!window._tpWatchT) window._tpWatchT=setInterval(()=>{ if(document.getElementById('app').style.display!=='flex'||role!=='table') return;
    const s=getState(); if(s&&window._tpSid&&(s._startedAt!==window._tpSid||s.status!=='running')&&s.status!=='finished') tpGo(); },8000);
}
// a big table number for the screens of the table phone
const tpNoBig=t=>`<div class="tp-big"><small>${TPL('Table')}</small>${t}</div>`;
function tpBox(){
  document.body.classList.add('bg-device');
  const box=document.querySelector('#loginScreen .login-box'); if(!box) return null;
  document.getElementById('app').style.display='none'; document.getElementById('loginScreen').style.display='flex';
  ['clubGate','loginForm'].forEach(id=>{ const el=document.getElementById(id); if(el) el.style.display='none'; });
  let pe=document.getElementById('playerEntry'); if(!pe){ pe=document.createElement('div'); pe.id='playerEntry'; box.appendChild(pe); }
  pe.style.display=''; return pe;
}
// a screen of the table phone with nothing to do yet: looked at again by itself
function tpWait(pe,t,icon,title,sub,ms){
  pe.innerHTML=`<div class="tp-screen">${tpNoBig(t)}<div class="tp-club">${cleanData(CLUB_NAME||'')}</div>
    <div class="tp-state"><div class="tp-icon">${icon}</div><b>${title}</b>${sub?`<span>${sub}</span>`:''}</div>
    <button class="btn tp-td" onclick="tpTd()">🔑 TD</button></div>`;
  clearTimeout(window._tpT); window._tpT=setTimeout(tpRun,ms||10000);
}
window.tpRun=async function(){
  const tp=tpHere(); if(!tp) return;
  tpStart();
  const pe=tpBox(); if(!pe) return;
  const n=+tp.t;
  if(!(typeof me==='function'&&me())){ tpWait(pe,n,'👤',TPL('Sign in to BridgePlay first (name and PIN), then come back here.'),'',30000); return; }
  let s=null, opt={};
  try{ s=await DB.get('state'); const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/opt.json'),{cache:'no-store'}); opt=(r.ok&&await r.json())||{}; }
  catch(e){ tpWait(pe,n,'📶',TPL('No connection'),TPL('Trying again…'),5000); return; }
  if(!s||s.status!=='running'||s.online){ tpWait(pe,n,s&&s.status==='finished'?'🏁':'⏳',s&&s.status==='finished'?TPL('The tournament has finished. Thank you!'):TPL('Waiting for the tournament'),TPL('This phone opens the table by itself when the TD starts the tournament.'),10000); return; }
  if(n>(s.tableCount||0)){ tpWait(pe,n,'🚫',TPL('This table is not played tonight'),'',20000); return; }
  try{ await Promise.all(['movements','pairs','boards','tableLocks'].map(k=>DB.get(k))); }catch(e){}
  window._tpSid=s._startedAt||'';
  try{ await DB.get('opt'); }catch(e){} window._bmPin=null;
  const R=bmRndOf(n)||1, mv=getMovements(), m=mv[R+'_'+n];
  if(!m){ tpWait(pe,n,'☕',TPL('No game at this table this round'),'',8000); return; }
  const B=getBoards(), bl=bmOrder(m,m.boardEnd||m.boardStart), done=bl.length&&bl.every(b=>{ const x=B[n+'_'+R+'_'+b]; return x&&x.status==='done'; });
  if(done){
    if(R>=(s.roundCount||0)){ tpWait(pe,n,'🏁',TPL('This table has finished'),TPL('The results appear when every table has finished.'),10000); return; }
    tpEndMark(s._startedAt||'',R);
    pe.innerHTML=tpRoundEndHtml(s,R,n);
    // the round over here: this phone starts the next one too once every table has played (no one need be at it)
    clearTimeout(window._tpT); window._tpT=setTimeout(async()=>{ try{ if(s.movement==='swiss') await maybeAdvanceSwissRound(); await bgAutoNextRound(); }catch(e){} tpRun(); },4000);
    return;
  }
  // the round before ended here and the next one started: the way of every pair stays until the new pairs tap Continue
  { const e=tpEndOf(); if(e.sid===(s._startedAt||'')&&e.R===R-1&&!e.ok&&!bl.some(x=>B[n+'_'+R+'_'+x])){ clearTimeout(window._tpT); pe.innerHTML=tpRoundEndHtml(s,R-1,n,true); window._tpT=setTimeout(tpRun,15000); return; } }
  // the table plays: this phone holds its BridgeScore. Another phone that took it is sent off (it only follows the table)
  { const lk=getTableLocks(), k=R+'_'+n, l=lk[k], t0=Date.parse(s._startedAt||0)||0;
    if(!l||l.by!==BM_DEV||(l.lockedAt||0)<t0){
      if(l&&l.by&&l.by!==BM_DEV&&(l.lockedAt||0)>=t0){ try{ const kk=(await DB.get('kicks'))||{}; kk[k]=Date.now(); await DB.set('kicks',kk); }catch(e){} }
      lockTable(n,R); } }
  window._bgSatAt=Date.now()+1;
  // names: the first round asks them; later rounds (or a board already played) go on with the names the movement brings
  const P=getPairs(), nm=id=>splitPairName((P[id]||{}).name||''), [a,b]=nm(m.ns), [c,d]=nm(m.ew);
  const played=bl.some(x=>B[n+'_'+R+'_'+x]);
  window._bgEntry={prefix:'00',n,pre:1,seats:{N:a||'',S:b||'',E:c||'',W:d||''}};
  if(played) bgPlayerSit(); else bgPlayerNames('00',n);
};
// the end of a round at a table phone: where every pair goes, where the boards go, who comes here next
function tpRoundEndHtml(s,R,n,go){
  const L=TPL, mv=getMovements(), P=getPairs(), m=mv[R+'_'+n]||{}, nr=R+1, nx=mv[nr+'_'+n];
  const next=pid=>{ for(const k in mv){ if(!k.startsWith(nr+'_')) continue; const x=mv[k]; if(x.ns===pid||x.ew===pid) return +k.split('_')[1]; } return 0; };
  const pn=id=>{ const p=P[id]; return p&&!p.isPhantom?cleanData(bgPairFirst(p.name||'')):''; };
  const ready=!!mv[nr+'_1'];
  const row=(side,lbl)=>{ const id=m[side]; if(!id||(P[id]&&P[id].isPhantom)) return ''; const to=ready?next(id):-1;
    return `<div class="tp-mv"><div><small>${lbl}</small><b>${pn(id)||L('Pair')+' '+String(id).replace(/[^0-9]/g,'')}</b></div><i>${to<0?'…':to===n?'🪑 '+L('Stay at this table'):to?'➜ '+L('Table')+' '+to:'☕ '+L('Sits out')}</i></div>`; };
  const rng=x=>x&&x.boardStart?(x.boardEnd&&x.boardEnd!==x.boardStart?bName(x.boardStart)+'–'+bName(x.boardEnd):String(bName(x.boardStart))):'';
  let bTo=0; if(ready&&m.boardStart) for(const k in mv){ if(k.startsWith(nr+'_')&&mv[k].boardStart===m.boardStart){ bTo=+k.split('_')[1]; break; } }
  const cur=rng(m);
  return `<div class="tp-screen">${tpNoBig(n)}
    <div class="tp-end"><b>🔔 ${L('Round')} ${R} ✓</b><span>${L('The pairs move: leave this phone on the table')}</span></div>
    ${row('ns',L('North–South'))}${row('ew',L('East–West'))}
    ${cur&&ready?`<div class="tp-pass">📦 ${L('Boards')} ${cur} → ${bTo&&bTo!==n?L('Table')+' '+bTo:L('they stay at this table')}</div>`:''}
    ${ready&&nx?`<div class="tp-next"><small>🪑 ${L('Next round at this table')} · ${L('Round')} ${nr}</small><div>${L('North–South')}: <b>${pn(nx.ns)||'—'}</b></div><div>${L('East–West')}: <b>${pn(nx.ew)||'—'}</b></div>${rng(nx)?`<div>🂠 ${L('Boards')}: <b>${rng(nx)}</b></div>`:''}</div>`:''}
    ${go?`<button class="btn btn-gold tp-go" onclick="tpEndOk()">▶ ${L('Round')} ${nr}: ${L('Continue')}</button>`:`<div class="tp-note">⏳ ${ready?L('The next round starts by itself when every table has finished.'):L('Waiting for the other tables…')}</div>`}
    <button class="btn tp-td" onclick="tpTd()">🔑 TD</button></div>`;
}
// the TD's screen: each table phone, alive or not, and its battery (bm/ready/tp<n>)
window.tpStripHtml=function(){
  const r=_cache['ready']||{}, now=Date.now(), L=TPL;
  const ks=Object.keys(r).filter(k=>/^tp\d+$/.test(k)&&r[k]&&now-(r[k].at||0)<12*3600e3).sort((a,b)=>+a.slice(2)-+b.slice(2));
  if(!ks.length) return '';
  return `<div class="tp-strip"><b>📱 ${L('Table phones')}</b>${ks.map(k=>{ const x=r[k], ok=now-(x.at||0)<3*60e3, lo=x.b!=null&&x.b<20&&!x.c;
    return `<span class="${ok?(lo?'lo':'ok'):'off'}">${k.slice(2)} ${ok?'✓':'⚠️'}${x.b!=null?` 🔋${x.b}%${x.c?'⚡':''}`:''}${x.q?` ⏳${x.q}`:''}</span>`; }).join('')}</div>`;
};

// (The Fixed / Roaming question on the first table tap was removed — the user, 2026-12-13: every phone is roaming;
// a phone that is already a table phone (bg_tp) stays one until the TD makes it roaming.)

// ⏱ Round timer (the user, 2026-12-14; like the Bridgemate's): the TD sets the minutes per board (TD → Club settings → Round timer,
// bm/opt/tm; none set = 7, 0 = off). A table's round starts when its BridgeScore phone first sees it (bm/ready/rt<round>_<table>,
// written once; bm/ready is emptied with each new tournament) and lasts boards × minutes. The phone that holds the table shows
// the time left in a small badge, rings (and vibrates) 2 minutes before the end and again when the time is up, then counts the time over.
// It only shows: nothing waits for it, and a table that has played all its boards of the round hides it.
(function(){
  let ac=null, el=null, optAt=0; const st={}, rang={};
  const actx=()=>{ try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); if(ac.state==='suspended') ac.resume(); }catch(e){} return ac; };
  document.addEventListener('pointerdown',actx,{passive:true});   // a phone plays sound only after a tap
  const ring=n=>{ const a=actx(); if(a) try{ for(let i=0;i<n;i++){ const o=a.createOscillator(), g=a.createGain(), t0=a.currentTime+0.05+i*0.5;
      o.type='sine'; o.frequency.value=988; g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(0.6,t0+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t0+0.4);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0+0.45); } }catch(e){}
    try{ navigator.vibrate&&navigator.vibrate(n>2?[300,150,300,150,300]:[300,150,300]); }catch(e){} };
  const hide=()=>{ if(el) el.style.display='none'; };
  const hideAll=()=>{ hide(); document.querySelectorAll('.bm3-tm').forEach(x=>x.remove()); };
  const fmt=ms=>{ const s=Math.floor(Math.abs(ms)/1000); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
  function tick(){
    try{
      const s=getState(), t=+bmTableNo;
      if(typeof role==='undefined'||role!=='table'||!t||!s||s.status!=='running'||s.online||s._quickTeam||!CLUB_ID) return hideAll();
      if(Date.now()-optAt>60000){ optAt=Date.now(); DB.get('opt').catch(()=>{}); }
      const tm=(_cache['opt']||{}).tm, mpb=tm==null||tm===''?7:+tm; if(!(mpb>0)) return hideAll();
      const R=bmRndOf(t), m=(getMovements()||{})[R+'_'+t]; if(!m||!m.boardStart||m.social||m.teamMatch) return hideAll();
      const bs=bmOrder(m,m.boardEnd||m.boardStart), B=getBoards()||{};
      if(!bs.length||bs.every(b=>(B[t+'_'+R+'_'+b]||{}).status==='done')) return hideAll();
      const k='rt'+R+'_'+t, id=(s._startedAt||'')+'|'+k, t0=Date.parse(s._startedAt||0)||0;
      if(st[id]==null){ st[id]='…';
        (async()=>{ try{ const u=await fbUrl('/ready/'+k+'.json'); const v=await (await fetch(u,{cache:'no-store'})).json();
            if(typeof v==='number'&&v>=t0) st[id]=v; else { const now=Date.now(); await fetch(u,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(now)}); st[id]=now; } }
          catch(e){ st[id]=null; } })();
        return hideAll(); }
      if(typeof st[id]!=='number') return hideAll();
      const left=st[id]+bs.length*mpb*60000-Date.now();
      if(left<=120000&&left>0&&!rang[id+'a']){ rang[id+'a']=1; if(left>100000) ring(2); }
      if(left<=0&&!rang[id+'b']){ rang[id+'b']=1; if(left>-20000) ring(3); }
      const cls=left<=0?'over':left<=120000?'soon':'';
      // in the bar beside the TD buttons when the screen has them, else a badge in the corner
      const bar=[...document.querySelectorAll('.bm3-tdbtns')].find(x=>x.offsetParent);
      if(bar){ hide(); let b=bar.querySelector('.bm3-tm'); if(!b){ b=document.createElement('span'); b.className='bm3-tm'; bar.prepend(b); }
        b.className='bm3-tm '+cls; b.textContent=left<=0?'⏰ +'+fmt(left):'⏱ '+fmt(left); b.title=left<=0?BM_L('Time is up'):''; return; }
      if(!el){ el=document.createElement('div'); el.id='bmTimer'; document.body.appendChild(el); }
      el.className=cls; el.textContent=left<=0?'⏰ '+BM_L('Time is up')+' +'+fmt(left):'⏱ '+fmt(left); el.style.display='';
    }catch(e){ hideAll(); }
  }
  setInterval(tick,1000);
})();

// 🧑‍⚖️ TD at the top right of the table's entry screens (the user, 2026-12-18): the club password, then the Club settings.
// The TD's session lasts while the settings are open; once no window has been open for a few seconds it is dropped
// (this phone goes on as an ordinary table)
window.bgLoginTd=async function(back){
  window._bgTdBack=back?1:0;   // opened from BridgePlay's ⚙️: back to the club's card once closed
  for(;;){ const pw=await bmAskPw(); if(!pw){ if(back) bgToClubs(); return; }
    let ok=false; try{ ok=await startSession('admin',CLUB_ID,pw); }catch(e){}
    if(ok) break; toast('❌ '+BM_L('Wrong password')); if(!back) return; }
  window._bgTdSet=1; tdcClub(); bgTdWatch();
};
function bgTdWatch(){
  clearInterval(window._bgTdW); let shut=0;
  window._bgTdW=setInterval(async()=>{
    const open=document.getElementById('modalBg')?.classList.contains('open'); shut=open?0:shut+1;
    if(shut===1&&document.getElementById('peFound')&&typeof bgMemDraw==='function') bgMemDraw();   // a member just added: in the list at once
    if(shut===2&&window._bgTdBack){ window._bgTdBack=0; try{ const token=await authToken(), uid=window._authUid; if(token&&uid) await fetch(FB_BASE+'/csess/'+uid+'.json?auth='+token,{method:'DELETE'}); }catch(e){} clearInterval(window._bgTdW); window._bgTdSet=0; bgToClubs(); return; }
    if(shut<4) return; clearInterval(window._bgTdW); window._bgTdSet=0;
    try{ const token=await authToken(), uid=window._authUid; if(token&&uid) await fetch(FB_BASE+'/csess/'+uid+'.json?auth='+token,{method:'DELETE'}); }catch(e){}
  },1000);
}
