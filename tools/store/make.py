import csv, sys, io
src = sys.argv[1]; out = sys.argv[2]
T = {
'tr-tr': ("""BridgePlay telefon, tablet ve bilgisayar için ücretsiz briç. Reklam yok, abonelik yok.

• SENİN konvansiyon kartınla deklare eden üç robota karşı oyna: 2/1, SAYC, Acol, Precision, Polish Club, Svensk ve daha fazlası; açıp kapatabileceğin 48 konvansiyon.
• Her teklifin anlamı yazar: teklife dokun, ne demek olduğunu gör.
• Her elden sonra diğer masalara karşı IMP ve MP puanı, double dummy analizi.
• Konvansiyon çalış: Stayman, transfer, RKCB, Michaels… gerçekten çıktığı eller.
• Arkadaşlarınla online masalar, lobi ve sohbet, günün eli ve deklarasyon bulmacaları.
• Briç kulüpleri için ücretsiz turnuva programı: Howell, Mitchell, Barometre ve Swiss; skorlar oyuncuların telefonundan, anında sonuçlar, kulüp raytingi.
• İnternetsiz çalışır. 12 dil: Türkçe, İngilizce, Norveççe, İsveççe, Fince, Almanca, İspanyolca, Fransızca, İtalyanca, Lehçe, Rusça, Çince.""",
 ["Robotlar senin konvansiyon kartınla deklare eder","Arkadaşlarınla online masalar","Briç kulüpleri için ücretsiz turnuva programı","İnternetsiz çalışır, 12 dil"]),
'nb-no': ("""BridgePlay er gratis bridge for mobil, nettbrett og PC. Ingen reklame, ingen abonnement.

• Spill mot tre roboter som melder med DITT systemkort: 2/1, SAYC, Acol, Precision, Polish Club, Svensk og flere, med 48 konvensjoner du kan slå av og på.
• Hver melding forklares: trykk på en melding og se hva den betyr.
• Etter hvert spill: IMP og matchpoeng mot andre bord, og double dummy-analyse.
• Tren på en konvensjon: spill der Stayman, overføringer, RKCB, Michaels… virkelig dukker opp.
• Nettbord med venner, lobby og chat, dagens spill og meldingsoppgaver.
• Gratis turneringsprogram for bridgeklubber: Howell, Mitchell, Barometer og Monrad; resultater på spillernes mobiler, live resultatliste, klubbrating.
• Virker uten nett. 12 språk: norsk, engelsk, svensk, finsk, tyrkisk, tysk, spansk, fransk, italiensk, polsk, russisk, kinesisk.""",
 ["Robotene melder med ditt systemkort","Nettbord med venner","Gratis turneringsprogram for bridgeklubber","Virker uten nett, 12 språk"]),
'sv-se': ("""BridgePlay är gratis bridge för mobil, surfplatta och dator. Ingen reklam, ingen prenumeration.

• Spela mot tre robotar som budar med DITT systemkort: 2/1, SAYC, Acol, Precision, Polish Club, Svensk och fler, med 48 konventioner som du kan slå på och av.
• Varje bud förklaras: tryck på ett bud och se vad det betyder.
• Efter varje giv: IMP och matchpoäng mot andra bord, och double dummy-analys.
• Träna på en konvention: givar där Stayman, överföringar, RKCB, Michaels… verkligen dyker upp.
• Nätbord med vänner, lobby och chatt, dagens giv och budgivningsproblem.
• Gratis tävlingsprogram för bridgeklubbar: Howell, Mitchell, Barometer och Monrad; resultat på spelarnas mobiler, liveresultat, klubbranking.
• Fungerar utan nät. 12 språk: svenska, engelska, norska, finska, turkiska, tyska, spanska, franska, italienska, polska, ryska, kinesiska.""",
 ["Robotarna budar med ditt systemkort","Nätbord med vänner","Gratis tävlingsprogram för bridgeklubbar","Fungerar utan nät, 12 språk"]),
'fi-fi': ("""BridgePlay on ilmainen bridge puhelimelle, tabletille ja tietokoneelle. Ei mainoksia, ei tilausta.

• Pelaa kolmea robottia vastaan, jotka tarjoavat SINUN järjestelmäkorttisi mukaan: 2/1, SAYC, Acol, Precision, Polish Club, Svensk ja muita, 48 konventiota, jotka voit kytkeä päälle ja pois.
• Jokainen tarjous selitetään: napauta tarjousta ja näet, mitä se tarkoittaa.
• Jokaisen jaon jälkeen: IMP- ja matchpoint-pisteet muita pöytiä vastaan sekä double dummy -analyysi.
• Harjoittele konventiota: jakoja, joissa Stayman, siirrot, RKCB, Michaels… todella tulevat vastaan.
• Verkkopöydät ystävien kanssa, aula ja chat, päivän jako ja tarjoustehtävät.
• Ilmainen kilpailuohjelma bridgekerhoille: Howell, Mitchell, Barometer ja Swiss; tulokset pelaajien puhelimista, reaaliaikaiset tulokset, kerhon ranking.
• Toimii ilman verkkoa. 12 kieltä: suomi, englanti, ruotsi, norja, turkki, saksa, espanja, ranska, italia, puola, venäjä, kiina.""",
 ["Robotit tarjoavat sinun järjestelmäkorttisi mukaan","Verkkopöydät ystävien kanssa","Ilmainen kilpailuohjelma bridgekerhoille","Toimii ilman verkkoa, 12 kieltä"]),
'de-de': ("""BridgePlay ist kostenloses Bridge für Handy, Tablet und Computer. Keine Werbung, kein Abo.

• Spielen Sie gegen drei Roboter, die mit IHRER Konventionskarte reizen: 2/1, SAYC, Acol, Precision, Polish Club, Svensk und mehr, mit 48 Konventionen zum Ein- und Ausschalten.
• Jedes Gebot wird erklärt: Tippen Sie auf ein Gebot und sehen Sie, was es bedeutet.
• Nach jedem Board: IMP- und Matchpunkt-Wertung gegen andere Tische und eine Double-Dummy-Analyse.
• Üben Sie eine Konvention: Boards, in denen Stayman, Transfers, RKCB, Michaels… wirklich vorkommen.
• Online-Tische mit Freunden, Lobby und Chat, das Board des Tages und Reizaufgaben.
• Kostenlose Turniersoftware für Bridgeclubs: Howell, Mitchell, Barometer und Schweizer System; Ergebnisse auf den Handys der Spieler, Live-Ergebnisse, Club-Rangliste.
• Funktioniert offline. 12 Sprachen: Deutsch, Englisch, Norwegisch, Schwedisch, Finnisch, Türkisch, Spanisch, Französisch, Italienisch, Polnisch, Russisch, Chinesisch.""",
 ["Roboter reizen mit Ihrer Konventionskarte","Online-Tische mit Freunden","Kostenlose Turniersoftware für Bridgeclubs","Funktioniert offline, 12 Sprachen"]),
'es-es': ("""BridgePlay es bridge gratis para tu móvil, tableta y ordenador. Sin anuncios, sin suscripción.

• Juega contra tres robots que subastan con TU tarjeta de convenciones: 2/1, SAYC, Acol, Precision, Polish Club, Svensk y más, con 48 convenciones que puedes activar o desactivar.
• Cada voz se explica: toca una voz para ver qué significa.
• Después de cada mano: puntuación IMP y por matchpoints frente a otras mesas, y análisis double dummy.
• Practica una convención: manos en las que Stayman, transferencias, RKCB, Michaels… aparecen de verdad.
• Mesas online con amigos, sala y chat, la mano del día y problemas de subasta.
• Programa de torneos gratuito para clubes de bridge: Howell, Mitchell, Barómetro y Suizo; resultados desde los móviles de los jugadores, clasificación en directo, ranking del club.
• Funciona sin conexión. 12 idiomas: español, inglés, noruego, sueco, finés, turco, alemán, francés, italiano, polaco, ruso, chino.""",
 ["Los robots subastan con tu tarjeta de convenciones","Mesas online con amigos","Programa de torneos gratuito para clubes de bridge","Funciona sin conexión, 12 idiomas"]),
'fr-fr': ("""BridgePlay est un bridge gratuit pour votre téléphone, tablette et ordinateur. Sans publicité, sans abonnement.

• Jouez contre trois robots qui enchérissent avec VOTRE carte de conventions : 2/1, SAYC, Acol, Precision, Polish Club, Svensk et d'autres, avec 48 conventions à activer ou désactiver.
• Chaque enchère est expliquée : touchez une enchère pour voir ce qu'elle signifie.
• Après chaque donne : score en IMP et en points de match face aux autres tables, et analyse double mort.
• Entraînez-vous sur une convention : des donnes où Stayman, les transferts, RKCB, Michaels… apparaissent vraiment.
• Tables en ligne avec des amis, salon et chat, la donne du jour et des problèmes d'enchères.
• Logiciel de tournoi gratuit pour les clubs de bridge : Howell, Mitchell, Baromètre et Suisse ; résultats saisis sur les téléphones des joueurs, classement en direct, classement du club.
• Fonctionne hors ligne. 12 langues : français, anglais, norvégien, suédois, finnois, turc, allemand, espagnol, italien, polonais, russe, chinois.""",
 ["Les robots enchérissent avec votre carte de conventions","Tables en ligne avec des amis","Logiciel de tournoi gratuit pour les clubs de bridge","Fonctionne hors ligne, 12 langues"]),
'it-it': ("""BridgePlay è bridge gratuito per telefono, tablet e computer. Niente pubblicità, nessun abbonamento.

• Gioca contro tre robot che dichiarano con la TUA carta delle convenzioni: 2/1, SAYC, Acol, Precision, Polish Club, Svensk e altri, con 48 convenzioni da attivare o disattivare.
• Ogni dichiarazione è spiegata: tocca una dichiarazione per vedere cosa significa.
• Dopo ogni smazzata: punteggio IMP e matchpoint contro gli altri tavoli e analisi double dummy.
• Allenati su una convenzione: smazzate in cui Stayman, transfer, RKCB, Michaels… si presentano davvero.
• Tavoli online con amici, lobby e chat, la smazzata del giorno e problemi di licita.
• Software per tornei gratuito per i circoli di bridge: Howell, Mitchell, Barometro e Svizzero; risultati dai telefoni dei giocatori, classifica in diretta, ranking del circolo.
• Funziona offline. 12 lingue: italiano, inglese, norvegese, svedese, finlandese, turco, tedesco, spagnolo, francese, polacco, russo, cinese.""",
 ["I robot dichiarano con la tua carta delle convenzioni","Tavoli online con amici","Software per tornei gratuito per i circoli di bridge","Funziona offline, 12 lingue"]),
'pl-pl': ("""BridgePlay to darmowy brydż na telefon, tablet i komputer. Bez reklam, bez abonamentu.

• Graj przeciwko trzem robotom, które licytują według TWOJEJ karty konwencyjnej: 2/1, SAYC, Acol, Precision, Wspólny Język (Polish Club), Svensk i inne, z 48 konwencjami do włączenia lub wyłączenia.
• Każda odzywka jest objaśniona: dotknij odzywki, aby zobaczyć, co oznacza.
• Po każdym rozdaniu: wynik w IMP i w maksach na tle innych stołów oraz analiza w widne karty.
• Ćwicz konwencję: rozdania, w których naprawdę pojawiają się Stayman, transfery, RKCB, Michaels…
• Stoły online ze znajomymi, poczekalnia i czat, rozdanie dnia i problemy licytacyjne.
• Darmowy program turniejowy dla klubów brydżowych: Howell, Mitchell, Barometr i system szwajcarski; wyniki z telefonów graczy, wyniki na żywo, ranking klubu.
• Działa bez internetu. 12 języków: polski, angielski, norweski, szwedzki, fiński, turecki, niemiecki, hiszpański, francuski, włoski, rosyjski, chiński.""",
 ["Roboty licytują według Twojej karty konwencyjnej","Stoły online ze znajomymi","Darmowy program turniejowy dla klubów brydżowych","Działa bez internetu, 12 języków"]),
'ru-ru': ("""BridgePlay — бесплатный бридж для телефона, планшета и компьютера. Без рекламы и подписки.

• Играйте против трёх роботов, которые торгуются по ВАШЕЙ конвенционной карте: 2/1, SAYC, Acol, Precision, Polish Club, Svensk и другие, 48 конвенций можно включать и выключать.
• Каждая заявка объясняется: нажмите на заявку и посмотрите, что она означает.
• После каждой сдачи: счёт в IMP и матч-пойнтах против других столов и анализ double dummy.
• Тренируйте конвенцию: сдачи, в которых действительно встречаются Стейман, трансферы, RKCB, Майклс…
• Онлайн-столы с друзьями, лобби и чат, сдача дня и задачи на торговлю.
• Бесплатная турнирная программа для бридж-клубов: Хауэлл, Митчелл, Барометр и швейцарская система; результаты с телефонов игроков, результаты в реальном времени, рейтинг клуба.
• Работает без интернета. 12 языков: русский, английский, норвежский, шведский, финский, турецкий, немецкий, испанский, французский, итальянский, польский, китайский.""",
 ["Роботы торгуются по вашей конвенционной карте","Онлайн-столы с друзьями","Бесплатная турнирная программа для бридж-клубов","Работает без интернета, 12 языков"]),
'zh-cn': ("""BridgePlay 是适用于手机、平板和电脑的免费桥牌。无广告，无订阅。

• 与三个按照你的约定卡叫牌的机器人对局：2/1、SAYC、Acol、精确制（Precision）、波兰梅花、Svensk 等，48 种约定可自由开关。
• 每个叫品都有解释：点一下叫品即可看到含义。
• 每副牌之后：与其他牌桌比较的 IMP 和比赛分，以及双明手分析。
• 练习约定：真正会出现 Stayman、转移叫、RKCB、Michaels 等的牌局。
• 与朋友的在线牌桌、大厅和聊天、每日一副牌和叫牌题。
• 桥牌俱乐部免费比赛软件：Howell、Mitchell、Barometer 和瑞士制；在选手手机上录入成绩，实时成绩，俱乐部排名。
• 可离线使用。12 种语言：中文、英语、挪威语、瑞典语、芬兰语、土耳其语、德语、西班牙语、法语、意大利语、波兰语、俄语。""",
 ["机器人按照你的约定卡叫牌","与朋友的在线牌桌","桥牌俱乐部免费比赛软件","可离线使用，支持 12 种语言"]),
}
exec(open(__file__.rsplit('/',1)[0]+'/extra.py').read()); T.update(X)
raw = open(src, encoding='utf-8-sig').read()
rows = list(csv.reader(io.StringIO(raw)))
hdr = rows[0]; ei = hdr.index('en')
langs = list(T) + ['en-gb']
rows[0] = hdr + langs
for r in rows[1:]:
    if not r or not r[0]:
        r += ['']*len(langs); continue
    f = r[0]; en = r[ei] if len(r) > ei else ''
    add = []
    for l in langs:
        if l == 'en-gb':
            add.append(en); continue
        d, feats = T[l]
        if f == 'Description': v = d
        elif f == 'Title': v = 'BridgePlay'
        elif f.startswith('Feature') and f[7:].isdigit() and int(f[7:]) <= 4: v = feats[int(f[7:])-1]
        elif f.startswith('DesktopScreenshot') and 'Caption' not in f: v = en
        elif f == 'OverrideLogosForWin10': v = en
        else: v = ''
        add.append(v)
    r += add
with open(out, 'w', encoding='utf-8-sig', newline='') as fo:
    csv.writer(fo, lineterminator='\r\n').writerows(rows)
print(len(rows), len(rows[0]))
