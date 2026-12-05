// ══════════════════════════════════════════════════════
//  THEME
// ══════════════════════════════════════════════════════
// the clubs program looks like the BridgeScore everywhere (its green on light); only the results screen on a TV keeps the dark theme
(function(){const scr=new URLSearchParams(location.search).get('role')==='screen';const t=scr?(localStorage.getItem('bmTheme')||'dark'):'light';document.documentElement.setAttribute('data-theme',t);if(!scr)document.documentElement.setAttribute('data-bs','1');})();
window.toggleTheme=function(){const h=document.documentElement;const n=h.getAttribute('data-theme')==='dark'?'light':'dark';h.setAttribute('data-theme',n);localStorage.setItem('bmTheme',n);};

// ══════════════════════════════════════════════════════
//  DATA LAYER
// ══════════════════════════════════════════════════════
// ── Firebase REST DB ──
// the club tournaments live in BridgePlay's database (gate/…), see bridge-auth.js
const FB_BASE=window.GATE_BASE;
let CLUB_ID=null;   // resolved by initClubGate() before login is usable
let CLUB_NAME=null; // human-readable club name, set once club info is loaded
let FBURL=null;     // = FB_BASE + '/clubs/' + CLUB_ID + '/bm', set in setClub()
const _cache={};
const _known={};   // each key as this device last read or wrote it (what a diff write compares with)

// ── Offline write queue ──
// Each entry keeps the address without the sign-in token; a fresh token is added when it is sent
// (a token runs out after an hour, so a stored one would be refused).
const _writeQueue=[];
let _queueProcessing=false;
const _bare=u=>String(u||'').replace(/\?auth=.*$/,'');
async function _processQueue(){
  if(_queueProcessing||!_writeQueue.length)return;   // (navigator.onLine is not trusted: a try tells)
  _queueProcessing=true; if(_writeQueue.length) window._qWasLong=true;
  while(_writeQueue.length){
    const {url,method,body}=_writeQueue[0];
    try{
      const token=await authToken();
      const r=await fetch(_bare(url)+(token?'?auth='+token:''),{method,headers:{'Content-Type':'application/json'},body});
      if(r.status===401) toast('❌ Not allowed — please log in again');
      _writeQueue.shift();
      try{localStorage.setItem('bm_writeQueue',JSON.stringify(_writeQueue));}catch(e){}
    }catch(e){break;}
  }
  _queueProcessing=false; _queueBadge();
  if(!_writeQueue.length&&window._qWasLong){ window._qWasLong=false; toast('✅ '+(window.i18nText?i18nText('Sent'):'Sent')); }
}
// Restore queue from localStorage on startup
try{const q=JSON.parse(localStorage.getItem('bm_writeQueue')||'[]');if(Array.isArray(q))_writeQueue.push(...q.map(x=>({...x,url:_bare(x.url)})));}catch(e){}
function _queue(url,method,body){
  url=_bare(url);
  // a whole value written again replaces the one still waiting (only the last counts)
  if(method==='PUT'||method==='DELETE'){ for(let i=_writeQueue.length-1;i>=0;i--) if(_writeQueue[i].url===url&&_writeQueue[i].method!=='PATCH') _writeQueue.splice(i,1); }
  _writeQueue.push({url,method,body});
  try{localStorage.setItem('bm_writeQueue',JSON.stringify(_writeQueue));}catch(e){}
  _queueBadge();
}
// what is still waiting to be sent: shown on the screen until it has gone (scores entered without a connection)
function _queueBadge(){
  let el=document.getElementById('bmQueue');
  if(!_writeQueue.length){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='bmQueue'; el.className='bm-queue'; document.body.appendChild(el); }
  el.textContent='⏳ '+(window.i18nText?i18nText('Waiting for the connection: {0} to send').replace('{0}',_writeQueue.length):'Waiting for the connection: '+_writeQueue.length+' to send');
}
// sent again every few seconds while anything waits (a weak connection may never say it is back), on coming back to
// the screen, and at the start (what a closed page left)
setInterval(()=>{ if(_writeQueue.length) _processQueue(); },8000);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&_writeQueue.length) _processQueue(); });
setTimeout(()=>{ _queueBadge(); _processQueue(); },1500);
window.addEventListener('online',()=>{
  const b=document.getElementById('connBadge');
  if(b){b.style.background='var(--greendim)';b.style.color='var(--green)';b.textContent='🟢 Online';}
  _processQueue();
  toast('✅ Back online — syncing...');
});
window.addEventListener('offline',()=>{
  const b=document.getElementById('connBadge');
  if(b){b.style.background='var(--reddim)';b.style.color='var(--red)';b.textContent='🔴 Offline';}
  toast('⚠️ Offline — changes queued locally');
});

// ── PWA: register service worker for app-shell offline caching ──
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('service-worker.js').catch(()=>{
      // service-worker.js not deployed alongside index.html — app still works online-only
    });
  });
}

