// errors on a phone running the club program go to the same list as BridgePlay's (the robots' Worker, /err): the message,
// where, the version and the browser, never a name; at most 5 a visit, none from a test server on this computer
(() => {
  const URL_ = 'https://bridge-bots.bridgeplay.workers.dev/err', seen = new Set(); let left = 5, ver = '';
  try { caches.keys().then(k => { ver = (k.find(x => /^kulup-v\d+$/.test(x)) || '').replace('kulup-', ''); }).catch(() => {}); } catch (e) {}
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:') return;
  const send = (msg, src, line, stack) => {
    msg = String(msg || '').slice(0, 300); if (!msg || left <= 0 || /^Script error\.?$|ResizeObserver loop|Load failed|NetworkError|Failed to fetch|AbortError|The operation was aborted/i.test(msg)) return;
    src = String(src || '').replace(location.origin, '').replace(/\?.*$/, '') + (line ? ':' + line : '');
    if (src && /^(chrome|moz|safari)-extension:|^https?:/.test(src)) return;
    const k = msg + src; if (seen.has(k)) return; seen.add(k); left--;
    let lang = ''; try { lang = localStorage.getItem('bricskor_language') || ''; } catch (e) {}
    try { fetch(URL_, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ msg, src, ver, lang, stack: String(stack || '').slice(0, 1200), ua: navigator.userAgent.slice(0, 120), page: (location.pathname + '?' + (new URLSearchParams(location.search).get('role') || '')).slice(0, 80), app: 'club' }) }).catch(() => {}); } catch (e) {}
  };
  window.addEventListener('error', e => { if (e && e.message) send(e.message, e.filename, e.lineno, e.error && e.error.stack); });
  window.addEventListener('unhandledrejection', e => { const r = e && e.reason; send(r && r.message || String(r), r && r.fileName || '', 0, r && r.stack); });
})();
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
// a club with no federation (the TD's choice): no member list, the players' names are typed
const fedNone=()=>typeof CLUB_INFO!=='undefined'&&!!CLUB_INFO&&CLUB_INFO.fed==='none';
// the whole member list of this club's federation (fetched once), for finding a member by name
let _memberAll=null, _memberAllOf='';
const foldName=s=>String(s||'').toLocaleLowerCase('tr').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
async function memberSearch(q){
  const words=foldName(q).split(/\s+/).filter(Boolean); if(!words.length||fedNone()) return [];
  const list=memberList();
  if(!_memberAll||_memberAllOf!==list){ try{ const r=await fetch(await fbRootUrl(list.slice(0,-1)+'.json')); const v=r.ok?await r.json():null; _memberAll=Object.entries(v||{}).filter(([,n])=>typeof n==='string').map(([num,n])=>[num,n,foldName(n)]); _memberAllOf=list; }catch(e){ return []; } }
  // every word the start of one of the name's words; the same person once (a number with and without its leading zero)
  const seen=new Set(), out=[];
  for(const [num,n,f] of _memberAll){ const parts=f.split(/[\s-]+/); if(!words.every(w=>parts.some(p=>p.startsWith(w)))) continue; const key=num.replace(/^0+/,'')+'|'+f; if(seen.has(key)) continue; seen.add(key); out.push({num,name:cleanData(n)}); if(out.length>=8) break; }
  return out;
}
// a number not in the list, with the name the player typed: kept for the next time (only a new number)
async function addMember(num,name){ if((typeof bgTestOn==="function"&&bgTestOn())||fedNone()) return;   // a test tournament adds nobody to the real member list
  _members[num]=name; try{ await fetch(await fbRootUrl(memberList()+num+'.json'),{method:'PUT',body:JSON.stringify(name)}); }catch(e){} }
