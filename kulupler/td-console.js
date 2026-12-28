// ══════════════════════════════════════════════════════
//  THE TD'S BRIDGESCORE: the whole tournament run from the same green screen as the tables
//  (set up with keys, start, the tables as tiles, each table's boards, names and corrections, the next round, the end)
//  The full admin panel stays one tap away (🖥).
// ══════════════════════════════════════════════════════
(function(){
const L=v=>window.i18nText?i18nText(v):v;
const TDC={v:'home',w:null,t:null,r:null};
window.TDC=TDC;
// on by default on a phone; the choice is kept on this device
window.tdcOn=()=>true;
window.tdcSet=on=>{ try{ localStorage.setItem('bg_tdc2',on?'1':'0'); }catch(e){} TDC.v='home'; TDC.w=null; TDC.arc=null; renderAdminPanel(); };

// the full panel and its tabs come only when chosen; the TD's screen is drawn again when the tournament changes
const _rap=window.renderAdminPanel||renderAdminPanel;
renderAdminPanel=window.renderAdminPanel=function(){
  if(role==='admin'&&tdcOn()){ if(typeof setupOnline!=='undefined'&&setupOnline){ setupOnline=false; window._tdcOnline=1; TDC.w=null; if(typeof tdcInitW==='function'){ tdcInitW(); TDC.v='home'; } } return tdcDraw(); }
  _rap();
  const tabs=document.querySelector('.admin-tabs');
  if(tabs&&!document.getElementById('tdcBack')){ const b=document.createElement('button'); b.id='tdcBack'; b.className='admin-tab'; b.textContent='📱 BridgeScore'; b.onclick=()=>tdcSet(true); tabs.prepend(b); }
};
const _rat=window.renderAdminTab||renderAdminTab;
renderAdminTab=window.renderAdminTab=function(){
  if(role==='admin'&&tdcOn()&&!document.getElementById('adminContent')){ tdcLive(); return; }
  // a section chosen from the TD menu: drawn again as that section (never the old panel's setup form under the menu)
  if(role==='admin'&&tdcOn()&&TDC.tab){ const ae=document.activeElement, c=document.getElementById('adminContent'); if(ae&&c&&c.contains(ae)&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return; tdcFill(false); return; }
  _rat();
};
const _tcs=window.tdCallsShow;
if(_tcs) window.tdCallsShow=function(v){ _tcs(v); tdcLive(); };
// drawn again by itself only where nothing is being typed or chosen
function tdcLive(){ if(role!=='admin'||!tdcOn()||!document.querySelector('.tdc')) return; if(document.getElementById('modalBg')?.classList.contains('open')) return; { const ae=document.activeElement, t=document.querySelector('.tdc'); if(ae&&t&&t.contains(ae)&&/^(INPUT|SELECT|TEXTAREA)$/.test(ae.tagName)) return; } if(['run','table','home','arc'].includes(TDC.v)) tdcDraw(); }

const num=x=>(x||'').replace(/[^0-9]/g,'')||'?';
const MOVS=[['mitchell','Mitchell','NS fixed, EW moves'],['howell','Howell','All pairs move'],['barometer','Barometer','Every table the same boards'],['swiss','Swiss','Pairings by the standings'],['social','Social Bridge','Pairs stay; any free board'],['team','Team match','Two teams, the same boards at two tables, IMP']];
// a member running a quick team match (not the club's admin): the tables, the score and Finish only — no club settings,
// no menu, no new tournament, no old tournaments
const qtMember=()=>role==='admin'&&!window._tdPw&&!!getState()._quickTeam&&typeof isClubAdmin==='function'&&!isClubAdmin();
// 🧪 the administrator's test BridgeScore (BridgePlay → club → 🧪 Test BridgeScore): its own tournament (bm/test), the club's real one
// and its players untouched; the tables: this phone sits at one (the BridgeScore as at a real table), the robots play the others
function tdcTestBar(){ if(typeof bgTestOn!=='function'||!bgTestOn()) return '';
  const s=getState(), run=s.status==='running'&&s.tableCount>0;
  return `<div class="tdc-test"><b>🧪 ${L('Test BridgeScore')}</b><small>${L('Only you see it: the club\'s real tournament is not touched. Set up a tournament, then sit at a table; the robots play the other tables.')}</small>`
    +(run?`<div class="tdc-testt">${Array.from({length:s.tableCount},(_,i)=>`<button class="btn" onclick="tdcSit(${i+1})">🪑 ${L('Table')} ${i+1}</button>`).join('')}</div>`:'')
    +(s.status?`<button class="btn tdc-red" onclick="bgTestDelete()">🗑 ${L('Delete the test tournament')}</button>`:'')+`</div>`; }
function frame(title,body,actions,sub){
  const s=getState(), td=typeof tdName==='function'?tdName():'';
  document.getElementById('panelContent').innerHTML=`<div class="bm3 bm3w tdc"><div class="bm3-screen">
    <div class="bm3-bar">${qtMember()?'<span class="td tdbtn">🧑‍⚖️ TD</span>':`<button class="td tdbtn" onclick="tdcClub()" title="${L('Club settings')}">🧑‍⚖️ TD ⚙️</button>`}<div class="ev"><b>${cleanData(CLUB_NAME||'')}${td?' · '+cleanData(td):''}</b>${cleanData(title||'')}</div><span class="td" style="visibility:hidden" aria-hidden="true">🧑‍⚖️ TD ⚙️</span></div>
    ${sub||''}
    <div class="bm3-body">${tdcTestBar()}${typeof tpHere==='function'&&tpHere()?`<div class="bsm-me" id="bsmMe"><span>📌 ${L('This phone')}: BridgeScore ${L('Fixed')} · ${L('Table')} ${tpHere().t}</span><button class="btn" onclick="tdcTpOff()">🚶 ${L('Make it roaming')}</button></div>`:''}${qtMember()||typeof tpStripHtml!=='function'?'':tpStripHtml()}${body}</div>
    <div class="bm3-actions">${actions||''}</div></div></div>`;
  if(TDC.v!=='tab') tdcFill(false);   // the menu's chosen section, drawn into its box
}
window.tdcGo=(v,o)=>{ Object.assign(TDC,{v},o||{}); tdcDraw(); tdcFill(false); };
function tdcDraw(){
  const s=getState();
  if(!window._tdcReady){ window._tdcReady=1; DB.subscribe('ready',()=>tdcLive()); }   // the table phones' signs of life (📱 strip)
  if(qtMember()){
    // the tables taken now (shown 🔒, not offered): fetched again every few seconds while this screen is open
    if(!TDC.lkT) TDC.lkT=setInterval(()=>{ if(!qtMember()||!document.querySelector('.tdc-tiles')||getState().status!=='running') return; const before=JSON.stringify(_cache['tableLocks']||{});
      DB.get('tableLocks').then(()=>{ if(JSON.stringify(_cache['tableLocks']||{})!==before||!TDC.lkDrawn){ TDC.lkDrawn=1; drawRun(); } }).catch(()=>{}); },3000);
    if(s.status==='running'&&s.tableCount>0) return drawRun();   // the tables' progress only: correcting a score is the club TD's
    return frame(L('Team match'),`<div class="bm3-note" style="padding:16px 12px;text-align:center;font-size:1.05rem;">🏁 ${L('Tournament finished')}</div>`,`<button class="btn" onclick="tdcPwLogin()">🔑 ${L('Club password')}</button><button class="btn tdc-red" onclick="doLogout()">🚪 ${L('Log out')}</button>`);
  }
  if(TDC.v==='setup') return drawSetup();
  if(TDC.v==='table'&&TDC.t) return drawTable();
  if(TDC.v==='hist') return drawHist();
  if(TDC.v==='arc'&&getArchives()[TDC.arc]) return drawArc();
  if(TDC.v==='tab') return drawTab();
  if(s.status==='running'&&s.tableCount>0) return drawRun();
  return drawHome();
}
window.tdcDraw=function(){ tdcDraw(); tdcFill(false); };

// ── no tournament (the setup, all on this one screen), one set up, or one finished ──
function drawHome(){ TDC.arc=null;
  const s=getState(), set=s.status==='setup'&&s.roundCount>0, fin=s.status==='finished';
  // no "ready to start" screen (the user, 2026-12-05): a tournament set up but not started opens the New tournament setup (creating it again starts it)
  if(!set||!bgTestOn()){ if(!TDC.w) tdcInitW(); return drawSetup(fin); }
  const mv=(MOVS.find(m=>m[0]===s.movement)||[])[1]||s.movement||'';
  const sum=`<div class="bm3-sum"><div><span>${L('Tournament')}</span><b>${cleanData(s.name||'')}</b></div><div><span>${L('Movement')}</span><b>${L(mv)}</b></div><div><span>${L('Tables')}</span><b>${s.tableCount||'—'}</b></div><div><span>${L('Rounds')}</span><b>${s.roundCount||'—'}</b></div><div><span>${L('Boards')}</span><b>${s.totalBoards||'—'}</b></div></div>`;
  const body=`<div class="bm3-step">⏳ ${L('Ready to start')}</div>${sum}
    ${handsHtml()}${menuHtml()}`;
  frame(L('Ready to start'),body,`<button class="bm3-cancel tdc-red" onclick="tdcResetNow()" title="${L('Delete')}">🗑</button><button class="bm3-cancel" onclick="tdcSetupStart()">↺</button><button class="bm3-ok" onclick="tdcStart()">▶ ${L('Start round 1')}</button>`);   // the tournament set up: deleted from here at once (one question)
}
// the players as on the BridgeScore: each table a card (its pairs); tapped, its four seats round the table
function playersHtml(){
  const s=getState(), r=s.currentRound||1, M=getMovements(), P=getPairs(), n=s.tableCount||0;
  if(!n) return `<div class="bm3-note" style="padding:12px">${L('Create the tournament first')}</div>`;
  const pn=id=>{ const p=P[id]; return p?(p.isPhantom?'👻':cleanData(splitPairName(p.name||'').filter(Boolean).join(' – ')||'—')):'—'; };
  return `<div class="bm3-step">${L('Round')} ${r} · ${L('Tap a table to enter its players')}</div><div class="tdc-plist">${Array.from({length:n},(_,i)=>i+1).map(t=>{ const m=M[r+'_'+t]||{}; return `<button class="tdc-pcard" onclick="tdNames(${t},${r},'admin')"><b>${L('Table')} ${t}</b><span><i>NS ${num(m.ns)}</i>${pn(m.ns)}</span><span><i>EW ${num(m.ew)}</i>${pn(m.ew)}</span></button>`; }).join('')}</div>${byeHtml(r,'bye-line tdc-bye')}`;
}
const MENU=[
  ['Tournament',[['tables','🃏','Tables'],['players','👥','Players'],['boards','📊','Boards']]],
  ['Log',[['log','📋','Log'],['hist','📜','Old tournaments'],['!ext','⬆','Bring in a tournament']]]];
const menuHtml=()=>qtMember()?`<div class="tdc-menu"><button class="btn" onclick="tdcPwLogin()">🔑 ${L('Club password')}</button><button class="btn tdc-red" onclick="doLogout()">🚪 ${L('Log out')}</button></div>`:`<div class="bm3-step">${L('Menu')}</div><div class="tdc-menu"><select class="tdc-sel" onchange="tdcPick(this.value)"><option value="">— ${L('Choose')} —</option>${MENU.flatMap(([g,items])=>items).map(([k,i,n])=>`<option value="${k}"${TDC.tab===k?' selected':''}>${i} ${L(n)}</option>`).join('')}</select><button class="btn tdc-red" onclick="doLogout()">🚪 ${L('Log out')}</button></div>${TDC.tab?`<div id="adminContent" class="tdc-tab"></div>`:''}`;
// the chosen section drawn into its box (the full panel's own content and buttons)
function tdcFill(scroll){ const c=document.getElementById('adminContent'); if(!c||!TDC.tab) return; if(TDC.tab==='players'){ c.innerHTML=playersHtml(); } else if(TDC.tab==='log'){ c.innerHTML=resetHtml()+(typeof renderLog==='function'?renderLog():''); } else { adminTab=TDC.tab; _rat(); } if(scroll) c.scrollIntoView({behavior:'smooth',block:'start'}); }
const ACTS={screen:()=>tdcScreen(),link:()=>bgShowPlayersLink(),results:()=>ccResultsPage(),hands:()=>adminImportHandsOpen(),auto:()=>adminAutoBoardsOpen(),stall:()=>tdcStall(),export:()=>adminExport(),ext:()=>tdcImportOpen(),import:()=>adminImportOpen(),reset:()=>tdcReset()};
window.tdcPick=function(v){
  if(v&&v[0]==='!'){ const sel=document.querySelector('.tdc-menu select'); if(sel) sel.value=TDC.tab||''; (ACTS[v.slice(1)]||(()=>{}))(); return; }
  if(v==='hist'){ TDC.tab=null; tdcGo('hist'); return; }
  if(v==='plist'){ const sel=document.querySelector('.tdc-menu select'); if(sel) sel.value=TDC.tab||''; openPlayerRegistry(); return; }
  TDC.tab=v||null; tdcDraw(); tdcFill(true); };
// Reset deletes the tournament: asked twice
window.tdcReset=function(){ TDC.tab=null; tdcGo('reset'); };
window.tdcResetNow=async function(){ if(!await adminReset(true)) return; TDC.tab=null; const c=document.getElementById('adminContent'); if(c) c.remove(); TDC.v='home'; TDC.w=null; tdcDraw(); };   // deleted: straight to a new tournament's setup
window.tdcResetOld=async function(i){ const a0=getArchives()[i]; if(!a0) return; await adminDeleteArchive(i); tdcDraw(); };
// the hands: before round 1 (on the ready screen) and from the menu
const handsHtml=()=>{ const h=(_cache['hands']||[]).length; return `<div class="bm3-step">${L('Hands')}${h?' · '+h+' '+L('boards'):''}</div><div class="tdc-tools"><button class="btn" onclick="adminImportHandsOpen()">🃏 ${L('Load hand file')}</button></div>`; };
window.tdcStall=function(){ const s=getState(); openModal('⚠️ '+L('Slow table'),`<div class="field"><label>${L('Alarm when a table has entered no score for this many minutes')}</label><input type="number" id="tdcStallMin" min="1" max="90" value="${s.stallAlertMinutes||15}"></div>`,`<button class="btn btn-ghost" onclick="closeModal()">${L('Cancel')}</button><button class="btn btn-gold" onclick="tdcStallOk()">OK</button>`); };
window.tdcStallOk=function(){ const v=parseInt(document.getElementById('tdcStallMin').value); if(!(v>=1&&v<=90)){ toast('❌ 1 – 90'); return; } const s=getState(); s.stallAlertMinutes=v; setState(s); closeModal(); tdcDraw(); };
window.tdcStart=async function(){ await adminStart(); TDC.v='run'; tdcDraw(); };

// ── the setup on one screen: the movement, the players, the boards (and the Swiss rounds), then Create ──
window.tdcInitW=function(){ const s=getState(), teamLink=new URLSearchParams(location.search).get('setup')==='team'&&s.status!=='running';   // from BridgePlay's Team match button
  TDC.w={ta:s._teamAName||'Team A',tb:s._teamBName||'Team B',tpp:+s._teamPairs||2,where:window._tdcOnline?'online':'club',mov:teamLink?'team':window._tdcOnline?'barometer':'howell',players:+s._setupPlayers||16,bpr:s.boardsPerRound&&s.movement!=='social'?s.boardsPerRound:4,soc:s.movement==='social'?+s.totalBoards||24:24,swr:+s._setupSwissRounds||7,sh:s.movement==='swiss'?!!s._shareB:true,tot:Math.min(36,+s._setupMaxBoards||24)}; Object.assign(TDC.w,{om:'now',mn:'',md:'',mt:'14:00',mr:true,msys:''}); TDC.w.tables=Math.max(2,Math.floor(TDC.w.players/4)); TDC.w.half=TDC.w.where!=='online'&&TDC.w.players%4!==0; tdcTbl('tables'); if(TDC.w.mov==='social') socFix(TDC.w); };
window.tdcSetupStart=function(){ tdcInitW(); TDC.v='setup'; tdcDraw(); };
function calc(w){
  if(w.mov==='team'){ const n=+w.tpp||2; return {tables:n,ph:false,pc:n*2,rounds:n,total:n*(+w.bpr||0)}; }   // two teams of n pairs: n tables (two a match), n rounds
  const p=+w.players||0, t0=Math.floor(p/4), ph=p%4!==0, pc=t0*2+(ph?1:0), mT=t0+(ph?1:0);
  // Mitchell: an odd number of pairs adds a table (the phantom); an even number of tables plays one round fewer (skip)
  const tables=w.mov==='mitchell'?mT:t0;
  const rounds=w.mov==='social'?1:w.mov==='mitchell'?(mT%2?mT:mT-1):w.mov==='swiss'?(+w.swr||0):(pc%2?pc:pc-1);
  // the total boards (2026-12-05, at most 32): the movement stops after the rounds they fill
  let r=rounds; if(tdcTot(w)) r=Math.max(1,Math.min(rounds,Math.floor((+w.tot||24)/(+w.bpr||1))));
  const total=w.mov==='social'?(+w.soc||0):r*w.bpr*(w.mov==='swiss'&&w.sh&&w.where!=='online'?Math.max(1,Math.floor(t0/2)):1);   // Swiss with one set: two tables a set
  return {tables,ph,pc,rounds:r,total};
}
const LIM={players:[4,120],tables:[2,30],soc:[1,99],swr:[3,20],tot:[4,36]};
const tdcTot=w=>!['social','team','swiss'].includes(w.mov);
// the total boards to choose from (the user, 2026-12-05: buttons, no − +): whole rounds of the boards per round, at most 32 and the full movement
const tdcMem=w=>w.where==='online'&&w.om==='mem';
const memTot=w=>{ const b=+w.bpr||1, o=[]; for(let r=1;r*b<=32;r++) if(r*b>=8) o.push([r*b,r]); return o.length?o:[[b,1]]; };
// Mitchell (the user, 2026-12-23: more boards): few tables give few rounds, so the boards per round rise too: every whole Mitchell
// (all its rounds) with 1–8 boards a round, and the rounds of the chosen boards per round; up to 36. A button sets both.
const mitOpts=w=>{ const bpr=+w.bpr||1, full=calc(Object.assign({},w,{tot:999})).rounds, m=new Map();
  for(let r=1;r<=full&&r*bpr<=36;r++) if(r*bpr>=8||r===full) m.set(r*bpr,[r*bpr,r,bpr]);
  for(let b=1;b<=8;b++){ const n=full*b; if(n>=8&&n<=36&&!m.has(n)) m.set(n,[n,full,b]); }
  return [...m.values()].sort((a,b)=>a[0]-b[0]); };
window.tdcSetTot=(n,b)=>{ TDC.w.bpr=b; TDC.w.tot=n; drawSetup(); };
const totOpts=w=>{ if(tdcMem(w)) return memTot(w); if(w.mov==='mitchell'&&w.where!=='online') return mitOpts(w); const bpr=+w.bpr||1, full=calc(Object.assign({},w,{tot:999})).rounds, o=[]; for(let r=1;r<=full&&r*bpr<=32;r++) if(r*bpr>=8||r===full) o.push([r*bpr,r]); return o.length?o:[[bpr,1]]; };
// online (from home): whole tables (robots fill the empty seats), so the number of tables is chosen; the players are four a table
const tdcMemAt=w=>{ if(!/^\d{4}-\d\d-\d\d$/.test(w.md||'')||!/^\d\d:\d\d$/.test(w.mt||'')) return 0; const t=new Date(w.md+'T'+w.mt).getTime(); return isNaN(t)?0:t; };
const tdcMemB=w=>{ const o=memTot(w); return (o.find(x=>x[0]===+w.tot)||o.find(x=>x[0]>=24)||o[o.length-1])[0]; };
const tdcTbl=k=>{ const w=TDC.w; if(k==='tables'||k==='half') w.players=(+w.tables||2)*4+(w.half&&w.where!=='online'?2:0); if(k==='mov'&&w.mov==='social') socFix(w); };
// Social Bridge (2026-12-05): no tables or boards asked — set up for 10 tables and 24 boards, cut to those played when it ends
const SOC_NOTE='The number of tables and boards is not fixed: everything is ready for up to 10 tables and 24 boards. When the tournament ends, tables nobody played at and boards nobody played are left out.';
// Swiss with one set of boards (no dealing machine): what the TD is told
const SWS_NOTE='No dealing machine: the tables share the boards two by two; the table that plays a board first shuffles and deals it.';
const SOC_T=10, SOC_B=24, socFix=w=>{ w.tables=SOC_T; w.players=SOC_T*4; w.soc=SOC_B; };
const tdcByTables=w=>true;   // every tournament counts tables (the user, 2026-12-05); at the club a half table (one more pair) may be added
window.tdcSet1=(k,v)=>{ TDC.w[k]=v; tdcTbl(k); drawSetup(); };
window.tdcInc=(k,dv)=>{ const [lo,hi]=LIM[k]; TDC.w[k]=Math.max(lo,Math.min(hi,(+TDC.w[k]||0)+dv)); tdcTbl(k); drawSetup(); };
window.tdcTyped=(k,el)=>{ const v=parseInt(el.value,10); if(v>0){ TDC.w[k]=v; tdcTbl(k); const x=document.getElementById('tdcSum'); if(x) x.outerHTML=sumHtml(); const b=document.getElementById('tdcCreateBtn'); if(b) b.disabled=!!setupErr(); } };
const stepper=(k,quick)=>`<div class="tdc-stepper"><button class="bm3-key" onclick="tdcInc('${k}',-1)">−</button><input type="number" inputmode="numeric" value="${TDC.w[k]}" min="${LIM[k][0]}" max="${LIM[k][1]}" oninput="tdcTyped('${k}',this)" onchange="drawSetupNow()"><button class="bm3-key" onclick="tdcInc('${k}',1)">+</button></div>${quick?`<div class="tdc-quick">${quick.map(n=>`<button class="${+TDC.w[k]===n?'on':''}" onclick="tdcSet1('${k}',${n})">${n}</button>`).join('')}</div>`:''}`;
window.drawSetupNow=()=>drawSetup();
window.tdcSumNow=()=>{ const x=document.getElementById('tdcSum'); if(x) x.outerHTML=sumHtml(); const b=document.getElementById('tdcCreateBtn'); if(b) b.disabled=!!setupErr(); };
function setupErr(){ const w=TDC.w, c=calc(w), p=+w.players||0;
  if(tdcMem(w)){ if(!String(w.mn||'').trim()) return L('Name')+'?'; if(w.mc) return ''; const at=tdcMemAt(w); if(!at) return L('Day')+' / '+L('Time')+'?'; if(at<Date.now()) return L('The start must be in the future'); return ''; }
  if(w.mov==='team') return (+w.tpp>=2&&+w.tpp<=12&&!(+w.tpp%2))?(String(w.ta||'').trim()&&String(w.tb||'').trim()?'':L('Teams')+'?'):L('Team Match: 2, 4, 6 … 12 pairs per team');
  if(p%2) return L('An even number of players: each pair is two players');
  if(w.mov==='social'&&p%4) return L('Social Bridge: full tables only (a half table: choose Howell)');
  if(p<8) return L('At least 8 players');
  if(w.mov==='mitchell'&&c.tables<3) return L('Mitchell needs at least 3 tables: choose Howell');
  if(w.mov==='social'&&!((+w.soc||0)>=1&&(+w.soc)<=99)) return '1 – 99';
  if(w.mov==='swiss'&&!((+w.swr)>=3&&(+w.swr)<=c.pc-1)) return L('Number of rounds')+': 3 – '+Math.max(3,c.pc-1);
  if(w.mov==='swiss'&&w.sh&&w.where!=='online'&&+w.bpr<(c.tables%2?3:2)) return L('Boards per round')+': '+(c.tables%2?3:2)+'+';
  return ''; }
function sumHtml(){ const w=TDC.w, c=calc(w), e=setupErr();
  if(tdcMem(w)) return `<div id="tdcSum" class="tdc-sumline${e?' bad':''}">${e?'⚠️ '+cleanData(e):`👥 <b>${cleanData(w.mn)}</b> · ${w.mc?'🔁 '+L('Always open'):cleanData(new Date(tdcMemAt(w)).toLocaleString([],{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))+(w.mr?' · 🔁':'')} · <b>${tdcMemB(w)}</b> ${L('boards')}`}</div>`;
  if(w.mov==='social'&&!e) return `<div id="tdcSum" class="tdc-sumline">${L('Up to')} <b>${SOC_T}</b> ${L('tables')} · <b>${SOC_B}</b> ${L('boards')}</div>`;
  return `<div id="tdcSum" class="tdc-sumline${e?' bad':''}">${e?'⚠️ '+cleanData(e):`${w.mov==='team'?`<b>${cleanData(w.ta)}</b> – <b>${cleanData(w.tb)}</b> · `:''}<b>${w.mov==='team'?c.tables:(+w.tables||0)+(w.half&&w.where!=='online'?'½':'')}</b> ${L('tables')} · <b>${c.rounds}</b> ${L('rounds')} · ${(()=>{ const per=w.mov==='swiss'&&w.sh&&w.where!=='online'?Math.max(1,Math.floor(c.tables/2))*(+w.bpr||0):0; return per?`<b>${per}</b> ${L('boards a round')}`:`<b>${c.total}</b> ${L('boards')}`; })()}`}</div>`; }
/* the user, 2026-12-12: a tournament started with the wrong number of tables or players is set up again with the right one;
   the names already entered stay with the tables the players sit at now (the scores entered are deleted, after a question) */
window.tdcFixOpen=async function(dn){
  if(dn&&!await confirmDialog(L('The scores already entered are deleted')+' ('+dn+').',{danger:true,title:'⚠️ '+L('Are you sure?'),confirmLabel:L('Yes'),cancelLabel:L('Cancel')})) return;
  tdcInitW(); TDC.fix=1; TDC.v='setup'; tdcDraw();
};
function drawSetup(fin){
  if(!TDC.w) tdcInitW();
  if(TDC.fix&&getState().status!=='running') TDC.fix=0;
  const w=TDC.w, again=!!TDC.fix, fs=getState().status==='finished';   // set up again looks the same as a new one: the menu and Exit, no Back
  const body=`${fs&&!again?`<div class="tdc-finrow">🏁 ${L('Tournament finished')} <button class="btn" onclick="ccResultsPage()">📄 ${L('Results')}</button></div>`:''}
    <div class="bm3-keys k2 tdc-where">${[['club','🏛 '+L('At the club')],['online','🌐 '+L('Online (from home)')]].map(([k,n])=>`<button class="bm3-key${(w.where||'club')===k?' active':''}" onclick="tdcWhere('${k}')">${n}</button>`).join('')}</div>
    ${w.where==='online'?`<div class="bm3-keys k2 tdc-where">${[['now','▶ '+L('Starts now')],['mem','👥 '+L('Members, with registration')]].map(([k,n])=>`<button class="bm3-key${(w.om||'now')===k?' active':''}" onclick="tdcSet1('om','${k}')">${n}</button>`).join('')}</div>
      <div class="bm3-note" style="padding:0 2px 6px">${L(w.om==='mem'?'Only the club\'s members play: they register in BridgePlay (a partner or Looking for a partner); it starts by itself at the time set':'Played in BridgePlay, starts now; robots in the empty seats')}</div>
      ${w.om==='mem'?(typeof otMemListHtml==='function'?otMemListHtml():'')+`<div class="bm3-step">➕ ${L('New members\' tournament')}</div>
      <input class="tdc-in" maxlength="40" value="${cleanData(w.mn||'')}" placeholder="${L('Name')}: Pazar Online" oninput="TDC.w.mn=this.value;tdcSumNow()" style="width:100%;margin-bottom:8px">
      <label style="display:flex;gap:10px;align-items:center;margin:0 2px 8px;font-size:.95rem;cursor:pointer"><input type="checkbox" ${w.mc?'checked':''} onchange="TDC.w.mc=this.checked;drawSetup()" style="width:22px;height:22px"> 🔁 <b>${L('Always open')}</b>: ${L('It starts 15 minutes after the first pair registers')}</label>
      ${w.mc?'':`<div style="display:flex;gap:8px;flex-wrap:wrap"><input type="date" class="tdc-in" value="${w.md||''}" onchange="TDC.w.md=this.value;tdcSumNow()" style="flex:1 1 150px"><input type="time" class="tdc-in" value="${w.mt||''}" onchange="TDC.w.mt=this.value;tdcSumNow()" style="flex:0 1 120px"></div>
      <label style="display:flex;gap:10px;align-items:center;margin:8px 2px 0;font-size:.95rem;cursor:pointer"><input type="checkbox" ${w.mr?'checked':''} onchange="TDC.w.mr=this.checked;tdcSumNow()" style="width:22px;height:22px"> 🔁 ${L('Every week')}</label>`}
      <div class="bm3-step">${L('System')}</div><div class="tdc-pick"><select class="tdc-sel" onchange="TDC.w.msys=this.value">${TDC_SYS.map(([k,n])=>`<option value="${k}"${(w.msys||tdcMySys())===k?' selected':''}>${n}</option>`).join('')}</select></div>`:''}`:''}
    <div class="bm3-step">${L('Movement')}</div>
    <div class="tdc-pick"><select class="tdc-sel" onchange="tdcSet1('mov',this.value)">${MOVS.filter(m=>(m[0]!=='team'||w.mov==='team')&&(w.where!=='online'||['mitchell','howell','barometer','swiss'].includes(m[0]))).map(([k,n,d])=>`<option value="${k}"${w.mov===k?' selected':''}>${L(n)} — ${L(d)}</option>`).join('')}</select></div>
    ${w.mov==='team'?`<div class="bm3-step">${L('Teams')}</div><div class="tdc-teams"><input class="tdc-in" maxlength="30" value="${cleanData(w.ta)}" oninput="TDC.w.ta=this.value;tdcSumNow()" placeholder="Team A"><input class="tdc-in" maxlength="30" value="${cleanData(w.tb)}" oninput="TDC.w.tb=this.value;tdcSumNow()" placeholder="Team B"></div>
      <div class="bm3-step">${L('Pairs per team')}</div><div class="bm3-keys k4">${[2,4,6,8].map(n=>`<button class="bm3-key${+w.tpp===n?' active':''}" onclick="tdcSet1('tpp',${n})">${n}</button>`).join('')}</div>`
    :w.mov==='social'&&w.where!=='online'?`<div class="bm3-note tdc-socnote">${L(SOC_NOTE)}</div>`
    :tdcMem(w)?'':`<div class="bm3-step">${L('Number of tables')}</div>${stepper('tables',[2,3,4,5,6,7,8])}${w.where!=='online'?`<label class="tdc-half" style="display:flex;gap:10px;align-items:center;margin:8px 2px 0;font-size:.95rem;cursor:pointer"><input type="checkbox" ${w.half?'checked':''} onchange="tdcSet1('half',this.checked)" style="width:22px;height:22px"> ½ ${L('Half table (one more pair, a sit-out each round)')}</label>`:''}`}
    ${w.mov==='social'?''
      :`<div class="bm3-step">${L('Boards per round')}</div><div class="bm3-keys k4">${[1,2,3,4,5,6,7,8].map(n=>`<button class="bm3-key${w.bpr===n?' active':''}" onclick="tdcSet1('bpr',${n})">${n}</button>`).join('')}</div>`}
    ${w.mov==='swiss'?`<div class="bm3-step">${L('Number of rounds')}</div>${stepper('swr',null)}`:''}
    ${w.mov==='swiss'&&w.where!=='online'?`<label style="display:flex;gap:10px;align-items:center;margin:10px 2px 0;font-size:.95rem;cursor:pointer"><input type="checkbox" ${w.sh?'':'checked'} onchange="tdcSet1('sh',!this.checked)" style="width:22px;height:22px"> 🃏 ${L('A dealing machine: a copy of the boards for every table')}</label>${w.sh?`<div class="bm3-note" style="padding:4px 2px 0">${L(SWS_NOTE)}</div>`:''}`:''}
    ${tdcTot(w)?`<div class="bm3-step">${L('Total boards')}</div><div class="bm3-keys k4">${totOpts(w).map(([n,r,b])=>`<button class="bm3-key${(tdcMem(w)?tdcMemB(w):calc(w).total)===n?' active':''}" style="display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05" onclick="${b?`tdcSetTot(${n},${b})`:`tdcSet1('tot',${n})`}">${n}<small style="font-size:.7rem;font-weight:500;opacity:.8">${r} ${L('rounds')}</small></button>`).join('')}</div>`:''}
    ${sumHtml()}
    ${again?'':menuHtml()}`;
  frame(again?'✏️ '+L('Correct the number of tables / players'):L('New tournament'),body,(again?`<button class="bm3-cancel" onclick="TDC.fix=0;TDC.v='home';TDC.w=null;tdcDraw()">‹ ${L('Back')}</button>`:'<span></span>')+`<button class="bm3-ok" id="tdcCreateBtn" onclick="tdcCreate()"${setupErr()?' disabled':''}>${again?'✓ '+L('Correct'):'🚀 '+L('Create the tournament')}</button>`);
}
// the same setup as the full panel's form: its boxes, filled in out of sight
// at the club or online (from home): the movements both have; online keeps only those an online evening plays
const TDC_SYS=[['twoone','2/1'],['sayc','SAYC'],['acol','Acol'],['svensk','Svensk'],['sef','SEF'],['precision','Precision'],['polish','Polish Club']];
window.TDC_SYS=TDC_SYS;   // online-tour.js (✏️ Change the tournament) reads it
const tdcMySys=()=>{ try{ const P=window.parent, pr=P&&P.Net&&P.Net.prof&&P.Net.prof(); if(pr&&TDC_SYS.some(x=>x[0]===pr.sys)) return pr.sys; }catch(e){} return 'twoone'; };
window.tdcWhere=function(k){ const w=TDC.w; if(!w) return; w.where=k; if(k==='online'&&typeof otLoad==='function'&&!(OT.list&&Date.now()-(OT.at||0)<20e3)) otLoad().then(()=>{ if(TDC.w&&TDC.w.where==='online') drawSetup(); }); tdcTbl('tables'); if(k==='online') w.mov='barometer'; else if(w.mov==='barometer') w.mov='howell'; /* online: Barometre first (the user, 2026-12-27); at the club Howell */ tdcDraw(); };
window.tdcCreate=async function(){
  const w=TDC.w; if(!w) return;
  if(tdcMem(w)){ if(setupErr()) return; if(typeof otMemCreate==='function'&&await otMemCreate({n:String(w.mn).trim().slice(0,40),at:w.mc?Date.now():tdcMemAt(w),rep:!w.mc&&!!w.mr,cont:!!w.mc,b:tdcMemB(w),bpr:+w.bpr||3,mov:w.mov,sys:w.msys||tdcMySys()})){ w.mn=''; w.md=''; } drawSetup(); return; }
  if(w.where==='online'){ const c=calc(w); if(typeof otStartQuick==='function'&&await otStartQuick({np:+w.players||8,bpr:+w.bpr||3,b:c.total,mov:w.mov})){ window._tdcOnline=0; TDC.w=null; TDC.v='home'; } tdcDraw(); return; }
  if(TDC.tab){ TDC.tab=null; const c=document.getElementById('adminContent'); if(c) c.remove(); }
  // correcting a running tournament: the names at each table now go to the pairs at that table in the new round 1
  let keep=null; if(TDC.fix&&getState().status==='running'){ const s0=getState(), mv0=getMovements()||{}, P0=getPairs()||{}, nm=id=>{ const q=P0[id]; return q&&!q.isPhantom&&!/^\s*pair\s*\d+\s*$/i.test(q.name||'')?q.name:''; };
    keep={}; for(let t=1;t<=(s0.tableCount||0);t++){ const m=mv0[s0.currentRound+'_'+t]; if(m) keep[t]={ns:nm(m.ns),ew:nm(m.ew)}; } }
  TDC.fix=0;
  const box=document.createElement('div'); box.style.display='none'; box.id='tdcForm';
  box.innerHTML=`<input id="aName"><select id="aMovement"><option value="${w.mov}" selected>${w.mov}</option></select><input id="aBPR" value="${w.bpr}"><input id="aPlayers" value="${+w.players||0}"><input id="aSocBoards" value="${+w.soc||0}"><input id="aSwissRounds" value="${+w.swr||0}"><input id="aTeamA"><input id="aTeamB"><input id="aTeamPairs" value="${+w.tpp||2}"><input id="aMaxBoards" value="${tdcTot(w)?+w.tot||24:0}"><input id="aShare" value="${w.sh?1:0}">`;
  document.body.appendChild(box);
  box.querySelector('#aTeamA').value=String(w.ta||'Team A').trim().slice(0,30); box.querySelector('#aTeamB').value=String(w.tb||'Team B').trim().slice(0,30);
  try{ await adminSetup(); } finally{ box.remove(); }
  // no "ready to start" screen (the user, 2026-12-05): the tournament starts as soon as it is created
  if(getState().status==='setup'&&getState().roundCount>0){ TDC.w=null;
    if(keep){ const mv=getMovements()||{}, P=getPairs()||{}; let ch=0; for(const t in keep){ const m=mv['1_'+t]; if(!m) continue; ['ns','ew'].forEach(sd=>{ if(keep[t][sd]&&P[m[sd]]&&!P[m[sd]].isPhantom){ P[m[sd]].name=keep[t][sd]; ch=1; } }); } if(ch) setPairs(P); addLog('warn','TD: tournament corrected',(getState().tableCount||0)+' tables'); }
    await adminStart(); TDC.v='run';
    // a new tournament (not a correction, not the test page): straight back to the club's card in BridgePlay, its Table No
    // (the user, 2026-12-17: the TD screen came after Create; the club card should)
    if(!keep&&!(typeof bgTestOn==='function'&&bgTestOn())){ let P=null; try{ P=window.parent; }catch(e){}
      if(P&&P!==window&&typeof P.openClubCard==='function'){ tdcWaAsk(()=>bgToClubs()); return; } } }
  tdcDraw();
};
// the tournament started: the club's link (one link, 2026-12-24) for the club's WhatsApp group (the user, 2026-12-24): the player at South taps it,
// BridgeScore opens at that table's names (BridgePlay ?c=<club>&t=<table>). No group: on as before
function tdcWaText(){
  const s=getState(), L=v=>window.i18nText?i18nText(v):v;
  const root=location.origin+location.pathname.replace(/kulupler\/.*$/,'');
  const MV={mitchell:'Mitchell',howell:'Howell',barometer:'Barometer',swiss:'Swiss',social:'Social Bridge',team:'Team match'};
  const tc=(s.tableCount||0)+(s.phantom?'½':'');
  return `*${CLUB_NAME||''}* · ${L('Tournament started')}\n${[s.name,MV[s.movement]?L(MV[s.movement]):'',tc?tc+' '+L('tables').toLowerCase():''].filter(Boolean).join(' · ')}\n\n▶ ${root}?c=${encodeURIComponent(CLUB_ID)}`;
}
window.tdcWaText=tdcWaText; window.tdcWaAsk=tdcWaAsk;
window.tdcWaSend=function(){ window.open('https://wa.me/?text='+encodeURIComponent(tdcWaText()),'_blank','noopener'); };
function tdcWaAsk(after){
  const L=v=>window.i18nText?i18nText(v):v;
  window._tdcWaAfter=()=>{ closeModal(); const f=after; window._tdcWaAfter=null; if(f) f(); };
  openModal('✅ '+L('Tournament started'),`<div style="font-size:1.05rem;line-height:1.5;margin-bottom:14px">${L("Send the link to the club's WhatsApp group: the player sitting South taps it, chooses the table number and the names.")}</div>
    <button class="btn btn-full" style="background:#25d366;color:#fff;min-height:64px;font-size:1.2rem;font-weight:800" onclick="tdcWaSend();setTimeout(()=>window._tdcWaAfter&&_tdcWaAfter(),600)">${L('📲 Send to the WhatsApp group')}</button>`,
    `<button class="btn btn-ghost btn-full" style="min-height:52px" onclick="_tdcWaAfter()">${L('No WhatsApp group: continue')}</button>`);
}

// ── the tournament running: the round, the tables as tiles, the next round ──
function tableInfo(t,s,B,A,calls,thr){
  const r=s.currentRound, m=getMovements()[r+'_'+t]||{}; let n=0,d=0,last=Date.parse(s._roundStartedAt||0)||Date.now(), pend=false;
  for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){ n++; const x=B[t+'_'+r+'_'+b]; if(x&&x.status==='done'){ d++; const tm=Date.parse(x.time||0); if(tm>last) last=tm; } if(A[t+'_'+r+'_'+b]) pend=true; }
  const call=!!(calls&&calls[t]), slow=false;
  return {m,n,d,pend,call,slow,done:n>0&&d>=n};
}
function drawRun(){ TDC.arc=null;
  const s=getState(), B=getBoards(), A=getApprovals(), calls=_cache['tdcalls']||{}, thr=s.stallAlertMinutes||15;
  let tot=0,dn=0; const tiles=[], legend=new Set();
  for(let t=1;t<=s.tableCount;t++){ const i=tableInfo(t,s,B,A,calls,thr); tot+=i.n; dn+=i.d;
    const st=i.call?'call':i.done?'done':i.slow?'slow':i.pend?'pend':''; if(st&&st!=='done') legend.add(st);
    tiles.push(`<button class="tdc-tile ${st}" ${qtMember()&&tdcTaken(s,t)?'disabled style="opacity:.55;cursor:default"':`onclick="${qtMember()?`tdcSit(${t})`:`tdcGo('table',{t:${t},r:${s.currentRound}})`}"`}><b>${t}</b><small>${qtMember()&&tdcTaken(s,t)?'🔒':''}${i.call?'📣 TD':i.done?'✓':i.slow?'⚠️ '+i.d+'/'+i.n:i.d+'/'+i.n}</small><i>${num(i.m.ns)}–${num(i.m.ew)}</i>${(()=>{ const l=isTableLocked(t)?(getTableLocks()||{})[s.currentRound+'_'+t]:null; return l?`<i style="font-size:.7rem">📱 ${cleanData((x=>x&&typeof bgFirst==='function'?bgFirst(x):String(l.n||'').split(' ')[0]||'✓')((typeof southOf==='function'?southOf(getMovements(),getPairs(),s.currentRound+'_'+t):'')||l.s))}</i>`:''; })()}</button>`); }
  const all=tot>0&&dn>=tot, last=s.currentRound>=s.roundCount, social=s.movement==='social';
  const sub=`<div class="tdc-round"><b>${L('Round')} ${s.currentRound} / ${s.roundCount} · ${L((MOVS.find(m=>m[0]===s.movement)||[])[1]||s.movement||'')}</b><span>${dn}/${tot} ${L('boards')}</span><div class="tdc-bar"><i style="width:${tot?Math.round(dn/tot*100):0}%"></i></div></div>`;
  const body=`<div class="tdc-tiles">${tiles.join('')}</div>${byeHtml(s.currentRound,'bye-line tdc-bye')}
    ${qtMember()||social?'':`<button class="btn btn-full" style="margin:10px 0 4px;min-height:52px;font-size:1.05rem;font-weight:700" onclick="tdcFixOpen(${dn})">✏️ ${L('Correct the number of tables / players')}</button>`}
    ${legend.size?`<div class="tdc-legend">${[['pend','⏳','Waiting for OK'],['slow','⚠️','Slow'],['call','📣','Calls the TD']].filter(x=>legend.has(x[0])).map(([c,i,n])=>`<span class="${c}">${i} ${L(n)}</span>`).join('')}</div>`:''}
    ${menuHtml()}`;
  const byTd=typeof CLUB_INFO!=='undefined'&&CLUB_INFO&&CLUB_INFO.nr&&!s.online;   // Club settings → Next round: the TD starts each round
  const next=last||social?`<button class="bm3-ok${all?'':' tdc-dim'}" onclick="tdcFinish()">🏁 ${L('Finish the tournament')}</button>`:byTd&&!qtMember()?`<button class="bm3-ok${all?'':' tdc-dim'}" onclick="tdcNext()">⏭ ${L('Next round')} (${s.currentRound+1})</button>`:`<span class="tdc-auto">${L('The next round starts by itself when every table has finished.')}</span>`;
  frame(cleanData(s.name||'')+' · '+L((MOVS.find(m=>m[0]===s.movement)||[])[1]||s.movement||''),body,(qtMember()?'':`<button class="bm3-cancel tdc-red" onclick="tdcResetNow()" title="${L('Delete')}">🗑</button>`)+`<button class="bm3-cancel" onclick="tdcReload()">↻</button>`+next,sub);
}
window.tdcReload=async()=>{ try{ await Promise.all(['state','boards','approvals','movements','pairs','tdcalls','tableLocks'].map(k=>DB.get(k))); }catch(e){} tdcDraw(); };
// the TD button: the club's settings (its logo, its info, its password, the slow-table alarm); no screen (2026-11-27), no table codes or
// players' link any more (2026-11-27): a member signed in to BridgePlay sits at a table without a code
// a member at a team match's TD: a table tapped is a table to sit at (its players' names, then its BridgeScore)
const tdcTaken=(s,t)=>{ const l=(_cache['tableLocks']||{})[(typeof bmRndOf==='function'?bmRndOf(t,1):getState().currentRound)+'_'+t], t0=Date.parse(s._startedAt||0)||0; if(!l||(l.lockedAt||0)<t0) return false; const sv=bmSeatOf(CLUB_ID); return !(sv&&+sv.t===+t&&sv.sid===s._startedAt); };
window.tdcSit=t=>location.replace(location.pathname+'?club='+encodeURIComponent(CLUB_ID)+'&role=table&p=00&tn='+t);
// the club's real TD at a team match a member runs: signs in with the club's password, then the full panel
window.tdcPwLogin=function(){
  window._quickTeam=false; document.getElementById('app').style.display='none'; document.getElementById('loginScreen').style.display='flex';
  ['clubGate','playerEntry'].forEach(id=>{ const e=document.getElementById(id); if(e) e.style.display='none'; });
  document.getElementById('loginForm').style.display='block'; selRole('admin'); setTimeout(()=>document.getElementById('pwInput')?.focus(),80);
};
window.tdcClub=function(){ if(qtMember()) return;
  const b=(ic,t,fn)=>`<button class="btn tdc-set" onclick="closeModal();${fn}">${ic} ${L(t)}</button>`;
  openModal('⚙️ '+L('Club settings'),`<div class="tdc-setlist">${[
    b('🎴','Club logo','clubLogoPick()'),
    b('ℹ️','Club info','tdcInfo()'),
    b('🔑','Club password','tdcPw()'),
    b('🃏','Opening lead card','tdcOpt(\'nl\')'),
    b('🏳️','Federation','tdcOpt(\'fed\')'),
    b('👥','Club members','tdcMembers()'),
    b('⏭','Next round','tdcOpt(\'nr\')'),
    b('⏱','Round timer','tdcOpt(\'tm\')'),
    b('⚠️','Slow table','tdcStall()')].join('')}</div>`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`);
  document.getElementById('modalBox').classList.add('tdc-full');
};
// the club's members (bm/playerdb, the user 2026-12-12): one name per line. BridgeScore offers them on the names screen and
// writes a name typed without Turkish letters as it is here ("c karadag" → "C.Karadağ"); names typed at the tables are added
window.tdcMembers=async function(){
  await DB.get('playerdb'); if(!('playerdb' in _cache)){ toast('❌ '+L('Could not read the club info — check the connection and try again')); return; }
  window._memEd=-1; window._memDel=-1; window._memQ='';
  openModal('👥 '+L('Club members'),`<div class="mem-wrap"><div class="mem-help">${L('BridgeScore offers these names when the players type theirs, and puts the Turkish letters right.')}</div>
    <div class="mem-add"><input id="memNew" maxlength="40" autocomplete="off" placeholder="➕ ${L('New member: name and surname')}" onkeydown="if(event.key==='Enter')memAdd()"><button class="mem-addb" onclick="memAdd()">➕ ${L('Add')}</button></div>
    <input id="memQ" class="mem-q" autocomplete="off" placeholder="🔍 ${L('Search')}" oninput="window._memQ=this.value;memDraw()">
    <div id="memList" class="mem-list"></div></div>`,
    `<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button><button class="btn mem-wa" onclick="memShare()">${typeof ICON_WA!=='undefined'?ICON_WA:''} WhatsApp</button>`);
  document.getElementById('modalBox').classList.add('tdc-full','mem-modal');
  memDraw();
};
const memAll=()=>clubNames().slice().sort((a,b)=>a.localeCompare(b,'tr'));
const memEsc=s=>String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
// the initials in a coloured circle (the same colour for the same name)
const memAv=n=>{ const w=String(n).split(/[\s.]+/).filter(Boolean), t=((w[0]||'')[0]||'')+((w.length>1?w[w.length-1]:'')[0]||''); let h=0; for(const c of n) h=(h*31+c.charCodeAt(0))%360; return `<span class="mem-av" style="background:hsl(${h},55%,42%)">${memEsc(t.toLocaleUpperCase('tr'))}</span>`; };
window.memDraw=function(){
  const box=document.getElementById('memList'); if(!box) return;
  const all=memAll(), q=foldName(window._memQ||'').trim(), list=q?all.filter(n=>foldName(n).includes(q)):all;
  const h=document.getElementById('modalTitle'); if(h) h.textContent='👥 '+L('Club members')+' ('+all.length+')';
  box.innerHTML=list.length?list.map(n=>{ const i=all.indexOf(n);
    if(window._memEd===i) return `<div class="mem-row ed">${memAv(n)}<input id="memEdit" maxlength="40" value="${memEsc(n)}" onkeydown="if(event.key==='Enter')memEditOk(${i});if(event.key==='Escape')memEditNo()"><button class="mem-ok" onclick="memEditOk(${i})">✓</button><button class="mem-no" onclick="memEditNo()">✕</button></div>`;
    if(window._memDel===i) return `<div class="mem-row del"><span class="mem-nm">🗑 ${memEsc(n)}?</span><button class="mem-yes" onclick="memDelOk(${i})">${L('Delete')}</button><button class="mem-no" onclick="window._memDel=-1;memDraw()">✕</button></div>`;
    return `<div class="mem-row">${memAv(n)}<span class="mem-nm">${memEsc(n)}</span><button class="mem-ed" onclick="window._memEd=${i};window._memDel=-1;memDraw();setTimeout(()=>{const e=document.getElementById('memEdit');if(e){e.focus();e.select();}},50)">✏️</button><button class="mem-dl" onclick="window._memDel=${i};window._memEd=-1;memDraw()">🗑</button></div>`; }).join('')
    :`<div class="mem-empty">${q?'—':L('No members yet: add the first one above.')}</div>`;
  box.querySelector('.mem-row.ed,.mem-row.del')?.scrollIntoView({block:'nearest'});
};
// every change saved at once (the club's whole list)
async function memSave(list){
  const seen=new Set(), out=[]; for(let n of list){ n=String(n||'').replace(/\s+/g,' ').trim().slice(0,40); const k=nameKey(n); if(n.length<2||!k||seen.has(k)) continue; seen.add(k); out.push(n); }
  _cache['playerdb']=out.slice(0,300); try{ await DB.set('playerdb',_cache['playerdb']); toast('✅ '+L('Saved')); }catch(e){ toast('❌ '+L('Not saved — please log in again')); }
  memDraw();
}
window.memAdd=function(){
  const el=document.getElementById('memNew'); let n=clubNameFix(el?.value||''); if(n.length<2) return;
  if(clubNames().some(x=>nameKey(x)===nameKey(n))){ toast('ℹ️ '+n+': '+L('already in the list')); return; }
  el.value=''; window._memQ=''; const q=document.getElementById('memQ'); if(q) q.value=''; memSave([n,...clubNames()]);
};
window.memEditOk=function(i){ const all=memAll(), n=clubNameFix(document.getElementById('memEdit')?.value||''); window._memEd=-1; if(n.length<2||n===all[i]){ memDraw(); return; } all[i]=n; memSave(all); };
window.memEditNo=function(){ window._memEd=-1; memDraw(); };
window.memDelOk=function(i){ const all=memAll(); all.splice(i,1); window._memDel=-1; memSave(all); };
// the list sent on WhatsApp: the club's name, the count, one numbered name per line
window.memShare=function(){
  const all=memAll(), cn=(typeof CLUB_NAME!=='undefined'&&CLUB_NAME)||'';
  const t='👥 '+(cn?cn+' — ':'')+L('Club members')+' ('+all.length+')\n\n'+all.map((n,i)=>(i+1)+'. '+n).join('\n')+'\n\n🃏 BridgePlay';
  window.open('https://wa.me/?text='+encodeURIComponent(t),'_blank','noopener');
};
// the club's info for BridgePlay's Clubs page: address (players open it in their maps), contact person, phone (call / SMS).
// Kept in the club's own data (gate/clubs/<id>/bm/info), like the logo
window.tdcInfo=async function(){
  // read first: a read that fails (no connection, the sign-in run out) opens no empty form — saved, it would wipe the info
  let x={}; try{ const r=await fetchT(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/info.json'),{cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status); x=(await r.json())||{}; }catch(e){ toast('❌ '+L('Could not read the club info — check the connection and try again')+' ('+String(e&&e.message||e).slice(0,40)+')',6000); return; }
  window._tdcInfoHad=!!(x.adr||x.kp||x.tel||x.em||(x.sch&&x.sch.length)||x.tm||x.sb||x.ol||x.cd||x.dl||x.one);
  const v=s=>String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  openModal('ℹ️ '+L('Club info'),`<div style="font-size:0.85rem;color:var(--text2);margin-bottom:10px;">${L('Shown on BridgePlay\'s Clubs page: players open the address in their maps, and call or send an SMS to the number.')}</div>
    <div class="field"><label>${L('Address')}</label><textarea id="tdcAdr" rows="2" maxlength="150" style="width:100%;box-sizing:border-box;">${v(x.adr)}</textarea></div>
    <div class="field"><label>${L('Contact person')}</label><input id="tdcKp" maxlength="60" value="${v(x.kp)}"></div>
    <div class="field"><label>${L('Phone number')}</label><input id="tdcTel" type="tel" maxlength="25" placeholder="+47 …" value="${v(x.tel)}"></div>
    <div class="field"><label>${L('E-mail')}</label><input id="tdcEm" type="email" maxlength="80" placeholder="navn@klubb.no" value="${v(x.em)}"></div>
    <div class="field"><label>📅 ${L('Tournament days')}</label><div id="tdcSch"></div><button type="button" class="btn btn-ghost btn-sm" style="margin-top:6px;" onclick="tdcSchAdd()">➕ ${L('Add a day')}</button>
      <div style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:.95rem;">🕐 ${L('Time zone')} <select id="tdcTz" onchange="tdcTzLbl()" style="flex:1;padding:8px;border-radius:8px;">${TDC_TZ.map(z=>`<option value="${z[0]}"${tdcTzOf(x)===z[0]?' selected':''}>${z[1]} ${L(z[2])}</option>`).join('')}</select></div></div>
    <label style="display:flex;gap:10px;align-items:center;font-size:0.95rem;margin-top:6px;cursor:pointer;"><input type="checkbox" id="tdcSb" ${x.sb||x.tm?'checked':''} style="width:22px;height:22px;"> 🤝 ${L('Social Bridge button on BridgePlay (members play it at the club or online; they choose the tables and the boards)')}</label>
    <label style="display:flex;gap:10px;align-items:center;font-size:0.95rem;margin-top:10px;cursor:pointer;"><input type="checkbox" id="tdcOne" ${x.one?'checked':''} style="width:22px;height:22px;"> 🪑 ${L('Single table button on BridgePlay (pairs take turns at one table)')}</label>
    <label style="display:flex;gap:10px;align-items:center;font-size:0.95rem;margin-top:10px;cursor:pointer;"><input type="checkbox" id="tdcDl" ${x.dl?'checked':''} style="width:22px;height:22px;"> 🃏 ${L('Dealer button on BridgePlay (the phone as a dealing machine: camera, voice or tapping)')}</label>
    <label style="display:flex;gap:10px;align-items:center;font-size:0.95rem;margin-top:10px;cursor:pointer;"><input type="checkbox" id="tdcCd" ${x.cd?'checked':''} style="width:22px;height:22px;"> 🃏 ${L('Convention Dealer button on BridgePlay (boards for a dealing machine, one convention each)')}</label>`,
    `<button class="btn btn-ghost" onclick="closeModal()">${L('Cancel')}</button><button class="btn btn-gold" onclick="tdcInfoSave()">${L('Save')}</button>`);
  (Array.isArray(x.sch)?x.sch:[]).forEach(r=>tdcSchAdd(r));
};
/* one tournament day: when (0 every day, 8 weekdays, 9 the weekend, 1 Monday … 7 Sunday), the time, the kind of tournament
   (chosen from a list, so every player reads it in their own language) and a short free note (shown as typed) */
// the kind is the tournament's form (the movement), 2026-12-05; the old kinds (pairs, teams …) of saved rows are still read and kept
const TDC_DAYS=[0,8,9,1,2,3,4,5,6,7], TDC_KINDS=['','howell','mitchell','barometer','swiss','social','team','online'], TDC_OLD=['pairs','teams','indiv','begin'];
const TDC_KIND_TXT={howell:'Howell',mitchell:'Mitchell',barometer:'Barometer',swiss:'Swiss',social:'Social Bridge',team:'Team match',online:'Online',pairs:'Pairs',teams:'Teams',indiv:'Individual',begin:'Beginners'};
const tdcDay=d=>d===0?L('Every day'):d===8?L('Weekdays'):d===9?L('Weekend'):(()=>{ try{ return new Date(2024,0,d).toLocaleDateString(window.getLanguage?.()||undefined,{weekday:'long'}); }catch(e){ return String(d); } })();
const tdcTr=()=>typeof CLUB_INFO!=='undefined'&&CLUB_INFO&&CLUB_INFO.fed==='tbf';   // a Turkish club: Turkey's clock, else Norway's
// the club's clock (the user, 2026-12-13: Alanya showed Norway's): chosen in the Club info, else from the federation
const TDC_TZ=[['Europe/Istanbul','🇹🇷','Turkey time'],['Europe/Oslo','🇳🇴','Norway time']];
const tdcTzOf=x=>{ if(x&&TDC_TZ.some(z=>z[0]===x.tz)) return x.tz; if(tdcTr()) return 'Europe/Istanbul'; let h=''; try{ h=Intl.DateTimeFormat().resolvedOptions().timeZone||''; }catch(e){} return TDC_TZ.some(z=>z[0]===h)?h:'Europe/Oslo'; };   // not chosen yet: the federation, else this phone's own clock
const tdcTzTxt=()=>{ const v=document.getElementById('tdcTz')?.value||tdcTzOf(null), z=TDC_TZ.find(q=>q[0]===v)||TDC_TZ[1]; return z[1]+' '+L(z[2]); };
window.tdcTzLbl=()=>document.querySelectorAll('#tdcSch .tdc-tzl').forEach(e=>e.textContent='('+tdcTzTxt()+')');
window.tdcSchAdd=function(r){
  const box=document.getElementById('tdcSch'); if(!box||box.children.length>=7) return; r=r||{};
  const row=document.createElement('div'); row.className='tdc-sch'; row.style.cssText='display:flex;gap:6px;align-items:center;margin-bottom:6px;flex-wrap:wrap;';
  row.innerHTML=`<select class="tdc-d" style="flex:1 1 110px;padding:8px;border-radius:8px;">${TDC_DAYS.map(d=>`<option value="${d}"${(r.d==null?0:+r.d)===d?' selected':''}>${tdcDay(d)}</option>`).join('')}</select>
    <input class="tdc-t" type="time" value="${/^\d\d:\d\d$/.test(r.t||'')?r.t:'18:00'}" style="flex:0 0 100px;padding:8px;border-radius:8px;">
    <select class="tdc-k" style="flex:1 1 110px;padding:8px;border-radius:8px;">${TDC_KINDS.concat(TDC_OLD.includes(r.k)?[r.k]:[]).map(k=>`<option value="${k}"${(r.k||'')===k?' selected':''}>${k?L(TDC_KIND_TXT[k]):'— '+L('Tournament form')+' —'}</option>`).join('')}</select>
    <input class="tdc-n" maxlength="40" placeholder="${L('Other note (shown as written)')}" value="${String(r.n||'').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" style="flex:2 1 140px;padding:8px;border-radius:8px;">
    <label style="flex:1 1 100%;display:flex;gap:8px;align-items:center;font-size:.9rem;cursor:pointer"><input type="checkbox" class="tdc-a"${r.a?' checked':''} style="width:20px;height:20px"> ▶ ${L('Start a Social Bridge by itself (30 minutes before)')} <small class="tdc-tzl" style="opacity:.75">(${tdcTzTxt()})</small></label>
    <button type="button" class="btn btn-ghost btn-sm" onclick="this.parentNode.remove()" title="${L('Delete')}">✕</button>`;
  box.appendChild(row);
};
window.tdcInfoSave=async function(){
  const g=id=>(document.getElementById(id)?.value||'').trim();
  const x={adr:g('tdcAdr').slice(0,150),kp:g('tdcKp').slice(0,60),tel:g('tdcTel').slice(0,25)}; { const em=g('tdcEm').slice(0,80); if(em) x.em=em; }
  const ord=d=>TDC_DAYS.indexOf(d);
  const sch=[...document.querySelectorAll('#tdcSch .tdc-sch')].map(r=>({d:+r.querySelector('.tdc-d').value,t:r.querySelector('.tdc-t').value||'',k:r.querySelector('.tdc-k').value||'',n:r.querySelector('.tdc-n').value.trim().slice(0,40),a:!!r.querySelector('.tdc-a')?.checked}))
    .filter(r=>TDC_DAYS.includes(r.d)&&/^\d\d:\d\d$/.test(r.t)).map(r=>{ const o={d:r.d,t:r.t}; if((TDC_KINDS.includes(r.k)||TDC_OLD.includes(r.k))&&r.k) o.k=r.k; if(r.n) o.n=r.n; if(r.a) o.a=1; return o; })
    .sort((a,b)=>ord(a.d)-ord(b.d)||a.t.localeCompare(b.t)).slice(0,7);
  if(sch.length) x.sch=sch;
  { const tz=document.getElementById('tdcTz')?.value; if(TDC_TZ.some(z=>z[0]===tz)) x.tz=tz; }   // the club's clock (the auto start, .github/stale/autostart.js, and the players' reminders read it)
  if(document.getElementById('tdcSb')?.checked) x.sb=1;
  if(document.getElementById('tdcCd')?.checked) x.cd=1;
  if(document.getElementById('tdcDl')?.checked) x.dl=1;
  if(document.getElementById('tdcOne')?.checked) x.one=1;
  // (the old 2-table Team match and the Online buttons are gone: one Team match button, at the club or online)   // the 🌐 Online button on BridgePlay's club card: only when the TD turns it on   // the Social Bridge button, the same way   // the Team match button on BridgePlay's club page: only when the admin turns it on
  if(x.tel&&!/^[+\d][\d\s\-()]{4,}$/.test(x.tel)){ toast('❌ '+L('Phone number')+'?'); return; }
  if(x.em&&!/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(x.em)){ toast('❌ '+L('E-mail')+'?'); return; }
  try{
    const empty=!(x.adr||x.kp||x.tel||x.em||x.sch||x.tm||x.sb||x.ol||x.cd||x.dl||x.one);
    if(empty&&window._tdcInfoHad&&!await confirmDialog(L('Delete all the club info?'),{title:'🗑 '+L('Delete'),confirmLabel:L('Delete'),cancelLabel:L('Cancel')})) return;   // an emptied form wipes the info only when asked
    const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/info.json'),!empty?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)}:{method:'DELETE'});
    if(!r.ok) throw new Error(String(r.status));
  }catch(e){ toast('❌ '+L('Not saved — please log in again')); return; }
  closeModal(); toast('✅ '+L('Saved'));
};
// this phone made a table phone: its table number (kept on this device), then its table's screen at once
window.tdcTpPick=function(){
  const n=Math.max(getState().tableCount||0,12);
  openModal('📱 '+L('Which table is this phone on?'),`<div class="bm3-keys k4" style="padding:0;">${Array.from({length:Math.min(n,30)},(_,i)=>i+1).map(t=>`<button class="bm3-key" onclick="tdcTpSet(${t})">${t}</button>`).join('')}</div>`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`);
};
window.tdcTpSet=async function(t){
  tpSet(t); closeModal();
  // the club's table phones turned on with the first one
  try{ const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/opt.json'),{cache:'no-store'}); const x=(r.ok&&await r.json())||{}; if(!x.tp){ x.tp=1; await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/opt.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)}); } }catch(e){}
  addLog('ok','Table phone',L('Table')+' '+t);
  toast('✅ 📱 '+L('Table')+' '+t); setTimeout(()=>{ try{ endSession(); }catch(e){} tpGo(); },900);
};
window.tdcTpOff=async function(){
  const tp=tpHere(); tpClear(); closeModal();
  try{ window.parent.document.body.classList.remove('tpphone'); }catch(e){}
  if(tp){ try{ await fetch(await fbUrl('/ready/tp'+tp.t+'.json'),{method:'DELETE'}); }catch(e){} }
  document.getElementById('bsmMe')?.remove();
  toast('✅ '+L('Saved'));
};
// the club's own settings (gate/clubs/<id>/bm/opt): whether the tables are asked the opening lead (nl:1 = not asked)
// and the federation (member numbers from its list, the auto start's clock). Read first, one choice per window
window.tdcOpt=async function(k){
  let x={}; try{ const r=await fetchT(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/opt.json'),{cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status); x=(await r.json())||{}; }catch(e){ toast('❌ '+L('Could not read the club info — check the connection and try again'),6000); return; }
  window._tdcOptX=x;
  const big=(v,on,txt)=>`<button class="btn ${on?'btn-gold':'btn-ghost'}" style="width:100%;min-height:58px;font-size:1.05rem;margin-bottom:8px;" onclick="tdcOptSave('${k}','${v}')">${on?'✔ ':''}${txt}</button>`;
  if(k==='tp'){ const me1=tpHere();
    openModal('📱 '+L('Table phones'),`<div style="font-size:0.88rem;color:var(--text2);margin-bottom:10px;">${L('A phone that stays on a table: it always opens at that table, the players only enter the scores.')}</div>
    ${big('on',!!x.tp,L('Yes — the table phones hold their tables'))}${big('off',!x.tp,L('No — the players use their own phones'))}
    <div style="border-top:1px solid var(--border);margin:8px 0 10px;"></div>
    ${me1?`<div style="font-size:1rem;font-weight:700;text-align:center;margin-bottom:8px;">📱 ${L('This phone is a table phone')}: ${L('Table')} ${me1.t}</div><button class="btn" style="width:100%;min-height:54px;background:#c0392b;color:#fff;border:0;font-weight:700;" onclick="tdcTpOff()">🚫 ${L('Stop being a table phone')}</button>`
      :`<button class="btn btn-green" style="width:100%;min-height:58px;font-size:1.05rem;" onclick="tdcTpPick()">📱 ${L('Make this phone a table phone')}</button>`}`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`); return; }
  if(k==='nl') openModal('🃏 '+L('Opening lead card'),`<div style="font-size:0.88rem;color:var(--text2);margin-bottom:10px;">${L('Do the tables enter the opening lead card with each result?')}</div>
    ${big('ask',!x.nl,L('Yes — ask the opening lead'))}${big('no',!!x.nl,L('No — the opening lead is not asked'))}`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`);
  else if(k==='tm'){ const cur=x.tm==null||x.tm===''?7:+x.tm;
    openModal('⏱ '+L('Round timer'),`<div style="font-size:0.88rem;color:var(--text2);margin-bottom:10px;">${L('Minutes per board. A round lasts its boards × these minutes; the table\'s phone shows the time left, rings 2 minutes before the end and when the time is up.')}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">${[5,6,6.5,7,7.5,8,9,10].map(v=>`<button class="btn ${cur===v?'btn-gold':'btn-ghost'}" style="min-height:58px;font-size:1.1rem;" onclick="tdcOptSave('tm','${v}')">${cur===v?'✔ ':''}${String(v).replace('.',',')} ${L('min')}</button>`).join('')}</div>
    <button class="btn ${cur>0?'btn-ghost':'btn-gold'}" style="width:100%;min-height:54px;margin-top:10px;" onclick="tdcOptSave('tm','0')">${cur>0?'':'✔ '}${L('Off — no timer')}</button>`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`); }
  else if(k==='nr') openModal('⏭ '+L('Next round'),`<div style="font-size:0.88rem;color:var(--text2);margin-bottom:10px;">${L('When every table has finished a round:')}</div>
    ${big('auto',!x.nr,L('Go on — the next round starts by itself'))}${big('td',!!x.nr,L('Do not go on — the TD starts the next round'))}`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`);
  else { const cf=typeof CLUB_INFO!=='undefined'&&CLUB_INFO&&CLUB_INFO.fed, f=x.fed||(cf==='tbf'||cf==='none'?cf:'nbf');
    openModal('🏳️ '+L('Federation'),`<div style="font-size:0.88rem;color:var(--text2);margin-bottom:10px;">${L('Players\' names come from this federation\'s member list; the club\'s clock is this country\'s.')}</div>
    ${big('nbf',f==='nbf','🇳🇴 NBF (Norge)')}${big('tbf',f==='tbf','🇹🇷 TBF (Türkiye)')}${big('none',f==='none','— '+L('No federation: the names are typed'))}`,`<button class="closeb btn btn-ghost" onclick="closeModal()">${L('Close')}</button>`); }
};
window.tdcOptSave=async function(k,v){
  const x=Object.assign({},window._tdcOptX||{});
  if(k==='tp'){ if(v==='on') x.tp=1; else delete x.tp; } else if(k==='nl'){ if(v==='no') x.nl=1; else delete x.nl; } else if(k==='nr'){ if(v==='td') x.nr=1; else delete x.nr; } else if(k==='tm'){ x.tm=Math.max(0,Math.min(20,+v||0)); } else x.fed=v==='tbf'||v==='none'?v:'nbf';
  try{ const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/bm/opt.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(x)}); if(!r.ok) throw new Error(String(r.status)); }
  catch(e){ toast('❌ '+L('Not saved — please log in again')); return; }
  if(typeof _cache!=='undefined') _cache['opt']=x;   // this phone's round timer follows at once
  if(typeof CLUB_INFO!=='undefined'&&CLUB_INFO){ if(k==='nl'){ if(x.nl) CLUB_INFO.nl=1; else delete CLUB_INFO.nl; } else if(k==='fed') CLUB_INFO.fed=x.fed; }
  closeModal(); toast('✅ '+L('Saved'));
};
// the club's password (the one the club's admins sign in with): the TD changes it; whoever signed in with the old one goes on
window.tdcPw=function(){
  openModal('🔑 '+L('Club password'),`<div style="font-size:0.85rem;color:var(--text2);margin-bottom:10px;">${L('The club\'s admins sign in with it. Give the new password to the other admins.')}</div><div class="field"><label>${L('New password (4 – 40)')}</label><input id="tdcNewPw" maxlength="40" autocomplete="off"></div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">${L('Cancel')}</button><button class="btn btn-blue" onclick="document.getElementById('tdcNewPw').value=newClubPw()">🎲 ${L('New')}</button><button class="btn btn-gold" onclick="tdcPwSave()">${L('Save')}</button>`);
};
window.tdcPwSave=async function(){
  const pw=(document.getElementById('tdcNewPw').value||'').trim();
  if(pw.length<4||pw.length>40){ toast('❌ '+L('New password (4 – 40)')); return; }
  try{
    const r=await fetch(await fbRootUrl('/clubs/'+CLUB_ID+'/secret/pw.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(pw)});
    if(!r.ok) throw new Error(String(r.status));
    // signed in with the club's password: this device's sign-in takes the new one
    try{ const token=await authToken(), uid=window._authUid; if(token&&uid) await fetch(FB_BASE+'/csess/'+uid+'.json?auth='+token,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({club:String(CLUB_ID),pw})}); }catch(e){}
  }catch(e){ toast('❌ '+L('Not saved — please log in again')); return; }
  closeModal(); toast('✅ '+L('Club password changed'));
};
window.tdcScreen=()=>{ window.open(location.origin+location.pathname+'?club='+encodeURIComponent(CLUB_ID)+'&role=screen','_blank'); };
const allDone=()=>{ const s=getState(), B=getBoards(); for(let t=1;t<=s.tableCount;t++){ const m=getMovements()[s.currentRound+'_'+t]||{}; for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++) if(!(B[t+'_'+s.currentRound+'_'+b]||{}).status) return false; } return true; };
window.tdcNext=async function(){
  if(!allDone()&&!await confirmDialog(L('Not every table has finished this round. Start the next round anyway?'),{title:'⏭',confirmLabel:'OK',danger:false})) return;
  adminNextRound(); TDC.v='run'; tdcDraw();
};
window.tdcFinish=async function(){
  { const o=getState().online; if(o&&o.tid&&typeof otEndNow==='function'){ await otEndNow(o.tid,o.d); return; } }
  if(!allDone()&&!await confirmDialog(L('Not every table has finished. Finish the tournament anyway?'),{title:'🏁',confirmLabel:'OK'})) return;
  await adminFinish(); TDC.v='home'; tdcDraw();
};

// ── one table: its round (‹ ›), its pairs, each board (tap: its BridgeScore), not played, ADJ, delete — the running
//    tournament or an archived one (TDC.arc) ──
const D=()=>{ const A=TDC.arc!=null?getArchives()[TDC.arc]:null; return A?{a:A,s:A.state||{},B:A.boards||{},M:A.movements||{},P:A.pairs||{},AP:{}}:{a:null,s:getState(),B:getBoards(),M:getMovements(),P:getPairs(),AP:getApprovals()}; };
const tdcPut=async(k,v)=>{ if(TDC.arc!=null){ const a0=getArchives()[TDC.arc]; if(!a0) return; const j=await archiveChange(arcKey(a0),(A,i)=>{ const x=A[i]; x.boards=x.boards||{}; if(v) x.boards[k]=v; else delete x.boards[k]; }); if(j>=0) TDC.arc=j; return; } await bmTdPut(k,v); };
function drawTable(){
  const d=D(), s=d.s, t=TDC.t, top=d.a?(s.roundCount||1):(s.currentRound||1); TDC.r=Math.max(1,Math.min(top,TDC.r||top));
  const r=TDC.r, m=d.M[r+'_'+t]||{};
  const pn=id=>{ const p=d.P[id]; return p?(p.isPhantom?'👻':cleanData(splitPairName(p.name||'').filter(Boolean).join(' – ')||'—')):'—'; };
  let rows='';
  for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){
    const k=t+'_'+r+'_'+b, x=d.B[k], ap=d.AP[k];
    rows+=`<div class="bm3-tdrow"><b onclick="tdcEdit('${k}')">${b}</b><span onclick="tdcEdit('${k}')">${x?bmCtrHtml(bmTdText(x)):ap?'⏳ '+bmCtrHtml(ap.contract||''):'—'} <i class="tdgo">✏️ ${L('Correct')}</i></span><div>
      <button onclick="tdcNP('${k}')">${L('Not played')}</button><button onclick="tdcAdj('${k}',${b})">ADJ</button>${x||ap?`<button class="del" onclick="tdcDel('${k}',${b})">🗑</button>`:''}</div></div>`;
  }
  const calls=d.a?{}:(_cache['tdcalls']||{}), nT=s.tableCount||0;
  const sub=`<div class="bm3-tdnav"><button onclick="tdcGo('table',{r:${r-1}})"${r>1?'':' disabled'}>‹</button><b>${L('Table')} ${t} · ${L('Round')} ${r}</b><span>NS ${num(m.ns)} ${pn(m.ns)}<br>EW ${num(m.ew)} ${pn(m.ew)}</span><button onclick="tdcGo('table',{r:${r+1}})"${r<top?'':' disabled'}>›</button></div>
    ${d.a?`<div class="tdc-tnav">${Array.from({length:nT},(_,i)=>i+1).map(n=>`<button class="${n===t?'on':''}" onclick="tdcGo('table',{t:${n}})">${n}</button>`).join('')}</div>`:''}
    ${calls[t]?`<div class="tdc-callrow">📣 ${L('This table calls the TD')} <button onclick="tdCallDone(${t})">✓ ${L('Answered')}</button></div>`:''}`;
  const body=`<div class="bm3-tdlist">${rows||`<div class="bm3-note">${L('No boards')}</div>`}</div>
    <div class="tdc-tools"><button class="btn" onclick="tdNames(${t},${r},'admin',${d.a?TDC.arc:'undefined'})">👥 ${L('Players')}</button>${!d.a&&r===s.currentRound&&isTableLocked(t)?`<button class="btn" onclick="tdcFree(${t})">🚪 ${L('Free the BridgeScore')}</button>`:''}</div>
    ${!d.a&&r===s.currentRound?(()=>{ const l=isTableLocked(t)?(getTableLocks()||{})[r+'_'+t]:null; return `<div class="bm3-note" style="font-size:1rem">📱 BridgeScore: ${l?`<b>${cleanData(l.s||l.n||L('a phone'))}</b>`:L('not opened yet')}</div>`; })():''}`;
  frame((d.a?'📜 '+cleanData(s.name||'')+' · ':'')+L('Table')+' '+t,body,`<span></span><button class="bm3-ok" onclick="${d.a?"tdcGo('arc',{t:null,r:null})":"tdcGo('run',{t:null,r:null})"}">‹ ${d.a?L('Back'):L('All tables')}</button>`,sub);
}
window.tdcEdit=async k=>{ const [t,r,b]=String(k).split('_').map(Number), d=D();
  if(d.B[k]||d.AP[k]){ if(!await confirmDialog(L('Delete the old score and enter it again?'),{title:L('Board')+' '+b,confirmLabel:L('Delete')})) return; await tdcPut(k,null); addLog('warn','TD: result deleted',k); } if(TDC.arc!=null){ window._tdEdit={back:'admin',r,arc:TDC.arc}; bmTableNo=t; bmEnterBoard(b); return; } adminEditBoard(k); };
window.tdcNP=async k=>{ await tdcPut(k,{contract:'Not played',notPlayed:true,status:'done',td:true,time:new Date().toISOString()}); addLog('warn','TD: not played',k); tdcDraw(); };
window.tdcDel=async(k,b)=>{ if(!await confirmDialog(L('Delete this board result? It cannot be undone; the board is entered again.'),{title:L('Board')+' '+b,confirmLabel:L('Delete')})) return; await tdcPut(k,null); addLog('warn','TD: result deleted',k); tdcDraw(); };
window.tdcAdj=function(k,b){ const d=D(); bmAdjScreen(k,b,async(ns,ew)=>{ await tdcPut(k,{contract:`ADJ(${ns}/${ew})`,nsScore:ns,ewScore:ew,status:'done',adjusted:true,td:true,time:new Date().toISOString()}); addLog('warn','TD: adjusted score',k+' '+ns+'/'+ew); tdcDraw(); },()=>tdcDraw(),d.B[k]); };
// the full panel's table buttons (Boards, ADJ) open the table on the BridgeScore
{ const ret=f0=>function(t){ if(role==='admin'&&tdcOn()){ TDC.tab=null; tdcGo('table',{t:+t,r:getState().currentRound||1}); return; } return f0.apply(this,arguments); };
  if(window.adminEditTable) window.adminEditTable=ret(window.adminEditTable);
  if(window.adminAdjScore) window.adminAdjScore=ret(window.adminAdjScore); }
window.tdcFree=async t=>{ await adminKickTable(t); tdcDraw(); };

// ── Reset: the tournament now (its boards, pairs and movement) and the old tournaments, each deleted on its own ──
// the tournament now and the old tournaments, each with its own delete (shown at the top of Log)
function resetHtml(){
  if(Date.now()-(TDC.resAt||0)>3000){ TDC.resAt=Date.now(); Promise.all([archivesFresh(),DB.get('teamArch')]).then(()=>{ if(TDC.tab==='log') tdcFill(false); }); }
  const s=getState(), A=getArchives()||[], now=s&&(s.status==='running'||s.status==='finished'||(s.status==='setup'&&s.roundCount>0));   // a tournament really set up (not the empty default)
  return `<div class="bm3-step">${L('The tournament now')}</div>
    ${now?`<div class="tdc-hist"><div class="tdc-hrow tdc-resrow"><b>${cleanData(s.name||'')}</b><span>${s.status==='running'?'🟢 '+L('Running'):s.status==='finished'?'🏁 '+L('Finished'):'⏳ '+L('Ready to start')}</span><button class="btn tdc-red" onclick="tdcResetNow()">🗑 ${L('Delete')}</button>${s.status==='finished'?`<button class="btn tdc-fed" onclick="ccFedFile()">📤 PBN</button>`:''}</div></div>`:`<div class="bm3-note" style="padding:0 12px">${L('No tournament now')}</div>`}
    <div class="bm3-step">${L('Old tournaments')}</div><button class="btn btn-ghost" style="margin:2px 0 8px;width:100%;min-height:48px;font-weight:700" onclick="tdcImportOpen()">⬆ ${L('Bring in a tournament')}</button>
    ${A.length?`<div class="tdc-hist">${A.map((a,i)=>`<div class="tdc-hrow tdc-resrow"><b>${cleanData((a.state&&a.state.name)||L('Tournament'))}</b><span>${dd(a.finished)} · ${(a.state&&a.state.tableCount)||0} ${L('tables')}</span><button class="btn tdc-red" onclick="tdcResetOld(${i})">🗑 ${L('Delete')}</button><button class="btn tdc-fed" onclick="ccFedFile(${i})">📤 PBN</button></div>`).join('')}</div>`:`<div class="bm3-note" style="padding:0 12px">${L('No archived tournaments')}</div>`}
    ${(()=>{ const T=Object.entries(_cache['teamArch']||{}).filter(([,a])=>a&&a.state).sort((x,y)=>String(y[1].finished||'').localeCompare(String(x[1].finished||'')));
      return T.length?`<div class="bm3-step">🏆 ${L('Team match')} · 🤝 ${L('Social Bridge')}</div><div class="tdc-hist">${T.map(([id,a])=>{ const sc=a.state.movement==='team'&&typeof window.teamScoreOf==='function'?window.teamScoreOf(a):null;
        return `<div class="tdc-hrow tdc-resrow"><b>${sc?cleanData(sc.ta)+' '+sc.a+' – '+sc.b+' '+cleanData(sc.tb):cleanData(a.state.name||L('Team match'))}</b><span>${dd(a.finished)}</span><button class="btn tdc-red" onclick="tdcDelTeam('${String(id).replace(/[^A-Za-z0-9_-]/g,'')}')">🗑 ${L('Delete')}</button></div>`; }).join('')}</div>`:''; })()}
    <div class="bm3-step">${L('Log')}</div>`;
}
// a team match's result deleted (the club's TD: the rules let only the club's admins remove one)
window.tdcDelTeam=async function(id){
  if(!await confirmDialog(L('Delete the results of this tournament? Nobody can see them afterwards, and this cannot be undone.'),{title:'🗑',confirmLabel:L('Delete'),danger:true})) return;
  try{ const r=await fetch(await fbUrl('/teamArch/'+id+'.json'),{method:'DELETE'}); if(!r.ok) throw new Error(String(r.status)); }catch(e){ toast('❌ '+L('Not deleted — please log in again')); return; }
  const T={...(_cache['teamArch']||{})}; delete T[id]; _cache['teamArch']=T; toast('🗑 '+L('Deleted')); tdcFill(false);
};
// ── the old tournaments: each one opened, its boards and names corrected, its results, PBN, PDF, renamed, deleted ──
const dd=x=>{ const d=new Date(x||0); return isNaN(d)?'':String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear(); };
function drawHist(){
  TDC.arc=null;
  if(Date.now()-(TDC.histAt||0)>3000){ TDC.histAt=Date.now(); archivesFresh().then(()=>{ if(TDC.v==='hist') drawHist(); }); }
  const A=getArchives()||[];
  const body=A.length?`<div class="tdc-hist">${A.map((a,i)=>`<button class="tdc-hrow" onclick="tdcGo('arc',{arc:${i},t:null,r:null})"><b>${cleanData((a.state&&a.state.name)||L('Tournament'))}</b><span>${dd(a.finished)} · ${(a.state&&a.state.tableCount)||0} ${L('tables')} · ${(a.state&&a.state.roundCount)||0} ${L('rounds')}</span></button>`).join('')}</div>`:`<div class="bm3-note" style="padding:12px">${L('No archived tournaments')}</div>`;
  frame('📜 '+L('Old tournaments'),body+`<button class="btn btn-ghost" style="margin:14px 12px 4px;width:calc(100% - 24px);min-height:52px;font-weight:700" onclick="tdcImportOpen()">⬆ ${L('Bring in a tournament')}</button>`,`<span></span><button class="bm3-ok" onclick="tdcGo('home')">‹ ${L('Back')}</button>`);
}
function drawArc(){
  const i=TDC.arc, a=getArchives()[i], s=a.state||{}, M=a.movements||{}, B=a.boards||{};
  let grid='';
  for(let r=1;r<=(s.roundCount||0);r++){
    let tiles='';
    for(let t=1;t<=(s.tableCount||0);t++){ const m=M[r+'_'+t]; if(!m) continue; let n=0,d=0; for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){ n++; if((B[t+'_'+r+'_'+b]||{}).status) d++; }
      tiles+=`<button class="tdc-tile${d>=n&&n?' done':''}" onclick="tdcGo('table',{t:${t},r:${r}})"><b>${t}</b><small>${d}/${n}</small><i>${num(m.ns)}–${num(m.ew)}</i></button>`; }
    grid+=`<div class="bm3-step">${L('Round')} ${r}</div><div class="tdc-tiles">${tiles}</div>`;
  }
  const sub=`<div class="bm3-sum"><div><span>${L('Date')}</span><b>${dd(a.finished)}</b></div><div><span>${L('Tables')}</span><b>${s.tableCount||0}</b></div><div><span>${L('Rounds')}</span><b>${s.roundCount||0}</b></div></div>
    <div class="tdc-tools"><button class="btn" onclick="ccResultsPage(${i})">📄 ${L('Results')}</button><button class="btn" onclick="ccFedFile(${i})">📤 PBN</button><button class="btn" onclick="tdcArcName()">✏️ ${L('Rename')}</button><button class="btn tdc-red" onclick="tdcArcDel()">🗑 ${L('Delete')}</button></div>`;
  frame('📜 '+cleanData(s.name||''),`<div class="bm3-note" style="padding:0 12px">${L('Tap a table to correct its boards and names; the ranking is worked out again.')}</div>${grid}`,`<span></span><button class="bm3-ok" onclick="tdcGo('hist')">‹ ${L('Old tournaments')}</button>`,sub);
}
window.tdcArcName=function(){ const a=getArchives()[TDC.arc]; if(!a) return; openModal('✏️ '+L('Rename'),`<div class="field"><label>${L('Tournament')}</label><input id="tdcArcN" maxlength="40" value="${cleanData((a.state&&a.state.name)||'')}"></div>`,`<button class="btn btn-ghost" onclick="closeModal()">${L('Cancel')}</button><button class="btn btn-gold" onclick="tdcArcNameOk()">OK</button>`); };
window.tdcArcNameOk=async function(){ const v=(document.getElementById('tdcArcN').value||'').trim().slice(0,40); if(!v) return; const a0=getArchives()[TDC.arc]; if(!a0) return; const j=await archiveChange(arcKey(a0),(A,i)=>{ A[i].state=A[i].state||{}; A[i].state.name=v; }); if(j>=0) TDC.arc=j; addLog('ok','Archived tournament renamed',v); closeModal(); tdcDraw(); };
window.tdcArcDel=async function(){ const a0=getArchives()[TDC.arc]; if(!a0) return; const k=arcKey(a0); await adminDeleteArchive(TDC.arc); if(!(getArchives()||[]).some(x=>arcKey(x)===k)){ TDC.arc=null; tdcGo('hist'); } };

// ── every tab of the full panel, inside the BridgeScore (the same boxes and buttons) ──
const TABS={setup:['⚙️','Setup'],players:['👥','Players'],movement:['🔄','Movement'],tables:['🃏','Tables'],boards:['📊','Boards'],history:['📜','History'],log:['📋','Log']};
window.tdcTab=k=>{ TDC.v='home'; tdcPick(k); };
function drawTab(){
  const k=TDC.tab||'setup', t=TABS[k]||TABS.setup;
  frame(t[0]+' '+L(t[1]),`<div class="tdc-tabnav">${Object.entries(TABS).map(([x,[i,n]])=>`<button class="${x===k?'on':''}" onclick="tdcTab('${x}')">${i} ${L(n)}</button>`).join('')}</div><div id="adminContent" class="tdc-tab"></div>`,`<span></span><button class="bm3-ok" onclick="tdcGo('home')">‹ BridgeScore</button>`);
  adminTab=k; _rat();
}
// ── A tournament played with another program brought in (Old tournaments → ⬆): its results file (tab-separated,
// a pairs table "Rank … PairId … Names" and a boards table "Board Table Round PairId_NS PairId_EW Contract Declarer
// Result Lead Score_NS Score_EW MP_NS MP_EW …") and its hand file (PBN, LIN, DLM…) → one archive in the club's results,
// with the other program's own match points (`xmp`) ──
const decodeTxt=bytes=>{ try{ return new TextDecoder('utf-8',{fatal:true}).decode(bytes); }catch(e){} try{ return new TextDecoder('windows-1254').decode(bytes); }catch(e){} return Array.from(bytes,b=>String.fromCharCode(b)).join(''); };
// the results file in any of its usual forms (the user, 2026-12-22): PBN with [ScoreTable] / [TotalScoreTable] (the PBN 2.1
// standard, also BridgeScore's own 📤 PBN), USEBIO XML (EBU / many club programs), or a table (tab, ; or , separated) with
// the same PBN column names. Each gives the pairs and one row per result, built the same way below.
const EXT_ALIAS={BOARD:'Board',BOARD_NUMBER:'Board',TABLE:'Table',TABLE_NUMBER:'Table',ROUND:'Round',ROUND_NUMBER:'Round',
  NS:'PairId_NS',NS_PAIR:'PairId_NS',NS_PAIR_NUMBER:'PairId_NS',EW:'PairId_EW',EW_PAIR:'PairId_EW',EW_PAIR_NUMBER:'PairId_EW',
  CONTRACT:'Contract',DECLARER:'Declarer',PLAYED_BY:'Declarer',RESULT:'Result',TRICKS:'Result',LEAD:'Lead',
  SCORE_NS:'Score_NS',SCORE_EW:'Score_EW',SCORE:'Score_NS',NS_SCORE:'Score_NS',EW_SCORE:'Score_EW',MP_NS:'MP_NS',MP_EW:'MP_EW',
  NS_MATCH_POINTS:'MP_NS',EW_MATCH_POINTS:'MP_EW',IMP_NS:'IMP_NS',IMP_EW:'IMP_EW',PAIRID:'PairId',PAIR:'PairId',PAIR_NUMBER:'PairId',NAMES:'Names',NAME:'Names'};
const extKey=h=>{ const k=String(h||'').replace(/\\.*$/,'').trim(), u=k.toUpperCase().replace(/[\s.-]+/g,'_'); return EXT_ALIAS[u]||k; };
function extPbnRes(text){
  const pairs=[], list=[], tok=l=>(l.match(/"[^"]*"|\S+/g)||[]).map(v=>v.replace(/^"(.*)"$/,'$1').trim());
  let board=0, head=null, kind='';
  for(const raw of String(text).split(/\r?\n/)){
    const l=raw.trim();
    if(!l||l[0]==='%'||l[0]===';'){ head=null; continue; }
    const tg=l.match(/^\[(\w+)\s+"([^"]*)"\]/);
    if(tg){ head=null; const n=tg[1].toLowerCase();
      if(n==='board') board=parseInt(tg[2])||0;
      else if(n==='scoretable'){ head=tg[2].split(';').map(extKey); kind='b'; }
      else if(n==='totalscoretable'){ head=tg[2].split(';').map(extKey); kind='p'; }
      continue; }
    if(l[0]==='['||!head) { head=null; continue; }
    const v=tok(l), o={}; head.forEach((h,i)=>{ o[h]=v[i]==null?'':v[i]; });
    // names may run over several tokens when not quoted: the rest of the line
    if(kind==='p'){ const ni=head.indexOf('Names'); if(ni>=0&&v.length>head.length) o.Names=v.slice(ni,ni+1+v.length-head.length).join(' '); pairs.push(o); }
    else { if(!o.Board) o.Board=board; list.push(o); }
  }
  return {pairs,list};
}
function extUsebio(text){
  let doc; try{ doc=new DOMParser().parseFromString(text,'application/xml'); }catch(e){ return {pairs:[],list:[]}; }
  const kids=el=>Array.from(el.children||[]), val=(el,n)=>{ const c=kids(el).find(x=>x.tagName.toUpperCase()===n); return c?c.textContent.trim():''; };
  const pairs=[], list=[];
  for(const p of Array.from(doc.getElementsByTagName('PAIR'))){
    const id=val(p,'PAIR_NUMBER'); if(!id) continue;
    const names=Array.from(p.getElementsByTagName('PLAYER')).map(x=>val(x,'PLAYER_NAME')||[val(x,'FIRST_NAME'),val(x,'SURNAME')||val(x,'LAST_NAME')].join(' ').trim()).filter(Boolean);
    pairs.push({PairId:id,Names:names.join(' & ')||val(p,'PAIR_NAME')});
  }
  for(const bd of Array.from(doc.getElementsByTagName('BOARD'))){
    const bn=val(bd,'BOARD_NUMBER');
    for(const t of Array.from(bd.getElementsByTagName('TRAVELLER_LINE'))){
      const o={Board:bn}; kids(t).forEach(c=>{ const k=extKey(c.tagName); if(!(k in o)||k==='Board') o[k]=c.textContent.trim(); });
      // USEBIO's SCORE is the NS score; a contract like "4S*" or "3NTxx"
      o.Contract=String(o.Contract||'').replace(/\*\*|XX/i,'XX').replace(/\*/,'X');
      list.push(o);
    }
  }
  return {pairs,list};
}
function extTable(text){
  const lines=String(text||'').split(/\r?\n/), cnt=c=>lines.slice(0,40).reduce((a,l)=>a+l.split(c).length-1,0);
  const sep=cnt('\t')?'\t':cnt(';')>=cnt(',')?';':',';
  const rows=lines.map(l=>l.split(sep).map(c=>c.trim().replace(/^"(.*)"$/,'$1').trim()));
  const pairs=[], list=[]; let head=null, kind='';
  for(const r0 of rows){
    if(!r0.length||!r0.join('')) continue;
    const r=r0.map(extKey);
    if(r.includes('PairId')&&r.includes('Names')){ head=r; kind='p'; continue; }
    if(r.includes('Board')&&r.includes('PairId_NS')){ head=r; kind='b'; continue; }
    if(!head) continue;
    const o={}; head.forEach((h,i)=>{ o[h]=r0[i]==null?'':r0[i]; });
    (kind==='p'?pairs:list).push(o);
  }
  return {pairs,list};
}
function extParse(text){
  text=String(text||'').replace(/^\uFEFF/,'');
  const kind=/<USEBIO|<TRAVELLER_LINE/i.test(text)?'USEBIO':/\[(Total)?ScoreTable\s/i.test(text)?'PBN':'TXT';
  const raw=kind==='USEBIO'?extUsebio(text):kind==='PBN'?extPbnRes(text):extTable(text);
  const pairs={}, list=[];
  for(const o of raw.pairs){ const id=String(o.PairId||'').replace(/^\D+/,''); if(id) pairs['p'+id]={id:'p'+id,name:String(o.Names||'').replace(/\s+/g,' ').replace(/\s*-\s*/,' & ').trim()||('Pair '+id),dir:'',startTable:+o.Table||0,isPhantom:false}; }
  for(const o of raw.list){ o.PairId_NS=String(o.PairId_NS||'').replace(/^\D+/,''); o.PairId_EW=String(o.PairId_EW||'').replace(/^\D+/,''); if(+o.Board&&o.PairId_NS&&o.PairId_EW) list.push(o); }
  // a result row with no table/round (USEBIO often): each pair meeting on a board counts as its own table of round 1
  const tb={}; list.forEach(o=>{ if(!+o.Table){ const k=o.PairId_NS+'_'+o.PairId_EW; o.Table=tb[k]=tb[k]||Object.keys(tb).length+1; } });
  const SU={C:'♣',D:'♦',H:'♥',S:'♠',N:'NT'}, num=v=>{ const n=parseFloat(String(v||'').replace(',','.')); return isFinite(n)?n:null; };
  const boards={}, mv={};
  for(const o of list){
    const b=+o.Board, t=+o.Table, r=+o.Round||1, ns='p'+o.PairId_NS, ew='p'+o.PairId_EW;
    if(!pairs[ns]) pairs[ns]={id:ns,name:'Pair '+o.PairId_NS,dir:'',isPhantom:false};
    if(!pairs[ew]) pairs[ew]={id:ew,name:'Pair '+o.PairId_EW,dir:'',isPhantom:false};
    const m=mv[r+'_'+t]=mv[r+'_'+t]||{ns,ew,boardStart:b,boardEnd:b}; m.boardStart=Math.min(m.boardStart,b); m.boardEnd=Math.max(m.boardEnd,b);
    const vuln=getVuln(b), sNS=num(o.Score_NS), sEW=num(o.Score_EW), nsScore=sNS!=null?sNS:sEW!=null?-sEW:0;
    const mpN=num(o.MP_NS), mpE=num(o.MP_EW), xmp=mpN!=null&&mpE!=null?[mpN,mpE,mpN+mpE]:null;
    const c=String(o.Contract||'').toUpperCase().replace(/\s/g,''), cm=c.match(/^([1-7])([CDHSN])T?(XX|X)?$/);
    let d;
    if(!cm) d={contract:'PASS',nsScore:0,ewScore:0,level:null,suit:null,declarer:null,result:0,doubled:'',lead:'',vuln,adjusted:false};
    else {
      const level=+cm[1], suit=SU[cm[2]], doubled=cm[3]||'', decl=String(o.Declarer||'').toUpperCase()[0]||'N', tr=num(o.Result), res=tr==null?0:tr-6-level;
      const lm=String(o.Lead||'').toUpperCase().match(/^([CDHS])(10|[AKQJT2-9])$/), lead=lm?SU[lm[1]]+(lm[2]==='T'?'10':lm[2]):'';
      d={contract:level+suit+doubled+' '+decl+(res>0?' +'+res:res===0?' =':' '+res),level,suit,declarer:decl,result:res,doubled,lead,leadSuit:lm?SU[lm[1]]:'',leadRank:lm?(lm[2]==='T'?'10':lm[2]):'',vuln,nsScore,ewScore:-nsScore,adjusted:false};
    }
    if(xmp) d.xmp=xmp;
    boards[t+'_'+r+'_'+b]={...d,status:'done',ext:1};
  }
  return {pairs,boards,movements:mv,n:list.length,kind};
}
window.tdcImportOpen=function(){
  TDC.imp={name:'',date:new Date().toISOString().slice(0,10)};
  openModal('⬆ '+L('Bring in a tournament'),`<div class="bm3-note" style="margin-bottom:10px">${L('A tournament played with another program: its results file (PBN, USEBIO XML, TXT or CSV) and its hand file (PBN, LIN, BRI, DUP, DLM, DGE, RBN, CSV…). It is added to the club\'s results.')}</div>
    <div class="field"><label>📄 ${L('Results file')}</label><input type="file" accept=".pbn,.xml,.txt,.tsv,.csv,text/plain" onchange="tdcImpFile(this,'res')"><small id="impRes"></small></div>
    <div class="field"><label>🃏 ${L('Hand file')}</label><input type="file" accept=".pbn,.lin,.bri,.dup,.dlm,.dge,.rbn,.rbx,.csv,.txt" onchange="tdcImpFile(this,'hands')"><small id="impHands"></small></div>
    <div class="field"><label>${L('Tournament name')}</label><input id="impName" class="tdc-in" maxlength="60" oninput="TDC.imp.name=this.value;TDC.imp.nameAuto=0"></div>
    <div class="field"><label>${L('Date')}</label><input id="impDate" type="date" value="${TDC.imp.date}" oninput="TDC.imp.date=this.value"></div>
    <div id="impMsg" class="bm3-note"></div>`,
    `<button class="btn btn-ghost closeb" onclick="closeModal()">${L('Close')}</button><button class="btn btn-primary" id="impGo" onclick="tdcImportGo()">⬆ ${L('Add to results')}</button>`);
};
window.tdcImpFile=async function(inp,k){
  const f=inp.files&&inp.files[0]; if(!f) return;
  const bytes=new Uint8Array(await f.arrayBuffer()), el=document.getElementById(k==='res'?'impRes':'impHands'), I=TDC.imp;
  const base=f.name.replace(/\.[^.]+$/,'').replace(/^[0-9a-f]{8}-/i,'');
  if(k==='res'){
    const x=extParse(decodeTxt(bytes)); I.res=x;
    el.textContent=x.n?'✅ '+Object.keys(x.pairs).length+' '+L('pairs')+' · '+x.n+' '+L('results')+' ('+x.kind+')':'❌ '+L('No results found in this file');
    // a PBN results file usually carries the hands too: taken when no hand file is chosen
    if(x.n&&!(I.hands&&I.hands.length)){ const r=readDealFile(f.name,bytes); if(r.hands&&r.hands.length){ I.hands=r.hands; I.ort=impOrt(decodeTxt(bytes)); const eh=document.getElementById('impHands'); if(eh) eh.textContent='✅ '+I.hands.length+' '+L('boards')+' ('+r.format+')'; } }
    const ev=(decodeTxt(bytes).match(/\[Event\s+"([^"]+)"/)||[])[1]||(decodeTxt(bytes).match(/<EVENT_DESCRIPTION>([^<]+)</i)||[])[1]; if(ev&&(!I.name||I.nameAuto)){ I.name=ev.trim(); I.nameAuto=0; const ni=document.getElementById('impName'); if(ni) ni.value=I.name; }
    const dm=base.match(/(20\d\d)-(\d\d)-(\d\d)/); if(dm){ I.date=dm[0]; const di=document.getElementById('impDate'); if(di) di.value=I.date; }
  } else {
    const r=readDealFile(f.name,bytes); I.hands=r.hands||[]; I.ort=impOrt(decodeTxt(bytes));
    const no=Object.keys(I.ort).length;
    el.textContent=I.hands.length?'✅ '+I.hands.length+' '+L('boards')+' ('+r.format+')'+(no?' · '+L('Double dummy')+' ✓':''):'❌ '+L('No hands found in this file');
    const ev=(decodeTxt(bytes).match(/\[Event\s+"([^"]+)"/)||[])[1]; if(ev&&(!I.name||I.nameAuto)){ I.name=ev; I.nameAuto=0; const ni=document.getElementById('impName'); if(ni) ni.value=ev; }
  }
  if(!I.name){ I.name=base; I.nameAuto=1; const ni=document.getElementById('impName'); if(ni) ni.value=base; }
};
// a PBN's own double-dummy tables ([OptimumResultTable] "N NT 9" lines): board → tricks [N,E,S,W][♣,♦,♥,♠,NT]
function impOrt(text){
  const out={}; let b=null;
  for(const blk of String(text||'').split(/(?=\[Board\s)/i)){
    const bm=blk.match(/\[Board\s+"(\d+)"\]/i); if(!bm) continue; b=String(+bm[1]);
    const om=blk.match(/\[OptimumResultTable\s+"[^"]*"\]\s*\n([\s\S]*?)(?:\n\s*\n|\n\[|$)/i); if(!om) continue;
    const t=[[],[],[],[]]; let n=0;
    for(const l of om[1].split(/\r?\n/)){ const m=l.trim().match(/^([NESW])\s+(NT|N|S|H|D|C)\s+(\d+)$/i); if(!m) continue;
      const d='NESW'.indexOf(m[1].toUpperCase()), st={C:0,D:1,H:2,S:3,N:4,NT:4}[m[2].toUpperCase()]; t[d][st]=+m[3]; n++; }
    if(n===20) out[b]=t;
  }
  return out;
}
// the hands' double-dummy tables, worked out here (dd.js) after the archive is written; each few boards saved into it
function impDD(hands,key){
  if(!hands.length) return; let w; try{ w=new Worker('dd.js'); }catch(e){ return; }
  const out={}; let got=0;
  const save=async()=>{ const arc=await archivesFresh(), a=arc.find(x=>x&&x.state&&x.state._imported===key); if(!a) return false; a.dd={...(a.dd||{}),...out}; await setArchives(arc); return true; };
  w.onmessage=async m=>{ const d=m.data||{}; if(d.done){ w.terminate(); await save(); toast('✅ '+L('Double dummy')+': '+got+' '+L('boards')); return; }
    got++; if(d.res) out[d.board]=d.res; if(got%5===0&&!(await save())) w.terminate(); };
  w.onerror=()=>{ try{ w.terminate(); }catch(e){} };
  w.postMessage({boards:hands.map(h=>({board:h.board,deal:h.deal,vulnerable:h.vulnerable}))});
}
window.tdcImportGo=async function(){
  const I=TDC.imp||{}, x=I.res, msg=document.getElementById('impMsg'), go=document.getElementById('impGo');
  if(!x||!x.n){ toast('❌ '+L('Choose the results file')); return; }
  const name=String(I.name||'').trim()||L('Tournament');
  const at=new Date((I.date||new Date().toISOString().slice(0,10))+'T20:00:00'); const iso=isNaN(at)?new Date().toISOString():at.toISOString();
  if(go) go.disabled=true;
  const played=new Set(Object.keys(x.boards).map(k=>+k.split('_')[2]));
  const hands=(I.hands||[]).filter(h=>played.has(+h.board)).map(h=>({board:String(h.board),deal:h.deal,vulnerable:h.vulnerable||getVuln(+h.board),dealer:h.dealer||'NESW'[(+h.board-1)%4]}));
  const keys=Object.keys(x.movements), R=Math.max(1,...keys.map(k=>+k.split('_')[0])), T=Math.max(1,...keys.map(k=>+k.split('_')[1]));
  const state={name,movement:'howell',status:'finished',tableCount:T,roundCount:R,totalBoards:played.size,_startedAt:iso,_finishedAt:iso,_imported:Date.now()};
  // the hand file's own tables (with their par); the boards without one worked out afterwards
  const dd={}, B=window.BGDD;
  if(B) for(const h of hands){ const t=(I.ort||{})[h.board]; if(t) try{ dd[h.board]={t,par:B.par(t,B.vulOf(+h.board,h.vulnerable))}; }catch(e){} }
  const rec={state,boards:x.boards,pairs:x.pairs,movements:x.movements,hands,dd,finished:iso};
  const arc=await archivesFresh(), old=arc.findIndex(a=>a&&a.state&&a.state._imported&&a.state.name===name&&a.finished===iso);
  if(old>=0) arc.splice(old,1,rec); else arc.unshift(rec);
  await setArchives(arc);
  addLog('ok','Tournament brought in',name+' · '+x.n+' results');
  const todo=hands.filter(h=>!dd[h.board]);
  closeModal(); toast('✅ '+L('Added to results')+': '+name+(todo.length?' · ⏳ '+L('Double dummy'):''));
  if(TDC.v==='hist') drawHist();
  impDD(todo,state._imported);
};

})();