// The sign-in token (firebase-init.js is a module and loads a moment after this file: wait for it)
async function authToken(){
  for(let i=0;i<100&&!window._getAuthToken;i++) await new Promise(r=>setTimeout(r,50));
  try{ return window._getAuthToken ? await window._getAuthToken() : null; }catch(e){ return null; }
}
async function fbUrl(path){
  const token=await authToken();
  return FBURL+path+(token?('?auth='+token):'');
}
// Root-level (club-independent) requests: /clubs/*, /superadmin/*, /sess/*
// fetch that gives up after ms (a read that never answers shows a warning instead of nothing)
async function fetchT(url,opts={},ms=12000){
  const c=new AbortController(), t=setTimeout(()=>c.abort(),ms);
  try{ return await fetch(url,{...opts,signal:c.signal}); }catch(e){ throw (e&&e.name==='AbortError')?new Error('timeout'):e; }finally{ clearTimeout(t); }
}
async function fbRootUrl(path){
  const token=await authToken();
  return FB_BASE+path+(token?('?auth='+token):'');
}
// Text from the database is shown inside the page: < > " ' are replaced by look-alike characters,
// so a name can never become HTML or a script.
const _SAFE={'<':'‹','>':'›','"':'”',"'":'’'};
function cleanData(v){
  if(typeof v==='string') return v.replace(/[<>"']/g,c=>_SAFE[c]);
  if(Array.isArray(v)) return v.map(cleanData);
  if(v&&typeof v==='object'){const o={};for(const k in v)o[k]=cleanData(v[k]);return o;}
  return v;
}
// The member list (number → "First Last", loaded by the super admin from the federation's .mcd file): a player
// types their member number and their name comes from there; a name can also be typed as it is.
// the WhatsApp logo and an SMS speech bubble for the buttons that send a message
const ICON_WA='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41z"/></svg>';
const ICON_SMS='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" d="M4 2.8h16A2.2 2.2 0 0 1 22.2 5v10.2a2.2 2.2 0 0 1-2.2 2.2H9.6L5 21.2v-3.8H4a2.2 2.2 0 0 1-2.2-2.2V5A2.2 2.2 0 0 1 4 2.8z"/><text x="12" y="12.9" font-size="7.4" font-weight="900" text-anchor="middle" fill="currentColor" font-family="Arial,Helvetica,sans-serif">SMS</text></svg>';
const _members={};
// the member list of this club's federation: NBF (Norway, /members) or TBF (Turkey, /membersTbf)
const memberList=()=>(typeof CLUB_INFO!=='undefined'&&CLUB_INFO&&CLUB_INFO.fed==='tbf')?'/membersTbf/':'/members/';
// the whole member list of this club's federation (fetched once), for finding a member by name
let _memberAll=null, _memberAllOf='';
const foldName=s=>String(s||'').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
async function memberSearch(q){
  const words=foldName(q).split(/\s+/).filter(Boolean); if(!words.length) return [];
  const list=memberList();
  if(!_memberAll||_memberAllOf!==list){ try{ const r=await fetch(await fbRootUrl(list.slice(0,-1)+'.json')); const v=r.ok?await r.json():null; _memberAll=Object.entries(v||{}).filter(([,n])=>typeof n==='string').map(([num,n])=>[num,n,foldName(n)]); _memberAllOf=list; }catch(e){ return []; } }
  // every word the start of one of the name's words; the same person once (a number with and without its leading zero)
  const seen=new Set(), out=[];
  for(const [num,n,f] of _memberAll){ const parts=f.split(/[\s-]+/); if(!words.every(w=>parts.some(p=>p.startsWith(w)))) continue; const key=num.replace(/^0+/,'')+'|'+f; if(seen.has(key)) continue; seen.add(key); out.push({num,name:cleanData(n)}); if(out.length>=8) break; }
  return out;
}
// a number not in the list, with the name the player typed: kept for the next time (only a new number)
async function addMember(num,name){ if(typeof bgTestOn==="function"&&bgTestOn()) return;   // a test tournament adds nobody to the real member list
  _members[num]=name; try{ await fetch(await fbRootUrl(memberList()+num+'.json'),{method:'PUT',body:JSON.stringify(name)}); }catch(e){} }
async function memberName(num){
  num=String(num||'').trim();
  if(!/^\d{1,8}$/.test(num)) return null;
  if(num in _members) return _members[num];
  try{ const r=await fetch(await fbRootUrl(memberList()+num+'.json')); const v=r.ok?await r.json():null; _members[num]=typeof v==='string'?cleanData(v):null; }
  catch(e){ return null; }
  return _members[num];
}
// a name box marked data-member: a number typed into it becomes the member's name (the number stays when unknown)
document.addEventListener('change',async e=>{
  const el=e.target; if(!el||!el.matches||!el.matches('input[data-member]')) return;
  const v=el.value.trim(); if(!/^\d{1,8}$/.test(v)) return;
  const n=await memberName(v);
  if(n&&el.value.trim()===v){ el.value=n; el.dispatchEvent(new Event('input',{bubbles:true})); }
  else if(!n) toast('❓ '+v);
});
const DB={
  async get(k){
    try{const url=await fbUrl('/'+k+'.json');const r=await fetch(url,{cache:'no-store'});
      if(!r.ok)return _cache[k]||null;
      let v=cleanData(await r.json());if(k==='hands'&&v)v=(Array.isArray(v)?v:Object.values(v)).filter(Boolean);_cache[k]=v;_known[k]=v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;return v;
    }catch(e){return _cache[k]||null;}
  },
  async set(k,v){
    _cache[k]=v; _known[k]=v&&typeof v==='object'?JSON.parse(JSON.stringify(v)):v;
    const url=await fbUrl('/'+k+'.json');
    if(!navigator.onLine){_queue(url,'PUT',JSON.stringify(v));return;}
    try{
      const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});
      if(r.status===401) toast('❌ Not allowed — please log in again');
    }
    catch(e){
      console.warn('FB write fail, queuing',k);
      _queue(url,'PUT',JSON.stringify(v));
    }
  },
  /* a map (boards, approvals, table locks) written as only what changed since this device last saw it: one PATCH with
     the changed entries (null for one removed). Two tables saving at once, or a phone that was offline sending its
     scores later, no longer write each other's over. An empty map clears it (PUT). */
  async setDiff(k,v){
    const prev=_known[k];
    if(!v||typeof v!=='object'||!Object.keys(v).length||!prev||typeof prev!=='object') return this.set(k,v);
    const d={}; for(const x of Object.keys(v)) if(JSON.stringify(v[x])!==JSON.stringify(prev[x])) d[x]=v[x]===undefined?null:v[x];
    for(const x of Object.keys(prev)) if(!(x in v)) d[x]=null;
    _cache[k]=v; _known[k]=JSON.parse(JSON.stringify(v));
    if(!Object.keys(d).length) return;
    const url=await fbUrl('/'+k+'.json'), body=JSON.stringify(d);
    if(!navigator.onLine){ _queue(url,'PATCH',body); return; }
    try{ const r=await fetch(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body}); if(r.status===401) toast('❌ Not allowed — please log in again'); }
    catch(e){ _queue(url,'PATCH',body); }
  },
  async del(k){
    delete _cache[k];
    const url=await fbUrl('/'+k+'.json');
    if(!navigator.onLine){_queue(url,'DELETE',null);return;}
    try{
      const r=await fetch(url,{method:'DELETE'});
      if(r.status===401) toast('❌ Not allowed — please log in again');
    }
    catch(e){_queue(url,'DELETE',null);}
  },
  /* live: one stream for each key (Firebase's own, server-sent events) — the value comes once, then only what changes;
     every caller of the same key shares it. A stream that cannot be opened (an old browser, a refused one) falls back to
     reading the key again every few seconds */
  subscribe(k,cb){
    const S=_streams[k]||(_streams[k]={cbs:[],last:undefined});
    S.cbs.push(cb);
    if(S.cbs.length>1){ if(S.last!==undefined) try{ cb(_cache[k]); }catch(e){} return; }
    _streamOpen(k);
  }
};
const _streams={};
const _emit=(k,v)=>{ const S=_streams[k]; v=cleanData(v); if(k==='hands'&&v)v=(Array.isArray(v)?v:Object.values(v)).filter(Boolean);
  const j=JSON.stringify(v); if(j===S.last) return; S.last=j; _cache[k]=v; _known[k]=v&&typeof v==='object'?JSON.parse(j):v; S.cbs.forEach(f=>{ try{ f(v); }catch(e){ console.warn(e); } }); };