async function memberName(num){
  num=String(num||'').trim();
  if(!/^\d{1,8}$/.test(num)||fedNone()) return null;
  if(num in _members) return _members[num];
  try{ const r=await fetch(await fbRootUrl(memberList()+num+'.json')); const v=r.ok?await r.json():null; _members[num]=typeof v==='string'?cleanData(v):null; }
  catch(e){ return null; }
  return _members[num];
}
// ── The club's own members (bm/playerdb: the names played at this club; the user, 2026-12-12) ──
// the same name however it is typed: no case, no Turkish letters, no dots or spaces ("c karadag" = "C.Karadağ")
const nameKey=s=>foldName(s).replace(/[^a-z0-9]/g,'');
const clubNames=()=>Array.isArray(_cache['playerdb'])?_cache['playerdb'].filter(n=>typeof n==='string'&&n.trim()):[];
// each word of the members' names, spelled as the club spells it (the one with Turkish letters wins): "karadag" → "Karadağ"
function clubWords(){ const W={}; for(const n of clubNames()) for(const w of n.split(/[\s.\-]+/)){ if(w.length<3) continue; const k=foldName(w); if(!W[k]||(/[^\x00-\x7f]/.test(w)&&!/[^\x00-\x7f]/.test(W[k]))) W[k]=w; } return W; }
// a typed name as the club writes it: the same member's spelling, else each known word with its Turkish letters
// and a capital first letter (tr), no dots: "coşkun karadag" → "Coşkun Karadağ", "c.karadag" → "C Karadağ"
function clubNameFix(v){
  v=String(v||'').replace(/\.\s*/g,' ').replace(/\s+/g,' ').trim(); if(!v||/^\d+$/.test(v)) return v;   // no dots: "T.Demir" → "T Demir"
  const k=nameKey(v); const same=clubNames().find(n=>nameKey(n)===k); if(same) return same.replace(/\.\s*/g,' ').replace(/\s+/g,' ').trim();
  const W=clubWords();
  return v.replace(/[^\s.\-]+/g,w=>{ const c=W[foldName(w)]; if(c) return c; return w.charAt(0).toLocaleUpperCase('tr')+w.slice(1); });
}
// the club's members a typed beginning fits (each typed word the start of one of the name's words, Turkish letters or not)
function clubNameSearch(q){
  const words=foldName(q).split(/[\s.\-]+/).filter(Boolean); if(!words.length) return [];
  const out=[]; for(const n of clubNames()){ const parts=foldName(n).split(/[\s.\-]+/).filter(Boolean); if(words.every(w=>parts.some(p=>p.startsWith(w)))) out.push(n); if(out.length>=8) break; }
  return out;
}
// a name box marked data-member: a number typed into it becomes the member's name (the number stays when unknown)
document.addEventListener('change',async e=>{
  const el=e.target; if(!el||!el.matches||!el.matches('input[data-member]')) return;
  const v=el.value.trim(); if(!/^\d{1,8}$/.test(v)){ const f=clubNameFix(v); if(f!==el.value){ el.value=f; el.dispatchEvent(new Event('input',{bubbles:true})); } return; }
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
const setPairs=p=>DB.setDiff('pairs',p);   // only the pairs that changed: two tables typing names at once no longer wipe each other's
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
// a TD correction in the finished current tournament: its archived copy too, which the results show (the user, 2026-12-19:
// a board corrected on the TD screen after the end did not change the results)
async function curArcSync(k,v){ try{ const s=getState(); if(!s||s.status!=='finished'||!s._startedAt) return; const A=await archivesFresh(), a=A.find(x=>x&&x.state&&x.state._startedAt===s._startedAt); if(!a) return;
  await archiveChange(arcKey(a),(L,i)=>{ const x=L[i]; x.boards=x.boards||{}; if(v) x.boards[k]=v; else delete x.boards[k]; }); }catch(e){} }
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
// matchpoints with the Neuberg formula (as WBF/EBL and the scoring programs; the user, 2026-12-16): a board with fewer results
// than the others (not played, an adjusted score) is scaled up to the full top: MP' = (MP+1)·E/n − 1 (E = the most results any
// board has, n = this board's real results; 2 points a pair beaten). Boards played at every table are plain matchpoints.
// neu=false: no scaling (the old way)
function calcMP(B,M,neu=true){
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
    if(Array.isArray(b.xmp)){ (boardScores[groupKey].ext=boardScores[groupKey].ext||[]).push({ns:m.ns,ew:m.ew,x:b.xmp}); return; }   // a tournament brought in from another program: its own match points
    if(typeof b.nsScore!=='number'){ if(b.adjusted&&ADJ_PCT[b.nsScore]!=null) boardScores[groupKey].push({ns:m.ns,ew:m.ew,adj:[b.nsScore,b.ewScore]}); return; }
    boardScores[groupKey].push({ns:m.ns,ew:m.ew,nsScore:b.nsScore});
  });
  const pairMP={};
  const add=(id,mp,top,imp)=>{ if(!id)return; if(!pairMP[id])pairMP[id]={mp:0,boards:0,top:0,imp:0}; pairMP[id].mp+=mp;pairMP[id].boards++;pairMP[id].top+=top;pairMP[id].imp+=imp; };
  const E=neu?Math.max(0,...Object.values(boardScores).map(a=>a.length)):0;
  Object.entries(boardScores).forEach(([,all])=>{
    (all.ext||[]).forEach(e=>{ const [a,b,t]=e.x; add(e.ns,+a||0,+t||0,0); add(e.ew,+b||0,+t||0,0); });
    // an adjusted score (TD): its percentage of the board's top, ±3 IMPs (average plus / minus)
    const scores=all.filter(x=>!x.adj), n=scores.length, nb=neu&&n<E&&E>1, ftop=(E-1)*2, atop=nb?ftop:Math.max(2,(n-1)*2);
    all.filter(x=>x.adj).forEach(x=>{ const [a,b]=x.adj; add(x.ns,ADJ_PCT[a]*atop,atop,ADJ_IMP[a]); add(x.ew,(ADJ_PCT[b]!=null?ADJ_PCT[b]:ADJ_PCT[a])*atop,atop,ADJ_IMP[b]!=null?ADJ_IMP[b]:ADJ_IMP[a]); });
    if(n<2)return;
    const top=nb?ftop:(n-1)*2, sc=v=>nb?(v+1)*E/n-1:v;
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
      nsMP=sc(nsMP); ewMP=sc(ewMP);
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
// shortened Howell plans found ahead (scratchpad pre.js): 'pairs_rounds' → rounds '.'-separated, each match 3 base-36 chars (pair a, pair b, board set)
const HOWELL_CUT={"6_3":"150202341.101240352.142251300","6_4":"231100542.213530401.202343151.240053312","7_3":"402230511.410061252.421500632","7_4":"252410031.263451312.200343161.513630402","7_5":"252411030.264450313.203344162.514631402.210501643","7_6":"252410033.260454311.201342165.513634405.214500641.243062355","8_4":"122343500671.130653241702.173260452301.151203362470","8_6":"125353472601.104320455673.170564302241.252131640705.143274365500.162203344571","9_4":"152271343680.242601370583.520632811703.351802410263","9_5":"211400764532.202163431580.260034483751.244710503862.233081154472","9_6":"323765084410.544101873622.342571124860.364285712053.315852241700.381613250045","9_7":"080364151272.230704546685.671823415036.342184266755.102241786563.524610831403.852470025313","9_8":"080363151276.230705543682.674823412036.345186261752.103244787566.527610834401.855470022317.467054371125","10_5":"132260403591784.104241393682570.123564480371902.161853722944300.190234452673801","10_6":"734540021182695.783294461310502.751035144623980.720485392564013.715600953831242.762911804255433","10_7":"152284360405791.186394422655703.736293100581464.762840906533121.431683915270504.143785302626590.174235456601892","10_8":"826640914077531.800597364722146.832756105491267.861923044510375.817473230655902.895063524347711.874133452201696.853306790162425","11_5":"1542003624839a1.1a2404831560793.9025411632748a0.4228946017305a3.5726a4211303490","11_6":"7001442538619a5.735693582420011.783922304a41650.7514650a3132894.391a80624515402.7625a4433190285","11_7":"1543009834716a2.2531863729a1464.2810755a0143394.235912651a06780.2045821a5366940.210956402685a73.2768a4063545131","11_8":"960851475a22313.982461a55077324.9a3042387166271.954673826a17035.9255106328034a6.947a80064356172.976527814430a01.9112007a4543685","11_9":"960851473a22314.986468a54075327.9a7040382163274.955677823a10038.9215126358074a6.944a88062350176.972528815431a03.9182067a1547684.933101245780566","11_10":"960857471a29313.986469a52078321.9a4040385166277.959673820a11032.9235106348014a8.942a83067356174.975528819437a06.9172047a0545688.938105246782561.2127395036a5844","12_6":"1052324546a17938b0.1602914033748a25b5.1b13a5462750904283.1a35813004957b2264.1849a0275431b63502.192240353685701ab4","12_7":"130242571696805ab4.1562b53826447a3900.7342508a64159b1603.706433b625a5914281.293584b467123016a0.236611480795a025b3.1832043654a15927b0","12_8":"1b52803644925a6703.1672314835709a4b02.1014a06b6254987375.190346563272b84a05.1a23b0871695547206.682591307ab3245174.5328169237b7a61404.1332a74b1585600796","12_9":"707530b841439256a1.7b3156901634a87240.7883410225a3b60194.751b08137986645a24.735080547b211a2963.762a902184b6855303.7448233a8066592b15.7109b7658a05236482.7a62674988113b2054","12_10":"7860649513b0a42218.7b95406118220a7933.700988367a532b6149.797301a842691564b3.7628570b8945314a20.7211a5438b92509683.7586b58410129243a6.713427ba1532690805.744b175256a8839096.735a99203180466b54","13_6":"1642c23854007a19b3.155244733a60c81902.1c09216534a5782b04.1238b04516957c43a2.1b2483a54c05631270.1014627b5894350ac3","13_7":"753626ba09453c4811.7a45406c1b13082936.715c80433a062b1562.a412c5514683b32090.760b550239a28441c6.7b60649513208a5c42.7019b4365856122ca3","13_8":"140b03787c952a1652.527ac29748b0015436.711c37245600586a93.b35743c062846915a0.a659268c10724b7314.4823901a7b54766c23.6c4575ab6912833041.0974a4351163b227c0","13_9":"6c64147819572b2a05.603b318a7126c98470.625a923470c4b18586.6749462c3a113520b0.6427c7915280a54306.6b7508834ca0421793.6a8390072b455c1813.3a3027b945758481c2.610c854537b6901238","13_10":"9725206b1819438a03.958c766244b2a15039.9c06568784210b7312.935101ba02867695c7.9638c1459a770281b6.2b3714531c056a2847.984465ac8052370127.9a1044383168bc9275.9295b4c136378004a6.9063a4140b852c2753","13_11":"4562a1100689795c32.4c7b7031492985a0a3.4b5379960818027a52.42a1516a8706c84b97.412626753ca0b0939a.480092a352b31c6674.491833ab65c9272165.463717c28b54301986.404a875982306b27ca.3b89c387106aa19525.478c61b1a3579a4805","13_12":"9725206b381a431a09.95bc736294baa17035.9c46588714220b031b.937104ba82867655ca.96a8c8459a7b0271b2.2bb718534c066a1845.980466ac2053379121.9a6048383160bc1274.9235b7c1963280b4a4.9013a0143b842c5756.915b362aa747582c6b.9b923870a5a5c40687","14_7":"1b62043714905d36a28c5.1643d64738529b12a5c00.1322b0d614c45967058a3.8064211a05653c3972bd4.bc22134d59348607a6501.350784ac11952d2466b03.1812c63b54025a46937d0","14_8":"1233654965017d78c2ab4.1813034d0a62795b275c6.415ad3567806b327c0294.8445d5ca12003761976b3.b85a50902721437c146d6.c432d2574391680b16a05.2c5a87310742593604bd1.1522a63d44617839b0c07","14_11":"6d98165277950b0a34c43.6403c2ba190927a154d85.638b469ca2a9102d71850.6825d6717024a98cb943a.65a7890d8a13c204973b5.6b49362411c8da0803572.611d238945b8730045ac6.626190db78315497c40aa.6932b2139d448c75a5706.6c54a2307b739512881da.6a7c01478353b8a9d2215","14_12":"c34855042a7a219d9b6b3.c22da0606b8b931158745.c80035a53244d77611b92.c4157b31789a0b4a692d6.cb79641d37284a6501389.ca5207d8163ab50948172.c7341b5993b68680daa21.c08a8223bd54640b71915.c1a7964b95673d88230ab.c6bbd59201a4709487532.c56343874010a972bad62.cd9625ba890318673045a","15_7":"1942b63024e55c0781ad3.1e22335467648b5a90cd1.4c4896a05d307b21536e1.d16341a225956b07c3e04.e207a61b1c92584d65403.a51963ec63152d4700482.4108e3c25901d52636ab4","15_8":"1472356e47938d2ac6b00.2d6655742b37984a03ce1.4d3c143816207e7a52905.c83691204ae04563127b5.4803d4701a275b31966c2.4e58b6633292ad11705c7.4b4766a85151e023c09d7.9507a4b21cd51e3306687","15_10":"096bc2654e11a23835749.075483da12e71605b8c99.0824a03e8d662b41975c5.018521cd7933b46672e80.0a98687b74943c1d50215.0c0952b13629ed4a36871.047374d891a25e6c639b1.053c14920bd5637e42a78.061eb9a958577164283d2.8a47e34653b0d982c6159","15_11":"e648a60921432ba7c13d5.e79320506d83c65ba7498.e031892687a53975b2dc4.538d72c26b1440198aa69.ec8bd6459a32677824015.e96a406b18c20da157733.e11209780366594d47cb3.e850601aa2937443b95d1.eb04ca9d9a53831078122.e3a525d10c07b884629a1.e2771630456ada8c90b45","15_12":"055e86b33d641c19a0722.0199d67b5240ae2c57681.0987162dbab7c426e3350.0da1b09437e8259a8463b.0378c35aae24479b91d15.0a1c2a6703948d75b2e45.080e39466bc4da3128977.023a7bc9561a3d28485e1.0b6d411e795b78aa35c69.0cb6a8326899513ed04ba.0623c8825574e9a41bbd9.044bebd58182731267ac6","15_13":"2e7a798386c654190cd13.276e35ab08cb6015199d2.200412cd8b9435c76ba85.23b7bcec0a488096da595.2b83ca747e06a118d0654.26598ada71eb072434cb9.299d5616848cca4be1373.21a0db490c57b62781ea3.2c2b4b307715edca96853.2846e9570931db51cc04a.6875ab9e8d741360b34c5.2ac8e26305ba9c3d49104.2d1197058463b863a27ea","15_14":"e1cb712889005a2633d47.ea00398d476815db9a2c7.e61d504953c2a2b0bc87a.e23cb991457c6824083aa.ed9464355a960ca8b0713.ec89215b6610d7248da03.e7518120dca493754b6d6.e3da410d585379b1c6b22.e4a3d1a690548cb7201b7.e0b83c7461d8b6d259c93.e925c162cdbb419374a85.8067a713bb432dac65958.eb4215c7d989607dac430.e87102ba8236c4c9dd56a","16_8":"1662d13f74c05047928b5ae3.1274847e5653901c36af2bd0.150305ac7641786df49b32e2.747d155c1b02833e946a02f6.6743d2c031e1ba64255978f0.5a5920371f13406bc4de7682.807bf16c59d6542723e301a4.1c22344d35e66b77008a19f5","17_8":"1762673924e05058c3ab4fg1.160304fa32569d5g477e2bc1.5d4785f62413230be7cg6a01.5e3606b453c7a82d112749f0.2415807d7ae5f36c941b26g3.3g52937c0bd6a571f44028e1.e964841c5f07ad0g526713b3.3514a66e4703897bg0f25cd2","17_9":"1g72623884955a47b0cf3de6.1f12a63d04648027e3957bg5.891g667f73155d3ba84c0e04.8134586c1e92g743a7d052f0.f846b7dg1412ac5e50208796.846f32718d94c27be16a3g00.a014g39f8d87e652b43567c2.f06471g52b33285a901c46d8.3215758601b69034e7ad2cg8","17_13":"dc4g588ecf209b234360b171.d53ce0g218b8f4990a3741a7.d6513aa9c7870g94c6b502e2.d074702a8e1656cc3bg948f2.dbc244e0157bga6810f6a937.d903f66841g5ac17e902c4b7.d396911fba8a7c20544e5b23.d26eba542c08g7cfa5919360.7a3012468b3129bef4585cg7.deb529cb5g4a806f783a2613.d18a697950f3481bgb2cae57.d7a4abb14267e38596cfcg83.dg28c9f519e33256b614ca00","17_14":"8c4a29151797ge0032fdd643.bg1075f146a04893c3e2d952.b0dfga676418da23809c1525.bf86014g5d7931aea398b2c6.b46d643fbe079g857d213ca5.b6a4f1d033g9e7c9105a4287.bd534de629f65002gcc7b8a8.b5929ace88d1a4c1677f0g04.b935e6231cda86daf71097g2.b74g1b0aaf854c2d2035ce99.bab18cgcd028f536954ead36.b37edb9445682f2c0c873a16.b127a1g86fc962b457d9c3e4.bc085aa9d1e5738gd704bf6c","17_15":"390425d1b50ab61ag6873fce.67e0c61f72809a5eb23584d9.54bb33aee897f21c1870cg64.91ee053694gad725c0bf8a8c.bdea4283bfe6c9c728g1d600.1622gc976eca3f5481da35bd.e2331a40ed6c5g5b74ac18f9.fabcb5757gd864d0321e029a.20d96beg73714c3df058ebaa.a598d5f4cc3d7ebg91626014.c847adgb06530d11462379e9.4e4d9d522b1ca0886afg3c79.0g91752cb9f2e8d3a44b7d56.8b6f54cd7740g3e6e8093129.7fag826a70bb1512d4948e3c","17_16":"e70595cfe6d48bb416a380g3.ed12b3f159347gd507cab680.ea404cg8136dbc6d5a277f92.e4ea860693cc15bb75d972fd.e664c3a5207fg9a3f1124bd8.e5fc716f382a4ddabe018g3b.ec967b8934f7a2c0d2gb031e.e0bgaf349187b612c2f58976.6ca859474a910f6g2e3df1bc.ebdd10236fgc90e7a9541c85.eg73051aab42d8e26f9c0753.e321g9b0ada3240f8496c5cd.e8c4680c4g5637a19dbffd29.e13b37dg5201fa094b78856e.e25fdb9b9712530cg86a784f.efa9287dc5b4c1f6g280d4a5","18_9":"1662e83f24h05b57c4891a07dg3.1h32g63c75448089a2bf16d57e0.1b8ge1a633h64d2785c502049f7.9033614g77h85e6c25bd0af4182.9g83a51d75h12726e4b46c83f00.5026h7b23e957a6f48c11d843g0.6902d1ac88f65337b7eh24051g4.120a417f3e87568394hg5bc2d06.1f52573d84e36g27018a09c6bh4","19_9":"1362d84e75i46718059c0af3bg2.1912h24005a73d3878ie5bc66g4.2g08631d4bh77f2946531e08ac5.2c43f89b34a2167i705g68e1dh5.387952da0eg3c18726if1h044b5.3h0b01ai84748f61g52539d76c2.7031805b8421gf7h66di2ae4395.7552i78943e21h3468a06bf0cd1.1023b47c74i3de65602f59g8ah1","19_10":"1002623a84835h47g59d1bf6ci9.1853f9523946a74de8c02bg0hi7.di03862e9718h425f59g7a036b1.d44b982f0867ce6a51709hg33i5.517bi2d25ah67639803g4cf8e01.hb98f2d77a655c03214i8g169e4.741h60ie3f14ca7b05392d568g9.752ad99c51b33074e0fg16i4288.726i11ag2dc38b49694f7508eh5.3705499f3d12eb7g68i062c48h1","19_15":"5e18g0292fie419aha3786d4c0c.5822e4fgd49eai1317679cb60d5.5g5e9a8i321cfh7470abb3d16c2.63eca504adfcb2978dhe31g6i98.547af83206e6cg3094di9b127hb.590giae158he277fb34d2a063c9.5a4343625c8b0e2dgeb977i6h18.5ddb0e7c4h61i329a3g4bef982a.53a648cf1023d86bed7gch991i0.526f854ecag939b61dch0071dba.509dc7b60h3c1aei459f6g21e88.5bc7d3h0d1cai67g34ea08412fb.5ib911gh2e7e8b42d8f004cda6c.513ih4975gb8edb8072cef6aa3d.5c806bb357a2h461f4i2d98cge7","19_16":"dg8iba51e90027fa4b3cc8h9e65.dbdg12i085769412f3ac536e8ef.dff4c97h20611e7b88g345ad92b.dh1c67fea4827391acb25g9fi50.d32ea1629h9ec5ffi74ga7bc014.di55g39b421da0a3478feec26hb.d6chedc84f387a002e193b5bgi6.deb680h35fa242879a0571i9bge.d10b09g7di4f5f49c82h6a6338b.d599i22gcabf303877e4e6f6hca.d8ae36ha4c20f9945c7i30gb1b1.dc3fhc46d7e408613fga9i21595.d24a963id8g1eb361ah0fc7bf40.d97252aie3b0815e0c678h43cf1.d467f50cd1h8b62ge0i8c5312a7.d7e0451fbbc6gh7i645e898d23a","20_10":"1d82j03e14c25a46967f78i3bh5g09.1872a53j94935h1672dc4gb6ei0f08.1267h3e88cj1a02b309g5f59d674i4.368gd0421a79805cf31h2i975e6bj4.7b8c37513gf1ai6jd54e9264892h00.j485g22b7a11ic96f0934h867e5d03.870c155j7436ah8g236b19d9if2e04.322be3j76d81fh4169i559a0cg8407.3a3645fd6b89c50je2hg71742i8901.1402h93f55986j37i18g4ae7bd2c06","21_10":"1d42893074a15766j29e3bk5cg0hi8.2d53f44h66k7952ca9e80ig1703bj8.3d1ce77a4bi62f3818659gk29j0h05.3c2ik9d97728h54b134f0gj6865e01.696ci42a0kf8dg3379e42bh78511j5.257j44872b60de9g983h3a06k11cf5.ji77g53584c3ab2dk6e246f19091h0.e163952h1cd84g96047k05j3if28a7.212hj9di05e54086a3k94gf78c67b1.2365006e8ai5cj1dh2k83gb4f19477"};
function howellCut(m,R,real,pid){
  const P=real, key=P+'_'+R, T=Math.floor(P/2), id=i=>'p'+(i+1);
  let rs=null, copies=false;
  const pre=typeof HOWELL_CUT!=='undefined'&&HOWELL_CUT[key];
  if(pre) rs=pre.split('.').map(r=>{ const a=[]; for(let i=0;i<r.length;i+=3) a.push([parseInt(r[i],36),parseInt(r[i+1],36),parseInt(r[i+2],36)]); return a; });
  // no stored plan: search, letting a set go to more tables of a round step by step (at most every table: always works)
  if(!rs) for(let cap=Math.ceil(T/R),c=cap;c<=T&&!rs;c++) rs=howellCutSearch(P,R,c,c===cap?600:250);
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
  // 3 tables (or 2½), the whole Howell (the user, 2026-12-05: boards to spare, the tables need not play the same boards): a plan
  // where 4 of the 5 rounds give each table its own set, the last round all play one set (no better plan exists: there is no
  // Room square of side 5); every pair still plays every set once
  const H6=[[[0,2,0],[1,4,1],[3,5,2]],[[0,3,1],[1,5,0],[2,4,3]],[[0,4,2],[1,3,3],[2,5,1]],[[0,5,3],[1,2,2],[3,4,0]],[[0,1,4],[2,3,4],[4,5,4]]];
  if(!cut&&!same&&m===5&&rounds===5){
    for(let r=0;r<5;r++){
      const ms=H6[r].filter(([a,b])=>a<real&&b<real), cnt={}, seen={}; ms.forEach(x=>cnt[x[2]]=(cnt[x[2]]||0)+1);
      ms.forEach(([a,b,set],i)=>{
        const A='p'+(a+1), B='p'+(b+1), flip=A==='p1'?false:B==='p1'?true:(nsN[B]||0)<(nsN[A]||0), ns=flip?B:A, ew=flip?A:B; nsN[ns]=(nsN[ns]||0)+1;
        const mv={ns,ew,boardStart:set*boardsPerRound+1,boardEnd:set*boardsPerRound+boardsPerRound};
        const c=seen[set]=(seen[set]||0)+1; if(c>1&&boardsPerRound>1){ const o=Math.floor((c-1)*boardsPerRound/cnt[set])%boardsPerRound; if(o) mv.off=o; }
        movements[(r+1)+'_'+(i+1)]=mv;
      });
    }
    return{movements,pairs,rounds:5,copies:true,totalBoards:5*boardsPerRound};
  }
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
function generateSwissRound1(pairCount, boardsPerRound, roundCount, share){
  const pairs={};
  const ids=[];
  for(let i=1;i<=pairCount;i++){ pairs['p'+i]={id:'p'+i,name:'Pair '+i,dir:'',startTable:0,isPhantom:false}; ids.push('p'+i); }
  for(let i=ids.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [ids[i],ids[j]]=[ids[j],ids[i]]; }
  ids.splice(ids.indexOf('p1'),1); ids.unshift('p1');   // pair 1 stays at table 1, North-South
  const movements={};
  // a half table (an odd number of pairs): the last pair drawn sits out this round; its boards do not count for it
  const T=Math.floor(pairCount/2), sh=share?swShareBoards(1,T,boardsPerRound):null;
  for(let m=0;m<T;m++){
    const table=m+1;
    const a=ids[m*2], b=ids[m*2+1];
    const ns=a, ew=b; // round 1: arbitrary — first of the shuffled pair sits NS
    movements['1_'+table]=sh?{ns,ew,...sh.out[table]}:{ns,ew,boardStart:1,boardEnd:boardsPerRound};
  }
  return{movements,pairs,rounds:roundCount,P:sh?sh.P:0,sets:sh?sh.G:1};
}
/* Swiss with one set of boards, dealt by hand (no dealing machine; the user, 2026-12-05, brought back plain 2026-12-06): the
   tables share boards two by two (tables 1–2, 3–4 …; with an odd number of tables the last three) — each two play their own
   boards, the second table starting half way through them, and a board is open at one of them at a time (the board lock).
   Every board is played twice a round, so the standings mean something after each round. Each round has new board numbers:
   round r starts on a multiple of 16 after round r−1 (P), so board n is the club's board n−(r−1)P, with the same dealer and
   vulnerability */
const swPeriod=per=>Math.ceil(per/16)*16;
function swShareBoards(r,T,bpr){
  const G=Math.max(1,Math.floor(T/2)), P=swPeriod(G*bpr), out={};
  for(let t=1;t<=T;t++){
    const g=Math.min(G-1,Math.floor((t-1)/2)), first=2*g+1, size=g===G-1?T-2*g:2, i=t-first, bs=(r-1)*P+g*bpr+1;
    out[t]={boardStart:bs,boardEnd:bs+bpr-1}; const o=Math.round(i*bpr/size)%bpr; if(o) out[t].off=o;
  }
  return {out,P,G};
}
// a board's number as on the club's own boards (the Swiss rounds each start on a new number: see swShareBoards)
function bName(n,s){ const P=+((s||getState()||{})._pb||0); return P&&+n>0?((+n-1)%P)+1:n; }
function bRound(n,s){ const P=+((s||getState()||{})._pb||0); return P&&+n>0?Math.floor((+n-1)/P)+1:0; }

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
  // down the standings, the nearest opponent not met yet; when that leaves no way on without a rematch, back up and try the
  // next (a search with a step limit; past it, the old greedy way with forced rematches)
  const ids=standings.map(s=>s.id), met=(a,b)=>history.has([a,b].sort().join('|'));
  let steps=0;
  const go=rem=>{ if(!rem.length) return []; if(++steps>20000) return null;
    const a=rem[0];
    for(let i=1;i<rem.length;i++){ const b=rem[i]; if(met(a,b)) continue; const rest=go(rem.filter((_,k)=>k!==0&&k!==i)); if(rest) return [[a,b],...rest]; if(steps>20000) return null; }
    return null; };
  const bt=go(ids); if(bt) return bt;
  const remaining=ids.slice();
  const matches=[];
  while(remaining.length>0){
    const a=remaining.shift();
    let idx=remaining.findIndex(b=>!met(a,b));
    if(idx===-1)idx=0; // everyone remaining already played `a` — forced rematch
    const b=remaining.splice(idx,1)[0];
    matches.push([a,b]);
  }
  return matches;
}

// the pairs sitting out round r (bye): not seated at any table, or facing the phantom (the user, 2026-12-12)
function byePairs(r){
  const s=getState(); if(s.movement==='social'||s.movement==='team') return [];
  const M=getMovements(), P=getPairs(), ks=Object.keys(M).filter(k=>+k.split('_')[0]===+r); if(!ks.length) return [];
  const seated=new Set(), out=[];
  for(const k of ks){ const m=M[k]||{}, a=P[m.ns], b=P[m.ew]; seated.add(m.ns); seated.add(m.ew);
    if(a&&b&&a.isPhantom&&!b.isPhantom) out.push(m.ew); else if(a&&b&&b.isPhantom&&!a.isPhantom) out.push(m.ns); }
  for(const id of Object.keys(P)) if(P[id]&&!P[id].isPhantom&&!seated.has(id)&&!out.includes(id)) out.push(id);
  return out;
}
// one line: ☕ Sits out (bye): Pair 5 · Ali & Veli
function byeHtml(r,cls){
  const ids=byePairs(r); if(!ids.length) return '';
  const L=v=>window.i18nText?i18nText(v):v, P=getPairs(), no=id=>typeof window.ccPairNo==='function'?window.ccPairNo(id):String(id).replace(/\D/g,'');
  const nm=id=>{ const n=(P[id]&&P[id].name)||''; return /^(NS|EW|Pair)\s*\d+$/i.test(n)||!n?'':' · '+cleanData(n); };
  return `<div class="${cls||'bye-line'}">☕ ${L('Sits out (bye)')}: ${ids.map(id=>`<b>${L('Pair')} ${no(id)}</b>${nm(id)}`).join(', ')}</div>`;
}
window.byePairs=byePairs; window.byeHtml=byeHtml;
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
  const sh=getState()._shareB?swShareBoards(roundNum,matches.length,boardsPerRound):null;   // one set of boards: two tables share
  matches.forEach((pair,idx)=>{
    const table=idx+1;
    const[a,b]=pair;
    // Alternate direction by round parity for rough NS/EW balance over the session.
    const ns=a==='p1'?a:b==='p1'?b:roundNum%2===1?a:b;
    const ew=ns===a?b:a;
    movements[roundNum+'_'+table]=sh?{ns,ew,...sh.out[table]}:{ns,ew,boardStart,boardEnd};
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
    // the tables may have played the last round already (a table goes one round ahead: Alanya, 2026-12-16 — round 9
    // was all played while the tournament still said round 8, and nothing finished it): the tournament ends at once
    if(nextR>=f.roundCount){ _bgAutoNexting=false; await bgQuickFinish(); }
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
    // every board played at every table: the tournament is over. Only in Social Bridge (set up for 10 tables) a table nobody
    // sat at is left out — a table taken this round (its BridgeScore open) counts there too. A Howell/Mitchell table is never
    // left out (the user, 2026-12-08: Oslo, one table had not played yet and the tournament finished)
    const B=await DB.get('boards')||{}, mv=await DB.get('movements')||{}, P=await DB.get('pairs')||{}; let total=0,done=0;
    let lk={}; try{ lk=await DB.get('tableLocks')||{}; }catch(e){}
    const t0=Date.parse(s._startedAt||0)||0, soc=s.movement==='social';
    for(let t=1;t<=(s.tableCount||0);t++){ const m=mv[s.currentRound+'_'+t]; if(!m) continue;
      if((P[m.ns]||{}).isPhantom||(P[m.ew]||{}).isPhantom) continue;   // a pair sits out: nothing is played there
      let n=0,d=0; for(let b=m.boardStart||1;b<=(m.boardEnd||0);b++){ n++; if((B[t+'_'+s.currentRound+'_'+b]||{}).status==='done') d++; }
      const l=lk[s.currentRound+'_'+t], sat=l&&(l.lockedAt||0)>=t0;
      if(d||!soc||sat){ total+=n; done+=d; } }
    if(!total||done<total) return;
    s.status='finished'; s._finishedAt=new Date().toISOString();
    let P0=await DB.get('pairs')||{}, B0=B, M0=mv; const tr=socialTrim(s,B,P0,mv); if(tr){ Object.assign(s,tr.state); B0=tr.boards; P0=tr.pairs; M0=tr.movements; await DB.set('boards',B0); await setPairs(P0); await setMovements(M0); }
    // the archive first, then "finished" (Alanya, 2026-12-23: the state turned finished, the page moved on, and neither the
    // archive nor the delete of the live listing was ever written; .github/stale/close.js mends such a tournament too)
    if(!s._quickTeam) s._autoFinished=1;
    const rec={state:{...s},boards:B0,pairs:P0,movements:M0,hands:_cache['hands']||[],dd:_cache['dd']||{},finished:s._finishedAt};
    if(s._quickTeam){ try{ await fetch(await fbUrl('/teamArch/'+quickArcId(s)+'.json'),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(rec)}); }catch(e){} }
    else { const arc=await archivesFresh(); if(!arc.some(a=>a&&a.state&&a.state._startedAt===s._startedAt)){ arc.unshift(rec); await setArchives(arc); } }   // a club tournament: its archive, as the TD's Finish
    await setState(s);
    try{ await fetch(await fbRootUrl('/live/'+CLUB_ID+'.json'),{method:'DELETE'}); }catch(e){}
    try{ await DB.set('tableLocks',{}); }catch(e){}
    addLog('ok',s._quickTeam?'Team match finished':'Tournament finished by itself (every board played)','');
  }catch(e){ console.warn('quick finish',e); }
  finally{ _bgQuickFinishing=false; }
}


// ══════════════════════════════════════════════════════
