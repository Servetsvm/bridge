//  SCREEN PANEL — Leaderboard (no Boards tab)
// ══════════════════════════════════════════════════════
// the tab shown first: the live standings
let screenTab='overall';

function renderScreenPanel(){
  const s=getState();const pairs=getPairs();const mpData=calcMP();const boards=getBoards();
  const allRows=Object.values(pairs).filter(p=>!p.isPhantom).map(p=>{
    const mp=mpData[p.id]||{mp:0,boards:0,top:0,imp:0};
    const pct=mp.top>0?(mp.mp/mp.top*100).toFixed(1):0;
    return{...p,mp:mp.mp,boards:mp.boards,top:mp.top,pct:parseFloat(pct),imp:mp.imp||0};
  }).sort((a,b)=>scoringShows().byImp?b.imp-a.imp:(b.pct-a.pct||b.mp-a.mp));
  const doneBoards=Object.values(boards).filter(b=>b.status==='done').length;
  const pairCount=Object.values(pairs).filter(p=>!p.isPhantom).length;
  document.getElementById('panelContent').innerHTML=`
    <div class="scoreboard">
      ${s.status==='finished'?'<div class="sb-header"><div></div><button class="btn btn-gold btn-sm" onclick="ccResultsPage()">📄 Results page</button></div>':''}
      ${typeof teamScoreHtml==='function'?teamScoreHtml():''}
      <div class="sb-tabs">
        <button class="sb-tab ${screenTab==='speed'?'active':''}" onclick="setScreenTab('speed',this)">🔀 <span>Pairings</span></button>
        <button class="sb-tab ${screenTab==='overall'?'active':''}" onclick="setScreenTab('overall',this)">🌐 Overall</button>
        <button class="sb-tab ${screenTab==='ns'?'active':''}" onclick="setScreenTab('ns',this)">🔵 NS</button>
        <button class="sb-tab ${screenTab==='ew'?'active':''}" onclick="setScreenTab('ew',this)">🟡 EW</button>
        <button class="sb-tab ${screenTab==='tables'?'active':''}" onclick="setScreenTab('tables',this)">📋 Tables</button>
      </div>
      <div class="stats-row">
        <div class="stat-box"><div class="sv">${s.currentRound||0}/${s.roundCount||0}</div><div class="sl">Round</div></div>
        <div class="stat-box"><div class="sv">${s.tableCount||0}</div><div class="sl">Tables</div></div>
        <div class="stat-box"><div class="sv">${pairCount}</div><div class="sl">Pairs</div></div>
        <div class="stat-box"><div class="sv">${doneBoards}</div><div class="sl">Boards Done</div></div>
      </div>
      ${(()=>{const mvs2=getMovements();let tot=0,don=0;for(let t=1;t<=s.tableCount;t++){const mv2=mvs2[s.currentRound+'_'+t]||{};for(let b=mv2.boardStart||1;b<=(mv2.boardEnd||3);b++){tot++;if(boards[t+'_'+s.currentRound+'_'+b]?.status==='done')don++;}}const pct=tot>0?Math.round(don/tot*100):0;return`<div style="padding:0 0 8px;"><div style="font-size:0.7rem;color:var(--text3);margin-bottom:3px;">Round ${s.currentRound} progress: ${don}/${tot} boards · ${pct}%</div><div style="height:5px;background:var(--border);border-radius:3px;overflow:hidden;"><div style="height:100%;width:${pct}%;background:${pct>=100?'var(--green)':'var(--gold)'};transition:width 0.5s;"></div></div></div>`;})()} 
      <div id="sbContent">${renderSbTab(allRows)}</div>
    </div>`;
  startScreenAutoScroll();
  // Auto-refresh every 10s
  // one redraw every 10 s (a new screen replaces the waiting one, so they never pile up during a long session)
  clearTimeout(window._screenT); window._screenT=setTimeout(()=>{if(role==='screen')renderScreenPanel();},10000);
}


window.setScreenTab=function(tab,btn){
  screenTab=tab;
  document.querySelectorAll('.sb-tab').forEach(b=>b.classList.remove('active'));
  btn?.classList.add('active');
  const pairs=getPairs();const mpData=calcMP();
  const allRows=Object.values(pairs).filter(p=>!p.isPhantom).map(p=>{
    const mp=mpData[p.id]||{mp:0,boards:0,top:0};
    const pct=mp.top>0?(mp.mp/mp.top*100).toFixed(1):0;
    return{...p,mp:mp.mp,boards:mp.boards,top:mp.top,pct:parseFloat(pct)};
  }).sort((a,b)=>b.pct-a.pct||b.mp-a.mp);
  document.getElementById('sbContent').innerHTML=renderSbTab(allRows);
};