// a change at a path (Firebase's "put"/"patch"): the value with that part replaced (null removes it)
function _setPath(root,path,data){
  const seg=String(path||'/').split('/').filter(Boolean);
  if(!seg.length) return data;
  const top=root&&typeof root==='object'?(Array.isArray(root)?root.slice():{...root}):{};
  let o=top;
  for(let i=0;i<seg.length-1;i++){ const c=o[seg[i]]; o[seg[i]]=c&&typeof c==='object'?(Array.isArray(c)?c.slice():{...c}):{}; o=o[seg[i]]; }
  const last=seg[seg.length-1]; if(data===null) delete o[last]; else o[last]=data;
  return top;
}
// a phone opens at most 6 connections at once to one address, and every open stream holds one for good: with 8 streams no
// other read or save got through (the club info / logo windows never opened). So only these few are streams; the
// other keys are read again every few seconds
const _LIVE={state:1,boards:1,tdcalls:1};
function _streamOpen(k){
  const S=_streams[k]; if(S.poll) return;
  if(typeof EventSource==='undefined'||!_LIVE[k]){ _pollStart(k); return; }
  (async()=>{
    let es, val=null, got=false;
    try{ es=new EventSource(await fbUrl('/'+k+'.json')); }catch(e){ _pollStart(k); return; }
    S.es=es;
    const again=ms=>{ try{ es.close(); }catch(e){} if(S.es!==es) return; S.es=null; setTimeout(()=>_streamOpen(k),ms); };
    es.addEventListener('put',e=>{ try{ const d=JSON.parse(e.data); val=_setPath(val,d.path,d.data); got=true; S.fails=0; _emit(k,val); }catch(x){} });
    es.addEventListener('patch',e=>{ try{ const d=JSON.parse(e.data), base=d.path==='/'?'':d.path; for(const [kk,vv] of Object.entries(d.data||{})) val=_setPath(val,base+'/'+kk,vv); S.fails=0; _emit(k,val); }catch(x){} });
    // the sign-in ran out (an hour): the stream again with a fresh one
    es.addEventListener('auth_revoked',()=>again(300));
    // refused (no right to read it, or the stream is not allowed): read it as before
    es.addEventListener('cancel',()=>{ try{ es.close(); }catch(e){} S.es=null; _pollStart(k); });
    // cut (the phone slept, the network went): opened again with a fresh sign-in; after repeated failures with nothing
    // received, the old way
    es.onerror=()=>{ S.fails=(S.fails||0)+1; if(!got&&S.fails>=4){ try{ es.close(); }catch(e){} S.es=null; _pollStart(k); return; } again(Math.min(30000,1500*S.fails)); };
  })();
}
function _pollStart(k){
  const S=_streams[k]; if(S.poll) return; S.poll=true;
  const poll=async()=>{
    try{ const r=await fetch(await fbUrl('/'+k+'.json'),{cache:'no-store'}); if(r.ok) _emit(k,await r.json()); }catch(e){}
    setTimeout(poll,k==='playerdb'?60000:document.hidden?15000:_LIVE[k]?4000:5000);
  };
  poll();
}
// back on the screen (a phone that slept): the streams that were cut are opened at once
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState!=='visible') return; for(const k of Object.keys(_streams)){ const S=_streams[k]; if(!S.poll&&(!S.es||S.es.readyState===2)){ S.fails=0; _streamOpen(k); } } });
const getState=()=>_cache['state']||{name:'Bridge Tournament',tableCount:0,boardsPerRound:3,totalBoards:0,roundCount:0,currentRound:0,status:'setup',movement:'mitchell',phantom:false,scoring:'MP'};
const setState=s=>DB.set('state',s);
const getPairs=()=>_cache['pairs']||{};
const setPairs=p=>DB.set('pairs',p);
const getBoards=()=>_cache['boards']||{};
const setBoards=b=>DB.setDiff('boards',b);   // only the boards that changed: another table's new score is never written over
const getMovements=()=>_cache['movements']||{};
const setMovements=m=>DB.set('movements',m);
const getLogs=()=>_cache['logs']||[];
const getArchives=()=>_cache['archives']||[];
const setArchives=a=>DB.set('archives',a);
// the archive is changed from its newest copy in the database: another device (or an older window) may have changed it
// since this one loaded it, and writing an old copy back brought deleted tournaments back. A tournament is found by its
// end time and name, not by its place in a list that may be old.
const arcKey=a=>a?String(a.finished||(a.state&&a.state._finishedAt)||'')+'|'+String((a.state&&a.state.name)||''):'';
async function archivesFresh(){
  let v;
  try{ const r=await fetch(await fbUrl('/archives.json'),{cache:'no-store'}); if(!r.ok) return getArchives()||[]; v=cleanData(await r.json()); }
  catch(e){ return getArchives()||[]; }
  const A=Array.isArray(v)?v.filter(Boolean):Object.values(v||{}).filter(Boolean);
  _cache['archives']=A; return A;
}
// change one archived tournament (fn gets the fresh list and its place); its new place is returned (-1: it is gone)
async function archiveChange(key,fn){
  const A=await archivesFresh(), j=A.findIndex(a=>arcKey(a)===key);
  if(j<0) return -1;
  fn(A,j); await setArchives(A);
  return A.findIndex(a=>arcKey(a)===key);
}
const getApprovals=()=>_cache['approvals']||{};
const setApprovals=a=>DB.setDiff('approvals',a);

async function preloadCache(){
  const keys=['state','pairs','boards','movements','logs','archives','approvals','tableLocks','playerdb','hands','dd'];
  await Promise.all(keys.map(k=>DB.get(k)));
}

