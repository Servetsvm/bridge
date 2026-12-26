// ══════════════════════════════════════════════════════
//  CLUB TOURNAMENTS IN BRIDGEPLAY — sign-in
// ══════════════════════════════════════════════════════
// The player signs in with their BridgePlay name and PIN (bridge-auth.js). Servet is the super admin: only he opens
// clubs and keeps their passwords; a club's admin signs in with the club's password (a club opened by a player before
// keeps that player as its admin, with their PIN); a table signs in with its 4-digit code: the club's 2-digit table prefix and
// the table number (prefix 00: table 1 = 0001, table 2 = 0002 …). The database rules check all of it.

// ══════════════════════════════════════════════════════
//  CLUB RESOLUTION (multi-tenant)
// ══════════════════════════════════════════════════════
// Checks /clubs/{id}/info.json — returns the info object if the club exists, else null.
async function checkClubExists(id){
  try{
    const url = await fbRootUrl('/clubs/'+encodeURIComponent(id)+'/info.json');
    const r = await fetch(url,{cache:'no-store'});
    if(!r.ok) return null;
    const v = await r.json();
    if(!(v && v.name)) return null;
    // the club's own settings (TD → Club settings): the federation and whether the opening lead is asked
    try{ const o=await fetch(await fbRootUrl('/clubs/'+encodeURIComponent(id)+'/bm/opt.json'),{cache:'no-store'}); const x=o.ok?await o.json():null;
      if(x){ if(x.fed==='tbf'||x.fed==='nbf'||x.fed==='none') v.fed=x.fed; if(x.nl) v.nl=1; } }catch(e){}
    return cleanData(v);
  }catch(e){ return null; }
}
let CLUB_INFO=null;   // the resolved club's info (name, owner)

// Locks in the active club: sets CLUB_ID/FBURL, persists it, and reflects it in the URL
// so the page stays a single shareable link (?club=CLUBID).
// the super admin's test mode (this tab only): the tournament lives under bm/test, the club's real one is not touched
const bgTestKey=id=>'bgTest:'+id;
// (opened from BridgePlay's Clubs, the super admin's Test column: the address says test=1)
// the super admin's test tournament (opened from BridgePlay's Clubs → 🧪 Test): its own place in the database (bm/test),
// this tab only; the club's real tournament is not touched
// (BridgePlay's 🧪 Test BridgeScore, the administrator only: the club's id in sessionStorage 'bgTest', so the moves between pages keep it;
// BridgePlay clears it whenever a club is opened the usual way)
function bgTestOn(id){ try{ const c=id||CLUB_ID; if(!c) return false; const u=window.bridgeUser&&window.bridgeUser(); if(!u||u.key!=='servet') return false;
  return new URLSearchParams(location.search).get('test')==='1'||sessionStorage.getItem('bgTest')===c; }catch(e){ return false; } }
function setClub(id){
  CLUB_ID=id;
  FBURL=FB_BASE+'/clubs/'+id+'/bm'+(bgTestOn(id)?'/test':'');
  try{ localStorage.setItem('bg_clubId', id); }catch(e){}
  try{
    const u=new URL(location.href);
    u.searchParams.set('club', id);
    history.replaceState(null, '', u);
  }catch(e){}
}

// the signed-in BridgePlay player, and whether they may run this club
const me=()=>window.bridgeUser&&window.bridgeUser();
const isSuper=()=>{ const u=me(); return !!u&&u.key==='servet'; };
const isClubAdmin=()=>{ const u=me(); return !!u&&(isSuper()||(CLUB_INFO&&CLUB_INFO.owner===u.key)); };

// the TD of a club: this device keeps the club password and the TD's name after the first sign-in
// the TD types the club's password every time: nothing is kept on the device (an old kept one is removed)
try{ Object.keys(localStorage).filter(k=>k.startsWith('bg_td:')).forEach(k=>localStorage.removeItem(k)); }catch(e){}
// the table this phone sits at (its code, number, round): opened again it comes back there
// this phone's seat: only for the player who sat there (another player signed in on the same phone chooses their own table)
const bmSeatOf=club=>{ try{ const v=JSON.parse(localStorage.getItem('bg_seat:'+club)||'null'), u=me(); if(v&&v.u&&(!u||v.u!==u.key)) return null; if(v&&!v.u&&/^Q/.test(v.c||'')) return null; return v; }catch(e){ return null; } };
// 📱 the table phone kept on this device (table-play.js): {c: club, t: table}
window.tpOf=()=>{ try{ const x=JSON.parse(localStorage.getItem('bg_tp')||'null'); return x&&x.c&&+x.t>0?x:null; }catch(e){ return null; } };
window.tpHere=()=>{ const x=tpOf(); return x&&typeof CLUB_ID!=='undefined'&&x.c===CLUB_ID?x:null; };
window.tpSet=t=>{ try{ localStorage.setItem('bg_tp',JSON.stringify({c:CLUB_ID,t:+t,n:String(CLUB_NAME||'').slice(0,40),at:Date.now()})); }catch(e){} };
window.tpClear=()=>{ try{ localStorage.removeItem('bg_tp'); }catch(e){} };
// this page again at the table phone's screen (BridgePlay's language kept)
window.tpUrl=c=>{ const q=new URLSearchParams(location.search), o=new URLSearchParams(); o.set('club',c||CLUB_ID); o.set('tp','1'); ['embed','lang'].forEach(k=>{ if(q.get(k)) o.set(k,q.get(k)); }); return location.pathname+'?'+o.toString(); };
window.bmSeatSave=t=>{ try{ if(role!=='table'||!CLUB_ID||!window._bgCode) return; const o=bmSeatOf(CLUB_ID)||{}; localStorage.setItem('bg_seat:'+CLUB_ID,JSON.stringify({fx:o.fx&&+o.t===+t&&o.sid===(getState()._startedAt||'')?1:0,u:(me()||{}).key||'',c:window._bgCode,p:window.bmCodePrefix||'',t,sd:(typeof bmSide!=='undefined'&&bmSide==='ew')?'ew':'ns',r:(typeof bmRndOf==='function'?bmRndOf(t):getState().currentRound),sid:getState()._startedAt||'',at:Date.now()})); }catch(e){} };
window.bmSeatForget=()=>{ try{ localStorage.removeItem('bg_seat:'+CLUB_ID); }catch(e){} };
// the TD's screen hears the tables' calls (once)
window.tdCallsWatch=()=>{ if(window._tdWatch) return; window._tdWatch=true; DB.subscribe('tdcalls',v=>{ if(typeof tdCallsShow==='function') tdCallsShow(v); }); };
// the club's picture on the BridgeScore: BridgePlay's Clubs page with this club open (its Table No, TD, results)
window.bgToClubs=function(){
  if(typeof tpHere==='function'&&tpHere()){ tpGo(); return; }   // a table phone never leaves its table
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ const id=CLUB_ID; P.setTimeout(()=>{ if(typeof P.openClubCard==='function') P.openClubCard(id); else { P.closeClubs(); if(typeof P.showClubs==='function') P.showClubs(); } },0); return; } }catch(e){}
  location.href='../';
};
window.tdName=()=>{ const u=me(); return (u&&u.name)||''; };

function showLoginForm(clubName){
  CLUB_NAME=clubName||null;
  document.getElementById('clubGate').style.display='none';
  document.getElementById('loginForm').style.display='block';
  document.getElementById('loginSub').textContent=clubName||'Tournament Control System';
  const badge=document.getElementById('topbarClub');
  if(badge){
    if(clubName){ badge.textContent='🏛 '+clubName; badge.style.display='inline-flex'; }
    else badge.style.display='none';
  }
  document.querySelectorAll('.superLink').forEach(a=>a.style.display=isSuper()?'':'none');
  // the club's admin (and the super admin) signs in with their PIN; a table comes with its link and code, a screen with its link
  selRole(isClubAdmin()?'admin':'table');
}

