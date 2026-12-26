// ══════════════════════════════════════════════════════
//  THE RESULTS PAGE — at the end of a tournament
// ══════════════════════════════════════════════════════
// One page with everything: the ranking (place, pair, names, points, %), then each board with its four hands, the
// double-dummy table and par, and every table's result on it (pairs, round, contract, declarer, tricks, lead, score,
// match points). Shown in the program and saved as one HTML file that can be shared or printed.
(function(){
'use strict';
const SYM=['♣','♦','♥','♠'], RK='23456789TJQKA';
const esc=s=>String(s==null?'':s).replace(/[<>&"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c]));
const red=s=>/[♥♦]/.test(s);
// four colours as on the BridgeScore's keys (the user, 2026-12-16: ♣ and ♠ looked alike): ♠ navy, ♥ red, ♦ orange, ♣ green
const SUIT_COL={'♠':'#1b2a4a','♥':'#d32f2f','♦':'#e67e00','♣':'#0f7a37'};
const suitHtml=t=>esc(t).replace(/([♠♥♦♣])/g,m=>`<span style="color:${SUIT_COL[m]};font-weight:700">${m}</span>`);
// a pair's number only, one for each pair: North-South pairs first, then East-West (EW 1 after the last NS pair)
const pairNo=id=>{ const v=String(id||''), m=v.match(/^(ns|ew|p)_?(\d+)$/); if(!m) return v; const n=+m[2]; if(m[1]!=='ew') return String(n); const ns=Object.keys(getPairs()).filter(k=>/^ns_\d+$/.test(k)).length; return String(ns+n); };
const realName=n=>n&&!/^(NS|EW|Pair|Par|Çift)\s*\d+$/i.test(String(n).trim());
window.ccPairNo=pairNo;
window.ccPairLabel=(id,P)=>{ const p=(P||getPairs())[id]; if(!p) return '—'; if(p.isPhantom) return '👻'; return pairNo(id)+(realName(p.name)?' · '+p.name:''); };
const fmt=(n,d=2)=>(typeof n==='number'&&isFinite(n)?n.toFixed(d):'—');

// a PBN deal → four hands (N E S W) of card numbers
function cards(deal){
  const m=String(deal||'').trim().match(/^([NESW]):(.*)$/i); if(!m) return null;
  const first='NESW'.indexOf(m[1].toUpperCase()), parts=m[2].trim().split(/\s+/); if(parts.length!==4) return null;
  const h=[[],[],[],[]];
  parts.forEach((p,i)=>p.split('.').forEach((rs,k)=>{ for(const ch of rs.toUpperCase()){ const r=RK.indexOf(ch); if(r>=0) h[(first+i)%4].push((3-k)*13+r); } }));
  return h;
}
function handHtml(h){ return [3,2,1,0].map(s=>{ const rs=h.filter(c=>((c/13)|0)===s).sort((a,b)=>b-a).map(c=>RK[c%13]==='T'?'10':RK[c%13]); return `<div><span class="sy${s===1||s===2?' r':''}">${SYM[s]}</span>${rs.length?rs.join(''):'—'}</div>`; }).join(''); }
function diagram(hd,board){
  const h=cards(hd.deal); if(!h) return '';
  const v=String(hd.vulnerable||'').toLowerCase(), dl='NESW'.indexOf(String(hd.dealer||'').toUpperCase()[0]);
  const vul=s=>v==='all'||v==='both'||(v==='ns'&&s%2===0)||(v==='ew'&&s%2===1);
  const tri=['0,0 100,0 50,50','100,0 100,100 50,50','0,100 100,100 50,50','0,0 0,100 50,50'], at=[[50,15],[85,51],[50,87],[15,51]];
  const comp=`<svg class="cp" viewBox="0 0 100 100" aria-hidden="true">${tri.map((p,s)=>`<polygon points="${p}" fill="${vul(s)?'#e53935':'#e9ecef'}" stroke="#555" stroke-width="1"/>`).join('')}<rect x="0.5" y="0.5" width="99" height="99" fill="none" stroke="#333" stroke-width="1.5"/>${['N','E','S','W'].map((L,s)=>(s===dl?`<circle cx="${at[s][0]}" cy="${at[s][1]}" r="10" fill="#111"/>`:'')+`<text x="${at[s][0]}" y="${at[s][1]+5}" text-anchor="middle" font-size="15" font-weight="700" fill="${s===dl||vul(s)?'#fff':'#222'}">${L}</text>`).join('')}<circle cx="50" cy="50" r="13" fill="#fff" stroke="#333" stroke-width="1.5"/><text x="50" y="55.5" text-anchor="middle" font-size="15" font-weight="700" fill="#222">${esc(board)}</text></svg>`;
  return `<div class="dg"><div class="h n">${handHtml(h[0])}</div><div class="h w">${handHtml(h[3])}</div>${comp}<div class="h e">${handHtml(h[1])}</div><div class="h s">${handHtml(h[2])}</div></div>`;
}
function ddHtml(a){
  if(!a||!a.t) return '';
  // the level each player makes as declarer (tricks − 6; – = not even one), as in BridgePlay: NT first, every seat
  const row=(d,L)=>`<tr><th>${L}</th>${[4,3,2,1,0].map(st=>{ const n=a.t[d]?a.t[d][st]:null; return `<td>${n==null?'':n>=7?n-6:'–'}</td>`; }).join('')}</tr>`;
  const p=a.par||{}, SY=['♣','♦','♥','♠','NT'];
  const over=p.level&&p.tricks!=null?p.tricks-6-p.level:null;
  const best=p.level?`${p.level}${SY[p.strain]||''}${p.dbl===2?'XX':p.dbl?'X':''} ${p.decl||''} ${over==null?'':over>0?'+'+over:over===0?'=':over} ${p.score!=null?p.score:''}`:(p.text||'');
  return `<div class="par">${suitHtml(best)}</div><table class="dd"><tr><th></th><th>NT</th><th>${suitHtml('♠')}</th><th>${suitHtml('♥')}</th><th>${suitHtml('♦')}</th><th>${suitHtml('♣')}</th></tr>${[[0,'N'],[2,'S'],[1,'E'],[3,'W']].map(([d,L])=>row(d,L)).join('')}</table>`;
}

// everything the page shows, from the tournament as it stands
function collect(){
  const s=getState(), pairs=getPairs(), boards=getBoards(), mv=getMovements(), mp=calcMP(), sh=scoringShows();
  const hands=(typeof ccHandsList==='function'?ccHandsList():(_cache['hands']||[])), dd=_cache['dd']||{};
  const ranking=Object.keys(pairs).filter(id=>!pairs[id].isPhantom).map(id=>{ const d=mp[id]||{mp:0,top:0,imp:0,boards:0}; return {id,no:pairNo(id),name:pairs[id].name||id,mp:d.mp,top:d.top,pm:d.mp-d.top/2,pct:d.top>0?d.mp/d.top*100:0,imp:d.imp||0,boards:d.boards}; })
    .sort((a,b)=>sh.byImp?b.imp-a.imp:(b.pct-a.pct||b.mp-a.mp));
  // each board: its results, each with the match points of both sides on that board
  const by={};
  for(const [k,b] of Object.entries(boards)){ if(!b||b.status!=='done'||b.notPlayed||b.sum) continue; const [t,r,bn]=k.split('_'); const m=mv[r+'_'+t]||{}; (by[bn]=by[bn]||[]).push({t:+t,r:+r,ns:m.ns,ew:m.ew,b}); }
  const E=Math.max(0,...Object.values(by).map(L=>L.length));   // Neuberg (as calcMP): a board with fewer results scaled up to the full top
  for(const L of Object.values(by)){
    const sc0=L.filter(x=>typeof x.b.nsScore==='number'), nb=sc0.length>1&&sc0.length<E, ftop=(E-1)*2;
    const sc=sc0, top=nb?ftop:Math.max(0,(sc.length-1)*2), nz=v=>nb?(v+1)*E/sc.length-1:v;
    for(const x of L){
      if(Array.isArray(x.b.xmp)){ const [a,b,t]=x.b.xmp; x.nsMP=+a; x.ewMP=+b; x.top=+t; x.pm=x.nsMP-x.top/2; x.imp=null; continue; }   // brought in: the other program's match points
      if(typeof x.b.nsScore!=='number'){ x.nsMP=x.ewMP=null; if(x.b.adjusted&&typeof ADJ_PCT!=='undefined'&&ADJ_PCT[x.b.nsScore]!=null){ const at=nb?ftop:Math.max(2,(sc.length-1)*2); x.top=at; x.nsMP=ADJ_PCT[x.b.nsScore]*at; x.ewMP=(ADJ_PCT[x.b.ewScore]!=null?ADJ_PCT[x.b.ewScore]:ADJ_PCT[x.b.nsScore])*at; x.pm=x.nsMP-at/2; x.imp=ADJ_IMP[x.b.nsScore]; } continue; }
      let m=0,imp=0; for(const y of sc){ if(y===x) continue; m+=x.b.nsScore>y.b.nsScore?2:x.b.nsScore===y.b.nsScore?1:0; imp+=scoreToIMP(x.b.nsScore-y.b.nsScore); }
      m=nz(m); x.nsMP=sc.length>1?m:null; x.ewMP=sc.length>1?top-m:null; x.pm=sc.length>1?m-top/2:null; x.imp=sc.length>1?imp/(sc.length-1):null; x.top=top;
    }
    L.sort((p,q)=>(q.b.nsScore||0)-(p.b.nsScore||0));
  }
  const nums=[...new Set(Object.keys(by).concat(hands.map(h=>String(h.board))))].sort((a,b)=>(+a||0)-(+b||0));
  const rounds=s.roundCount||Math.max(0,...Object.values(by).flat().map(x=>x.r));
  return {s,sh,ranking,by,nums,hands,dd,rounds};
}

const CSS=`.ccr{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d2733;background:#fff;max-width:1100px;margin:0 auto;padding:14px 14px 40px}
.ccr h1{color:#1d5534;font-size:1.6rem;margin:4px 0 8px}.ccr h2{color:#1d5534;font-size:1.25rem;margin:22px 0 8px}
.ccr .meta div{margin:3px 0}.ccr .r{color:#d32f2f}
.ccr table{border-collapse:collapse;width:100%}
.ccr .rank th,.ccr .res th,.ccr .dd th{background:#1d5534;color:#fff;padding:7px 6px;font-weight:700}
.ccr .rank td,.ccr .res td{padding:7px 6px;border-bottom:1px solid #e3e7ec;text-align:center}
.ccr .rank td.nm{text-align:left}.ccr .rank tr:nth-child(even) td,.ccr .res tr:nth-child(even) td{background:#f4f6f8}
.ccr .rank td.n{text-align:right;font-variant-numeric:tabular-nums}
.ccr .rank tr.pr{cursor:pointer}.ccr .rank tr.pr:hover td{background:#eef6f0}.ccr .rank tr.pr.open td{background:#e7f1ea;font-weight:700}
.ccr .rank tr.pd>td{padding:4px 0 10px;background:#fff!important;text-align:left}.ccr .pb{margin:4px 0 0;font-size:.88rem}.ccr .pb th{background:#e2eee5!important;color:#173f28!important}.ccr .rank tr.pd>td{max-width:0}.ccr .pbw{overflow-x:auto;width:100%}.ccr .pb a{color:#1d5534;font-weight:700}.ccr .pb td.sp{background:#f6faf7}.ccr .pb tr.tot td{font-weight:800;border-top:2px solid #1d5534;background:#fff}
.ccr .pgn{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:6px;margin:6px 0 10px}.ccr .pgn a{color:#1d5534;font-weight:700;text-decoration:none;min-width:30px;height:30px;line-height:30px;text-align:center;padding:0 6px;border-radius:15px}.ccr .pgn a.on{background:#1d5534;color:#fff}.ccr .pgn a.pv{padding:0 10px}.ccr .pgn a.off{color:#b8c2cc;pointer-events:none}.ccr .pgn i{color:#7a8794;font-style:normal}
.ccr .bds{display:grid;grid-template-columns:1fr;gap:16px}
@media (min-width:900px){.ccr .bds{grid-template-columns:1fr 1fr}}
.ccr .bd{min-width:0;border:1px solid #dfe5ec;border-radius:10px;padding:12px;box-shadow:0 1px 4px rgba(0,0,0,.08);background:#fff}
.ccr .bd h3{margin:0 0 8px;color:#1d5534}.ccr .bd h4{margin:14px 0 6px;color:#1d5534;font-size:1.15rem}
.ccr .dg{display:grid;grid-template-columns:1fr auto 1fr;grid-template-areas:". n ." "w c e" ". s .";gap:6px 12px;align-items:center;font-size:1.05rem;margin:0 auto;max-width:420px}.ccr .dg .w{justify-self:end}.ccr .dg .e{justify-self:start}.ccr .dg .n,.ccr .dg .s{justify-self:center}
.ccr .dg .n{grid-area:n}.ccr .dg .s{grid-area:s}.ccr .dg .w{grid-area:w}.ccr .dg .e{grid-area:e}.ccr .dg .h div{white-space:nowrap;line-height:1.35}
.ccr .cp{grid-area:c;width:110px;height:110px;justify-self:center;display:block}
.ccr .ddbox{min-width:0}.ccr .par{margin:0 0 6px;text-align:center;max-width:300px;font-size:1.05rem}.ccr .dd{width:auto;min-width:300px}.ccr .dd th{padding:8px 10px}.ccr .dd tr:first-child th{font-size:1.1rem}.ccr .dd td{padding:7px 10px;text-align:center;border:1px solid #e3e7ec;font-size:1.05rem}.ccr .dd th.r{color:#ff8a80}
.ccr .resw{overflow-x:auto}
.ccr .res{margin-top:6px;font-size:.92rem}.ccr .res td{white-space:nowrap}
.ccr .bar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
@media print{.ccr .bar,.ccr .pgn{display:none}.ccr .bd{display:block!important;break-inside:avoid;margin-bottom:12px}.ccr .bds{display:block}}
@media (max-width:640px){.ccr{padding:10px 6px 30px}.ccr h1{font-size:1.3rem}.ccr .res{font-size:.8rem}.ccr .res td,.ccr .res th{padding:5px 3px}.ccr .rank td,.ccr .rank th{padding:6px 3px;font-size:.85rem}.ccr .dg{font-size:.95rem;gap:4px 8px}.ccr .cp{width:88px;height:88px}.ccr .dd{min-width:0;width:100%}.ccr .par{max-width:none}.ccr .dd td,.ccr .dd th{padding:6px 4px}.ccr .bd{padding:10px 8px}.ccr .pgn{justify-content:center}}
.ccr .rhead{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin:4px 0 18px}
.ccr .rt{font-size:2.6rem;font-weight:500;color:#222;margin:0;line-height:1.1}
.ccr .back{display:inline-block;margin-top:6px;color:#2e7d32;font-size:1.2rem;text-decoration:none}
.ccr .rtools{display:flex;gap:6px}.ccr .rtools .ic{width:40px;height:40px;border-radius:50%;border:1px solid #d5dbe1;background:#fff;font-size:1.05rem;cursor:pointer}
.ccr .tt{color:#1d5534;font-size:1.7rem;font-weight:500;margin:6px 0 10px}
.ccr .meta{font-size:1.05rem;margin:0 0 16px}.ccr .meta div{margin:6px 0}
.ccr .rank{font-size:1.05rem}.ccr .rank td:nth-child(2),.ccr .rank td.n{white-space:nowrap}.ccr .rank th{background:#1d5534}.ccr .rank td{padding:9px 8px}
.ccr .rank .ar{color:#7fa48b;font-size:.8rem;display:inline-block;transition:transform .15s}.ccr .rank tr.open .ar{transform:rotate(90deg)}
.ccr .res th{background:#1d5534}.ccr .pb th{background:#e2eee5!important;color:#173f28!important;font-weight:600}
.ccr .res td.n{text-align:right;font-variant-numeric:tabular-nums}.ccr .res td.l{text-align:left}
.ccr .bhead{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:26px}.ccr .bhead h2{margin:0;color:#1d5534;font-weight:600}
.ccr .bhead .pgn{margin:0}
.ccr .bd{border:1px solid #e3e7ec;border-radius:4px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.ccr .bd h3{display:none}.ccr .bnote{text-align:center;font-weight:700;color:#1d5534;background:#f3f6f4;border-radius:999px;padding:4px 12px;margin:0 auto 8px;width:fit-content;font-size:.9rem}.ccr .bd h4{color:#1d5534}
.ccr .dg .h div{font-size:1.1rem;letter-spacing:.5px}.ccr .dg .sy{display:inline-block;width:20px}
@media (max-width:640px){.ccr .rt{font-size:1.9rem}.ccr .tt{font-size:1.3rem}.ccr .meta{font-size:.95rem}.ccr .rank{font-size:.9rem}.ccr .rank td{padding:7px 4px}.ccr .dg .h div{font-size:1rem}.ccr .bhead{justify-content:center}}
/* BridgePlay's own look */
.ccr .wab{background:#25d366;color:#fff;border:0;border-radius:999px;padding:9px 14px;font-size:1rem;font-weight:700;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap}.ccr .wab .ico{width:20px;height:20px}.ccr .rtools .closeb.ic{width:auto;height:auto;border-radius:999px;padding:9px 16px;font-size:1rem;font-weight:700}.ccr .rtools{display:flex;flex-direction:column;align-items:flex-end;gap:8px}
.ccr .rhead{background:linear-gradient(135deg,#1d5534,#2f7a4a);border-radius:14px;padding:16px 18px;color:#fff;box-shadow:0 3px 10px rgba(0,0,0,.18)}
.ccr .rt{color:#f3d36b;font-family:Georgia,"Times New Roman",serif;letter-spacing:.5px}
.ccr .back{background:rgba(255,255,255,.14);color:#fff;border-radius:999px;padding:4px 14px;font-size:1rem;margin-top:10px}.ccr .back::before{content:"← "}
.ccr .rtools .ic{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.3);color:#fff}
.ccr .tt{color:#1d5534;border-left:5px solid #d4a017;padding-left:10px}
.ccr .meta{display:flex;flex-wrap:wrap;gap:6px 18px;color:#44524a}.ccr .meta div{margin:0;background:#f3f6f4;border-radius:999px;padding:4px 12px}
.ccr .rank{border-radius:10px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08)}.ccr .rank tr:first-child th{border-bottom:3px solid #d4a017}
.ccr .rank tr.pr:nth-of-type(2) td:first-child,.ccr .rank tr.pr td:first-child{font-weight:700}
.ccr .bhead h2{color:#1d5534}.ccr .pgn a.on{background:#1d5534}.ccr .pgn a{color:#1d5534}
.ccr .bd{border-radius:14px;border-color:#dfe8e2}.ccr .bd h4{color:#1d5534}
.ccr .dg{background:radial-gradient(ellipse at center,#2f7a4a 0%,#1d5534 75%);border-radius:12px;padding:12px 8px;max-width:none}
.ccr .dg .h{background:#fffdf7;border-radius:8px;padding:4px 10px;box-shadow:0 2px 5px rgba(0,0,0,.3)}
.ccr .cp{filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))}
.ccr .dd th{background:#1d5534}.ccr .dd tr:first-child th{border-bottom:3px solid #d4a017}
.ccr .nedbar{display:flex;gap:8px;justify-content:flex-end;margin:0 0 8px}.ccr .nedbar button{border:0;border-radius:999px;padding:9px 16px;font-size:1rem;font-weight:700;cursor:pointer}.ccr .nedgo{background:#f3f6f4;color:#1d5534;border:1px solid #cfdcd3!important}.ccr .nedsave{background:#1d5534;color:#fff}.ccr .nedno{background:#c0392b;color:#fff}.ccr .ned{display:flex;flex-wrap:wrap;gap:4px}.ccr .ned input{flex:1 1 120px;min-width:0;padding:7px 8px;font-size:1rem;border:1px solid #9fb8a7;border-radius:6px}
@media print{.ccr .nedbar{display:none}.ccr .rhead{background:none;color:#000;box-shadow:none}.ccr .rt{color:#000}.ccr .dg{background:none}}`;

// the names of a finished tournament: only the TD corrects them (the club's password, or the club's owner)
let NED=false;
const nedSplit=n=>{ const v=String(n||''); if(/^(NS|EW|Pair|Par|Çift)\s*\d+$/i.test(v.trim())) return ['','']; const x=v.split(' & '); return [x[0]||'',x.slice(1).join(' & ')||'']; };
const nedCell=p=>{ const [a,b]=nedSplit(p.name); return `<span class="ned" onclick="event.stopPropagation()"><input data-ned="${esc(p.id)}" data-k="0" data-member value="${esc(a)}" maxlength="40"><input data-ned="${esc(p.id)}" data-k="1" data-member value="${esc(b)}" maxlength="40"></span>`; };
// what may be corrected: the tournament just finished, or one in the archive (a team match's record is never changed)
// the tournament being played: only the TD sees its results (the club password), and corrects them (the user, 2026-12-16)
let RUN_OK=false;
window.ccRunOpen=async function(kind){ kind=kind==='s'?'s':'n';
  try{ _tdOk=0; }catch(e){} const ok=typeof bmTdAuth==='function'&&await bmTdAuth(); try{ _tdOk=0; }catch(e){}
  if(!ok) return;
  try{ await Promise.all(['hands','dd','boards','pairs','movements','state'].concat(kind==='n'?['playerdb']:[]).map(k=>DB.get(k))); }catch(e){}
  SRC=null; RUN_OK=kind; NED=kind; layerEl(); if(kind==='s'){ scePickTable(); return; } ccResultsDraw();
};
// the score of the tournament being played (the user, 2026-12-17): the TD plays too, so sees no score: the table number,
// then the board number, then BridgeScore's own screens, empty, for the new score
const scePickCss=`<style>.scp{max-width:560px;margin:0 auto;padding:16px;font-family:inherit}.scp h1{color:#1d5534;font-size:1.6rem;margin:4px 0 6px}.scp .sub{color:#555;font-size:1.1rem;margin-bottom:14px}
.scp .g{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.scp .k{min-height:74px;border-radius:14px;border:2px solid #d4a017;background:#1d5534;color:#fff;font-size:1.5rem;font-weight:800;cursor:pointer}
.scp .k small{display:block;font-size:.85rem;font-weight:600;color:#f3e3a8}.scp .bk{margin-top:16px;width:100%;min-height:56px;border-radius:12px;border:0;background:#c0392b;color:#fff;font-size:1.15rem;font-weight:700}</style>`;
window.scePickTable=function(){
  const L=v=>window.i18nText?i18nText(v):v, el=layerEl(), n=+getState().tableCount||0, B=getBoards();
  const keys=[]; for(let t=1;t<=n;t++) keys.push(`<button class="k" onclick="scePickBoard(${t})">${t}<small>${Object.keys(B).filter(k=>+k.split('_')[0]===t).length} ${L('boards')}</small></button>`);
  el.innerHTML=scePickCss+`<div class="scp"><h1>✏️ ${L('Correct the score')}</h1><div class="sub">${L('Choose the table number')}</div><div class="g">${keys.join('')}</div><button class="bk" onclick="ccNamesCancel()">${L('Close')}</button></div>`; el.scrollTop=0;
};
window.scePickBoard=function(t,r){ window._sceR=r||null;
  const L=v=>window.i18nText?i18nText(v):v, el=layerEl(), B=getBoards();
  const ks=Object.keys(B).filter(k=>+k.split('_')[0]===+t&&(!r||+k.split('_')[1]===+r)).sort((a,b)=>(+a.split('_')[1]-+b.split('_')[1])||(+a.split('_')[2]-+b.split('_')[2]));
  const keys=ks.map(k=>`<button class="k" onclick="ccScoreEdit('${esc(k)}',1)">${esc(k.split('_')[2])}<small>${L('Round')} ${esc(k.split('_')[1])}</small></button>`).join('');
  el.innerHTML=scePickCss+`<div class="scp"><h1>✏️ ${L('Table')} ${t}${r?' · '+L('Round')+' '+r:''}</h1><div class="sub">${ks.length?L('Choose the board number'):L('No scores entered at this table yet')}</div><div class="g">${keys}</div><button class="bk" style="background:#555" onclick="${MOVFIX?'ccMoveBack()':'scePickTable()'}">‹ ${L('Back')}</button></div>`; el.scrollTop=0;
};
function nedCan(){ if(SRC==null) return getState().status==='finished'||RUN_OK; return SRC<getArchives().length; }
// names and scores apart (the user, 2026-12-16): the one tapped asks the club password, every time, from every account
window.ccNamesEdit=async function(kind){ kind=kind==='s'?'s':'n'; try{ if(kind==='n'&&!_cache['playerdb']) DB.get('playerdb'); }catch(e){}
  try{ _tdOk=0; }catch(e){}
  const ok=typeof bmTdAuth==='function'&&await bmTdAuth();
  try{ _tdOk=0; }catch(e){}
  if(!ok) return; NED=kind; ccResultsDraw();
};
window.ccNamesCancel=function(){ NED=false; if(RUN_OK&&SRC==null){ RUN_OK=false; ccResultsIndex(); return; } ccResultsDraw(); };
window.ccNamesSave=async function(){
  const L=v=>window.i18nText?i18nText(v):v, nm={};
  document.querySelectorAll('#ccLayer input[data-ned]').forEach(i=>{ const id=i.getAttribute('data-ned'); (nm[id]=nm[id]||['',''])[+i.getAttribute('data-k')]=clubNameFix(i.value).slice(0,40); });
  const put=P=>{ for(const [id,[a,b]] of Object.entries(nm)){ if(!P[id]) continue; const n=a&&b?a+' & '+b:(a||b); if(n) P[id].name=n; } };
  try{
    try{ if(typeof PlayerDB!=='undefined') PlayerDB.save(Object.values(nm).flat().filter(Boolean)); }catch(e){}
    if(SRC==null){ const P=JSON.parse(JSON.stringify(getPairs())); put(P); await setPairs(P);
      // its copy in the archive too (the list of results shows that one)
      const st=getState()._startedAt, a=st&&(await archivesFresh()).find(x=>x&&x.state&&x.state._startedAt===st); if(a) await archiveChange(arcKey(a),(A,k)=>{ A[k].pairs=A[k].pairs||{}; put(A[k].pairs); }); }
    else { const a=resArc()[SRC]; const j=await archiveChange(arcKey(a),(A,k)=>{ A[k].pairs=A[k].pairs||{}; put(A[k].pairs); }); if(j<0) throw new Error('gone'); SRC=j; }
  }catch(e){ toast('❌ '+L('Not saved — please log in again')); return; }
  NED=false; toast('✅ '+L('Saved')); if(RUN_OK&&SRC==null){ RUN_OK=false; ccResultsIndex(); return; } ccResultsDraw();
};
// a score corrected by the TD (in the same mode as the names): the contract, who played it, the tricks, the lead → the score again
const sceBoards=()=>withSrc(()=>getBoards());
// stores one board result (null = deleted) in the running tournament (+ its archive copy) or in the archive shown
async function sceStore(key,nb){
  const put=o=>{ if(nb) o[key]=nb; else delete o[key]; };
  if(SRC==null){ const B=JSON.parse(JSON.stringify(getBoards())); put(B); await setBoards(B);
    const st=getState()._startedAt, a=st&&(await archivesFresh()).find(x=>x&&x.state&&x.state._startedAt===st); if(a) await archiveChange(arcKey(a),(A,k)=>{ A[k].boards=A[k].boards||{}; put(A[k].boards); }); }
  else { const a=resArc()[SRC]; const j=await archiveChange(arcKey(a),(A,k)=>{ A[k].boards=A[k].boards||{}; put(A[k].boards); }); if(j<0) throw new Error('gone'); SRC=j; }
}
window.ccScoreEdit=async function(key,fresh){
  const L=v=>window.i18nText?i18nText(v):v;
  let b=sceBoards()[key]; if(!b) return;
  // the user (2026-12-19): the old score is deleted first, then the score is entered again
  if(!fresh){ const [,,bn0]=key.split('_'); if(!await confirmDialog(L('Delete the old score and enter it again?'),{title:L('Board')+' '+bn0,confirmLabel:L('Delete')})) return;
    try{ await sceStore(key,null); }catch(e){ toast('❌ '+L('Not saved — please log in again')); return; }
    window._sceOld={key,b}; ccResultsDraw(); fresh=1; }
  else window._sceOld={key,b};
  const [t,r,bn]=key.split('_'), x=withSrc(()=>({s:getState(),m:getMovements()[r+'_'+t]||{},P:getPairs()}));
  let el=document.getElementById('sceBox'); if(!el){ el=document.createElement('div'); el.id='sceBox'; document.body.appendChild(el); }
  el.style.cssText='position:fixed;inset:0;z-index:100000;overflow:auto;background:var(--bg,#e3ebe5)';
  // the BridgeScore's own screens (the user, 2026-12-16: "as in the BridgeScore"): contract → declarer → lead → tricks → OK
  window._bmFix={key,t:+t,r:+r,...x,el:()=>document.getElementById('sceBox')};
  const vuln=b.vuln||getVuln(+bn||1);
  boardForm={level:null,suit:null,declarer:null,result:0,doubled:'',leadSuit:'',leadRank:'',isPass:false,vuln,boardNo:+bn||bn};
  renderBoardForm(boardForm.boardNo,vuln,fresh?undefined:b);
};
window.sceClose=function(){ window._bmFix=null; const el=document.getElementById('sceBox'); if(el) el.remove(); };
// ⚖️ A · Average on the correction screen (the user, 2026-12-19)
window.sceSaveAdj=function(ns,ew){ return sceSave({contract:`ADJ(${ns}/${ew})`,nsScore:ns,ewScore:ew,adjusted:true,td:true,notPlayed:false,level:null,suit:null,declarer:null,result:0,doubled:'',lead:'',leadSuit:'',leadRank:''}); };
window.sceSave=async function(adj){
  const L=v=>window.i18nText?i18nText(v):v, X=window._bmFix, f=boardForm; if(!X) return;
  let d;
  if(adj&&adj.contract) d=adj;
  else if(f.notPlayed) d={contract:'Not played',notPlayed:true,level:null,suit:null,declarer:null,result:0,doubled:'',lead:'',leadSuit:'',leadRank:'',nsScore:null,ewScore:null};
  else if(f.isPass) d={contract:'PASS',notPlayed:false,level:null,suit:null,declarer:null,result:0,doubled:'',lead:'',leadSuit:'',leadRank:'',nsScore:0,ewScore:0};
  else { if(!f.level||!f.suit||!f.declarer) return; const sc=calcScore(f.level,f.suit,f.declarer,f.result||0,f.vuln,f.doubled), res=f.result||0;
    d={contract:f.level+f.suit+(f.doubled||'')+' '+f.declarer+(res>0?' +'+res:res===0?' =':' '+res),notPlayed:false,level:f.level,suit:f.suit,declarer:f.declarer,result:res,doubled:f.doubled||'',
      lead:f.leadSuit&&f.leadRank?f.leadSuit+f.leadRank:'',leadSuit:f.leadSuit||'',leadRank:f.leadRank||'',nsScore:sc,ewScore:-sc}; }
  const old=sceBoards()[X.key]||((window._sceOld||{}).key===X.key?{...window._sceOld.b}:{}), nb={...old,...d,vuln:f.vuln,adjusted:!!d.adjusted,status:'done',tdFix:Date.now()};
  Object.keys(nb).forEach(k=>{ if(nb[k]===null&&(k==='nsScore'||k==='ewScore')) delete nb[k]; });
  try{ await sceStore(X.key,nb); window._sceOld=null; }catch(err){ toast('❌ '+L('Not saved — please log in again')); return; }
  sceClose(); toast('✅ '+L('Saved')); if(RUN_OK==='s'&&SRC==null){ scePickBoard(X.t,window._sceR); return; } const y=(document.getElementById('ccLayer')||{}).scrollTop; ccResultsDraw(); const el=document.getElementById('ccLayer'); if(el&&y) el.scrollTop=y;
};
function pageHtml(withBar){
  const L=v=>window.i18nText?i18nText(v):v;
  const {s,sh,ranking,by,nums,hands,dd,rounds}=collect();
  const date=(s._finishedAt||s._startedAt||new Date().toISOString()).slice(0,10);
  // numbers as the reader writes them (46,70 or 46.70)
  const loc={tr:'tr-TR',no:'nb-NO',es:'es-ES',fr:'fr-FR',it:'it-IT',de:'de-DE',ru:'ru-RU',pl:'pl-PL',zh:'zh-CN',sv:'sv-SE',fi:'fi-FI'}[(()=>{ try{ return localStorage.getItem('bricskor_language'); }catch(e){ return ''; } })()]||'en-GB';
  const num=v=>typeof v==='number'&&isFinite(v)?(v+0||0).toLocaleString(loc,{minimumFractionDigits:2,maximumFractionDigits:2}):'';
  const pts=x=>sh.byImp?x.imp:x.pm;   // a result's points: ± match points, or IMPs in a team match
  const conCells=b=>{ const pass=!b.level; if(pass&&b.adjusted&&typeof b.nsScore==='string') return `<td class="c" colspan="4">${esc(b.nsScore)} / ${esc(b.ewScore||b.nsScore)}</td>`; return pass?`<td class="c" colspan="3">PASS</td><td class="c">${suitHtml(b.lead||'')}</td>`:`<td class="c l">${suitHtml(b.level+(b.suit||'')+(b.doubled||''))}</td><td>${esc(b.declarer||'')}</td><td>${b.level+6+(+b.result||0)}</td><td class="c">${suitHtml(b.lead||'')}</td>`; };
  // a pair tapped in the ranking: its boards (the opponents, the contract, the result, the points), and the points again by
  // who played the hand: as declarer, or in defence by who led, under each player's name
  const pairBoards=(id,name)=>{
    const rows=[], who=String(name||'').split(/\s+-\s+/).map(n=>{ const w=n.trim().split(/\s+/); return (w[0]&&w[1]&&w[0].replace(/\.$/,'').length<=1?w[0]+' '+w[1]:w[0])||'?'; }); while(who.length<2) who.push('?');
    for(const [bn,L2] of Object.entries(by)) for(const x of L2){
      if(x.ns!==id&&x.ew!==id) continue;
      const me=x.ns===id, b=x.b, ns=typeof b.nsScore==='number'?b.nsScore:null, p=pts(x), d='NESW'.indexOf(b.declarer||'');
      const R={bn:+bn||bn,r:x.r,me:pairNo(id),opp:pairNo(me?x.ew:x.ns),b,sc:ns==null?null:(me?ns:-ns),p:p==null?null:(me?p:-p),dc:null,df:null};
      if(b.level&&d>=0){ const ours=me?d%2===0:d%2===1; if(ours) R.dc=d<2?0:1; else R.df=((d+1)%4)<2?0:1; }
      rows.push(R);
    }
    rows.sort((a,b)=>a.r-b.r||a.bn-b.bn);
    if(!rows.length) return `<div style="padding:8px">—</div>`;
    const cell=(x,k,i)=>`<td class="sp">${x[k]===i?num(x.p):''}</td>`, sum=(k,i)=>num(rows.filter(x=>x[k]===i&&x.p!=null).reduce((a,x)=>a+x.p,0));
    return `<div class="pbw"><table class="res pb"><tr><th rowspan="2">${L('Board')}</th><th rowspan="2" colspan="2">${L('Pair')}</th><th rowspan="2" colspan="4">${L('Contract')}</th><th rowspan="2">${L('Score')}</th><th rowspan="2">${L('Points')}</th><th colspan="2">${L('Declarer')}</th><th colspan="2">${L('Defence')}</th></tr><tr><th>${esc(who[0])}</th><th>${esc(who[1])}</th><th>${esc(who[0])}</th><th>${esc(who[1])}</th></tr>${rows.map(x=>`<tr><td><a href="#b${esc(x.bn)}" onclick="return window.ccrGo?ccrGo('${esc(x.bn)}'):true">${esc(bName(x.bn,s))}</a></td><td>${esc(x.me)}</td><td>${esc(x.opp)}</td>${conCells(x.b)}<td class="n">${x.sc==null?'':x.sc}</td><td class="n">${num(x.p)}</td>${cell(x,'dc',0)}${cell(x,'dc',1)}${cell(x,'df',0)}${cell(x,'df',1)}</tr>`).join('')}<tr class="tot"><td colspan="9"></td><td class="sp">${sum('dc',0)}</td><td class="sp">${sum('dc',1)}</td><td class="sp">${sum('df',0)}</td><td class="sp">${sum('df',1)}</td></tr></table></div>`;
  };
  const cols=sh.byImp?4:5;
  const nameOnly=RUN_OK==='n'&&SRC==null;   // the tournament being played, names only: no score seen (the user, 2026-12-16)
  if(nameOnly) ranking.sort((a,b)=>(+a.no||0)-(+b.no||0));
  const rank=nameOnly?`<table class="rank"><tr><th>${L('Pair')}</th><th>${L('Name')}</th></tr>${ranking.map(p=>`<tr><td>${esc(p.no)}</td><td class="nm">${withBar?nedCell(p):esc(p.name)}</td></tr>`).join('')}</table>`
    :`<table class="rank"><tr><th>${L('Place')}</th><th>${L('Pair')}</th><th>${L('Name')}</th>${sh.byImp?'<th>IMP</th>':`<th>${L('Points')}</th><th>%</th>`}</tr>${ranking.map((p,i)=>`<tr class="pr" onclick="var d=this.nextElementSibling;d.hidden=!d.hidden;this.classList.toggle('open')"><td>${i+1}</td><td>${esc(p.no)}</td><td class="nm">${NED==='n'&&withBar?nedCell(p):`<span class="ar">▸</span> ${esc(p.name)}`}</td>${sh.byImp?`<td class="n">${num(p.imp)}</td>`:`<td class="n">${num(p.pm)}</td><td class="n">${num(p.pct)}</td>`}</tr><tr class="pd" hidden><td colspan="${cols}">${pairBoards(p.id,p.name)}</td></tr>`).join('')}</table>`;
  const boardsHtml=nums.map(bn=>{
    const hd=hands.find(h=>String(h.board)===String(bn)), a=dd[String(bn)], L2=by[bn]||[];
    const res=L2.length?`<div class="resw"><table class="res"><tr><th colspan="2">${L('Pair')}</th><th>${L('Round')}</th><th colspan="4">${L('Contract')}</th><th colspan="2">${L('Score')}</th><th colspan="2">${sh.byImp?L('Points'):'%'}</th>${NED==='s'&&withBar?'<th></th>':''}</tr>${L2.map(x=>{
      const b=x.b, ns=typeof b.nsScore==='number'?b.nsScore:null, p=pts(x);
      const ed=NED==='s'&&withBar?`<td class="c">${Array.isArray(b.xmp)?'':`<button class="sced" onclick="ccScoreEdit('${esc(x.t+'_'+x.r+'_'+bn)}')">✏️</button>`}</td>`:'';
      return `<tr><td>${esc(pairNo(x.ns))}</td><td>${esc(pairNo(x.ew))}</td><td>${x.r}</td>${conCells(b)}<td class="n">${ns>0?ns:ns===0?'0':'–'}</td><td class="n">${ns<0?-ns:'–'}</td>${sh.byImp?`<td class="n">${num(p)}</td><td class="n">${p==null?'':num(-p)}</td>`:`<td class="n">${x.nsMP==null||!x.top?'':num(x.nsMP/x.top*100)}</td><td class="n">${x.ewMP==null||!x.top?'':num(x.ewMP/x.top*100)}</td>`}${ed}</tr>`;
    }).join('')}</table></div>`:'';
    return `<div class="bd" id="b${esc(bn)}" data-bl="${esc(bName(bn,s))}"><h3>${L('Board')} ${esc(bName(bn,s))}${s._pb?' · '+L('Round')+' '+bRound(bn,s):''}</h3>${hd&&hd.note?`<div class="bnote">${esc(hd.note)}</div>`:''}${hd?diagram(hd,bn):''}${a?`<div class="ddbox"><h4>Double Dummy</h4>${ddHtml(a)}</div>`:''}${L2.length?`<h4>${L('Board')} ${esc(bName(bn,s))} · ${L('Results')}</h4>`:''}${res}</div>`;
  }).join('');
  // the ranking as a WhatsApp message (place, name, % or IMP), with the link to BridgePlay
  // the ranking for WhatsApp: drawn as a picture like this table (ccShareImg), sent with the BridgePlay link under it
  window._ccShare={club:CLUB_NAME||'',title:String(s.name||L('Tournament')).includes(date)?String(s.name||L('Tournament')):(s.name||L('Tournament'))+' '+date,
    imp:!!sh.byImp,h:[L('Place'),L('Pair'),L('Name'),sh.byImp?'IMP':L('Points'),'%'],
    rows:ranking.map((p,i)=>[String(i+1),String(p.no||''),String(p.name||''),sh.byImp?num(p.imp):num(p.pm),sh.byImp?'':num(p.pct)])};
  window._ccShareTxt='🏆 '+(CLUB_NAME?CLUB_NAME+' — ':'')+window._ccShare.title+'\n\n'+ranking.map((p,i)=>`${i+1}. ${p.name||p.no}  ${sh.byImp?num(p.imp)+' IMP':num(p.pct)+' %'}`).join('\n');
  const head=withBar?`<div class="rhead"><div><h1 class="rt">${L('Results')}</h1><a href="#" class="back" onclick="ccResultsIndex();return false;">${L('Back')}</a></div><div class="rtools">${nameOnly?'':`<button class="wab" title="WhatsApp" onclick="ccResultsShare()">${typeof ICON_WA!=='undefined'?ICON_WA:''} WhatsApp</button>`}<button class="closeb ic" title="${esc(L('Close'))}" onclick="ccResultsClose()">${L('Close')}</button></div></div>`:'';
  return `<div class="ccr">${head}<h2 class="tt">${esc(s.name||L('Tournament'))}${String(s.name||'').includes(date)?'':' '+esc(date)}</h2>
    <div class="meta"><div>${L('Date')}: ${esc(date)}</div><div>${L('Club')}: ${esc(CLUB_NAME||'')}</div><div>${L('Boards')}: ${nums.length}, ${L('rounds')}: ${rounds}, ${L('pairs')}: ${ranking.length}</div></div>
    ${!nameOnly&&typeof teamScoreHtml==='function'?teamScoreHtml():''}${withBar&&nedCan()?(NED==='n'?`<div class="nedbar"><button class="nedsave" onclick="ccNamesSave()">💾 ${L('Save')}</button><button class="nedno" onclick="ccNamesCancel()">${L('Cancel')}</button></div>`
      :NED==='s'?`<div class="nedbar"><span style="margin-right:auto;align-self:center;font-weight:700;color:#1d5534">✏️ ${L('Tap ✏️ next to a result')}</span><button class="nedsave" onclick="ccNamesCancel()">✓ ${L('Done')}</button></div>`
      :`<div class="nedbar"><button class="nedgo" onclick="ccNamesEdit('n')">✏️ ${L('Correct the names')}</button><button class="nedgo" onclick="ccNamesEdit('s')">✏️ ${L('Correct the score')}</button></div>`):''}${rank}${nameOnly?'':`<div class="bhead"><h2>${L('Boards')}</h2><div class="pgn" data-prev="${esc(L('Previous'))}" data-next="${esc(L('Next'))}"></div></div><div class="bds">${boardsHtml}</div><div class="pgn pgn2" data-prev="${esc(L('Previous'))}" data-next="${esc(L('Next'))}"></div>`}</div>`;
}
/* the pages of boards (two on a wide screen, one on a phone); runs in the program and inside the saved page, so it
   uses nothing from the program */
function pager(){
  var R=document.querySelector('.ccr'); if(!R) return;
  var B=[].slice.call(R.querySelectorAll('.bd')), navs=[].slice.call(R.querySelectorAll('.pgn')), cur=0;
  var per=function(){ return window.matchMedia&&window.matchMedia('(min-width:900px)').matches?2:1; };
  var count=function(){ return Math.max(1,Math.ceil(B.length/per())); };
  function draw(){
    var P=count(), h='', gap=false;
    var a=function(i,t,c,off){ return '<a href="#" data-p="'+i+'" class="'+(c||'')+(off?' off':'')+'">'+t+'</a>'; };
    // only Previous / Next: each board's number is on its results (the user, 2026-12-16)
    navs.forEach(function(n){ n.innerHTML=h+a(cur-1,n.getAttribute('data-prev'),'pv',cur===0)+a(cur+1,n.getAttribute('data-next'),'pv',cur>=P-1); });
  }
  function show(p){ var n=per(); cur=Math.max(0,Math.min(count()-1,p)); B.forEach(function(b,i){ b.style.display=Math.floor(i/n)===cur?'':'none'; }); draw(); }
  navs.forEach(function(n){ n.addEventListener('click',function(e){ var t=e.target.closest('[data-p]'); if(!t) return; e.preventDefault(); if(t.className.indexOf('off')>=0) return; show(+t.getAttribute('data-p')); var top=R.querySelector('.pgn'); if(top) top.scrollIntoView(); }); });
  window.ccrGo=function(bn){ var i=-1; B.forEach(function(b,k){ if(b.id==='b'+bn) i=k; }); if(i<0) return true; show(Math.floor(i/per())); B[i].scrollIntoView(); return false; };
  var w=per(); window.addEventListener('resize',function(){ if(per()!==w){ w=per(); show(cur); } });
  show(0);
}
// the ranking as a picture (1080 px wide): the club and the tournament on green, the table as on the page (dark green head
// with a gold line, light rows), long names on two lines
function ccShareImg(d){
  const W=1080, P=36, F='"Segoe UI",Roboto,Arial,sans-serif', c=document.createElement('canvas'), x=c.getContext('2d');
  const cols=d.imp?[[P+16,90,'l'],[P+110,90,'l'],[P+210,630,'l'],[W-P-20,170,'r']]:[[P+16,90,'l'],[P+110,90,'l'],[P+210,520,'l'],[W-P-180,140,'r'],[W-P-20,140,'r']];
  const wrap=(t,w)=>{ x.font='36px '+F; if(x.measureText(t).width<=w) return [t]; const ws=t.split(' '); let a='',lines=[]; for(const wd of ws){ const n=a?a+' '+wd:wd; if(x.measureText(n).width>w&&a){ lines.push(a); a=wd; } else a=n; } lines.push(a); return lines.slice(0,2); };
  const rows=d.rows.map(r=>({r,l:wrap(r[2],cols[2][1])})), RH=r=>r.l.length>1?118:86, HH=300, TH=80;
  c.width=W; c.height=HH+TH+rows.reduce((a,r)=>a+RH(r),0)+110;
  x.fillStyle='#fff'; x.fillRect(0,0,W,c.height);
  const rr=(X,Y,w,h,rad)=>{ x.beginPath(); x.moveTo(X+rad,Y); x.arcTo(X+w,Y,X+w,Y+h,rad); x.arcTo(X+w,Y+h,X,Y+h,rad); x.arcTo(X,Y+h,X,Y,rad); x.arcTo(X,Y,X+w,Y,rad); x.closePath(); };
  let g=x.createLinearGradient(0,0,W,260); g.addColorStop(0,'#1d5534'); g.addColorStop(1,'#2f7a4a'); x.fillStyle=g; rr(P,P,W-2*P,230,34); x.fill();
  x.fillStyle='#f3d27a'; x.font='bold 64px Georgia,serif'; x.fillText('🏆 '+(d.club||'BridgePlay'),P+40,P+100);
  x.fillStyle='#fff'; x.font='40px '+F; x.fillText(d.title,P+40,P+175);
  let y=HH; x.fillStyle='#1d5534'; rr(P,y,W-2*P,TH+20,24); x.fill(); x.fillRect(P,y+30,W-2*P,TH-30);
  x.fillStyle='#d4a017'; x.fillRect(P,y+TH,W-2*P,8);
  x.fillStyle='#fff'; x.font='bold 34px '+F; d.h.slice(0,cols.length).forEach((h,i)=>{ const [cx,,al]=cols[i]; x.textAlign=al==='r'?'right':i===2?'center':'left'; x.fillText(h,i===2?cx+cols[2][1]/2:cx,y+52); });
  y+=TH+8;
  rows.forEach((o,k)=>{ const h=RH(o); x.fillStyle=k%2?'#fff':'#f3f5f7'; x.fillRect(P,y,W-2*P,h); x.fillStyle='#e3e7eb'; x.fillRect(P,y+h-2,W-2*P,2);
    const mid=y+h/2+13; x.fillStyle='#1b2a22';
    x.textAlign='left'; x.font='bold 38px '+F; x.fillText(o.r[0],cols[0][0],mid); x.font='36px '+F; x.fillText(o.r[1],cols[1][0],mid);
    o.l.forEach((t,i)=>x.fillText(t,cols[2][0],o.l.length>1?y+50+i*44:mid));
    x.textAlign='right'; for(let i=3;i<cols.length;i++){ x.font=(i===cols.length-1?'bold ':'')+'36px '+F; x.fillText(o.r[i],cols[i][0],mid); }
    y+=h; });
  x.textAlign='center'; x.fillStyle='#2e7d32'; x.font='bold 34px '+F; x.fillText('♠♥♦♣ BridgePlay',W/2,y+70);
  return c;
}
window.ccShareImg=ccShareImg;
window.ccResultsShare=async function(){
  const d=window._ccShare; if(!d) return;
  const link='BridgePlay: https://servetsvm.github.io/bridge/';
  try{
    const blob=await new Promise(r=>ccShareImg(d).toBlob(r,'image/png'));
    const file=new File([blob],'results-'+String(d.title).replace(/[^\w\-]+/g,'_').slice(0,40)+'.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){ try{ await navigator.share({files:[file],text:link}); return; }catch(e){ if(e&&e.name==='AbortError') return; } }
  }catch(e){}
  // no picture sharing here (a computer): the ranking as text
  window.open('https://wa.me/?text='+encodeURIComponent((window._ccShareTxt||'')+'\n\n'+link),'_blank','noopener');
};
window.ccResultsClose=function(){ MOVFIX=false; if(window._ccResultsOnly){ try{ const P=window.parent; if(P&&P!==window&&typeof P.closeClubs==='function'){ P.closeClubs(); return; } }catch(e){} history.back(); return; } ccClose&&ccClose(); };
// ── the federation's file (the user, 2026-12-16): a tournament's results to send to the bridge federation,
// a PBN 2.1 file (the user: "PBN olabilir"): the hands, each board's results with their match points or IMPs, the ranking
const PBN_S={'♣':'C','♦':'D','♥':'H','♠':'S','NT':'NT','N':'NT'};
function fedPbn(){
  const {s,sh,ranking,by,nums,hands}=collect();
  const q=v=>String(v==null?'':v).replace(/["\\\r\n]/g,' ').trim();
  const date=(s._finishedAt||s._startedAt||new Date().toISOString()).slice(0,10).replace(/-/g,'.');
  const ev=q(s.name||'Tournament'), site=q(typeof CLUB_NAME!=='undefined'&&CLUB_NAME||'');
  const VUL={None:'None',NS:'NS',EW:'EW',Both:'All',All:'All'};
  const lead=v=>{ const m=String(v||'').match(/([♠♥♦♣])\s*(10|[2-9TJQKA])/); return m?PBN_S[m[1]]+(m[2]==='10'?'T':m[2]):'-'; };
  const n2=v=>typeof v==='number'&&isFinite(v)?String(Math.round(v*100)/100):'-';
  const imp=!!sh.byImp, list=nums.filter(bn=>(by[bn]||[]).length);
  if(!list.length) return null;
  let out=`% PBN 2.1\n% EXPORT\n% BridgeScore (BridgePlay) ${site}\n\n`;
  list.forEach((bn,k)=>{
    const hd=hands.find(h=>String(h.board)===String(bn))||{}, L2=(by[bn]||[]).slice().sort((a,b)=>a.r-b.r||a.t-b.t);
    out+=`[Event "${ev}"]\n[Site "${site}"]\n[Date "${date}"]\n[Board "${q(bName(bn,s))}"]\n[West ""]\n[North ""]\n[East ""]\n[South ""]\n`;
    out+=`[Dealer "${/^[NESW]$/.test(hd.dealer||'')?hd.dealer:'NESW'[(Math.max(1,+bn||1)-1)%4]}"]\n[Vulnerable "${VUL[hd.vulnerable]||VUL[getVuln(Math.max(1,+bn||1))]||'None'}"]\n`;
    if(hd.deal) out+=`[Deal "${q(hd.deal)}"]\n`;
    out+=`[Scoring "${imp?'IMP':'MP'}"]\n[Declarer "?"]\n[Contract "?"]\n[Result "?"]\n`;
    out+=`[ScoreTable "Round\\2R;Table\\2R;PairId_NS\\2R;PairId_EW\\2R;Contract\\5L;Declarer\\1R;Result\\2R;Lead\\3L;Score_NS\\6R;Score_EW\\6R;${imp?'IMP_NS\\6R;IMP_EW\\6R':'MP_NS\\5R;MP_EW\\5R'}"]\n`;
    for(const x of L2){
      const b=x.b, ns=typeof b.nsScore==='number'?b.nsScore:null, played=ns!=null&&!b.adjusted;
      const con=!played?'-':b.level?b.level+(PBN_S[b.suit]||b.suit||'')+(b.doubled||''):ns===0?'Pass':'-';
      const dec=played&&b.level&&/^[NESW]$/.test(b.declarer||'')?b.declarer:'-', res=played&&b.level?String(+b.level+6+(+b.result||0)):'-';
      const pa=imp?x.imp:x.nsMP, pb=imp?(x.imp==null?null:-x.imp):x.ewMP;
      out+=[x.r,x.t,pairNo(x.ns),pairNo(x.ew),con,dec,res,played&&b.level?lead(b.lead):'-',ns!=null&&ns>=0?ns:'-',ns!=null&&ns<0?-ns:'-',n2(pa),n2(pb)].map(v=>String(v===''?'-':v).replace(/\s+/g,'')).join(' ')+'\n';
    }
    if(k===0){
      out+=`[TotalScoreTable "Rank\\2R;PairId\\2R;${imp?'TotalScoreIMP\\6R':'TotalScoreMP\\6R;TotalPercentage\\6R'};NrBoards\\2R;Names\\40L"]\n`;
      ranking.forEach((p,i)=>{ out+=[i+1,p.no,...(imp?[n2(p.imp)]:[n2(p.mp),n2(p.pct)]),p.boards||0].join(' ')+` "${q(p.name)}"\n`; });
    }
    out+='\n';
  });
  return out;
}
// i: the tournament's place in the archive (as the results page counts), nothing: the tournament now (finished)
window.ccFedFile=async function(i){
  const L=v=>window.i18nText?i18nText(v):v;
  try{ await Promise.all(['hands','dd','boards','pairs','movements','state','archives','teamArch'].map(k=>DB.get(k))); }catch(e){}
  const kS=SRC, kR=RUN_OK, kN=NED; SRC=i==null?null:+i; RUN_OK=false; NED=false;
  let r=null; try{ r=withSrc(()=>({pbn:fedPbn(),s:getState()})); }catch(e){ console.error(e); } finally{ SRC=kS; RUN_OK=kR; NED=kN; }
  if(!r||!r.pbn){ toast('❌ '+L('No completed boards to export')); return; }
  const date=(r.s._finishedAt||r.s._startedAt||new Date().toISOString()).slice(0,10);
  const base=((typeof CLUB_NAME!=='undefined'&&CLUB_NAME?CLUB_NAME+'_':'')+date+'_'+String(r.s.name||'').replace(date,'')).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/ı/g,'i').replace(/[^\w\-]+/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'').slice(0,60)||'results';
  const files=[new File([r.pbn],base+'.pbn',{type:'text/plain'})];
  try{ if(navigator.canShare&&navigator.canShare({files})){ await navigator.share({files,title:String(r.s.name||'')}); return; } }catch(e){ if(e&&e.name==='AbortError') return; }
  { const u=URL.createObjectURL(files[0]), a=document.createElement('a'); a.href=u; a.download=files[0].name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),5000); }
  toast('✅ '+base+'.pbn');
};
// which tournament the page shows: null = the current one, a number = that archive (0 = the last one finished)
let SRC=null;
const KEYS=['state','pairs','boards','movements','hands','dd'];
// the club's archive and the team matches its members played (kept apart: anyone signed in may add one, nobody may change one)
// (a team match with no board played is left out: tried and stopped at once)
const resArc=()=>(getArchives()||[]).concat(Object.values(_cache['teamArch']||{}).filter(a=>a&&a.state&&Object.values(a.boards||{}).some(b=>b&&b.status==='done')));
function withSrc(fn){
  const a=SRC==null?null:resArc()[SRC]; if(!a) return fn();
  const keep={}; KEYS.forEach(k=>{ keep[k]=_cache[k]; }); _cache.state=a.state; _cache.pairs=a.pairs; _cache.boards=a.boards; _cache.movements=a.movements; _cache.hands=a.hands||[]; _cache.dd=a.dd||{};
  try{ return fn(); } finally { KEYS.forEach(k=>{ _cache[k]=keep[k]; }); }
}
function layerEl(){ let el=document.getElementById('ccLayer'); if(!el){ el=document.createElement('div'); el.id='ccLayer'; document.body.appendChild(el); } el.style.background='#fff'; el.hidden=false; return el; }
function ccResultsDraw(){
  const el=document.getElementById('ccLayer'); if(!el) return;
  el.innerHTML=`<style>${CSS}</style>${withSrc(()=>pageHtml(true))}`;
  el.scrollTop=0; pager();
}
// one tournament's page: i = its place in the archive; nothing given: the tournament just finished (else the last one)
window.ccResultsPage=async function(i){
  try{ await Promise.all(['hands','dd','boards','pairs','movements','state','archives','teamArch'].map(k=>DB.get(k))); }catch(e){}
  NED=false; RUN_OK=false;
  if(i==null&&getState().status!=='finished'&&!resArc().length){ ccResultsIndex(); return; }   // the tournament being played: not to the players
  SRC=i!=null?i:(getState().status==='finished'?null:0);
  layerEl(); ccResultsDraw();
};
// the list of the club's results: a tab for each year, the months newest first, each tournament's date and name
let IDXY=null, IDXT='res';   // the results' tab: the tournaments (res), or the team matches (team)
// a team match's score from its archive: each board's IMPs to the team that won it (team A NS at the first table of each match)
window.teamScoreOf=a=>teamScoreOf(a);
function teamScoreOf(a){
  const s=a&&a.state||{}, mv=a&&a.movements||{}, B=a&&a.boards||{}; let A=0,Bs=0;
  for(let r=1;r<=(s.roundCount||1);r++) for(let t=1;t<=(s.tableCount||0);t+=2){ const m1=mv[r+'_'+t]; if(!m1) continue;
    for(let b=m1.boardStart;b<=m1.boardEnd;b++){ const d1=B[t+'_'+r+'_'+b], d2=B[(t+1)+'_'+r+'_'+b];
      if(!d1||!d2||d1.status!=='done'||d2.status!=='done'||typeof d1.nsScore!=='number'||typeof d2.nsScore!=='number') continue;
      const imp=scoreToIMP(d1.nsScore-d2.nsScore); if(imp>0) A+=imp; else Bs-=imp; } }
  return {a:A,b:Bs,ta:(s.teams&&s.teams.A&&s.teams.A.name)||'A',tb:(s.teams&&s.teams.B&&s.teams.B.name)||'B'};
}
window.ccResultsTab=function(t){ IDXT=t; const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${typeof RT_CSS!=='undefined'?RT_CSS:''}</style>${indexHtml()}`; };
const IDX_CSS=`.ccr .ihead{display:flex;align-items:center;justify-content:center;gap:22px;background:#f1f1f1;padding:20px 10px;margin:4px 0 14px}
.ccr .ihead span{flex:0 1 100px;height:5px;background:#f39c12;border-radius:2px}
.ccr .ihead h1{margin:0;font-family:Georgia,"Times New Roman",serif;font-size:2.3rem;letter-spacing:1px;text-transform:uppercase;color:#222}
.ccr .iclub{color:#555;margin:0 0 12px;font-size:1.05rem}
.ccr .ytabs{display:flex;flex-wrap:wrap;border-bottom:1px solid #dee2e6;margin:0 0 6px}
.ccr .ytabs a{padding:10px 22px;color:#2e7d32;cursor:pointer;font-size:1.15rem;border:1px solid transparent;border-radius:6px 6px 0 0;text-decoration:none}
.ccr .ytabs a.on{color:#222;border-color:#dee2e6 #dee2e6 #fff;background:#fff;margin-bottom:-1px}
.ccr .imon{font-size:1.9rem;font-weight:400;color:#222;margin:22px 0 10px}
.ccr .ir{display:grid;grid-template-columns:200px 1fr;gap:10px;padding:14px 12px;border-bottom:1px solid #e3e3e3;cursor:pointer;font-size:1.15rem}
.ccr .ir:nth-child(odd){background:#f2f2f2}.ccr .ir:hover{background:#e8f2ea}
.ccr .ir a{color:#2e7d32;text-decoration:none}
.ccr .inone{color:#777;padding:20px 0}
@media (max-width:640px){.ccr .ihead h1{font-size:1.6rem}.ccr .ihead span{flex-basis:40px}.ccr .ir{grid-template-columns:105px 1fr;font-size:1rem;padding:12px 8px}.ccr .imon{font-size:1.4rem}.ccr .ytabs a{padding:8px 14px;font-size:1rem}}`;
function indexHtml(){
  const L=v=>window.i18nText?i18nText(v):v;
  const loc={tr:'tr-TR',no:'nb-NO',es:'es-ES',fr:'fr-FR',it:'it-IT',de:'de-DE',ru:'ru-RU',pl:'pl-PL',zh:'zh-CN',sv:'sv-SE',fi:'fi-FI'}[(()=>{ try{ return localStorage.getItem('bricskor_language'); }catch(e){ return ''; } })()]||'en-GB';
  // the team matches are listed apart (their own tab), with the teams' score
  const all=resArc().map((a,i)=>({i,a,team:!!(a.state&&a.state.movement==='team'),onl:!!(a.state&&a.state.online),name:(a.state&&a.state.name)||L('Tournament'),d:new Date(a.finished||(a.state&&a.state._finishedAt)||0)})).filter(x=>x.d.getTime()>0).sort((a,b)=>b.d-a.d);
  const hasTeam=all.some(x=>x.team); if(IDXT==='team'&&!hasTeam) IDXT='res';
  const hasOnl=all.some(x=>x.onl&&!x.team); if(IDXT==='onl'&&!hasOnl) IDXT='res';
  const hasOne=!!(ONE&&ONE.length); if(IDXT==='one'&&!hasOne) IDXT='res';
  if(IDXT==='one') return oneIdxHtml(L,loc,hasTeam);
  const list=all.filter(x=>IDXT==='team'?x.team:IDXT==='onl'?(x.onl&&!x.team):(!x.team&&!x.onl));   // online tournaments: their own tab
  for(const x of list) if(x.team){ const t=teamScoreOf(x.a); x.name=`${t.ta} ${t.a} – ${t.b} ${t.tb}`; }
  const years=[...new Set(list.map(x=>x.d.getFullYear()))];
  if(!years.includes(IDXY)) IDXY=years[0];
  const months=[]; for(const x of list.filter(x=>x.d.getFullYear()===IDXY)){ const k=x.d.getMonth(); let m=months.find(m=>m.k===k); if(!m) months.push(m={k,t:x.d.toLocaleDateString(loc,{month:'long',year:'numeric'}),rows:[]}); m.rows.push(x); }
  const dd=d=>String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear();
  return `<div class="ccr"><div class="bar"><button class="btn btn-ghost" onclick="ccResultsClose()">✕ ${L('Close')}</button></div>
    <div class="ihead"><span></span><h1>${L('Results')}</h1><span></span></div><div class="iclub">${esc(CLUB_NAME||'')}</div>
    <div class="rtabs"><a class="${IDXT==='res'?'on':''}" onclick="ccResultsTab('res')">📄 ${L('Results')}</a>${hasOnl?`<a class="${IDXT==='onl'?'on':''}" onclick="ccResultsTab('onl')">🌐 ${L('Online tournament')}</a>`:''}${hasTeam?`<a class="${IDXT==='team'?'on':''}" onclick="ccResultsTab('team')">🏆 ${L('Team match')}</a>`:''}${hasOne?`<a class="${IDXT==='one'?'on':''}" onclick="ccResultsTab('one')">🪑 ${L('Single table')}</a>`:''}<a onclick="ccRatingPage()">🏅 ${L('Club rating')}</a><a onclick="ccMonthPage()">📅 ${L('Monthly ranking')}</a></div>
    ${IDXT==='res'&&getState().status==='running'?`<div style="background:#fff7e0;border:2px solid #d4a017;border-radius:12px;margin:8px 0;padding:10px 12px"><div style="font-weight:800;color:#1d5534;margin-bottom:8px">🟢 ${esc(getState().name||L('Tournament'))} · 🔑 TD</div><div class="nedbar" style="justify-content:flex-start;margin:0"><button class="nedgo" onclick="ccRunOpen('n')">✏️ ${L('Correct the names')}</button><button class="nedgo" onclick="ccRunOpen('s')">✏️ ${L('Correct the score')}</button></div></div>`:''}
    ${years.length?`<div class="ytabs">${years.map(y=>`<a class="${y===IDXY?'on':''}" onclick="ccResultsYear(${y})">${y}</a>`).join('')}</div>
    ${months.map(m=>`<div class="imon">${esc(m.t)}</div><div>${m.rows.map(x=>`<div class="ir" onclick="ccResultsPage(${x.i})"><span>${dd(x.d)}</span><a href="#" onclick="return false">${esc(x.name)}</a></div>`).join('')}</div>`).join('')}`:`<div class="inone">${L('No results yet.')}</div>`}</div>`;
}
// the single table in turns (BridgePlay, a club card's 🪑 Single table): kept apart in sbi/<id> (res = pairs' IMP, rounds won, rounds);
// never an archived tournament, never in the club rating
let ONE=null, ONEI=null;
async function oneLoad(){
  try{ const r=await fetchT(String(window.GATE_BASE||'').replace(/\/gate$/,'')+'/sbi.json'); const v=r.ok?await r.json():null;
    ONE=Object.entries(v||{}).map(([id,g])=>({id,...g})).filter(g=>g&&g.q&&String(g.club)===String(CLUB_ID)&&!g.test&&Array.isArray(g.res)&&g.res.length&&g.nr).sort((a,b)=>b.ts-a.ts);
  }catch(e){ ONE=ONE||[]; }
}
function oneIdxHtml(L,loc,hasTeam){
  const sg=v=>(v>0?'+':'')+v;
  const g=ONEI!=null&&ONE.find(x=>x.id===ONEI);
  const tabs=`<div class="rtabs"><a onclick="ccResultsTab('res')">📄 ${L('Results')}</a>${hasTeam?`<a onclick="ccResultsTab('team')">🏆 ${L('Team match')}</a>`:''}<a class="on" onclick="ccOneOpen(null)">🪑 ${L('Single table')}</a><a onclick="ccRatingPage()">🏅 ${L('Club rating')}</a></div>`;
  const head=`<div class="ccr"><div class="bar"><button class="btn btn-ghost" onclick="ccResultsClose()">✕ ${L('Close')}</button></div><div class="ihead"><span></span><h1>${L('Results')}</h1><span></span></div><div class="iclub">${esc(CLUB_NAME||'')}</div>${tabs}`;
  const when=ts=>new Date(ts).toLocaleDateString(loc,{day:'2-digit',month:'2-digit',year:'numeric'});
  if(g) return head+`<h2 class="tt">🪑 ${esc(g.n)}</h2><div class="iclub">${when(g.ts)} · ${L('Rounds')+': '+g.nr}${g.st!=='done'?' · 🟢':''}</div>
    <div class="resw"><table class="res"><tr><th>#</th><th>${L('Pair')}</th><th>IMP</th><th>${L('Rounds won')}</th><th>${L('Rounds')}</th></tr>${g.res.map((p,i)=>`<tr><td>${i+1}</td><td class="nmc">${esc(p.n)}</td><td><b>${sg(p.imp)}</b></td><td>${p.w}</td><td>${p.rd}</td></tr>`).join('')}</table></div>
    <p class="inone">${L('4 boards a round; the pair with fewer IMPs gets up. Not part of the tournaments or the club rating.')}</p><div class="bar"><button class="btn btn-ghost" onclick="ccOneOpen(null)">‹ ${L('Back')}</button></div></div>`;
  return head+`<div>${ONE.map(x=>`<div class="ir" onclick="ccOneOpen('${esc(x.id)}')"><span>${when(x.ts)}</span><a href="#" onclick="return false">🪑 ${esc(x.n)}${x.res[0]?` · 🥇 ${esc(x.res[0].n)}`:''}</a></div>`).join('')}</div></div>`;
}
window.ccOneOpen=function(id){ ONEI=id; const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${typeof RT_CSS!=='undefined'?RT_CSS:''}</style>${indexHtml()}`; el.scrollTop=0; };
window.ccResultsYear=function(y){ IDXY=y; const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${typeof RT_CSS!=='undefined'?RT_CSS:''}</style>${indexHtml()}`; };
window.ccResultsIndex=async function(){
  try{ await Promise.all([DB.get('archives'),DB.get('teamArch'),DB.get('state'),oneLoad()]); }catch(e){}
  const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${typeof RT_CSS!=='undefined'?RT_CSS:''}</style>${indexHtml()}`; el.scrollTop=0;
};
// the movement: for each round, at each table the North-South and East-West pairs (number and names) and the boards;
// a pair chosen: only its own way round (table, its seats, its opponents, the boards)
let MOVP=null, MOVT=null;
function movementHtml(){
  const L=v=>window.i18nText?i18nText(v):v, s=getState(), mv=getMovements(), P=getPairs();
  const head=`<div class="rhead"><div><h1 class="rt">${L('Movement')}</h1></div><div class="rtools"><button class="closeb ic" title="${esc(L('Close'))}" onclick="ccResultsClose()">${L('Close')}</button></div></div>`;
  if(!s.tableCount||!Object.keys(mv).length||s.status==='finished') return `<div class="ccr">${head}<div class="inone">${L('No tournament is being played now.')}</div></div>`;
  const ids=Object.keys(P).filter(id=>!P[id].isPhantom).sort((a,b)=>(+pairNo(a)||0)-(+pairNo(b)||0));
  const nm=id=>P[id]&&!P[id].isPhantom?`<b>${esc(pairNo(id))}</b>${realName(P[id].name)?` <small>${esc(P[id].name)}</small>`:''}`:(P[id]&&P[id].isPhantom?'👻':'—');
  const rounds=[...new Set(Object.keys(mv).map(k=>+k.split('_')[0]))].sort((a,b)=>a-b);
  const tables=[...new Set(Object.keys(mv).map(k=>+k.split('_')[1]))].sort((a,b)=>a-b);
  const tpick=`<div class="mpick"><span>${L('Table')}:</span>${tables.map(t=>`<a class="${MOVT===t?'on':''}" onclick="ccMoveTable(${t})">${t}</a>`).join('')}</div>`;
  const pick=tpick+`<div class="mpick"><span>${L('Choose your pair')}:</span><a class="${MOVP==null&&MOVT==null?'on':''}" onclick="ccMovePair(null)">${L('All')}</a>${ids.map(id=>`<a class="${MOVP===id?'on':''}" title="${esc(P[id].name||'')}" onclick="ccMovePair('${id}')">${esc(pairNo(id))}</a>`).join('')}</div>`;
  let body='';
  if(MOVT!=null){
    const rows=rounds.map(r=>{ const m=mv[r+'_'+MOVT]; if(!m) return ''; return `<tr class="${r===s.currentRound?'now':''}"><td>${r}</td><td class="nmc">${nm(m.ns)}</td><td class="nmc">${nm(m.ew)}</td><td>${m.boardStart}${m.boardEnd!==m.boardStart?' – '+m.boardEnd:''}</td><td class="fx"><button onclick="ccMoveFix(${MOVT},${r})" title="${esc(L('Correct the score'))}">✏️</button></td></tr>`; }).join('');
    body=`<h2 class="tt">${L('Table')} ${MOVT}</h2><div class="resw"><table class="res mv"><tr><th>${L('Round')}</th><th>${L('Pair N/S')}</th><th>${L('Pair E/W')}</th><th>${L('Boards')}</th><th>✏️</th></tr>${rows}</table></div>`;
  } else if(MOVP){
    const rows=rounds.map(r=>{ const t=Object.keys(mv).find(k=>+k.split('_')[0]===r&&(mv[k].ns===MOVP||mv[k].ew===MOVP)); if(!t) return `<tr class="${r===s.currentRound?'now':''}"><td>${r}</td><td colspan="5">${byePairs(r).includes(MOVP)?'☕ '+L('Sits out (bye)'):'—'}</td></tr>`; const m=mv[t], ns=m.ns===MOVP; return `<tr class="${r===s.currentRound?'now':''}"><td>${r}</td><td><b>${t.split('_')[1]}</b></td><td>${ns?L('North–South'):L('East–West')}</td><td class="nmc">${nm(ns?m.ew:m.ns)}</td><td>${m.boardStart}${m.boardEnd!==m.boardStart?' – '+m.boardEnd:''}</td><td class="fx"><button onclick="ccMoveFix(${t.split('_')[1]},${r})" title="${esc(L('Correct the score'))}">✏️</button></td></tr>`; }).join('');
    body=`<h2 class="tt">${esc(pairNo(MOVP))} · ${esc(P[MOVP]&&P[MOVP].name||'')}</h2><div class="resw"><table class="res mv"><tr><th>${L('Round')}</th><th>${L('Table')}</th><th>${L('Seat')}</th><th>${L('Opponents')}</th><th>${L('Boards')}</th><th>✏️</th></tr>${rows}</table></div>`;
  } else {
    // the schema (the user): every round × every table on one screen, pairs N/S–E/W and the boards; the current round lit
    const bd=m=>m.boardStart+(m.boardEnd!==m.boardStart?'–'+m.boardEnd:'');
    // the players' first names under the numbers, as they are entered (the user)
    const fn=id=>{ const q=P[id]; if(!q||q.isPhantom||!realName(q.name)) return ''; const [x,y]=splitPairName(q.name); return [x,y].filter(Boolean).map(v=>esc(String(v).trim())).join('<br>'); };   // full names, one player a line (the user)
    const cell=m=>m?`<b>${m.ns&&P[m.ns]&&!P[m.ns].isPhantom?esc(pairNo(m.ns)):'👻'}–${m.ew&&P[m.ew]&&!P[m.ew].isPhantom?esc(pairNo(m.ew)):'👻'}</b>${fn(m.ns)||fn(m.ew)?`<i>${fn(m.ns)||'·'}</i><i>${fn(m.ew)||'·'}</i>`:''}<small>🂠 ${bd(m)}</small>`:'';
    const anyBye=rounds.some(r=>byePairs(r).length), byeCell=r=>{ const b=byePairs(r); return b.length?b.map(id=>`<b>${esc(pairNo(id))}</b>${fn(id)?`<i>${fn(id)}</i>`:''}`).join(''):'—'; };
    const sch=`<h2 class="tt">${L('Schema')}</h2><div class="resw"><table class="res msch"><tr><th>${L('Round')}</th>${tables.map(t=>`<th>${L('Table')} ${t}</th>`).join('')}${anyBye?`<th>☕ ${L('Sits out (bye)')}</th>`:''}</tr>${rounds.map(r=>`<tr class="${r===s.currentRound?'now':''}"><td><b>${r}</b></td>${tables.map(t=>`<td>${cell(mv[r+'_'+t])}</td>`).join('')}${anyBye?`<td class="bye">${byeCell(r)}</td>`:''}</tr>`).join('')}</table></div><div class="mschn">${L('Pairs: North–South – East–West')} · 🂠 ${L('Boards')}</div>`;
    body=sch+rounds.map(r=>{ const ts=Object.keys(mv).filter(k=>+k.split('_')[0]===r).map(k=>+k.split('_')[1]).sort((a,b)=>a-b);
      return `<h2 class="tt${r===s.currentRound?' now':''}">${L('Round')} ${r}</h2><div class="resw"><table class="res mv"><tr><th>${L('Table')}</th><th>${L('Pair N/S')}</th><th>${L('Pair E/W')}</th><th>✏️</th></tr>${ts.map(t=>{ const m=mv[r+'_'+t]; return `<tr><td><b>${t}</b></td><td class="nmc">${nm(m.ns)}</td><td class="nmc">${nm(m.ew)}</td><td>${m.boardStart}${m.boardEnd!==m.boardStart?' – '+m.boardEnd:''}</td><td class="fx"><button onclick="ccMoveFix(${t},${r})" title="${esc(L('Correct the score'))}">✏️</button></td></tr>`; }).join('')}${byePairs(r).map(id=>`<tr class="byer"><td>☕</td><td class="nmc" colspan="4">${nm(id)} · ${L('Sits out (bye)')}</td></tr>`).join('')}</table></div>`; }).join('');
  }
  return `<div class="ccr">${head}<h2 class="tt">${esc(s.name||L('Tournament'))}</h2>${pick}${body}</div>`;
}
const MOV_CSS=`.ccr .mpick{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0 14px}.ccr .mpick span{font-weight:600;margin-right:4px}
.ccr .mpick a{min-width:36px;height:36px;line-height:36px;text-align:center;padding:0 8px;border-radius:18px;border:1px solid #c9d8cd;color:#1d5534;font-weight:700;cursor:pointer;background:#fff}
.ccr .mpick a.on{background:#1d5534;color:#fff;border-color:#1d5534}
.ccr .mv td{text-align:center}.ccr .mv th,.ccr .mv td{border-left:1px solid #d6e2da}.ccr .mv th:first-child,.ccr .mv td:first-child{border-left:0}.ccr .mv th{border-left-color:rgba(255,255,255,.35)}.ccr .mv td.nmc b{display:inline-block;min-width:26px;font-size:1.1rem;color:#1d5534}.ccr .mv td.nmc{text-align:left;white-space:normal}.ccr .mv td.nmc small{color:#5b6b61}
.ccr .mv tr.now td,.ccr .msch tr.now td{background:#fff6d6!important}
.ccr .msch td.bye{background:#fdf0e6}.ccr .mv tr.byer td{background:#fdf0e6;color:#7a4a1d;font-weight:600}
.ccr .msch th,.ccr .msch td{text-align:center;border-left:1px solid #d6e2da;padding:6px 4px;white-space:nowrap}.ccr .msch th:first-child,.ccr .msch td:first-child{border-left:0}.ccr .msch td b{display:block;font-size:1.15rem;color:#1d5534}.ccr .msch td small{display:block;color:#5b6b61;font-size:.8rem}.ccr .msch td i{display:block;font-style:normal;color:#24382c;font-size:.78rem;line-height:1.25;white-space:nowrap;margin:2px auto}.ccr .msch td i+i{border-top:1px dashed #cfdcd3;padding-top:2px}
.ccr .msch tr.now td{padding:12px 8px;border-top:3px solid #d4a017;border-bottom:3px solid #d4a017}.ccr .msch tr.now td b{font-size:1.7rem}.ccr .msch tr.now td i{font-size:1rem;font-weight:600}.ccr .msch tr.now td small{font-size:1rem;font-weight:700;color:#1d5534}.ccr .msch tr.now td:first-child b{font-size:1.9rem;color:#b8860b}
.ccr .mv td.fx{padding:4px}.ccr .mv td.fx button{min-width:44px;min-height:40px;border-radius:10px;border:2px solid #d4a017;background:#fff8e1;font-size:1.15rem;cursor:pointer}.ccr .mv th:last-child{width:52px}
.ccr .mschn{color:#5b6b61;font-size:.85rem;margin:6px 0 14px}.ccr .tt.now{color:#b8860b}.ccr .inone{color:#777;padding:20px 0}`;
window.ccMoveTable=function(t){ MOVT=MOVT===t?null:t; MOVP=null; const el=layerEl(); el.innerHTML=`<style>${CSS}${MOV_CSS}</style>${movementHtml()}`; };
window.ccMovePair=function(id){ MOVP=id; MOVT=null; const el=layerEl(); el.innerHTML=`<style>${CSS}${MOV_CSS}</style>${movementHtml()}`; };
let MOVFIX=false;
window.ccMoveFix=async function(t,r){
  if(!MOVFIX){ try{ _tdOk=0; }catch(e){} const ok=typeof bmTdAuth==='function'&&await bmTdAuth(); try{ _tdOk=0; }catch(e){} if(!ok) return; MOVFIX=true; }
  try{ await Promise.all(['hands','dd','boards','pairs','movements','state'].map(k=>DB.get(k))); }catch(e){}
  SRC=null; RUN_OK='s'; NED='s'; layerEl(); scePickBoard(t,r);
};
window.ccMoveBack=function(){ RUN_OK=false; NED=false; window._sceR=null; ccMovementPage(); };
window.ccMovementPage=async function(){
  try{ await Promise.all(['state','movements','pairs'].map(k=>DB.get(k))); }catch(e){}
  const el=layerEl(); el.innerHTML=`<style>${CSS}${MOV_CSS}</style>${movementHtml()}`; el.scrollTop=0;
  // the page follows the tournament (a new round, a Swiss pairing)
  clearInterval(window._ccMovT); window._ccMovT=setInterval(async()=>{ const L=document.getElementById('ccLayer'); if(!L||L.hidden||!L.querySelector('.mpick,.inone')){ clearInterval(window._ccMovT); return; } try{ await Promise.all(['state','movements','pairs'].map(k=>DB.get(k))); }catch(e){} const top=L.scrollTop; L.innerHTML=`<style>${CSS}${MOV_CSS}</style>${movementHtml()}`; L.scrollTop=top; },5000);
};

// ══════════════════════════════════════════════════════
//  THE CLUB'S RATING, as the WBF / EBL master points (the user, 2026-12-16): in every finished pairs tournament the first
//  half of the field earns points (the winner: pairs − 1, then down in equal steps; ties share), both players of the pair the same.
//  At each new year older points lose 15% (that year's points do not). The list goes by the current points; the total never falls.
// ══════════════════════════════════════════════════════
const RT_CSS=`.ccr .rtabs{display:flex;gap:6px;margin:0 0 12px}.ccr .rtabs a{padding:8px 16px;border:1px solid #cfe0d4;border-radius:20px;color:#1d5534;cursor:pointer;text-decoration:none;font-weight:700}.ccr .rtabs a.on{background:#1d5534;color:#fff;border-color:#1d5534}
.ccr .rtg td.nm{text-align:left;cursor:pointer;color:#1d5534;font-weight:700}.ccr .rtg td.nm:hover{text-decoration:underline}
.ccr .rkc{display:inline-flex;flex-direction:column;align-items:center;justify-content:center;vertical-align:middle;width:26px;height:36px;margin-right:8px;border:1px solid #b9c3cc;border-radius:4px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.18);font-weight:800;line-height:1;font-size:.8rem}.ccr .rkc b{font-size:.8rem}.ccr .rkc i{font-style:normal;font-size:1rem}.ccr.pp h1 .rkc{width:38px;height:52px}.ccr.pp h1 .rkc b{font-size:1.05rem}.ccr.pp h1 .rkc i{font-size:1.4rem}
.ccr .rkc.s0{color:#0f7a37}.ccr .rkc.s1{color:#e67e00}.ccr .rkc.s2{color:#d32f2f}.ccr .rkc.s3{color:#1b2a4a}
.ccr.pp h1{display:flex;align-items:center;gap:8px}.ccr.pp .big{font-size:2.2rem;font-weight:800;color:#1d5534}.ccr.pp .sub{color:#555;margin:2px 0 14px}
.ccr .rtg td.n b{color:#1d5534;font-size:1.05rem}.ccr.pp .big{color:#1d5534}.ccr .up{color:#1f7a3d;font-weight:700}.ccr .rtnote{margin:12px 2px;color:#555;font-size:.9rem;line-height:1.4}.ccr .dn{color:#c62828;font-weight:700}`;
// a player's name as the club writes it (the members list: "C Karadag" → "C.Karadağ"), and one key per person
const rtFix=n=>{ try{ return typeof clubNameFix==='function'?clubNameFix(n):String(n||'').trim(); }catch(e){ return String(n||'').trim(); } };
const rtKey=n=>{ try{ if(typeof nameKey==='function') return nameKey(n); }catch(e){} return String(n||'').trim().toLocaleLowerCase('tr').replace(/\s+/g,' '); };
const RT_DECAY=0.85;
// the points a place earns: n pairs (rows sorted by %), the first half (rounded up) earn
function rtPlacePts(rows){
  const n=rows.length, H=Math.ceil(n/2), top=Math.max(1,n-1), at=k=>k<H?top*(H-k)/H:0, out=[];
  for(let k=0;k<n;){ let j=k; while(j+1<n&&Math.abs(rows[j+1].pct-rows[k].pct)<0.005) j++;
    let s=0; for(let x=k;x<=j;x++) s+=at(x); for(let x=k;x<=j;x++) out[x]={place:k+1,pts:s/(j-k+1)}; k=j+1; }
  return out;
}
function clubRating(){
  const arc=resArc().map((a,i)=>({a,i,d:+new Date(a.finished||(a.state&&a.state._finishedAt)||0)})).filter(x=>x.d>0&&!(x.a.state&&x.a.state.movement==='team')).sort((x,y)=>x.d-y.d);   // the club rating: pair tournaments (not team matches)
  const R={}, yNow=new Date().getFullYear();
  for(const {a,i,d} of arc){
    const mp=calcMP(a.boards||{},a.movements||{}), P=a.pairs||{};
    const rows=Object.keys(P).filter(id=>!P[id].isPhantom&&mp[id]&&mp[id].top>0).map(id=>({id,pct:mp[id].mp/mp[id].top*100})).sort((x,y)=>y.pct-x.pct);
    const pp=rtPlacePts(rows), f=Math.pow(RT_DECAY,Math.max(0,yNow-new Date(d).getFullYear()));
    rows.forEach((r,k)=>{
      const [p1,p2]=splitPairName(P[r.id].name||'').map(rtFix), pts=pp[k].pts;
      for(const [me,pa] of [[p1,p2],[p2,p1]]){ if(!me) continue; const key=rtKey(me);
        const e=R[key]||(R[key]={n:me,r:0,t:0,g:0,h:[]}); e.r+=pts*f; e.t+=pts; e.g++; e.n=me;
        e.h.push({i,d,t:(a.state&&a.state.name)||'',pa,pct:r.pct,place:pp[k].place,of:rows.length,pts,now:pts*f}); }
    });
  }
  return R;
}
const rtSort=(a,b)=>b.r-a.r||b.t-a.t||b.g-a.g;
const rtN=v=>(Math.round(v*10)/10).toFixed(1);
// the player's card by the club rating (the user, 2026-12-16): no points ♣2, the club's best ♠A, the others between in step
// with their points (♣2…♣A, ♦2…♦A, ♥2…♥A, ♠2…♠A)
const RT_RK='23456789TJQKA', RT_SU=['♣','♦','♥','♠'];
function rtCard(e,max){
  const i=!(e.r>0)||!(max>0)?0:Math.max(1,Math.min(51,Math.round(51*e.r/max))), s=Math.floor(i/13), r=RT_RK[i%13];
  return `<span class="rkc s${s}"><b>${r==='T'?'10':r}</b><i>${RT_SU[s]}</i></span>`;
}
let RTV='list';
function ratingHtml(){
  const L=v=>window.i18nText?i18nText(v):v, R=Object.values(clubRating()).sort(rtSort), mx=R.length?R[0].r:0;
  return `<div class="ccr"><div class="bar"><button class="btn btn-ghost" onclick="ccResultsClose()">✕ ${L('Close')}</button></div>
    <div class="iclub">${esc(CLUB_NAME||'')}</div>
    <div class="rtabs"><a onclick="ccResultsIndex()">📄 ${L('Results')}</a><a class="on">🏅 ${L('Club rating')}</a><a onclick="ccMonthPage()">📅 ${L('Monthly ranking')}</a></div>
    ${R.length?`<table class="rank rtg"><thead><tr><th>#</th><th>${L('Player')}</th><th>${L('Rating')}</th><th>${L('Total')}</th><th>${L('Tournaments')}</th></tr></thead><tbody>${R.map((e,k)=>`<tr><td>${k+1}</td><td class="nm" onclick="ccPlayerPage('${esc(rtKey(e.n)).replace(/'/g,"\\'")}')">${rtCard(e,mx)}${esc(e.n)}</td><td class="n"><b>${rtN(e.r)}</b></td><td class="n">${rtN(e.t)}</td><td class="n">${e.g}</td></tr>`).join('')}</tbody></table><div class="rtnote">${L('Rating points: in each tournament the first half of the field earns points (as WBF / EBL master points). Every new year older points lose 15%; the total never falls.')}</div>`:`<div class="inone">${L('No results yet.')}</div>`}</div>`;
}
function playerHtml(key){
  const L=v=>window.i18nText?i18nText(v):v, e=clubRating()[key];
  if(!e) return ratingHtml();
  const all=Object.values(clubRating()).sort(rtSort), place=all.findIndex(x=>rtKey(x.n)===key)+1;
  const dd=d=>{ const x=new Date(d); return String(x.getDate()).padStart(2,'0')+'.'+String(x.getMonth()+1).padStart(2,'0')+'.'+x.getFullYear(); };
  return `<div class="ccr pp"><div class="bar"><button class="btn btn-ghost" onclick="ccRatingPage()">‹ ${L('Club rating')}</button><button class="btn btn-ghost" onclick="ccResultsClose()">✕ ${L('Close')}</button></div>
    <h1>${rtCard(e,all.length?all[0].r:0)}${esc(e.n)}</h1><div class="big">${rtN(e.r)}</div>
    <div class="sub">${L('Club rating')} · #${place} / ${all.length} · ${L('Total')} ${rtN(e.t)} · ${e.g} ${L('Tournaments').toLowerCase()}</div>
    <table class="rank"><thead><tr><th>${L('Date')}</th><th>${L('Tournament')}</th><th>${L('Partner')}</th><th>%</th><th>#</th><th>${L('Points')}</th></tr></thead><tbody>
    ${e.h.slice().reverse().map(h=>`<tr class="pr" onclick="ccResultsPage(${h.i})"><td>${dd(h.d)}</td><td class="nm">${esc(h.t)}</td><td class="nm">${esc(h.pa||'')}</td><td class="n">${h.pct.toFixed(1)}</td><td class="n">${h.place}/${h.of}</td><td class="n ${h.pts>0?'up':''}">${h.pts>0?'+'+rtN(h.pts)+(h.now<h.pts-0.05?` <small>(→ ${rtN(h.now)})</small>`:''):'–'}</td></tr>`).join('')}</tbody></table></div>`;
}
window.ccRatingPage=async function(){ try{ await Promise.all([DB.get('archives'),DB.get('playerdb')]); }catch(e){} const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${RT_CSS}</style>${ratingHtml()}`; el.scrollTop=0; };
window.ccPlayerPage=function(key){ const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${RT_CSS}</style>${playerHtml(key)}`; el.scrollTop=0; };
// the monthly ranking (the user, 2026-12-26): the club rating's place points, only one month's pair tournaments (no yearly loss);
// equal points → the higher average %, then more tournaments
let MONV=null;
function monthHtml(){
  const L=v=>window.i18nText?i18nText(v):v, R=Object.values(clubRating());
  const loc={tr:'tr-TR',no:'nb-NO',es:'es-ES',fr:'fr-FR',it:'it-IT',de:'de-DE',ru:'ru-RU',pl:'pl-PL',zh:'zh-CN',sv:'sv-SE',fi:'fi-FI'}[(()=>{ try{ return localStorage.getItem('bricskor_language'); }catch(e){ return ''; } })()]||'en-GB';
  const mk=d=>{ const x=new Date(d); return x.getFullYear()*12+x.getMonth(); };
  const ms=[...new Set(R.flatMap(e=>e.h.map(h=>mk(h.d))))].sort((a,b)=>b-a);
  if(!ms.includes(MONV)) MONV=ms[0];
  const rows=R.map(e=>{ const h=e.h.filter(x=>mk(x.d)===MONV); return h.length?{e,p:h.reduce((a,x)=>a+x.pts,0),g:h.length,pct:h.reduce((a,x)=>a+x.pct,0)/h.length}:null; })
    .filter(Boolean).sort((a,b)=>b.p-a.p||b.pct-a.pct||b.g-a.g);
  const tn=new Set(R.flatMap(e=>e.h.filter(x=>mk(x.d)===MONV).map(x=>x.i))).size;
  const mt=m=>new Date(Math.floor(m/12),m%12,1).toLocaleDateString(loc,{month:'long',year:'numeric'});
  const k=ms.indexOf(MONV), mx=Math.max(0,...R.map(e=>e.r));
  // 📲 WhatsApp (the user, 2026-12-26): the month's ranking as a picture, like a tournament's (ccShareImg / ccResultsShare)
  window._ccShare={club:CLUB_NAME||'',title:L('Monthly ranking')+' · '+mt(MONV),imp:false,h:['#','',L('Player'),'%',L('Points')],
    rows:rows.map((r,i)=>[String(i+1),'',String(r.e.n||''),r.pct.toFixed(1),rtN(r.p)])};
  window._ccShareTxt='📅 '+(CLUB_NAME?CLUB_NAME+' — ':'')+window._ccShare.title+'\n\n'+rows.map((r,i)=>`${i+1}. ${r.e.n}  ${rtN(r.p)} · ${r.pct.toFixed(1)} %`).join('\n');
  return `<div class="ccr"><div class="bar"><button class="btn btn-ghost" onclick="ccResultsClose()">✕ ${L('Close')}</button></div>
    <div class="iclub">${esc(CLUB_NAME||'')}</div>
    <div class="rtabs"><a onclick="ccResultsIndex()">📄 ${L('Results')}</a><a onclick="ccRatingPage()">🏅 ${L('Club rating')}</a><a class="on">📅 ${L('Monthly ranking')}</a></div>
    ${ms.length?`<div class="mnav"><button class="btn btn-ghost" ${k<ms.length-1?`onclick="ccMonthGo(${ms[k+1]})"`:'disabled'}>‹</button><b>${esc(mt(MONV))}</b><button class="btn btn-ghost" ${k>0?`onclick="ccMonthGo(${ms[k-1]})"`:'disabled'}>›</button></div>
    <div class="mtn">${L("Tournaments")}: ${tn}</div>${rows.length?`<div style="text-align:center;margin:0 0 10px"><button class="wab" title="WhatsApp" onclick="ccResultsShare()">${typeof ICON_WA!=='undefined'?ICON_WA:''} WhatsApp</button></div>`:''}
    <table class="rank rtg"><thead><tr><th>#</th><th>${L('Player')}</th><th>${L('Points')}</th><th>%</th><th>${L('Tournaments')}</th></tr></thead><tbody>${rows.map((r,i)=>`<tr${i<3?` class="mtop"`:''}><td>${['🥇','🥈','🥉'][i]||i+1}</td><td class="nm" onclick="ccPlayerPage('${esc(rtKey(r.e.n)).replace(/'/g,"\\'")}')">${rtCard(r.e,mx)}${esc(r.e.n)}</td><td class="n"><b>${rtN(r.p)}</b></td><td class="n">${r.pct.toFixed(1)}</td><td class="n">${r.g}</td></tr>`).join('')}</tbody></table>
    <div class="rtnote">${L('Monthly ranking: the club rating points earned in this month\'s tournaments; equal points: the higher average %.')}</div>`:`<div class="inone">${L('No results yet.')}</div>`}</div>`;
}
const MON_CSS=`.ccr .mnav{display:flex;align-items:center;justify-content:center;gap:14px;margin:10px 0 2px}.ccr .mnav b{font-size:1.25rem;color:#1d5534;text-transform:capitalize;min-width:170px;text-align:center}.ccr .mnav .btn{font-size:1.4rem;min-width:52px}.ccr .mtn{text-align:center;color:#555;margin-bottom:8px}.ccr tr.mtop td{background:#fff7e0!important}`;
window.ccMonthPage=async function(){ try{ await Promise.all([DB.get('archives'),DB.get('playerdb')]); }catch(e){} const el=layerEl(); el.innerHTML=`<style>${CSS}${IDX_CSS}${RT_CSS}${MON_CSS}</style>${monthHtml()}`; el.scrollTop=0; };
window.ccMonthGo=function(m){ MONV=m; window.ccMonthPage(); };
})();