function addLog(type,msg,detail=''){
  const l=getLogs();l.unshift({id:Date.now(),type,msg,detail,time:new Date().toLocaleTimeString()});
  if(l.length>300)l.splice(300);DB.set('logs',l);
}

// ══════════════════════════════════════════════════════
//  BRIDGE SCORING
// ══════════════════════════════════════════════════════
const SUIT_VAL={'♣':20,'♦':20,'♥':30,'♠':30,'NT':30};
const SUIT_FIRST={'♣':20,'♦':20,'♥':30,'♠':30,'NT':40};

function calcScore(level,suit,declarer,result,vuln,doubled){
  const isNS=declarer==='N'||declarer==='S';
  const isVuln=(isNS&&(vuln==='NS'||vuln==='Both'))||(!isNS&&(vuln==='EW'||vuln==='Both'));
  const dbl=doubled==='XX'?4:doubled==='X'?2:1;
  if(result<0){
    const u=Math.abs(result);let pen=0;
    if(dbl===1){pen=u*(isVuln?100:50);}
    else if(dbl===2){if(!isVuln){pen=u===1?100:u===2?300:500+(u-3)*300;}else{pen=u===1?200:u===2?500:800+(u-3)*300;}}
    else{if(!isVuln){pen=u===1?200:u===2?600:1000+(u-3)*600;}else{pen=u===1?400:u===2?1000:1600+(u-3)*600;}}
    return isNS?-pen:pen;
  }
  let trick=SUIT_FIRST[suit]+(level-1)*SUIT_VAL[suit];
  if(dbl>1)trick*=dbl;
  const game=trick>=100;
  let bonus=game?(isVuln?500:300):50;
  if(level===6)bonus+=isVuln?750:500;
  if(level===7)bonus+=isVuln?1500:1000;
  if(dbl===2)bonus+=50;if(dbl===4)bonus+=100;
  let over=0;
  if(result>0){if(dbl===1)over=result*SUIT_VAL[suit];else if(dbl===2)over=result*(isVuln?200:100);else over=result*(isVuln?400:200);}
  const total=trick+over+bonus;
  return isNS?total:-total;
}

function getVuln(boardNo){
  const v=['None','NS','EW','Both','NS','EW','Both','None','EW','Both','None','NS','Both','None','NS','EW'];
  return v[(boardNo-1)%16];
}

// IMP table
const IMP_TABLE=[15,45,85,125,165,215,265,315,365,425,495,595,745,895,1095,1295,1495,1745,1995,2245,2495,2995,3495,3995];
function scoreToIMP(diff){
  const d=Math.abs(diff);let imp=0;
  for(let i=0;i<IMP_TABLE.length;i++){if(d<IMP_TABLE[i]){imp=i;break;}if(i===IMP_TABLE.length-1)imp=24;}
  return diff>=0?imp:-imp;
}

// ══════════════════════════════════════════════════════
//  MATCHPOINT CALCULATION
// ══════════════════════════════════════════════════════
// every tournament is scored in MP and IMP together (a team match only in IMP)
// every tournament is scored in both MP and IMP; a team match in IMPs
const scoringShows=()=>{ const team=getState().movement==='team'; return { mp: !team, imp: true, byImp: team }; };
const scoringName=s=>s&&s.movement==='team'?'IMP':'IMP - MP';
const fmtImp=v=>{ const x=Math.round((v||0)*10)/10; return (x>0?'+':'')+x.toFixed(1); };
// the TD's adjusted scores: average plus (60%), average (50%), average minus (40%), nothing
const ADJ_PCT={'A+':0.6,'A':0.5,'A-':0.4,'0':0};
const ADJ_IMP={'A+':3,'A':0,'A-':-3,'0':-8};
function calcMP(B,M){
  const boards=B||getBoards();const movements=M||getMovements();
  const boardScores={};
  Object.entries(boards).forEach(([key,b])=>{
    if(b.status!=='done')return;
    const[t,r,bn]=key.split('_');
    // Group by physical board number only — the same board travels between
    // tables across rounds (e.g. Board 1 is played at a different table each
    // round), so comparisons must span all rounds, not just within one round.
    const groupKey=bn;
    if(!boardScores[groupKey])boardScores[groupKey]=[];
    const m=movements[r+'_'+t]||{};
    if(b.notPlayed)return;   // not played: the pairs play one board fewer
    if(typeof b.nsScore!=='number'){ if(b.adjusted&&ADJ_PCT[b.nsScore]!=null) boardScores[groupKey].push({ns:m.ns,ew:m.ew,adj:[b.nsScore,b.ewScore]}); return; }
    boardScores[groupKey].push({ns:m.ns,ew:m.ew,nsScore:b.nsScore});
  });
  const pairMP={};
  const add=(id,mp,top,imp)=>{ if(!id)return; if(!pairMP[id])pairMP[id]={mp:0,boards:0,top:0,imp:0}; pairMP[id].mp+=mp;pairMP[id].boards++;pairMP[id].top+=top;pairMP[id].imp+=imp; };
  Object.entries(boardScores).forEach(([,all])=>{
    // an adjusted score (TD): its percentage of the board's top, ±3 IMPs (average plus / minus)
    const scores=all.filter(x=>!x.adj), n=scores.length, atop=Math.max(2,(n-1)*2);
    all.filter(x=>x.adj).forEach(x=>{ const [a,b]=x.adj; add(x.ns,ADJ_PCT[a]*atop,atop,ADJ_IMP[a]); add(x.ew,(ADJ_PCT[b]!=null?ADJ_PCT[b]:ADJ_PCT[a])*atop,atop,ADJ_IMP[b]!=null?ADJ_IMP[b]:ADJ_IMP[a]); });
    if(n<2)return;
    const top=(n-1)*2;
    scores.forEach(s=>{
      let nsMP=0,ewMP=0,nsIMP=0;
      scores.forEach(s2=>{
        if(s===s2)return;
        if(s.nsScore>s2.nsScore){nsMP+=2;}
        else if(s.nsScore===s2.nsScore){nsMP+=1;ewMP+=1;}
        else{ewMP+=2;}
        nsIMP+=scoreToIMP(s.nsScore-s2.nsScore);
      });
      nsIMP/=(n-1);   // cross-IMPs, averaged over the other results
      if(s.ns){if(!pairMP[s.ns])pairMP[s.ns]={mp:0,boards:0,top:0,imp:0};pairMP[s.ns].mp+=nsMP;pairMP[s.ns].boards++;pairMP[s.ns].top+=top;pairMP[s.ns].imp+=nsIMP;}
      if(s.ew){if(!pairMP[s.ew])pairMP[s.ew]={mp:0,boards:0,top:0,imp:0};pairMP[s.ew].mp+=ewMP;pairMP[s.ew].boards++;pairMP[s.ew].top+=top;pairMP[s.ew].imp-=nsIMP;}
    });
  });
  return pairMP;
}