// the round's pairings, so each player finds the pair they meet, the table, the seats and the boards
let _sbPair=null;
window.sbFindPair=function(id){ _sbPair=_sbPair===id?null:id; const c=document.getElementById('sbContent'); if(c) c.innerHTML=renderSpeedTab(); };
function renderSpeedTab(){
  const L=v=>window.i18nText?i18nText(v):v, s=getState(), mv=getMovements(), P=getPairs(), r=s.currentRound||1;
  const no=id=>typeof ccPairNo==='function'?ccPairNo(id):id, lab=id=>{ const p=P[id]; if(!p) return '—'; if(p.isPhantom) return '👻'; const nm=p.name&&!/^(NS|EW|Pair)\s*\d+$/i.test(p.name)?p.name:''; return `<b class="sp-no">${no(id)}</b> <span class="sp-nm">${nm}</span>`; };
  const ts=Object.keys(mv).filter(k=>+k.split('_')[0]===r).map(k=>+k.split('_')[1]).sort((a,b)=>a-b);
  if(!ts.length) return `<div class="empty-state"><div class="empty-icon">⏳</div>${L('The pairings of this round are not ready yet.')}</div>`;
  const ids=Object.keys(P).filter(id=>!P[id].isPhantom).sort((a,b)=>(+no(a)||0)-(+no(b)||0));
  const mine=_sbPair?ts.find(t=>mv[r+'_'+t].ns===_sbPair||mv[r+'_'+t].ew===_sbPair):null;
  const found=mine?(()=>{ const m=mv[r+'_'+mine], ns=m.ns===_sbPair; return `<div class="sp-found"><div><span>${L('Table')}</span> <b>${mine}</b></div><div><span>${ns?L('North–South'):L('East–West')}</span></div><div><span>${L('Opponents')}</span> ${lab(ns?m.ew:m.ns)}</div><div><span>${L('Boards')}</span> <b>${m.boardStart}${m.boardEnd!==m.boardStart?' – '+m.boardEnd:''}</b></div></div>`; })():'';
  return `<div class="sp-head">${L('Round')} ${r}</div>
    <div class="sp-pick"><span>${L('Find your pair')}:</span>${ids.map(id=>`<a class="${_sbPair===id?'on':''}" onclick="sbFindPair('${id}')">${no(id)}</a>`).join('')}</div>${found}
    <table class="sb-table sp-table"><thead><tr><th>${L('Table')}</th><th>${L('Pair N/S')}</th><th>${L('Pair E/W')}</th><th>${L('Boards')}</th></tr></thead><tbody>${ts.map(t=>{ const m=mv[r+'_'+t], me=_sbPair&&(m.ns===_sbPair||m.ew===_sbPair); return `<tr class="${me?'sp-me':''}"><td><b>${t}</b></td><td>${lab(m.ns)}</td><td>${lab(m.ew)}</td><td>${m.boardStart}${m.boardEnd!==m.boardStart?' – '+m.boardEnd:''}</td></tr>`; }).join('')}</tbody></table>`;
}
function renderSbTab(allRows){
  if(screenTab==='tables')return renderTablesTab();
  if(screenTab==='speed'){ DB.get('movements').then(()=>{ const c=document.getElementById('sbContent'); if(c&&screenTab==='speed') c.innerHTML=renderSpeedTab(); }).catch(()=>{}); return renderSpeedTab(); }
  // the rankings stay hidden until the director finishes the tournament
  // the hall's screen (and the admin) show the standings live; anywhere else they wait for the end of the tournament
  if(getState().status!=='finished'&&role!=='screen'&&role!=='admin')return`<div class="empty-state"><div class="empty-icon">🔒</div>The results appear when the director finishes the tournament.</div>`;
  const data=screenTab==='ns'?allRows.filter(r=>r.dir==='NS'):screenTab==='ew'?allRows.filter(r=>r.dir==='EW'):allRows;
  if(!data.length)return`<div class="empty-state"><div class="empty-icon">♠</div>No scores entered yet</div>`;
  return`<div id="sbScrollWrap" class="sb-scroll"><table class="sb-table sb-rank">
    <thead><tr><th>#</th><th>Pair / Player</th><th class="c-dir">Dir</th>${scoringShows().mp?'<th>MP</th><th>Score %</th>':''}${scoringShows().imp?'<th>IMP</th>':''}<th>Boards</th></tr></thead>
    <tbody>${data.map((r,i)=>{
      const rk=i+1;const rc=rk===1?'r1':rk===2?'r2':rk===3?'r3':'rn';
      const pc=r.pct>=60?'mp-high':r.pct>=45?'mp-mid':'mp-low';
      return`<tr>
        <td><span class="rank-badge ${rc}">${rk}</span></td>
        <td class="c-name"><div style="font-weight:600;">${r.dir==='NS'?'🔵 ':r.dir==='EW'?'🟡 ':''}${r.name}</div><div class="c-id" style="font-size:0.72rem;color:var(--text3);">${r.id}</div></td>
        <td class="c-dir"><span style="font-size:0.72rem;color:${r.dir==='NS'?'var(--blue)':'var(--gold)'};">${r.dir}</span></td>
        ${scoringShows().mp?`<td><span class="mp-pill ${pc}">${Math.round(r.mp*10)/10}</span></td>
        <td><div style="font-size:0.82rem;font-weight:600;">${r.pct}%</div><div class="pct-bar-bg"><div class="pct-bar" style="width:${r.pct}%"></div></div></td>`:''}${scoringShows().imp?`<td style="font-weight:700;">${fmtImp(r.imp)}</td>`:''}
        <td style="color:var(--text3);font-size:0.78rem;">${r.boards}</td>
      </tr>`;
    }).join('')}</tbody>
  </table></div>`;
}

