/* ♛ Rıfkı / King: the screen — you and three robots on this phone, or an online table (rifki/net.js, its own Firebase).
   RIFKI.open({ lang, name, onClose, join }) shows it over the page; the offline game is kept in localStorage (rk-game)
   and goes on where it was left; join = an online table id (an invitation link ?rk=<id>). */
(function () {
  'use strict';
  const RK = window.RK, SU = RK.SU, suit = RK.suit, rank = RK.rank;
  const KEY = 'rk-game';
  const TX = {
    tr: { title: 'Rıfkı', hand: 'El {0} / 20', home: 'Ana sayfa', you: 'Sen', chose: 'Seçen: {0}', choose: 'Oyunu sen seçiyorsun', yourHand: 'Elin:',
      pens: 'Cezalar · {0} ceza hakkın kaldı', pensNone: 'Cezalar · ceza hakkın bitti', kozs: 'Koz · her el +50 · {0} koz hakkın kaldı', kozNone: 'Koz · koz hakkın bitti',
      left: '{0} kez kaldı', hkAlone: '♥K tek: seçilemez', done: 'bitti', sug: '💡 öneri', start: '▶ {0} ile başla', pick: 'Bir oyun seç', table: '📋 Puan tablosu', hint: '💡 İpucu', back: '‹ Masaya dön',
      total: 'Toplam', game: 'Oyun', willChoose: '{0} seçecek', playing: 'oynanıyor…', yourTurn: 'Sıra sende', turnOf: 'Sıra {0}’de', thinking: '⏳ düşünüyor…',
      took: 'aldığı: {0}', tricks: '{0} el', handEnd: 'El {0} bitti', next: '▶ Sonraki el', over: 'Oyun bitti', newGame: '🔁 Yeni oyun', winner: '🏆 {0} kazandı',
      used: 'Kim neyi kaç kez seçti', koz: 'Koz', cezalar: 'Cezalar', rot: '20 el: seçen sırayla değişir. Herkes 2 koz + 3 ceza seçer; her ceza oyunu en çok 2 kez oynanır.',
      chosen: '{0} seçti: {1}', menu: '☰', rules: '📖 Kurallar', newAsk: 'Bu oyun silinip yeni oyun başlasın mı?', yes: 'Evet', no: 'Hayır', close: 'Kapat', exit: 'Çıkış', closeT: '✖ Masamı kapat', closeAsk: 'Masan kapansın mı? Yerin boşalır; masada başka oyuncu yoksa masa listeden kalkar.', backT: '‹ Masama dön', watchBack: '👁 İzlediğim masa', newT: '➕ Yeni masa aç',
      hintPlay: '💡 Önerim: {0}', mustHeart: 'Kupa kırılmadan kupa açamazsın', mustKoz: 'Koz kırılmadan kozla açamazsın', rkForce: '♥K’yi atmak zorundasın', mustUp: 'Kozda büyütmek zorundasın',
      g: { el: 'El almaz', kupa: 'Kupa almaz', erkek: 'Erkek almaz', kiz: 'Kız almaz', rifki: 'Rıfkı', son2: 'Son iki', koz: 'Koz {0}' },
      r: { el: 'her el −50', kupa: 'her kupa −30', erkek: 'K, J: her biri −60', kiz: 'her kız −100', rifki: '♥K −320', son2: 'son 2 elin her biri −180', koz: 'her el +50' },
      it: { el: 'el', kupa: 'kupa', erkek: 'erkek', kiz: 'kız', rifki: '♥K', son2: 'el', koz: 'el' },
      why: { koz: '{0} uzun ve güçlü; el almaya uygun.', rifki: '♥K sende değil; Rıfkı şimdi az riskli.', rifkiK: '♥K sende ama kupada uzunsun.', kiz: 'Kızların korunuyor; Kız almaz az riskli.',
        kupa: 'Kupalarının çoğu küçük.', erkek: 'Papaz ve valelerin korunuyor.', el: 'Elinde büyük kart az.', son2: 'Son ellerde büyük kartla kalma riskin az.' },
      rulesTxt: '<p>4 kişi, herkes kendisi için oynar. 20 el oynanır; oyunu seçen sırayla değişir (Sen, Batı, Kuzey, Doğu…). Oyunu seçen ilk kartı açar.</p><p><b>Cezalar</b> (eksi puan): El almaz −50 her el · Kupa almaz −30 her kupa · Erkek almaz −60 her papaz ve vale · Kız almaz −100 her kız · Rıfkı −320 ♥K · Son iki −180 son iki elin her biri.</p><p><b>Koz</b>: her el +50. Herkes 2 koz + 3 ceza seçer; her ceza oyunu en çok 2 kez oynanır.</p><p>Renge uymak zorunludur. Kozda elinde o renk yoksa koz atmak zorundasın. Kozda büyütmek zorunludur: yerdeki en büyük karttan büyüğün varsa onu atarsın (koz atılmışsa elinde koz varsa daha büyük koz). Rıfkı’da elinde açılan renk yoksa ve ♥K sendeyse ♥K’yi atmak zorundasın. Kupa almaz ve Rıfkı’da kupa, kozda koz, biri atılmadan ilk kart olarak açılamaz (elinde başka kart yoksa açılır).</p><p>Cezalı kartların hepsi alınınca el erken biter.</p><p>Bir oyuncunun elinde ♥K tek ise (başka kupası yoksa) o elde Rıfkı seçilemez.</p>' },
    en: { title: 'King', hand: 'Hand {0} / 20', home: 'Home', you: 'You', chose: 'Chosen by: {0}', choose: 'You choose the game', yourHand: 'Your hand:',
      pens: 'Penalties · you have {0} left', pensNone: 'Penalties · none left for you', kozs: 'Trumps · +50 each trick · you have {0} left', kozNone: 'Trumps · none left for you',
      left: '{0} left', hkAlone: '♥K alone: not allowed', done: 'done', sug: '💡 suggested', start: '▶ Play {0}', pick: 'Choose a game', table: '📋 Score table', hint: '💡 Hint', back: '‹ Back to the table',
      total: 'Total', game: 'Game', willChoose: '{0} chooses', playing: 'playing…', yourTurn: 'Your turn', turnOf: '{0} to play', thinking: '⏳ thinking…',
      took: 'took: {0}', tricks: '{0} tricks', handEnd: 'Hand {0} is over', next: '▶ Next hand', over: 'Game over', newGame: '🔁 New game', winner: '🏆 {0} won',
      used: 'Who chose what', koz: 'Trumps', cezalar: 'Penalties', rot: '20 hands; the chooser goes round. Everyone chooses 2 trump games and 3 penalties; each penalty game is played at most twice.',
      chosen: '{0} chose: {1}', menu: '☰', rules: '📖 Rules', newAsk: 'Delete this game and start a new one?', yes: 'Yes', no: 'No', close: 'Close', exit: 'Exit', closeT: '✖ Close my table', closeAsk: 'Close your table? Your seat is freed; with no one else there the table leaves the list.', backT: '‹ Back to my table', watchBack: '👁 Table I watch', newT: '➕ Open a new table',
      hintPlay: '💡 Suggested: {0}', mustHeart: 'No heart lead until hearts are broken', mustKoz: 'No trump lead until trumps are broken', rkForce: 'You must play ♥K', mustUp: 'In trumps you must go higher',
      g: { el: 'No tricks', kupa: 'No hearts', erkek: 'No kings or jacks', kiz: 'No queens', rifki: 'King of hearts', son2: 'Last two', koz: 'Trumps {0}' },
      r: { el: 'each trick −50', kupa: 'each heart −30', erkek: 'each K, J −60', kiz: 'each queen −100', rifki: '♥K −320', son2: 'each of the last 2 tricks −180', koz: 'each trick +50' },
      it: { el: 'tricks', kupa: 'hearts', erkek: 'K/J', kiz: 'queens', rifki: '♥K', son2: 'tricks', koz: 'tricks' },
      why: { koz: '{0} is long and strong: good for tricks.', rifki: 'You do not hold ♥K: little risk now.', rifkiK: 'You hold ♥K but your hearts are long.', kiz: 'Your queens are guarded.',
        kupa: 'Most of your hearts are low.', erkek: 'Your kings and jacks are guarded.', el: 'Few high cards in your hand.', son2: 'Little risk of high cards at the end.' },
      rulesTxt: '<p>Four players, each for themself. 20 hands; the chooser goes round (You, West, North, East…). The chooser leads first.</p><p><b>Penalties</b>: No tricks −50 a trick · No hearts −30 a heart · No kings or jacks −60 each · No queens −100 each · King of hearts −320 · Last two −180 each of the last two tricks.</p><p><b>Trumps</b>: +50 a trick. Everyone chooses 2 trump games and 3 penalties; each penalty game is played at most twice.</p><p>Follow suit. In trumps, with none of the suit led you must trump. In trumps you must also go higher: play a card that beats the winning card if you can (overtrump if it has been trumped). In King of hearts, with none of the suit led you must play ♥K if you hold it. Hearts (in No hearts and King of hearts) and trumps cannot be led until one has been played, unless you have nothing else.</p><p>A hand ends early once every penalty card has been taken.</p><p>If a player holds ♥K alone (no other heart), King of hearts cannot be chosen that hand.</p>' },
    no: { title: 'King', hand: 'Spill {0} / 20', home: 'Hjem', you: 'Du', chose: 'Valgt av: {0}', choose: 'Du velger spillet', yourHand: 'Din hånd:',
      pens: 'Straffespill · {0} igjen for deg', pensNone: 'Straffespill · ingen igjen', kozs: 'Trumf · +50 hvert stikk · {0} igjen for deg', kozNone: 'Trumf · ingen igjen',
      left: '{0} igjen', hkAlone: '♥K singel: ikke lov', done: 'ferdig', sug: '💡 forslag', start: '▶ Spill {0}', pick: 'Velg et spill', table: '📋 Poengtabell', hint: '💡 Tips', back: '‹ Tilbake til bordet',
      total: 'Sum', game: 'Spill', willChoose: '{0} velger', playing: 'spilles…', yourTurn: 'Din tur', turnOf: '{0} sin tur', thinking: '⏳ tenker…',
      took: 'tok: {0}', tricks: '{0} stikk', handEnd: 'Spill {0} er ferdig', next: '▶ Neste spill', over: 'Spillet er ferdig', newGame: '🔁 Nytt spill', winner: '🏆 {0} vant',
      used: 'Hvem valgte hva', koz: 'Trumf', cezalar: 'Straff', rot: '20 spill; den som velger går rundt. Alle velger 2 trumfspill og 3 straffespill; hvert straffespill spilles høyst to ganger.',
      chosen: '{0} valgte: {1}', menu: '☰', rules: '📖 Regler', newAsk: 'Slette dette spillet og starte et nytt?', yes: 'Ja', no: 'Nei', close: 'Lukk', exit: 'Avslutt', closeT: '✖ Lukk bordet mitt', closeAsk: 'Lukke bordet ditt? Plassen din blir ledig; er ingen andre der, forsvinner bordet fra lista.', backT: '‹ Tilbake til mitt bord', watchBack: '👁 Bordet jeg ser på', newT: '➕ Åpne nytt bord',
      hintPlay: '💡 Forslag: {0}', mustHeart: 'Ikke hjerter ut før hjerter er brutt', mustKoz: 'Ikke trumf ut før trumf er brutt', rkForce: 'Du må spille ♥K', mustUp: 'I trumf må du gå over',
      g: { el: 'Ingen stikk', kupa: 'Ingen hjerter', erkek: 'Ingen konger/knekter', kiz: 'Ingen damer', rifki: 'Hjerter konge', son2: 'De to siste', koz: 'Trumf {0}' },
      r: { el: 'hvert stikk −50', kupa: 'hvert hjerter −30', erkek: 'hver K, kn −60', kiz: 'hver dame −100', rifki: '♥K −320', son2: 'hvert av de 2 siste stikkene −180', koz: 'hvert stikk +50' },
      it: { el: 'stikk', kupa: 'hjerter', erkek: 'K/kn', kiz: 'damer', rifki: '♥K', son2: 'stikk', koz: 'stikk' },
      why: { koz: '{0} er lang og sterk: godt for stikk.', rifki: 'Du har ikke ♥K: liten risiko nå.', rifkiK: 'Du har ♥K, men lange hjerter.', kiz: 'Damene dine er beskyttet.',
        kupa: 'De fleste hjertene dine er små.', erkek: 'Kongene og knektene dine er beskyttet.', el: 'Få høye kort.', son2: 'Liten risiko for høye kort på slutten.' },
      rulesTxt: '<p>Fire spillere, hver for seg. 20 spill; den som velger går rundt (Du, Vest, Nord, Øst…). Den som velger spiller ut først.</p><p><b>Straffespill</b>: Ingen stikk −50 per stikk · Ingen hjerter −30 per hjerter · Ingen konger/knekter −60 hver · Ingen damer −100 hver · Hjerter konge −320 · De to siste −180 hvert av de to siste stikkene.</p><p><b>Trumf</b>: +50 per stikk. Alle velger 2 trumfspill og 3 straffespill; hvert straffespill spilles høyst to ganger.</p><p>Følg farge. I trumf må du trumfe når du er renons. I trumf må du også gå over: spill et kort som slår det som vinner stikket hvis du kan (overtrumf hvis det er trumfet). I Hjerter konge må du spille ♥K når du er renons og har den. Hjerter (Ingen hjerter, Hjerter konge) og trumf kan ikke spilles ut før en er spilt, med mindre du ikke har annet.</p><p>Et spill slutter tidlig når alle straffekortene er tatt.</p><p>Har en spiller ♥K singel (ingen andre hjerter), kan Hjerter konge ikke velges i det spillet.</p>' }
  };
  const BOTS = { tr: ['Feride', 'Rasim', 'Nevin', 'Tayfun'], no: ['Solveig', 'Torleif', 'Ragnhild', 'Eivind'], en: ['Matilda', 'Rupert', 'Imogen', 'Barnaby'] };   // not the names of players in the system (the user)   // the 4th: seat 0 at an online table, when its player has gone (the user: two Zeyneps)
  const ICON = { el: '✋', kupa: '♥', erkek: '🤴', kiz: '👸', rifki: '👑', son2: '⏬', koz: '⭐' };
  // the online words (added to each language above)
  const OX = {
    tr: { goOnline: '🌐 Online masaya bağlan', player: 'Oyuncu', robots: '💻 Bilgisayarla oyna', cont: 'Kaldığın yerden: el {0} / 20', openT: '🌐 Online masa aç', openSub: 'Arkadaşların gelene dek bilgisayar oynar', tables: 'Açık masalar', none: 'Şu an açık masa yok.', tableOf: '{0} masası', people: '{0} kişi', sit: '🪑 Otur', watch: '👁 İzle',
      watching: '👁 İzliyorsun', ask: '{0} oturmak istiyor. Yeni oyun başlasın mı?', waitOk: 'Masadakilerin onayı bekleniyor…', refused: 'Şimdi olmadı: oyun bitince oturabilirsin.', leave: '🚪 Kalk', connecting: 'Bağlanıyor…',
      netErr: 'Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.', full: 'Masa dolu: izleyebilirsin.', invite: '📨 Davet et', inviteTxt: 'Rıfkı masama gel', refresh: '↻ Yenile', gone: 'Bu masa artık yok.', startScr: '‹ Rıfkı giriş ekranı', restarted: '{0} oturdu: yeni oyun başladı.', online: 'Online', you: 'Sen' },
    en: { goOnline: '🌐 Connect to an online table', player: 'Player', robots: '💻 Play with the computer', cont: 'Go on: hand {0} / 20', openT: '🌐 Open an online table', openSub: 'The computer plays until your friends come', tables: 'Open tables', none: 'No open tables right now.', tableOf: '{0}’s table', people: '{0} players', sit: '🪑 Sit down', watch: '👁 Watch',
      watching: '👁 You are watching', ask: '{0} wants to sit down. Start a new game?', waitOk: 'Waiting for the players at the table…', refused: 'Not now: you can sit down when the game is over.', leave: '🚪 Leave', connecting: 'Connecting…',
      netErr: 'Could not connect. Check the internet and try again.', full: 'The table is full: you can watch.', invite: '📨 Invite', inviteTxt: 'Come to my King table', refresh: '↻ Refresh', gone: 'This table is gone.', startScr: '‹ King start screen', restarted: '{0} sat down: a new game started.', online: 'Online' },
    no: { goOnline: '🌐 Koble til et nettbord', player: 'Spiller', robots: '💻 Spill mot datamaskinen', cont: 'Fortsett: spill {0} / 20', openT: '🌐 Åpne et nettbord', openSub: 'Datamaskinen spiller til vennene dine kommer', tables: 'Åpne bord', none: 'Ingen åpne bord nå.', tableOf: '{0} sitt bord', people: '{0} spillere', sit: '🪑 Sett deg', watch: '👁 Se på',
      watching: '👁 Du ser på', ask: '{0} vil sette seg. Starte et nytt spill?', waitOk: 'Venter på spillerne ved bordet…', refused: 'Ikke nå: du kan sette deg når spillet er ferdig.', leave: '🚪 Gå fra bordet', connecting: 'Kobler til…',
      netErr: 'Fikk ikke kontakt. Sjekk internett og prøv igjen.', full: 'Bordet er fullt: du kan se på.', invite: '📨 Inviter', inviteTxt: 'Kom til King-bordet mitt', refresh: '↻ Oppdater', gone: 'Dette bordet finnes ikke lenger.', startScr: '‹ King-startsiden', restarted: '{0} satte seg: nytt spill startet.', online: 'Nett' }
  };
  // the players' records: my statistics, the ranking, the admin's list
  const SX = {
    tr: { onl: '👥 Kimler online', onlN: '👥 Şu an online ({0})', stPlay: '{0} masasında oynuyor', stWatch: '{0} masasını izliyor', stLobby: 'Masalara bakıyor', stRob: 'Bilgisayarla oynuyor', youT: '(sen)', noOne: 'Şu an senden başka kimse yok.', adm: '👑 Yönetici', admPl: '👥 Oyuncu listesi ve girişler', admTb: 'Şu an açık masalar', admSum: ['Oyuncu', 'Bugün', 'Bu hafta', 'Başlanan oyun', 'Biten oyun', 'Oynanan el'], admLast: 'Son girenler', msgT: '✉️ Mesajlar', msgAll: '✉️ Herkese mesaj', msgNew: '✉️ Yöneticiden mesaj var: oku', msgW: 'Mesajını yaz…', msgSent: 'Gönderildi ✓', msgNone: 'Henüz mesaj yok.', msgA: '👑 Yönetici', msgAllN: '{0} oyuncunun hepsine gider (BridgePlay ✉️ Mesajlar).', msgTap: 'İsme dokun: mesaj yaz', msgNote: 'Mesaj oyuncunun BridgePlay ✉️ Mesajlar kutusuna gider; telefonuna bildirim de gelir.', chat: '💬 Sohbet', say: 'Bir şey yaz…', sendB: 'Gönder', noMsg: 'Henüz mesaj yok. Bir emoji gönder!', lchat: '💬 Sohbet (herkes görür)', lphr: ['Merhaba 👋', 'Oyun var mı? 🃏', 'Masama gel 🪑', 'Bekliyorum ⏳', 'Geliyorum 🏃', 'Görüşürüz 👋'], phr: ['Güzel oyun! 👏', 'Şanslıydın 😄', 'Sıra sende ⏳', 'Kusura bakma 🙏', 'Teşekkürler 🙂', 'Görüşürüz 👋'], peek: '↶ Son löve', peekW: 'Son löve: {0} aldı', quit: '🚪 Oyundan çık', quitAsk: 'Oyundan çıkılsın mı? Masadaki yerin boşalır, bu oyun biter; ♛ ile yeniden açınca yeni oyun başlar.', myStats: '📊 İstatistiklerim', ranking: '🏆 Sıralama', adminL: '👑 Rıfkı oyuncuları', started: 'Başladığın oyun', finished: 'Bitirdiğin oyun', avg: 'Oyun başına ortalama', best: 'En iyi oyun', worst: 'En kötü oyun',
      vsRob: 'Bilgisayarla', vsHum: 'İnsanlarla', handsN: 'Oynanan el', places: 'Kaçıncı oldun', byGame: 'Oyunlara göre', played: 'Oynandı', avgH: 'Ortalama', clean: 'Temiz', chosenN: 'Seçtin',
      ate: '♥K’yi {0} kez yedin', noGames: 'Henüz bitmiş oyun yok. 20 eli bitirdiğin her oyun burada sayılır.', rankNote: 'En az {0} oyun bitirenler, oyun başına ortalama puana göre.', youNeed: 'Sıralamaya girmek için {0} oyun daha bitir.',
      games: 'Oyun', avgS: 'Ort.', first1: '1.', nobody: 'Henüz sıralamaya giren yok.', loading: 'Yükleniyor…', plCount: '{0} oyuncu · bugün {1} · bu hafta {2}', entries: 'Giriş', st2: 'Başladı', fin2: 'Bitti', hands2: 'El', last2: 'Son giriş', name: 'Ad' },
    en: { onl: '👥 Who is online', onlN: '👥 Online now ({0})', stPlay: 'Playing at {0}’s table', stWatch: 'Watching {0}’s table', stLobby: 'Looking at the tables', stRob: 'Playing with the computer', youT: '(you)', noOne: 'Nobody else is here right now.', adm: '👑 Admin', admPl: '👥 Player list and visits', admTb: 'Open tables now', admSum: ['Players', 'Today', 'This week', 'Games started', 'Games finished', 'Hands played'], admLast: 'Latest visitors', msgT: '✉️ Messages', msgAll: '✉️ Message everyone', msgNew: '✉️ A message from the admin: read it', msgW: 'Write your message…', msgSent: 'Sent ✓', msgNone: 'No messages yet.', msgA: '👑 Admin', msgAllN: 'Goes to all {0} players (BridgePlay ✉️ Messages).', msgTap: 'Tap a name to write a message', msgNote: 'The message goes to the player’s BridgePlay ✉️ Messages; their phone gets a notification too.', chat: '💬 Chat', say: 'Write something…', sendB: 'Send', noMsg: 'No messages yet. Send an emoji!', lchat: '💬 Chat (everyone sees it)', lphr: ['Hello 👋', 'Anyone for a game? 🃏', 'Come to my table 🪑', 'Waiting ⏳', 'Coming 🏃', 'Bye 👋'], phr: ['Nice game! 👏', 'Lucky you 😄', 'Your turn ⏳', 'Sorry 🙏', 'Thanks 🙂', 'Bye 👋'], peek: '↶ Last trick', peekW: 'Last trick: {0} took it', quit: '🚪 Leave the game', quitAsk: 'Leave the game? Your seat is freed and this game ends for you; ♛ starts a new game next time.', myStats: '📊 My statistics', ranking: '🏆 Ranking', adminL: '👑 King players', started: 'Games started', finished: 'Games finished', avg: 'Average a game', best: 'Best game', worst: 'Worst game',
      vsRob: 'With the computer', vsHum: 'With people', handsN: 'Hands played', places: 'Your places', byGame: 'By game', played: 'Played', avgH: 'Average', clean: 'Clean', chosenN: 'You chose',
      ate: 'You took ♥K {0} times', noGames: 'No finished games yet. Every game you play to the 20th hand counts here.', rankNote: 'Players with at least {0} finished games, by average points a game.', youNeed: 'Finish {0} more games to enter the ranking.',
      games: 'Games', avgS: 'Avg', first1: '1st', nobody: 'Nobody in the ranking yet.', loading: 'Loading…', plCount: '{0} players · today {1} · this week {2}', entries: 'Visits', st2: 'Started', fin2: 'Finished', hands2: 'Hands', last2: 'Last seen', name: 'Name' },
    no: { onl: '👥 Hvem er pålogget', onlN: '👥 Pålogget nå ({0})', stPlay: 'Spiller ved {0} sitt bord', stWatch: 'Ser på {0} sitt bord', stLobby: 'Ser på bordene', stRob: 'Spiller mot datamaskinen', youT: '(deg)', noOne: 'Ingen andre er her nå.', adm: '👑 Admin', admPl: '👥 Spillerliste og besøk', admTb: 'Åpne bord nå', admSum: ['Spillere', 'I dag', 'Denne uka', 'Påbegynte spill', 'Fullførte spill', 'Spilte runder'], admLast: 'Siste besøkende', msgT: '✉️ Meldinger', msgAll: '✉️ Melding til alle', msgNew: '✉️ Melding fra admin: les den', msgW: 'Skriv meldingen din…', msgSent: 'Sendt ✓', msgNone: 'Ingen meldinger ennå.', msgA: '👑 Admin', msgAllN: 'Går til alle {0} spillerne (BridgePlay ✉️ Meldinger).', msgTap: 'Trykk på et navn for å skrive en melding', msgNote: 'Meldingen går til spillerens BridgePlay ✉️ Meldinger; telefonen får også et varsel.', chat: '💬 Chat', say: 'Skriv noe…', sendB: 'Send', noMsg: 'Ingen meldinger ennå. Send en emoji!', lchat: '💬 Chat (alle ser den)', lphr: ['Hei 👋', 'Noen som vil spille? 🃏', 'Kom til bordet mitt 🪑', 'Venter ⏳', 'Kommer 🏃', 'Ha det 👋'], phr: ['Godt spilt! 👏', 'Heldig du 😄', 'Din tur ⏳', 'Beklager 🙏', 'Takk 🙂', 'Ha det 👋'], peek: '↶ Siste stikk', peekW: 'Siste stikk: {0} tok det', quit: '🚪 Gå ut av spillet', quitAsk: 'Gå ut av spillet? Plassen din blir ledig og spillet er slutt for deg; ♛ starter et nytt spill neste gang.', myStats: '📊 Min statistikk', ranking: '🏆 Rangering', adminL: '👑 King-spillere', started: 'Påbegynte spill', finished: 'Fullførte spill', avg: 'Snitt per spill', best: 'Beste spill', worst: 'Dårligste spill',
      vsRob: 'Mot datamaskinen', vsHum: 'Med folk', handsN: 'Spilte runder', places: 'Plasseringer', byGame: 'Per spill', played: 'Spilt', avgH: 'Snitt', clean: 'Rene', chosenN: 'Du valgte',
      ate: 'Du tok ♥K {0} ganger', noGames: 'Ingen fullførte spill ennå. Hvert spill du spiller til runde 20 telles her.', rankNote: 'Spillere med minst {0} fullførte spill, etter snittpoeng per spill.', youNeed: 'Fullfør {0} spill til for å komme på rangeringen.',
      games: 'Spill', avgS: 'Snitt', first1: '1.', nobody: 'Ingen på rangeringen ennå.', loading: 'Laster…', plCount: '{0} spillere · i dag {1} · denne uka {2}', entries: 'Besøk', st2: 'Startet', fin2: 'Fullført', hands2: 'Runder', last2: 'Sist sett', name: 'Navn' }
  };
  // the table laid out as BridgePlay's (the user, 2026-12-11): the boxes at the top, the info panel on a PC
  const BX = {
    tr: { trk: 'Löve', youSc: 'Sen · Puan', thisH: 'Bu el', place: '{0}. sıradasın', chooser: 'Seçen', outK: 'Çıkan', playCard: 'Sıra sende: kart oyna', scores: 'Puanlar', lastTk: 'Son löve', tapLast: 'Son löveyi görmek için masaya dokun' },
    en: { trk: 'Trick', youSc: 'You · Score', thisH: 'This hand', place: 'You are {0}.', chooser: 'Chooser', outK: 'Out', playCard: 'Your turn: play a card', scores: 'Scores', lastTk: 'Last trick', tapLast: 'Tap the table to see the last trick' },
    no: { trk: 'Stikk', youSc: 'Du · Poeng', thisH: 'Denne runden', place: 'Du er nr. {0}', chooser: 'Velger', outK: 'Ute', playCard: 'Din tur: spill et kort', scores: 'Poeng', lastTk: 'Siste stikk', tapLast: 'Trykk på bordet for å se siste stikk' } };
  Object.keys(OX).forEach(l => Object.assign(TX[l], OX[l], SX[l], BX[l]));
  // the suit names for the trump banner (the user: the trump suit was hard to see)
  TX.tr.sn = ['Maça', 'Kupa', 'Karo', 'Sinek']; TX.en.sn = ['Spades', 'Hearts', 'Diamonds', 'Clubs']; TX.no.sn = ['Spar', 'Hjerter', 'Ruter', 'Kløver'];
  const POS = ['s', 'w', 'n', 'e'];
  const STALE = 60000;   // a seat whose heart has not beaten for a minute is a robot's (the database rules say the same)
  let L, T, me = '', G = null, root = null, timer = null, view = 'table', onClose = null, msg = '', hintCard = null, rnd = Math.random, peek = 0, peekT = null, chatOpen = false, chatSeen = 0, chatT = null;   // peek: the last trick is shown again until then
  let PRES = null, presT = null, ONL = null, LC = null, lcT = null, lcEl = null, lcTyping = false;   // LC: the chat of King's home page (rk/lc)   // who is online in King (the user): rk/on/<uid>, written every 30 s while King is open
  let CLOSEASK = false;   // the home page asks: close my table?
  let ME = 0, ON = null, screen = 'start', LOBBY = null, ADMIN = false, PL = null;   // my seat (−1: watching); the online table; which screen; the open tables
  const t = (k, ...a) => { let s = (T[k] != null ? T[k] : TX.en[k]) || k; a.forEach((v, i) => { s = s.split('{' + i + '}').join(v); }); return s; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // the robots' faces (the user: not 🤖): one each, a woman, a man, a woman as their names; a player 👤
  const AV = ['👩🏻', '🧔🏻', '👱🏻‍♀️', '👨🏻'];
  const av = p => isHuman(p) ? '👤' : AV[p ? (p + 2) % 3 : 3];
  const botName = p => (BOTS[L] || BOTS.en)[p ? (p + 2) % 3 : 3];
  // a table is called after the first player at it now (the user: Umut closed his table, it still read Umut's table)
  const tName = () => { for (let p = 0; p < 4; p++) if (ON && present(p) && isHuman(p)) return p === ME ? myNet() : (seatOf(p) || {}).n || ''; return ON && ON.tree && ON.tree.info ? ON.tree.info.n || '' : ''; };
  const seatOf = p => ON && ON.tree && ON.tree.seats ? ON.tree.seats[p] || null : null;
  const present = p => { if (!ON) return p === 0; if (p === ME && ME >= 0) return true; const s = seatOf(p); return !!(s && s.k && typeof s.hb === 'number' && window.RKNET.serverNow() - s.hb < STALE); };
  const isHuman = p => ON ? present(p) : p === 0;
  const nm = p => ON ? (isHuman(p) ? (seatOf(p) || {}).n || '?' : botName(p)) : (p === 0 ? (me || t('you')) : botName(p));
  const names = () => [0, 1, 2, 3].map(nm);
  const base = () => ME >= 0 ? ME : 0;
  const pos = p => POS[(p - base() + 4) % 4];
  const gName = g => g.k === 'koz' ? t('g').koz.split('{0}').join(SU[g.s]) : t('g')[g.k];
  const red = c => suit(c) === 1 || suit(c) === 2;
  const cTxt = c => RK.RK_[rank(c)] + SU[suit(c)];
  const save = () => { if (ON) return; try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  const load = () => { try { const g = JSON.parse(localStorage.getItem(KEY) || 'null'); return g && g.v === 1 ? g : null; } catch (e) { return null; } };
  const sgn = v => v > 0 ? '+' + v : v < 0 ? '−' + -v : '0';
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
  const NET = () => window.RKNET;
  const myNet = () => (me || t('player') + ' ' + (NET().uid().replace(/[^0-9]/g, '').slice(-3) || '1')).slice(0, 40);   // my name at an online table

  function open(o) {
    o = o || {}; L = TX[o.lang] ? o.lang : 'en'; T = TX[L]; me = o.name || ''; onClose = o.onClose || null; ADMIN = !!o.admin; sInit();
    if (!root) { root = document.createElement('div'); root.id = 'rkView'; document.body.appendChild(root); root.addEventListener('click', click); root.addEventListener('input', e => { if (e.target && e.target.id === 'rkMsgT') MSGD = e.target.value; }); }
    root.hidden = false; root.lang = L; document.body.classList.add('rkopen');
    view = 'table'; msg = ''; hintCard = null;
    clearInterval(presT); presT = setInterval(pres, 30000); setTimeout(pres, 1500);
    clearInterval(lcT); lcT = setInterval(() => { if (root && !root.hidden && screen === 'start' && view !== 'adm') lcLoad(); }, 4000);
    if (o.join) { openTable(o.join, true); return; }
    // ♛ opens King's own home page first (the user): who is online, the open tables; from there a new table, my own
    // table again, or a seat at someone else's
    if (ON) leaveTable();
    G = null; ME = -1; toStart();
  }
  // ♛ opens straight online (the user): my own table again if it is still there, else a new one; robots play the empty
  // seats until friends come. No network or no database: the same game with robots on this phone.
  const MYT = 'rk-my';
  const myT = v => { try { if (v === undefined) return localStorage.getItem(MYT) || ''; if (v) localStorage.setItem(MYT, v); else localStorage.removeItem(MYT); } catch (e) { return ''; } };
  async function autoOnline() {
    if (ON) leaveTable();
    screen = 'game'; G = null; ME = -1; view = 'table'; msg = t('connecting'); draw();
    try {
      await NET().ready(); await NET().syncClock('rk/clk/' + NET().uid());
      const tid = myT();
      if (tid && await NET().get('rk/t/' + tid + '/info')) { msg = ''; return openTable(tid, true); }
      await createTable();
    } catch (e) { playOffline(); }
  }
  function close() {
    clearTimeout(timer); timer = null; presOff();
    if (ON) leaveTable(); else save();
    if (root) root.hidden = true; document.body.classList.remove('rkopen');
    if (onClose) onClose();
  }
  const gid7 = () => Math.random().toString(36).slice(2, 9);
  const newOff = () => { const g = RK.newGame(rnd); g.id = gid7(); return g; };

  /* ---------- the player's record (the user: a list of who plays, with statistics, as in BridgePlay). Kept on this
     phone (rk-stats) and copied to rk/p/<uid> whenever it changes; counted as the hands end, once per game id. ---------- */
  const SK = 'rk-stats', MINR = 5;
  let S = null, pushT = null;
  const ST0 = () => ({ v: 1, on: 0, st: 0, fin: 0, rb: 0, hm: 0, r: [0, 0, 0, 0], sum: 0, best: null, worst: null, hands: 0, gk: {}, ch: {}, first: Date.now(), cur: null });
  const rOf = x => [0, 1, 2, 3].map(i => +((x && x.r) || [])[i] || 0);   // the places (an object or an array from the database)
  const sSave = () => { try { localStorage.setItem(SK, JSON.stringify(S)); } catch (e) {} };
  function sPush(wait) {
    clearTimeout(pushT);
    pushT = setTimeout(async () => {
      try { await NET().ready(); const r = Object.assign({}, S); delete r.cur; delete r.v; r.n = myNet(); r.last = { '.sv': 'timestamp' }; await NET().put('rk/p/' + NET().uid(), r); } catch (e) {}
    }, wait == null ? 1500 : wait);
  }
  function sInit() {
    let fresh = false;
    try { S = JSON.parse(localStorage.getItem(SK) || 'null'); } catch (e) { S = null; }
    if (!S || S.v !== 1) { S = ST0(); fresh = true; }
    S.on++; sSave();
    (async () => {
      try {
        await NET().ready();
        if (fresh) { const r = await NET().get('rk/p/' + NET().uid()); if (r && r.on) { const on = S.on; S = Object.assign(ST0(), r, { v: 1, cur: null }); delete S.n; delete S.last; S.on = (r.on || 0) + on; S.r = rOf(r); S.gk = r.gk || {}; S.ch = r.ch || {}; sSave(); } }
      } catch (e) {}
      sPush(0);
    })();
  }
  function sTrack() {
    if (!S || !G || ME < 0) return;
    const id = ON ? ON.gid : G.id; if (!id) return;
    let ch = false;
    if (!S.cur || S.cur.id !== id) { S.cur = { id, h: G.hist.length, done: G.phase === 'over' }; if (!G.hist.length) S.st++; ch = true; }
    while (S.cur.h < G.hist.length) {
      const h = G.hist[S.cur.h++], v = h.pts[ME], o = S.gk[h.k] || (S.gk[h.k] = { n: 0, p: 0, z: 0 });
      o.n++; o.p += v; if (v === 0) o.z++;
      if (h.ch === ME) S.ch[h.k] = (S.ch[h.k] || 0) + 1;
      S.hands++; ch = true;
    }
    if (G.phase === 'over' && !S.cur.done) {
      S.cur.done = true; ch = true;
      const tot = RK.totals(G), v = tot[ME];
      S.r = rOf(S); S.r[[0, 1, 2, 3].filter(q => tot[q] > v).length]++;
      S.fin++; S.sum += v;
      if (S.best == null || v > S.best) S.best = v;
      if (S.worst == null || v < S.worst) S.worst = v;
      if (ON && [0, 1, 2, 3].filter(isHuman).length > 1) S.hm++; else S.rb++;
    }
    if (ch) { sSave(); sPush(); }
  }
  async function loadPlayers() {
    PL = null; draw();
    try { await NET().ready(); const v = await NET().get('rk/p'); PL = Object.entries(v || {}).filter(([, x]) => x && typeof x === 'object').map(([k, x]) => ({ k, ...x })); }
    catch (e) { PL = 'err'; }
    draw();
  }
  const avgOf = x => x.fin ? Math.round(x.sum / x.fin) : 0;
  const dTxt = ms => { if (!ms) return '—'; const d = new Date(ms); try { return d.toLocaleString(L === 'no' ? 'nb-NO' : L, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16).replace('T', ' '); } };
  function statsHtml() {
    const s = S || ST0(), gk = s.gk || {}, row = (a, b) => `<div class="rkstr"><span>${esc(a)}</span><b>${b}</b></div>`;
    const kinds = RK.PEN.concat(['koz']).filter(k => gk[k] && gk[k].n);
    const tbl = kinds.length ? `<div class="rksec">${esc(t('byGame'))}</div><div class="rktw"><table><tr><th class="g">${esc(t('game'))}</th><th>${esc(t('played'))}</th><th>${esc(t('avgH'))}</th><th>${esc(t('clean'))}</th><th>${esc(t('chosenN'))}</th></tr>${kinds.map(k => {
      const o = gk[k], a = Math.round(o.p / o.n);
      return `<tr><td class="g">${ICON[k]} ${esc(k === 'koz' ? t('koz') : t('g')[k])}</td><td>${o.n}</td><td class="${cls(a)}">${sgn(a)}</td><td>${k === 'koz' ? '—' : o.z}</td><td>${(s.ch || {})[k] || 0}</td></tr>`;
    }).join('')}</table></div>${gk.rifki && gk.rifki.n ? `<div class="rkmut">👑 ${esc(t('ate', gk.rifki.n - gk.rifki.z))}</div>` : ''}` : '';
    const body = s.fin ? row(t('finished'), s.fin) + row(t('avg'), `<span class="${cls(avgOf(s))}">${sgn(avgOf(s))}</span>`) + row(t('best'), `<span class="${cls(s.best)}">${sgn(s.best)}</span>`) + row(t('worst'), `<span class="${cls(s.worst)}">${sgn(s.worst)}</span>`)
      + `<div class="rksec">${esc(t('places'))}</div><div class="rkplaces">${rOf(s).map((n, i) => `<div class="p${i}"><small>${['🥇', '🥈', '🥉', '4.'][i]}</small><b>${n}</b></div>`).join('')}</div>`
      + row(t('vsRob'), s.rb || 0) + row(t('vsHum'), s.hm || 0)
      : `<div class="rkmut">${esc(t('noGames'))}</div>`;
    return `${head(t('myStats'))}<div class="rksheet rkstats"><h2>${esc(t('myStats'))}</h2>${row(t('started'), s.st || 0)}${row(t('handsN'), s.hands || 0)}${body}${tbl}
      <div class="rkgo"><button data-a="rank">${esc(t('ranking'))}</button><button class="ok" data-a="back">${esc(t('back'))}</button></div></div>`;
  }
  function rankHtml() {
    const uid = NET().uid();
    let rows;
    if (PL == null) rows = `<div class="rkmut">${esc(t('loading'))}</div>`;
    else if (PL === 'err') rows = `<div class="rkmut">${esc(t('netErr'))}</div>`;
    else {
      const ok = PL.filter(x => (x.fin || 0) >= MINR).sort((a, b) => avgOf(b) - avgOf(a) || b.fin - a.fin);
      rows = ok.length ? `<div class="rktw"><table><tr><th>#</th><th class="g">${esc(t('name'))}</th><th>${esc(t('games'))}</th><th>${esc(t('avgS'))}</th><th>🥇</th></tr>${ok.slice(0, 100).map((x, i) => `<tr${x.k === uid ? ' class="cur"' : ''}><td>${i + 1}</td><td class="g">${esc(x.n || '?')}</td><td>${x.fin}</td><td class="${cls(avgOf(x))}">${sgn(avgOf(x))}</td><td>${rOf(x)[0]}</td></tr>`).join('')}</table></div>`
        : `<div class="rkmut">${esc(t('nobody'))}</div>`;
      const mine = S ? S.fin || 0 : 0;
      if (mine < MINR) rows += `<div class="rkmut">${esc(t('youNeed', MINR - mine))}</div>`;
    }
    return `${head(t('ranking'))}<div class="rksheet"><h2>${esc(t('ranking'))}</h2><div class="rkmut">${esc(t('rankNote', MINR))}</div>${rows}
      <div class="rkgo"><button data-a="stats">${esc(t('myStats'))}</button><button class="ok" data-a="${admBack ? 'adm' : 'back'}">${esc(t('back'))}</button></div></div>`;
  }
  function adminHtml() {
    let rows;
    if (PL == null) rows = `<div class="rkmut">${esc(t('loading'))}</div>`;
    else if (PL === 'err') rows = `<div class="rkmut">${esc(t('netErr'))}</div>`;
    else {
      const now = NET().serverNow(), day = PL.filter(x => now - (x.last || 0) < 864e5).length, wk = PL.filter(x => now - (x.last || 0) < 7 * 864e5).length;
      const l = PL.slice().sort((a, b) => (b.last || 0) - (a.last || 0));
      rows = `<div class="rkmut">${esc(t('plCount', PL.length, day, wk))} · ${esc(t('msgTap'))}</div><div class="rktw"><table><tr><th class="g">${esc(t('name'))}</th><th>${esc(t('entries'))}</th><th>${esc(t('st2'))}</th><th>${esc(t('fin2'))}</th><th>${esc(t('hands2'))}</th><th>${esc(t('avgS'))}</th><th>${esc(t('last2'))}</th></tr>${l.map(x => `<tr><td class="g">${x.n ? `<button class="rkmsgn" data-a="msgTo" data-n="${esc(x.n)}">✉️ ${esc(x.n)}</button>` : '?'}</td><td>${x.on || 0}</td><td>${x.st || 0}</td><td>${x.fin || 0}</td><td>${x.hands || 0}</td><td class="${cls(avgOf(x))}">${x.fin ? sgn(avgOf(x)) : '—'}</td><td>${esc(dTxt(x.last))}</td></tr>`).join('')}</table></div>`;
    }
    return `${head(t('adminL'))}<div class="rksheet"><h2>${esc(t('adminL'))}</h2>${rows}
      <div class="rkgo"><button data-a="adminL">${esc(t('refresh'))}</button><button class="ok" data-a="${admBack ? 'adm' : 'back'}">${esc(t('back'))}</button></div></div>`;
  }

  /* messages as in BridgePlay (the user): the admin writes to a player (tap a name) or to everyone; it goes to the
     player's BridgePlay ✉️ Messages (destek/<name>) with a phone notification. A player sees a strip in King when the
     admin wrote, reads the conversation here and answers. */
  let MSG = null, MSGD = '';   // MSG: {k, n, th: the thread | null loading | 'err'} or {all: true}
  const BP = () => (typeof Net !== 'undefined' ? Net : null);   // BridgePlay's own (a top-level const, not on window)
  const msgNew = () => !ADMIN && BP() && BP().supNew > 0;
  async function msgOpen(n) {
    if (!BP()) return;
    MSG = n ? { k: BP().fbKey(n), n, th: null } : { k: '', n: '', th: null }; MSGD = '';
    if (!['msg', 'msgAll'].includes(view)) MSG.back = view === 'adm' || view === 'adminL' ? view : 'table';
    view = 'msg'; draw();
    try { MSG.th = await BP().supThread(MSG.k || undefined) || { m: [] }; BP().supRead(MSG.k || undefined); } catch (e) { MSG.th = 'err'; }
    if (view === 'msg') { draw(true); const box = root.querySelector('.rkmsgl'); if (box) box.scrollTop = box.scrollHeight; }
  }
  function msgHtml() {
    const th = MSG && MSG.th, hm = ts => dTxt(ts);
    const rows = th == null ? `<div class="rkmut">${esc(t('loading'))}</div>` : th === 'err' ? `<div class="rkmut">${esc(t('netErr'))}</div>`
      : (th.m || []).filter(x => x.t && x.by !== 'auto').map(x => `<div class="rkcm${(x.by === 'a') === ADMIN ? ' me' : ''}"><small>${esc(x.by === 'a' ? t('msgA') : (MSG.n || me))} <i>${esc(hm(x.ts))}</i></small><span>${esc(x.t)}</span></div>`).join('') || `<div class="rkmut">${esc(t('msgNone'))}</div>`;
    return `${head(t('msgT'))}<div class="rksheet rkmsg"><h2>${esc(t('msgT'))}${ADMIN ? ' · ' + esc(MSG.n) : ''}</h2>${ADMIN ? `<div class="rkmut">${esc(t('msgNote'))}</div>` : ''}
      <div class="rkmsgl">${rows}</div>
      <textarea id="rkMsgT" maxlength="2000" placeholder="${esc(t('msgW'))}">${esc(MSGD)}</textarea>
      <div class="rkgo"><button data-a="msgBack">${esc(t('back'))}</button><button class="ok" data-a="msgSend">${esc(t('sendB'))}</button></div></div>`;
  }
  function msgAllHtml() {
    const to = Array.isArray(PL) ? [...new Set(PL.map(x => x.n).filter(Boolean))] : [];
    return `${head(t('msgAll'))}<div class="rksheet rkmsg"><h2>${esc(t('msgAll'))}</h2><div class="rkmut">${esc(PL == null ? t('loading') : t('msgAllN', to.length))}</div>
      ${MSG && MSG.prog ? `<div class="rkmut"><b>${esc(MSG.prog)}</b></div>` : ''}
      <textarea id="rkMsgT" maxlength="2000" placeholder="${esc(t('msgW'))}">${esc(MSGD)}</textarea>
      <div class="rkgo"><button data-a="msgBack">${esc(t('back'))}</button><button class="ok" data-a="msgSendAll"${to.length ? '' : ' disabled'}>${esc(t('sendB'))}</button></div></div>`;
  }
  async function msgSend() {
    const txt = MSGD.trim(); if (!txt || !BP() || !MSG) return;
    try { if (document.activeElement) document.activeElement.blur(); } catch (e) {}
    try { if (ADMIN) await BP().supReply(MSG.k, txt, MSG.n); else await BP().supSend(txt); MSGD = ''; msg = t('msgSent');
      MSG.th = await BP().supThread(MSG.k || undefined) || { m: [] }; } catch (e) { MSG.th = 'err'; }
    draw(true); const box = root.querySelector('.rkmsgl'); if (box) box.scrollTop = box.scrollHeight;
  }
  async function msgSendAll() {
    const txt = MSGD.trim(); if (!txt || !BP() || !Array.isArray(PL)) return;
    try { if (document.activeElement) document.activeElement.blur(); } catch (e) {}
    const to = [...new Set(PL.map(x => x.n).filter(Boolean))]; let ok = 0;
    for (const n of to) { try { await BP().supReply(BP().fbKey(n), txt, n); ok++; } catch (e) {} MSG.prog = ok + ' / ' + to.length; draw(true); }
    MSGD = ''; MSG.prog = t('msgSent') + ' ' + ok + ' / ' + to.length; draw(true);
  }
  // the admin's page (👑 at the top, only for the admin): numbers, the latest visitors, the open tables (watch), the full list
  let admBack = null;
  function admHtml() {
    const ok = Array.isArray(PL), now = NET().serverNow();
    const sum = k => ok ? PL.reduce((s, x) => s + (+x[k] || 0), 0) : '…';
    const nums = ok ? [PL.length, PL.filter(x => now - (x.last || 0) < 864e5).length, PL.filter(x => now - (x.last || 0) < 7 * 864e5).length, sum('st'), sum('fin'), sum('hands')] : t('admSum').map(() => '…');
    const boxes = `<div class="rkadmn">${t('admSum').map((l, i) => `<div><b>${nums[i]}</b><small>${esc(l)}</small></div>`).join('')}</div>`;
    const last = ok ? PL.slice().sort((a, b) => (b.last || 0) - (a.last || 0)).slice(0, 8).map(x => `<div class="rkadml"><b>${x.n ? `<button class="rkmsgn" data-a="msgTo" data-n="${esc(x.n)}">✉️ ${esc(x.n)}</button>` : '?'}</b><small>${esc(dTxt(x.last))} · ${esc(t('entries'))} ${x.on || 0} · ${esc(t('fin2'))} ${x.fin || 0}</small></div>`).join('') : `<div class="rkmut">${esc(PL === 'err' ? t('netErr') : t('loading'))}</div>`;
    const tbs = LOBBY == null ? `<div class="rkmut">${esc(t('loading'))}</div>` : LOBBY === 'err' ? `<div class="rkmut">${esc(t('netErr'))}</div>`
      : LOBBY.length ? LOBBY.map(x => `<div class="rklob"><div><b>${esc(t('tableOf', x.n))}</b><small>${esc(t('people', x.c || 1))} · ${esc(t('hand', x.h || 1))}</small></div><button data-a="watchT" data-t="${esc(x.id)}">${esc(t('watch'))}</button></div>`).join('') : `<div class="rkmut">${esc(t('none'))}</div>`;
    return `${head('')}<div class="rksheet"><h2>${esc(t('adm'))} <button class="rkmini2" data-a="adm">${esc(t('refresh'))}</button></h2>${boxes}
      <div class="rkmrow"><button class="rfbig" data-a="adminL"><b>${esc(t('admPl'))}</b></button><button class="rfbig" data-a="msgAll"><b>${esc(t('msgAll'))}</b></button></div>
      <h2>${esc(t('admLast'))} <small class="rkmut">${esc(t('msgTap'))}</small></h2>${last}<h2>🌐 ${esc(t('admTb'))}</h2>${tbs}
      <div class="rkgo"><button data-a="rank">${esc(t('ranking'))}</button><button class="ok" data-a="admBack">${esc(t('back'))}</button></div></div>`;
  }
  // my presence: where I am (s 1 playing, 2 watching, 3 robots on this phone, 0 looking at the tables) and whose table
  function pres() {
    if (!NET() || !root || root.hidden) return;
    try { if (BP() && !ADMIN) { const was = BP().supNew; BP().supCheck().then(() => { if (BP().supNew !== was) draw(); }).catch(() => {}); } } catch (e) {}
    const tn = ON ? String(tName() || '').slice(0, 40) : '';
    const s = ON ? (ME >= 0 ? 1 : 2) : screen === 'start' ? 0 : 3;
    NET().ready().then(() => NET().put('rk/on/' + NET().uid(), { n: myNet(), at: { '.sv': 'timestamp' }, s, t: ON ? ON.tid : '', tn })).catch(() => {});
  }
  function presOff() { clearInterval(presT); presT = null; clearInterval(lcT); lcT = null; try { if (NET() && NET().uid()) NET().del('rk/on/' + NET().uid()).catch(() => {}); } catch (e) {} }
  function onlHtml() {
    if (ONL == null || ONL === 'err') return '';
    const uid = NET().uid(), txt = x => x.s === 1 ? t('stPlay', x.tn || '?') : x.s === 2 ? t('stWatch', x.tn || '?') : x.s === 3 ? t('stRob') : t('stLobby');
    const rows = ONL.map(x => { const mine = x.k === uid, other = x.t && !(ON && ON.tid === x.t) && !mine;
      return `<div class="rklob rkon${mine ? ' me' : ''}"><span class="av">👤</span><div><b>${esc(x.n)}${mine ? ' <i>' + esc(t('youT')) + '</i>' : ''}</b><small>${esc(txt(x))}</small></div>${other ? `<button data-a="watchT" data-t="${esc(x.t)}">${esc(t('watch'))}</button>` : ''}</div>`; }).join('');
    return `<h2>${esc(t('onlN', ONL.length))}</h2>${rows}${ONL.length <= 1 ? `<div class="rkmut">${esc(t('noOne'))}</div>` : ''}`;
  }
  function toStart() { screen = 'start'; draw(); loadLobby(); pres(); }   // the open tables (from the menu)
  const hasOff = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };
  function playOffline() { screen = 'game'; ON = null; ME = 0; G = load() || newOff(); if (!G.id) G.id = gid7(); view = 'table'; msg = ''; draw(); tick(); }

  /* ---------- offline: the robots choose and play on this phone; the trick stays a moment on the table ---------- */
  function tick() {
    clearTimeout(timer); timer = null;
    if (!G || root.hidden) return;
    if (ON) return onTick();
    if (G.phase === 'choose') {
      const p = RK.chooserOf(G.n);
      if (p !== 0) timer = setTimeout(() => { const g = RK.botChoose(G, p); RK.choose(G, g); msg = t('chosen', nm(p), gName(g)); save(); draw(); tick(); }, 900);
      return;
    }
    if (G.phase !== 'play') return;
    if (G.trick.length === 4) { timer = setTimeout(() => { RK.collect(G); hintCard = null; save(); draw(); tick(); }, 1100); return; }
    if (G.turn !== 0) timer = setTimeout(() => { if (RK.play(G, G.turn, RK.botPlay(G, G.turn)) === 'trick') G.turn = -1; save(); draw(); tick(); }, 300);
  }
  function playMine(c) {
    if (!G || G.phase !== 'play' || ME < 0 || G.turn !== ME || G.trick.length >= 4 || (ON && Date.now() < ON.showUntil)) return;
    if (!RK.legal(G, ME).includes(c)) {
      const g = G.g;
      msg = !G.trick.length ? (g.k === 'koz' ? t('mustKoz') : t('mustHeart')) : (g.k === 'rifki' && G.hands[ME].includes(RK.HK) ? t('rkForce') : g.k === 'koz' ? t('mustUp') : '');
      draw(); return;
    }
    msg = ''; hintCard = null; peek = 0;
    if (ON) return send({ p: ME, c });
    if (RK.play(G, 0, c) === 'trick') G.turn = -1;
    save(); draw(); tick();
  }

  /* ---------- online: the table lives in the database as its moves, written once each (by index), and every phone
     replays them from the game's seed. The players' own phones write their moves; the robots' moves are written by the
     first player at the table who is there (any player's phone, if nothing has moved for a few seconds). ---------- */
  function seeded(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
  const handRnd = (seed, n) => seeded((seed | 0) * 31 + n * 1000003);
  const listOf = o => { if (!o) return []; if (Array.isArray(o)) return o; const ks = Object.keys(o).map(Number).filter(n => n >= 0).sort((a, b) => a - b); const a = []; ks.forEach(k => { a[k] = o[k]; }); return a; };
  function replay(seed, moves) {
    const g = RK.newGame(handRnd(seed, 1)); let last = '';
    for (const m of moves) {
      last = '';
      if (!m) continue;
      try {
        if (m.x) { if (g.phase === 'handEnd') { RK.nextHand(g, handRnd(seed, g.n + 1)); last = 'next'; } continue; }
        if (m.g) { if (g.phase === 'choose' && RK.chooserOf(g.n) === m.p && RK.options(g, m.p, true).some(o => o.k === m.g.k && (o.k !== 'koz' || o.s === m.g.s))) RK.choose(g, m.g.k === 'koz' ? { k: 'koz', s: m.g.s } : { k: m.g.k }); last = 'g'; continue; }
        if (m.c != null && g.phase === 'play' && g.turn === m.p && RK.legal(g, m.p).includes(m.c) && RK.play(g, m.p, m.c) === 'trick') { RK.collect(g); last = 'trick'; }
      } catch (e) {}
    }
    return { g, last };
  }
  const tp = () => 'rk/t/' + ON.tid;
  function onData(tree) {
    if (!ON) return;
    const ck = Object.keys((ON.tree && ON.tree.c) || {}).sort().pop() || '';
    ON.tree = tree || {};
    if (!tree || !tree.info) { ON.err = t('gone'); draw(); return; }
    const ck2 = Object.keys(tree.c || {}).sort().pop() || '';
    if (ck2 !== ck) { chatLater(); if (chatOpen) chatSeen = Date.now(); }
    const gm = tree.game || {};
    const moves = listOf(tree.m && gm.id ? tree.m[gm.id] : null);
    const changed = gm.id !== ON.gid || moves.length !== ON.n;
    if (gm.id !== ON.gid) { ON.gid = gm.id; ON.n = -1; }
    if (changed) {
      const r = replay(gm.seed, moves);
      if (ON.n >= 0 && moves.length > ON.n && r.last === 'trick') ON.showUntil = Date.now() + 1300;
      ON.n = moves.length; G = r.g; ON.lastChange = Date.now(); hintCard = null;
      if (r.last === 'g' && G.g) msg = t('chosen', nm(RK.chooserOf(G.n)), gName(G.g)); else if (r.last) msg = '';
    }
    // my seat (a phone that comes back sits where it sat)
    const uid = NET().uid(), seats = tree.seats || {};
    const mine = [0, 1, 2, 3].find(p => seats[p] && seats[p].k === uid);
    ME = mine == null ? -1 : mine;
    if (mine == null && G && !ON.wantSit && !ON.wait && !ON.reclaim && ON.tid === myT() && oldSeat(true) != null) { ON.reclaim = 1; trySit(); }
    // my request to sit: answered?
    const rq = (tree.req || {})[uid];
    if (ON.wait === 'ok' && rq && rq.ok) { ON.wait = null; claimSeat(false).then(() => NET().del(tp() + '/req/' + uid).catch(() => {})); }
    else if (ON.wait === 'ok' && !rq) { ON.wait = 'no'; }
    if (ON.wantSit && G) { ON.wantSit = false; trySit(); }
    draw(); tick();
  }
  async function openTable(tid, sit) {
    if (ON) leaveTable();
    screen = 'game'; G = null; ME = -1; view = 'table'; msg = '';
    ON = { tid, tree: null, gid: null, n: -1, showUntil: 0, lastChange: Date.now(), wantSit: !!sit, sent: {} , wait: null, err: '' };
    draw();
    try { await NET().ready(); await NET().syncClock('rk/clk/' + NET().uid()); }
    catch (e) { if (ON) { ON.err = t('netErr'); draw(); } return; }
    if (!ON || ON.tid !== tid) return;
    ON.stop = NET().listen(tp(), onData);
    ON.beat = setInterval(beat, 15000);
    setTimeout(pres, 2500);
  }
  async function createTable() {
    screen = 'game'; G = null; ME = -1; view = 'table'; msg = t('connecting'); draw();
    {
      const uid = NET().uid();
      const tid = Math.random().toString(36).slice(2, 10), nmMe = myNet();
      const sv = { '.sv': 'timestamp' };
      await NET().put('rk/t/' + tid + '/info', { by: uid, n: nmMe, at: sv });
      await NET().put('rk/t/' + tid + '/seats/0', { k: uid, n: nmMe, hb: sv });
      await NET().put('rk/t/' + tid + '/game', { id: Math.random().toString(36).slice(2, 9), seed: Math.floor(Math.random() * 2e9), at: sv });
      await NET().put('rk/idx/' + tid, { n: nmMe, c: 1, h: 1, at: sv });
      myT(tid); msg = ''; openTable(tid, false);
    }
  }
  function leaveTable() {
    if (!ON) return;
    const o = ON; ON = null; chatOpen = false; clearTimeout(timer); timer = null;
    if (o.stop) o.stop(); if (o.beat) clearInterval(o.beat);
    const uid = NET().uid();
    if (ME >= 0 && o.tree && o.tree.seats && o.tree.seats[ME] && o.tree.seats[ME].k === uid) NET().put('rk/t/' + o.tid + '/seats/' + ME + '/hb', 0).catch(() => {});
    if (o.wait) NET().del('rk/t/' + o.tid + '/req/' + uid).catch(() => {});
    ME = 0; G = null;
  }
  function beat() {
    if (!ON || ME < 0) return;
    NET().put(tp() + '/seats/' + ME + '/hb', { '.sv': 'timestamp' }).catch(() => {});
    // the first player at the table keeps the open tables' list up to date
    if (runnerSeat() === ME && ON.tree && ON.tree.info) NET().put('rk/idx/' + ON.tid, { n: String(tName() || myNet() || '').slice(0, 40), c: [0, 1, 2, 3].filter(present).length, h: G ? G.n : 1, at: { '.sv': 'timestamp' } }).catch(() => {});
  }
  const runnerSeat = () => [0, 1, 2, 3].find(p => isHuman(p));
  async function send(mv) {
    if (!ON || !ON.gid) return;
    const i = ON.n; if (ON.sent[ON.gid + ':' + i]) return;
    ON.sent[ON.gid + ':' + i] = 1;
    try { await NET().put(tp() + '/m/' + ON.gid + '/' + i, mv); } catch (e) { /* someone wrote this move first: the listener brings it */ }
  }
  function onTick() {
    if (!ON || !G) return;
    const now = Date.now(), wait = ms => { clearTimeout(timer); timer = setTimeout(tick, Math.max(200, ms)); };
    if (now < ON.showUntil) { draw(); return wait(ON.showUntil - now + 30); }
    if (ME < 0) return wait(1500);
    const quiet = now - ON.lastChange, mine = runnerSeat() === ME || quiet > 6000;
    let mv = null;
    // a robot's turn: let the last card be seen a moment, then think (the thinking itself takes up to a third of a second)
    const botTurn = mine && ((G.phase === 'choose' && !isHuman(RK.chooserOf(G.n))) || (G.phase === 'play' && G.turn >= 0 && !isHuman(G.turn)));
    if (botTurn && quiet < 350) return wait(350 - quiet);
    if (G.phase === 'choose') { const p = RK.chooserOf(G.n); if (!isHuman(p) && mine) mv = { p, g: RK.botChoose(G, p) }; }
    else if (G.phase === 'play') { const p = G.turn; if (p >= 0 && !isHuman(p) && mine) mv = { p, c: RK.botPlay(G, p) }; }
    else if (G.phase === 'handEnd' && mine && quiet > 8000) mv = { p: ME, x: 1 };
    if (mv) { if (mv.x && quiet < 700) return wait(700 - quiet); send(mv); }
    wait(1000);
  }
  async function claimSeat(restart, want) {
    if (!ON) return;
    myT(ON.tid);
    const uid = NET().uid(), seats = (ON.tree && ON.tree.seats) || {};
    const free = [0, 1, 2, 3].filter(p => !seats[p] || !present(p));
    const p = want != null ? want : free.find(q => !seats[q]) != null ? free.find(q => !seats[q]) : free[0];
    if (p == null) { msg = t('full'); draw(); return; }
    try {
      await NET().put(tp() + '/seats/' + p, { k: uid, n: myNet(), hb: { '.sv': 'timestamp' } });
      ME = p;
      if (restart) await newGameOnline();
      if (!ON.beat) ON.beat = setInterval(beat, 15000);
    } catch (e) { msg = t('netErr'); draw(); }
  }
  // a seat with my name whose heart has stopped: mine before this phone got a new sign-in (another browser, a lost sign-in)
  function oldSeat(any) {
    if (!ON || !ON.tree || !me) return null;
    const seats = ON.tree.seats || {}, n = myNet().trim().toLowerCase(), uid = NET().uid();
    const p = [0, 1, 2, 3].find(q => seats[q] && seats[q].k && seats[q].k !== uid && String(seats[q].n || '').trim().toLowerCase() === n && (any || !present(q)));
    return p == null ? null : p;
  }
  async function newGameOnline() {
    if (!ON) return;
    try { const old = ON.gid; await NET().put(tp() + '/game', { id: Math.random().toString(36).slice(2, 9), seed: Math.floor(Math.random() * 2e9), at: { '.sv': 'timestamp' } }); if (old) NET().del(tp() + '/m/' + old).catch(() => {}); } catch (e) {}
  }
  // sitting down at a table: the user's rule — alone with robots (or the game over): a new game starts at once;
  // two or more players there: they are asked first (one Yes is enough), else the newcomer watches until the game is over
  function trySit() {
    if (!ON || !ON.tree) return;
    const uid = NET().uid(), seats = ON.tree.seats || {};
    if ([0, 1, 2, 3].some(p => seats[p] && seats[p].k === uid)) return;
    // my own seat under my name, from before this phone's sign-in changed (the user: "it keeps throwing me out and the game
    // starts again"): sit there again, the game goes on
    const back = oldSeat(true);
    if (back != null) {
      if (!present(back)) { claimSeat(false, back); return; }
      // still beating (the old sign-in left a moment ago): the seat frees itself within a minute; then sit there again
      msg = t('connecting'); draw(); clearTimeout(ON.backT); ON.backT = setTimeout(() => { if (ON) trySit(); }, 5000); return;
    }
    const others = [0, 1, 2, 3].filter(p => present(p) && !(seats[p] && seats[p].k === uid)).length;
    if (others >= 4) { msg = t('full'); draw(); return; }
    if (others <= 1 || (G && G.phase === 'over')) { claimSeat(true); return; }
    ON.wait = 'ok';
    NET().put(tp() + '/req/' + uid, { n: myNet(), at: { '.sv': 'timestamp' } }).catch(() => { ON && (ON.wait = null); });
    draw();
  }
  async function answerReq(uid, yes) {
    if (!ON) return;
    try { if (yes) { await newGameOnline(); await NET().put(tp() + '/req/' + uid + '/ok', true); } else await NET().del(tp() + '/req/' + uid); } catch (e) {}
  }
  async function loadLobby() {
    LOBBY = null;
    try { await NET().ready(); await NET().syncClock('rk/clk/' + NET().uid()); const v = await NET().get('rk/idx'); const now = NET().serverNow();
      let L = Object.entries(v || {}).filter(([, x]) => x && now - x.at < 120000).map(([id, x]) => ({ id, ...x }));
      // the table's name and players from who sits there now (the user: "Umut closed his table" but a phone with an old version still wrote his name)
      await Promise.all(L.map(async x => { const st = await NET().get('rk/t/' + x.id + '/seats').catch(() => undefined); if (st === undefined) return;
        const here = Object.values(st || {}).filter(q => q && q.k && now - (q.hb || 0) < STALE);
        x.c = here.length; if (here.length) x.n = here[0].n; }));
      LOBBY = L.filter(x => x.c !== 0).sort((a, b) => b.at - a.at).filter((x, i, a) => !x.n || a.findIndex(y => y.n === x.n) === i);
      const tn = Object.fromEntries(LOBBY.map(x => [x.id, x.n]));
      const o = await NET().get('rk/on').catch(() => null), uid = NET().uid();
      // one line a name (the user saw himself twice: another phone or an old sign-in of his); mine first
      ONL = Object.entries(o || {}).filter(([, x]) => x && typeof x === 'object' && now - x.at < 75000).map(([k, x]) => ({ k, ...x, tn: (x.t && tn[x.t]) || x.tn }))
        .sort((a, b) => (b.k === uid) - (a.k === uid) || b.at - a.at).filter((x, i, a) => a.findIndex(y => y.n === x.n) === i)
        .sort((a, b) => (b.k === uid) - (a.k === uid) || String(a.n).localeCompare(String(b.n)));
    } catch (e) { LOBBY = 'err'; }
    if (screen === 'start' || view === 'adm') draw();
  }
  function invite() {
    if (!ON) return;
    const link = location.origin + location.pathname.replace(/[^/]*$/, '') + '?rk=' + ON.tid, txt = t('inviteTxt') + ' ♛ ' + link;
    if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  }

  /* ---------- drawing ---------- */
  function cardHtml(c, extra, attrs) { return `<div class="rfc s${suit(c)}${extra || ''}" ${attrs || ''}>${RK.RK_[rank(c)]}<small>${SU[suit(c)]}</small><i>${SU[suit(c)]}</i></div>`; }
  // the PC (the user: bigger there): a wide screen gets a wider table, bigger cards and letters (css: #rkView.wide)
  const wide = () => innerWidth >= 900 && innerHeight >= 780;
  const mid = () => !wide() && innerWidth >= 900;   // a wide but low window (a laptop): bigger hand, a little wider
  // a hand as in BridgePlay: large cards close together, each one's corner showing (rank over suit), the last one whole
  function handCards(hand, extra, play, pad) {
    const W = wide(), M = mid(), CW = W ? 104 : M ? 72 : 60, room = Math.min(innerWidth, W ? 1240 : M ? 900 : 640) - (W ? 40 : 20) - (pad || 0) - CW;
    const step = Math.min(W ? 80 : M ? 54 : 44, Math.floor(room / Math.max(1, hand.length - 1)));
    return hand.map((c, i) => cardHtml(c, (extra ? extra(c) : '') + (i === hand.length - 1 ? ' last' : ''), `${play ? `data-c="${c}" ` : ''}style="margin-left:${i ? step - CW : 0}px;z-index:${i}"`)).join('');
  }
  const backs = n => `<div class="rkbacks">${'<span></span>'.repeat(n)}</div>`;
  // online: someone asks to sit down (shown to the players at the table on every screen)
  function askHtml2() {
    const reqs = ON && ME >= 0 && screen === 'game' ? Object.entries((ON.tree && ON.tree.req) || {}).filter(([, r]) => r && !r.ok) : [];
    return reqs.length ? `<div class="rkask">${esc(t('ask', reqs[0][1].n))}<div><button class="ok" data-a="reqYes" data-r="${esc(reqs[0][0])}">${esc(t('yes'))}</button><button class="no" data-a="reqNo" data-r="${esc(reqs[0][0])}">${esc(t('no'))}</button></div></div>` : '';
  }
  function head(sub) {
    return `<div class="rktop"><span class="rklogo">♛ ${esc(t('title'))}</span>${sub ? `<span class="rkchip">${esc(sub)}</span>` : ''}${ADMIN ? `<button class="rkadm" data-a="adm">👑</button>` : ''}${screen === 'start' ? '' : `<button class="rkhome" data-a="rkhome"><i>🏠</i>${esc(t('home'))}</button>`}<button class="rkexit" data-a="home">${esc(t('exit'))}</button></div>${askHtml2()}`;
  }
  function takenTxt(p) {
    const k = G.g.k;
    if (k === 'el' || k === 'koz' || k === 'son2') return G.tw[p] ? t('took', t('tricks', G.tw[p])) : '';
    const n = G.won[p].filter(c => RK.cardPen(k, c)).length;
    return n ? t('took', n + ' ' + t('it')[k]) : '';
  }
  // the cards that cost in this game, at the top (the user: "which queen has come out"): taken ones dark with who took them
  function pensHtml() {
    const g = G.g; if (!g || G.phase !== 'play' && G.phase !== 'handEnd') return '';
    const L = [...Array(52).keys()].filter(c => RK.cardPen(g.k, c));
    if (!L.length) return '';
    const big = L.length <= 8;
    const who = c => [0, 1, 2, 3].find(p => G.won[p].includes(c));
    const out = L.filter(c => who(c) != null).length;
    return `<div class="rkpens${big ? '' : ' many'}">${L.map(c => { const w = who(c);
      return `<span class="rkpc s${suit(c)}${w != null ? ' gone' : ''}"><b>${RK.RK_[rank(c)]}${SU[suit(c)]}</b>${big ? `<small>${w != null ? esc(nm(w)) : '&nbsp;'}</small>` : ''}</span>`; }).join('')}<em>${out}/${L.length}</em></div>`;
  }
  function startHtml() {
    const rows = LOBBY == null ? `<div class="rkmut">${esc(t('connecting'))}</div>` : LOBBY === 'err' ? `<div class="rkmut">${esc(t('netErr'))}</div>`
      : LOBBY.length ? LOBBY.map(x => `<div class="rklob"><div><b>${esc(t('tableOf', x.n))}</b><small>${esc(t('people', x.c || 1))} · ${esc(t('hand', x.h || 1))}</small></div>${x.id === myT() ? `<button class="ok" data-a="mine">${esc(t('backT'))}</button>` : `<button class="ok" data-a="join" data-t="${esc(x.id)}">${esc(t('sit'))}</button><button data-a="watchT" data-t="${esc(x.id)}">${esc(t('watch'))}</button>`}</div>`).join('')
      : `<div class="rkmut">${esc(t('none'))}</div>`;
    return `${head('')}<div class="rksheet rkstart">${onlHtml()}<div class="rklcslot"></div><h2>🌐 ${esc(t('tables'))} <button class="rkmini2" data-a="refresh">${esc(t('refresh'))}</button></h2>${rows}
      ${CLOSEASK ? `<div class="rkask2"><b>${esc(t('closeAsk'))}</b><div class="rkgo"><button data-a="closeNo">${esc(t('no'))}</button><button class="no" data-a="closeYes">${esc(t('yes'))}</button></div></div>`
        : (ON && ME >= 0) || myT() ? `<button class="rkclose" data-a="closeT">${esc(t('closeT'))}</button>` : ''}
      <div class="rkgo">${ON && ME < 0 && ON.tid !== myT() ? `<button data-a="watchBack">${esc(t('watchBack'))}</button>` : ''}${myT() || (ON && ME >= 0) ? `<button data-a="mine">${esc(t('backT'))}</button>` : ''}<button class="ok" data-a="newT">${esc(t('newT'))}</button></div></div>`;
  }
  // a card drawn by BridgePlay itself (the same cards as at the bridge table); Rıfkı: 0 ♠ 1 ♥ 2 ♦ 3 ♣, BridgePlay: 0 ♣ 1 ♦ 2 ♥ 3 ♠
  const bpCard = (c, cls, attrs) => window.cardHtml((3 - suit(c)) * 13 + rank(c), cls || '').replace(/ data-c="\d+"/, ' ' + (attrs || ''));
  const DIRS = () => { const S = typeof SEAT !== 'undefined' ? SEAT : ['N', 'E', 'S', 'W']; return [S[2], S[3], S[0], S[1]]; };   // bottom, left, top, right
  const DOCK = () => innerWidth >= 1100;
  // the table as BridgePlay's (the user: "birebir Bridge gibi"): the boxes at the top, the felt with the name plates,
  // the hand in a fan at the bottom; on a PC the panel on the right holds the game, the cards that cost and the scores
  function tableHtml() {
    const tot = RK.totals(G), cur = G.phase === 'play' || G.phase === 'handEnd' ? RK.handPts(G) : [0, 0, 0, 0];
    const g = G.g, ch = RK.chooserOf(G.n), b = base();
    const sv = v => `<span class="sv${v > 0 ? ' pos' : v < 0 ? ' neg' : ''}">${sgn(v)}</span>`;
    const rel = p => (p - b + 4) % 4;
    const lbl = p => `<span class="lbl${G.phase === 'play' && G.turn === p && G.trick.length < 4 ? ' turn' : ''}"><span>${esc(DIRS()[rel(p)])}</span> ${isHuman(p) ? '' : av(p) + ' '}${esc(nm(p))} <span class="tag">${sgn(tot[p])}</span>${cur[p] ? ` <span class="tag rkcur ${cls(cur[p])}">${sgn(cur[p])}</span>` : ''}</span>`;
    const showLast = ON && Date.now() < ON.showUntil && !G.trick.length && G.last;
    const peeking = Date.now() < peek && G.last && G.phase === 'play';
    const tr = showLast || peeking ? G.last.cards : G.trick;
    const w = showLast || peeking ? G.last.w : -1;
    const trick = `<div class="trick${peeking ? ' lasttrick' : ''}">${tr.map(x => bpCard(x.c, 'tc p' + rel(x.p) + (x.p === w ? ' win' : ''))).join('')}</div>`;
    const myTurn = ME >= 0 && G.phase === 'play' && G.turn === ME && G.trick.length < 4 && !showLast;
    const legal = myTurn ? RK.legal(G, ME) : [];
    // the box with the game, like BridgePlay's contract box: the game, then who chose it and how many of its cards are out
    const L = g ? [...Array(52).keys()].filter(c => RK.cardPen(g.k, c)) : [];
    const outN = L.filter(c => [0, 1, 2, 3].some(p => G.won[p].includes(c))).length;
    const gTxt = g ? (g.k === 'koz' ? `<span class="rkks s${g.s}">${SU[g.s]}</span> ${esc(t('koz'))}: ${esc(t('sn')[g.s])}` : `${ICON[g.k]} ${esc(gName(g))}`) : '⏳';
    const cell = (l, v, i, d) => `<span class="cc${d ? ' dec' : ''}"><span class="sl">${l}</span><b>${v}</b>${i ? `<i>${i}</i>` : ''}</span>`;
    const conBox = `<button class="box sbox cbox" data-a="table"><small>${esc(t('game'))}</small><span class="cct">${gTxt}</span><span class="ccs">${cell(esc(t('chooser')), esc(String(nm(ch)).slice(0, 9)))}${L.length ? cell(esc(t('outK')), outN, '/ ' + L.length, 1) : g && (g.k === 'el' || g.k === 'koz' || g.k === 'son2') ? cell(esc(t('trk')), 13 - G.hands[b].length, '/ 13', 1) : ''}</span></button>`;
    const order = [0, 1, 2, 3].slice().sort((x, y) => tot[y] - tot[x]);
    const myBox = ME >= 0 ? `<div class="box sbox"><small>${esc(t('youSc'))}</small><span class="srow"><span class="sl">${esc(t('total'))}</span>${sv(tot[ME])}</span><span class="srow"><span class="sl">${esc(t('thisH'))}</span>${sv(cur[ME])}</span><span class="sf">${esc(t('place', order.indexOf(ME) + 1))}</span></div>` : '';
    const unread = chatUnread();
    const canPeek = G.last && G.phase === 'play' && !showLast;
    const bar = `<div class="rkBar">
      <div class="vulbox rkel" title="${esc(t('hand', G.n))}">${G.n}<span class="rkof">/20</span></div>
      ${conBox}${myBox}
      <button class="btn hbtn rkHome" data-a="rkhome"><b aria-hidden="true">🏠</b><small>${esc(t('home'))}</small></button>
      <div class="spacer"></div>
      <div class="tools">
        <button class="btn new" data-a="table">${esc(t('table').replace(/^\S+\s/, ''))}</button>
        <button class="btn" data-a="peek"${canPeek ? '' : ' disabled'}>${esc(t('lastTk'))}</button>
        <button class="btn gold" data-a="hint"${myTurn ? '' : ' disabled'}>${esc(t('hint').replace(/^\S+\s/, ''))}</button>
        <button class="btn rkexitb" data-a="home">${esc(t('exit'))}</button>
        ${ON && !DOCK() ? `<button class="btn${unread ? ' gold' : ''}" data-a="chat">💬${unread ? `<span class="cbn">${unread > 9 ? '9+' : unread}</span>` : ''}</button>` : ''}
        ${ADMIN ? `<button class="btn" data-a="adm">👑</button>` : ''}
        <button class="btn" data-a="menu">☰</button>
      </div></div>`;
    const seat = p => `<div class="rkP${rel(p)}${rel(p) === 2 ? ' top' : ''}">${lbl(p)}<span class="backs">${'<i></i>'.repeat(Math.min(13, G.hands[p].length))}</span>${g && takenTxt(p) ? `<span class="rkgot">${esc(takenTxt(p))}</span>` : ''}</div>`;
    const bb = ON ? bubbles() : {};
    const bubs = Object.entries(bb).map(([w2, m]) => `<div class="rkbub b-${w2}${/^\p{Extended_Pictographic}+$/u.test(m.t.replace(/\s|️|‍/g, '')) ? ' big' : ''}">${w2 === 'x' ? `<small>${esc(String(m.n || '').slice(0, 20))}</small> ` : ''}${esc(m.t)}</div>`).join('');
    const kozW = g && g.k === 'koz' ? `<div class="rkkozw s${g.s}">${SU[g.s]}</div>` : '';
    const others = [1, 2, 3].map(i => seat((b + i) % 4)).join('');
    const choosing = G.phase === 'choose' && ME >= 0 && ch === ME;
    const center = choosing ? `<div class="rkC rkchp">${choosePanel()}</div>` : `<div class="rkC" data-a="peek">${kozW}${trick}${canPeek && !tr.length && !peeking ? `<div class="lasthint">${esc(t('tapLast'))}</div>` : ''}${peeking ? `<div class="lastlbl">${esc(t('peekW', nm(G.last.w)) + (G.last.pts ? ' · ' + sgn(G.last.pts) : ''))}</div>` : ''}</div>`;
    let st = msg;
    if (!st && G.phase === 'play') st = myTurn ? '' : G.turn >= 0 ? t('turnOf', nm(G.turn)) : '';
    if (!st && G.phase === 'choose') st = choosing ? '' : t('willChoose', nm(ch));
    const status = (myTurn || choosing) && !msg ? `<span class="yourturn">🟢 ${esc(choosing ? t('choose') : t('playCard'))}</span>` : esc(st);
    const watchBox = ON && ME < 0 ? `<div class="rkwatch">${ON.wait === 'ok' ? esc(t('waitOk')) : ON.wait === 'no' ? esc(t('refused')) : esc(t('watching'))}${ON.wait !== 'ok' && (ON.wait !== 'no' || G.phase === 'over') ? ` <button class="ok" data-a="sitHere">${esc(t('sit'))}</button>` : ''}</div>` : '';
    const hand = ME >= 0 ? `<div class="fan" data-max="78">${G.hands[ME].map(c => bpCard(c, (myTurn ? (legal.includes(c) ? 'play' : 'dim') : '') + (hintCard === c ? ' hint' : ''), `data-c="${c}"`)).join('')}</div>${lbl(ME)}` : watchBox + (ME < 0 ? lbl(b) : '');
    return `<div class="rkA${DOCK() ? ' dk' : ''}${choosing ? ' chs' : ''}">${bar}${askHtml2()}${DOCK() ? '' : pensHtml()}<div class="rkT${choosing ? ' rkcht' : ''}">${others}${center}${bubs}</div><div class="rkSt">${status}</div><div class="rkP0${myTurn || choosing ? ' turnme' : ''}">${hand}</div></div>`;
  }
  // the panel on the right on a PC (where BridgePlay has the lobby and the chat): the game, its cards, the scores, the chat
  function dockHtml() {
    const tot = RK.totals(G), cur = G.phase === 'play' || G.phase === 'handEnd' ? RK.handPts(G) : [0, 0, 0, 0];
    const g = G.g, ch = RK.chooserOf(G.n);
    const banner = g ? `<div class="rkgame${g.k === 'koz' ? ' koz' : ''}"><span class="gi${g.k === 'koz' ? ' s' + g.s : ''}">${g.k === 'koz' ? SU[g.s] : ICON[g.k]}</span><div><b>${g.k === 'koz' ? esc(t('koz')) + ': <span class="kzn">' + esc(t('sn')[g.s]) + '</span>' : esc(gName(g))}</b><br><small>${esc(t('chose', nm(ch)))} · ${esc(t('r')[g.k])}</small></div></div>`
      : `<div class="rkgame wait"><span class="gi">⏳</span><div><b>${esc(ch === ME ? t('choose') : t('willChoose', nm(ch)))}</b></div></div>`;
    const rows = [0, 1, 2, 3].map(p => (base() + p) % 4).map(p => `<tr class="${p === ME ? 'me' : ''}"><td>${isHuman(p) ? '👤' : av(p)} ${esc(nm(p))}</td><td class="${cls(tot[p])}">${sgn(tot[p])}</td><td class="${cls(cur[p])}">${cur[p] ? sgn(cur[p]) : ''}</td><td>${g ? esc(takenTxt(p).replace(/^[^:]*:\s*/, '')) : ''}</td></tr>`).join('');
    return `<div class="dhead"><b class="rkdt">♛ ${esc(t('title'))} · ${esc(t('hand', G.n))}</b></div>${banner}${pensHtml()}
      <table class="rkdsc"><thead><tr><th>${esc(t('scores'))}</th><th>${esc(t('total'))}</th><th>${esc(t('thisH'))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>
      <div class="rkdbtn"><button data-a="table">${esc(t('table'))}</button><button data-a="menu">☰</button></div>`;
  }
  // why the robots would choose this game (said to you when it is your choice)
  function whyTxt(g) {
    const h = G.hands[ME], w = t('why');
    if (g.k === 'koz') return w.koz.split('{0}').join(SU[g.s]);
    if (g.k === 'rifki') return h.includes(RK.HK) ? w.rifkiK : w.rifki;
    return w[g.k] || '';
  }
  // the robot's suggestion for my choice: worked out once a hand (it plays the hand out on many deals, so it may differ a little each time)
  let sugK = '', sugG = null;
  function mySug() { const k = (ON ? ON.gid : G.id) + ':' + G.n + ':' + ME; if (k !== sugK || !sugG) { sugK = k; sugG = RK.botChoose(G, ME); } return sugG; }
  // choosing the game, in the middle of the table (as BridgePlay's bidding box): the penalty games, the trumps, Start
  function choosePanel() {
    const o = RK.options(G, ME), best = mySug(), pk = G.pk[ME];
    const isBest = g => g.k === best.k && (g.k !== 'koz' || g.s === best.s);
    const sel = view.sel || null;
    const pens = RK.PEN.map(k => {
      const ok = o.some(x => x.k === k), left = 2 - G.used[k], on = sel && sel.k === k;
      return `<button class="rkopt${ok ? '' : ' off'}${isBest({ k }) ? ' sug' : ''}${on ? ' on' : ''}" data-g="${k}"${ok ? '' : ' disabled'}><i>${ICON[k]}</i><b>${esc(t('g')[k])}</b><span class="pts">${esc(t('r')[k])}</span><span class="left">${!ok && left && k === 'rifki' && RK.hkAlone(G) ? esc(t('hkAlone')) : left ? esc(t('left', left)) : esc(t('done'))}</span>${isBest({ k }) ? `<span class="tag">${esc(t('sug'))}</span>` : ''}</button>`;
    }).join('');
    const kozOk = pk.koz < 2;
    const kozs = [0, 1, 2, 3].map(s => { const on = sel && sel.k === 'koz' && sel.s === s, b = isBest({ k: 'koz', s }); return `<button class="rkkoz s${s}${on ? ' on' : ''}${b ? ' sug' : ''}" data-g="koz" data-s="${s}"${kozOk ? '' : ' disabled'}>${SU[s]}<small>${b ? esc(t('sug')) : esc(t('koz'))}</small></button>`; }).join('');
    const pick = sel || best;
    return `<div class="rksec">${esc(pk.ceza < 3 ? t('pens', 3 - pk.ceza) : t('pensNone'))}</div><div class="rkopts">${pens}</div>
      <div class="rksec">${esc(kozOk ? t('kozs', 2 - pk.koz) : t('kozNone'))}</div><div class="rkkozs${kozOk ? '' : ' off'}">${kozs}</div>
      <button class="btn new rkstartb" data-a="start">${esc(t('start', gName(pick)))}</button>`;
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
    const canNew = !ON || ME >= 0;
    return `${head(final ? t('over') : t('table'))}<div class="rksheet rkscore">${top}<div class="rktw"><table><tr><th>#</th><th class="g">${esc(t('game'))}</th>${N.map(n => `<th>${esc(n)}</th>`).join('')}</tr>${rows}${more}
      <tr class="tot"><td></td><td class="g">${esc(t('total'))}</td>${tot.map(v => `<td class="${cls(v)}">${sgn(v)}</td>`).join('')}</tr></table></div>
      ${final ? '' : `<div class="rksec">${esc(t('used'))}</div><div class="rkused"><b></b>${N.map(n => `<span>${esc(n)}</span>`).join('')}<b>${esc(t('koz'))}</b>${[0, 1, 2, 3].map(p => `<span>${used('koz', p)}</span>`).join('')}<b>${esc(t('cezalar'))}</b>${[0, 1, 2, 3].map(p => `<span>${used('ceza', p)}</span>`).join('')}</div><div class="rkmut">${esc(t('rot'))}</div>`}
      <div class="rkgo">${final ? `<button data-a="stats">${esc(t('myStats'))}</button><button data-a="${ON ? 'lobby' : 'retry'}">${esc(ON ? t('onl') : t('goOnline'))}</button>` : ''}${final ? (canNew ? `<button class="ok" data-a="new">${esc(t('newGame'))}</button>` : `<button class="ok" data-a="sitHere">${esc(t('sit'))}</button>`) : `<button class="ok" data-a="back">${esc(t('back'))}</button>`}</div></div>`;
  }
  function handEndHtml() {
    const h = G.hist[G.hist.length - 1], N = names(), tot = RK.totals(G);
    const rows = [0, 1, 2, 3].map(p => `<div class="rkhe${p === ME ? ' me' : ''}"><b>${esc(N[p])}</b><span class="${cls(h.pts[p])}">${sgn(h.pts[p])}</span><em class="${cls(tot[p])}">${esc(t('total'))} ${sgn(tot[p])}</em></div>`).join('');
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('handEnd', G.n))}</h2><div class="rkmut">${h.k === 'koz' ? '' : ICON[h.k] + ' '}${esc(gName({ k: h.k, s: h.s }))} · ${esc(t('chose', N[h.ch]))}</div>${rows}
      <div class="rkgo"><button data-a="table">${esc(t('table'))}</button>${!ON || ME >= 0 ? `<button class="ok" data-a="next">${esc(G.n >= 20 ? t('over') + ' ›' : t('next'))}</button>` : ''}</div></div>`;
  }
  function menuHtml() {
    const onl = ON ? `${ME >= 0 ? `<button class="rfbig on" data-a="invite"><b>${esc(t('invite'))}</b><small>${esc(t('openSub'))}</small></button>` : ''}<button class="rfbig" data-a="lobby"><b>${esc(t('onl'))}</b><small>🌐 ${esc(t('tables'))}</small></button>`
      : `<button class="rfbig on" data-a="retry"><b>${esc(t('goOnline'))}</b><small>${esc(t('openSub'))}</small></button>`;
    const st = `<div class="rkmrow"><button class="rfbig" data-a="stats"><b>${esc(t('myStats'))}</b></button><button class="rfbig" data-a="rank"><b>${esc(t('ranking'))}</b></button></div>${ADMIN ? `<button class="rfbig" data-a="adminL"><b>${esc(t('adminL'))}</b></button>` : ''}`;
    return `${head(t('hand', G.n))}<div class="rksheet">${onl}${st}${ON && ME >= 0 ? `<button class="rfbig no" data-a="closeT"><b>${esc(t('closeT'))}</b></button>` : ''}<button class="rfbig no" data-a="quit"><b>${esc(t('quit'))}</b></button><h2>${esc(t('rules'))}</h2><div class="rkrules">${t('rulesTxt')}</div>
      <div class="rkgo">${!ON ? `<button class="no" data-a="new">${esc(t('newGame'))}</button>` : ''}<button class="ok" data-a="back">${esc(t('back'))}</button></div></div>`;
  }
  function quitHtml() {
    return `${head(G ? t('hand', G.n) : '')}<div class="rksheet"><h2>${esc(t('quit'))}</h2><div class="rkmut" style="font-size:18px">${esc(t('quitAsk'))}</div><div class="rkgo"><button data-a="back">${esc(t('no'))}</button><button class="no" data-a="quitYes">${esc(t('yes'))}</button></div></div>`;
  }
  // leave for good (the user): my seat is freed (a robot plays it), the table forgotten on this phone, the robots' game deleted
  // a new table: my old one goes (the user: the same player had two open tables) — my seat is freed, and the table
  // leaves the list if no one else is at it
  async function dropMine() {
    const tid = myT(); if (!tid) return;
    try {
      const uid = NET().uid(), seats = (await NET().get('rk/t/' + tid + '/seats')) || {}, now = NET().serverNow();
      let others = 0;
      for (const [s, x] of Object.entries(seats)) {
        if (!x) continue;
        if (x.k === uid) await NET().del('rk/t/' + tid + '/seats/' + s).catch(() => {});
        else if (x.k && x.hb && now - x.hb < STALE) others++;
      }
      if (!others) await NET().del('rk/idx/' + tid).catch(() => {});
    } catch (e) {}
    myT('');
  }
  function quitAll() {
    if (ON) {
      const o = ON, uid = NET().uid(), seats = (o.tree && o.tree.seats) || {};
      const others = [0, 1, 2, 3].filter(p => p !== ME && present(p)).length;
      if (ME >= 0 && seats[ME] && seats[ME].k === uid) NET().del('rk/t/' + o.tid + '/seats/' + ME).catch(() => {});
      if (!others) NET().del('rk/idx/' + o.tid).catch(() => {});
      ME = -1; if (o.tree) o.tree.seats = {};
      ON = null; if (o.stop) o.stop(); if (o.beat) clearInterval(o.beat);
      if (o.wait) NET().del('rk/t/' + o.tid + '/req/' + uid).catch(() => {});
    }
    myT(''); try { localStorage.removeItem(KEY); } catch (e) {}
    presOff();
    G = null; view = 'table'; clearTimeout(timer); timer = null;
    if (root) root.hidden = true; document.body.classList.remove('rkopen');
    if (onClose) onClose();
  }
  function askHtml() {
    return `${head(t('hand', G.n))}<div class="rksheet"><h2>${esc(t('newAsk'))}</h2><div class="rkgo"><button class="no" data-a="back">${esc(t('no'))}</button><button class="ok" data-a="newyes">${esc(t('yes'))}</button></div></div>`;
  }
  function waitHtml() {
    return `${head('')}<div class="rksheet"><h2>♛ ${esc(t('online'))}</h2><div class="rkmut">${esc(ON && ON.err ? ON.err : msg || t('connecting'))}</div><div class="rkgo"><button class="ok" data-a="retry">${esc(t('refresh'))}</button></div></div>`;
  }
  /* ---------- chat at an online table: rk/t/<table>/c/<key> {u, n, s seat (−1 watching), t text, at}; the last 30 are kept.
     A message shows for a few seconds as a bubble at the sender's place on the table, and in the 💬 panel. ---------- */
  const EMO = ['👍', '😂', '😮', '😡', '😢', '👏', '🙏', '🔥', '😎', '🤔'];
  const BUB = 6000;
  function chatList() { const c = (ON && ON.tree && ON.tree.c) || {}; return Object.keys(c).sort().map(k => ({ k, ...c[k] })).filter(m => m && typeof m.t === 'string'); }
  const mAt = m => typeof m.at === 'number' ? m.at - (NET().serverNow() - Date.now()) : Date.now();   // its time on this phone's clock
  function chatUnread() { if (!ON || chatOpen || (root && root.querySelector('.rkD .rkchat'))) return 0; const u = NET().uid(); return chatList().filter(m => m.u !== u && mAt(m) > chatSeen).length; }
  function bubbles() {   // the latest message of each place, while it is new
    const now = Date.now(), out = {};
    for (const m of chatList()) { const a = mAt(m); if (now - a < BUB && now - a > -3000) out[m.s >= 0 ? pos(m.s) : 'x'] = m; }
    return out;
  }
  async function chatSend(txt) {
    txt = String(txt || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!txt || !ON) return;
    const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const m = { u: NET().uid(), n: ME >= 0 ? nm(ME) : myNet(), s: ME, t: txt, at: { '.sv': 'timestamp' } };
    ON.tree.c = { ...(ON.tree.c || {}), [key]: { ...m, at: NET().serverNow() } };   // shown at once; the listener brings the real one
    chatOpen = false; chatDraw(); draw(); chatLater();
    try {
      await NET().put(tp() + '/c/' + key, m);
      const ks = Object.keys((ON && ON.tree.c) || {}).sort();
      for (const k of ks.slice(0, Math.max(0, ks.length - 30))) NET().del(tp() + '/c/' + k).catch(() => {});
    } catch (e) {}
  }
  function chatLater() { clearTimeout(chatT); chatT = setTimeout(() => { if (root && !root.hidden && view === 'table') draw(); }, BUB + 100); }
  // the panel lives outside the page that is drawn again on every move (what you type stays)
  function chatDraw() {
    if (!root) return;
    let el = root.querySelector('.rkchat');
    const dc = root.querySelector('.rkD .rkdc'), inl = !!(dc && ON);   // a PC: the chat always open in the panel on the right
    if ((!chatOpen && !inl) || !ON) { if (el) el.remove(); return; }
    if (el && el.classList.contains('inl') !== inl) { el.remove(); el = null; }
    if (inl) chatSeen = Date.now();
    if (!el) {
      el = document.createElement('div'); el.className = 'rkchat' + (inl ? ' inl' : '');
      el.innerHTML = `<div class="rkchh"><b>${esc(t('chat'))}</b>${inl ? '' : '<button class="x" data-a="chatX">✕</button>'}</div><div class="rkchl"></div>
        <div class="rkemo">${EMO.map(e => `<button data-a="say" data-t="${e}">${e}</button>`).join('')}</div>
        <div class="rkphr">${t('phr').map(x => `<button data-a="say" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <form class="rkchf"><input maxlength="120" placeholder="${esc(t('say'))}" enterkeyhint="send"><button class="ok" type="submit">${esc(t('sendB'))}</button></form>`;
      el.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); const i = el.querySelector('input'); const v = i.value; i.value = ''; chatSend(v); });
      (inl ? dc : root).appendChild(el);
    }
    const u = NET().uid(), L = chatList().slice(-20), box = el.querySelector('.rkchl');
    box.innerHTML = L.length ? L.map(m => `<div class="rkcm${m.u === u ? ' me' : ''}"><small>${esc(String(m.n || '?').slice(0, 40))}</small><span>${esc(m.t)}</span></div>`).join('') : `<div class="rkmut">${esc(t('noMsg'))}</div>`;
    box.scrollTop = box.scrollHeight;
  }
  /* ---------- the chat of King's home page, before sitting at a table (the user): rk/lc/<key> {u, n, t, at}; the last 40 are kept ---------- */
  function lcList() { return Object.keys(LC || {}).sort().map(k => ({ k, ...LC[k] })).filter(m => m && typeof m.t === 'string'); }
  async function lcLoad() { try { const o = await NET().get('rk/lc'); LC = o || {}; lcDraw(); } catch (e) {} }
  async function lcSend(txt) {
    txt = String(txt || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!txt) return;
    const key = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const m = { u: NET().uid(), n: String(myNet() || '?').slice(0, 40), t: txt, at: { '.sv': 'timestamp' } };
    LC = { ...(LC || {}), [key]: { ...m, at: NET().serverNow() } }; lcDraw();
    try {
      await NET().ready(); await NET().put('rk/lc/' + key, m);
      const ks = Object.keys(LC || {}).sort();
      for (const k of ks.slice(0, Math.max(0, ks.length - 40))) NET().del('rk/lc/' + k).catch(() => {});
    } catch (e) {}
  }
  // kept between draws (what you type stays), put into the home page's slot
  function lcDraw() {
    const slot = root && root.querySelector('.rklcslot');
    if (!slot) return;
    if (!lcEl) {
      lcEl = document.createElement('div'); lcEl.className = 'rkchat inl lob';
      lcEl.innerHTML = `<div class="rkchh"><h2>${esc(t('lchat'))}</h2></div><div class="rkchl"></div>
        <div class="rkemo">${EMO.map(e => `<button data-a="lsay" data-t="${e}">${e}</button>`).join('')}</div>
        <div class="rkphr">${t('lphr').map(x => `<button data-a="lsay" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>
        <form class="rkchf"><input maxlength="120" placeholder="${esc(t('say'))}" enterkeyhint="send"><button class="ok" type="submit">${esc(t('sendB'))}</button></form>`;
      lcEl.querySelector('form').addEventListener('submit', ev => { ev.preventDefault(); const i = lcEl.querySelector('input'); const v = i.value; i.value = ''; lcSend(v); });
    }
    if (lcEl.parentNode !== slot) { const inp = lcEl.querySelector('input'), had = lcTyping; slot.appendChild(lcEl); if (had) { try { inp.focus({ preventScroll: true }); } catch (e) {} } }
    const u = NET().uid(), L = lcList().slice(-25), box = lcEl.querySelector('.rkchl'), end = box.scrollHeight - box.scrollTop - box.clientHeight < 30;
    const hm = m => { const d = new Date(mAt(m)); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    box.innerHTML = LC == null ? `<div class="rkmut">${esc(t('connecting'))}</div>` : L.length ? L.map(m => `<div class="rkcm${m.u === u ? ' me' : ''}"><small>${esc(String(m.n || '?').slice(0, 40))} <i>${hm(m)}</i></small><span>${esc(m.t)}</span></div>`).join('') : `<div class="rkmut">${esc(t('noMsg'))}</div>`;
    if (end || !box.dataset.n) box.scrollTop = box.scrollHeight;
    box.dataset.n = L.length;
  }
  function draw(force) {
    if (!root) return;
    if (!force && (view === 'msg' || view === 'msgAll') && document.activeElement && document.activeElement.id === 'rkMsgT') return;   // typing a message: not lost
    lcTyping = !!(lcEl && lcEl.contains(document.activeElement));   // keep the lobby chat's keyboard open across a redraw
    let h, isT = false;
    if (G && screen !== 'start') sTrack();
    if (view === 'msg' && MSG) h = msgHtml();
    else if (view === 'msgAll' && MSG) h = msgAllHtml();
    else if (view === 'adm') h = admHtml();
    else if (screen === 'start') h = startHtml();
    else if (view === 'stats') h = statsHtml();
    else if (view === 'rank') h = rankHtml();
    else if (view === 'adminL') h = adminHtml();
    else if (!G || (ON && ON.err)) h = waitHtml();
    else if (G.phase === 'over') h = scoreHtml(true);
    else if (view === 'score') h = scoreHtml(false);
    else if (view === 'menu') h = menuHtml();
    else if (view === 'ask') h = askHtml();
    else if (view === 'quit') h = quitHtml();
    else if (G.phase === 'handEnd' && !(ON && Date.now() < ON.showUntil)) h = handEndHtml();
    else { h = tableHtml(); isT = true; }
    root.classList.toggle('wide', wide()); root.classList.toggle('mid', mid());
    for (const k of ['classic', 'felt-blue', 'felt-wood', 'felt-dark', 'felt-red']) root.classList.toggle(k, document.body.classList.contains(k));   // BridgePlay's look (Settings)
    let scr = root.querySelector('.rkscr');
    if (!scr) { scr = document.createElement('div'); scr.className = 'rkscr'; root.prepend(scr); }
    scr.classList.toggle('bp', isT);
    scr.innerHTML = h;
    // a player: the admin wrote (BridgePlay ✉️) → a gold strip over every King screen
    let mb = root.querySelector('.rkmsgbar');
    if (msgNew() && view !== 'msg') { if (!mb) { mb = document.createElement('button'); mb.className = 'rkmsgbar'; mb.dataset.a = 'myMsg'; root.appendChild(mb); } mb.textContent = t('msgNew'); }
    else if (mb) mb.remove();
    // a PC: the panel on the right (kept between draws, so a message being typed stays)
    let dk = root.querySelector('aside.rkD');
    if (isT && DOCK()) {
      if (!dk) { dk = document.createElement('aside'); dk.className = 'rkD'; dk.innerHTML = '<div class="rkdi"></div><div class="rkdc"></div>'; root.appendChild(dk); }
      dk.querySelector('.rkdi').innerHTML = dockHtml();
    } else if (dk) { dk.remove(); dk = null; }
    root.classList.toggle('withdock', !!dk);
    if (chatOpen && view !== 'table') chatOpen = false;
    chatDraw();
    if (root.querySelector('.rklcslot')) { lcDraw(); if (LC == null) lcLoad(); }
    fitTrick();
  }
  // as BridgePlay does (layoutFans, fitTable): the hand's cards as big as fit the width and a part of the height, the trick's cards as fit the middle
  function fitTrick() {
    const el = root.querySelector('.rkP0 .fan');
    if (el && el.children.length) {
      const ST = typeof SET !== 'undefined' ? SET : {}, n = el.children.length, W = el.clientWidth, big = ST.big ? 1.3 : 1, max = 78;
      if (ST.style !== 'modern') {
        const hmax = innerHeight * (innerHeight < 450 ? 0.14 : innerHeight < 600 ? 0.155 : 0.2) * big / 1.25, side = (W - (n - 1)) / n;
        let cw = Math.max(20, Math.min(64 * big, side, hmax)), ov = 1;
        if (side < 44 && n > 1) { cw = Math.max(20, Math.min(64 * big, hmax, W / (1 + (n - 1) * 0.68))); ov = Math.min(1, (W - cw) / (n - 1) - cw); }
        el.classList.toggle('ovl', ov < 0); el.style.setProperty('--cw', cw + 'px'); el.style.setProperty('--ov', ov + 'px'); el.parentElement.style.setProperty('--fcw', cw + 'px');
      } else {
        const cw = Math.max(28, Math.min(max * big, W / (1 + (n - 1) * 0.44), innerHeight * 0.27 / 1.42)), step = n > 1 ? Math.min(cw * 1.04, (W - cw) / (n - 1)) : 0;
        el.style.setProperty('--cw', cw + 'px'); el.style.setProperty('--ov', (step - cw) + 'px'); el.parentElement.style.setProperty('--fcw', cw + 'px');
      }
    }
    const c = root.querySelector('.rkC');
    if (c && c.clientHeight) { const p0 = root.querySelector('.rkP0'), hand = p0 ? parseFloat(getComputedStyle(p0).getPropertyValue('--fcw')) || 64 : 64;
      c.style.setProperty('--tcw', Math.max(26, Math.min(hand >= 45 ? hand : 80, 80, (c.clientHeight - 12) / 3.05, (c.clientWidth - 8) / 2.65)).toFixed(1) + 'px'); }
  }
  function click(e) {
    const b = e.target.closest('button, .rfc[data-c], .card[data-c], .rkC[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a;
    if (b.dataset.c != null && (b.classList.contains('rfc') || b.classList.contains('card'))) return playMine(+b.dataset.c);
    if (b.dataset.g) { view = { sel: b.dataset.g === 'koz' ? { k: 'koz', s: +b.dataset.s } : { k: b.dataset.g } }; draw(); return; }
    if (a === 'msgTo') return msgOpen(b.dataset.n);
    if (a === 'myMsg') return msgOpen('');
    if (a === 'msgAll') { MSG = { all: true, back: view }; MSGD = ''; view = 'msgAll'; if (!Array.isArray(PL)) loadPlayers(); draw(); return; }
    if (a === 'msgSend') return msgSend();
    if (a === 'msgSendAll') return msgSendAll();
    if (a === 'msgBack') { const bk = MSG && MSG.back; MSG = null; msg = ''; view = bk === 'adm' || bk === 'adminL' ? bk : 'table'; if (view === 'table' && !ON && !G) screen = 'start'; draw(); return; }
    if (a === 'home') return close();
    if (a === 'rkhome') { view = 'table'; return toStart(); }
    // back to MY table (the user: after watching someone's table this took him to theirs): a watched table is left first
    if (a === 'mine' && ON && (ME >= 0 || ON.tid === myT())) { screen = 'game'; view = 'table'; draw(); pres(); return; }
    if (a === 'watchBack' && ON) { screen = 'game'; view = 'table'; draw(); pres(); return; }
    if (a === 'mine' && ON) { leaveTable(); G = null; ME = -1; }
    if (a === 'mine' && !myT()) { if (G && !ON) { screen = 'game'; view = 'table'; msg = ''; draw(); tick(); } else if (load()) playOffline(); else toStart(); return; }
    if (a === 'closeT') { CLOSEASK = true; if (screen !== 'start') { view = 'table'; toStart(); } else draw(); return; }
    if (a === 'closeNo') { CLOSEASK = false; draw(); return; }
    if (a === 'closeYes') {   // my table closes (the user): my seat is freed; with no one else there it leaves the list
      CLOSEASK = false; if (ON) leaveTable(); G = null; ME = -1;
      (async () => { await dropMine(); try { localStorage.removeItem(KEY); } catch (e) {} toStart(); })(); return; }
    if (a === 'newT') { if (ON) leaveTable(); screen = 'game'; G = null; ME = -1; view = 'table'; msg = t('connecting'); draw();
      (async () => { try { await NET().ready(); await NET().syncClock('rk/clk/' + NET().uid()); await dropMine(); await createTable(); } catch (e) { playOffline(); } })(); return; }
    if (a === 'retry' || a === 'mine') { view = 'table'; msg = ''; return autoOnline(); }
    if (a === 'lobby') { view = 'table'; return toStart(); }
    if (a === 'refresh') { LOBBY = null; draw(); return loadLobby(); }
    if (a === 'join') return openTable(b.dataset.t, true);
    if (a === 'watchT') return openTable(b.dataset.t, false);
    if (a === 'sitHere') { view = 'table'; if (ON) { ON.wait = null; trySit(); } return; }
    if (a === 'reqYes' || a === 'reqNo') return answerReq(b.dataset.r, a === 'reqYes');
    if (a === 'invite') { invite(); return; }
    if (a === 'table') { view = view === 'score' ? 'table' : 'score'; draw(); return; }
    if (a === 'back') { admBack = null; view = 'table'; draw(); return; }
    if (a === 'adm') { if (!['adm', 'adminL', 'rank', 'stats'].includes(view)) admBack = { screen, view }; view = 'adm'; LOBBY = null; loadPlayers(); loadLobby(); return; }
    if (a === 'admBack') { const b0 = admBack || { screen, view: 'table' }; admBack = null; screen = b0.screen; view = b0.view === 'adm' ? 'table' : b0.view; draw(); return; }
    if (a === 'chat') { chatOpen = !chatOpen; chatSeen = Date.now(); draw(); if (chatOpen) { const i = root.querySelector('.rkchat input'); if (i && innerWidth >= 900) i.focus(); } return; }
    if (a === 'chatX') { chatOpen = false; chatSeen = Date.now(); draw(); return; }
    if (a === 'say') { chatSend(b.dataset.t); return; }
    if (a === 'lsay') { lcSend(b.dataset.t); return; }
    if (a === 'peek') { clearTimeout(peekT); peek = Date.now() < peek ? 0 : Date.now() + 4000; if (peek) peekT = setTimeout(() => { peek = 0; if (view === 'table') draw(); }, 4050); draw(); return; }
    if (a === 'menu') { view = 'menu'; draw(); return; }
    if (a === 'stats') { view = 'stats'; draw(); return; }
    if (a === 'quit') { view = 'quit'; draw(); return; }
    if (a === 'quitYes') return quitAll();
    if (a === 'rank' || a === 'adminL') { view = a; loadPlayers(); return; }
    if (a === 'hint') { if (G && G.phase === 'play' && G.turn === ME) { hintCard = RK.botPlay(G, ME); msg = t('hintPlay', cTxt(hintCard)); draw(); } return; }
    if (a === 'start') {
      const g = (view && view.sel) || mySug();
      if (!RK.options(G, ME).some(x => x.k === g.k && (g.k !== 'koz' || x.s === g.s))) return;
      view = 'table'; msg = '';
      if (ON) { send({ p: ME, g: g.k === 'koz' ? { k: 'koz', s: g.s } : { k: g.k } }); draw(); return; }
      RK.choose(G, g); save(); draw(); tick(); return;
    }
    if (a === 'next') { view = 'table'; msg = ''; if (ON) { send({ p: ME, x: 1 }); return; } RK.nextHand(G, rnd); save(); draw(); tick(); return; }
    if (a === 'new') {
      if (ON) { view = 'table'; newGameOnline(); return; }
      if (G.phase === 'over') { G = newOff(); view = 'table'; save(); draw(); tick(); } else { view = 'ask'; draw(); } return;
    }
    if (a === 'newyes') { G = newOff(); view = 'table'; msg = ''; save(); draw(); tick(); return; }
  }
  // the keyboard opening on a phone/tablet resizes the window: no redraw while typing (it closed the keyboard; the user, tablet)
  window.addEventListener('resize', () => { if (!root || root.hidden) return; const f = document.activeElement; if (f && root.contains(f) && /^(INPUT|TEXTAREA)$/.test(f.tagName)) return; draw(); });
  window.RIFKI = { open, close, isOpen: () => !!root && !root.hidden };
  // for tests: the pure parts of the online table
  window.RIFKI._t = { replay, handRnd, listOf, st: () => ({ S, ME, on: !!ON, n: G && G.n, phase: G && G.phase, hist: G && G.hist.length, tot: G && RK.totals(G), names: G ? names() : null, gid: ON && ON.gid, moves: ON && ON.n, wait: ON && ON.wait, err: ON && ON.err, msg }) };
})();