// ══════════════════════════════════════════════════════
//  MOVEMENT GENERATORS
// ══════════════════════════════════════════════════════
function generateMitchell(tableCount, boardsPerRound, hasPhantom, totalBoards, maxRounds){
  // an odd number of pairs: one table more, its last East-West pair the phantom (who meets it sits out that round)
  const T=tableCount+(hasPhantom?1:0), movements={}, pairs={};
  for(let i=1;i<=T;i++) pairs['ns_'+i]={id:'ns_'+i,name:'NS '+i,dir:'NS',startTable:i,isPhantom:false};
  for(let i=1;i<=T;i++) pairs['ew_'+i]={id:'ew_'+i,name:'EW '+i,dir:'EW',startTable:i,isPhantom:false};
  if(hasPhantom) pairs['ew_'+T]={id:'ew_'+T,name:'Phantom',dir:'EW',startTable:T,isPhantom:true};
  // North-South stay, East-West move up a table, the boards down a table. With an even number of tables East-West would
  // meet boards they have played: after half the rounds they skip a table, and one round fewer is played (skip Mitchell)
  const even=T%2===0, rounds=Math.min(even?T-1:T, maxRounds||T);   // the TD may stop it early (the total boards)
  for(let r=1;r<=rounds;r++){
    const skip=even&&r>T/2?1:0;
    for(let t=1;t<=T;t++){
      const ewIdx=((t-1+(r-1)+skip)%T)+1;
      const boardSet=((t-r)%T+T)%T;
      const boardStart=boardSet*boardsPerRound+1;
      movements[r+'_'+t]={ns:'ns_'+t,ew:'ew_'+ewIdx,boardStart,boardEnd:boardStart+boardsPerRound-1};
    }
  }
  return{movements,pairs,rounds,tableCount:T,totalBoards:T*boardsPerRound};
}

/* Howell: every pair meets every other pair once, and nobody plays the same boards twice.
   n pairs (with an odd number of pairs a phantom is added: its opponent sits out that round) play n-1 rounds.
   Pairs 0..m-1 (m = n-1) sit round a circle plus one pair "∞". A starter splits 1..m-1 into k = (m-1)/2 couples
   {x, y} whose differences ±(x−y) cover 1..m-1 once; in round r, ∞ plays r and every couple plays as {x+r, y+r}, with board set a + r (∞'s match: a0 + r).
   With all a different and {a0} ∪ {a-x, a-y} covering 0..m-1, every round has different sets at its tables
   (boards move between tables) and every pair plays every set once (a Room square, found by a short search).
   None exists for 2 and 3 tables: there all tables play the same set each round, so each table needs its own
   copy of the boards. */