async function openClub(id, err){
  const info=await checkClubExists(id);
  if(!info){ if(err) err.textContent='❌ Club not found'; return false; }
  if(info.active===false&&!isSuper()){ if(err) err.textContent='❌ This club is switched off'; return false; }
  CLUB_INFO=info; setClub(id); showLoginForm(info.name);
  return true;
}
window.openMyClub=id=>openClub(id, document.getElementById('clubErr'));

// the clubs this player opened (gate/owners/<name>)
async function myClubs(){
  const u=me(); if(!u) return {};
  try{ const r=await fetch(await fbRootUrl('/owners/'+encodeURIComponent(u.key)+'.json'),{cache:'no-store'}); return r.ok?cleanData(await r.json()||{}):{}; }catch(e){ return {}; }
}
// a new club: this player is its admin; the tables' prefix starts as 00 (table 1 = 0001)
// a club's password: 6 digits (typed on a phone's number keys)
const newClubPw=()=>{ let s=''; const r=crypto.getRandomValues(new Uint32Array(6)); for(const x of r) s+=String(x%10); return s; };
// inPanel: from the super admin's panel (its own fields; he stays there)
window.createMyClub=async function(inPanel){
  const err=document.getElementById(inPanel?'saClubErr':'clubErr');err.textContent='';
  const u=me(); if(!u){ err.textContent='❌ Sign in to BridgePlay first'; return; }
  if(!isSuper()){ err.textContent='❌ Only the super admin opens clubs'; return; }
  const name=(document.getElementById(inPanel?'saNewClubName':'newClubName').value||'').trim().slice(0,40);
  if(!name){ err.textContent='❌ Enter the club name'; return; }
  await window.bridgeSession();
  const slug=name.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,20)||'club';
  const id=slug+'-'+Math.random().toString(36).slice(2,6);
  const put=async(path,v)=>{ const r=await fetch(await fbRootUrl(path),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)}); if(!r.ok) throw new Error('Firebase '+r.status); };
  try{
    const fv=inPanel&&document.getElementById('saNewClubFed')?.value, fed=fv==='tbf'||fv==='none'?fv:'nbf';   // whose member list its tables use
    await put('/clubs/'+id+'/info.json',{name,owner:u.key,ownerName:u.name,created:new Date().toISOString(),active:true,fed});
    var pw=newClubPw(); await put('/clubs/'+id+'/secret.json',{tprefix:'00',pw});
    await put('/owners/'+encodeURIComponent(u.key)+'/'+id+'.json',name);
    await put('/clubList/'+id+'.json',{n:name,a:true});   // the list every player sees in Clubs
  }catch(e){ err.textContent='❌ '+e.message; return; }
  // the password, to give the club's admin (the super admin sees and changes it in his panel)
  openModal('Club created', `<div style="font-size:0.85rem;color:var(--text2);margin-bottom:8px;">${cleanData(name)} · ID: <b>${id}</b></div><div style="font-size:0.85rem;color:var(--text2);">Club password (give it to the club's admin):</div><div style="font-size:1.4rem;font-weight:800;letter-spacing:2px;margin:8px 0;" data-i18n-ignore>${pw}</div>`, `<button class="btn btn-gold" onclick="closeModal()">OK</button>`);
  if(!inPanel) await openClub(id, err);
  return {id,name,pw};
};

