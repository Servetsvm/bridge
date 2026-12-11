/* ♛ Rıfkı / King: the screen (you and three robots, offline). The rules and the robots are in rifki.js (window.RK).
   RIFKI.open({ lang, name, onClose }) shows it over the page; the game is kept in localStorage (rk-game) and goes on
   where it was left. */
(function () {
  'use strict';
  const RK = window.RK, SU = RK.SU, suit = RK.suit, rank = RK.rank;
  const KEY = 'rk-game';
  const TX = {
    tr: { title: 'Rıfkı', hand: 'El {0} / 20', home: 'Ana sayfa', you: 'Sen', chose: 'Seçen: {0}', choose: 'Oyunu sen seçiyorsun', yourHand: 'Elin:',
      pens: 'Cezalar · {0} ceza hakkın kaldı', pensNone: 'Cezalar · ceza hakkın bitti', kozs: 'Koz · her el +50 · {0} koz hakkın kaldı', kozNone: 'Koz · koz hakkın bitti',
      left: '{0} kez kaldı', done: 'bitti', sug: '💡 öneri', start: '▶ {0} ile başla', pick: 'Bir oyun seç', table: '📋 Puan tablosu', hint: '💡 İpucu', back: '‹ Masaya dön',
      total: 'Toplam', game: 'Oyun', willChoose: '{0} seçecek', playing: 'oynanıyor…', yourTurn: 'Sıra sende', turnOf: 'Sıra {0}’de', thinking: '⏳ düşünüyor…',
      took: 'aldığı: {0}', tricks: '{0} el', handEnd: 'El {0} bitti', next: '▶ Sonraki el', over: 'Oyun bitti', newGame: '🔁 Yeni oyun', winner: '🏆 {0} kazandı',
      used: 'Kim neyi kaç kez seçti', koz: 'Koz', cezalar: 'Cezalar', rot: '20 el: seçen sırayla değişir. Herkes 2 koz + 3 ceza seçer; her ceza oyunu en çok 2 kez oynanır.',
      chosen: '{0} seçti: {1}', menu: '☰', rules: '📖 Kurallar', newAsk: 'Bu oyun silinip yeni oyun başlasın mı?', yes: 'Evet', no: 'Hayır', close: 'Kapat',
      hintPlay: '💡 Robot olsam: {0}', mustHeart: 'Kupa kırılmadan kupa açamazsın', mustKoz: 'Koz kırılmadan kozla açamazsın', rkForce: '♥K’yi atmak zorundasın',
      g: { el: 'El almaz', kupa: 'Kupa almaz', erkek: 'Erkek almaz', kiz: 'Kız almaz', rifki: 'Rıfkı', son2: 'Son iki', koz: 'Koz {0}' },
      r: { el: 'her el −50', kupa: 'her kupa −30', erkek: 'K, J: her biri −60', kiz: 'her kız −100', rifki: '♥K −320', son2: 'son 2 elin her biri −180', koz: 'her el +50' },
      it: { el: 'el', kupa: 'kupa', erkek: 'erkek', kiz: 'kız', rifki: '♥K', son2: 'el', koz: 'el' },
      why: { koz: '{0} uzun ve güçlü; el almaya uygun.', rifki: '♥K sende değil; Rıfkı şimdi az riskli.', rifkiK: '♥K sende ama kupada uzunsun.', kiz: 'Kızların korunuyor; Kız almaz az riskli.',
        kupa: 'Kupalarının çoğu küçük.', erkek: 'Papaz ve valelerin korunuyor.', el: 'Elinde büyük kart az.', son2: 'Son ellerde büyük kartla kalma riskin az.' },
      rulesTxt: '<p>4 kişi, herkes kendisi için oynar. 20 el oynanır; oyunu seçen sırayla değişir (Sen, Batı, Kuzey, Doğu…). Oyunu seçen ilk kartı açar.</p><p><b>Cezalar</b> (eksi puan): El almaz −50 her el · Kupa almaz −30 her kupa · Erkek almaz −60 her papaz ve vale · Kız almaz −100 her kız · Rıfkı −320 ♥K · Son iki −180 son iki elin her biri.</p><p><b>Koz</b>: her el +50. Herkes 2 koz + 3 ceza seçer; her ceza oyunu en çok 2 kez oynanır.</p><p>Renge uymak zorunludur. Kozda elinde o renk yoksa koz atmak zorundasın. Rıfkı’da elinde açılan renk yoksa ve ♥K sendeyse ♥K’yi atmak zorundasın. Kupa almaz ve Rıfkı’da kupa, kozda koz, biri atılmadan ilk kart olarak açılamaz (elinde başka kart yoksa açılır).</p><p>Cezalı kartların hepsi alınınca el erken biter.</p>' },
    en: { title: 'King', hand: 'Hand {0} / 20', home: 'Home', you: 'You', chose: 'Chosen by: {0}', choose: 'You choose the game', yourHand: 'Your hand:',
      pens: 'Penalties · you have {0} left', pensNone: 'Penalties · none left for you', kozs: 'Trumps · +50 each trick · you have {0} left', kozNone: 'Trumps · none left for you',
      left: '{0} left', done: 'done', sug: '💡 suggested', start: '▶ Play {0}', pick: 'Choose a game', table: '📋 Score table', hint: '💡 Hint', back: '‹ Back to the table',
      total: 'Total', game: 'Game', willChoose: '{0} chooses', playing: 'playing…', yourTurn: 'Your turn', turnOf: '{0} to play', thinking: '⏳ thinking…',
      took: 'took: {0}', tricks: '{0} tricks', handEnd: 'Hand {0} is over', next: '▶ Next hand', over: 'Game over', newGame: '🔁 New game', winner: '🏆 {0} won',
      used: 'Who chose what', koz: 'Trumps', cezalar: 'Penalties', rot: '20 hands; the chooser goes round. Everyone chooses 2 trump games and 3 penalties; each penalty game is played at most twice.',
      chosen: '{0} chose: {1}', menu: '☰', rules: '📖 Rules', newAsk: 'Delete this game and start a new one?', yes: 'Yes', no: 'No', close: 'Close',
      hintPlay: '💡 A robot would play: {0}', mustHeart: 'No heart lead until hearts are broken', mustKoz: 'No trump lead until trumps are broken', rkForce: 'You must play ♥K',
      g: { el: 'No tricks', kupa: 'No hearts', erkek: 'No kings or jacks', kiz: 'No queens', rifki: 'King of hearts', son2: 'Last two', koz: 'Trumps {0}' },
      r: { el: 'each trick −50', kupa: 'each heart −30', erkek: 'each K, J −60', kiz: 'each queen −100', rifki: '♥K −320', son2: 'each of the last 2 tricks −180', koz: 'each trick +50' },
      it: { el: 'tricks', kupa: 'hearts', erkek: 'K/J', kiz: 'queens', rifki: '♥K', son2: 'tricks', koz: 'tricks' },
      why: { koz: '{0} is long and strong: good for tricks.', rifki: 'You do not hold ♥K: little risk now.', rifkiK: 'You hold ♥K but your hearts are long.', kiz: 'Your queens are guarded.',
        kupa: 'Most of your hearts are low.', erkek: 'Your kings and jacks are guarded.', el: 'Few high cards in your hand.', son2: 'Little risk of high cards at the end.' },
      rulesTxt: '<p>Four players, each for themself. 20 hands; the chooser goes round (You, West, North, East…). The chooser leads first.</p><p><b>Penalties</b>: No tricks −50 a trick · No hearts −30 a heart · No kings or jacks −60 each · No queens −100 each · King of hearts −320 · Last two −180 each of the last two tricks.</p><p><b>Trumps</b>: +50 a trick. Everyone chooses 2 trump games and 3 penalties; each penalty game is played at most twice.</p><p>Follow suit. In trumps, with none of the suit led you must trump. In King of hearts, with none of the suit led you must play ♥K if you hold it. Hearts (in No hearts and King of hearts) and trumps cannot be led until one has been played, unless you have nothing else.</p><p>A hand ends early once every penalty card has been taken.</p>' },
    no: { title: 'King', hand: 'Spill {0} / 20', home: 'Hjem', you: 'Du', chose: 'Valgt av: {0}', choose: 'Du velger spillet', yourHand: 'Din hånd:',
      pens: 'Straffespill · {0} igjen for deg', pensNone: 'Straffespill · ingen igjen', kozs: 'Trumf · +50 hvert stikk · {0} igjen for deg', kozNone: 'Trumf · ingen igjen',
      left: '{0} igjen', done: 'ferdig', sug: '💡 forslag', start: '▶ Spill {0}', pick: 'Velg et spill', table: '📋 Poengtabell', hint: '💡 Tips', back: '‹ Tilbake til bordet',
      total: 'Sum', game: 'Spill', willChoose: '{0} velger', playing: 'spilles…', yourTurn: 'Din tur', turnOf: '{0} sin tur', thinking: '⏳ tenker…',
      took: 'tok: {0}', tricks: '{0} stikk', handEnd: 'Spill {0} er ferdig', next: '▶ Neste spill', over: 'Spillet er ferdig', newGame: '🔁 Nytt spill', winner: '🏆 {0} vant',
      used: 'Hvem valgte hva', koz: 'Trumf', cezalar: 'Straff', rot: '20 spill; den som velger går rundt. Alle velger 2 trumfspill og 3 straffespill; hvert straffespill spilles høyst to ganger.',
      chosen: '{0} valgte: {1}', menu: '☰', rules: '📖 Regler', newAsk: 'Slette dette spillet og starte et nytt?', yes: 'Ja', no: 'Nei', close: 'Lukk',
      hintPlay: '💡 En robot ville spilt: {0}', mustHeart: 'Ikke hjerter ut før hjerter er brutt', mustKoz: 'Ikke trumf ut før trumf er brutt', rkForce: 'Du må spille ♥K',
      g: { el: 'Ingen stikk', kupa: 'Ingen hjerter', erkek: 'Ingen konger/knekter', kiz: 'Ingen damer', rifki: 'Hjerter konge', son2: 'De to siste', koz: 'Trumf {0}' },
      r: { el: 'hvert stikk −50', kupa: 'hvert hjerter −30', erkek: 'hver K, kn −60', kiz: 'hver dame −100', rifki: '♥K −320', son2: 'hvert av de 2 siste stikkene −180', koz: 'hvert stikk +50' },
      it: { el: 'stikk', kupa: 'hjerter', erkek: 'K/kn', kiz: 'damer', rifki: '♥K', son2: 'stikk', koz: 'stikk' },
      why: { koz: '{0} er lang og sterk: godt for stikk.', rifki: 'Du har ikke ♥K: liten risiko nå.', rifkiK: 'Du har ♥K, men lange hjerter.', kiz: 'Damene dine er beskyttet.',
        kupa: 'De fleste hjertene dine er små.', erkek: 'Kongene og knektene dine er beskyttet.', el: 'Få høye kort.', son2: 'Liten risiko for høye kort på slutten.' },
      rulesTxt: '<p>Fire spillere, hver for seg. 20 spill; den som velger går rundt (Du, Vest, Nord, Øst…). Den som velger spiller ut først.</p><p><b>Straffespill</b>: Ingen stikk −50 per stikk · Ingen hjerter −30 per hjerter · Ingen konger/knekter −60 hver · Ingen damer −100 hver · Hjerter konge −320 · De to siste −180 hvert av de to siste stikkene.</p><p><b>Trumf</b>: +50 per stikk. Alle velger 2 trumfspill og 3 straffespill; hvert straffespill spilles høyst to ganger.</p><p>Følg farge. I trumf må du trumfe når du er renons. I Hjerter konge må du spille ♥K når du er renons og har den. Hjerter (Ingen hjerter, Hjerter konge) og trumf kan ikke spilles ut før en er spilt, med mindre du ikke har annet.</p><p>Et spill slutter tidlig når alle straffekortene er tatt.</p>' }
  };
  const BOTS = { tr: ['Ayşe', 'Mehmet', 'Zeynep'], no: ['Ingrid', 'Lars', 'Nora'], en: ['Emma', 'Liam', 'Olivia'] };
  const ICON = { el: '✋', kupa: '♥', erkek: '🤴', kiz: '👸', rifki: '👑', son2: '⏬', koz: '⭐' };
  let L, T, me = '', G = null, root = null, timer = null, view = 'table', onClose = null, msg = '', hintCard = null, rnd = Math.random;
  const t = (k, ...a) => { let s = (T[k] != null ? T[k] : TX.en[k]) || k; a.forEach((v, i) => { s = s.split('{' + i + '}').join(v); }); return s; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const names = () => [me || t('you'), ...(BOTS[L] || BOTS.en)];
  const nm = p => names()[p];
  const gName = g => g.k === 'koz' ? t('g').koz.split('{0}').join(SU[g.s]) : t('g')[g.k];
  const red = c => suit(c) === 1 || suit(c) === 2;
  const cTxt = c => RK.RK_[rank(c)] + SU[suit(c)];
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  const load = () => { try { const g = JSON.parse(localStorage.getItem(KEY) || 'null'); return g && g.v === 1 ? g : null; } catch (e) { return null; } };
  const sgn = v => v > 0 ? '+' + v : v < 0 ? '−' + -v : '0';
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';

  function open(o) {
    o = o || {}; L = TX[o.lang] ? o.lang : 'en'; T = TX[L]; me = o.name || ''; onClose = o.onClose || null;
    G = load() || RK.newGame(rnd); view = 'table'; msg = ''; hintCard = null;
    if (!root) { root = document.createElement('div'); root.id = 'rkView'; document.body.appendChild(root); root.addEventListener('click', click); }
    root.hidden = false; root.lang = L; document.body.classList.add('rkopen');
    draw(); tick();
  }
  function close() {
    clearTimeout(timer); timer = null; save();
    if (root) root.hidden = true; document.body.classList.remove('rkopen');
    if (onClose) onClose();
  }

  /* ---------- the flow: robots choose and play by themselves, the trick stays a moment on the table ---------- */
  function tick() {
    clearTimeout(timer); timer = null;
    if (!G || root.hidden) return;
    if (G.phase === 'choose') {
      const p = RK.chooserOf(G.n);
      if (p !== 0) timer = setTimeout(() => { const g = RK.botChoose(G, p); RK.choose(G, g); msg = t('chosen', nm(p), gName(g)); save(); draw(); tick(); }, 900);
      return;
    }
    if (G.phase !== 'play') return;
    if (G.trick.length === 4) { timer = setTimeout(() => { RK.collect(G); hintCard = null; save(); draw(); tick(); }, 1100); return; }
    if (G.turn !== 0) timer = setTimeout(() => { if (RK.play(G, G.turn, RK.botPlay(G, G.turn)) === 'trick') G.turn = -1; save(); draw(); tick(); }, 650);
  }
  function playMine(c) {
    if (G.phase !== 'play' || G.turn !== 0 || G.trick.length >= 4) return;
    if (!RK.legal(G, 0).includes(c)) {
      const g = G.g;
      msg = !G.trick.length ? (g.k === 'koz' ? t('mustKoz') : t('mustHeart')) : (g.k === 'rifki' && G.hands[0].includes(RK.HK) ? t('rkForce') : '');
      draw(); return;
    }
    msg = ''; hintCard = null;
    if (RK.play(G, 0, c) === 'trick') G.turn = -1;
    save(); draw(); tick();
  }

  /* ---------- drawing ---------- */
  function cardHtml(c, extra, attrs) { return `<div class="rfc${red(c) ? ' r' : ''}${extra || ''}" ${attrs || ''}>${RK.RK_[rank(c)]}<small>${SU[suit(c)]}</small></div>`; }
  const backs = n => `<div class="rkbacks">${'<span></span>'.repeat(n)}</div>`;
  function head(sub) {
    return `<div class="rktop"><span class="rklogo">♛ ${esc(t('title'))}</span><span class="rkchip">${esc(sub)}</span><button class="rkhome" data-a="home"><i>🏠</i>${esc(t('home'))}</button></div>`;
  }
  function takenTxt(p) {
    const k = G.g.k;
    if (k === 'el' || k === 'koz' || k === 'son2') return G.tw[p] ? t('took', t('tricks', G.tw[p])) : '';
    const n = G.won[p].filter(c => RK.cardPen(k, c)).length;
    return n ? t('took', n + ' ' + t('it')[k]) : '';
  }
  function tableHtml() {
    const tot = RK.totals(G), cur = G.phase === 'play' || G.phase === 'handEnd' ? RK.handPts(G) : [0, 0, 0, 0];
    const g = G.g, ch = RK.chooserOf(G.n);
    const banner = g ? `<div class="rkgame${g.k === 'koz' ? ' koz' : ''}"><span class="gi">${g.k === 'koz' ? SU[g.s] : ICON[g.k]}</span><div><b>${esc(gName(g))}</b><br><small>${esc(t('chose', nm(ch)))} · ${esc(t('r')[g.k])}</small></div></div>`
      : `<div class="rkgame wait"><span class="gi">⏳</span><div><b>${esc(t('willChoose', nm(ch)))}</b></div></div>`;
    const sc = [0, 1, 2, 3].map(p => `<div class="rksc${p === 0 ? ' me' : ''}">${esc(nm(p))}${p ? ' 🤖' : ''}<b class="${cls(tot[p])}">${sgn(tot[p])}</b>${cur[p] ? `<em class="${cls(cur[p])}">${sgn(cur[p])}</em>` : ''}</div>`).join('');
    const seat = (p, pos) => `<div class="rkseat ${pos}"><span class="nm${G.phase === 'play' && G.turn === p ? ' turn' : ''}">${esc(nm(p))} 🤖</span>${backs(G.hands[p].length)}<span class="got">${g ? esc(takenTxt(p)) : ''}</span></div>`;
    const POS = ['s', 'w', 'n', 'e'];
    const trick = (G.trick.length ? G.trick : []).map(x => cardHtml(x.c, ' t-' + POS[x.p])).join('');
    const myTurn = G.phase === 'play' && G.turn === 0 && G.trick.length < 4;
    const legal = myTurn ? RK.legal(G, 0) : [];
    const hand = G.hands[0], step = Math.min(34, Math.floor((Math.min(innerWidth, 640) - 70) / Math.max(1, hand.length - 1)));
    const cards = hand.map((c, i) => cardHtml(c, (myTurn && !legal.includes(c) ? ' dim' : '') + (hintCard === c ? ' up' : ''), `data-c="${c}" style="margin-left:${i ? step - 48 : 0}px"`)).join('');
    let hint = msg;
    if (!hint && G.phase === 'play') hint = myTurn ? t('yourTurn') + (takenTxt(0) ? ' · ' + takenTxt(0) : '') : G.turn >= 0 ? t('turnOf', nm(G.turn)) : '';
    if (!hint && G.phase === 'choose') hint = t('willChoose', nm(ch));
    return `${head(t('hand', G.n))}${banner}<div class="rkscores">${sc}</div>
      <div class="rkfelt">${seat(2, 'n')}${seat(1, 'w')}${seat(3, 'e')}<div class="rktrick">${trick}</div>${hint ? `<div class="rkhint">${esc(hint)}</div>` : ''}</div>
      <div class="rkhand${myTurn ? ' go' : ''}">${cards}</div>
      <div class="rkbar"><button data-a="table">${esc(t('table'))}</button><button class="y" data-a="hint"${myTurn ? '' : ' disabled'}>${esc(t('hint'))}</button><button data-a="menu">${esc(t('menu'))}</button></div>`;
  }
  // why the robots would choose this game (said to you when it is your choice)
  function whyTxt(g) {
    const h = G.hands[0], w = t('why');
    if (g.k === 'koz') return w.koz.split('{0}').join(SU[g.s]);
    if (g.k === 'rifki') return h.includes(RK.HK) ? w.rifkiK : w.rifki;
    return w[g.k] || '';
  }
  function chooseHtml() {
    const o = RK.options(G, 0), best = RK.botChoose(G, 0), pk = G.pk[0];
    const isBest = g => g.k === best.k && (g.k !== 'koz' || g.s === best.s);
    const sel = view.sel || null;
    const hand = G.hands[0].map(c => `<span class="${red(c) ? 'r' : ''}">${cTxt(c)}</span>`).join('');
    const pens = RK.PEN.map(k => {
      const ok = o.some(x => x.k === k), left = 2 - G.used[k], on = sel && sel.k === k;
      return `<button class="rkopt${ok ? '' : ' off'}${isBest({ k }) ? ' sug' : ''}${on ? ' on' : ''}" data-g="${k}"${ok ? '' : ' disabled'}><i>${ICON[k]}</i><b>${esc(t('g')[k])}</b><span class="pts">${esc(t('r')[k])}</span><span class="left">${left ? esc(t('left', left)) : esc(t('done'))}</span>${isBest({ k }) ? `<span class="tag">${esc(t('sug'))}</span>` : ''}</button>`;
    }).join('');
    const kozOk = pk.koz < 2;
    const kozs = [0, 1, 2, 3].map(s => { const on = sel && sel.k === 'koz' && sel.s === s, b = isBest({ k: 'koz', s }); return `<button class="rkkoz${s === 1 || s === 2 ? ' r' : ''}${on ? ' on' : ''}${b ? ' sug' : ''}" data-g="koz" data-s="${s}"${kozOk ? '' : ' disabled'}>${SU[s]}<small>${b ? esc(t('sug')) : esc(t('koz'))}</small></button>`; }).join('');
    const pick = sel || best;
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('choose'))}</h2><div class="rkmut">${esc(t('yourHand'))}</div><div class="rkmini">${hand}</div>
      <div class="rksec">${esc(pk.ceza < 3 ? t('pens', 3 - pk.ceza) : t('pensNone'))}</div><div class="rkopts">${pens}</div>
      <div class="rksec">${esc(kozOk ? t('kozs', 2 - pk.koz) : t('kozNone'))}</div><div class="rkkozs${kozOk ? '' : ' off'}">${kozs}</div>
      <div class="rkmut">💡 ${esc(gName(best))}: ${esc(whyTxt(best))}</div>
      <div class="rkgo"><button class="ok" data-a="start">${esc(t('start', gName(pick)))}</button></div></div>`;
  }
  function scoreHtml(final) {
    const N = names(), tot = RK.totals(G);
    const rows = G.hist.map((h, i) => `<tr><td>${i + 1}</td><td class="g">${h.k === 'koz' ? SU[h.s] : ICON[h.k]} ${esc(h.k === 'koz' ? t('koz') : t('g')[h.k])} <small>${esc(N[h.ch])}</small></td>${h.pts.map(v => `<td class="${cls(v)}">${sgn(v)}</td>`).join('')}</tr>`).join('');
    let more = '';
    if (!final) {
      if (G.phase === 'play' && G.g) more += `<tr class="cur"><td>${G.n}</td><td class="g">${G.g.k === 'koz' ? SU[G.g.s] : ICON[G.g.k]} ${esc(G.g.k === 'koz' ? t('koz') : t('g')[G.g.k])} <small>${esc(N[RK.chooserOf(G.n)])}</small></td><td colspan="4" class="rkmut">${esc(t('playing'))}</td></tr>`;
      for (let n = G.hist.length + (G.phase === 'play' ? 2 : 1); n <= 20; n++) more += `<tr class="fut"><td>${n}</td><td class="g" colspan="5"><small>${esc(t('willChoose', N[RK.chooserOf(n)]))}</small></td></tr>`;
    }
    const used = (k, p) => { const n = G.hist.filter(h => h.ch === p && (k === 'koz' ? h.k === 'koz' : h.k !== 'koz')).length, max = k === 'koz' ? 2 : 3; return '<span class="x">' + '✓'.repeat(n) + '</span><span class="dot">' + '·'.repeat(max - n) + '</span>'; };
    const order = [0, 1, 2, 3].sort((a, b) => tot[b] - tot[a]);
    const top = final ? `<div class="rkwin">${esc(t('winner', N[order[0]]))}</div><ol class="rkrank">${order.map(p => `<li><b>${esc(N[p])}</b><span class="${cls(tot[p])}">${sgn(tot[p])}</span></li>`).join('')}</ol>` : '';
    return `${head(final ? t('over') : t('table'))}<div class="rksheet rkscore">${top}<div class="rktw"><table><tr><th>#</th><th class="g">${esc(t('game'))}</th>${N.map(n => `<th>${esc(n)}</th>`).join('')}</tr>${rows}${more}
      <tr class="tot"><td></td><td class="g">${esc(t('total'))}</td>${tot.map(v => `<td class="${cls(v)}">${sgn(v)}</td>`).join('')}</tr></table></div>
      ${final ? '' : `<div class="rksec">${esc(t('used'))}</div><div class="rkused"><b></b>${N.map(n => `<span>${esc(n)}</span>`).join('')}<b>${esc(t('koz'))}</b>${[0, 1, 2, 3].map(p => `<span>${used('koz', p)}</span>`).join('')}<b>${esc(t('cezalar'))}</b>${[0, 1, 2, 3].map(p => `<span>${used('ceza', p)}</span>`).join('')}</div><div class="rkmut">${esc(t('rot'))}</div>`}
      <div class="rkgo">${final ? `<button class="ok" data-a="new">${esc(t('newGame'))}</button>` : `<button class="ok" data-a="back">${esc(t('back'))}</button>`}</div></div>`;
  }
  function handEndHtml() {
    const h = G.hist[G.hist.length - 1], N = names(), tot = RK.totals(G);
    const rows = [0, 1, 2, 3].map(p => `<div class="rkhe"><b>${esc(N[p])}</b><span class="${cls(h.pts[p])}">${sgn(h.pts[p])}</span><em class="${cls(tot[p])}">${esc(t('total'))} ${sgn(tot[p])}</em></div>`).join('');
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('handEnd', G.n))}</h2><div class="rkmut">${h.k === 'koz' ? '' : ICON[h.k] + ' '}${esc(gName({ k: h.k, s: h.s }))} · ${esc(t('chose', N[h.ch]))}</div>${rows}
      <div class="rkgo"><button data-a="table">${esc(t('table'))}</button><button class="ok" data-a="next">${esc(G.n >= 20 ? t('over') + ' ›' : t('next'))}</button></div></div>`;
  }
  function menuHtml() {
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('rules'))}</h2><div class="rkrules">${t('rulesTxt')}</div>
      <div class="rkgo"><button class="no" data-a="new">${esc(t('newGame'))}</button><button class="ok" data-a="back">${esc(t('back'))}</button></div></div>`;
  }
  function askHtml() {
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('newAsk'))}</h2><div class="rkgo"><button class="no" data-a="back">${esc(t('no'))}</button><button class="ok" data-a="newyes">${esc(t('yes'))}</button></div></div>`;
  }
  function draw() {
    if (!root) return;
    let h;
    if (G.phase === 'over') h = scoreHtml(true);
    else if (view === 'score') h = scoreHtml(false);
    else if (view === 'menu') h = menuHtml();
    else if (view === 'ask') h = askHtml();
    else if (G.phase === 'handEnd') h = handEndHtml();
    else if (G.phase === 'choose' && RK.chooserOf(G.n) === 0) h = chooseHtml();
    else h = tableHtml();
    root.innerHTML = `<div class="rkscr">${h}</div>`;
  }
  function click(e) {
    const b = e.target.closest('button, .rfc[data-c]'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (b.dataset.c != null && b.classList.contains('rfc')) return playMine(+b.dataset.c);
    if (b.dataset.g) { view = { sel: b.dataset.g === 'koz' ? { k: 'koz', s: +b.dataset.s } : { k: b.dataset.g } }; draw(); return; }
    if (a === 'home') return close();
    if (a === 'table') { view = view === 'score' ? 'table' : 'score'; draw(); return; }
    if (a === 'back') { view = 'table'; draw(); return; }
    if (a === 'menu') { view = 'menu'; draw(); return; }
    if (a === 'hint') { if (G.phase === 'play' && G.turn === 0) { hintCard = RK.botPlay(G, 0); msg = t('hintPlay', cTxt(hintCard)); draw(); } return; }
    if (a === 'start') {
      const g = (view && view.sel) || RK.botChoose(G, 0);
      if (!RK.options(G, 0).some(x => x.k === g.k && (g.k !== 'koz' || x.s === g.s))) return;
      RK.choose(G, g); view = 'table'; msg = ''; save(); draw(); tick(); return;
    }
    if (a === 'next') { RK.nextHand(G, rnd); view = 'table'; msg = ''; save(); draw(); tick(); return; }
    if (a === 'new') { if (G.phase === 'over') { G = RK.newGame(rnd); view = 'table'; save(); draw(); tick(); } else { view = 'ask'; draw(); } return; }
    if (a === 'newyes') { G = RK.newGame(rnd); view = 'table'; msg = ''; save(); draw(); tick(); return; }
  }
  window.addEventListener('resize', () => { if (root && !root.hidden && view === 'table') draw(); });
  window.RIFKI = { open, close, isOpen: () => !!root && !root.hidden };
})();