// first the quick pattern (couples {d, m-d}), which works for nearly every size; then any couples
function howellPatterned(m){
  const k=(m-1)/2, h=new Array(k+1).fill(-1), cover=new Array(m).fill(false), usedH=new Array(m).fill(false);let steps=0;
  const go=d=>{
    if(++steps>2e6)return false;
    if(d>k){const left=cover.indexOf(false);if(left<0||usedH[left])return false;h[0]=left;return true;}
    for(let v=0;v<m;v++){const a=(v+d)%m,b=(v-d+m)%m;if(usedH[v]||cover[a]||cover[b])continue;usedH[v]=cover[a]=cover[b]=true;h[d]=v;if(go(d+1))return true;usedH[v]=cover[a]=cover[b]=false;}
    return false;
  };
  return go(1)?[{x:0,y:null,a:h[0]},...Array.from({length:k},(_,i)=>({x:i+1,y:m-i-1,a:h[i+1]}))]:null;
}
function howellPlan(m){
  if(m<7)return null;
  const quick=howellPatterned(m);if(quick)return quick;
  const k=(m-1)/2, paired=new Array(m).fill(false), cover=new Array(m).fill(false), usedA=new Array(m).fill(false), usedD=new Array(m).fill(false), plan=[];
  paired[0]=true;let steps=0;
  const go=()=>{
    if(++steps>3e6)return false;
    let x=paired.indexOf(false);
    if(x<0){const a0=cover.indexOf(false);if(a0<0||usedA[a0])return false;plan.unshift({x:0,y:null,a:a0});return true;}
    paired[x]=true;
    for(let y=x+1;y<m;y++){
      const d1=(y-x+m)%m,d2=(x-y+m)%m;   // the couples' differences cover 1..m-1 once: everyone meets everyone once
      if(paired[y]||usedD[d1]||usedD[d2])continue;paired[y]=true;usedD[d1]=usedD[d2]=true;
      for(let a=0;a<m;a++){
        const p=(a-x+m)%m,q=(a-y+m)%m;
        if(usedA[a]||cover[p]||cover[q])continue;
        usedA[a]=cover[p]=cover[q]=true;plan.push({x,y,a});
        if(go())return true;
        plan.pop();usedA[a]=cover[p]=cover[q]=false;
      }
      paired[y]=false;usedD[d1]=usedD[d2]=false;
    }
    paired[x]=false;return false;
  };
  return go()?plan:null;
}
// Howell, or Barometer (same=true: every table plays the same boards each round, one copy of the boards per table).
// Pair 1 is the circle's fixed point: it stays at table 1, North-South, every round (e.g. a player in a wheelchair).
// the matches of a shortened Howell (the TD's total boards): R rounds, R board sets — each round's tables play different sets
// (a Howell design H(R, pairs); more tables than rounds, or none exists: a set at two tables, from copies), no pair plays a set
// twice or meets a pair twice. Worked out ahead for the usual sizes (HOWELL_CUT, scratchpad pre.js), else searched here.
// rounds: [[A,B,set],…] per round, or null
function howellCut(m,R,real,pid){
  const P=real, key=P+'_'+R, T=Math.floor(P/2), id=i=>'p'+(i+1);
  let rs=null, copies=false;
  const pre=typeof HOWELL_CUT!=='undefined'&&HOWELL_CUT[key];
  if(pre) rs=pre.split('.').map(r=>{ const a=[]; for(let i=0;i<r.length;i+=3) a.push([parseInt(r[i],36),parseInt(r[i+1],36),parseInt(r[i+2],36)]); return a; });
  if(!rs){ const cap=Math.ceil(T/R); rs=howellCutSearch(P,R,cap,900)||howellCutSearch(P,R,cap+1,900); }
  if(!rs) return null;
  copies=rs.some(rd=>new Set(rd.map(x=>x[2])).size<rd.length);   // a set at two tables in a round: its boards dealt twice
  // pair 1 at table 1
  const out=rs.map(rd=>{ const x=rd.map(([a,b,s])=>[id(a),id(b),s]); x.sort((u,v)=>(v[0]==='p1'||v[1]==='p1')-(u[0]==='p1'||u[1]==='p1')); return x; });
  out.copies=copies; return out;
}
function howellCutSearch(P,R,cap,budget){
  let x=P*131+R*7+cap; const rnd=()=>((x=Math.imul(x^x>>>15,0x2c1b3c6d)+0x6d2b79f5|0)>>>0)/4294967296;
  const N=P+(P%2), m=N-1, ph=P%2?N-1:-1, t0=Date.now();
  for(let tryN=0;tryN<300&&Date.now()-t0<budget;tryN++){
    const lab=[...Array(N).keys()].sort(()=>rnd()-.5), rr=[...Array(m).keys()].sort(()=>rnd()-.5).slice(0,R), E=[];
    rr.forEach((r0,r)=>{ E.push([lab[m],lab[r0],r]); for(let i=0;i<(m-1)/2;i++) E.push([lab[(r0+i+1)%m],lab[(r0-i-1+m)%m],r]); });
    const EE=E.filter(([a,b])=>a!==ph&&b!==ph), pu=Array.from({length:N},()=>new Array(R).fill(0)), rc=Array.from({length:R},()=>new Array(R).fill(0)), col=new Array(EE.length).fill(-1);
    let steps=0;
    const ok=(e,s)=>{ const [a,b,r]=EE[e]; return !pu[a][s]&&!pu[b][s]&&rc[r][s]<cap; };
    const go=n=>{
      if(n===EE.length) return true; if(++steps>30000) return false;
      let be=-1,bc=1e9;
      for(let e=0;e<EE.length;e++){ if(col[e]>=0) continue; let c=0; for(let s=0;s<R;s++) if(ok(e,s)) c++; if(c<bc){ bc=c; be=e; if(!c) return false; } }
      const [a,b,r]=EE[be], ss=[...Array(R).keys()].filter(s=>ok(be,s)).sort(()=>rnd()-.5);
      for(const s of ss){ col[be]=s; pu[a][s]=pu[b][s]=1; rc[r][s]++; if(go(n+1)) return true; col[be]=-1; pu[a][s]=pu[b][s]=0; rc[r][s]--; }
      return false;
    };
    if(go(0)){ const out=Array.from({length:R},()=>[]); EE.forEach((e,i)=>out[e[2]].push([e[0],e[1],col[i]])); out.exact=cap===1; return out; }
  }
  return null;
}
function generateHowell(tableCount, boardsPerRound, totalBoards, hasPhantom, same){
  const movements={};const pairs={};
  const real=tableCount*2+(hasPhantom?1:0), n=real+(real%2), m=n-1, k=(m-1)/2;
  for(let i=1;i<=real;i++) pairs['p'+i]={id:'p'+i,name:'Pair '+i,dir:'',startTable:0,isPhantom:false};
  const rounds=boardsPerRound>0?Math.min(m,Math.floor(totalBoards/boardsPerRound)):m;
  const plan=same?null:howellPlan(m);   // null: Barometer, or 2–3 tables: every table plays the same boards
  // ∞ (always table 1) → pair 1, circle position v → pair v+2 (the last one is the phantom when the number of pairs is odd)
  const pid=v=>v===m?'p1':(v+2<=real?'p'+(v+2):null);
  const nsN={}, setNo={}; let nSets=0;   // how often each pair has sat North-South: the one with fewer sits North-South
  // a Howell stopped early (the TD's total boards, the user 2026-12-05: not everyone need meet everyone): only as many
  // board sets as rounds, so the boards dealt are the boards each pair plays; each round's tables still play different sets
  // (more tables than rounds: a set at two tables, from copies), and no pair plays a set twice
  const cut=!same&&m>=5&&rounds<m?howellCut(m,rounds,real,pid):null;
  if(cut) for(let r=0;r<rounds;r++){
    let table=0; const seen={};
    for(const [A,B,set] of cut[r]){
      table++;
      const flip=A==='p1'?false:B==='p1'?true:(nsN[B]||0)<(nsN[A]||0);
      const ns=flip?B:A, ew=flip?A:B; nsN[ns]=(nsN[ns]||0)+1;
      const mv={ns,ew,boardStart:set*boardsPerRound+1,boardEnd:set*boardsPerRound+boardsPerRound};
      const c=seen[set]=(seen[set]||0)+1; if(c>1&&boardsPerRound>1) mv.off=Math.round((c-1)*boardsPerRound/2)%boardsPerRound;   // a copy: starts elsewhere in the set
      movements[(r+1)+'_'+table]=mv;
    }
  }
  if(cut) return{movements,pairs,rounds,copies:cut.copies,totalBoards:rounds*boardsPerRound};
  for(let r=0;r<rounds;r++){
    const matches=plan?plan.map((c,i)=>c.y==null?[m,r,c.a,i]:[(c.x+r)%m,(c.y+r)%m,c.a,i])
      :[[m,r,0,0],...Array.from({length:k},(_,i)=>[(r+i+1)%m,(r-i-1+m)%m,0,i+1])];
    let table=0;
    for(const [a,b,add,i] of matches){
      const A=pid(a),B=pid(b);
      if(!A||!B)continue;   // against the phantom: sits out this round
      table++;
      // a Howell stopped early (the TD's total boards) uses only some of the board sets: they are numbered 1, 2, 3 … in the order first played
      const set0=plan?(add+r)%m:r, set=setNo[set0]!=null?setNo[set0]:(setNo[set0]=nSets++);
      const boardStart=set*boardsPerRound+1;
      const boardEnd=boardStart+boardsPerRound-1;
      const flip=A==='p1'?false:B==='p1'?true:(nsN[B]||0)<(nsN[A]||0);   // pair 1 always North-South
      const ns=flip?B:A, ew=flip?A:B; nsN[ns]=(nsN[ns]||0)+1;
      movements[(r+1)+'_'+table]={ns,ew,boardStart,boardEnd};
    }
    // 2–3 tables (every table the same boards): each table starts on a different board of the set (the user, 2026-12-05)
    if(!plan&&!same&&boardsPerRound>1) for(let t=2;t<=table;t++){ const o=Math.round((t-1)*boardsPerRound/table)%boardsPerRound; if(o) movements[(r+1)+'_'+t].off=o; }
  }
  return{movements,pairs,rounds,copies:!plan,totalBoards:nSets*boardsPerRound};
}