// The club gate: the player's own clubs, a new club, or a club ID (a table device gets the club's link)
async function initClubGate(){
  const params=new URLSearchParams(location.search);
  let id=params.get('club');
  const roleParam=params.get('role');
  // a table (or the entry screen of a running tournament) is shown as a BridgeScore from the first moment
  if(roleParam!=='screen') document.body.classList.add('bg-device');   // every sign-in screen as a BridgeScore
  const fromLink=!!id;
  // the super admin's button in BridgePlay's Clubs: straight to his sign-in
  if(params.get('sa')==='1'){ if(me()) await window.bridgeSession(); if(isSuper()){ document.getElementById('clubGate').style.display='none'; enterSuperAdminLogin(); setTimeout(()=>document.getElementById('pwInput')?.focus(),100); return; } }
  if(id&&(params.get('results')==='1'||params.get('movement')==='1')&&me()){
    await window.bridgeSession(); const info=await checkClubExists(id); if(info){ CLUB_INFO=info; setClub(id); CLUB_NAME=info.name||CLUB_NAME; window._ccResultsOnly=true; document.getElementById('loginScreen').style.display='none'; for(let i=0;i<100&&typeof window.ccMovementPage!=='function';i++) await new Promise(r=>setTimeout(r,100));   /* results-page.js still loading (a fast cache, 2026-12-23) */ if(params.get('movement')==='1') await ccMovementPage(); else await ccResultsIndex(); return; }
  }
  // ⚙️ next to the club's name in BridgePlay (the user, 2026-12-18): the club password, then straight to the Club settings
  if(id&&params.get('set')==='1'&&me()){
    await window.bridgeSession(); const info=await checkClubExists(id);
    if(info){ CLUB_INFO=info; setClub(id); CLUB_NAME=info.name||CLUB_NAME; document.getElementById('clubGate').style.display='none'; document.getElementById('loginScreen').style.display='none';
      const go=async()=>{ if(typeof window.bgLoginTd!=='function'){ setTimeout(go,50); return; } await bgLoginTd(1); }; go(); return; }
  }
  if(!id){ try{ id=localStorage.getItem('bg_clubId'); }catch(e){} }
  const u=me();
  if(u) await window.bridgeSession();
  // 📱 a table phone (TD → Club settings → Table phones): always at its club and table, whatever is asked (only the TD's sign-in passes)
  { const tp=tpOf(); if(tp&&roleParam!=='admin'&&roleParam!=='screen'&&(!id||id===tp.c||params.get('tp'))){
      const info=await checkClubExists(tp.c); if(info){ CLUB_INFO=info; setClub(tp.c); CLUB_NAME=info.name||CLUB_NAME; try{ history.replaceState(null,'',tpUrl(tp.c)); }catch(e){} document.getElementById('clubGate').style.display='none'; const go=()=>typeof window.tpRun==='function'?tpRun():setTimeout(go,50); go(); return; } } }
  // the tournaments running now: their entry screen (table number, or Admin); ?admin=1 goes past it to the club's sign-in
  if(u&&!roleParam&&params.get('admin')!=='1'){
    // this phone's table in a tournament still running (it slept or was closed): straight back to it
    const sid=id||(()=>{ try{ return localStorage.getItem('bg_clubId'); }catch(e){ return null; } })(), seat=sid&&bmSeatOf(sid);
    if(seat&&/^(\d{4}|Q\d{1,2})$/.test(seat.c||'')&&Date.now()-seat.at<12*3600e3){
      let st=null; try{ const r=await fetch(await fbRootUrl('/clubs/'+sid+'/bm/state.json'),{cache:'no-store'}); st=r.ok?await r.json():null; }catch(e){}
      if(st&&st.status==='running'&&seat.sid&&st._startedAt===seat.sid){ location.replace(location.pathname+'?club='+encodeURIComponent(sid)+'&role=table&'+(seat.c[0]==='Q'?'qt='+seat.c.slice(1):'t='+seat.c)+'&resume=1'); return; }
    }
    let live=await liveTournaments();
    if(id&&fromLink) live=live.filter(t=>t.club===id);   // Players from a club's card: that club's tables only
    if(live.length){ await renderEntry(live); return; }
  }
  if(id){
    const info=await checkClubExists(id);
    // the club this device opened last opens again only for its admin: another player on the same phone or PC
    // (signed in with another name) goes to the tournament running now, at the table number
    const ownClub=info&&u&&(u.key==='servet'||info.owner===u.key);
    // a player (not this club's admin) at a club whose tournament is running: the table number at once
    if(info&&u&&!ownClub&&!roleParam){
      const lt=(await liveTournaments()).find(t=>t.club===id);
      if(lt){ location.replace(location.pathname+'?club='+encodeURIComponent(id)+'&role=table&p='+lt.p); return; }
    }
    if(info&&(info.active!==false||isSuper())&&(fromLink||ownClub)){
      CLUB_INFO=info; setClub(id); showLoginForm(info.name);
      if(roleParam&&['table','screen','admin'].includes(roleParam)) selRole(roleParam);
      if(roleParam==='admin') setTimeout(()=>document.getElementById('pwInput')?.focus(),100);
      // BridgePlay's 🌐 Online button pressed by the club's owner (signed in to BridgePlay): straight to the online setup, no PIN asked
      if(roleParam==='admin'&&params.get('online')==='1'&&typeof setSetupOnline==='function'){ setupOnline=true; window._otOpened=1; if(typeof OT!=='undefined') OT.edit=null; }   // the TD (owner or with the password) lands on the online setup
      if(roleParam==='admin'&&params.get('online')==='1'&&ownClub&&me()){ window._ownerAuto=true; setTimeout(()=>doLogin(),50); }
      // a quick team match being played here (its tables need no code): a member not asking for the TD goes to its table numbers
      if(roleParam!=='admin'&&roleParam!=='screen'&&!params.get('t')&&!params.get('qt')&&!params.get('p')){
        let st=null; try{ const r=await fetch(await fbRootUrl('/clubs/'+id+'/bm/state.json'),{cache:'no-store'}); st=r.ok?await r.json():null; }catch(e){}
        if(st&&st.status==='running'&&(st._quickTeam||me())){ selRole('table'); bgPlayerEntry('00'); return; }   // any tournament: a signed-in member needs no code
      }
      // BridgePlay's Team match button (quick=team): any signed-in member needs no password — the match is set up at once
      // (the rules let a member write the tournament only while no other one is running)
      if(roleParam==='admin'&&(params.get('quick')==='team'||params.get('quick')==='social')&&me()){ window._quickTeam=true; window._quickKind=params.get('quick'); setTimeout(()=>doLogin(),50); }
      // the TD button of a quick game being played asks for the club's password like any TD (the owner, 2026-12-05: opening without it was a bug)
      // a table's own link carries its code (&t=0003): it signs in at once
      const tc=params.get('t'); if(roleParam==='table'&&/^\d{4}$/.test(tc||'')){ document.getElementById('pwInput').value=tc; setTimeout(async()=>{ await doLogin();
        // back at a table that is no longer this phone's (a new tournament, new codes): the table is chosen again, no code asked
        if(params.get('resume')&&document.getElementById('app').style.display!=='flex'){ bmSeatForget(); location.replace(location.pathname+'?club='+encodeURIComponent(id)); } },50); }
      // back at a quick team match's table (this phone's seat, qt=table): no code, the BridgePlay session is enough
      const qt=+params.get('qt')||0; if(roleParam==='table'&&qt&&me()){ window._quickSeat=qt; window._bgWantTable=qt; setTimeout(async()=>{ await doLogin();
        if(document.getElementById('app').style.display!=='flex'){ bmSeatForget(); location.replace(location.pathname+'?club='+encodeURIComponent(id)); } },50); }
      // a screen's link (from the admin panel) opens the results screen at once
      if(roleParam==='screen') setTimeout(()=>doLogin(),50);
      // a player from BridgePlay's "Table No" (the club's table code prefix in the link): the players' names, then the table
      // a table number already chosen on the entry screen (&tn=3): straight to the players
      const pp=params.get('p'), tn=+params.get('tn')||0; if(roleParam==='table'&&!tc&&/^\d{2}$/.test(pp||'')){ for(let i=0;i<100&&typeof window.bgMineNow!=='function';i++) await new Promise(r=>setTimeout(r,100));   // table-play.js still loading (a slow phone)
        const mine=await bgMineNow(); if(tn&&mine&&!window._bgFree) bgPlayerEntry(pp); else if(tn&&!(await bgTableTaken(tn))) bgPlayerNames(pp,tn); else { if(tn) toast('🔒 '+i18nText('This table is taken')); bgPlayerEntry(pp); } }
      if(roleParam==='table'&&tn&&!pp&&bgTestOn()&&isSuper()){ window._bgTestTable=tn; setTimeout(()=>doLogin(),50); }
      return;
    }
    if(!info||(info.active===false&&!isSuper())){ try{ localStorage.removeItem('bg_clubId'); }catch(e){} }
  }
  // the player's own club opens at once (the admin types the PIN and is in the admin panel)
  let mine={};
  if(u){ mine=await myClubs(); const ids=Object.keys(mine); if(ids.length===1&&await openClub(ids[0],null)){ setTimeout(()=>document.getElementById('pwInput')?.focus(),100); return; } }
  // a player: the tournament running now asks the table number at once (several: the player chooses)
  if(u&&!Object.keys(mine).length&&!isSuper()){
    const live=await liveTournaments();
    if(live.length===1){ location.replace(location.pathname+'?club='+encodeURIComponent(live[0].club)+'&role=table&p='+live[0].p); return; }
    if(live.length>1){ renderClubGate(live); return; }
  }
  renderClubGate();
}
// a club's admin: the club's ID, then its password
const clubAdminBox=()=>`<div style="font-size:0.72rem;color:var(--text3);margin:14px 0 4px;">🧑‍⚖️ TD</div><div class="pw-wrap"><input type="text" id="adminClubId" maxlength="40" placeholder="Club ID" autocomplete="off" onkeydown="if(event.key==='Enter')clubAdminGo()"></div><button class="btn-primary" onclick="clubAdminGo()">Continue</button>`;
window.clubAdminGo=async function(){
  const id=(document.getElementById('adminClubId')?.value||'').trim().toLowerCase();
  const err=document.getElementById('clubErr'); if(err) err.textContent='';
  if(!id){ if(err) err.textContent='❌ Enter the club ID'; return; }
  if(await openClub(id, err)){ selRole('admin'); setTimeout(()=>document.getElementById('pwInput')?.focus(),100); }
};
// the entry screen of the tournaments running now: each with its table number keys, and Admin for its club's admin
// the quick team match just started: the club's table list (its table numbers and TD) on this page
async function quickEntry(){
  try{ history.replaceState(null,'',location.pathname+'?club='+encodeURIComponent(CLUB_ID)); }catch(e){}
  document.getElementById('app').style.display='none'; document.getElementById('loginScreen').style.display='flex';
  document.getElementById('loginForm').style.display='none';
  const s=getState(), live=[{club:CLUB_ID,n:String(s.name||''),c:CLUB_NAME||'',tb:s.tableCount||2,p:'00',ts:Date.now(),q:1}];
  await renderEntry(live);
}
// the South player's club name at a table this round (its NS pair's second name; a table taken before 2026-12-26 has no name in its lock)
function southOf(mv,pr,k){ try{ const m=(mv||{})[k], p=m&&(pr||{})[m.ns]; const x=String((p&&p.name)||'').split(' & '); const v=(x[1]||'').trim(); return v&&!/^(NS|EW|Pair|Par|Çift)\s*\d+$/i.test(v)?v:''; }catch(e){ return ''; } }
window.southOf=southOf;
async function renderEntry(live){
  document.body.classList.add('bg-device');   // the BridgeScore look from the entry screen on
  const g=document.getElementById('clubGate'); g.style.display='block';
  const box=document.getElementById('myClubsBox'); if(!box) return;
  const u=me(), go=(t,q)=>location.pathname+'?club='+encodeURIComponent(t.club)+q;
  const own=await Promise.all(live.map(async t=>{ if(isSuper()||(t.q&&u)) return true;   // a quick team match: any member may run it (and finish it)
    const i=await checkClubExists(t.club); return !!(i&&u&&i.owner===u.key); }));
  // the tables someone took this round are not offered
  // the tables someone took this round: shown grey with the phone's name (the user, 2026-12-08: no table numbers at all, only TD);
  // the number of tables from the tournament itself when the live record has none
  const taken=await Promise.all(live.map(async t=>{ try{ const [st,lk,mv,pr]=await Promise.all(['state','tableLocks','movements','pairs'].map(async k=>{ const r=await fetch(await fbRootUrl('/clubs/'+t.club+'/bm/'+k+'.json'),{cache:'no-store'}); return r.ok?await r.json():null; })); const r=st&&st.currentRound; const t0=Date.parse((st&&st._startedAt)||0)||0; const m=new Map(); Object.keys(lk||{}).filter(k=>r&&k.startsWith(r+'_')&&((lk[k]&&lk[k].lockedAt)||0)>=t0).forEach(k=>m.set(+k.split('_')[1],southOf(mv,pr,k)||((lk[k]&&lk[k].s)?String(lk[k].s):'')||String((lk[k]&&lk[k].n)||'').split(' ')[0]||'🔒')); m.tc=(st&&st.tableCount)||0; return m; }catch(e){ const m=new Map(); m.tc=0; return m; } }));
  // each club by its name; its table numbers (and Admin) open when it is tapped
  box.innerHTML=live.map((t,k)=>`<div class="bg-entry${live.length===1?' open':''}"><button type="button" class="bg-entry-name" onclick="this.parentNode.classList.toggle('open')">🏛 ${cleanData(t.c||'')}${t.n?' <small>'+cleanData(t.n)+'</small>':''}</button>
    <div class="bg-entry-body"><div class="bg-entry-lbl">Table No</div>
    <div class="bm3-keys k4" style="padding:0;">${Array.from({length:t.tb||taken[k].tc||0},(_,i)=>i+1).map(n=>taken[k].has(n)?`<button class="bm3-key tbusy" style="display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1" onclick="location.replace('${go(t,'&role=table&p='+t.p+'&tn='+n)}')">${n}<small style="font-size:.85rem;font-weight:600;margin-top:4px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">📱 ${cleanData((w=>{ const p=String(w).split(' '); return p.length>1&&p[0].replace('.','').length===1?p[0]+' '+p[1]:p[0]; })(taken[k].get(n)))}</small></button>`:`<button class="bm3-key tfree" onclick="location.replace('${go(t,'&role=table&p='+t.p+'&tn='+n)}')">${n}</button>`).join('')}</div>
    <div class="bg-entry-south" style="margin-top:12px;padding:12px 14px;border-radius:12px;background:#fff8e1;border:2px solid #e0b000;color:#5a4300;font-size:1.1rem;font-weight:700;line-height:1.35;text-align:center">👉 Only the player sitting South taps their table number.</div>
    ${taken[k].size?`<div class="bg-entry-taken" style="margin-top:10px;padding:10px 14px;border-radius:12px;background:#fdecea;border:2px solid #c0392b;color:#8e1f14"><div style="font-weight:800;font-size:1.05rem;margin-bottom:6px">🔴 Tables taken</div>${[...taken[k].entries()].sort((x,y)=>x[0]-y[0]).map(([n,w])=>`<div style="display:flex;align-items:center;gap:10px;margin:5px 0"><span style="background:#c0392b;color:#fff;border-radius:8px;min-width:44px;text-align:center;padding:4px 8px;font-weight:800;font-size:1.15rem">${n}</span><span style="font-weight:700;font-size:1.05rem">📱 ${cleanData(w)}</span></div>`).join('')}</div>`:''}
    ${own[k]?`<button class="btn-primary" style="margin-top:10px;" onclick="location.replace('${go(t,'&role=admin')}')">🧑‍⚖️ TD</button>`:''}</div></div>`).join('');
  // the entry screen: only the club, its free tables and TD (the club ID box, My clubs and the super admin's link are gone: BridgePlay's Clubs page has them)
  document.querySelectorAll('.superLink').forEach(a=>a.style.display='none');
  // a table taken on another phone shows here (red) within a few seconds (the user, 2026-12-24)
  clearTimeout(window._entryT); window._entryT=setTimeout(()=>{ const gt=document.getElementById('clubGate'), ap=document.getElementById('app');
    if(gt&&gt.style.display!=='none'&&!(ap&&ap.style.display==='flex')&&document.getElementById('myClubsBox')&&!document.hidden){ const op=[...document.querySelectorAll('.bg-entry')].map(e=>e.classList.contains('open')); renderEntry(live).then(()=>document.querySelectorAll('.bg-entry').forEach((e,i)=>{ if(op[i]!=null) e.classList.toggle('open',op[i]); })); } },6000);
}
// the club tournaments running now (gate/live: name, club, tables, table code prefix)
// the club's admin turned the Team match button on (Club info): members may start a quick team match
async function liveTournaments(){
  try{ const r=await fetch(await fbRootUrl('/live.json')); const v=r.ok?await r.json():null;
    const L=Object.entries(v||{}).map(([club,t])=>({club,...t})).filter(t=>t&&/^\d{2}$/.test(t.p||'')&&Date.now()-t.ts<(t.q?5:24)*3600e3).sort((a,b)=>b.ts-a.ts);
    // a tournament already finished is not offered, even if its listing was left behind (Alanya, 2026-12-23)
    const run=await Promise.all(L.map(async t=>{ try{ const r=await fetch(await fbRootUrl('/clubs/'+t.club+'/bm/state/status.json'),{cache:'no-store'}); if(!r.ok) return true; const st=await r.json(); return st==null||st==='running'; }catch(e){ return true; } }));
    return L.filter((t,i)=>run[i]);
  }catch(e){ return []; }
}
async function renderClubGate(live){
  document.body.classList.add('bg-device');
  const g=document.getElementById('clubGate'); g.style.display='block';
  const u=me(), box=document.getElementById('myClubsBox');
  document.querySelectorAll('.superLink').forEach(a=>a.style.display=isSuper()?'':'none');
  if(!box) return;
  if(!u){ box.innerHTML=`<div class="login-err" style="color:var(--text2);">Sign in to BridgePlay first (name and PIN), then come back here.</div>${clubAdminBox()}`; return; }
  const mine=await myClubs(), ids=Object.keys(mine);
  // the tournaments running now: a player chooses one and gives the table number
  const lv=(live||[]).map(t=>`<button class="btn-primary" style="margin-bottom:6px;" onclick="location.replace(location.pathname+'?club=${encodeURIComponent(t.club)}&role=table&p=${t.p}')">🃏 ${cleanData(t.c||'')}${t.n?' — '+cleanData(t.n):''}</button>`).join('');
  const ot=typeof otUpcomingHtml==='function'?await otUpcomingHtml():'';
  box.innerHTML=`<div style="font-size:0.8rem;color:var(--text2);margin-bottom:6px;">👤 ${cleanData(u.name)}</div>${lv}${ot}
    ${ids.length?`<div style="font-size:0.72rem;color:var(--text3);margin:6px 0 4px;">My clubs</div>`+ids.map(i=>`<button class="btn-primary" style="margin-bottom:6px;" onclick="openMyClub('${i}')">🏛 ${mine[i]}</button>`).join(''):''}
    ${isSuper()?`<div style="font-size:0.72rem;color:var(--text3);margin:10px 0 4px;">${ids.length?'Open another club':'Open your club'}</div>
    <div class="pw-wrap"><input type="text" id="newClubName" maxlength="40" placeholder="Club name" onkeydown="if(event.key==='Enter')createMyClub()"></div>
    <button class="btn-primary" onclick="createMyClub()">➕ Create club</button>`:''}${clubAdminBox()}`;
}
initClubGate();