// ── Screen auto-scroll for long leaderboards ──
let _sbScrollTimer=null, _sbScrollDir=1;
function startScreenAutoScroll(){
  if(_sbScrollTimer)clearInterval(_sbScrollTimer);
  _sbScrollTimer=setInterval(()=>{
    if(role!=='screen'){clearInterval(_sbScrollTimer);_sbScrollTimer=null;return;}
    const el=document.getElementById('sbScrollWrap');
    if(!el||el.scrollHeight<=el.clientHeight+10)return;
    const max=el.scrollHeight-el.clientHeight;
    if(el.scrollTop>=max-2)_sbScrollDir=-1;
    else if(el.scrollTop<=2)_sbScrollDir=1;
    el.scrollTop += _sbScrollDir*1.2;
  },50);
}

function renderTablesTab(){
  const s=getState();if(!s.tableCount)return`<div class="empty-state"><div class="empty-icon">⚙️</div>Tournament not set up</div>`;
  const movements=getMovements();const pairs=getPairs();const boards=getBoards();
  const locks=getTableLocks();
  const stalled=checkStalledTables()||[];
  const stalledMap={};stalled.forEach(x=>stalledMap[x.table]=x.elapsedMin);
  let html='<div class="table-grid">';
  for(let t=1;t<=s.tableCount;t++){
    const m=movements[s.currentRound+'_'+t]||{};
    const ns=pairs[m.ns]||{name:'—',isPhantom:false};const ew=pairs[m.ew]||{name:'—',isPhantom:false};
    let done=0,total=0;
    for(let b=m.boardStart||1;b<=(m.boardEnd||3);b++){total++;if(boards[t+'_'+s.currentRound+'_'+b]?.status==='done')done++;}
    const st=done===total&&total>0?'st-done':done>0?'st-wait':'st-empty';
    const isLocked=!!locks[s.currentRound+'_'+t];
    const isStalled=stalledMap[t]!==undefined;
    html+=`<div class="table-card"${isStalled?' style="border-color:var(--red);"':''}>
      <div class="table-card-head">
        <span class="tcnum">Table ${t}</span>
        <div style="display:flex;gap:4px;align-items:center;">
          ${isLocked?'<span style="font-size:0.62rem;background:var(--greendim);color:var(--green);border:1px solid rgba(76,175,125,0.3);border-radius:8px;padding:1px 6px;">🔒 Occupied</span>':'<span style="font-size:0.62rem;background:var(--surface);color:var(--text3);border:1px solid var(--border);border-radius:8px;padding:1px 6px;">Free</span>'}
          <span class="tc-status ${st}">${done}/${total}</span>
        </div>
      </div>
      <div class="tc-pairs">
        <div style="color:var(--blue);">🔵 ${ns.name}${ns.isPhantom?' 👻':''}</div>
        <div style="color:var(--gold);">🟡 ${ew.name}${ew.isPhantom?' 👻':''}</div>
      </div>
      <div style="font-size:0.7rem;color:var(--text3);">Boards ${m.boardStart||'?'}–${m.boardEnd||'?'}</div>
      ${(()=>{ const k0=(typeof bmRndOf==='function'?bmRndOf(t,1):getState().currentRound)+'_'+t, l=isLocked?(getTableLocks()||{})[k0]:null;   // whose phone enters this table's scores (2026-12-05)
        const sv=l&&typeof southOf==='function'?southOf(getMovements(),getPairs(),k0):''; return l&&(sv||l.s||l.n)?`<div style="font-size:0.8rem;margin-top:3px;">📱 ${cleanData(sv||l.s||l.n)}</div>`:''; })()}
      ${(()=>{ // the boards this table has played (their numbers only, no scores)
        const L=v=>window.i18nText?i18nText(v):v, pl=[]; for(let b=m.boardStart||1;b<=(m.boardEnd||3);b++){ const d=boards[t+'_'+s.currentRound+'_'+b]; if(d&&d.status==='done') pl.push([b,d]); }
        return pl.length?`<div class="tc-played"><span>${L('Played')}:</span> ${pl.map(([b])=>`<b>${b}</b>`).join('')}</div>`:''; })()}
      ${isStalled?`<div style="margin-top:6px;font-size:0.68rem;color:var(--red);font-weight:600;">⚠️ ${Math.floor(stalledMap[t])} min without a score</div>`:''}
      ${isLocked&&role==='admin'?`<button onclick="adminForceUnlock(${t})" style="margin-top:6px;font-size:0.65rem;background:none;border:none;color:var(--text3);cursor:pointer;text-decoration:underline;">Force Unlock</button>`:''}
    </div>`;
  }
  return html+'</div>'+byeHtml(s.currentRound,'bye-line bye-big');
}

// ══════════════════════════════════════════════════════