// ══════════════════════════════════════════════════════
//  SWISS MOVEMENT (v1 — even pair counts only, no bye/phantom)
// ══════════════════════════════════════════════════════

// Round 1: random seed pairing (only called once, by the admin who starts
// setup — no concurrency concern, so Math.random() here is safe).
function generateSwissRound1(pairCount, boardsPerRound, roundCount){
  const pairs={};
  const ids=[];
  for(let i=1;i<=pairCount;i++){ pairs['p'+i]={id:'p'+i,name:'Pair '+i,dir:'',startTable:0,isPhantom:false}; ids.push('p'+i); }
  for(let i=ids.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [ids[i],ids[j]]=[ids[j],ids[i]]; }
  ids.splice(ids.indexOf('p1'),1); ids.unshift('p1');   // pair 1 stays at table 1, North-South
  const movements={};
  // a half table (an odd number of pairs): the last pair drawn sits out this round; its boards do not count for it
  for(let m=0;m<Math.floor(pairCount/2);m++){
    const table=m+1;
    const a=ids[m*2], b=ids[m*2+1];
    const ns=a, ew=b; // round 1: arbitrary — first of the shuffled pair sits NS
    movements['1_'+table]={ns,ew,boardStart:1,boardEnd:boardsPerRound};
  }
  return{movements,pairs,rounds:roundCount};
}

// Current standings, best first. Reuses calcMP() — safe because Swiss board
// numbers never repeat across rounds, so calcMP's "group by board number"
// logic naturally compares the right instances (same round, different tables)
// without needing separate handling.
function calcSwissStandingsArray(){
  const pairMP=calcMP();
  const pairs=getPairs();
  const arr=Object.keys(pairs).filter(id=>!pairs[id].isPhantom).map(id=>{
    const d=pairMP[id]||{mp:0,top:0,boards:0};
    return{id, mp:d.mp||0, top:d.top||0, pct:(d.top>0?d.mp/d.top:0)};
  });
  arr.sort((a,b)=>b.pct-a.pct||(a.id<b.id?-1:1)); // deterministic tie-break by id
  return arr;
}

// Set of "pairA|pairB" keys (alphabetically sorted) for every match already played.
function getSwissPairingHistory(movements){
  const played=new Set();
  Object.values(movements).forEach(mv=>{
    if(mv.ns&&mv.ew)played.add([mv.ns,mv.ew].sort().join('|'));
  });
  return played;
}

// Greedy pairing down the standings list, skipping rematches where possible.
// Deterministic given the same standings+history — safe if two clients both
// trigger generation at the same time, since they'll compute the same result.
function pairSwissMatches(standings, history){
  const remaining=standings.map(s=>s.id);
  const matches=[];
  while(remaining.length>0){
    const a=remaining.shift();
    let idx=remaining.findIndex(b=>!history.has([a,b].sort().join('|')));
    if(idx===-1)idx=0; // everyone remaining already played `a` — forced rematch
    const b=remaining.splice(idx,1)[0];
    matches.push([a,b]);
  }
  return matches;
}

// the pairs that sat out a round so far (a half table): those not seated in that round
function swissByes(movements,ids){
  const rounds={}; for(const [k,m] of Object.entries(movements)){ const r=k.split('_')[0]; (rounds[r]=rounds[r]||new Set()).add(m.ns); rounds[r].add(m.ew); }
  const out=new Set(); for(const seated of Object.values(rounds)) for(const id of ids) if(!seated.has(id)) out.add(id);
  return out;
}
function generateSwissRoundMovements(roundNum, boardsPerRound){
  let standings=calcSwissStandingsArray();
  const history=getSwissPairingHistory(getMovements());
  // an odd number of pairs: the lowest-placed pair that has not sat out yet sits out this round (never twice while others have not)
  if(standings.length%2){
    const had=swissByes(getMovements(),standings.map(x=>x.id));
    let bi=-1; for(let i=standings.length-1;i>=0;i--){ if(standings[i].id!=='p1'&&!had.has(standings[i].id)){ bi=i; break; } }
    if(bi<0) bi=standings.length-1;
    standings=standings.filter((_,i)=>i!==bi);
  }
  const matches=pairSwissMatches(standings,history);
  // pair 1 stays at table 1, North-South (every table plays the same boards, so only the table numbers change)
  const fixed=matches.findIndex(p=>p.includes('p1'));
  if(fixed>0)matches.unshift(matches.splice(fixed,1)[0]);
  const movements={};
  const boardStart=(roundNum-1)*boardsPerRound+1;
  const boardEnd=boardStart+boardsPerRound-1;
  matches.forEach((pair,idx)=>{
    const table=idx+1;
    const[a,b]=pair;
    // Alternate direction by round parity for rough NS/EW balance over the session.
    const ns=a==='p1'?a:b==='p1'?b:roundNum%2===1?a:b;
    const ew=ns===a?b:a;
    movements[roundNum+'_'+table]={ns,ew,boardStart,boardEnd};
  });
  return movements;
}