// the super admin password as the database keeps it (its hash only)
async function superHash(pw){ const b=new TextEncoder().encode('bridge-super:'+pw); return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join(''); }
// a new super admin password (the old one is needed: this session)
async function setSuperPw(pw){
  const token=await authToken(), uid=window._authUid, h=await superHash(pw);
  const r=await fetch(FB_BASE+'/superpw.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({h})});
  if(!r.ok) throw new Error('Firebase '+r.status);
  await fetch(FB_BASE+'/ssess/'+uid+'.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({h})});
}
// ══════════════════════════════════════════════════════
//  SESSIONS
// ══════════════════════════════════════════════════════
// Admin and super admin: the BridgePlay session (name + PIN) is enough, the rules know the club's admin.
// A table: /tsess/{this device's hidden account} = {club, code}; the rules accept it only with a right code.
async function startSession(r, club, code){
  const token=await authToken(); const uid=window._authUid;
  if(!token||!uid) throw new Error('No connection to the database');
  // the admin types their own BridgePlay PIN: the database accepts the session only with the right one
  if(r==='superadmin'){
    // his BridgePlay name (the PIN saved on this device) and the super admin password; the first time it is made
    const pw=String(code||'');
    if(!isSuper()||pw.length<6||!(await window.bridgeSession())) return false;
    const h=await superHash(pw);
    const made=await fetch(FB_BASE+'/superpw.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({h})});
    if(made.ok) toast('🔑 Super admin password set');
    const res=await fetch(FB_BASE+'/ssess/'+uid+'.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({h})});
    return res.ok;
  }
  if(r==='admin'){
    const c=String(code||'').trim();
    if(isClubAdmin()&&/^\d{4}$/.test(c)&&await window.bridgeSession(c)) return true;
    if(!c) return false;
    const res=await fetch(FB_BASE+'/csess/'+uid+'.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({club:String(club),pw:c})});
    if(res.ok) return true;
    if(res.status!==401) throw new Error('Firebase error '+res.status);
    return false;
  }
  if(r==='table'){
    const c=String(code||'').trim();
    if(!/^\d{4}$/.test(c)) return false;
    const res=await fetch(FB_BASE+'/tsess/'+uid+'.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({club:String(club),code:c})});
    if(res.ok) return true;
    if(res.status!==401) throw new Error('Firebase error '+res.status);
    return false;
  }
  return false;
}
async function endSession(){
  try{ const token=await authToken(); const uid=window._authUid; if(token&&uid){ for(const p of ['tsess','csess','ssess']) await fetch(FB_BASE+'/'+p+'/'+uid+'.json?auth='+token,{method:'DELETE'}); } }catch(e){}
}

// the tables' code prefix (2 digits): table N signs in with prefix + N (00 → 0001, 0002 …)
// each table's own 4-digit code for this tournament (code → table number); kept while the number of tables is the same
async function getTableCodes(){ try{ const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/tcodes.json'),{cache:'no-store'}); return r.ok?(await r.json()||{}):{}; }catch(e){ return {}; } }
async function makeTableCodes(n,fresh){
  const old=await getTableCodes();
  if(!fresh&&Object.keys(old).length===n) return old;
  const codes={}, used=new Set(); const rnd=new Uint32Array(1);
  for(let t=1;t<=n;t++){ let c; do{ crypto.getRandomValues(rnd); c=String(1000+rnd[0]%9000); }while(used.has(c)); used.add(c); codes[c]=t; }
  const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/tcodes.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(codes)});
  if(!r.ok) throw new Error('Firebase '+r.status);
  return codes;
}
async function getTablePrefix(){
  try{ const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/tprefix.json'),{cache:'no-store'}); return r.ok?(await r.json()||'00'):'00'; }catch(e){ return '00'; }
}
async function saveTablePrefix(p){
  if(!/^\d{2}$/.test(p)) throw new Error('Two digits, e.g. 00');
  const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/tprefix.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});
  if(!r.ok) throw new Error('Firebase write failed: '+r.status);
}

// ══════════════════════════════════════════════════════
//  SUPER ADMIN — club-independent, manages /clubs/*
// ══════════════════════════════════════════════════════
async function fbAuthToken(){ return authToken(); }

// Lists all clubs: shallow key fetch, then one info fetch per club.
async function saListClubs(){
  const token = await fbAuthToken();
  const shallowUrl = FB_BASE+'/clubs.json?shallow=true'+(token?'&auth='+token:'');
  const r = await fetch(shallowUrl,{cache:'no-store'});
  if(!r.ok) return [];
  const keys = await r.json();
  if(!keys) return [];
  const ids = Object.keys(keys);
  const infos = await Promise.all(ids.map(async id=>{
    try{
      const url = FB_BASE+'/clubs/'+id+'/info.json'+(token?'?auth='+token:'');
      const rr = await fetch(url,{cache:'no-store'});
      const v = rr.ok ? await rr.json() : null;
      return {id, name:cleanData((v&&v.name)||id), owner:cleanData((v&&(v.ownerName||v.owner))||''), ownerKey:(v&&v.owner)||'', created:(v&&v.created)||null, active:(v&&v.active!==false), fed:(v&&v.fed)||'nbf', nt:!!(v&&v.nt)};
    }catch(e){ return {id, name:id, created:null, active:true}; }
  }));
  return infos.sort((a,b)=>(a.name||'').localeCompare(b.name||''));
}

async function saSetClubActive(id, active){
  const token = await fbAuthToken();
  const q = token?'?auth='+token:'';
  const r = await fetch(FB_BASE+'/clubs/'+id+'/info/active.json'+q,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(active)});
  if(!r.ok) throw new Error('Firebase write failed: '+r.status);
  try{ await fetch(FB_BASE+'/clubList/'+id+'/a.json'+q,{method:'PUT',body:JSON.stringify(active)}); }catch(e){}
}

// the administrator's 🧪 Test BridgeScore button on this club's card in BridgePlay: hidden (nt) or shown
async function saSetClubTest(id, hide){
  const token = await fbAuthToken();
  const q = token?'?auth='+token:'';
  const r = await fetch(FB_BASE+'/clubs/'+id+'/info/nt.json'+q,{method:hide?'PUT':'DELETE',headers:{'Content-Type':'application/json'},body:hide?'true':undefined});
  if(!r.ok) throw new Error('Firebase write failed: '+r.status);
  const r2 = await fetch(FB_BASE+'/clubList/'+id+'/nt.json'+q,{method:hide?'PUT':'DELETE',body:hide?'1':undefined});
  if(!r2.ok) throw new Error('Firebase write failed: '+r2.status);
}

async function saRenameClub(id, name, ownerKey){
  const token = await fbAuthToken();
  const q = token?'?auth='+token:'';
  const r = await fetch(FB_BASE+'/clubs/'+id+'/info/name.json'+q,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(name)});
  if(!r.ok) throw new Error('Firebase write failed: '+r.status);
  try{ await fetch(FB_BASE+'/clubList/'+id+'/n.json'+q,{method:'PUT',body:JSON.stringify(name)}); }catch(e){}
  if(ownerKey) try{ await fetch(FB_BASE+'/owners/'+encodeURIComponent(ownerKey)+'/'+id+'.json'+q,{method:'PUT',body:JSON.stringify(name)}); }catch(e){}
  // a tournament running now: the players' list of running tournaments shows the club's new name
  try{ const lr=await fetch(FB_BASE+'/live/'+id+'/c.json'+q,{cache:'no-store'}); if(lr.ok&&(await lr.json())!==null) await fetch(FB_BASE+'/live/'+id+'/c.json'+q,{method:'PUT',body:JSON.stringify(name)}); }catch(e){}
}

async function saDeleteClub(id, ownerKey){
  const token = await fbAuthToken();
  const q = token?'?auth='+token:'';
  const r = await fetch(FB_BASE+'/clubs/'+id+'.json'+q,{method:'DELETE'});
  if(!r.ok) throw new Error('Firebase delete failed: '+r.status);
  if(ownerKey) try{ await fetch(FB_BASE+'/owners/'+encodeURIComponent(ownerKey)+'/'+id+'.json'+q,{method:'DELETE'}); }catch(e){}
  try{ await fetch(FB_BASE+'/clubList/'+id+'.json'+q,{method:'DELETE'}); }catch(e){}
  try{ await fetch(FB_BASE+'/live/'+id+'.json'+q,{method:'DELETE'}); }catch(e){}   // its running tournament's entry too
}

// ══════════════════════════════════════════════════════
//  AUTH
// ══════════════════════════════════════════════════════
let role='admin';

window.selRole=function(r){
  role=r;
  document.getElementById('loginErr').textContent='';
  const inp=document.getElementById('pwInput'); inp.value='';
  // a table types its 4-digit code; the admin and the super admin their own BridgePlay PIN; the screen nothing
  document.getElementById('pwWrap').style.display=r==='screen'?'none':'block';
  const pin=false;   // the TD (the club's owner too): the club's password, once on this device
  inp.type=r==='table'?'text':'password';
  inp.placeholder=r==='table'?(window._bgWantTable?'Your table\'s code (4 digits)':'Table code (4 digits)'):r==='superadmin'||(r==='admin'&&bgTestOn())?'🧪 Super admin password (at least 6)':pin?'Your BridgePlay PIN':'Club password'; inp.inputMode=r==='superadmin'?'text':'numeric'; inp.maxLength=r==='table'||pin?4:40;
  // the TD's password: the keyboard comes up at once (the user, 2026-12-16), no tap on the box first
  if(r!=='table'&&r!=='screen'){ inp.autofocus=true; [60,400,1200].forEach(ms=>setTimeout(()=>{ const ls=document.getElementById('loginScreen'); if(role===r&&ls&&ls.style.display!=='none'&&document.activeElement!==inp){ try{ inp.focus({preventScroll:true}); inp.click(); }catch(e){} } },ms)); }
  const sw=document.getElementById('roleSwitch'); if(sw){ sw.style.display=r==='table'?'':'none'; sw.textContent=r==='admin'?'🃏 Table':'🧑‍⚖️ TD'; }   // the admin's sign-in has no Table switch (the tables open from BridgePlay)
};
window.switchAdminRole=()=>selRole(role==='admin'?'table':'admin');
selRole('table');

// Entered from the club gate — Super Admin doesn't need a resolved club.
window.enterSuperAdminLogin=function(){
  const cl=document.getElementById('clubLinks'); if(cl) cl.style.display='none';
  document.getElementById('clubGate').style.display='none';
  document.getElementById('loginForm').style.display='block';
  document.getElementById('backToClubGate').style.display='block';
  document.getElementById('loginSub').textContent='Super Admin';
  selRole('superadmin');
};
window.backToClubGate=function(){
  const cl=document.getElementById('clubLinks'); if(cl) cl.style.display='flex';
  document.getElementById('loginForm').style.display='none';
  document.getElementById('backToClubGate').style.display='none';
  document.getElementById('loginSub').textContent=CLUB_NAME||'Tournament Control System';
  renderClubGate();
  selRole('table');
};
// "Change club": forget the remembered club (this device and the address bar) and go back to the club gate

// the super admin's panel (after his password, or straight away while this device's super admin session still holds)
function showSuperPanel(){
  document.getElementById('clubGate').style.display='none';
  document.getElementById('loginScreen').style.display='none';
  document.getElementById('app').style.display='flex';
  document.getElementById('topbarRole').textContent='Super Admin';
  const clubBadge=document.getElementById('topbarClub'); if(clubBadge) clubBadge.style.display='none';
  document.getElementById('topbarRound').style.display='none';
  role='superadmin';
  renderSuperAdminPanel();
}
window.doLogin=async function(){
  const err=document.getElementById('loginErr');err.textContent='';
  const pw=document.getElementById('pwInput').value;
  const loginBtn=document.querySelector('.btn-primary');

  // Super Admin — club-independent
  if(role==='superadmin'){
    if(loginBtn){loginBtn.disabled=true;loginBtn.textContent='Checking...';}
    let ok=false;
    try{ ok = await startSession('superadmin', null, pw); }
    catch(e){ if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';} err.textContent='❌ '+e.message; return; }
    if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';}
    if(!ok){ err.textContent=!isSuper()?'❌ Only the super admin can sign in here':String(pw).length<6?'❌ At least 6 characters':'❌ Wrong password'; return; }
    showSuperPanel();
    return;
  }

  // Admin/Table/Screen all require a resolved club
  if(!CLUB_ID){ err.textContent='❌ No club selected'; return; }

  // Screen role — no password needed
  if(role==='screen'){
    document.getElementById('loginScreen').style.display='none';
    document.getElementById('app').style.display='flex';
    // the screen: no sign-in tools (online, language, theme, logout) — its badge says it is live
    document.body.classList.add('screen-role'); document.getElementById('topbarRole').style.display='none';
    // the Live badge goes up to BridgePlay's own bar, beside Clubs
    try{ window.parent.postMessage({bpLive:window.i18nText?i18nText('Live'):'Live'},'*'); }catch(e){}
    await preloadCache();
    refreshTopbar();renderPanel();
    DB.subscribe('state',(val)=>{_cache['state']=val;refreshTopbar();renderScreenPanel();});
    DB.subscribe('boards',(val)=>{_cache['boards']=val;renderScreenPanel();});
    DB.subscribe('pairs',(val)=>{_cache['pairs']=val;renderScreenPanel();});
    return;
  }

  // Check password
  if(loginBtn){loginBtn.disabled=true;loginBtn.textContent='Checking...';}
  let ok=false;
  // the test tournament (bm/test): only the super admin writes there, with the super admin password
  const tstAdm=role==='admin'&&bgTestOn();
  if(tstAdm){ try{ ok=await startSession('superadmin', CLUB_ID, pw); }catch(e){ ok=false; } if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';}
    if(!ok){ err.textContent=String(pw).length<6?'❌ At least 6 characters':'❌ Wrong password'; return; } }
  const testT=role==='table'&&bgTestOn()&&isSuper()&&window._bgTestTable;   // the super admin at a test table: no code
  if(!tstAdm) try{ ok = testT ? true : (role==='admin'&&window._quickTeam&&me())||(role==='admin'&&window._ownerAuto&&isClubAdmin()&&me())||(role==='table'&&window._quickSeat&&me()) ? !!(await window.bridgeSession()) : await startSession(role, CLUB_ID, pw); }   // a quick team match: the BridgePlay session is enough for the rules
  catch(e){ if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';} err.textContent='❌ '+e.message; return; }
  if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';}
  // the TD signed in with the club's password (not the quick team match's no-password way): the club's TD, full panel
  if(ok&&role==='admin'&&!window._quickTeam) window._tdPw=true;
  if(!ok){err.textContent=role==='table'?'❌ Wrong table code':isClubAdmin()&&/^\d{4}$/.test(String(pw).trim())?'❌ Wrong PIN':'❌ Wrong password';return;}
  // the code says which table this is: prefix + table number (0003 = table 3)
  document.body.classList.toggle('bg-device',role==='table');   // a table: the BridgeScore look from here on
  if(role==='table'&&window._quickSeat){ window.bmCodeTable=window._quickSeat; window._bgCode='Q'+window._quickSeat; window.bmCodePrefix=window.bmCodePrefix||'00'; window._bgWantTable=null; window._quickSeat=null; }   // its seat is kept as Q<table>: the phone comes back to it
  else if(role==='table'&&testT){ window.bmCodeTable=testT; window._bgTestTable=null; try{ sessionStorage.setItem('bgTestMine:'+CLUB_ID,String(testT)); }catch(e){} }
  else if(role==='table'){
    const c=String(pw).trim(); window.bmCodePrefix=c.slice(0,2); window._bgCode=c;   // for Change table
    // the table's number: from its own code (the tables' codes), or prefix + number (a club without codes yet)
    let t=null; try{ const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/tcodes/'+c+'.json'),{cache:'no-store'}); t=r.ok?await r.json():null; }catch(e){}
    window.bmCodeTable=+t||parseInt(c.slice(2),10)||null;
    // a player who chose a table: the code must be that table's
    if(window._bgWantTable&&+t&&+t!==window._bgWantTable){ err.textContent='❌ This is not the code of the table you chose'; await endSession(); return; }
    window._bgWantTable=null;
  }

  // Preload all data from Firebase
  if(loginBtn){loginBtn.disabled=true;loginBtn.textContent='Loading...';}
  await preloadCache();
  if(loginBtn){loginBtn.disabled=false;loginBtn.textContent='Login';}

  // Enter app
  document.getElementById('loginScreen').style.display='none';
  document.getElementById('app').style.display='flex';
  document.getElementById('topbarRole').textContent=role==='admin'?'TD'+(tdName()?' · '+tdName():''):'Table';

  if(role==='admin'){
    if(window._quickTeam){ window._quickTeam=false; const s0=getState();
      // a member (not the club's admin): only while no other tournament is being played (one set up but never started is replaced)
      if(!isClubAdmin()&&s0.status==='running'&&!s0._quickTeam){ toast('⚠️ '+i18nText('Another tournament is being played at this club now.')); setTimeout(()=>location.replace(location.pathname+'?club='+encodeURIComponent(CLUB_ID)),1800); return; }
      // Social Bridge (2026-12-05): no questions — set up and started at once (10 tables, 24 boards), straight to the table numbers;
      // one already being played: its table numbers
      if(window._quickKind==='social'){ refreshTopbar(); if(s0.status==='running'&&s0._quickTeam){ window._quickMade=true; await quickEntry(); return; }
        try{ await quickSocialGo(); }catch(e){ toast('❌ '+(e&&e.message||e)); } return; }
      if(s0.status!=='running'){ try{ await quickTeamMatch(); window._quickMade=true;
        // set up and started: straight to the club's tables (table numbers and TD), not the TD panel — drawn here, without
        // loading the page again (a new load could miss the tournament for a moment and show the table code box)
        await quickEntry(); return; }catch(e){ toast('❌ '+(e&&e.message||e)); } } }
    const st=getState();
    if(st&&st.status==='running'&&!new URLSearchParams(location.search).get('ot')&&!window._quickMade){
      refreshTopbar();
      document.getElementById('panelContent').innerHTML=`
        <div style="max-width:420px;margin:40px auto;padding:0 14px;">
          <div class="card" style="text-align:center;border-color:var(--gold);">
            <div style="font-size:2rem;margin-bottom:10px;">⚠️</div>
            <div style="font-size:1rem;font-weight:700;color:var(--gold);margin-bottom:6px;">Saved tournament found</div>
            <div style="font-size:0.82rem;color:var(--text2);margin-bottom:18px;">${st.name}</div>
            <div style="display:flex;gap:8px;">
              <button class="btn btn-green btn-full" onclick="sessionContinue()">&#x25b6; Continue</button>
              <button class="btn btn-red btn-full" onclick="sessionNew()">&#x2795; New Tournament</button>
            </div>
          </div>
        </div>`;
      DB.subscribe('state',()=>{refreshTopbar();});
      DB.subscribe('approvals',()=>{if(adminTab==='setup')renderAdminTab();});
      tdCallsWatch();
      return;
    }
  }

  refreshTopbar();renderPanel();
  // signed in again on this page (a phone changing tables): the updates already arrive, the callbacks read role and table
  if(window._bgSubscribed) return;
  window._bgSubscribed=true;
  DB.subscribe('state',(val)=>{
    _cache['state']=val;
    refreshTopbar();
    if(role==='screen') renderScreenPanel();
    // a table showing its round's end keeps it when the next round starts: its players press OK first
    else if(role==='table' && bmTableNo){ if(!(window._bgEndOf&&val&&val.currentRound>window._bgEndOf)) renderTableDetail(bmTableNo); }
    else if(role==='table') renderTablePanel();   // the tournament has started: this table opens
    else if(role==='admin') {
      if(adminTab==='setup'&&!setupBusy()) { const c=document.getElementById('adminContent'); if(c)c.innerHTML=renderSetup(); }
      checkRoundComplete();
    }
  });
  DB.subscribe('pairs',()=>{ if(role==='admin'&&(adminTab==='players'||adminTab==='tables'))renderAdminTab(); });
  DB.subscribe('boards',(val)=>{
    _cache['boards']=val;
    if(role==='admin') { if(adminTab==='setup'||adminTab==='tables'||adminTab==='boards')renderAdminTab(); checkRoundComplete(); }
    if(role==='screen') renderScreenPanel();
  });
  DB.subscribe('approvals',()=>{
    if(role==='admin'&&adminTab==='setup') renderAdminTab();
    if(role==='table'&&bmTableNo) bmPollApprovals(bmTableNo);
  });
  DB.subscribe('tableLocks',()=>{ _cache['tableLocks']=null; DB.get('tableLocks'); });
  // a table taken off by the director (after this device sat down there): this device leaves it
  DB.subscribe('kicks',v=>{ if(role!=='table'||!bmTableNo||!v) return; const at=v[bmRndOf(bmTableNo)+'_'+bmTableNo]; if(at&&window._bgSatAt&&at>window._bgSatAt) bgKicked(); });
  DB.subscribe('playerdb',()=>{}); // keeps _cache fresh for autocomplete
  if(role==='admin') tdCallsWatch();
};
window.sessionContinue=function(){renderAdminPanel();};
window.sessionNew=async function(){
  if(!await confirmDialog('This will delete the current tournament. Are you sure?',{title:'New Tournament'}))return;
  Promise.all(['state','pairs','boards','movements','logs','approvals','hands','dd','tableLocks','kicks','tdcalls'].map(k=>DB.del(k))).then(()=>renderAdminPanel());
};
window.doLogout=function(){
  if(role==='table'&&bmTableNo){
    const st=getState();
    if(st&&st.status==='finished'){
      showTableFinalResults(bmTableNo);
      return; // real logout happens from the "Log Out" button on that screen
    }
  }
  performLogout();
};
window.showTableFinalResults=function(tableNo){
  if(role!=='admin'&&typeof tpHere==='function'&&tpHere()){ tpGo(); return; }
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
  const s=getState();
  // the other tables may still be playing: the results show when the director finishes the tournament
  if(s.status!=='finished'&&role!=='admin'){
    document.getElementById('panelContent').innerHTML=`
      <div class="bm-device" style="max-width:400px;">
        <div class="round-over-screen">
          <div class="ro-badge">🏁</div>
          <div class="ro-title">Table ${tableNo} has finished</div>
          <div class="ro-sub">The results appear here when the director finishes the tournament.</div>
        </div>
        <button class="btn btn-gold btn-full" style="margin-top:14px;" onclick="performLogout()">← Log Out</button>
      </div>`;
    bmPollInterval=setInterval(()=>{ if(getState().status==='finished'){ clearInterval(bmPollInterval); bmPollInterval=null; showTableFinalResults(tableNo); } },3000);
    return;
  }
  const pairMP=calcMP();
  const pairs=getPairs();
  const rows=Object.keys(pairs).filter(id=>!pairs[id].isPhantom).map(id=>{
    const d=pairMP[id]||{mp:0,top:0,imp:0};
    return{id,name:pairs[id].name||id,pct:d.top>0?(d.mp/d.top*100):0,imp:d.imp||0};
  }).sort((a,b)=>scoringShows().byImp?b.imp-a.imp:b.pct-a.pct);
  const sh=scoringShows();
  const rowsHTML=rows.map((r,i)=>`
    <div style="display:flex;justify-content:space-between;padding:7px 10px;border-bottom:1px solid var(--border);font-size:0.8rem;${i===0?'background:var(--golddim);':''}">
      <span>${i===0?'🥇':i===1?'🥈':i===2?'🥉':(i+1)+'.'} ${r.name}</span>
      <span style="font-weight:700;color:var(--gold);">${sh.mp?r.pct.toFixed(1)+'%':''}${sh.mp&&sh.imp?' · ':''}${sh.imp?fmtImp(r.imp)+' IMP':''}</span>
    </div>`).join('');
  document.getElementById('panelContent').innerHTML=`
    <div class="bm-device" style="max-width:400px;">
      <div class="round-over-screen">
        <div class="ro-badge">🏁</div>
        <div class="ro-title">${s.name||'Tournament'} — Final Results</div>
        <div class="ro-sub">Table ${tableNo}</div>
      </div>
      <div style="max-height:340px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--radius-sm);margin:14px 0;">
        ${rowsHTML||'<div style="padding:14px;text-align:center;color:var(--text3);font-size:0.8rem;">No results yet</div>'}
      </div>
      <button class="btn btn-green btn-full" style="margin-bottom:8px;" onclick="ccResultsPage()">📄 Results page</button>
      <button class="btn btn-gold btn-full" onclick="performLogout()">← Log Out</button>
    </div>`;
};
window.performLogout=async function(){
  if(role==='table'&&typeof tpHere==='function'&&tpHere()){ tpGo(); return; }
  document.body.classList.remove('bg-device');
  if(role==='table'){ try{ await unlockAllMyTables(); }catch(e){} }
  if(role==='admin'){
    const st=getState();
    if(st&&st.status==='running'){
      const wantsExport=await confirmDialog(
        'You are about to leave the Admin screen while the tournament is still running.',
        {title:'Export backup first?', confirmLabel:'Export Backup', cancelLabel:'Just Log Out', danger:false});
      if(wantsExport)adminExport();
    }
  }
  finishLogoutUI();
};
function finishLogoutUI(){
  // inside BridgePlay: back to its Clubs window (the club is chosen there; no sign-in form is left behind)
  try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ document.getElementById('app').style.display='none'; setTimeout(()=>{ Promise.resolve(endSession()).finally(()=>{ try{ P.setTimeout(()=>{ P.closeClubs(); if(typeof P.showClubs==='function') P.showClubs(); },0); }catch(e){} }); },800); return; } }catch(e){}
  setTimeout(endSession, 1500);   // this device may no longer change anything (after the last writes have gone out)
  document.getElementById('app').style.display='none';
  document.getElementById('loginScreen').style.display='flex';
  document.getElementById('topbarRound').style.display='none';
  if(role==='superadmin'){
    // Super Admin logs back out to the club gate (or straight to login form if a club is already resolved)
    if(CLUB_ID){
      document.getElementById('clubGate').style.display='none';
      document.getElementById('loginForm').style.display='block';
      { const cl=document.getElementById('clubLinks'); if(cl) cl.style.display='flex'; }
      document.getElementById('backToClubGate').style.display='none';
      document.getElementById('loginSub').textContent=CLUB_NAME||'Tournament Control System';
    } else {
      document.getElementById('loginForm').style.display='none';
      { const cl=document.getElementById('clubLinks'); if(cl) cl.style.display='flex'; }
      document.getElementById('backToClubGate').style.display='none';
      document.getElementById('loginSub').textContent='Tournament Control System';
      document.getElementById('clubGate').style.display='block';
    }
  }
  selRole('admin');
  if(bmPollInterval){clearInterval(bmPollInterval);bmPollInterval=null;}
}
function refreshTopbar(){
  const s=getState();const el=document.getElementById('topbarRound');
  if(s.currentRound>0){
    el.style.display='inline-flex';
    el.textContent='Round '+s.currentRound+'/'+s.roundCount+(s.name?' · '+s.name:'');
  } else el.style.display='none';
  // the admin's Screen button, next to the club's name: the results screen of this tournament (a test one too)
  const sc=document.getElementById('topbarScreen');
  if(sc){ const on=role==='admin'&&!!CLUB_ID&&['setup','running','finished'].includes(s.status)&&s.tableCount>0; sc.style.display=on?'':'none'; if(on) sc.href=location.origin+location.pathname+'?club='+encodeURIComponent(CLUB_ID)+'&role=screen'+(bgTestOn()?'&test=1':''); }
  const lb=document.getElementById('topbarLink'); if(lb) lb.style.display=role==='admin'&&!!CLUB_ID&&s.status==='running'&&!bgTestOn()?'':'none';
  // a table's device bar: the club and the tournament, the table and the round
  const bar=document.getElementById('bmDevBar');
  const MV={mitchell:'Mitchell',howell:'Howell',barometer:'Barometer',swiss:'Swiss',social:'Social Bridge',team:'Team match'}, mvn=s.movement&&MV[s.movement]?(window.i18nText?i18nText(MV[s.movement]):MV[s.movement]):'';
  if(bar) bar.innerHTML=`${typeof tpHere==='function'&&tpHere()&&role==='table'?`<span class="td tp-no">${bmTableNo||tpHere().t}</span>`:`<button type="button" class="td bg-toclub bm3-brand" onclick="bgToClubs()" title="${window.i18nText?i18nText('Clubs'):'Clubs'}"><i data-i18n-ignore>Bridge</i><b data-i18n-ignore>Score</b></button>`}<div class="ev"><b>${cleanData(CLUB_NAME||'')}${s.name?' · '+cleanData(s.name):mvn?' · '+mvn:''}</b>${bmTableNo?'Table '+bmTableNo:''}${bmTableNo&&s.currentRound?' – ':''}${s.currentRound?'Round '+(bmTableNo&&typeof bmRndOf==='function'?bmRndOf(bmTableNo):s.currentRound):''}</div>${typeof bmBarBtns==='function'?bmBarBtns():''}`;
}

// ══════════════════════════════════════════════════════
//  TOAST & MODAL
// ══════════════════════════════════════════════════════
function toast(msg,dur=2500){
  const m=String(msg), w=m.match(/^(❌|⚠️?)\s*([\s\S]*)$/);
  if(w&&!document.querySelector('#modalBg.open')){   // a warning: a pop-up in the middle of the page
    const L=v=>window.i18nText?i18nText(v):v, esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    openModal('⚠️ '+L('Warning'),`<div style="font-size:1rem;line-height:1.5;">${esc(w[2]?L(w[2]):'')}</div>`,`<button class="btn btn-gold" onclick="closeModal()">${L('OK')}</button>`);
    return;
  }
  const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),dur);
}
function openModal(title,body,actions=''){
  document.getElementById('modalTitle').textContent=title;
  document.getElementById('modalBody').innerHTML=body;
  document.getElementById('modalActions').innerHTML=actions;
  document.getElementById('modalBox').classList.remove('tdc-full','mem-modal');
  document.getElementById('modalBg').classList.add('open');
}
window.closeModal=function(){document.getElementById('modalBg').classList.remove('open');};

// In-page replacement for native confirm() — returns a Promise<boolean>,
// styled consistently with the rest of the app instead of a browser popup.
function confirmDialog(message, opts={}){
  return new Promise(resolve=>{
    const danger=opts.danger!==false;
    const confirmLabel=opts.confirmLabel||'Confirm';
    const cancelLabel=opts.cancelLabel||'Cancel';
    const safeMsg=String(message).replace(/\n/g,'<br>');
    openModal(opts.title||'Please Confirm',
      `<div style="font-size:0.85rem;color:var(--text2);line-height:1.5;">${safeMsg}</div>`,
      `<button class="btn btn-ghost" onclick="__confirmDialogResolve(false)">${cancelLabel}</button>
       <button class="btn ${danger?'btn-red':'btn-gold'}" onclick="__confirmDialogResolve(true)">${confirmLabel}</button>`);
    window.__confirmDialogResolve=(val)=>{ closeModal(); resolve(val); delete window.__confirmDialogResolve; };
  });
}

// ══════════════════════════════════════════════════════
//  PANEL ROUTER
// ══════════════════════════════════════════════════════
window.renderPanel=function(){
  const c=document.getElementById('panelContent');
  c.innerHTML='';c.className='panel-anim';void c.offsetWidth;
  if(role==='superadmin')renderSuperAdminPanel();
  else if(role==='table')renderTablePanel();
  else if(role==='screen')renderScreenPanel();
  else renderAdminPanel();
};

// ══════════════════════════════════════════════════════