// Auto-trigger: called from checkRoundComplete() whenever it detects the
// current round is fully done. Idempotent — if the next round's pairing
// already exists, it does nothing, so it's safe to call from multiple
// clients/polling ticks without producing duplicate/conflicting pairings.
let _swissGenerating=false;
async function maybeAdvanceSwissRound(){
  const s=getState();
  if(s.movement!=='swiss'||s.status!=='running'||s.online||_swissGenerating)return;   // online: BridgePlay makes the Swiss rounds
  const boards=getBoards();const movements=getMovements();
  let total=0,done=0;
  for(let t=1;t<=s.tableCount;t++){
    const m=movements[s.currentRound+'_'+t]||{};
    for(let b=m.boardStart||1;b<=(m.boardEnd||3);b++){
      total++;
      if(boards[t+'_'+s.currentRound+'_'+b]?.status==='done')done++;
    }
  }
  const allDone=total>0&&done>=total;
  const nextR=s.currentRound+1;
  if(!allDone||nextR>s.roundCount)return;
  if(movements[nextR+'_1'])return; // already generated by someone else
  _swissGenerating=true;
  try{
    const nextMovements=generateSwissRoundMovements(nextR,s.boardsPerRound);
    await setMovements({...movements,...nextMovements});
    addLog('ok','Swiss pairing generated','Round '+nextR);
  }catch(e){ console.error('Swiss pairing generation failed',e); }
  _swissGenerating=false;
}

// every table has played the round (a sit-out table left out): the next round starts without the director's word;
// read afresh, and only when the round is still the same one (two devices may try at once); the last round is not
// finished by itself
let _bgAutoNexting=false;
async function bgAutoNextRound(){
  if(_bgAutoNexting||(typeof bgTestOn==='function'&&bgTestOn())) return;
  _bgAutoNexting=true;
  try{
    const s=await DB.get('state'); if(!s||s.status!=='running'||s.online||!(s.currentRound<s.roundCount)) return;
    try{ const o=await DB.get('opt'); if(o&&o.nr) return; }catch(e){}   // the club's TD starts each round (Club settings → Next round)
    const boards=await DB.get('boards')||{}, movements=await DB.get('movements')||{}, pairs=await DB.get('pairs')||{};
    let total=0,done=0;
    for(let t=1;t<=s.tableCount;t++){
      const m=movements[s.currentRound+'_'+t]; if(!m) continue;
      if((pairs[m.ns]||{}).isPhantom||(pairs[m.ew]||{}).isPhantom) continue;
      for(let b=m.boardStart||1;b<=(m.boardEnd||3);b++){ total++; if(boards[t+'_'+s.currentRound+'_'+b]?.status==='done') done++; }
    }
    if(!total||done<total) return;
    const nextR=s.currentRound+1;
    if(s.movement==='swiss'&&!movements[nextR+'_1']){ await maybeAdvanceSwissRound(); if(!((await DB.get('movements'))||{})[nextR+'_1']) return; }
    const f=await DB.get('state'); if(!f||f.status!=='running'||f.currentRound!==s.currentRound) return;
    f.currentRound=nextR; f._roundStartedAt=new Date().toISOString(); await setState(f);
    addLog('ok','Round '+nextR+' started','');
  }catch(e){ console.warn('auto next round',e); }
  finally{ _bgAutoNexting=false; }
}

// a quick team match whose every board has been played at both tables: finished by the table that ends it (nobody needs to
// press Finish) — its result goes to the club's team matches, it leaves the list of tournaments being played
const quickArcId=s=>'q'+(Date.parse(s._startedAt||0)||Date.now());   // one id a match: two phones finishing at once add it once
const quickDone=(B,s,mv)=>{ let total=0,done=0; for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[s.currentRound+'_'+t]; if(!m) continue; for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){ total++; if((B[t+'_'+s.currentRound+'_'+b]||{}).status==='done') done++; } } return {total,done}; };
/* Social Bridge (2026-12-05): set up for 10 tables and 24 boards, nobody needs to know beforehand how many come; when it is
   finished the tables nobody played at are left out (the others numbered 1, 2, 3 …) and the boards after the last one played
   are dropped — the results and the archive show the evening as it was played */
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
let _bgQuickFinishing=false;
async function bgQuickFinish(){
  if(_bgQuickFinishing) return; _bgQuickFinishing=true;
  try{
    const s=await DB.get('state'); if(!s||s.status!=='running'||s.online||s.currentRound<s.roundCount) return;
    if(!s._quickTeam&&typeof bgTestOn==='function'&&bgTestOn()) return;
    // every board played at every table that has played (a table nobody sat at is left out): the tournament is over
    const B=await DB.get('boards')||{}, mv=await DB.get('movements')||{}; let total=0,done=0;
    for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[s.currentRound+'_'+t]; if(!m) continue; let n=0,d=0; for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){ n++; if((B[t+'_'+s.currentRound+'_'+b]||{}).status==='done') d++; } if(d){ total+=n; done+=d; } }
    if(!total||done<total) return;
    s.status='finished'; s._finishedAt=new Date().toISOString();
    let P0=await DB.get('pairs')||{}, B0=B, M0=mv; const tr=socialTrim(s,B,P0,mv); if(tr){ Object.assign(s,tr.state); B0=tr.boards; P0=tr.pairs; M0=tr.movements; await DB.set('boards',B0); await setPairs(P0); await setMovements(M0); }
    await setState(s);
    const rec={state:{...s},boards:B0,pairs:P0,movements:M0,hands:_cache['hands']||[],dd:_cache['dd']||{},finished:s._finishedAt};
    if(s._quickTeam){ try{ await fetch(await fbUrl('/teamArch/'+quickArcId(s)+'.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(rec)}); }catch(e){} }
    else { s._autoFinished=1; const arc=await archivesFresh(); if(!arc.some(a=>a&&a.state&&a.state._startedAt===s._startedAt)){ arc.unshift(rec); await setArchives(arc); } }   // a club tournament: its archive, as the TD's Finish
    try{ await fetch(await fbRootUrl('/live/'+CLUB_ID+'.json'),{method:'DELETE'}); }catch(e){}
    try{ await DB.set('tableLocks',{}); }catch(e){}
    addLog('ok',s._quickTeam?'Team match finished':'Tournament finished by itself (every board played)','');
  }catch(e){ console.warn('quick finish',e); }
  finally{ _bgQuickFinishing=false; }
}

function getNextRoundInfo(tableNo,currentRound,state,movements,pairs){
  const nextR=currentRound+1;
  if(nextR>state.roundCount)return null;
  const m=movements[nextR+'_'+tableNo];
  if(!m)return null;
  const ns=pairs[m.ns]||{name:m.ns||'—',isPhantom:false};
  const ew=pairs[m.ew]||{name:m.ew||'—',isPhantom:false};
  return{round:nextR,table:tableNo,ns,ew,boardStart:m.boardStart,boardEnd:m.boardEnd};
}

// ══════════════════════════════════════════════════════
