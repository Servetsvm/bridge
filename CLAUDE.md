# BridgePlay — çalışma notları

Bu dosya her Claude Code oturumunun başında otomatik okunur. Oturum sonunda **"Kaldığımız yer"** ve
**"Oturum günlüğü"** bölümlerini güncelle ve commit'le (yerel `.claude/` klasörü gitignore'da, oradaki notlar
bilgisayar formatlanınca kaybolur — kalıcı notlar burada durur).

## Proje
Tarayıcıda üç robota karşı Bridge: konvansiyon kartı, deklarasyon açıklamaları, sanal robot masalarına karşı
IMP/MP. PWA (kurulabilir, çevrimdışı) + tek dosya sürüm `dist/bridge-table.html`. 10 dil.

| Yer | İçerik |
|---|---|
| `js/core.js` | sabitler, açık arttırma kuralları, puanlama, IMP tablosu |
| `js/bidding.js` | robotların deklarasyon sistemi ve konvansiyonlar |
| `js/play.js`, `js/dds.js` | robot kart oyunu, double-dummy çözücü |
| `js/field.js` | aynı eli oynayan robot masaları (IMP/MP) |
| `js/app.js` | ekran, oyun akışı, ayarlar, admin paneli |
| `js/net.js`, `js/social.js` | çevrimiçi masa, Firebase, sohbet, lobi |
| `js/bidprac.js` | deklarasyon pratiği |
| `js/club*.js`, `kulupler/`, `skor/` | kulüp programı / BridgeScore |
| `js/lang.js` → `js/lang/*.js` | çeviriler (`.github/lang/split.js` böler) |
| `.github/robots/` | sistem masaları (live-*.json, errors-*.json) — 2 saatte bir Actions |
| `.github/botchat/` | robot sohbeti: Cloudflare Worker, Gemini Flash Lite + Workers AI |
| `.github/daily/`, `daily/` | günün eli (her gün Actions commit'ler) |
| `tools/smoke/` | headless Chrome ile bir el oynatan smoke test |
| `tools/og/og.mjs` | paylaşım görselleri (icons/og-*.png) |
| `firebase-rules.json` | veritabanı kuralları |

## Kurallar / alışkanlıklar
- **Her zaman `main`'e gönder** (kullanıcının kalıcı izni, 2026-11-22): site GitHub Pages'te `main`'den yayınlanır.
  Oturum dalında çalışılıyorsa iş bitince `main`'e birleştir ve push et.
- Siteye ait bir dosya değişince **`sw.js` içindeki `VERSION`'u bir arttır** (`bridge-vNNN`).
- Ardından `dist/bridge-table.html`'i yeniden üret (`node tools/build.mjs` — build.ps1 ile birebir aynı çıktı;
  Windows'ta `build.ps1` de olur). Her site commit'i dist'i de içerir.
- Push öncesi smoke test: `git config core.hooksPath .githooks` (klon başına bir kez). Atlamak: `SKIP_SMOKE=1`.
- Commit mesajları İngilizce, tek satır, kullanıcının gözünden ne değiştiğini anlatır
  ("Home: …", "Robots: …", "Admin → …: …"). Robot düzeltmelerinde test sonucu yazılır
  (ör. "6000 deals: 24 contracts changed, +52 IMP") ve lesson entry sürümü / robot fix tarihi güncellenir.
- **Telefonda pencereler tam ekran** (kullanıcının kalıcı isteği, 2026-12-09; sormadan böyle yap): css sonundaki `@media (max-width:760px)` kuralı her `#ov .sheet`'i tam ekran yapar; küçük kalan yalnız kısa sorular (`ovsmall`: yes, ask, claim, handq, convask, instask, copy, req, out, tinv — openOv'da liste). Yeni küçük soru penceresi eklenirse oraya ekle.
- Arayüz metni değişirse en az EN / TR / NO çevirileri güncellenir.
- Sırlar (GEMINI_KEY vb.) asla depoya girmez; Cloudflare secret olarak tutulur.
- `lessons.json` (robot öğrenme kitabı) 2026-11-08'de durduruldu; değiştirme.

## Kaldığımız yer
_(2026-12-09 itibarıyla)_ Yarım iş yok. Sürümler: site `bridge-v963`, kulüpler `kulup-v317`.
- Kulüp programının sürümü ayrı: `kulupler/service-worker.js` → `CACHE_NAME` (kulupler/ değişince artır).
- Kulüp adı 4 yerde tutulur: `gate/clubs/<id>/info/name`, `gate/clubList/<id>/n`, `gate/owners/<sahip>/<id>`, `gate/live/<id>/c`.

- Kulüp talebi akışı: ana sayfa kartı `#hClubAsk` → form → `Net.clubAsk` → `destek/<oyuncu>/m` (mesajda `kl`), otomatik teşekkür (`kl:1`).
  Admin mesajda "Kulübü aç" → `kulupler/?sa=1&nc=&nf=&for=&forn=` → süper yönetici paneli dolu gelir; kulüp açılınca
  oyuncuya `kd:{n,id,pw}` mesajı (`saSendClubToPlayer`). Firebase kuralı değişmedi.

- **Robot sohbeti Worker'ı (2026-11-24'ten beri):** yeni Cloudflare hesabında, `https://bridge-bots.bridgeplay.workers.dev`
  (eski `bridgetable` hesabına erişim kayboldu). GitHub Actions `.github/workflows/botchat.yml` yükler (elle ya da
  `.github/botchat/**` değişince); repo secret `CLOUDFLARE_API_TOKEN` (Edit Cloudflare Workers şablonu), isteğe bağlı
  `REVIEW_KEY`, `GEMINI_KEY`. Yönetici, push için ayrı anahtarsız tanınır: uygulama `Authorization: Firebase <idToken>` yollar,
  Worker `sess/<uid>/k` == 'servet' okur (`fbAdmin`). D1 yok → sohbet kaydı/hata raporu tutulmuyor; bildirim abonelikleri KV `PUSH`'ta.

## Oturum günlüğü
(En yeni en üstte. Her oturumda 2–5 satır: ne yapıldı, ne yarım kaldı, sıradaki fikirler.)

### 2026-12-12
- Hata izleme, temizlik, çeviriler (kullanıcı; Rıfkı önemsiz): Yönetici → Cihazlardaki hatalar yeniden çalışıyor — Worker `/err` D1 yokken KV `PUSH`'a yazar (`err:<tür>`, 30 gün, tür başına 10 dk'da bir, günde en çok 150 yeni tür), `/errors` ve `/usage` yönetici Firebase oturumuyla (`isAdmin`; review key gerekmez), `/errors/clear`; kulüp programı da hata yollar (core.js başı, `app:'club'`); ekranda 🏛/🃏, son 24 saat kırmızı, 🗑 Listeyi temizle. Çalışmayan Robot sohbetleri ekranı (D1 yok) ve lessons.json indirmesi (`acc` false, kullanılmıyordu) kalktı; ~35 kullanılmayan fonksiyon silindi (app/social/clubtour, kulupler table-play/admin-panel). Çeviriler: ana uygulamada eksik 57 yazı (yönetici ekranları, öğrenme raporu, teklif alıştırması) 8 dilde, kulüp programında 44 yazı 7 dilde → eksik 0. v963 / kulup-v317.
- Genel kontrol (kullanıcı: "sistemi komple kontrol et"): çiftlerin isimleri bütün liste olarak yazılıyordu (`setPairs` → PUT) → aynı anda isim giren iki masa birbirinin isimlerini silebiliyordu; artık yalnız değişen çiftler (`DB.setDiff('pairs')`, skorlar gibi). Kökteki yanlışlıkla girmiş `close-ask.png` silindi. Rapor: yönetici hesabı 4 haneli PIN (deneme sınırı yok), Rıfkı DB kısa kurallar (herkes silebilir), veritabanı yedeği yok, kulüp testleri depoda yok, `logs` dizisi de bütün yazılıyor (kayıt kaybolabilir), ~40 kullanılmayan fonksiyon. v962 / kulup-v316.
- 2. turdan sonra girilen isimler kaydedilmiyordu (kullanıcı: Bye'dan gelen çiftin adını girdi, sonraki masada yine soruldu; DB'de p7 hâlâ "Pair 7"): telefon tur sonunda kendiliğinden yeni masaya geçince (`bg_seat` t/r zaten yeni masa) Devam → `bgPlayerEntry` sonrası "masasına dönen telefon" dalı doğrudan `renderTableDetail`'e gidiyor, bekleyen isimleri (`BG_PENDING`) kaydeden `bmShowNewPlayers` atlanıyordu → bekleyen isim varsa o dal kullanılmaz. Sahte DB ile denendi. v961 / kulup-v315.
- Tur sonunda "Bu telefon kimin?" sorusu tamamen kalktı (kullanıcı: çok karışık, başta Gezer seçildi): BridgePlay adı masadaki bir oyuncuysa (`bmMeIn`) telefon o çiftle gider (OK — ➜ Masa n); değilse tek "OK", telefon bu masada kalır (`bg_seat.fx`, sonraki turlarda da) → bir masada iki telefon olmaz. Oyuncunun kendi telefonu başka adla açılmışsa yeni masada 🔢 Başka masa seç. Sahte DB: OK → tur 2'de Masa 2, isimler dolu, kilit 2_2. v960 / kulup-v314.
- Tur sonu "Bu telefon kimin?" sadeleşti (kullanıcı: kafa karıştırıcı; telefon başta Gezer seçildi): 📌 Telefon bu masada kalır seçeneği kalktı; yalnız iki çift düğmesi, her biri iki satır (👤 adlar / "Telefon onlarla gider ➜ Masa n" ya da "Telefon onlarla kalır · Masa n"), altta "BridgePlay'e oyuncu adıyla girilmiş telefonda bu soru çıkmaz" (`bmMoveBtns`). Tanınan oyuncunun OK'inde İngilizce kalan "Show Waiting Screen" yazısı çevrildi. 10 dil. v959 / kulup-v313.
- İsim önerilerinde başka masada oturan oyuncu (kullanıcı): `bgSeatLook` listesinde o isim gri, seçilemez, sağda "🔒 Masa n" (`bgWhere`: bu masanın başka koltuğu ya da o turda çiftin masası); koltuk açılınca çiftler yeniden okunur. Sahte DB ile denendi. v958 / kulup-v312.
- Aynı isim engeli gerçek testte çalışmadı (kullanıcı; DB: Ş Aktürk 3 çiftte, S Yağmur 4 çiftte): isim ekranı çiftleri bir kez okuyordu, başka masaların sonradan girdiği isimleri görmüyordu → her isim onayında ve Devam'da çiftler/hareket yeniden okunur (`bgFreshPairs`), Devam dört koltuğu yeniden denetler. Kullanıcının "Devam diyince ortak listesi boş" sözü: masa ekranı (board kareleri) boş görünüyordu → v957'de karelerin altında büyük "▶ Board n · Skoru gir" düğmesi (`renderTableDetail`, 10 dil). v956 / kulup-v310; v957 / kulup-v311.
- TD: yanlış masa/oyuncu sayısıyla başlamış turnuva düzeltilir (kullanıcı): süren turnuva ekranında (`drawRun`, Sosyal Bridge ve üye TD hariç) ✏️ Masa / oyuncu sayısını düzelt (`tdcFixOpen`; skor girilmişse "Girilmiş skorlar silinir" sorusu) → aynı kurulum ekranı `TDC.fix` (başlık düzelt, ‹ Geri, ✓ Düzelt) → `tdcCreate` turnuvayı yeniden kurup başlatır; şu an her masada oturanların adları yeni 1. turda aynı masanın KG/DB çiftine yazılır. Telefonlar masayı yeniden seçer (yeni `_startedAt`). Sahte DB: 3½ → 4 masa, Masa 2'nin adları kaldı. 10 dil. v955 / kulup-v309.
- Kullanıcı (yeni test turnuvası: bir telefon masa 2'yi alamadı, "Masa 3 başka telefonda: Masa" ekranında kaldı; nedeni DB'den kesinleşmedi — kilitler yalnız Masa 1 Emin, Masa 3 Masa): "başka telefonda" ekranına 🔢 Başka masa seç (`bmViewerOther`: bu telefonun bu turdaki kilidi bırakılır, `bg_seat` unutulur, `bg-free` → masa numaraları hepsi seçilebilir). Ayrıca isim girişinde aynı isim iki kez girilmez (`bgDupName`: bu masadaki başka koltuk ya da başka masadaki çift, `nameKey`; "⛔ Bu isim zaten girilmiş (Masa n)", 10 dil). Sahte DB ile denendi. v954 / kulup-v308.
- Bye'dan gelecek çift önceden bildirilir (kullanıcı): tur sonu ekranında (`bgMoveGuideHtml`) bu masaya ya da telefonun gideceği masaya sonraki turda dinlenmekten dönen çift geliyorsa kırmızı satır "☕➜ Bye'dan gelecek çift: Masa n (adlar): isimlerini orada girin" (10 dil). v953 / kulup-v307.
- 3½ masada Bye'dan gelen çiftin adı yoktu (kullanıcı: masa 1'de kimse görünmüyordu; isimler 1. turda girilir, dinlenen çift hiç girmemiş, adı "Pair 7"): 2. turdan sonra isim ekranında (`bgPlayerNames`) adı olmayan çift (`bgMissNames`, "Pair n"/"Çift n" = adsız, `bgNoName`) kırmızı koltuklar + "⚠️ Bye'dan gelen çiftin isimlerini girin" (10 dil); Devam ilk basışta uyarır, ikincide geçer. Sahte DB ile denendi. v952 / kulup-v306.
- Tur sonunda telefon yanlış masaya gidiyordu (kullanıcının testi: "Masa" ve "Emin" telefonları oyuncu değil → ikisi de varsayılan KG çiftini izleyip Masa 1'e düştü; dinlenen çiftin telefonu masada kalıp kilidi alıyordu). Artık `bmMeIn` (giriş adı masadaki adlardan biri mi) → oyuncunun telefonu çiftiyle gider; değilse tur sonunda "Bu telefon kimin?" (`bmMoveBtns`): her çift (➜ Masa n / Bu masada kal / ☕) ya da 📌 Telefon bu masada kalır (`bg_seat.fx` → `bgMine` her turda o masa, sonraki turlarda sormaz). `bg_seat.pid` çifti tutar (dinlenen turda masa yok). Skor onay ekranında kontrat ve çıkış renkli (`bmCtrHtml`). Sahte DB ile denendi. v951 / kulup-v305.
- BridgeScore'da baş harfli isimler (kullanıcı, Alanya: "T Demir" yalnız "T" görünüyordu): `bgFirst` (table-play.js) ilk kelime tek harfse (noktalı da) soyadıyla birlikte verir ("T Demir"; "Coşkun Karadağ" yine "Coşkun"); sonuç sayfasındaki el yazısında (results-page.js `who`) da aynı. v950 / kulup-v304.
- Alanya'da başlatılan turnuva oyunculara görünmüyordu (kullanıcı): `gate/live/<kulüp>` boştu. Başlatan tablet BridgePlay'de "masa" adıyla, TD'ye kulüp şifresiyle (`bmTdAuth` şifreyi denetleyip csess'i siler → yalnız üye oturumu) geçmişti; `adminStart` önce state'i running yazıyor, sonra `setLive` → kural üyeye yalnız turnuva yokken izin verir → 401 (sessiz). Artık `adminStart` önce `setLive(true, s)`, sonra state; `adminSetup`'taki `setLive(false)` beklenir. Alanya'nın kaydı elle yazıldı (csess ile). v949 / kulup-v303.
- İsimlerde nokta yok (kullanıcı: "T Demir gibi, arada nokta olmasın"): `clubNameFix` noktayı boşluğa çevirir ("T.Demir" → "T Demir"; üye listesindeki eski noktalı yazılış da noktasız döner) → BridgeScore, üyeler sayfası, İsimleri düzelt, rayting. Alanya: üye listesi (30 ad) ve 3 arşivde 23 çift noktasız (yedek scratchpad alanya/backup2-*.json). v948 / kulup-v302.
- Kulüp raytingi isimlere göre (kullanıcı: "isimleri düzenle rayting isimlere göre düzelt"): `clubRating` (results-page.js) her adı kulüp üyelerinin yazılışına çevirir (`rtFix` = `clubNameFix`) ve kişiyi `nameKey` ile tek satırda toplar ("C Karadag" = "C.Karadağ"); rayting sayfası üye listesini de okur. Alanya'nın 5 ve 9 Aralık arşivlerinde 14 çiftin adı üye yazılışına çevrildi (yedek scratchpad alanya/backup-archives.json). 12 Aralık'ta iki çiftte E.Uyan vardı → kullanıcı onayıyla p7 "M Uyar & T Demir". v947 / kulup-v301.
- 👥 Kulüp üyeleri sayfası yeniden (kullanıcı: düzelt/ekle/sil düğmeleri, güzel görünüm, WhatsApp): yazı kutusu yerine beyaz isim kartları (renkli baş harf yuvarlağı `memAv`, ✏️ satır içi düzelt `memEditOk`, 🗑 kırmızı onay satırı `memDelOk`), üstte ➕ Ekle (`memAdd`, aynı kişi varsa uyarı) ve 🔍 Ara, her değişiklik hemen kaydedilir (`memSave`, `clubNameFix`), altta Kapat + yeşil WhatsApp (`memShare`: kulüp adı, sayı, numaralı liste). CSS `.mem-*` (styles.css), modal `mem-modal`. 4 yeni yazı 10 dil, kılavuz 10 dil. Sahte DB: ekle/düzelt/sil/ara/WhatsApp. v946 / kulup-v300.
- **Kulüp üyeleri** (kullanıcı: Alanya Briç sonuçlarından üyeler, BridgeScore hatırlasın, Türkçe harfleri düzeltsin): kulübün listesi eski `bm/playerdb` (isim dizisi, ≤300). core.js `nameKey` (harf/nokta/boşluk/Türkçe harf farkı yok), `clubNameSearch` (yazılan başlangıçlar, Türkçe harfsiz de), `clubNameFix` (listedeki aynı kişi → onun yazılışı; yoksa her bilinen kelime listedeki Türkçe yazılışıyla + büyük harf: "coskun karadag" → "Coşkun Karadağ"). BridgeScore isim ekranı (oyuncu `bgSeatLook`/`bgSeatOk`, TD `tdSeatLook`/`tdSeatOk`, eski ekran, `data-member` kutuları, sonuçlarda İsimleri düzelt) önce kulüp üyelerini önerir (federasyonsuz kulüpte de), sonra federasyon listesini; masaya oturunca isimler listeye eklenir (`PlayerDB.save`: aynı anahtar bir kez, Türkçe harfli yazılış kazanır, liste okunmadan yazmaz). TD → Kulüp ayarları → 👥 Kulüp üyeleri (`tdcMembers`: her satıra bir isim, Kaydet). Alanya'ya 26 isim yazıldı (sonuçlardan; eski 18'lik liste scratchpad alanya/backup-playerdb.json). 10 dil, kılavuz 10 dil. v945 / kulup-v299.
- Bitmiş turnuvanın sonuç sayfasında isimleri yalnız TD düzeltir (kullanıcı): sıralamanın üstünde ✏️ İsimleri düzelt (TD) (`ccNamesEdit`, results-page.js; kulüp sahibi doğrudan, diğerleri kulüp şifresi `bmTdAuth`) → her çiftte iki ad kutusu (`data-member`: üye no yazılırsa ad olur) → 💾 Kaydet (`ccNamesSave`: arşivdeki o turnuva `archiveChange`, yeni biten turnuvada `pairs` + arşivdeki kopyası) / İptal. Takım maçı kaydı değişmez (kural yalnız ekleme), buton yok. 10 dil, kılavuz 10 dil. Sahte DB: şifresiz kutu açılmadı, sahip düzeltti, yalnız o turnuva değişti. v944 / kulup-v298.
- Federasyon boş seçilebilir (kullanıcı): kulüp talebi formunda federasyon zorunlu değil ("— Yok"; yönetici Kulübü aç'ta NBF/TBF dışı → `nf=none`); TD → Kulüp ayarları → 🏳️ Federasyon ve süper yönetici Yeni kulüp'te "— Federasyon yok" (`fed:'none'`, `fedNone()` core.js): üye listesine bakılmaz (`memberName`/`memberSearch` boş, `addMember` yazmaz), masada yalnız ad soyad yazılır, saat Norveç. 10 dil. v943 / kulup-v297.
- BridgeScore "Bu eldeki diğer masalar" ekranında kontratın rengi (kullanıcı: kağıt renkleri düzgün değildi): `bmCtrHtml` (table-play.js) ♠♥♦♣'yi tuşlardaki gibi çizer (`bmSuitSvg`, maça lacivert, kupa kırmızı, karo turuncu, sinek yeşil), başka programdan gelen "4S" de çevrilir; kontrat kalın (`.bm3-octr`). 412px'te bakıldı. kulup-v296.
- **Masa diğer masaları beklemez** (kullanıcı: "diğer masa bitmeden BridgeScore devam etsin"): `bmRndOf(t)` (table-play.js) = masanın oynadığı tur: tur r, ya da r+1 eğer `bmEarlyOk` — masanın kendi r board'ları bitti, r+1'de oraya gelecek iki çiftin r masaları bitti, r+1 board setini r'de oynayan masa(lar) bitti (hayalet masası bitmiş sayılır; en çok bir tur önde; sosyal/takım, online, TD "Devam etme" `opt.nr`, test hariç; İsviçre'de sonraki tur hareketi yok → olmaz). Kilit, board anahtarı, onay, skor, kicks, tur başlığı, `bmSeatSave`, giriş/bekleme ekranları, sabit masa telefonu (`tpRun`) hep bununla; `bgPairAt` çiftin masası (bitmişse sonraki masa, hazırsa beklemesiz). Masadaki telefon kendi turunda kalır (`window._bmPin`, Devam/yeni tur başlatınca sıfırlanır) → masadan ayrılan çiftin telefonu masanın yeni turuna atlamaz. `currentRound` yine bütün masalar bitince artar; turnuvayı kapatan (`bgQuickFinish`) yine son turda. Bekleme yazısı "Masanız, oraya gelecek çiftler ve boardlar boşalır boşalmaz başlar" (10 dil), kılavuz 10 dil. TD Masalar ekranı hâlâ yalnız `currentRound`'u gösterir (erken başlayan masa orada "bitti"). Sahte DB 3½ masa Howell: masa 3 tur 1'deyken masa 1 tur 2'yi açtı (kilit 2_1, skor 1_2_17), masa 3 bitince tur 2'ye geçti, masa 1 kaldığı yerden. kulup-v295.
- Tur sonu tamamen otomatik (kullanıcı): `bgMoveTo` OK'ten sonra kulüp kartına dönmez; aynı sayfa `?club&role=table&p=` ile yeni masanın Masa No ekranını açar (`bg-auto:<kulüp>` sessionStorage), tur başlamadıysa "Masanız n" bekleme (4 sn'de bir `bgAutoNextRound`), başlayınca `bgPlayerEntry` doğrudan `bgPlayerNames` → isimler dolu, kilit alınır (başka telefon almışsa "başka telefonda"). Kılavuz 10 dil. Sahte DB: masa 2 → masa 1, tur 2 başlayınca kendiliğinden açıldı, kilit 2_1. kulup-v294.
- BridgeScore "Bu eldeki diğer masalar" (`bmShowOthers`): her skorun altında KG IMP'si (kullanıcı), sıralamadaki gibi diğer sonuçlara karşı ortalama cross-IMP (`.bm3-imp`, artı yeşil eksi kırmızı; tek sonuç varken yok). Sahte DB: +420/+400/−50 → +5,5/+4,5/−10. kulup-v293.
- Tur sonu ekranında telefonun çifti sonraki turda dinleniyorsa da BridgeScore satırı (kullanıcı): turuncu "📱 ☕ Gelecek turda dinleniyorsunuz: o turda bu telefondan skor girilmez" (`.mg3-byebs`, 10 dil). kulup-v292.
- Kulüp tur sonu ekranı (kullanıcı, önce örnek resim onaylandı): `bgMoveGuideHtml` artık bu masanın dört oyuncusunu pusulada (Kuzey üst, Güney alt, Batı sol, Doğu sağ) gösterir; her kutuda ad, gideceği masa (yeşil ➜ Git / mavi Bu masada kal / turuncu ☕ Dinlenen), oradaki yeri ve oynayacağı board'lar; ortada bu masa + board'larının gideceği masa; telefonun çifti altın çerçeve (`.mg3*`). "Where is everyone going?" 10 dil. Sahte DB ile 3½ masa Howell. kulup-v291.
- Kulüp (kullanıcı): **dinlenen çift (Bye) görünmüyordu** (yarım masa/tek sayıda çift: Howell'de hayalete karşı çift hiçbir masaya yazılmıyor). `byePairs(r)`/`byeHtml(r)` (core.js: o turda masası olmayan ya da hayaletle eşleşen çiftler; social/team hariç) → TD masalar ekranı (`drawRun`) ve Oyuncular, Ekran → Masalar, eski panel `renderTables`, Hareket şeması (☕ Dinlenen (Bye) sütunu, tur tablolarında satır, çift seçilince "☕ Dinlenen"). Ayrıca **BridgeScore'da ♠♥♦♣ görünmüyordu**: kontrat/çıkış tuşları ve kontrat yazısı artık çizim (`bmSuitSvg`, SVG, tuşta 34px), yazı tipine bağlı değil. "Sits out (bye)" 10 dil. Sahte DB ile 3½ masa Howell (412px) bakıldı. kulup-v290.

### 2026-12-11
- **♛ Rıfkı / King planı** (kullanıcı): BridgePlay içinde düğme (TR adı Rıfkı, diğer dillerde King), dosyalar ayrı klasör `rifki/` (yalnız açılınca yüklenir), online veri **ayrı Firebase projesinde** (kullanıcı açacak: Realtime Database + Anonim giriş; BridgePlay de anonim giriş kullanır, `accounts:signUp`). Online hamleler Firebase'e bir kez yazılır (Takım maçı gibi, P2P değil). Kurallar: 20 el, seçen sırayla, herkes 2 koz + 3 ceza, her ceza en çok 2 kez; El −50, Kupa −30, Erkek (K,J) −60, Kız −100, Rıfkı ♥K −320, Son iki −180, Koz +50 (kullanıcı onayladı). Online: yalnız sen + 3 robotken biri oturursa oyun sıfırdan; 2+ insanken yeni gelen izler, masadakilere sorulur; kalkanın yerine robot (öneri, kullanıcı henüz onaylamadı). Örnek ekranlar (masa, oyun seçme, puan tablosu) scratchpad rifki/mock.html → kullanıcıya gönderildi, görüşü bekleniyor. Sıradaki: onaydan sonra çevrimdışı ilk sürüm (sen + 3 robot).
- **♛ Rıfkı çevrimdışı ilk sürüm** (kullanıcı onayladı): ana sayfada tam genişlikte koyu kırmızı ♛ düğme (`#hRifki`, `.h2rifki`; TR "Rıfkı", diğer dillerde "King") → `rifkiOpen` (app.js) `rifki/rifki.css` + `rifki/rifki.js` (kural motoru `RK`, node'da da çalışır) + `rifki/ui.js` (`RIFKI.open`, tam ekran `#rkView`) yalnız ilk basışta yükler; Geri tuşu kapatır (history `rifki`). sw.js FILES'ta (çevrimdışı). Sen Güney, robotlar Ayşe/Mehmet/Zeynep (NO Ingrid/Lars/Nora, EN Emma/Liam/Olivia); seçen (n−1)%4, ilk kartı seçen açar; renge uy; kozda renk yoksa koz zorunlu; Rıfkı'da renk yoksa ♥K zorunlu; kupa/koz kırılmadan açılmaz; cezalı kartlar bitince el erken biter (kullanıcı onayladı, 2026-12-11). Robot: ceza oyunlarında altından geçme/ceza kartını atma, kozda en ucuz kazanan; oyun seçimi `evalOption` (beklenen kayıp/kazanç). Oyun localStorage `rk-game`'de (kaldığı yerden). Ekranlar: masa, oyun seçme (💡 öneri + neden), el sonu, puan tablosu, oyun sonu sıralaması, ☰ Kurallar/Yeni oyun, 💡 İpucu. Yazılar TR/EN/NO (ui.js içinde, diğer diller EN). Testler (scratchpad rifki/): sim.js 500 oyun × 20 el — her el toplamı doğru, kotalar tamam, kuraldışı kart 0; vsrand.js robotlar +548 / rastgele −1644; Playwright 412px: 1 el oynandı, hata yok. Kılavuz 10 dil (ana sayfa tablosu). v902. `.rkc` app CSS'inde başka bir şey (kart sınıfı `.rfc`). Firebase projesi kullanıcının Google hesabıyla açılmalı (burada hesap yok); online sonra.
- Rıfkı Firebase projesi açıldı (kullanıcı): Realtime Database `https://rifki-38001-default-rtdb.europe-west1.firebasedatabase.app/` (boş, kilitli mod). Bu ortamdan bu adrese ağ izni yok (proxy 403). Beklenen: kullanıcıdan Web API anahtarı + Anonim giriş açık; kurallar dosyası online kodla birlikte yazılıp kullanıcıya konsola yapıştırtılacak.
- **♛ Rıfkı online** (kullanıcı verdi: web config, apiKey `rifki/net.js` CFG'de — herkese açık bilgi): `rifki/net.js` (`RKNET`: anonim giriş REST signUp/refresh, `rk-auth` localStorage; get/put/patch/del; `listen` SSE, olmazsa 2,5 sn yoklama; `syncClock` sunucu saati farkı `rk/clk/<uid>`). Veri: `rk/idx/<masa>` {n,c,h,at} (açık masalar, ilk oyuncu 15 sn'de bir yazar; 2 dk'dan eski gösterilmez), `rk/t/<masa>/{info{by,n,at}, seats/<0-3>{k uid,n,hb sunucu saati}, game{id,seed,at}, m/<gameId>/<i> hamle {p,c}|{p,g{k,s}}|{p,x:1 sonraki el}, req/<uid>{n,at,ok}}`. Her telefon hamleleri seed'den yeniden oynatır (`replay`, el n destesi `handRnd(seed,n)`); hamle indeksle bir kez yazılır (kural `!data.exists()`). İnsanlar kendi hamlesini, robot koltuklarını (boş ya da 60 sn kalp atmayan) ilk oturan insan yazar (`runnerSeat`; 6 sn hareket yoksa herkes); el sonu 8 sn sonra kendiliğinden. Oturma kuralı (kullanıcı): masada en çok 1 insan varsa ya da oyun bittiyse oturunca yeni oyun; 2+ insan varsa `req` → masadakilere her ekranda "X oturmak istiyor. Yeni oyun başlasın mı? Evet/Hayır" (bir Evet yeter: yeni oyun + ok → yeni gelen oturur; Hayır → izler, oyun bitince oturur). Kalkan/Ana sayfa = koltuk silinir → robot. Davet bağlantısı `?rk=<masa>` (app.js açılışta `rifkiOpen(join)`). Kurallar `rifki/firebase-rules.json` (kullanıcı Firebase konsoluna yapıştıracak). Ekranlar: Rıfkı giriş ekranı (🤖 Robotlarla oyna / 🌐 Online masa aç / Açık masalar 🪑 Otur 👁 İzle), oyuncu her telefonda altta (`ME`, `pos`), izleyici kutusu. El briçteki gibi (60px kart, sol şeritte sayı+renk, son kartta büyük işaret), 4 renk (♣ yeşil ♦ turuncu). Ana sayfa: ♛ Online Sistem Kart'ın sağında 1/3 boy (`.h2orow` 3fr 1fr). Test: sahte DB ile 3 sanal telefon (scratchpad rifki/online.cjs): yeniden başlama, aynı oyun/puan, istek-Evet, kalkan robot, çakışma 0. Gerçek Firebase'de denenmedi (bu ortamdan ağ yok). v903.
- Kullanıcı: "Robotlarla oyna" düğmesi kalktı, ♛ doğrudan online açılır (`autoOnline`): localStorage `rk-my` masası hâlâ varsa ona döner (koltuk benimse kaldığı yerden), yoksa yeni masa; ağ/veritabanı yoksa aynı ekranda telefonda robotlarla (`playOffline`, ☰ → 🌐 Online masaya bağlan). Ana sayfa/kalk koltuğu silmez; kuralları kopyalama sayfası `rifki/kurallar.html` (kullanıcı konsola yapıştıracak; v904), `hb` 0 yazar (robot hemen oynar, geri dönen yerine oturur). Başka masalar ☰ → 🌐 Açık masalar (`toStart`, ‹ Masaya dön). Oyun seçme ekranında da ☰. Test: 3 telefon + kapat/aç aynı oyun; kilitli DB (401) → robotlarla açıldı.
- Kullanıcı kuralları konsolda kısa haliyle yayınladı (`.read: true, .write: "auth != null"`; uzun kurallar `rifki/firebase-rules.json` ileride bilgisayardan). Ortama Rıfkı DB adresi eklendi (okuma: `curl https://rifki-38001-default-rtdb.europe-west1.firebasedatabase.app/rk/idx.json`). İlk gerçek masa `pgvi2at9` (Servet), hamleler yazılıyor. Oyun seçme ekranı (kullanıcının ekranı): alttaki 💡 tavsiye satırı ve ☰ kalktı, seçenekler ekranı doldurur (`.rkchoose`). v905.
- **♛ Rıfkı oyuncu kayıtları** (kullanıcı: Bridge'deki gibi liste + istatistik): her telefon kendi kaydını tutar (localStorage `rk-stats`) ve değişince `rk/p/<uid>`'e yazar (`sPush`; n ad, on giriş, st başlanan, fin biten, r [1.,2.,3.,4.], sum/best/worst, hands, gk {oyun:{n,p,z temiz}}, ch seçilen, rb/hm robotlarla/insanlarla, first, last sunucu saati). El bitince sayılır, oyun id'si başına bir kez (`sTrack`, draw'da; online `ON.gid`, çevrimdışı `G.id`); kayıt silinirse sunucudan geri alınır. Ekranlar ☰'de: 📊 İstatistiklerim (oyun sonunda da), 🏆 Sıralama (en az 5 biten oyun, ortalamaya göre), 👑 Rıfkı oyuncuları (yalnız yönetici, `Net.isAdmin` → `RIFKI.open({admin})`; giriş/başladı/bitti/el/ort/son giriş). Kısa kurallar yeter; uzun kurallar dosyasına `rk/p` eklendi. Sahte DB ile 20. el bitirildi, kayıt doğru. v906.
- Rıfkı PC'de büyük (kullanıcı): geniş ve yüksek pencere (≥900×780) `#rkView.wide` — 1100px genişlik, el kartları 96×176, masadaki kartlar 84×122, yazılar büyük, cezalar 3 sütun; geniş ama alçak pencere (dizüstü) `.mid` — 900px, el kartları 72×134, cezalar 3 sütun. Kart aralığı `handCards` (ui.js) ekrana göre. Oyun seçme ekranında el artık yazı kutucukları değil, masadaki gibi kartlar yeşil şeritte (`.rkhand.rkshow`). 412/1366×650/1920×950'de bakıldı. v907.
- Rıfkı ☰ → 🚪 Oyundan çık (kullanıcı; soru ekranıyla): `quitAll` koltuğu siler (robot oynar), başka insan yoksa `rk/idx/<masa>`'yı siler, `rk-my` ve çevrimdışı `rk-game` unutulur, ana sayfaya döner; ♛ sonra yeni masa açar (Ana sayfa düğmesi ise eskisi gibi yeri tutar). Robotların 🤖'u yerine yüz: Ayşe/Ingrid/Emma 👩🏻, Mehmet/Lars/Liam 🧔🏻, Zeynep/Nora/Olivia 👱🏻‍♀️ (`AV`, `.av` yuvarlak), oyuncu 👤. Sahte DB'de online çıkış denendi. v908.
- **Google: Rıfkı/King sayfaları** (kullanıcı): 10 dilde `<dil>/king.html` (VideoGame + FAQPage JSON-LD, hreflang, kısa kurallar, SSS; görsel `icons/og-king-{tr,no,en}.png` = gerçek masa ekranı, diğer diller en). Düğme `../?lang=<dil>&rifki=1` → app.js `checkSharedDeal` Rıfkı'yı açar (yeni oyuncu önce ad+PIN, sonra açılır). Dil ana sayfalarında `<!--king-->` linki + özellik satırı (`li.king`), kök index featureList + noscript, sitemap 10 sayfa, llms.txt, IndexNow `*/king.html`. Üretici: scratchpad seo/king.py (yeniden çalıştırılabilir). Ayrıca masadaki löve kartları Kuzey'in adının üstüne biniyordu (PC): `fitTrick` löveyi Kuzey ile alttaki yazı arasına sığdırır, gerekirse küçültür; PC lövesi daha basık. v909.
- Rıfkı ceza oyunlarında üstte cezalı kartlar şeridi (kullanıcı: "Kız almaz'da hangi kız çıktı"): `pensHtml` (ui.js) oyun başlığının altında o oyunun cezalı kartları (Kız 4, Erkek 8, Rıfkı ♥K, Kupa 13 küçük), alınanlar koyu kırmızı + alanın adı, sağda n/toplam; El/Son iki/Koz'da yok. 412 ve 1920'de bakıldı. v910.
- **Rıfkı robotları güçlendi** (kullanıcı): her kartta görmediği kartları kurallara uygun rastgele dağıtır (`sampleHands`: kim hangi renkte kesik `G.vd` bit, Rıfkı'da ♥K'yi atmayan `G.nk`; play() kaydeder), her aday kartı 32 dağıtımda sonuna dek hızlı robotla oynatır (`mcPlay`/`playOut`/`quickPlay`), ortalaması en iyi kart; oyun seçimi de 16 dağıtımda oynatıp payına göre (`mcChoose`, `RK.mcN`/`RK.mcC`). Hızlı yardımcılar 52'lik tabloyla (`outFlags`). Ölçüm (scratchpad rifki/ai/bench.js, aynı eller yer değiştirerek, eski robotlara karşı): 2×560 el +32/+38 puan/el (Erkek +52…75, Kız +48…60, Son iki +56…70, Koz +7); seçim bench2.js 2×800 oyun +86/+96 puan/oyun. Telefon hızında (CPU ×4) ilk kart en çok 0,2 sn. Oyun seçme önerisi elde bir kez (`mySug`). Masada ↶ Son löve (`peek`, 4 sn; kazanan kart altın çerçeveli, alttaki yazı "Son löve: X aldı · −100"). sim 40 oyun bad 0, online.cjs geçti. Kılavuz TR/EN/NO. v911.
- **Rıfkı masada sohbet + emoji** (kullanıcı): online masada altta 💬 (okunmamış sayısı) → panel: 10 emoji, 6 hazır söz, yazı (≤120); `rk/t/<masa>/c/<key>` {u,n,s,t,at}, son 30 tutulur; mesaj 6 sn yazanın yerinde balon (`.rkbub`, yalnız emoji büyük). Ekran artık `.rkscr`'ye çizilir, sohbet paneli ayrı (yazılan kaybolmaz). Uzun kurallara `c` eklendi (kısa kurallar yeter). **👑 Yönetici düğmesi** (yalnız `ADMIN`, ♛ başlığında Ana sayfa düğmesinin solunda) → `admHtml`: oyuncu/bugün/bu hafta/başlanan/biten/el sayıları, 👥 Oyuncu listesi ve girişler, son girenler, açık masalar (👁 İzle), 🏆 Sıralama, ‹ geldiği ekrana döner (`admBack`). İki sanal telefonla (sahte DB) denendi. Kılavuz TR/EN/NO. v912.
- Rıfkı robotları daha zor (kullanıcı: "robot sadece zor olsun", sonra "daha zor olsun"; zorluk seçimi yok): `mcPlay`/`mcChoose` en az 32/16 dağıtım, sonra süre varken devam (`RK.mcMs` 350 ms, `RK.mcMax` 256; seçimde 64). Ölçüm (scratchpad rifki/ai/bench3.js, aynı kod mcN farkı): 128'e karşı 32 +11,9/+10,6 puan/el, 256'ya karşı 128 +10,5/+4,1/+1,4. Yavaş telefonda (CPU ×4) kart 351 ms, seçim ≤250 ms; robot kartından önceki bekleme 650→300 ms, online 350 ms (düşünmeden önce). Denenip atılan: ceza atmayanın cezalı kartı yok sayma (`np.js`, +1,4/−4,0). sim2 bad 0, online.cjs geçti. v913.
- Rıfkı koz oyununda koz rengi belli olmuyordu (kullanıcı): başlıkta beyaz yuvarlak içinde rengin kendi renginde büyük işaret (`.rkgame.koz .gi.s<n>`, altın halka) + "Koz: Maça" (renk adı sarı, `t('sn')` TR/EN/NO). 412 ve 1920'de bakıldı. v914.
- Koz masada da (kullanıcı: yerde belli olmuyor): yeşil masanın sağ üstünde beyaz "KOZ" kartı, rengin kendi renginde büyük işaret (`.rkkozb`), masanın ortasında soluk büyük koz işareti (`.rkkozw`). v915.
- Rıfkı 👥 Kimler online (kullanıcı: oyuncu oyundan çıkıp kimin online olduğunu görsün): Rıfkı açıkken her telefon 30 sn'de bir `rk/on/<uid>` {n, at, s 1 oynuyor/2 izliyor/3 robotlarla/0 masalara bakıyor, t masa, tn masa adı} yazar (`pres`), kapatınca/çıkınca siler (`presOff`). ☰ → 👥 Kimler online (eski Açık masalar düğmesi) → masadan kalkmadan üstte "Şu an online (n)" listesi (75 sn'den taze kayıtlar; sen üstte sarı; başka masadakinde 👁 İzle), altında açık masalar, ‹ Masaya dön. Uzun kurallara `on` eklendi (kısa kurallar yeter). 3 sanal telefonla denendi. Kılavuz TR/EN/NO. v916.
- Ana sayfadaki 🌐 "Online Sistem Kart" düğmesinin adı **Bridge online** (kullanıcı: oyuncuları karıştırıyordu): anahtar `Bridge online` (app.js `rtOnlineBtn`, lang.js 9 dil: FR Bridge en ligne, RU Бридж онлайн, PL Brydż online, ZH 在线桥牌), kılavuz 10 dil. v917.
- Rıfkı (kullanıcı): **kozda büyütmek zorunlu** (`mustBeat`, rifki.js `legal`: renge uyarken yerdeki kazanan karttan büyüğün varsa o, kesikken koz atılmışsa üstüne koz; robotlar da `legal`'i kullanır; kurallar/king.html TR/EN/NO, uyarı `mustUp`); başlıkta 🏠 Ana sayfa artık Rıfkı'nın ana sayfası (`rkhome` → `toStart`: Şu an online durumlarıyla + açık masalar), yanında kırmızı **Çıkış** (`rkexit`, eski davranış: BridgePlay'e döner, yer tutulur); oyun sonu ekranında 👥 Kimler online / 🌐 Online düğmesi (eski 🌐 rozeti tıklanmıyordu, kalktı). BridgePlay ana sayfası: **Bridge Online** (büyük O), alt satır "🃏 Sistem Kart · 2/1" (`System card` 9 dil). sim2 bad 0, online.cjs/onl.cjs/stats.cjs geçti. v918.
- Bridge Online düğmesinin altındaki "🃏 Sistem Kart · 2/1" telefonda görünmüyordu (kullanıcının ekranı: telefon kuralı `.h2tile small{display:none}`): başlık + alt satır `.h2ot` sütununda, alt satır sarı, her ekranda görünür. v919.
- Rıfkı ♛ artık önce Rıfkı ana sayfasını açar (kullanıcı: çıkıp girince doğrudan oyun açılıyordu): `open` → `toStart` (Şu an online + açık masalar 🪑 Otur/👁 İzle), altta ‹ Masama dön (`mine`, `rk-my` masası ya da çevrimdışı oyun varsa) + ➕ Yeni masa aç (`newT` → `createTable`, ağ yoksa robotlarla); `?rk=` davet bağlantısı yine doğrudan masaya. Sahte DB ile 2 telefon (home.cjs) denendi. v920.
- Rıfkı'da "robot" kelimesi yok (kullanıcı): ekran yazıları TR/EN/NO "bilgisayar" (💻 Bilgisayarla oyna, Bilgisayarla oynuyor, 💡 Önerim: …), kılavuzun Rıfkı satırı TR/EN/NO, 10 dil `<dil>/king.html` (bilgisayar/computer…). Bridge tarafındaki robot yazıları değişmedi. v921.
- Rıfkı'da aynı oyuncunun iki masası görünüyordu (kullanıcı): ➕ Yeni masa aç önce eski masayı bırakır (`dropMine`: koltuğumu siler, başka insan yoksa `rk/idx/<masa>` silinir); masada kalanlar varsa listede o masa artık oynatan oyuncunun adıyla (`rk/idx` n = yazan telefonun adı); liste aynı adlı masalardan en yenisini gösterir. Sahte DB ile denendi (home.cjs, home2c.cjs). v921 içinde.
- Rıfkı ✖ Masamı kapat (kullanıcı: masayı kapatma yoktu): Rıfkı ana sayfasında (masan varsa) ve masada ☰ menüsünde → ana sayfada soru kutusu (`CLOSEASK`, `.rkask2`) → Evet: `dropMine` (koltuğum silinir, başka insan yoksa masa listeden kalkar), çevrimdışı oyun da unutulur. Listede kendi masanda Otur yerine ‹ Masama dön. Sahte DB ile denendi. v922.
- Rıfkı (kullanıcı, gerçek masa e8frm49y: Umut kapattı, Antoo oynuyor): (1) iki Zeynep — bilgisayar adı `(p+2)%3` koltuk 0 ile 3'te aynıydı → koltuk 0'a 4. ad (Ali / Ola / Noah, 👨🏻); (2) masa listede hâlâ "Umut masası" — masa adı artık masada şu an oturan ilk oyuncunun adı (`tName`, `rk/idx` n ve `rk/on` tn). Antoo'nun telefonu yeni sürüme geçince düzelir. v923.
- Rıfkı ‹ Masama dön (kullanıcı: Antoo'nun masasını izledikten sonra düğme izlenen masaya götürüyordu): izlerken `mine` önce izlenen masadan çıkar, kendi masasına (`rk-my`) ya da çevrimdışı oyuna döner; izlerken ana sayfada ayrıca 👁 İzlediğim masa (`watchBack`, TR/EN/NO). Sahte DB ile denendi (watch.cjs). v924.
- Rıfkı PC'de Bridge gibi (kullanıcı: "PC'deki Bridge grafiği Rıfkı'dan çok iyi"): geniş ekranda (`wide`) masa ekranı tek ince üst satır (`.rkwt`: logo, El n/20, oyun kutusu, Puan tablosu/İpucu/💬/☰, Ana sayfa, Çıkış), puanlar masadaki isim etiketlerinde (`scTag`), benim adım+puanım elin altında (`.rkme`), masa uzun, el masa genişliğinde 104×150 kartlarla (`handCards` 1240px, adım ≤80). Telefon değişmedi. Rıfkı listesi (kullanıcının ekranı: Umut kapattığı halde "Umut masası", iki Servet): masa adı ve kişi sayısı listeye bakan telefonda o anki koltuklardan (`loadLobby` seats okur; kimse yoksa masa gösterilmez), Şu an online'da aynı ad bir kez ve masa adı listeden; yalnız çevrimdışı oyun varsa düğme "💻 Bilgisayarla oyna" (Masama dön değil). Sahte DB ile denendi (lobby.cjs, cmp.cjs ekran görüntüleri 1920/1280). v925.
- **Rıfkı masası birebir Bridge** (kullanıcı: "Bridge'e benzesin, PC'de sağdaki lobi yerine Rıfkı bilgileri"): Bridge'in masa CSS'i `node tools/rifki/bridgecss.mjs` ile `rifki/bridge.css`'e kopyalanır (#app/#bar/#table/#pos0-3/#center/#status/#dock/#bHome → `#rkView .rkA/.rkBar/.rkT/.rkP0-3/.rkC/.rkSt/.rkD/.rkHome`; body.classic/felt → #rkView sınıfı; css/style.css masası değişirse yeniden çalıştır). `tableHtml` Bridge düzeni: El n/20 kutusu, OYUN kutusu (sözleşme kutusu gibi: oyun, Seçen, Çıkan n/toplam ya da Löve), Sen · Puan kutusu, altın Ana sayfa, Puan tablosu/Son löve/İpucu/Çıkış/💬/☰; masada `.lbl` isim plakaları (yön + ad + toplam + bu el), kart sırtları, löve Bridge'in `.trick .tc`'si; kartlar Bridge'in `cardHtml`'i (`bpCard`: Rıfkı rengi 3−s), el `.fan` (`fitTrick` = layoutFans/fitTable), "🟢 Sıra sende: kart oyna". ≥1100px sağda açık renk panel `aside.rkD` (`dockHtml`: oyun, cezalı kartlar, puan tablosu, sohbet hep açık `.rkchat.inl`). Masaya dokununca son löve. Rıfkı ana sayfasından 💻 Bilgisayarla oyna kalktı (tablette çalışmıyordu). 412/820/1920'de bakıldı. v926.
- Rıfkı oyun seçme ekranı da Bridge masasında (kullanıcı): seçen oyuncunun ekranında yeşil masanın ortasında seçenekler (`choosePanel`, cezalar telefonda 2, geniş ekranda 4 sütun, kozlar, ▶ Oyna), Batı/Doğu etiketleri gizli (`.rkcht`), üstte Bridge kutuları, altta el yelpazesi + "🟢 Oyunu sen seçiyorsun", PC'de sağ panel. 412/1920'de bakıldı. v927.
- Rıfkı PC/tablet sağ paneldeki sohbet (kullanıcının tablet ekranı: mesajlar sıkışmış, alt kesik): mesajlara yer (en az 150px, ad ve yazı tek satır), emojiler tek ince satır, hazır sözler tek satır yana kayar, yazı kutusu beyaz; paneldeki cezalı kartlar alt satıra geçer. Hata: v926'dan beri Rıfkı kartına basınca Bridge'in kart tıklaması da çalışıyordu (G null hatası; Bridge eli açıksa oraya kart oynayabilirdi) → app.js tıklama dinleyicisi `#rkView` içinde hiçbir şey yapmaz. 1340×820 / 1280×700'de sahte DB ile 2 telefon (dock.cjs). v928.
- Bilgisayar/robot adları sistemdeki oyuncuların adı olmasın (kullanıcı): Rıfkı `BOTS` TR Feride/Rasim/Nevin/Tayfun, NO Solveig/Torleif/Ragnhild/Eivind, EN Matilda/Rupert/Imogen/Barnaby (yaygın olmayan adlar; eski Nora, Ali gerçek oyuncuydu); Bridge `BOT_NAMES` Liv → Sigrid, `BOT_WORLD` Nora → Selma, ayrıca `botName` havuzundan online görülen oyuncuların ilk adları çıkar (`humanNm`, `Net.st.cloud.on`). Kayıtlı oyuncuların tam listesi okunamadı (DB izni yok), yalnız son online 51 oyuncu + Rıfkı oyuncularıyla karşılaştırıldı. v929.
- Rıfkı Kupa almaz'da cezalı kartlar şeridi okunmuyordu (kullanıcının tablet ekranı: 13 kupa sağ panelde üst üste): sağ panelde `.rkpens.many` 7 sütunlu ızgara, büyük kartlar (alınan koyu kırmızı), telefonda kartlar eşit paylaşır, yazı sığar. v930.
- **Rıfkı ana sayfasında sohbet** (kullanıcı; bir oyuncu istedi: masaya girmeden sohbet): "Şu an online" listesinin altında 💬 Sohbet (herkes görür): `rk/lc/<key>` {u,n,t,at}, son 40 tutulur, ana sayfa açıkken 4 sn'de bir okunur (`lcLoad`), emoji + hazır sözler (`lphr` TR/EN/NO) + yazı (≤120), saat gösterilir; kutu çizimler arasında korunur (`lcEl` → `.rklcslot`, yazılan kaybolmaz). Kısa kurallar yeter; uzun kurallara (firebase-rules.json, kurallar.html) `lc` eklendi. İki sanal telefonla (sahte DB, scratchpad rifki/lc.cjs) denendi. v931.
- Rıfkı "ikide bir oyundan çıkarıyor, oyun yeniden başlıyor" (kullanıcı): telefonun Rıfkı kimliği (anonim uid) değişiyordu (DB: Antoo'nun 5 saatte 5 uid'i, Servet'in 2) → koltuk artık onun sayılmıyor, masada tek insan da olunca yeni gelen kuralıyla oyun sıfırlanıyordu. (1) net.js `token`: aynı anda tek giriş (`inFlight`; ana sayfa birkaç şeyi birlikte okuyunca her biri ayrı signUp yapıyordu), yenileme yalnız sunucu belirteci tanımazsa (400 TOKEN_EXPIRED/INVALID_REFRESH_TOKEN…) yeni giriş, ağ hatasında yeniden dener. (2) ui.js `oldSeat`: masada benim adımla kalp atmayan koltuk = eski kimliğimin yeri → `trySit`/`onData` oraya `claimSeat(false, p)` ile oturur, oyun sürer (kalp hâlâ atıyorsa ≤60 sn bekler). Sahte DB ile denendi (reclaim.cjs: kimlik değişti, aynı oyun, aynı koltuk). Ayrıca eski iPhone'lar (Safari < 16.4) için `bidTxt`'teki geriye bakan RegExp try ile (yoksa önek grubu). Kullanıcıdan iPhone sorunlarının ayrıntısı istendi. v932.
- Rıfkı iPhone'da oyun seçerken el görünmüyordu (kullanıcı; Antoo/RIFKI masa sohbetinde: "oyun seçerken kâğıtlar görünmüyor"): Safari'de ekran kısa (390×664, 375×553), seçenek paneli masayı uzatıyor, `.rkA` (bridge.css `height:auto; min-height:100dvh`) büyüyüp el ekranın altına düşüyordu. Seçerken `.rkA.chs` ekran boyunda, seçenekler masanın içinde kayar, el altta görünür (scratchpad rifki/ios.cjs: 375×553/390×664/430×740/412×915, oyun sırasında da el ekranda). v933.
- Rıfkı ana sayfa sohbetine yazılamıyordu (kullanıcının tableti): klavye açılınca pencere boyu değişiyor → `resize` ekranı yeniden çiziyordu → yazı kutusu odağı kaybedip klavye kapanıyordu. Artık Rıfkı içinde bir yazı kutusu odaktayken resize çizmez; çizim olursa sohbet kutusunun odağı geri verilir (`lcTyping`). Playwright'ta pencere küçültülerek denendi. v934.
- **Rıfkı yöneticisi oyunculara mesaj yazar** (kullanıcı: "Bridge'deki gibi yap"): 👑 Yönetici'de Son girenler ve oyuncu listesinde ada dokununca ✉️ mesaj ekranı (`msgOpen`, konuşma + yazı kutusu), ayrıca ✉️ Herkese mesaj (`msgSendAll`, Rıfkı oyuncularının adları); mesajlar BridgePlay'in ✉️ Mesajlar'ına gider (`Net.supReply`, `destek/<ad>`, telefon bildirimi). Oyuncu Rıfkı'dayken altta altın şerit "✉️ Yöneticiden mesaj var: oku" (`pres` 30 sn'de bir `Net.supCheck`, `.rkmsgbar`) → konuşma, cevap `Net.supSend`. Not: `Net` window'da değil (`typeof Net`). Yazarken çizim yazıyı silmez (`draw(force)`, `MSGD`). İki sanal telefonla (Net sahte) denendi. TR/EN/NO. v935.
- Rıfkı (kullanıcı): bir oyuncunun elinde ♥K tek ise (başka kupası yok) o elde Rıfkı cezası seçilemez (`RK.hkAlone`, `options`; seçen için başka seçenek kalmazsa yine açık). Düğmede "♥K tek: seçilemez"; online hamle yeniden oynatılırken eski sürümlerin seçimi kabul edilir (`options(g,p,true)`). Kurallar TR/EN/NO + king.html TR/EN/NO. sim2 bad 0, 20000 dağıtımda 515 tek ♥K, hepsinde kapalı. v936.

### 2026-12-10
- Ana sayfa düğmeleri güzelleşti (kullanıcı): Kulüpler çubuğundaki ⌂ Ana sayfa (`#cvHome`, düz gri) altın hap düğme, solda yeşil yuvarlak içinde 🏠 (`.cvhome`, `.cvhi`); oyun çubuğundaki 🏠 (`#bHome`) de altın, 🏠 yeşil yuvarlakta. Ayrıca kullanıcıya Tek masa için Google E-Tablolar dosyası yapıldı (depoda değil; scratchpad tek/make2.py: tek sayfa, her tur kâğıttaki gibi kart –/N/E/N/E × Puan/N/W/IMP, kalkan/oturan uygulamanın kuralıyla; 12 rastgele oyunda qPlay ile aynı). v901.

### 2026-12-09
- Yönetici → Robotun öğrendikleri: liste ekranın ortasında kesiliyordu (`.learnlist` max-height 65vh) → tam sayfada sınırsız. Kullanıcı sordu: bu notlar oyuncuların değil, robot düzeltmelerinin özeti (`ROBOT_LEARNED`, her düzeltmede yazılır). v900.
- Telefonda bütün pencereler tam ekran (kullanıcı: "genelde tam ekran olsun"; Sosyal Bridge listesi oyun silindikten sonra küçük açılıyordu: `del` → `show()`). Evet/Hayır vb. kısa sorular ortada kutu (`ovsmall`), son düğme satırı ekranın altında. v899.
- Tek masa kurulunca hemen "Oynanıyor" görünüyordu (kullanıcı: bakan herkes açmış gibi görünür): yeni oyunun `sbi` kaydında `pre:1` → listede/girişte görünmez (`seen`), kulüp kartından açan yine aynı oyuna girer (`openClub`); ilk bord kaydedilince kuranın telefonu `qSaveSummary` ile `pre`'yi siler (skoru yoksa özet yazılmaz). Firebase kuralı değişmedi (sbi yalnız kuran yazar → kuranın telefonu kapalıysa oyun o açana dek gizli kalır). v898.
- Sosyal Bridge listesi sadeleşti (kullanıcı: "anlamadım"): üstte kısa yazı (eski uzun Açık/Kapalı salon metni kalktı), her oyunda tür (🪑 Tek masa / 🃏 Takım maçı, `g.q`), 1 günden eski "Oynanıyor" ve 7 günden eski bitmiş oyunlar gizli → "Eski oyunlar (n)" düğmesi (`sb.showOld`). 3 yazı 10 dil. v897.
- Sabit masa telefonunun bekleme ekranında 🔑 TD düğmesi tablette görünmüyordu (kullanıcının tableti, Oslo testi: turnuva kapanınca "Turnuva bekleniyor"da kaldı, çıkış yok gibi): `.tp-screen` min-height 100dvh−110px düğmeyi kutunun dışına itiyordu → min-height kalktı, düğme durum kutusunun hemen altında. Sabit telefon turnuva bitince bilerek bekler (sonraki turnuvada masayı kendisi açar); çıkmak: 🔑 TD → şifre → üstteki 🚶 Gezer yap. kulup-v289.
- Dealer → dağıtma ekranında üstte 🎤 Sesli / 👁 Görsel seçimi (kullanıcı): Görsel'de pusuladaki her yönde o elin 13 kartı (renk renk, `dcamSeeHtml`), board'a konan karta dokununca gri/üstü çizili (`dcamTap`, tekrar dokununca geri), n/13 sayılır, 52'de "✓ Board n" sesli; mikrofon kapalı. Seçim telefonda (`bp-dcmode`). Kart adlarını tanıt hep sesli açılır. 412×860'ta kaydırmasız. 3 yazı 10 dil, kılavuz 10 dil. v896.
- Alanya Briç'e iki eski sonuç yüklendi (kullanıcının ACBLscore fotoğrafları: 5 Aralık 8 çift, 9 Aralık 6 çift): yalnız sıralama + % (her çifte tek özet board `sum:1`, `xmp:[mp,0,top]`, top 84 / 50); el ayrıntısı yok. Sonuç sayfası `sum` board'ları el listesinde göstermez. kulup-v288.
- **📱 BridgeScore: Sabit / Gezer** (kullanıcı): bir turnuvada masa numarasına ilk basışta (`bgPlayerNames` başı → `bsmAsk`, table-play.js sonu) iki büyük düğme: 🚶 Gezer (eskisi gibi; localStorage `bg_bsm:<kulüp>` = `_startedAt`, o turnuvada bir daha sorulmaz) / 📌 Sabit (kulüp şifresi `bmTdAuth` → `tpSet(n)` → masa telefonu). TD → Kulüp ayarları'ndan 📱 Masa telefonları kalktı; Var/Yok (`bm/opt/tp`) artık aranmaz (tpRun). Sabit telefon TD ekranında üstte "📌 Bu telefon: BridgeScore Sabit · Masa n" + 🚶 Gezer yap (`tdcTpOff`). 6 yazı 10 dil, kılavuz 10 dil. v895 / kulup-v287.
- TD → ⚙️ Kulüp ayarları tam ekran (kullanıcı): `tdcClub` modal'a `tdc-full` sınıfı (openModal her açılışta siler), düğmeler ekranı doldurur, Kapat altta. kulup-v286.
- **📱 Masa telefonu** (kullanıcı; her masada kulübün telefonu): TD → ⚙️ Kulüp ayarları → 📱 Masa telefonları: Var/Yok (`bm/opt/tp`) + "Bu telefonu masa telefonu yap" → masa no (localStorage `bg_tp` {c,t}; ilkiyle tp kendiliğinden açılır) / 🚫 çıkar. kulupler `tpRun` (table-play.js sonu, durumsuz: her ekran turnuvanın o anki halinden): turnuva yok/bitti/masa yok ("Bu akşam bu masa yok") bekleme ekranları, dev masa no (`.tp-big`); masa oynuyorsa kilidi alır (başka telefonun kilidi varsa `kicks` → o telefon yalnız izler), 1. turda isim ekranı, sonra isimler hareketten (oynanmış board varsa doğrudan masa). Tur sonu (`tpRoundEndHtml`): her çiftin gideceği masa, board'lar → masa n, bu masaya gelecek çiftler; tur hemen başlamışsa ekran yeni çiftler ▶ Devam'a basana dek kalır (`bg_tp_end`); son board'dan 25 sn sonra kendiliğinden. Ekran kapanmaz (Wake Lock), dakikada bir `bm/ready/tp<n>` {at,b pil,c şarj,q bekleyen} → TD ekranlarının üstünde 📱 şerit (`tpStripHtml`: ✓ / ⚠️ / 🔋); pil <%20 kırmızı "Şarja takın" (`#tpBat`). Kilit: çıkış düğmeleri yerine 🔑 TD (`tpTd` → kulüp şifresi); app.js `tpPhone()` → açılışta doğrudan kulüp, üst çubuk (⌂/Kulüpler) gizli (`body.tpphone`), `closeClubs` (Geri tuşu dahil) masayı yeniden açar. Firebase kuralı değişmedi (`bm/ready` zaten üye yazar). Sahte DB ile Howell 3 masa 2 tur denendi; gerçek telefonda denenmedi. Kılavuz 10 dil. v894 / kulup-v285.

### 2026-12-08
- Tek masa skor ekranında normal skor (kullanıcı: "soran olursa normalde bu olmalı"): puan girilince yeşil kutu `#sbExp` (`expTxt`): "📊 Tabloya göre: KG 26 HCP (Zonsuz) → normalde KG +350 olmalı · Bu skor: KG +3 IMP" (EXP tablosu, bordun zonu). 3 yazı 10 dil. v893.
- 🪑 Tek masa düğmesi kulüp kartında artık yalnız TD açarsa (kullanıcı): TD → Kulüp bilgisi → "BridgePlay'de Tek masa düğmesi" (`bm/info/one:1`, `#tdcOne`; app.js `ui.clubInfo[club].one`). Şu an hiçbir kulüpte açık değil. v892 / kulup-v284.
- Kulüp günü kartı/bildirimi yalnız o kulüpte oynamış oyunculara (kullanıcı): `myClubIds` = masa aldığı (`bg_seat:<kulüp>`) + Tek masa skoru girdiği (`bp-played`, social.js save); kulübü BridgePlay'den açmak artık sayılmaz (`bp-myclubs` okunmaz). Kılavuz 10 dil. v891.
- Kulüp günü bildirimi artık başlamadan 3 saat önce (kullanıcı): Worker cron penceresi 165–180 dk (TTL 3 saat), uygulamanın kendi bildirimi 3 saat; o kulüpte masa almış/kulübü açmış, bildirim izni veren oyunculara. Kılavuz 10 dil. v890.
- Sosyal Bridge listesi (Takım maçı / Tek masa / oyunlar) ve yeni oyun kurulumu tam sayfa (`.sbpage`, büyük düğmeler, Kapat altta; kullanıcının ekranı). v889.
- Tek masa: her tur aynı 4 bord (kullanıcı: döngü 1'den başlasın): ekranda Bord 1–4 (`pb(b)` = (b−1)%4+1; içeride kayıt yine 5, 6…), zon/dağıtan ve beklenen skor da o bordun (5 = bord 1 gibi zonsuz). v888.
- Tek masa: kalkan taraf çift no yerine yön adıyla (kullanıcı): "🚪 Doğu – Batı kalkıyor", kim kalkacak kutusu "Kuzey – Güney kazanırsa → Doğu – Batı" (`sd`); oturan yine "Çift n". v887.
- Tek masa: 4. bord kaydedilince kim kalktığı gösterilmiyordu (kullanıcının ekranı: doğrudan El 5'e geçti) → tur bitince büyük kutu (`sb.qEnd`, `.qend`): 🔔 Tur n ✓, sonuç, 🚪 kalkan / 🪑 oturan, yeni KG/DB, OK; skor ekranında "KG: Çift 1 · DB: Çift 2" (`.qfs`). v886.
- Tek masa (kullanıcının ekranı: 2 bordda "Şu an kalkıyor" çıktı): tur ortasındaki rozet kalktı, kutu "Bord n bitince kim kalkacak" (kalkış yalnız 4 bord bitince). Skor zona göre denetlenir (`scoreFits`: puanı alan tarafın kendi kontratı yapılmış — kendi zonu — ya da rakibin batışı — rakibin zonu; bütün seviye/renk/X/XX/löve `E.scoreOf`'tan); olmayan skorda Kaydet kapalı + "620 bu elde olamaz: zonu kontrol edin" (`scHint`). Bütün Tek masa oyunlarında. v885.
- Tek masa: kim kalkacak gösterilir (kullanıcı): kırmızı kutu "🚪 Kim kalkacak: Çift 1 kazanırsa → …, Çift 3 kazanırsa → …, Berabere → …" (`upIf`), bu turun şimdiki IMP'sine göre kalkacak çiftin kutusunda "🚪 Şu an kalkıyor"; bekleyen yoksa "Kimse kalkmaz". v884.
- Tek masa'da isim yok (kullanıcının ekranı: Ekle isimsiz çalışmıyordu): düğmeye basınca form açılmadan oyun kurulur (Çift 1 Kuzey–Güney, Çift 2 Doğu–Batı; `qName` boşsa "Çift n"); ➕ Çift ekle oyunun ortasında büyük düğme, isimsiz, her an (yeni çift o turdan itibaren sıranın sonunda); büyük ▶ Devam et · Board n (sıradaki girilmemiş el); ekran tam sayfa (`sbfull`). v883.
- Tek masa'da onay yok (kullanıcı): skor kaydedilince `ok:true`, kısa yazı "Board n: KG +x IMP", hemen masa ekranına (sıradaki el); kayıtlı skoru artık yalnız kuran kişi düzeltir (Firebase kuralı). v882.
- Tek masa ilk açılış (kullanıcının ekranı: çift listesi istemedi): yalnız dört kişi Kuzey/Güney/Doğu/Batı (boşsa yön adı), çift 1 = KG, çift 2 = DB; başka çift gelirse oyunda ➕ Çift ekle, gelmezse dördü devam eder. v881.
- Tek masa anonim (kullanıcı): oyun kulübün adıyla görünür (ad kutusu yok, `m.n` = kulüp adı, `byn` boş; başlık "Tek masa · kulüp · tarih"), kuran kişinin adı hiçbir yerde yok; yeni oyunu yalnız BridgePlay üyesi kurar (`myKey()` yoksa "Önce isminle giriş yap"). Skoru herkes girer. v880.
- **🪑 Tek masa (sırayla)** (kullanıcı; Paşabahçe'deki tablo): her kulüp kartında Kulüp bilgisinin üstünde, herkes kullanır (`SB.openClub`, social.js `m.q`, `m.pq` çiftler {a,b,r}). 4 el bir tur, puan eski Tek masa hesabı (`EXP`/`oneOf`, 21+ puanlı taraftan beklenen skor). Tur bitince (`qPlay` tekrar oynatır): IMP'si düşük çift kalkar, sıradaki oturur; üst üste 2 kez kazanan da kalkar (kural B); berabere: daha uzun oturan kalkar; bekleyen yoksa (2 çift) aynı çiftler sürer. Ekranda son tur sonucu, KG/DB, 🔥 seri, "Sırada:", ➕ Çift ekle (düzenleyen; sıranın sonuna), Turlar, Sıralama (IMP, kazanılan tur, tur), 🏁 Bitir. Özet `sbi/<id>/{res,nr,club,q}` (düzenleyenin telefonu her turda yazar) → kulüp Sonuçlar'da ayrı 🪑 Tek masa sekmesi (`oneLoad`, results-page.js); turnuva arşivine/reytinge girmez. Sahte DB ile 3 tur + ekleme denendi. v879 / kulup-v283.
- Oslo Bridge Club'ın turnuva verisi silindi (kullanıcı: eski eller ve sonuçlar): yeni elle çalışan Action `.github/workflows/club-clean.yml` (girdi: kulüp id; FIREBASE_DB_SECRET ile bm/{state,pairs,boards,movements,logs,approvals,hands,dd,ready,kicks,tdcalls,tableLocks,boardLocks,archives,teamArch} + gate/live/<id> siler; info/logo/şifre/üyeler kalır). Çalıştırma: `gh api -X POST repos/Servetsvm/bridge/actions/workflows/club-clean.yml/dispatches -f ref=main -f 'inputs[club]=<id>'`. Oslo'da kalan: yalnız bm/info. Yedek yalnız oturumun scratchpad'inde (oslo/).
- Dealer: TD şifresi girilince eller artık kendiliğinden gönderilmez (kullanıcı: "turnuvaya eklemediği sürece eklemesin"); yalnız 🏛 Süren turnuvaya gönder'e basıp onaylayınca. Kodda başka otomatik gönderme yolu yok (bm/hands'e yalnız dealerSend, TD'nin el dosyası yükleme ve eski otomatik board düğmesi yazar). v878.
- Dealer → 🏛 Süren turnuvaya gönder yalnız TD (kullanıcı; Oslo'da eller Dealer'dan gelmişti): `dealerTdOk` (kulüp sahibi `info.owner` ya da yönetici hemen), diğerlerine kulüp şifresi kutusu (`.dl2pw`) → `csess/<uid>` {club,pw} (DB şifreyi kontrol eder; yanlışsa "Yanlış şifre"). 4 yazı 10 dil, kılavuz TR/EN/NO. Oslo'nun 8.12 turnuvası incelendi (DB okunabildi): 5. turda yalnız Masa 1 skor girdi → bgQuickFinish bitirdi (v282'de düzeldi); 2. ve 6. çift aynı isim. v877.
- Oslo Bridge Club'da bir masa hiç oynamadan turnuva bitti (kullanıcı): `bgQuickFinish` (core.js) skoru olmayan masayı hiç saymıyordu (Sosyal Bridge'in 10 masası için yazılmıştı) → artık Howell/Mitchell'de her masa sayılır (hayalet çiftin masası hariç), Sosyal Bridge'de bu turda alınmış (kilitli) masa da sayılır. Kullanıcının ikinci sorusu (el dosyası yüklenmeden sonuçlarda eller): DB okunamadı, neden kesin değil; `adminSetup` artık eski turnuvanın ellerini silmeden önce state'i yeniden okur (eski eller yeni turnuvada kalmasın). Ekran görüntüsü istendi. kulup-v282.
- "Masanız" ekranında yanlış masa çıkınca (kullanıcının ekranı: Masa 2) altında "Yanlış masa mı? Masanı seç:" + bütün masa numaraları (boş yeşil, alınmış kırmızı 📱 ad; `keysHtml`): boş masaya basınca şifresiz `bgSwitchTable` — bu telefonun bu turdaki kilidi silinir, `bg_seat` unutulur, `_bgFree` → isim ekranı. 🔑 TD: başka masa seç altta duruyor. 10 dil. kulup-v281.
- Masa numaraları renkli (kullanıcı): boş masa yeşil (`.bm3-key.tfree`), alınmış masa kırmızı + "📱 ad" (`.tbusy`) — kulübe giriş ekranı (`renderEntry`) ve masa no ekranı (`bgPlayerEntry`), bütün kulüplerde. kulup-v280.
- Kulübe girişte "MASA NO" altı boştu, yalnız 🧑‍⚖️ TD vardı (kullanıcının ekranı, Oslo Bridge Club): `renderEntry` (club-auth.js) alınmış masaları gizliyordu ve masa sayısı yalnız `gate/live` `tb`'den geliyordu. Artık alınmış masalar da gri kare + "📱 ilk ad" (basınca masa sayfası → `bgTakenTap`/"başka telefonda"), `tb` yoksa turnuvanın `tableCount`'u. Asıl neden (tb boş mu, hepsi alınmış mı) DB okunamadığı için bilinmiyor. kulup-v279.
- BridgeScore'da yalnız ilk ad (kullanıcı: isimler çok uzun): `bgFirst` / `bgPairFirst` (table-play.js) — isim ekranı (oyuncu ve TD), tur sonu pusulası, oynayan seçimi, masa ekranındaki KG/DB satırı, bekleme ekranındaki rakip, sonraki tur satırı. Kayıtlı adlar (pairs, sonuçlar) tam kalır. kulup-v278.
- Tur sonu ekranında kim skor girecek (kullanıcı: "o masaya gidince BridgeScore'u kim kullanacak?"): rehberde 📱 satırı (`.mg2-bs`) — bu telefonun çifti masada kalıyorsa "bu telefonda kalır", yeni masada kalan başka çift varsa "o masada kalan çiftin telefonu", yoksa "o masayı ilk açan telefon" (kural değişmedi: kalan çiftin telefonu masayı hemen kilitler, yoksa ilk açan alır). 3 yazı 10 dil. kulup-v277.
- Tur sonu ekranı sadeleşti (kullanıcı: çok karışıktı; masadaki isim ekranı gibi olsun): `bgMoveGuideHtml` → üstte 🔔 Tur n Tamamlandı!, büyük "➜ Git / Bu masada kal · Masa n · Tur r" (`.pe-tno`), altın Boardlar kutusu (`.pe-boards`), yeni masanın dört oyuncusu pusulada (`.pe-table`, ortada yeşil Masa n; kendi çiftin altın çerçeve `.mg-me`), küçük "📦 Boardlar → Masa m" satırı, büyük OK. KG/DB çift kartları, "Bu masa" kutusu ve sıralama bu ekrandan kalktı. Sahte veriyle 412px denendi. kulup-v277.
- iPhone'da kurulum kolaylaştı (kullanıcı; Apple tek dokunuşla kurmaya izin vermiyor, App Store önerilmedi): `instGo` tarayıcıya göre — Safari: "WhatsApp'tan mı açtın? önce sağ alttaki 🧭" kutusu + 3 büyük adım (yeni iPhone'da Paylaş ⋯ içinde) + ekranın altında zıplayan büyük ok "Buraya dokun" (`.instarrow.bottom`; iPad'de üstte); Chrome/Edge/Firefox (CriOS/EdgiOS/FxiOS): sağ üstteki Paylaş + üstte ok (eski "önce Safari'de aç" uyarısı kalktı); Instagram/Facebook vb. uygulama içi tarayıcı: uyarı + ⋯ → Safari'de aç + 📋 Bağlantıyı kopyala (`#instCopy`). 8 yeni yazı 10 dil. iPhone UA ile ekran görüntüsü; gerçek iPhone'da denenmedi. v876.
- Yönetici → Tüm oyuncular (kullanıcının ekranı): ✉️ Herkese mesaj başlığın sağında (`.plhead`), liste sayfanın kalanını doldurur (alttaki boşluk kalktı); mesaj yazma sayfasında yazı kutusu sayfayı doldurur (`.pmbig`). v875.

### 2026-12-07
- Evet/Hayır soruları (`askYes`, ör. Masadan kalkılsın mı?) büyük düğmeler: yan yana, 64px, yeşil Evet / kırmızı Hayır (`.row2.yesrow`; kullanıcı). v874.
- Online masada misafirin 🚪 Kalk düğmesi (kullanıcının ekranı: küçük simgeydi) telefonda da büyük kırmızı "🚪 Kalk" (yazısıyla; ev sahibinin 🚪 Masayı kapat da). css `#nLeave/#nStop`. v873.
- Açık masaya oturulamama için çare (kullanıcı: "istek gelmeden otursun" — açık masada onay zaten yok; sorun ev sahibinin adresinin sağırlaşması): `slotCheck` (keepSlot'tan, dakikada bir, ekran açıkken) telefon ikinci bir PeerJS bağlantısıyla (`st.probe`) kendi odasını `metadata:{probe:1}` ile çalar; 10 sn'de `connection` gelmezse (`st.slotSeen`) oda bırakılır, yeni oda alınır (`slotErr 'deaf'`), hemen `Cloud.beat()`. Masa sahibi/misafirken oda bırakılmaz. P2P burada denenemedi; smoke geçti. v872.
- Açık masaya oturulamıyor (kullanıcı; Nora → Hero): DB `online/nora/jl` = room-1'e "could not be reached", `ice:''` (hiç ICE durumu yok = Hero'nun telefonu teklife hiç cevap vermedi), `online/hero/ji` boş (istek Hero'ya ulaşmadı), Hero `tbi.k:1`. P2P burada denenemez (0.peerjs.com proxy'de kapalı). Teşhis eklendi: her online kayıtta `rs` = telefonun oda no + bağlantı servisi durumu (o açık / d kopmuş / x yok edilmiş), odaya bağlantı gelince `ji {from:'?', c:1}` (hello'dan önce). Sıradaki: kullanıcı yeniden denesin, `online/hero/rs` ve `ji`'ye bak. v871.
- Öğrenme raporu çoğaldı (kullanıcı): deklarasyon dersleri robot masalarının hepsinden yazılıyordu, bilerek saldırgan/temkinli oynayan masalar (`FIELD_AGG` ±1, masaların ~%60'ı) dahil → 18 "fazla teklif"in çoğu onlardan. Artık yalnız normal masalar (`simulateTable` sonucu `agg`, `bidLessons` agg≠0 atlar); kayıtta robot sürümü `rv` (ROBOT_LEARNED[0].v), rapor eski sürümlü telefonların derslerini saymaz (düğmeyle gösterilir). El 15'teki 2♥ X – 3♦ pas bugünkü ve eski motorlarda yeniden üretilemedi (hep 6♦); DB okuma izni yok. v870.
- Azok yüklendi ama DD yoktu (kullanıcının ekranı; telefondaki dd.js çok yavaş, uygulama kapanınca yarım). Yükleyici artık el dosyasındaki PBN `[OptimumResultTable]` tablosunu okur (`impOrt` → `dd[b]={t, par: BGDD.par}`), yalnız tablosu olmayan board'lar arkada hesaplanır. Kullanıcıya DD'li PBN gönderildi (scratchpad azok/ort.js, motorun DD'si = PDF). Aynı ad + tarihle yeniden yükleme eski kaydın yerine geçer. kulup-v275.
- Kullanıcı "Eski turnuvalar"ı bulamadı: TD menüsünde (açılır liste) hiç yoktu (`hist` yalnız kodda). Artık menüde 📜 Eski turnuvalar ve ⬆ Dışarıdan turnuva yükle (`!ext`), ayrıca Kayıtlar'daki Eski turnuvalar başlığının altında düğme. kulup-v274.
- **⬆ Dışarıdan turnuva yükle** (kullanıcı: Azok'un başka programla oynadığı 6_aralik_pazar): TD → Menü → Eski turnuvalar (Kayıtlar) altında düğme (`tdcImportOpen`, td-console.js): sonuç dosyası (sekmeyle ayrılmış .txt, "Rank…PairId…Names" çift tablosu + "Board Table Round PairId_NS PairId_EW Contract Declarer Result Lead Score_NS Score_EW MP_NS MP_EW" board tablosu; utf-8 değilse windows-1254, `extParse`) + el dosyası (`readDealFile`: PBN/LIN/DLM…), ad (PBN Event) ve tarih (dosya adındaki YYYY-MM-DD) → `archives`'a kayıt (`state._imported`, çiftler `p<n>`, movement howell). Board'larda dış programın MP'si `xmp:[ns,ew,top]`: `calcMP` (core.js) ve sonuç sayfası (`collect`) onu kullanır → tek masada oynanan board %50 sayılır, yüzdeler dosyayla aynı. DD kayıttan sonra arka planda (`impDD`, dd.js; 5 board'da bir kaydedilir; yavaş: el başına birkaç sn, bazı ellerde dakikalar). PDF okunmaz (PBN gerekir). Azok dosyalarıyla sahte DB'de denendi: 61,11 / 61,11 / 42,59 / 33,33. Azok'un gerçek PDF'i (2 sayfa, 40 el) PBN'imle kart kart aynı. Yüklemeyi TD kendisi yapar (DB yazma iznim yok). 10 dil. kulup-v273.
- Öğrenme raporundan robotlar (kullanıcı raporu yapıştırdı, scratchpad h/why.js ile yeniden oynatıldı): (1) 1♣–(1♦)–X artık iki majörde 4+ (`both1`), tek 4'lü majör 1 seviyesinde (`Natural: 4+`); (2) `generic`: ortak renk söylememiş (cezalı X) + uyum yok + 0-3 HCP → kısalık puanıyla davet yok (el 221: 3♠ yerine pas). Denenip atılan: 1m–1SA–2m sonrası 3m daveti (−168), 0-5 HCP genel davet kesmesi (−288). cmpold 6 sistem × 20000 × 2 deste (seed 7, 11): 969 kontrat, +1106 IMP, 12'si artı. ROBOT_LEARNED v869, ROBOT_FIX_AT 2026-12-07 08:55 UTC. v869.

### 2026-12-06
- Kayıtlı el dosyalarında "🎲 2/1 · 7 Ara 02:34" kalıyordu (kullanıcının ekranı): v867'den önce kendiliğinden kaydedilmiş eski set. `dlrSets` artık 📂 olmayan ve `DLR_AUTO_END`'den (2026-12-06 23:45 UTC) eski setleri göstermez. v868.
- Dealer gözden geçirildi (kullanıcı: ekran taşıyor, silinen "2/1" geri geliyor): (1) 🎲 Elleri dağıt artık telefona kaydetmez; el menüsündeki yeşil şeritte 💾 Hafızaya al (`dlrKeep` düğmesi) ile saklanır; aynı dosya yeniden açılınca tek kayıt. (2) Sıkı düzen: açıklama yazısı kalktı, El sayısı/İlk board/Sistem tek satır, Kayıtlı dosyalar + Dosya aç tek kartta, turnuvaya gönder Dosyaları kaydet'in altında (turnuva yoksa hiç görünmez). 412×830 ve 360×700'de bütün Dealer ekranları kaydırmasız sığıyor. (3) Kart adlarını tanıt ekranı: ilerleme çubuğu, büyük kart, düğmeler yan yana; tanıtırken üstteki ipucu ve alttaki board Geri/Sonraki gizli. Kılavuz 10 dil. v867.
- Dealer ekranları yeniden tasarlandı (kullanıcı: "en güzelini sen yap"): başlık (yeşil 🃏 kutu + kulüp adı), her adım beyaz kart (`.dl2card`, `.dl2h` simge kutusu), altın büyük 🎲 Elleri dağıt (`.dl2main`), kayıtlı dosyalar satır (simge, ad, tarih, ›, ince kırmızı 🗑), dosya aç kesikli kutu; el menüsünde "16 board hazır" yeşil şerit, büyük yeşil 🎤 Sesli dağıt kartı (beyaz mikrofon dairesi) + içinde 🎓 Kart adlarını tanıt, dosya türleri dörtlü seçim kutuları (✓ rozet), yeşil Dosyaları kaydet. Gece modu da. `.sheet .btn:not(...)` beyaz kuralı yüzünden düğme renklerinde !important. v866.
- Dealer menüsünde 🎤 Sesli dağıt'ın altında 🎓 Kart adlarını tanıt düğmesi (`dlrVTeach` → sesli ekranı tanıtma modunda açar; kullanıcı: menüde göremedi, düğme yalnız sesli ekrandaydı). v865.
- ✋ **Kartlara dokunarak dağıt tamamen silindi** (kullanıcı): Dealer'da yalnız 🎤 Sesli dağıt; menü düğmesi `dlrTap`, sesli ekrandaki ✋ Kartlara dokun (`dcMan`), 52'lik ızgara (`dcamGrid`, `.dcgrid` CSS) kalktı; `dcamOpen(i)` hep sesli. Yanlış duyulan kart elle konamaz (🎓 Kart adlarını tanıt kalır). Kılavuz 10 dil. v864.
- Dağıtırken ekran kapanmaz (kullanıcı: kart okurken ekran koruyucu çıkmasın): sesli/dokunarak dağıt açılınca `dcamWake(true)` (Wake Lock `screen`), kapanınca bırakır, uygulamaya dönünce yeniden ister. Sahte wakeLock ile denendi. v863.
- 📷 **Kamerayla dağıt tamamen silindi** (kullanıcı; fotoğraftan el okuma `js/photo.js` duruyor): Dealer menüsünde yalnız 🎤 Sesli dağıt ve ✋ Kartlara dokunarak dağıt; `dcamStart`, kamera döngüsü, 🎓 Desteyi tanıt (`DTEACH`, `bp-deck2`), `DCAM_ANG` ve kamera CSS'i kalktı, `dcamOpen(i, mode)` hep kamerasız. Kılavuz 10 dil. Kayıtlı el dosyalarındaki "🎲 2/1" kendiliğinden değil: her 🎲 Elleri dağıt seti seçilen sistemin adıyla saklanır (`dlrKeep`). v862.
- 🎤 Sesli dağıt "sinek un"u okumadı (kullanıcının ekranı): "un" hem "on"a hem "üç"e (uc) tek harf uzaktı → kararsız. Artık uzaklık puanlı (`vDist`): aynı türden harf değişimi (sesli↔sesli, s/z, k/g, t/d, p/b, f/v, m/n) 1, başka tek harf 2; her yerde en yakın ad kazanır, eşitlikte yine yok sayılır. Test: "sinek un" ♣10, "maça uç" ♠3 + önceki 35 söyleyiş. v861.
- 🎤 Sesli dağıt "maje 4"ü okumadı (kullanıcının ekranı): ikinci (yakın/önek) turda rakamlar hiç eşleşmiyordu. Artık o turda rakam tam, kelime tam ya da tek harf farkla (`vParse`). Test: "maje 4" ♠4, "kuba 10" ♥T, "sine 7" ♣7, "kao 2" ♦2. v860.
- 🎤 Sesli dağıt (kullanıcı: telefon "maça"nın ç'sini, "karo"nun o'sunu bazen duymuyor; ilk iki harften tanısın): `vNorm` artık aksansız (ç→c, ş→s, ı→i, ü→u, ö→o, ğ→g, ø, æ, ł, œ), ve tam eşleşme yoksa renk ilk iki harfinden (`vSuitPre`: ma maça, ku kupa, ka karo, si sinek; başka rengin adıyla aynı başlayan önek yok sayılır, kart adı olan kelime renk sayılmaz). Test: "maa as" ♠A, "kao vale" ♦J, "kuba sekiz" ♥8, "sine dort" ♣4 + önceki 20 söyleyiş. v859.
- 🎤 Sesli dağıt "sinek as"ı duydu ama ❓ gösterdi (kullanıcının ekranı: tanıtmada as "az" diye kaydedilmişti, sözlük yalnız tanıtılan adlardı). Artık her dilin yerleşik kart adları (`VDEF`, zh hariç; `vNames` = tanıtılan + yerleşik), dile göre küçük harf (`toLocaleLowerCase`), tam eşleşme yoksa tek harf farkı (`vNear`, yalnız tek öğeye yakınsa: "az" → as, "ass" → as). Yerleşik adı olan dilde tanıtma artık zorunlu değil (düğme duruyor), örnek "maça as". Test: 20 söyleyiş TR/NO/EN doğru, "Doğu"/"merhaba" yok sayıldı. Kılavuz 9 dil (zh: tanıtma gerekli, değişmedi). v857–v858.
- 🏛 Kulüp günü bildirimi **uygulama kapalıyken de** (kullanıcı): uygulama, bildirim aboneliğiyle (`/push/sub`) oyuncunun kulüplerinin turnuva günlerini yollar (`cd: [{i,n,a,s:[[d,'HH:MM']]}]`, en çok 3; `tz` = kulübün Kulüp bilgisi saat dilimi; değişince `SET.pushCd` → yeniden abone). Worker bunu abonelik anahtarının KV metadata'sında tutar (`clubDayMeta`, ≤900 bayt) ve **15 dk'da bir cron** (`wrangler.toml [triggers]`, `scheduled` → `clubDayPush`: tek `list`, anahtar okumadan) başlangıca 105–120 dk kalan telefonlara boş push; `last` = `{kind:'clubday', n, t, a, c}`. sw.js `CLUBDAY` 10 dil, etiket `bridge-clubday-<kulüp>` (uygulamanın kendi bildirimiyle aynı → iki kez çıkmaz). Yalnız bildirim izni veren oyunculara. Sahte KV ile denendi (110 dk → gitti, 125 dk → gitmedi, kulüpsüz abone → yok); gerçek telefonda denenmedi. v856.
- 🏛 **Kulüp günü hatırlatması** (kullanıcı: Bridgekafe Askim için .ics yerine "BridgePlay kendisi hatırlatsın"): oyuncunun kulüpleri = masa aldığı (`bg_seat:<kulüp>`) + BridgePlay'den açtığı (`openClubs` → `myClubsAdd`, localStorage `bp-myclubs`), en çok 6 (`myClubIds`). Açılışta/10 dk'da bir/ekrana dönünce `clubDayCheck`: o kulüplerin `bm/info/sch`'inde bugün (başlangıçtan 3 saat sonrasına dek, `clubToday`) → ana sayfanın en üstünde kart `#hClubDay` "Bridge i kveld kl. 18:00 – Bridgekafe Askim · 📍 adres" + Kulübe git / Bugün değil (`bp-clubday-x`); bildirim izni varsa başlamadan 2 saat önce günde bir bildirim (`bp-clubday-n:<gün>:<kulüp>`). Uygulama tamamen kapalıyken bildirim YOK (sunucu zamanlaması gerekir: GitHub Action + Worker push; kullanıcıya soruldu). Sahte DB + sahte saatle denendi. Kılavuz 10 dil. v855.
- 🃏 Dealer düğmesi kulüp kartında artık her zaman değil (kullanıcı: Bridgekafe'de devamlı çıkıyordu): Convention Dealer gibi yalnız TD açarsa — TD → Kulüp bilgisi → "BridgePlay'de Dealer düğmesi" (`bm/info/dl:1`, `#tdcDl`; app.js `ui.clubInfo[club].dl`). Şu an hiçbir kulüpte açık değil. Kılavuz 10 dil. v854 / kulup-v272.
- Sesli dağıt: ilk kart (A♣ → Doğu) gösterildi, sonraki kart duyulmadı (kullanıcının telefonu). Büyük olasılıkla telefonun yön söylemesi Android'de dinlemeyi takıyordu: artık yön mikrofon kapalıyken söylenir (`vSay`: dinleme abort → `dcamSay(t, done)` konuşma bitince/süre dolunca → `vrecStart`), takılan dinleme için bekçi (`v.wd`, 3 sn'de bir; 12 sn'de ne duyan ne biten dinleme yeniden kurulur). Sahte mikrofonla (her sonuçtan sonra biten, aynı anda tek dinleme): 6 kart art arda + takılma sonrası yeniden duyma. Gerçek telefonda denenmedi. v853.
- **🎤 Sesli dağıt** (kullanıcı: kartı ben söyleyeyim, telefon yönü söylesin/göstersin; dile göre önce tanıtma; tam sayfa, kart yönün üstünde): Dealer menüsünde `dlrVoice` → `dcamOpen(0,'voice')` (`DCAM.voice`, kamera yok), Web Speech `SpeechRecognition` (`vrecStart`, ekran dili `dcamLang`, kendini yeniden başlatır, `vrecStop` dcamStop/dcamOpen'da). Önce o dilde 🎓 Kart adlarını tanıt (`VITEMS` 4 renk + 13 kart, telefonun duyduğu gösterilir → ✓ Doğru — sonraki / ↻ / Atla → 💾 Hafızaya al; localStorage `bp-voice` {dil:{s0..s3,r0..r12:[duyulanlar]}}); tanıtma sırasında telefon konuşmaz (mikrofon kendini duymasın). `vParse`: duyulan metinde birbiriyle örtüşmeyen en uzun renk + kart adı (2–10 rakamları her dilde), yön adları (telefonun kendi sesi) yok sayılır, anlaşılmazsa ortada ❓ "…". Pusula sayfayı doldurur (`.dcbig.voice`), kart gittiği elin kutusunda yön adının üstünde büyük. Ses: `dcamSay` Android için sağlamlaştı (utterance saklanır, resume, dile uygun ses, cancel sonrası 80 ms), ilk dokunuşta `dcamSpeechUnlock` (kullanıcı: kamera dağıtımında ses kesildi; neden kesin değil). Kayıtlı el dosyaları satırı tek satır (🎲 yeni / 📂 dosyadan). Sahte mikrofonla denendi (Maça As → A♠ Güney); gerçek telefonda denenmedi. Kılavuz 10 dil. v852.
- 🎓 Desteyi tanıt kenar çizgisini yakalıyordu (kullanıcının ekranı: A♠ köşesi ~-60° eğik, "Telefonun gördüğü" iki çapraz çizgi): artık açılar 15°'de bir (`DCAM_ANG` 24 açı); öğretmede her açıda okuma da yapılır, en emin okunan açı (d<110) seçilir (`best.d`), okunamazsa eski köşe boyu kuralı; dolgusu %12'den az köşe (ince çizgi) atılır. Sahte kamera (kullanıcının iki resmi): ikisinde de A + ♠ şekli. v851.
- Kamera eğik kartı okumuyordu (kullanıcının ekranı: A♠ köşesi 45° eğik, Desteyi tanıt ince çizgi yakaladı): artık her bakışta son okunan açı + 16 açıdan (`DCAM_ANG`: her 90°, 45°, 30°) sırayla iki açı denenir (`draw(a)`, `cam.ang`); öğretmede en büyük köşe, ondan da en sıkı kutusu olan açı (`L.best`). Sahte kamera (kullanıcının resmi): okuma A♠ 45°, öğretme doğru A + ♠. Kulüp TD → Boardlar'dan 🎲 Board'ları otomatik oluştur düğmesi kalktı (kullanıcı; td-console handsHtml + admin-panel-2; kod `adminAutoBoardsOpen` duruyor). v850 / kulup-v272.
- 🎓 Desteyi tanıt onaylı (kullanıcı: bazen yanlış okuyordu): iki karede aynı köşe → `L.pend`, ekranda istenen kart + telefonun gördüğü rakam/işaret şekli (`dcamBitsImg`, 12×16 bit resmi); ✓ Doğru — sonraki kart (`dcamTeachAnswer(true)`) ya da ↻ Hayır, yeniden oku; 16 kart bitince 💾 Hafızaya al (`dcamTeachSave` → `bp-deck2`, `Photo.setDeck`), eskiden kendiliğinden kaydediyordu. Sahte kart resimleriyle denendi (uygulamanın Q♠ resminde köşe bulunamıyor, Atla). v849.
- Dealer → 🎲 Yeni eller (kullanıcı): **Sistem** seçimi + **Konvansiyonlar** (açılır liste, `pfConvList` Convention Dealer ile ortak; boşsa sıradan rastgele) → her board'da seçilen konvansiyon robotların deklarasyonunda çıkar (`pfBoard`, olmazsa o konvansiyonu oynayan sistem, yine olmazsa rastgele el), deklarasyon PBN'de. Her set (yeni ya da açılan dosya) telefonda saklanır (`dlrKeep`, localStorage `bp-dlrsets`, en çok 30): 💾 Kayıtlı el dosyaları → aç (dağıt / dosya / turnuvaya gönder) ya da 🗑. 4 el SAYC+Stayman denendi. Kılavuz 10 dil. v848.
- **🃏 Dealer → 📷 Kamerayla dağıt** (kullanıcı: eski kulüp kamerası gibi): menüde `dlrCam` → `dcamOpen(i)` (app.js, `DCAM`): arka kamera, 350 ms'de bir `Photo.readCardsCanvas`, aynı kart iki karede → `dcamPlace`: büyük kutu kart + ➜ el (el rengiyle), titreşim, el adı sesli; her elin n/13 sayısı, 52 kart → "El n dağıtıldı" + sonraki board; ✋ Kartlara dokun = 52'lik ızgara (kamera açılmazsa kendiliğinden). Kapatınca/Bordlar'a dönünce kamera kapanır. Test: sahte kamerada uygulamanın ♠9 kartı → "➜ Güney"; gerçek kartla gerçek telefonda denenmedi. Kılavuz 10 dil. v838.
- Kullanıcının telefonunda (Xiaomi) "Kamera açılamadı" çıktı, neden bilinmiyor: artık `dcamStart` önce arka kamera (ideal), sonra `facingMode`, sonra `video:true` dener; olmazsa nedeni (izin kapalı → kilit simgesi / Ayarlar → Chrome → İzinler → Kamera; meşgul; kamera yok) + hata adı (ör. NotAllowedError) + 📷 Kamerayı yeniden aç (`dcRetry`). Kullanıcının hata adını söylemesi bekleniyor. v839.
- Dealer menüsünde ✋ **Kartlara dokunarak dağıt** (kullanıcı: kamerasız tam ekran seçenek): `dlrTap` → `dcamOpen(0, true)` (`DCAM.noCam`: kamera kutusu yok, kamera açılmaz, büyük 52'lik ızgara `.dcgrid.big`, sonraki board'larda da kamerasız). v840.
- Kamera/dokunma ekranında el kutusu masa gibi (kullanıcı: "Kuzey, kuzeyi göstersin"): `dcamInfo` pusula düzeni (Kuzey üst, Doğu sağ, Güney alt, Batı sol, ortada kart), kartın gittiği el kendi yerinde dolu renkle büyür, her kutuda n/13. v841.
- Kartlara dokunarak dağıt ekranı tam ekran (kullanıcı: kartlar büyük): `.dcgrid.big` kalan yüksekliği doldurur (satırlar flex:1, kart yazısı 21px). v842.
- Pusuladaki her el kutusunda Zonda (kırmızı) / Zonsuz (yeşil) ve dağıtan (`.dcv`, `vulTag`/`dealerOf`; yeni anahtarlar 'Vul', 'Not vul' 10 dil). v843.
- Kullanıcının telefonu NotAllowedError (eski kulüp kamerası açılıyordu; aynı site → büyük olasılıkla ilk soruda engellendi, Chrome hatırlıyor). `permissions.query('camera')` denied ise adım adım: Chrome → ⋮ → Ayarlar → Site ayarları → Kamera → servetsvm.github.io → İzin ver. v844.
- Kamera kullanıcının gerçek kartını (♠3, yan duran, başka deste) okumuyordu: (1) kamera beyazı mavi görüyordu → `whiteBalance` (photo.js fromCanvas, `cam:true`); (2) ince/bulanık baskı → glyphs soft=2 (kamera); (3) yan kart → her karede düz + 90° okunur; az emin (d 60–100) kart 3 karede, her kare başka büyüklükte (1000/900/1100) aynı okunmalı; döngü setTimeout 200 ms. Ama bu destenin 3'ü yerleşik şablonlarla J♠ okunuyordu → **🎓 Desteyi tanıt** (`DTEACH` 16 kart: ♠A…2, ♥A ♦A ♣A; `Photo.cornerCanvas` en büyük köşe, iki karede aynıysa öğrenir; `localStorage bp-deck`, `Photo.setDeck` → kamera karelerinde yalnız kendi şablonları). Test: kullanıcının ♠3'ü öğretilince 6 büyüklükte doğru. Gerçek telefonda denenmedi. v845.
- Kullanıcı denedi, olmadı (yakın tutulan ters J♥ köşesi 3♥ okundu; öğretilen deste büyük olasılıkla bozuk: büyük harfler `h > W/6` ile atılıyordu). Artık kamerada büyük harf kabul (`W/2.2`), her kare 4 yönde okunur (0/90/180/270, emin okumada durur), boyutlar 720/640/800, kendi deste şablonları yerleşiklerle birlikte (daha yakın olan kazanır), anahtar `bp-deck2` (eski kayıt yok sayılır), Desteyi tanıt isteğe bağlı + ipucu "kartın bir köşesini yaklaştırın". Kullanıcının fotoğrafları: J♥ köşe d≈30, A♥ (yan kart) d 22 her boyutta. v846.
- Dealer menüsünden "🃏 Kartları board'lara koy" (`dlrPut`, el el gösteren ekran) kalktı (kullanıcı); kalan: 📷 Kamerayla dağıt, ✋ Kartlara dokunarak dağıt. Kod (view 'hand', dealerStep) duruyor. Kılavuz 10 dil. v847.
- **🃏 Dealer** (kullanıcı: telefonu turnuvadan bağımsız dağıtma makinesi gibi; kulüp kartında, her zaman görünür): `dealerOpen(club,name,live)` (app.js, `DLR`, tam sayfa `data-ov="dealer"`): 🎲 yeni eller (sayı + ilk board, `E.shuffle`) ya da 📂 el dosyası (PBN/LIN/DLM/DUP/BRI/DGE: `kulupler/dealfiles.js` fetch + `new Function` içinde okunur, app'in kendi `readDealFile`'ı ezilmesin diye) → 🃏 Kartları board'lara koy (Board n · Kuzey/Doğu/Güney/Batı büyük, dağıtan/zon, ‹ Geri / sonraki ›), 📥 dosya (PBN/DLM/DUP/BRI, `pfWrite`; PBN artık deklarasyonsuz el yazabilir), 🏛 süren turnuvaya gönder (isteğe bağlı, yalnız turnuva varken; `gate/clubs/<id>/bm/hands` + dd boş, sonra bu telefonda `kulupler/dd.js` işçisi DD'yi hesaplayıp `bm/dd`'ye yazar). Test (Playwright, 412px): 16 el üret → PBN kaydet → geri yükle aynı eller; sahte DB'ye gönderme + DD 4 el. Gerçek turnuvada denenmedi. Kılavuz 10 dil. v837.
- **Dealer makinesiz İsviçre sade haliyle geri geldi** (kullanıcı; Takım İsviçre yok): 4333273'ün yalnız makinesiz kısmı. TD Yeni turnuva → İsviçre (kulüpte) → "🃏 Dealer makinesi var" kutusu boş (varsayılan) = `state._shareB`: masalar ikişer (tek sayıda masada son üçü) tek board takımı paylaşır (`swShareBoards`, ikinci masa `off` ile ortadan başlar, board kilidi kendiliğinden), her turun board'ları 16'nın katından yeni numara (`_pb`; `bName`/`bRound` kutudaki numara + tur), board'u ilk oynayan masaya "karıştırıp dağıtın", oynanmışsa "dağıtmayın" (`bmDealNote`). `pairSwissMatches` geri izlemeli (tekrar eşleşme yok). Kılavuz 10 dil. Test: 8–14 çift sahte plan. Gerçek kulüpte denenmedi. v836 / kulup-v272.
- Açık masalar'da "FarukK masası · Açık masa · online" düğmesizdi (kullanıcının ekranı; DB'de `online/farukk` at:'table', oda no yok): online masa satırı dakikalık kayıttan çiziliyordu ve odanın numarası kayıtta yoktu (doğrudan arama telefonda çoğu zaman ulaşamıyor). Artık masa sahibinin kaydında `tb.k` (oda) + `tb.c` (oturan sayısı) → açık masada 🪑 Otur, dolu 👁 İzle, gizli Katılmak iste. Masa sahibinin uygulaması v835'e geçince çalışır. v835.
- Yönetici/oyuncu mesajı 1000 harfte kesiliyordu (kullanıcı: Stig'e uzun cevap): artık yazma kutusu 5000 harf (`supBox`, `pmTxt`), uzun mesaj 1000'lik parçalara bölünüp (`supParts`: satır/boşlukta) art arda yazılır (`supSend`/`supReply`). Firebase kuralı (t ≤ 1000) değişmedi (kural yükleme izni verilmedi). v834.
- Yönetici → Tüm oyuncular: oyuncunun adı (altı çizili `.plname`, `data-plshow`) oyuncu kartını açar (`showPlayer`, lobideki gibi); kartın Kapat'ı listeye döner (`ui.plBack`). Kartın bilgileri `Net.profOf` (son haftada görülen oyuncular); hiç görülmeyende — çıkar. v833.
- Ayarlar'dan "Konvansiyon çalış" seçimi (`sPractice`) kalktı (kullanıcı; ana sayfadaki 📚 Konvansiyon çalış duruyor). v832.
- Kullanıcının ekranları: Lobi yine BridgePlay adının sağında (44px, 18px); 🌙 ve ⚙︎ ana sayfanın en altında (`.h2tools.h2bottom`, 52px). Lobi sohbeti klavye açılınca üstü (Kapat) ekrandan taşıyordu (Android sayfayı yukarı itiyor): `visualViewport` → `--vvh`/`--vvt` (app.js sonu), `.pchat` top/height bunlardan → klavyenin üstündeki alana tam sığar. Gerçek telefonda denenmedi (klavye taklidiyle). v831.
- Lobi düğmesi küçüldü (kullanıcı: BridgePlay adı gölgede kalıyordu): 210px, 46px, 18px, ortada. Lobi sohbeti telefonda (<900px) ekranın üstünden altına (klavye açıkken klavyenin üstüne kadar) tam boy (`#hSheet .pchat` top 10px, `.lsplit` flex:1). v830.
- Ana sayfa üst satırı (kullanıcı): yalnız 🌙, büyük 💬 Lobi (`.h2tools .h2lobby`, 54px, satırın ortası) ve ⚙︎. 🕘 Sonuçlar (`bRes`) ve yeşil WhatsApp "Uygulamayı gönder" (`bShareApp`, `.hwab`) Ayarlar'da Kullanım kılavuzu düğmesinin altında; ? düğmesi kalktı (kılavuz zaten Ayarlar'da). v829.
- Kullanım kılavuzu penceresinde (`showHelp`) kırmızı Kapat başlığın sağında (`.helphd`; alttaki satır kalktı). Konvansiyon çalış'ın iki seçimi (Temel sistem / Konvansiyon çalış, `.pdpanel`) telefonda (≤760px) tam ekran, büyük satırlar, altta yapışkan Tamam; Temel sistem panelinde de başlık + Tamam (kullanıcının ekranları). v828.
- Kullanım kılavuzunun en üstünde 🔍 arama kutusu (kullanıcı; okurken üstte sabit kalır): yazınca kelimeler işaretlenir, "1/5" sayısı, ▲ ▼ ile aralarında gezilir, yoksa "Bulunamadı" (10 dil). `tools/guide/make.js` (`SEARCH`, `searchHtml`); sayfalar yeniden üretildi. v827.

### 2026-12-05
- Online listesi geç güncelleniyordu (kullanıcı: Zeynep masadan kalktı, hâlâ masada görünüyordu): `online/<ad>` dakikada bir yazılıyor, başkalarının listesi dakikada bir okunuyordu. Artık yer değişince (masaya oturma/kalkma, `whereNow()` ≠ `st.beatW`) 3 sn içinde `Cloud.beat()`; ana sayfa/lobi açıkken `online` 15 sn'de bir okunur; uygulama arka plana gidince (online masa sahibi ve kulüp akşamı hariç) kayıt silinir, dönünce hemen yazılır. v826.
- **İsviçre Takım (Takım Swiss) ve dealer makinesiz İsviçre tamamen silindi** (kullanıcı: çok karışık oldu): v823/v824 commit'leri geri alındı (4333273, db9479d; kod git geçmişinde). İsviçre eski haline döndü. v825 / kulup-v269.
- Online masada oturan oyuncunun adının yanındaki kırmızı ✕ kalktı (kullanıcı: robot adı gibi görünsün); ad koltukta ve deklarasyon tablosunda düz yazı. Masa sahibi yine çıkarabilir: üstteki Masa skoru → Yerler → Kaldır (`Net.panel`). Kılavuz 10 dil. v822.
- Hero'nun masası adres aldı (k=3) ama kullanıcı yine oturamadı; neden bilinmiyor (P2P burada denenemez). Teşhis: oturma denemesinin sonucu `online/<oturan>` kaydında `jl {to, r: ok/hata, ice: PeerJS/ICE son durumu}`, masaya gelen son istek ev sahibinin kaydında `ji {from, want}` (24 saat). Doğrudan oturma başarısızsa artık pencere "Oturulamadı" + nedeni (eskiden kısa yazı). Sıradaki: kullanıcı yeniden deneyince DB'den `online/nora/jl` ve `online/hero/ji` oku. v821.
- Masa adresi olmayan oyuncu (kullanıcı: "neden oynuyor görüyorum?" → durum DB notundan, oturmak P2P'den): `statusOf` → `shut` (robots + `tbi.k` 0) ve "robotlarla oynuyor · masasına şu an oturulamıyor"; oyuncu kartında ⚔️ Rakip olarak otur gizli; Açık masalar satırı 🔒, Otur yok, aynı not. Mock ile denendi. v820.
- Rakip olarak otur yine "Online-bord" açtı (kullanıcının ekranı): DB'de `online/hero` → `at:'robots'`, `tbi.k: 0` — Hero'nun telefonu PeerJS odası alamamış (adres yok), o masaya kimse oturamaz. Artık `sitAgainst` kaydı o an okur; robotlarla oynuyor ama adres yoksa pencere: "… telefonu online masa açamadı…" + 📨 Masamı aç ve davet et (`Net.inviteOpp`) / Kapat. Adressiz kayıtta `tbi.e` = neden (`st.slotErr`: lib / timeout / PeerJS hata türü / rooms / claiming / none) → Hero'nun telefonunun neden oda alamadığı DB'den okunabilir (sıradaki adım). v819.
- Online masaya el ortasında oturan (kullanıcı: "oyun bitince beni yerime oturtsun"): `seatPlayer` deklarasyon/oyun sürerken yeni gelen için `st.later[s] = G.id` → `laterSeat(s)` o el boyunca `owner` = robot (eli robot bitirir), oyuncu yalnız kendi elini görür (`viewFor`), durum satırında "⏳ Sonraki elden itibaren sen oynarsın — bu eli robot bitiriyor" (`v.later`); yeni el başlayınca (G.id değişir) koltuk kendiliğinden onun. Geri dönen (back) ve turnuva/şampiyona masaları hariç. Mock ile denendi. v818.
- ⚔️ Rakip olarak otur / 🤝 Partner olarak oyna (kullanıcının ekranı: Hero robotlarla oynuyordu, "Online masan" penceresi açıldı, Tamam'dan sonra boş bekleme masası): `sitAgainst` oyuncunun masasını lobide bulamazsa dakikalık `online/<ad>` kaydındaki `tbi.k`'dan da bulur → o masaya rakip olarak katılır. Masası yoksa kendi masan pencere açmadan kurulur (`host(priv, silent)`) ve davet gider. Mock ile denendi. v816. Kullanıcı: doğrudan otursun → `join(…, quick)`: katılma penceresi (`showJoin`) açılmaz, yalnız "Hero masasına bağlanılıyor…" yazısı; hata da yazıyla (ev sahibi onay isterse bekleme penceresi yine açılır). Açık masalar'daki 🪑 Otur → Ortak/Rakip de böyle. v817.
- **Online masada uzun bekleme** (kullanıcı: "oyuncu mu düşünüyor, sistem mi?"): hata bulundu — ev sahibi hiç ping göndermiyordu (net.js `ping()`'te `if (st.host) … else if (st.host)` ikinci dal ölüydü); biri 45 sn'den uzun düşününce bütün misafirler ev sahibini kayıp sayıp kopup yeniden bağlanıyordu (o sırada koltuklarını robot oynuyordu). Artık ev sahibi 10 sn'de bir `{t:'ping', q}` yollar (`q` = 20 sn'dir sesi gelmeyen oyuncuların id'leri, `quietIds`). Durum satırı (`waitTxt`): başkası oynarken 10 sn'den sonra süre ("Emin düşünüyor… 0:37"), telefon cevap vermiyorsa "📶 Emin: telefon cevap vermiyor", ev sahibine 30 sn'den sonra "🤖 Bu sırayı robot oynasın" (`Net.forceRobot`: `st.force {seat,key}` → `owner` yalnız bu teklif/kart için 'robot'; oyuncu koltuğunda kalır). Sahte ev sahibi masasıyla denendi; gerçek iki telefonla denenmedi. v814.
- **Kullanım kılavuzu baştan yazıldı, 10 dil** (kullanıcı: "hepsini yap"): metin `tools/guide/text/<dil>.html` (ilk iki satır `<!--title: …-->`, `<!--desc: …-->`), sayfalar `node tools/guide/make.js && node tools/guide/convtable.js` ile üretilir (guide*.html'i elle düzenleme). 10 bölüm: başlarken, ana sayfa, robotlarla, konvansiyon kartı, online + oyuncu kartı (⚔️ Rakip olarak otur), bulmaca/alıştırma, sonuçlar, **kulüpte oyuncu: BridgeScore** (masa alma, gri 📱 kare, skor, tur sonu), **TD** (yeni turnuva, Masalar, 🚪 BridgeScore'u boşalt, kulüp ayarları/bilgisi), ayarlar. Uygulama değişince ilgili cümleyi her dilde güncelle. v813.
- Oyuncu kartında ⚔️ **Rakip olarak otur** (kullanıcı; 🤝 Partner olarak oyna'nın yanında): `Net.sitAgainst(name)` — oyuncunun açık masası `st.tables`'ta varsa ona `opp` ile katılır (Açık masalar'daki ⚔️ Rakip gibi), yoksa kendi masanı açar ve onu rakip koltuğuna (`(SET.seat+1)%4`) davet eder. P2P burada denenemedi. v812.
- 57 oyuncu yazısı (el sonu koçu, Haftam, bildirimler, hesap silme, gizlilik, ders, geri alma, turnuva bitti mi?) DE/ES/FR/IT/PL/RU/ZH'ye çevrildi (scratchpad tr7.py → js/lang.js); kalan 48 eksik yalnız yönetici ekranları. Ekran → Masalar kartında "📱 ad" (skoru giren telefon, `screen-panel.js`). v811 / kulup-v266.
- Genel kontrol (kullanıcı: kılavuzdan önce): sözdizimi, smoke test, bugünkü kulüp sahte testleri (mvok, mvok2, view, lk, tk, h6chk) geçti. Düzeltilen: `bgTakenTap` masayı alınca eski telefona `kicks` yazar (yoksa iki telefon aynı masada skor girebilirdi); "Show the auction" 9 dilde yoktu; kulüp TR "with the chosen conventions". Eksik kalan: app.js'te ~50 oyuncu yazısı (el sonu koçu ipuçları, Haftam, bildirimler, hesap silme, gizlilik) DE/ES/FR/IT/PL/RU/ZH'de İngilizce (TR/NO tam). v810 / kulup-v265.
- Açık masalar'da oyuncunun adına basınca artık oyuncu kartı açılır (eskiden özel mesaj; kartta 💬 Mesaj var) (kullanıcı): `showPlayer`'da başka oyuncunun tam konvansiyon kartı (`.pcardfull`: temel sistem + açıklaması, açık konvansiyonlar; dokununca açıklama), tek satır özet yalnız oyuncu kendisi yazdıysa. v809.
- Masa numarası ekranında alınmış masalar artık gizlenmiyor (kullanıcı: Nora Masa 1'i almıştı, hiç görünmüyordu): gri kare + "📱 ad" (kilidin `n`'si). Basınca `bgTakenTap`: BridgePlay adı kilitteki adla aynıysa (telefonu kapanmış / başka cihaz) kilit bu telefona geçer (bu telefonun bu turdaki diğer kilidi silinir) → isim ekranı; başkasıysa "başka telefonda" ekranı. Mock ile denendi. kulup-v264.
- TD Masalar ekranında BridgeScore'u hangi telefonun aldığı (kullanıcı): kartlarda "📱 BridgeScore: <ad>" ya da "henüz açılmadı" (kilidin `n`'si), TD konsolunda kare masada 📱 ad, masa ekranında satır. "Masadan çıkar" → "BridgeScore'u boşalt" (yalnız kilit varsa; onay metni: o telefonda kapanır, başka telefon açar, skorlar kalır). kulup-v263.
- 3 masa (ya da 2½) tam Howell (5 tur): masalar artık farklı board setleri oynar (kullanıcı: boşta board var): `generateHowell` `H6` planı (K6 iki 1-faktörizasyon araması, scratchpad k6.js) — 1–4. turda her masa ayrı set, 5. turda üç masa aynı set (`off` + board kilidi); her çift her seti bir kez, herkes herkesle bir kez. Daha iyisi yok (5 kenarlı Room karesi yok); 2 masada (4 çift) hiç yok, orada board kilidi. 3/4 turluk kısaltılmış hali zaten ayrı setler (HOWELL_CUT). Kontrol: 3 ve 2½ masa, tekrar 0. kulup-v262.
- 2–3 masalı turnuvada (her masa aynı board setini oynar) aynı board aynı anda iki masada oynanmaz (kullanıcı): `bmLockSet` (aynı turda başka masa aynı `boardStart`'ı oynuyorsa) Sosyal Bridge'in board kilidini (`boardLocks`) açar: bir masada açık board öbür masada 🔒 masa no, sıradaki boş board'a geçilir, kareden istenen boş board seçilebilir; 40 dk'lık/bitmiş kilit sayılmaz. Kısaltılmış Howell'de kopya setler için de geçerli. Mock: masa 2 board 1'de → masa 1 board 2 ▶. kulup-v261.
- Kullanıcının ekranı: diğer masalar bitmişti ama "Masanız 1 · Tur 2" bekleme ekranında kalındı (tur ilerlemedi: son skoru giren telefon masadan çıkınca kimse `bgAutoNextRound` denemiyordu; eskiden bekleme ekranları 3 sn'de bir deniyordu). Artık bekleme ekranı 4 sn'de bir `bgAutoNextRound` dener; yeşil masa kutusu düğme "👆 BridgeScore'u aç: Masa n" (`bgWaitTap`: turu dener, başladıysa isim ekranı). Mock'ta tur 1→2 geçti. kulup-v260.
- Skor girmeyen telefon da yeni masasını görür (kullanıcı): `bgMineByName` (oturma kaydı yoksa) BridgePlay adı çift adlarında (tam ya da tek çiftte baş kısmı: "Umut" ↔ "Umut Kaya") → çiftin masası; masa bütün board'larını bitirdiyse sonraki turun masası (wait). "Başka telefonda" ekranı 8 sn'de bir bakar, masa bitince kendiliğinden "Masanız n · Tur r" (board'lar + ⚔️ Rakip) ekranına geçer. Sanal telefonla denendi. kulup-v259.
- **Tur sonu kullanıcının düzeni**: hareket rehberinde ⚔️ Rakip (yeni masadaki karşı çiftin adları); OK → telefon masadan çıkar, BridgePlay kulüp kartına döner (`bgToClubs`), `bg_seat` = yeni masa/tur, kod boş (eski masaya otomatik dönüş yok). 🪑 Masa No → `bgMine` tur başlamadıysa "Masanız n · Tur r — diğer masalar bitirince başlar" (5 sn'de bir yeniler), başladıysa masa düğmesi → isim ekranı çiftlerin adlarıyla dolu gelir; masayı ilk alan telefon skor girer (diğerine "başka telefonda"). Sanal telefonla denendi. kulup-v258.
- Skor ekranı ekrana sığar (kullanıcının ekranı: Geri/Sonraki ekranın altına düşüyordu): `bmFitScreen` (bm3Draw sarmalı + resize) löve tuşlarını kaydırma kalmayana dek 88→46px küçültür. 640px yükseklikte denendi. kulup-v257.
- Kullanıcı: Nora'nın telefonu Masa 1'i seçip (isim/sonuç yok) kapanıp açılınca Masa 2'ye oturabildi (oturma kaydı `bg_seat` yalnız Devam'dan sonra yazılıyor).
  Artık bu turda bu telefonun kilidi (`by===BM_DEV`) varsa `bgPlayerEntry` "Masanız: n" gösterir (bgMine yoksa), `bgClaim` başka masayı almaz (yalnız TD, `_bgFree`). Sanal telefonla denendi. kulup-v256.
- Kullanıcının ekranı: Nora ve Umut'un telefonları ikisi de Masa 1 isim ekranındaydı (kilit yalnız Devam'dan sonra alınıyordu). Artık masa seçilince hemen (`bgPlayerNames` → `bgClaim`)
  kilit alınır; başka telefonun kilidi varsa `bgTakenHere` ("BridgeScore'u başka bir telefonda: Nora", ↻ / 🔑 TD `bgTakenTd` / ‹ Geri); `bgTableTaken` kimlikli kilitte çiftin kendi masası da dolu sayılır;
  Masadan çık kilidi bırakır. İsim ekranının üstünde büyük "Masa n · Tur r" (`.pe-tno`). İki sanal telefonla denendi. kulup-v255.
- Şemada süren turun satırı büyük (kullanıcı): çift no 1.7rem, isimler/board'lar 1rem kalın, altın çerçeve (`.msch tr.now`). kulup-v254.
- Şemada isimler (kullanıcı): her hücrede çift no altında KG ve DB oyuncularının tam adları, her oyuncu ayrı satırda (kulup-v253; önce yalnız ilk ad), girildikçe, 5 sn yenileme.
  Masada kalan çiftin telefonu tur sonunda masayı sonraki tur için hemen kilitler (bgMoveTo t===from), yani önce gelen telefon tutar. İzleyen telefon (`bmViewer`)
  tur değişince çiftini kendiliğinden yeni masasına götürür (`bgMine` → o masanın BridgeScore'u ya da yine izleme). kulup-v252.
- **Kısaltılmış Howell = seçilen board kadar** (kullanıcı: herkes herkesle oynamak zorunda değil): tur < tam Howell ise `howellCut` (core.js): R tur için R board seti,
  her turda masalar farklı set (masa > tur ise bir set en az sayıda masada; aynı set ikinci masada `off` ile farklı board'dan başlar), hiçbir çift aynı seti iki kez oynamaz, aynı rakiple iki kez oynamaz.
  Önceden bulunmuş planlar `HOWELL_CUT` ('çift_tur', 60 durum, scratchpad pre.js), yoksa `howellCutSearch` (rastgele round-robin turları + geri izleme; masa başına sınır adım adım artar, ≤ ~1 sn).
  Test: 3–10 masa, 3–16 tur, 65 durum, hepsi doğru, dağıtılan = tur × el. Ör. 4 masa 5 tur 15 board: setlerden biri iki masada (kopya). kulup-v251.
- Hareket sayfasında (BridgePlay kulüp kartı → 🔀 Hareket, `ccMovementPage`) en üstte **Şema** (kullanıcı): tur × masa tablosu, her hücrede KG–DB çift no + 🂠 board'lar,
  süren tur sarı (`.msch`); altında eski tur tabloları (isimlerle). Sayfa 5 sn'de bir yenilenir (eskiden 15). Turnuva kurulunca hemen başladığı için şema hemen görünür. kulup-v250.
- **Her masada tek BridgeScore** (kullanıcı): telefon kimliği `bg_dev` (localStorage, `BM_DEV`), masa kilidi `{lockedAt,tableNo,by,n}`; `bmLockOther(t,r)` başka telefonun taze kilidi
  (eski `by`'sız kilit, oturma kaydı o masaysa benim sayılır). Masa başka telefondaysa onay yerine `bmViewer`: "Bu masanın BridgeScore'u başka bir telefonda: <ad>. Skorlar orada girilir",
  ↻ Yeniden dene (kilit boşsa alır) / 🔑 TD (`bmTdAuth` → bu telefon alır). Hareket eden çift yeni masayı sonraki turun anahtarıyla kilitler (`lockTable(t,nextR)`), önce gelen telefon masayı tutar.
  `unlockTable` başkasının kilidini silmez. Mock ile denendi. kulup-v249.
- Howell 2–3 masa (her masa aynı board seti): her masa setin farklı board'undan başlar (kullanıcı): `generateHowell` hareket kaydına `off`
  (masa 2 → bpr/2…), table-play `bmOrder(m)` board listesini o board'dan döndürür (renderTableDetail sıradaki board, bmAskNext). Turda 1 el varsa fark olamaz. kulup-v248.
- **Masa seçen telefon eski masaya dönemez** (kullanıcı; TD dahil): `bg_seat` artık çiftin tarafını da tutar (`sd`; oturunca oyuncunun adı D/B'deyse ew, `bgMoveTo` yeni masadaki tarafı hesaplar).
  `bgMine(s,mv)`: o turnuvada oturmuş telefon için çiftin bu turdaki masası (hareketten) → masa numaraları yerine yalnız büyük "Masanız: n · Kuzey–Güney" (dinlenen çift: "Bu turda dinleniyorsunuz");
  kendi masası dolu sayılmaz; başka masa yalnız "🔑 TD: başka masa seç" (kulüp şifresi, `bmTdAuth` → `_bgFree`). TD'nin `tdcSit`/`tn` yolu ve tur sonu "başka telefon açık" listesi (`bgNewTableEntry`) de şifreye bağlı. Mock ile denendi. kulup-v247.
- Masada "Yapanın aldığı löve" düğmeleri (4 sütun, 88px, `.trk`) ve "Bu eldeki diğer masalar" satırları (`.bm3-others`) büyük (kullanıcı). Hareket kontrolü: Howell 4+ masada ilk turda her masa
  farklı board (`howellPlan`); 2–3 masada eşleşme planı matematiksel olarak yok → bütün masalar aynı board'u (kopya) oynar (2 masa Howell'in olağan hali). Toplam board ile kısaltılan
  Howell'de board setleri ilk oynanış sırasına göre 1,2,3… numaralanır, state.totalBoards = dağıtılacak board (`generateHowell` totalBoards; eskiden kesilen setler toplamın dışına düşüyordu). kulup-v246.
- Skor onay ekranı yeniden (kullanıcı): board kutusu üstte, altında kırmızı ‹ Geri (sol) + yeşil Rakip / ✓ Kabul et (sağ). kulup-v245.
- Toplam board artık − + değil düğmeler (kullanıcı): masa sayısı ve tur başına elden çıkan seçenekler (`totOpts`: tur×el, ≥8, ≤32, en çok tam hareket; altında "n tur"). kulup-v244.
- Skor onay ekranı (`renderApprovalWaiting`): büyük yeşil düğme en üstte, üst satırda "Rakip", altında "✓ Kabul et" (kullanıcı); "Rakipler: kontrol edip OK'e bassın" yazısı kalktı, ‹ Geri altta. "Accept" 9 dil. kulup-v243.
- Masada oyuncu adı ekranı (`bgSeatEdit`): kırmızı ✕ İptal "Masa n" kutusunun solunda, ✓ Tamam sağında (kullanıcı; eskiden listenin altındaydı). kulup-v242.
- TD "Yeni turnuva" (kullanıcı: 10 masa Howell 76 board çok): **Toplam board** seçimi (4–32, hızlı 12…32, varsayılan 24; Mitchell/Howell/Barometre; `w.tot`, `tdcTot`):
  tur = min(tam hareket, toplam/tur başına el) (`aMaxBoards` → adminSetup, generateMitchell `maxRounds`; `s._setupMaxBoards`). "Başlamaya hazır" ekranı yok: Turnuvayı oluştur → hemen `adminStart`, TD masalar ekranı. Mock ile denendi. kulup-v240.
  Kurulmuş ama başlamamış eski turnuva da artık "Başlamaya hazır" değil, Yeni turnuva ekranını açar (drawHome; yalnız test sayfası `bgTestOn` eskisini görür). kulup-v241.
- Sonuçlar WhatsApp'a artık **resim** olarak (kullanıcı: yazı hali ve üstteki link önizlemesi güzel olmadı): `ccShareImg` (results-page.js) sıralamayı sayfadaki
  tablo gibi 1080 px PNG çizer, `navigator.share({files, text:'BridgePlay: <link>'})` (resim altı yazıda önizleme çıkmaz); paylaşım yoksa (PC) eski yazı + link.
  Kulüpler iframe'ine `allow="web-share; clipboard-write"` (app.js). Gerçek telefonda denenmedi. v808 / kulup-v239.
- Kulüp sonuç sayfasında (Kapat'ın altında) yeşil **WhatsApp** düğmesi (kullanıcı): `ccResultsShare` → wa.me, metin = kulüp, turnuva, tarih, sıralama (sıra. ad  % / IMP) + BridgePlay linki (`_ccShareTxt`, pageHtml). kulup-v238.
- Kulüp bilgisi turnuva günü satırında "Çiftler/Takımlar/Bireysel…" yerine **turnuva şekli** (kullanıcı): Howell, Mitchell, Barometre, İsviçre, Sosyal Bridge, Takım maçı, Online
  (`TDC_KINDS`; eski kayıtlı türler `TDC_OLD` okunur/korunur; app.js `CLUB_KIND`/`KIND` ikisini de çevirir; js/lang.js Swiss/Barometer 9 dil). v807 / kulup-v237.
- 🃏 Convention Dealer düğmesi kulüp kartında artık yalnız TD açarsa (kullanıcı): TD → Kulüp bilgisi → onay kutusu (`bm/info/cd:1`), app.js `ui.clubInfo[club].cd`. v806 / kulup-v236.
- Yeni turnuva kurulumunda hareket hep **Howell** ile açılır (kullanıcı; eskiden son turnuvanın hareketi, yoksa Mitchell). kulup-v235.
- TD "Yeni turnuva": bütün hareketlerde **masa sayısı** (kullanıcı; eskiden kulüpte Mitchell/Howell/Barometre/İsviçre oyuncu sayısı soruyordu): `tdcByTables` hep true,
  kulüpte "½ Yarım masa" onay kutusu (`w.half` → players = masa×4+2, hayalet çift), özet "4½ masa". Online'da yarım masa yok. kulup-v234.
- Kulüp ayarlarına ⏭ **Sonraki tur** (kullanıcı): Devam et (varsayılan, bütün masalar bitince `bgAutoNextRound` sonraki turu başlatır) /
  Devam etme (`bm/opt/nr:1` → otomatik geçiş yok, masalar bekleme ekranında, TD konsolunun altında ⏭ Sonraki tur (n) düğmesi → `tdcNext`; eskiden orada yalnız "kendiliğinden başlar" yazısı vardı). Son tur bitince kapanış değişmedi. kulup-v233.
- TD → ⚙️ Kulüp ayarları'na iki seçenek (kullanıcı): 🃏 **İlk atak kartı** (Evet/Hayır; Hayır → masalar sonuçla ilk atak girmez, `bmNoLead()` = state._noLead || CLUB_INFO.nl)
  ve 🏳️ **Federasyon** (NBF/TBF; üye numarası listesi `memberList`, kulüp saati `tdcTr`, autostart.js). Kayıt `gate/clubs/<id>/bm/opt {nl,fed}` (bm kuralı: sahip/TD yazar),
  `checkClubExists` CLUB_INFO'ya katar (süper yöneticinin info/fed'inin önüne geçer). Firebase kuralı değişmedi. Mock ile denendi. kulup-v232.
- Üst çubukta yeşil WhatsApp düğmesi (`#bShareApp`, "Uygulamayı gönder": WhatsApp / SMS) geri geldi (kullanıcının isteği); mesaj `BridgePlay https://servetsvm.github.io/bridge/`. v804. Basınca pencere yok, doğrudan WhatsApp açılır (kullanıcı). v805.
- Süren Sosyal Bridge / hızlı maçta masa numaralarının altındaki 🧑‍⚖️ TD artık şifre sorar (kullanıcı: şifresiz açılması hata): club-auth.js'te
  `role=admin` + süren `_quickTeam` → şifresiz giriş dalı silindi. Sosyal Bridge düğmesiyle kurmak (`quick=social`) hâlâ şifresiz. kulup-v231.
- Kulüp bilgisi sayfasından 📅 Takvime ekle düğmesi kalktı (kullanıcı: karışıklık oluyor). `clubCalAdd`/`clubIcs` kodu duruyor, kullanılmıyor. v803.
- Takvime ekle (kullanıcı: "gerçekten takvim ekleme gelsin"; Google/telefon takvimi seçenekleri silindi): `clubCalAdd` — Android'de
  `intent://com.android.calendar/events` INSERT (başlık, saat, haftalık rrule, yer, not; uygulama yoksa Google Takvim sayfası `browser_fallback_url`),
  diğerlerinde (iPhone/PC) tek günlük .ics. Birden çok gün varsa önce gün düğmeleri. Gerçek Android'de denenmedi. v802.
- Kulüp bilgisi sayfası (kullanıcının ekranı: e-posta ekranın altına düşüyordu) sıkı: her kutunun düğmesi sağında (Yol tarifi, Takvime ekle,
  Ara/SMS alt alta, Yaz), yazı 19px; 412×830 telefonda hepsi tek ekranda (css `.ciPage` sonundaki 'compact' bloğu). v801.
- Kulüp bilgisine **e-posta** (kullanıcı; Norveç kulübü için stig@…): TD → Klubbinfo'da E-post alanı (`bm/info/em`, biçim kontrolü), BridgePlay
  kulüp bilgisi sayfasında ✉️ satırı → `mailto:` (dokununca e-posta uygulaması açılır). Adresi TD kendisi girer (depoda/DB'de yazılmadı). v800 / kulup-v230.
- **🃏 Øvingsspill / Alıştırma elleri** (kullanıcı): BridgePlay kulüp kartında (TD/Hareket/Ekran/Sonuçlar altında) düğme → `pracFileOpen` (app.js): konvansiyon
  (PRAC_BASICS + PRAC_GROUPS + diğer CONVS, 55 seçenek) + el sayısı (8–36) → `pracFileGo`: robotlar o konvansiyon açık kartla (`pfCard`: oyuncunun sistemi
  o konvansiyonu oynuyorsa o, yoksa oynayan sistem; dışlananlar kapalı) deklare eder, `m.cv === k` geçen eller (nadirler PRAC_GEN/genDeal) → PBN
  (Deal + Auction, dağıtma makinesi için). El başına en çok 6 sn. Test: stayman/rkc/michaels/flannery 8 el < 1 sn. v796.
  Kullanıcı (v797): tam sayfa; birden çok sistem + konvansiyon (onay kutuları; el b → konvansiyon `ks[(b-1)%n]`, sistem sırayla, çıkmazsa
  onu oynayan sistem; Event'te konvansiyon · sistem); dosya türleri PBN / DLM (Dealer4) / DUP (Duplimate) / BRI (v798: LIN yerine BRI, kullanıcı) (`pfWrite`, birkaçı seçilirse
  ayrı ayrı iner). Test: 12 el × 4 tür, kulupler/dealfiles.js okuyucusuyla geri okununca aynı eller. Gerçek dağıtma makinesinde denenmedi.
  v799: adı her dilde **Convention Dealer** (kullanıcı: "Alıştırma elleri" karışıyordu), dosya adı `convention-dealer-…`.
- **Sosyal Bridge'de masa/board sayısı sorulmaz** (kullanıcının isteği; TD başta olmayabilir, ekleme düğmesi yok): TD "Yeni turnuva" ve hızlı
  Sosyal Bridge (`quickSocialPick`) 10 masa / 24 board kurar (`SOC_T/SOC_B`, açıklama notu, 10 dil). Bitince (`adminFinish`, `bgQuickFinish`,
  `.github/stale/close.js` boşta kapanma) `socialTrim` (core.js; close.js'de kopyası): skoru olmayan masalar çıkar, kalanlar 1,2,3… diye
  yeniden numaralanır (boards/pairs/movements), son oynanan board'dan sonrası düşer; state tableCount/totalBoards gerçek sayı. 10'dan çok masa yok. kulup-v223.
- **Takvimden otomatik Sosyal Bridge** (kullanıcı): TD → Kulüp bilgisi → turnuva günü satırında "▶ Sosyal Bridge kendiliğinden başlasın" (`sch[].a`,
  kaydedince `info.tz` = TD'nin tarayıcı saat dilimi, yoksa Europe/Oslo). `.github/stale/autostart.js` (close-stale.yml'de 15 dk'da bir, close.js'den sonra):
  saatten 30 dk önce – 60 dk sonra arası, süren turnuva yoksa Sosyal Bridge kurar (10 masa/24 board, `_quickTeam`, `_autoKey` = tarih_saat → günde bir,
  `_roundStartedAt` = satırın saati → boşta kapanma saati oradan sayar), `gate/live` q:1. Gerçek DB'de henüz çalışmadı (dry ile denenebilir). kulup-v225.
  Sonra (kullanıcı: karışık): saat kulübün ülkesine göre — TBF kulübü Türkiye saati, diğerleri Norveç (`gate/clubs/<id>/info/fed`; autostart.js ve TD etiketi `tdcTr`). kulup-v229.
  Otomatik başlatma saati her zaman Norveç saati (`info.tz` = Europe/Oslo; kullanıcı Türkiye'den de kaydeder), kutunun yanında "(🇳🇴 Norveç saati)". kulup-v228.
  Yeni takvim satırının varsayılan saati 18:00 (Norveç saati; eskiden 19:00). kulup-v227.
  Kullanıcı: ilk masa açılınca başlasın → `_waitFirst:1`; ilk masa alınınca (`lockTable`) `_startedAt`/`_roundStartedAt` = o an. kulup-v226.
- Kulüp kartındaki 🤝 Sosyal Bridge artık hiçbir şey sormaz (kullanıcı): Kulüpte/Online seçimi ve Şimdi başlat ekranı yok → turnuva hemen kurulur,
  doğrudan masa numaraları (`quick=social` → `quickSocialGo` → `quickEntry`); süren Sosyal Bridge varsa yalnız masa numaraları. Online Sosyal Bridge bu düğmeden kalktı. v795 / kulup-v224.
- Unutulan turnuva (`close.js`) artık 1 saatte kapanır (kullanıcının isteği; eskiden 1,5 saat): 30 dk skor yoksa mesaj, 60 dk'da biter ve arşivlenir.

### 2026-12-03
- Gece modunda lobi (kullanıcı: bazı yazılar belli olmuyor): gri yazılar (.lph, .lpn small, .lpi, .cm small, çevrimdışı ad, placeholder) açık gri,
  .lplayers koyu zemin; ana sayfa kartlarının Kapat'ı (`.hclosex`) gece modunda gri kalıyordu → !important ile kırmızı. Kontrast ölçüldü (≥4.5). v794.
- Robot sohbeti dili (kullanıcı: Nora'nın ekranı Norveççe, robotlar İngilizce cevap veriyordu): `chatLang` artık ekran dilini esas alır; başka dile
  yalnız satır açıkça o dildeyse geçer (özel harf ya da o dilin 2+ kelimesi ve ekran dilinden fazla). "ok", "hi" → ekran dili. v793.
- Yönetici menüsünden açılan bütün ekranlar da tam sayfa (stats, players, plmsg, plpin, supin, supth, convreq, roboerr, botrev, errs, use, learned, learn, wipe;
  içi kayar, alttaki düğme satırı yapışkan). v792.
- Yönetici menüsü (👑, `openOv('adm')`) tam sayfa (`.sheet[data-ov="adm"]`, 100dvh, düğmeler yüksekliği paylaşır, Kapat hep altta görünür). v790/v791.
- Küçük ✕ kapatma düğmeleri de kırmızı "Kapat" (pencere çubuğu `.fbar #oClose`, ana sayfa kartları `data-hsec`, sohbet `dClose`, yeni sürüm şeridi `updx`,
  Sosyal Bridge kurulumu; kulupler: sonuçlar, kamera, hızlı kurulum, masa uyarısı + bütün L('Close') düğmeleri `closeb`). Kulüpler sayfasının beyaz Kapat'ı da kırmızı.
  Silme/çıkarma ✕'leri (kickx, tdel, pmx) değişmedi. v789 / kulup-v222.
- Bütün "Kapat" düğmeleri kırmızı (kullanıcının isteği): `T('Close')` yazılı düğmelere `closeb` sınıfı (app/clubtour/social/net/bidprac, 60 düğme),
  css `.btn.closeb` #c0392b. Küçük ✕ simgeleri değişmedi. v788.
- **Admin'i yen tamamen silindi** (kullanıcının isteği): ana sayfa kutusu, sayfa, kupa, ayın sürprizi, çeviriler, Google açıklamasındaki cümle
  (v782/v783/v785 commit'leri geri alındı; robot düzeltmeleri kaldı). Sonra kullanıcının isteğiyle `admwin` kuralı ve verisi de silindi
  (fb-rules.yml'e `delpath` girdisi: deploy modunda bir üst düzey yolu siler). v787.
- **🏆 Admin'i yen** (kullanıcının isteği, rakip adı "Admin"): ana sayfada altın kutu (`#hChal`, `.h2chal`) → `showChal` (kurallar, ilerleme, "Admin'i yenenler"
  listesi) → `startChal`: 16 el, oyuncu Güney, Doğu-Batı robotlarının adı Admin (`seatName`), geri alma/ipucu/Yeni El yok, yarım kalan el aynen
  yeniden dağıtılır (`SET.chal.cur`). Her elin IMP'si robot masalarına karşı (`e.imp`); 16 el bitince toplam > 0 → kazandı: `admwin/<oyuncu>/<maç>`
  (yeni Firebase kuralı, yalnız ekleme) + yöneticiye ✉️ mesaj ("sürpriz hediyem?"). Hediye ne olacağı kullanıcıda (✉️ ile verilir).
  Google açıklaması (10 dil `<dil>/index.html` + kök index; description/og/twitter) başına "🏆 Bana rakip ol: 16 elde Admin'i yenersen sürpriz bir hediye…"
  (eski SEO betiği apply.py yeniden çalışırsa bunu siler). v782.
- Admin'i yen, kullanıcının seçtiği hediye düzeni (v783): kazanmak için +10 IMP (`CHAL_WIN`); kartta 🎯 Admin Avcısı kupası (×n, `trophyHtml`, `ADM`/`admLoad`);
  **ayın sürprizi**: kapanan her ayın kazananlarından biri kurayla (`admDraw`: ay numarasından belirli, herkes aynı sonucu görür), sayfada liste,
  yöneticiye ay başında bir kez uyarı (`admDrawNote`, `SET.chalDrawn`); hediyeyi yönetici ✉️ ile verir. Her kazanışta yöneticiye mesaj artık yok.
  Firebase kuralı `admwin` kullanıcının isteğiyle yüklendi (Actions → Firebase rules → deploy, status ok).
- **Robot hakemi + BEN** (kullanıcının izniyle): açık kaynak BEN (github lorserker/ben, GIB 2/1 tarzı sinir ağı) scratchpad'de kurulur:
  `git clone --depth 1 https://github.com/lorserker/ben`, venv (tensorflow-cpu 2.21, keras 3.15.1, numpy<2.3, scipy, onnxruntime…), BBA kapalı
  config `hk.conf`, stdio işçisi `ben/src/benworker.py`; `h/benpart.js N twoone seed out.json` (BEN Güney, robotlar diğerleri), `h/ana.js` analiz.
  Robot-robot hakemi `h/hakem.js`/`h/h2.js`. 600 elde BEN'li çift = robot çifti (−1 IMP). Düzeltilen yanlış okumalar (v784): explainCall'da bilinmeyen
  yeni renk (açıcının ortağı, pas geçmemiş, kendi 1SA'sından sonra değil) f:1 (sıçrama gf), rakip rengi cue f:1, 2SA açışa yeni renk gf; 4♣ Gerber
  değil (ortak sinek söylediyse / rakip araya girdiyse); overcall'a 4M yükseltme 5+ zayıf da (meta min 5). cmpold 6×20000 +93, BEN 400 el +8.
  Admin'i yen sayfası tam sayfa, büyük yazı (`.sheet[data-ov="chal"]`, kullanıcının telefon ekranı), v785.
  v786 (BEN ikinci tarama): kantitatif 4SA, 1♠–3♥ atlamalı yeni renk 6'lı davet, uyumdan sonra yeni renk zorlayıcı/splinter, GF'de doğal pas yok,
  RKCB kozu (splinter/yapay sonrası), zorunlu cevapta ortağın doğal minörüne 5m. cmpold seed 31+41 (6×40000) 49 kontrat +47 (Acol seed41 −22), BEN 600 el +28.
  Sıradaki fikirler: daha çok BEN eli, BEN'i SAYC config ile denemek.

### 2026-12-02
- Google aramasında simge yoktu: Google favicon'u ana adresten (`servetsvm.github.io/`) alır, orada depo yoktu. Kullanıcı `Servetsvm/servetsvm.github.io`
  deposunu açtı; içine `index.html` (favicon linkleri + `/bridge/`'e yönlendirme), `favicon.ico`, `icon-48/192/512.png` kondu, Pages yayını başarılı.
  Kullanıcı Search Console'da ana adres için dizine ekleme isteyecek; simgenin görünmesi günler/haftalar sürebilir.
- Ana sayfa üst çubuğundaki dil seçici (`#hLang`) kalktı → Ayarlar'ın en üstünde (kullanım kılavuzunun altında) 🌐 Dil (`#sLang`; seçince pencere
  yeni dilde yeniden açılır, dil dosyası yüklenince bir kez daha). Üst çubuk düğmeleri büyük: 46px (telefonda 44px), simge 21-22px. v781.
- Ana sayfa üst çubuğundaki yeşil WhatsApp simgesi (`#bShareApp`, "Uygulamayı gönder") kalktı (kullanıcının isteği; pencere kodu duruyor). v780.
- Mesajlar karışıyordu (kullanıcı: bir TD kulüp talebi formundan yazdı, kullanıcı hem ✉️'den hem lobi özel mesajından cevap verdi): iki ayrı sistem vardı
  (`destek/<k>` Firebase konuşması ve P2P lobi DM'i). Artık oyuncu ↔ yönetici arası özel mesaj (`showDm`, dock özel mesajı `ui.pmTo`) hep ✉️ konuşmasına
  gider (`adminTalk`/`adminTalkSend`: yönetici → `supReply`, oyuncu → `supSend`); kulüp talebi de aynı konuşmada. Oyuncular arası DM değişmedi. v779.
- Kullanıcı: Stolen Bid kontrasından sonra Cappelletti sürsün → rakip bizim Capp/Landy araya girişimizi kontr edince (`rhoPX` = pas ya da X)
  capp1 2♦ relay, cappH/S 2SA soru, Landy cevapları aynen. cmpold 2/1 3×20000 +137, SEF +49 (diğerleri 0) = 83 kontrat +186 IMP. v778.
- Yeni konvansiyon **Stolen Bid Double** (`stolen`, kartta kapalı; kullanıcının isteği): 1SA–(2♣)–X = Stayman, (2♦)–X = ♥ transfer, (2♥)–X = ♠ transfer
  (`tag 'stolen'`, Lebensohl bloğundan önce); sonrası `virtStolen(x)` ile açık artırma rakip pas geçmiş ve biz o teklifi yapmışız gibi sürer.
  cmp2 20000 el: 2/1 +19/+7, SAYC +105/+70, Acol +46/+113, SEF +98/+67, Prec +94, Pol +70 (hepsi artı). v776. Kullanıcı onayıyla 6 sistemin kartında açık (CONVS'ta off yok, eski kayıtlı kartlara da ALL_ON ile açık gelir). v777.
- El sonu ekranı (kullanıcı: sonuç göstergesi Kuzey'in kartlarının altına kadar büyüsün): `#center .ddend` artık grid, Kuzey'in hemen altındaki boş
  şeritte, 372px genişliğinde (orta sütundan taşar, `align-self:center`, z-index 5): solda büyük sonuç (16-18px kalın) + altında "Ayrıntılar için dokun",
  sağda DD tablosu. Batı/Doğu elleri ve etiketleri kapanmıyor (412px telefonda 4 farklı elde denendi). v771.
  Kullanıcı yan yanayı istemedi ("sadece büyüt"): yine alt alta (sonuç kutusu + DD tablosu + "dokun"), Kuzey'in hemen altından, 330px genişlik,
  büyük yazı (sonuç 19-21px, tablo 17-18px), beyaz zemin, yan ellerin üstünde (z-index 5). v772.
  Kullanıcı: DD tablosu eskisi gibi kalsın → tablo kuralları geri (13/11px); büyük olan yalnız sonuç kutusu. v773.
  Kullanıcının ekranında kutu Batı/Doğu isim etiketlerini kapatıyordu → kutu 290px, 16-17px, ince gölge; Kuzey'in altı ile etiketler arasındaki
  boşluğa sığar (yükseklik ~46px); "dokun" yazısı 11-12px, tek satır. v774.
  DD tablosu + "dokun" sonuç kutusu ile ▶ Sonraki el arasında dikey ortada (`.ddend` flex:1, rtdd/ddtap margin auto); el bitince üst çubuktaki
  "Yeni El" gizli (ortadaki ▶ Sonraki el yeterli; G.phase done && G.result); robot balonu (.toast) z-index 8, tablonun önünde. v775.
- Uyuşmayan konvansiyonlar birlikte seçilemez (kullanıcı): eksik dışlamalar eklendi — `chk` xs nmf+xyz, `udca` xs lav+roman. Kayıtlı kartta ikisi
  birden açıksa `convFix` (app.js; SET yükleme + net.js kart eşitleme) varsayılanda kapalı olanı (oyuncunun seçtiğini) tutar. Kılavuz tablosu yenilendi. v769.
  Kullanıcı düzeltti: UDCA + Lavinthal birlikte oynanır (renk kontratında UDCA, SA'da Lavinthal/Odd-Even) → `udca` dışlaması geri alındı;
  play.js `udOn`/`lavOn`/`romanOn` kontrata göre (`g.trump`). Açıklama 10 dil, kılavuz yenilendi. v770.
- Kullanıcının isteği: 4-way'de karo transferi 3♣ (2SA doğal davet 8-9, 4'lü majör yok); Gerber papaz sorusu 5♣ (`gerbk`/`gerbkr`; 7SA: 4 papaz ve 34+
  ya da 3 papaz ve 37+). cmpold 2/1 3×20000 +301, SAYC +2. Cappelletti açıklamasına "4. elde yok" (motor zaten `!bal4`). Konvansiyon adları her dilde
  İngilizce (applyLang `c.n = c._n`; CONV_T adları artık gösterilmiyor, yalnız açıklamalar; kılavuz da). ROBOT_LEARNED v768. v768.

### 2026-12-01
- Kullanım kılavuzu (guide*.html, 10 dil): konvansiyon tablosu artık programdan üretiliyor: `node tools/guide/convtable.js` (CONVS + CONV_T +
  SYSTEMS + PRAC_GROUPS; `<!--convtable-->` işaretleri arasını yeniler): 48 konvansiyon, grup başlıkları, ↔ dışlananlar, "Açık olduğu sistem"
  sütunu. Eskiden yalnız TR/EN/NO/ES/FR'de elle yazılmış eski tablo vardı (XYZ, Checkback, Precision soruları vb. yoktu). CONVS/CONV_T değişince yeniden çalıştır. v767.

### 2026-11-30
- Kullanıcı Benjamin Twos'u kartında seçince "temel sisteminde çıkmadı" uyarısı: benji yalnız Acol'deydi ve 20+ eller rastgele denemede nadir.
  Artık benji SEF dışı doğal sistemlerde (2/1, SAYC, Acol; `sk !== 'sef'`), PRAC_RARE + PRAC_GEN `benji` (açıcıya 23+ ya da 20+ dengesiz el,
  `act` 'open'). 2♣ meta `cv strong2c, bj:1` (cv 'benji' yapmak −527'ye düşürdü). cmp2 benji: 2/1 −177, Acol −154; varsayılan kartlar 0. v766.
- Fotoğraftan el okuma (`js/photo.js`) BridgePlay'in kendi "dört eli göster" ekranını okuyamıyordu (kullanıcının NO ekran görüntüsü): dört renkli
  kart (yeşil ♣ hiç mürekkep sayılmıyordu, turuncu ♦) ve ♠ ♥ ♣ ♦ sırası. Artık yeşil = koyu mürekkep (`glyphs`), el kaydında hem brrb (♠♥♦♣) hem
  brbr (♠♥♣♦) sırası; her satırın rengi sembolden (`o.su`), solveSuit renge göre. Test: kullanıcının resmi 4×13 doğru; yapay siyah-kırmızı
  kayıt eski kodla birebir aynı sonuç. v765.

### 2026-11-29
- **Kitaplara göre sistemler** (kullanıcı: önce 2/1, sonra SAYC; sonra Acol/SEF/Precision/Polish listesi verildi: Benjamin Twos, Checkback/Roudi,
  Precision soru teklifleri, Leb after weak two, Serious 3NT). 2/1: yeni **XYZ** (`xyz`, x nmf; 2♦ GF `xyzgf` robot kullanır, 2♣ relay `xyz2c` robot
  yalnız anlar — başlatınca −174) 2/1 kartında açık: cmpold 80000 +528. `texasInt` silindi → Texas'ın parçası, yalnız güçlü 1SA'da (`ntShift<=0`;
  Acol −99 idi): SAYC/SEF/Polish +40/+50. Ad: Reverse Drury, Odd-Even Discards (Roman). v758.
  SAYC (v759): 1SA–2♠ = 3♣'e zorlama (`trm either`, fourWay/baron kapalıysa, her sistem); SAYC kartına `jordan`; 1♥–(1♠)–X negatif kontr = iki minör
  (robot yalnız okur, başlatınca −53). Texas+Leb'i SAYC'den kapatmak −1078 → açık kaldı. SAYC +123 (80000); Acol +55, SEF +78, Prec +85, Pol +104.
  v760: yeni `chk` Checkback Stayman (Roudi) (1x–1y–1SA–2♣; cevap 2M/3M destek, 2♥ 4'lü, 2♦ min / 2SA max uyumsuz), SEF kartında açık
  (cmpold 40000 +229); Acol'de nadir (cmp2 −12) → kapalı. Sıradaki: Acol Benjamin Twos, Polish.
  v761: yeni `precAsk` Precision Asking Bids (koz sorusu: 1♣–pozitif renk–artırma `tab`, cevap 6 basamak `tabr`, sonra iki büyük onör varsa RKCB yoksa manş),
  Precision kartında açık; cmpold 4×20000 +509 (önce RKCB'ye puan eşiği koymak −67 idi). Eskiden 1♣–1♠–2♠ "12-15 destek" okunuyordu.
  v762: SEF kartı landy + ghestem (michaels yerine) (cmp2 landy +157, ghestem +90; cmpold 40000 +172); Polish kartı gazilli (cmp2 +63; cmpold 40000 +183).
  v763: yeni `lebw` Lebensohl after their weak two (2x–X–P–2SA = 3♣ zorlama, 0-7; doğrudan 3 seviyesi 8-11), 6 sistem kartında açık (cmp2 2/1 +195, SAYC +204;
  cmpold 6×20000 +366).
  v764: `serious` Serious 3NT (2/1 GF, 3M uyumu, 3SA `ser` → ortak en ucuz kontrol `ctl` ya da 4M; robot yalnız cevaplar → DD 0), 2/1 kartında açık.
  `benji` Benjamin Twos (Acol: 2♦ GF `tag 2c cv benji`, 2♣ 19-22 dengesiz, zayıf ikili ♥♠; SEF'in 2♦ cevap dalını kullanır) cmp2 2×20000 −201 → kapalı.
  Benji iyileştirmesi gerekirse: 2♦–2♥'den sonra açıcının ikinci teklifi (2SA 23-24, 3SA 25-27) ve 2SA pozitif cevap eksik. Liste bitti.
- **2/1'i kitaplara göre (kullanıcı: "hepsini yap")** 4 adım: (1) konvansiyonlar, (2) açıcının 2/1 sonrası ikinci teklifi, (3) fast arrival, (4) kontrol teklifleri.
  (1) bitti: SYSTEMS twoone'da ogust/supx/fsf açık (cmp2 twoone 2×20000: ogust +324, supx +114, fsf +27; invMin −80 (şlem ellerinde 3SA'da kalıyor),
  drury −23, respx −48, nmf −1 → kapalı). cmpold twoone 40000: 451 kontrat, +328 IMP. Oyuncunun kayıtlı kartı değişmez. v756.
  (2)+(3) bitti: openerRebid'de 2/1 GF cevabından sonra ayrı dal (`rm.gf && cv twoOverOne`): 4M = minimum destek fast arrival (`tag 'fa'`, ≤13, kısalık yok),
  3 rs destek, 3 os sağlam 6'lı (top5≥4), 2 os 6+ / bekleme, 2SA 12-14 ya da 18-19, 3 seviyesinde yeni renk doğal. cmpold twoone 6×20000: +171 IMP
  (3 seviyesi yeni renk olmadan ≈0; min/max eklemek kötüleştirdi). Diğer sistemler 0. v757.
  (4) denendi, yayınlanmadı: 2/1'de 3M desteğinden sonra en ucuz kontrol (A/K/kısalık), geri kontrol ya da 4M, her yan renk kontrollüyse RKCB.
  4×20000: ilk hali −151, 2/1 GF ile sınırlı + eşik 31: −53 (yalnız 7 kontrat; robotun doğrudan RKCB'si DD'de şlemleri daha çok buluyor). Geri alındı.
- v753 geri alındı (kullanıcı: "araya giriş olmazsa Michaels"; 2/1 kitapları da — Hardy, Lawrence, Bridge World Standard — 1♣–2♣'yi Michaels sayar):
  hemen 1♣–2♣ yine Michaels; doğal 2♣ yalnız gecikmeli (1♣–P–1♥–P–P–2♣), zaten öyleydi. ROBOT_LEARNED v753 silindi, ROBOT_FIX_AT 22:00'a döndü. v755.
- Robot (kullanıcının sistem tercihi): rakibin kısa olabilen 1♣'üne (açış meta `len[0] <= 3`) hemen 2♣ doğal (`shortC`: 5+ iyi / 6+ ♣, 8-16, 5'li majör yok);
  Michaels ve Ghestem cue'su 1♣ üstünde yok. Precision/Polish değişmedi. cmpold: 1102 kontrat, −103 IMP (kullanıcının isteği, yayınlandı). v753 (sayı düzeltmesi v754).
- Robot: **Western cue bid** (kullanıcı onayı): ikimiz de teklif etmiş, majör uyumu yok, SA yok, rakibin doğal rengi 3SA altında = durdurucu sorusu
  (`wCue`, explainCall; `tag 'wcue'`). Ortak: durdurucu → 2SA (<14) / 3SA, yoksa uyum / 5'li renk / tercih, pas yok. Robot da 3SA diyecekken
  tek durdurulmamış rakip rengini sorar (`wAsk`, aiBid sonunda). cmpold 6 sistem × 20000 × 2: 68 kontrat, +8 IMP. v752.
- Robot (kullanıcı): 1♥ – 3♣ – P – P – 4♣ (açıcının rakip rengi cue'su) ortak pas geçiyordu → `opCue` (explainCall: güçlü, manşa forsing, `ocue`),
  ortak pas geçmez: 5'li diğer majör / açıcının majöründe 2+ ile manş / 5'li minör / tercih. Robotlar kendileri bu cue'yu yapmıyor → DD farkı 0. v751.
- Robot (kullanıcı, el 807): rakibin 3♣ barajına 4♣ (cue) ortak pas geçiyordu (teklif tanımsızdı: "Natural: undefined suit"). Overcall'a 3 seviyesi
  barajın rengi 4'te: minör → iki majör 5-5 (`cue4M`), majör → diğer majör + minör 5-5 (`cue4m`); ortak uzun majör / diğer majörde manş ya da 4SA
  (`cue4ask`) → 5m. cmpold 6 sistem × 20000 × 2 deste: 132 kontrat, +606 IMP (12'si artı). ROBOT_LEARNED v750, ROBOT_FIX_AT 29.11 20:00. v750.
- Tablette sağ sütundaki ikinci Online düğmesi kalktı (`rtCardHtml` boş, `#hRobot` gizli) → telefon gibi tek düğme, alt yazısız ortada. Online'a basınca
  "Şu an bu sistemde oynayanlar" penceresi artık hiç açılmaz, oyun hemen başlar (diğer masalar Açık masalar'da). v748.
- Ana sayfa: 6 sarı sistem düğmesi kalktı → tek büyük yeşil **🌐 Online** düğmesi (`rtOnlineBtn`, `.h2online`, satır boyu; geniş ekran kartı da aynı):
  başlığı TR "Online Sistem Kart" (kullanıcının seçimi, v749; "Online System Card" 10 dil, v747), basınca oyuncunun kendi kartının sistemiyle (`sysIs`, yoksa 2/1) hemen oturur. Açık masalar satırında oyuncu adının yanında sistemi (`· 2/1`, `.otsys`). v746.
- Ana sayfa 🌐 Online sistem düğmeleri (SAYC, 2/1…) artık konvansiyon kartı penceresi açmaz (kart "Konvansiyon kartım"da): basılan sistem kartın
  temel sistemi olur ve hemen oturulur (`rtOnline` → `rtOnSit(2)`); o sistemde başka oyuncu varsa yalnız onların listesi + Otur penceresi. Test: SAYC → el başladı. v745.
- Search Console (kullanıcı yaptı): sitemap.xml yeniden gönderildi, tr/en/no club.html için dizine ekleme istendi (canlı test yeşil).
  **Başlangıç (son 3 ay, 29.11):** 17 tıklama, ort. konum 30,9, TO %6,7; ülkeler Norveç 9, Türkiye 5, İspanya 2, ABD 1. 2–3 hafta sonra karşılaştırılacak
  (Sorgular + Ülkeler ekranı istenecek). IndexNow: `.github/workflows/indexnow.yml` (412 URL, 200 OK).
- **Google / SEO:** 10 dilde giriş sayfaları (`<dil>/index.html`) yeni başlık/açıklama/özellik listesi (robotlar senin kartınla, online masa,
  ücretsiz kulüp + kulüpte/online turnuva, IMP/MP, DD, 10 dil, internetsiz), "Sık sorulanlar" + FAQPage JSON-LD (`<!--faq-->`, `<!--faqld-->`,
  `<!--club-->` işaretleri). Yeni **`<dil>/club.html`** "Briç kulübünü ücretsiz kur" (SoftwareApplication + HowTo JSON-LD, hreflang, og-club-<dil>.png).
  `tools/og/og.mjs` yeni metinler + `TC` kulüp görselleri (CHROME=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome). Kök index: başlık/açıklama,
  featureList, noscript kulüp linkleri. sitemap: 10 club.html, lastmod. llms.txt: silinmiş Claude sistemi linkleri çıkarıldı, kulüpler eklendi.
  Metinler scratchpad seo/content.py + apply.py (tekrar çalıştırılabilir). v744.
- Kullanıcı: "Sosyal Bridge kalsın" → v719'daki ad değişikliği geri alındı: kulüp kartı düğmesi 🤝 Sosyal Bridge (Kulüpte / Online seçimi aynı),
  online kurulum "Sosyal Bridge · Online", yeni akşamın adı Sosyal Bridge, kulüpte hızlı kurulum başlığı ve turnuva adı, TD Hareket listesi (social),
  MV adları, kulüp bilgisi onay kutusu "Sosyal Bridge düğmesi". Gerçek Takım maçı (movement 'team') adıyla kalır. v743 / kulup-v222.
- Takım maçı seçicileri de masa sayısıyla (2–10): BridgePlay online (`ctQuickPick`, np = masa×4) ve kulüpte hızlı (`quickSocialPick`, pl = masa×4).
  Kulüp bilgisi: tek onay kutusu "🏆 Takım maçı düğmesi (kulüpte ya da online; masa ve el sayısı)" (`sb`, eski `tm` de işaretli gösterir);
  eski 2 masalık Takım maçı ve 🌐 Online onay kutuları kalktı; kulüp kartındaki 🌐 Online düğmesi kalktı (TD online'ı TD → Yeni turnuva'dan). v742 / kulup-v220.
- TD "Yeni turnuva" → 🌐 Online (evden): "Oyuncu sayısı" yerine **Masa sayısı** (`tables`, 2–30, hızlı 2–8; `players = tables*4`, `tdcTbl`);
  Kulüpte Takım maçında (social, tam masa şart) da masa sayısı (`tdcByTables`, kulup-v219); Mitchell/Howell/Barometre/İsviçre kulüpte oyuncu sayısı (yarım masa). Tur başına el varsayılanı 4 (eskiden 3). "Number of tables" 9 dil. kulup-v218.

### 2026-11-28
- Online masada misafir olarak görülen el (gizli eller -1) masadan kalkınca/masa sahibi gidince telefonda oyun gibi kalıyordu: kartlar "undefined"
  (kullanıcının ekranı, Nora rakip olarak oturmuştu). `gHidden(g)`: welcome'da savedG olarak saklanmaz, `leave`/takeOver hatası/`resume` böyle eli
  açmaz (yeni el / boş masa); `cardHtml(-1)` kart arkası (`.card.cback`). Asıl nasıl o duruma gelindiği P2P olmadan denenemedi. v741.
- Atış ipucu "(Lav-Liten)" → "(UDCA)" (play.js + 10 dil). Konvansiyon kartı başlığındaki ✕ → kırmızı "Kapat" (`.hclosex`). v740.
- Öğrenme raporu artık "Robot hataları" gibi son robot düzeltmesinden (`ROBOT_FIX_AT`, şimdi 2026-11-28 16:10 UTC) önceki elleri saymaz; düğmeyle
  gösterilebilir (`learnOld`, `ui.rbOld` ortak). Veri silinmedi. Her robot düzeltmesinde ROBOT_FIX_AT'i güncellemek yeter. v739.
- **Öğrenme raporundan robot düzeltmeleri** (kullanıcı raporu yapıştırdı; örnekler scratchpad fnt/rep.js ile bugünkü motorda yeniden oynatıldı):
  (1) ortağın 4+ seviyede çıkış kontrasına zayıf ve 5'li renksiz el pas (`cheap(os) >= 5`); (2) ortağın zayıf atlamalı araya girişiminden (`pc.m.max<=11`)
  sonra kendi rengi yok (`pWeak`); (3) ortağın 3SA'sından sonra uyumsuz renkte RKCB değil 6SA (`P.len[t]<3 && h.len[t]<=6`). Kalan iki örnek
  (uzun renkle kaçırılan şlem 70/164) dokunulmadı. cmpold 6 sistem × 20000 × 2 deste: 1840 kontrat, +3590 IMP (12 ölçümün hepsi artı). ROBOT_LEARNED v738. v738.
- **Takım maçı takılmasının nedeni bulundu** (iki sanal telefon, sahte DB, uzun oyun): el bitince sonraki el yalnız "Sonraki el" ile başlıyordu;
  sonuç ekranında kalan oyuncunun sırası (ya da ilk teklif) gelince bütün masa bekliyordu. Artık `ctPoll`: sonuç 10 sn gösterilir, sonra sonraki el
  kendiliğinden (`t.doneAt`, BridgeScore testi `ctBmOn` hariç, son el hariç). `ctSeatKey` geçersiz koltukta '' döner. Test: kimse basmadan 2 el art arda. v737.

### 2026-11-27
- **Takım maçı bekleme odası:** online Takım maçı "🪑 Masaları aç" ile kurulur (`info.lobby:1, byk`), oyun başlamaz: koltuklar alınır, oturan 4 sn'de bir hb yazar,
  herkes "n/m kişi oturdu" görür; açan kişi "▶ Turnuvayı başlat" (`ctGo` → `run/<d>/go`, kural: üye, bir kez) → oturanlar masaya geçer, boşlarda robot,
  sonradan gelen robotun yerine oturur. Lobide hiçbir şey oynanmaz (`ctLobby`: ctSit, ctHeadMine, runner.js, kulupler otRobots). Test (sahte DB, iki telefon) geçti.
  **Takılma çaresi:** başka oyuncu 25 sn oynamazsa masadakilere "🤖 X oynamıyor: robot oynasın" (`ctForceBtn`, `t.force[k]` 90 sn ctPresent false). Takılmanın asıl
  nedeni bulunamadı (canlı veri okunamadı). 10 dil. v736 / kulup-v217.
- Online masada (net.js `owner`) robot deklarer olunca yalancıyı insan oynamak zorundaydı (`at(d) || at(dm)`): artık robot deklarer iki eli de oynar
  (`at(d) || 'robot'`). Çevrimdışı (v698, `userControls`) ve kulüp akşamı (`ctSeatKey` yalancı→deklarer) zaten böyleydi; online masa unutulmuştu. v735.
- Online Takım maçında masa değişikliği yok (kullanıcı): `ctqPlan` artık tek tur (bpr = el sayısı, R 1) — her masa kendi oyuncularıyla bütün elleri
  oynar, her masada aynı eller (karşılaştırılır), "Diğer masalar bekleniyor" beklemesi yok. Önceden kurulmuş akşamlar eski planla sürer. v734.
- v727'deki "masadan kalkınca koltuğu sil" geri alındı (kalkan kişi kendi masasını kaybedip başka masaya oturabiliyordu). Koltuk kalır, `ctLeave` hb=0 yazar:
  başkaları orada robotun adını ve boş koltuğu görür (2 dk sonra oturabilir), kalkan kişi kulüpte "🪑 Masana otur" ile döner, başka koltuk seçemez. v733.
- Siteyi tarayıcıda açan herkese (telefon; PC'de yalnız Chrome kurulum sunarsa) giriş sonrası ilk iş "📲 Uygulama olarak kurulsun mu?" (`installAsk`,
  eskiden yalnız `?install=1`); "Şimdi değil" → 3 gün sonra yeniden (`SET.instAt`), kurulunca/uygulamada hiç. Hoş geldin ve kart penceresi ondan sonra. v732.
- Online Takım maçı kurulumu: seçilen el sayısı tam oynanır (`ctqPlan`: el sayısını tam bölen tur başına el 1–8, tur sayısı tam Howell'e en yakın;
  8 oyuncu 8 el → 2 tur × 4, eskiden 9). v731.
- Online Takım maçı tek telefona bağlı değil: masadaki her telefon, 3,5 sn oynamayan robotu oynatır (`ctStuck`, ctPoll `t.bk`); her hamle `a/<n>`'e
  bir kez yazılır (kural `!data.exists()`), ikinci kopya reddedilip `ctRebuild`. Test (iki sanal telefon, sahte DB): Emin'in uygulaması kapanınca
  Nora'nın telefonu oyunu durmadan sürdürdü. Gerçek sunucu (telefonsuz) yok: GitHub 5 dk'da bir, Cloudflare ücretsizde CPU sınırı → önerilmedi. v730.
- Online Takım maçı yavaştı / robot son kartı oynamıyordu: robotları en küçük anahtarlı oturan oyuncunun cihazı oynatır (`ctRunner`); o ayrılınca
  diğerleri 90+20 sn beklerdi. Artık `ctLeave` hb'yi 0 yazar (hemen devralınır), CT_AWAY 45 sn, beat 12 sn, ctPoll 8 sn takılınca hb'yi yeniden okur. v729.
- Online Takım maçında uygulaması kapanan/ayrılan oyuncu (2 dk beat yok) artık masada adıyla görünmez: masada robotun adı (`seatName` → `ctSeatsOf` `bn`),
  koltuk listesinde (`ctShowOpen`) boş koltuk "🪑 Otur"; başkası 2 dk sonra oturabilir (eskiden 10 dk; kural `seats` 120000). v728.
- Online Takım maçından kendi isteğiyle çıkan (goHome) oyuncunun koltuğu boşalır (`seats/<çift>_<a|b>` silinir → robot oynar, koltuk boş görünür;
  ✕ ile çıkarılanın koltuğu ise ona kalır). Kulüp sayfasında süren Takım maçı kartı büyük, yeşil, sarı çerçeveli, "🪑 Otur" düğmeli (`.ctlive`). v727.
- Online Takım maçında ✕ ile çıkarılan oyuncu "Masana otur" ile dönünce kick kaydı silinmiyordu → ctBeat onu 20 sn'de bir yeniden
  atıyordu. Artık `ctSit` kick'i siler, `CT.tbl.sitAt`; yalnız oturduktan sonraki kick sayılır; ctPresent'te kick, oyuncu yeniden atana dek. v726.
- Akşam penceresinde "🪑 Masana otur" düğmesi büyük (72px, 24px yazı). v725.
- Açık akşamın masa/koltuk penceresi (`ctShowOpen`, data-ov ctour + .ctseats) tam sayfa. v724.
- Bir masada oturan (online masa `Net.st.on` ya da kulüp akşamı `CT.tbl`) başka masaya oturamaz: Otur/Ortak/Rakip ve akşam koltuğu
  "Zaten bir masada oturuyorsun: önce masandan kalk." (10 dil). Aynı akşamda ikinci koltuk zaten yoktu (ctShowOpen pi>=0). v723.
- Açık masalar: robotlu her masada (gizli/şampiyona/turnuva değilse, oda no varsa) **🪑 Otur** — "başkalarına açık" (soloPub) seçimi
  artık şart değil; ev sahibi her durumda sormadan oturtur/izletir (G.tour hariç). Sistem penceresi listesi de. v722.
- Online Takım maçı kurulumu kulüpteki gibi: oyuncu 8–40, el sayısı 8–36 (`ctqPlan`: Howell tur sayısına göre tur başına el, toplam en yakın),
  özet "n masa · m el", altta ✕ + ▶ Hemen başlat. v721.
- Takım maçı seçimi (Kulüpte / Online) ve online kurulum penceresi tam sayfa (`.sheet[data-ov="ctq"]`, büyük düğmeler `.ctqbig`). v720.
- **Takım Maçı** (kullanıcının isteği): kulüp kartında 🤝 Sosyal Bridge + 🏆 Takım maçı yerine tek **🏆 Takım Maçı** (`data-clubtm`, tm ya da sb açıksa)
  → 🏛 Kulüpte (eski Sosyal Bridge akışı `quick=social`, adı "Takım maçı"; çiftler sıralaması, teamArch → sonuçlar + reyting zaten dahil)
  ya da 🌐 Online (`ctQuickPick`/`ctQuickStart`, clubtour.js): her üye başlatır (kural: `ot/$club/$tid/info` üye yaratabilir open:true ise),
  Howell açık akşam, boş koltukta isimli robot (`ctBotNm`, plan.seed), koltuk seçicide boş koltuk "🪑 Otur"; koltuk kaydı oyuncunun sys/conv'u →
  çiftin robotu onun kartıyla (`ctSeatsApply` p.sys/p.conv, `ctCardsOf`; runner.js aynı). Masadaki herkes ✕ ile çıkarır (`ctKick` →
  `run/<d>/kick/<k>`; çıkarılanın uygulaması masadan çıkar, koltuğu ona kalır, robot hemen oynar; yeniden oturunca kick silinir). v719 / kulup-v216.
- Robot ortak deklarer + oyuncu yalancıyken robotun claim'i oyuncuya sorulmuyor, hemen uygulanıyor (`robotClaim`: offline ve kendi taraf).
  Rakip robotun claim sorusunda "Robotlar" yerine robotun adı ("Leyla son 2 lövenin hepsini claim ediyor", 10 dil). v718.
- Dolu masa (4 insan): Açık masalar'da ve sistem penceresinde "🔒 ad · Dolu · 👁 İzle" (Otur yok); İzle doğrudan katılır (`data-jw` → join
  watch), açık masa izleyiciyi sormadan alır (`addWatcher`). O sistemde dolu masa varsa pencere düğmesi "🪑 Yeni masa aç" (`rtFullHere`). v717.
- Minör Transfer (`minorTr`) sistemden tamamen silindi (CONVS, bidding, pratik, CONV_T 9 dil; Baron xs yalnız fourWay). Varsayılan kartlarda
  robot farkı 0 (8000 el × 3 sistem). `udca` adı: EN "Upside-down signals (UDCA)", TR "Ters işaretler (UDCA)", NO "Lavt som styrke (UDCA)" + 6 dil. v716.
- Kayıtlar'da kurulmamış varsayılan durum ("Briç Turnuvası · Başlamaya hazır") "Şu anki turnuva" sanılıyordu → artık yalnız gerçek turnuva
  (running/finished/setup+roundCount). Sil sonrası eski kurulum formu (`renderAdminTab`) menünün altına çiziliyordu → TD konsolunda çizilmez,
  `adminReset` true döner, `tdcResetNow` her onayda TD'yi yeniden çizer. kulup-v215.
- TD "Yeniden kur" ekranı (‹ Geri, menü yok) kalktı: kurulum her zaman "Yeni turnuva" gibi (Menü + Çıkış; `drawSetup` again=false). kulup-v214.
- TD "Yeni turnuva" en üstte **🏛 Kulüpte / 🌐 Online (evden)** seçimi (`TDC.w.where`, `tdcWhere`); Hareket listesi ikisinde de
  (online: Mitchell/Howell/Barometre/İsviçre; kulüp: + Sosyal). Online → `otStartQuick({np,bpr,b,mov})`. MOVS'tan 'online' kalktı. kulup-v213.
- Kulüp programı eski sekmeli paneli (BridgeScore/Kurulum/Oyuncular… + "Kulüpte / Online (evden)") artık açılmaz (yalnız Servet'in test sayfası
  `bgTestOn`): `setupOnline` gelirse TD konsolu "Yeni turnuva" Hareket = **Online (evden)** seçili açılır (`window._tdcOnline`, MOVS 'online').
  Turnuvayı oluştur → `otStartQuick` (açık akşam hemen başlar, Howell, TD'nin kendi sistemi, boş koltukta robot). Planlı/kayıtlı online turnuva
  formu artık ekranda yok. kulup-v212.
- Kullanıcının sistemi (v715, ROBOT_LEARNED 715): 1 seviyesinde renk açışına 1SA araya 15-17 (eskiden 15-18). Rakibin 1SA'sına X
  (doğrudan ya da 4. el; DONT'ta değil) = `tag 'ntX'` "bende de 1SA açışı var" 15-17 dengeli; `virtNT(x)`: rakip yalnız pas geçtikçe
  açık artırma 1SA bizim açmışız gibi kopyalanır (ntShift 0) → Stayman/transfer/cevaplar. Cappelletti ceza kontrası (cappX) kalktı;
  4. elde Cappelletti zaten yoktu (`!bal4`). Kontrdan sonra 1SA 18-19, atlamalı 2SA 20-21 (explainCall).
  DD (cmpold, HEAD'e karşı, 6 sistem × 20000 el × 2 deste): +359 ve +226 = +585 IMP (yalnız 15-17 değişikliği −206 idi).
- Çıkış kontrü: güçlü X (17+) da "Takeout double: 12+ HCP…" diye açıklanır (`strong:1`, robotun kendi `min:17` okuması aynı → 20000 el
  SAYC/2/1 0 kontrat farkı; min 12 denendi: −128/−116 IMP, geri alındı). Oyuncunun X'i takeout (12+) okunur (eskiden ilk aday 17+).
  Kontr edenin ortağın basit cevabından sonraki teklifi `explainCall`'da "After my takeout double: … 17+" (SA 18+); BID_PH 10 dil. ROBOT_LEARNED v714.
  Online şeridi ince ve düğme değil (yalnız başlık); sistem adları açar. v714.
- Sistem düğmelerinin altındaki altı 🌐 Online kalktı; üstte tek, tam genişlikte yeşil **🌐 Online** (`.rtonbar`, kartın sistemiyle
  `rtOnline`); telefon kutusu ve tablet Sistem masası kartı (başlık yerine). Sarı düğmeler o sistemle aynı pencereyi açar. v713.
- Masa sahibi, deklarasyon tablosunun başlığında misafir oyuncunun adının altında kırmızı ✕ görür (`auctionTable`, `data-kickask`);
  telefonda deklarasyon sırasında oyuncu etiketleri görünmediği için çıkarma düğmesi yoktu. v712.
- Online masada her tarafın robotu o taraftaki oyuncunun kartıyla oynar ve açıklar (`sideCards`: karşı tarafta oturan insanın kartı).
  Yeni: kart `st.psys` (oyuncunun gerçek sys/conv'u, cardV'den bağımsız); biri oturunca deklarasyon sürüyorsa `G.cards` hemen yenilenir. v711.
- Açık online masaya (gizli değil, turnuva/şampiyona değil) her istek artık sormadan oturur (`sit` bayrağı şart değil; eski sürümlerden gelen
  istek de). Online panel ve katılma ekranındaki metinler buna göre (EN/TR/NO + 6 dil). v710.
- Sayfa yenilenince eski masaya otomatik dönüş (`autoRejoin`, `bridge-last-table`) "Host'un kabul etmesi bekleniyor" penceresini açıp
  bırakıyordu. Artık sessiz: pencere açmaz, `sit:1` ile (açık masa hemen oturtur), 15 sn'de oturamazsa vazgeçer ve masayı unutur. v709.
- Kullanıcının listesi (v708): Ayarlar'dan Yön, Deklarasyon açıklamaları, Robotları düzelt, Zorunlu kartı oyna ve "uçakta internetsiz" satırı kalktı;
  her açılışta `SET.seat=2, auto=true, expl=true, fixBot=false` (start + acctLoad). Online penceresi: yön sormaz (yalnız 🪑 Otur → Güney),
  WhatsApp/SMS yok (`convCardHtml(true)`). Açık masalar'da 🔌 saat satırı gösterilmez. Otur → önce 🤝 Ortak / ⚔️ Rakip (`data-jsw`).
  Masadan çıkarma ✕ (`.kickx`) büyük kırmızı. Online olunca robotlar eski adlarını korur (`st.botNames`, becomeHost'ta seatName; `v.bots` ile misafire).
- Açık masalar satırı artık yalnız oyuncunun adı + **🪑 Otur** (`data-jsit`; kapalı masa 🔒 ad, düğmesiz). Otur → `hello` içinde `sit:1`;
  açık masada (soloPub ya da açık online) ev sahibi sormadan boş koltuğa oturtur (`seatPlayer`), ev sahibine "… masana oturdu (✕ ile
  çıkarabilirsin)" uyarısı; ✕ isim yanında (`data-kickask`). Online penceresindeki liste de Otur. P2P burada denenemedi. v707.
- Nora'nın tableti 18:33'ten beri `online/nora` yazmıyor (Emin'in telefonu yazıyor, `tbi` dolu). Kod tablet boyutunda çalışıyor (mock);
  neden bilinmiyor; v706 (oturum hatasında yeniden deneme) sonrası tablet yeniden yazdı, iki cihaz birbirinin masasını gördü (kullanıcı onayladı). Açık masalar'ın altında küçük durum satırı `🔌 ss:dd ✓ / ⚠️ <neden>` (`st.beatSt`: out/offline/nopin/session/err…);
  oturum hatası artık kalıcı sessiz değil (`st.sess = null`, sonra yeniden dener). Bu oturumda ortam `bridge` (Firebase okuma izni). v706.
- Ana sayfada sarı sistem düğmesi (🤖 SAYC…) de artık 🌐 Online gibi kart seçimi + oturma açar (`data-rtopen` → `rtOnline`); robot
  sistem masasını izleme ana sayfadan kalktı (`rtWatch` başka yerden çağrılmıyor). v705.
- **GitHub kulüp robotu** (`.github/clubs/runner.js`, 5 dk'da bir) açık akşamın kimsenin oturmadığı masalarını da oynuyor ve akşamı
  kulübe kopyalıyordu (akşam kendi kendine "Tamamlandı", silince geri geliyordu). Artık koltukları uygular (`ctSeatsApply`), `ctIdle`
  masaları oynamaz/beklemez; silinmiş akşamı kopyalamaz. TD silince `bm/otGone/<tid>` (kural: üye yazar) → ne TD sayfası (`otMirror`)
  ne runner bir daha kopyalar. kulup-v211.
- Tablet/PC'de (geniş ekran `#hRobot` Sistem masası kartı) de her sistemin altında 🌐 Online; kart artık 2 MB live dosyasını beklemeden çizilir. v704.
- TD konsolunda online akşamı 🗑 ile silmek yalnız kulüpteki kopyayı siliyordu, online turnuva (`ot/<kulüp>/<id>`) kalıyordu → geri geliyordu.
  `adminReset` artık `state.online.tid` varsa online turnuvayı da siler (tek tuş + bir onay). kulup-v210.
- Açık masa başka telefonda görünmüyordu: masalar PeerJS odalarıyla aranıyor, mobil ağda çoğu zaman ulaşılamıyor. Artık dakikalık
  `online/<ad>` kaydı `tbi {k,pub,ph,b,ct,n}` taşır; `tablesHtml` doğrudan bulunamayan masaları bundan aynı ayrıntıyla çizer (katıl düğmesi
  yalnız açık + oda no varsa). Online'da oturunca hemen `Cloud.beat()`, Listeyi yenile de okur. v703.
- Açık masalar (`Net.tablesHtml`, önce örnek resim gösterildi, onaylandı): masada ne oynandığı — 🌐 online / 🤖 robotlarla, el no,
  "Deklarasyon sürüyor" ya da "Kontrat: 4♠ Doğu, löve 7/13" (tableInfo `ct`), sistem + açık konvansiyonlar (prof.sys/conv, 6'dan fazlası +n),
  oyuncular yönleriyle. v702.
- **Kimsenin olmadığı masa oynanmaz** (kullanıcının isteği): (1) Kulüp açık online turnuvasında hiç oyuncu oturmamış masa (`ctIdle`: plan
  açık + masadaki dört koltukta anahtar yok) robotlarca oynanmaz, tur onu beklemez (`ctCurRound`, `ctTablesOf`); hiç kimse yoksa akşam
  bekler. Oturmuş ama sonra ayrılmış oyuncuların masasını robotlar bitirir (tur donmasın diye). kulupler `otRobots` da koltukları uygular.
  (2) Robot sistem masaları (`robots.yml`) artık yalnız son 3 saatte bakılan sistemleri oynar: 🤖 düğmesi `rtw/<sistem> = zaman` yazar
  (`rtWant`, 20 dk'da bir; kural `rtw/$sys` herkese okunur, girişli yazar), `want` işi jq ile seçer; elle/push çalıştırma hepsini oynar.
  Matristen eski 'claude' çıkarıldı. Bakılmayan masada "Bu masada kimse yoktu… bir saat içinde" uyarısı. v699 / kulup-v209.
- Robot partner deklarer olunca eli robot oynar, oyuncu yalnız yalancı (`userControls`: decl === pd(U()) → false; test: partnerin
  deklarer olduğu el kendiliğinden bitti). Masadan kalkınca (`goHome`) el artık saklanmaz → hep "▶ Başla" (konvansiyon seçimi açılır). v698.
- 🌐 Online artık hiçbir şey indirmez (eskiden ~2 MB live-*.json): pencere hemen açılır, basılan sistem kartın temel sistemi olur,
  koltuk seçilince (`rtOnSit`) oyun başlar (robot adları varsayılan, masa açık `soloPub`). v697.
- Sistem masası izleme ekranında 📊 Masalar düğmesi kalktı. 🌐 Online penceresinde o sistemde oynayıp başkalarını kabul eden
  oyuncular "Katılmak iste" ile (`rtOthers`, Net.st.tables, host'un prof.sys'i). Oturan oyuncunun masası zaten Açık masalar'da açık (soloPub). v696.
- Ana sayfa: kulübün açık online turnuvası artık Açık masalar'da değil, yalnız Kulüpler içinde (`ctCardHtml` ana sayfadan çıktı).
  Her sistem düğmesinin altında **🌐 Online** (`data-rton` → `rtOnline(k)`): önce konvansiyon kartı (`convCardHtml`, sistem/konvansiyon
  değişince pencere yeniden çizilir), sonra o sistemin sürekli robot masasında koltuk (`rtSit`; robotlar oyuncunun kartıyla oynar). v695.
- Ana sayfa: üstteki 🧩 Bulmaca düğmesi kalktı; 🎯 Teklif alıştırması kutusu artık **🧩 Bulmaca** (puan/✅ alt satırında, `#hPuzzle`).
  Basınca Günün problemi açılır; pencerenin üstünde iki sekme (`pzTabs`: 🧩 Günün problemi / 🎯 Teklif alıştırması). v694.
- **Kulüp bilgisi / logosu açılmıyordu** (TD şifresiyle, her kulüpte): kulüp programı 8 canlı akış (EventSource) açıyordu; telefon bir adrese en çok 6
  bağlantı açar → okuma isteği hiç cevap almıyordu. Artık yalnız `state`, `boards`, `tdcalls` akış (`_LIVE`, core.js), diğerleri 5 sn'de bir okunur
  (playerdb 60 sn). Bilgi/logo okuması 12 sn'de cevap gelmezse uyarı (`fetchT`). kulup-v208.
- **Masa kodu kalktı** (kullanıcının kararı): BridgePlay'e girmiş üye her turnuvada kodsuz oturur (`bgPlayerSit` → `_quickSeat`,
  club-auth 167 koşulu `_quickTeam||me()`, setLive her zaman `q:1`). TD → Kulüp ayarları'ndan 🔢 Masa kodları ve 🔗 Oyuncu bağlantısı
  kaldırıldı (sonra 📺 Ekran da, kulup-v205; BridgePlay kulüp kartındaki 📺 Ekran düğmesi duruyor). Firebase kuralı: bm/{state,movements,pairs,boards,approvals,tableLocks,boardLocks,ready,kicks,tdcalls,logs,hands,dd,archives,playerdb}
  her üyeye yazılabilir (eskiden yalnız turnuva yokken/hızlı maçta). Bedeli: giriş yapmış herhangi bir üye bir kulübün skorlarını
  teknik olarak değiştirebilir (kullanıcıya söylendi). bm/info ve bm/logo yalnız sahip/TD'de kaldı. kulup-v201.
- Kulüp bilgisi/logosu boş geliyor (kullanıcı, 27.11): okuma başarısız olunca pencere boş açılıyor, boş formu Kaydet bilgiyi DELETE ediyordu
  (olası silinme yolu). Artık okuma hatasında pencere açılmaz (uyarı), dolu bilgi boşaltılınca önce sorulur (`_tdcInfoHad`). kulup-v203.
- Kullanıcı kulüp bilgisi + logosunun kaybolduğunu söyledi; kodda bunları silen yol bulunamadı (td-console tdcInfoSave boş formda
  DELETE eder; logo seçicide "yok" DELETE eder). Hangi kulüp olduğu soruldu.
- **🌐 Online, hemen başlayan açık turnuva** (v691/kulup-v202): BridgePlay kulüp kartında turnuva yokken `data-clubonline` →
  kulupler `?role=admin&online=1` (setupOnline) → formda "▶ Hemen başlat — boş koltuklarda robotlar oynar" (`otStartOpen`: info.open=true,
  plan `ctMakePlan` open dalı: np/2 (çift) boş çift, kayıt yok). Oyuncu: kulüp kartı/ana sayfa kartı → `ctShowOpen` (bu turun masaları,
  koltuk adı ya da 🤖 → 🪑 Otur) → `ctTakeSeat` `run/<d>/seats/<çift>_<a|b> = {n,k,ts}` → `ctSit`. Plan her yerde `ctSeatsApply(plan, seats)`
  ile okunur (ctList, sonuçlar, kulupler canlı/ayna). Boş koltuk = robot (ctPresent), boş masaları oturan oyuncuların uygulaması oynar
  (`ctHeadTest` artık `i.test || i.open`). Masadayken `ctBeat` koltukları yeniden okur (sonradan gelen robotun yerini alır).
  🌐 Online düğmesi yalnız TD kulüp ayarlarından açarsa görünür: TD → Kulüp bilgisi → "BridgePlay'de Online düğmesi" (`bm/info/ol:1`, v693);
  basan sahip PIN'siz doğrudan online kuruluma girer (`_ownerAuto` → bridgeSession, `setupOnline=true` club-auth'ta, kulup-v206),
  diğerlerine TD girişi (kulüp şifresi) sorulur, sonra yine online kurulum açılır.
  Kurallar: ot run t/a, t/res açık turnuvada her üyeye; seats: boşsa, kendininse ya da sahibi 10 dk yoksa (hb). Test: iki oyunculu mock (Nora G, sonra Emin K).

### 2026-11-26
- **Yeni BridgePlay (/yeni/) silindi**: kullanıcı görünüşü, kullanımı, eksikleri ve fikrin kendisini beğenmedi; eski programla devam.
  Kod git geçmişinde (son hali commit a40f456). `yeni/` klasörü de tamamen silindi (kimse kullanmamıştı). Eski program hiç değişmedi.
  Ders: büyük yeniden yazım yerine eski programı adım adım iyileştir; büyük işe başlamadan küçük bir örnek ekranı göster, onay al.
- **Claude sistemi silindi** (SYSTEMS 'claude', CONVS 'claudex', bidding.js kontrası, app.js Claude penceresi/robot masası/meydan okuma,
  {en,tr,no}/learn/claude-system.html, sitemap, index.html bağlantıları, robots.js). Kayıtlı `SET.sys/opp === 'claude'` → 2/1 (`start()`).
- **10 yeni konvansiyon** (hepsi `off`, kullanıcı işaretleyince robotlar oynar; kullanıcı Walsh ve Baron için yaygın şekli seçti):
  Flannery (`flan`, xs multi), Voidwood/Minorwood (anahtar kart cevapları artık sorunun 4 basamak üstü: `stp(k)`, `pm.void`),
  Ghestem (`gh`, xs michaels), Jordan 2NT, Landy (`landy`, xs capp+dont), Kokish (`kok`/`kokr`, virt2N 2♣-2♦-2♥-2♠-2NT'yi de 2NT açışı sayar),
  Walsh, Baron (1NT-2♠/2NT-3♠, xs fourWay+minorTr), Gazilli (`gaz`/`gazr`). Yeni `xs` (birden çok dışlama) + `E.convOff(k)`.
  DD ölçümü (scratchpad fnt/cmp2.js: aynı motor, konvansiyon kapalı/açık): Flannery +314, Gazilli +161, Walsh +121, Minorwood +74,
  Landy +72 (2/1'de Capp yerine +170), Voidwood +48, Baron +44 (4 yollu yerine −8), Ghestem +19 (Michaels yerine −97), Jordan −37, Kokish −110.
  CONV_T 9 dil, BID_PH 15 yeni ifade, ROBOT_LEARNED v689.
- **Bütün konvansiyonlar ölçüldü** (cmp2.js her biri açık/kapalı 20000 el; cmpold.js = HEAD motoruna karşı). Düzeltmeler (v690):
  RKCB belirsiz cevap (0/3, 1/4, 2+Q=5) yüksek okunur `mine+alt<=total`; koz kızı yüzünden 5'te durma yalnız cevap kızı reddettiyse ve
  uyum 8'liyse; grand: tüm anahtar + kız + 8'li uyum + est≥34 + HCP≥31; Inverted Minors 3m baraj artırmasına açıcı pas (18+ 3NT, 5m);
  Ogust cevabından sonra soran yapay cevabı pas geçmez (19+ normal şlem yolu); Gambling 3NT pası bir minörde de stoper ister.
  HEAD'e karşı 240000 el: 2/1 +864, SAYC +319, Acol +911, SEF +793, Precision +634, Polish +807 = +4328 IMP.
  Hâlâ kaybettirenler (değiştirilmedi, kullanıcıya önerildi): SJS (WJS'e göre −211 / SAYC −136), Kokish −110, Forsing 1NT −87 (2/1'in parçası).
  Denenip geri alınan: NT oyununda uzun rengi puana saymak (SAYC −320).
- Kulüp sonuçları (`kulupler/results-page.js` ddHtml): double dummy artık löve sayısı değil seviye (löve−6, '–'), NT ♠ ♥ ♦ ♣, K/G/D/B dört satır,
  par satırı '4♥ E +1 −450' (ana uygulamanın `ddTabHtml` gibi). kulup-v200.

### 2026-11-25
- **Yeni BridgePlay beta** (`/yeni/`, kullanıcının kararıyla sıfırdan; ad BridgePlay, fotoğraftan el kalır, el sonu koçu/geri alma/el geçmişi/Haftam,
  QR, ses, otomatik kulüp algılama, WhatsApp ile oturma, kamera, grafik/rozet, bildirim, mağaza YOK). Aynı Firebase ve hesaplar
  (eski programdaki giriş `bridge-table-name` + `bric-masasi-v2.SET.pinH` otomatik devralınır; `sess/<uid>` PIN kontrolü aynı).
  Kulüp verisi aynı yollarda (eski/yeni birlikte çalışır). Yapılan: giriş/kayıt, ana sayfa, ayarlar (dil TR/NO/EN, tema, büyük yazı),
  kulüp listesi, kulüp sayfası + bilgi, canlı Ekran (SSE), sonuçlar + board seyahat kartı, robotlarla oyna (6 sistem, teklif kutusu,
  açıklama, 💡 öneri, kart oyunu, DD karşılaştırma, fotoğraftan el). **Sıradaki:** kulüpte masa/skor girişi ve TD (şimdilik eski programa link),
  online masa/lobi/sohbet, diğer 7 dil, puan/reyting kaydı.
- **BridgePlay beta: kulüpte masa + skor + TD** (`yeni/app/tourn.js`, `table.js`, `td.js`; `bp2-v2`): Masaya otur (dolu masa yok, telefonun masası
  `bp2-seat`; hızlı maçta kodsuz, yoksa `gate/live.k`/önek ile `tsess`), 4 isim → pairs, board listesi (canlı), tek sayfada skor
  (seviye/renk/X/oynayan/sonuç/atak; eski kayıt biçimi, PATCH), sosyal/takımda `boardLocks`, tur sonu hareket rehberi, bütün masalar
  bitince sonraki tur / son turda otomatik bitiş + arşiv. TD: sahibi şifresiz, diğerleri kulüp şifresi (`csess`); hızlı Takım maçı /
  Sosyal Bridge (`quickStart`), masa boşalt, board düzelt/ADJ/oynanmadı/sil, sonraki tur, bitir, sil.
- BridgePlay beta (`bp2-v3`, 26.11): TD → Yeni turnuva (Mitchell/Howell/Barometre; `movements.js` = kulupler/core.js üreteçleri, `clubStart`,
  masa kodları `secret/tcodes` + live.k), 🔑 Masa kodları; 10 dil (i18n.js); Online masa/lobi/sohbet kutusu şimdilik eski BridgePlay'i açar (`../`).
  **Sıradaki:** online masa/lobi/sohbet'i yeni programa yazmak, İsviçre (Swiss) hareketi, robot oyunu puan kaydı.
- Kulüp programından **kamerayla dağıtma** kaldırıldı (cardcam.js'in kamera kısmı, TD 'Kamerayla dağıt' düğmesi, kulupler'de photo.js); DD analizi kalıyor. BridgePlay'deki 'fotoğraftan el oku' duruyor (sorulacak).
- **Kulüp programı canlı akış:** `DB.subscribe` artık Firebase SSE (EventSource; put/patch `_setPath`, `auth_revoked`→yeni token, kesilince
  yeniden bağlanır, açılamazsa 4 sn/15 sn (gizli) yoklama). Eskiden her cihaz 8 anahtarı (üye listesi dahil) 2 sn'de bir indiriyordu.
  **Çevrimdışı:** `setBoards/setApprovals/setTableLocks` → `DB.setDiff` (yalnız değişen kayıtlar PATCH; başka masanın skoru ezilmez);
  kuyruk 8 sn'de bir + açılışta + ekrana dönünce denenir, "⏳ Bağlantı bekleniyor: n gönderilecek" (`#bmQueue`).
  **Hareket rehberi:** tur sonu ekranında `bgMoveGuideHtml` (➜ Masa n / bu masada kal, KG/DB pusula, alınacak board'lar, bu masanın board'ları → Masa m).
- **Unutulan turnuva (kullanıcının isteği):** `.github/workflows/close-stale.yml` 15 dk'da bir `.github/stale/close.js` (FIREBASE_DB_SECRET):
  1 saat skor yoksa başlatana (`state._by`, adminStart'ta; yoksa kulüp sahibi) `destek/<k>/m` yönetici mesajı (TR/NO/EN) + `_idleWarnAt`;
  30 dk sonra hâlâ skor yoksa turnuvayı bitirir, arşivler (hızlı → teamArch), live'ı siler (`_autoFinished:'idle'`). Elle çalıştırma: dry=1 yalnız yazdırır.
- Ekran: sıralama telefonda tam sayfa ve ekrana sığar (`.sb-scroll`/`.sb-rank`, yön ve çift no sütunu gizli); "● Canlı" rozeti
  BridgePlay'in Kulüpler çubuğunda (`postMessage {bpLive}` → `#cvLive`); Masalar'da yalnız oynanan board numaraları (skor yok).
  Turnuvayı başlatan telefon (`localStorage bp_myTourn`, adminStart) 20 dk skor girilmezse "Turnuva bitti mi?" sorar
  (`myTournCheck`, 3 dk'da bir; 🏁 TD'yi açar, "Devam ediyor" 20 dk erteler). Yalnız BridgePlay açıkken çalışır.
- Ekran (role=screen): üstte yalnız kulüp + "● Canlı" rozeti + tur; çevrimiçi/dil/tema/çıkış ve 🏆 başlık yok (`body.screen-role`).
  Sonuçlar artık uygulama içinde (`openClubs('?club=..&results=1')`, eskiden yeni sekme). Masalar sekmesinde masanın oynadığı
  board'lar + KG skoru (`.tc-played`). Son turun bütün board'ları (oynamış her masada) bitince son skoru giren masa turnuvayı
  kapatıp arşivler (`bgQuickFinish` artık hızlı olmayan turnuvalar için de; `_autoFinished`). Yönetici → Tüm oyuncular: ✉️ herkese /
  işaretlenenlere mesaj (`playersMsg`, `Net.supReply`). Unutulan turnuva görevi kullanıcı onayıyla eklendi (yukarıda).
- GitHub Pages yayını (pages build and deployment) 25.11 öğleden sonra üst üste 500 hatası verdi (GitHub kesintisi): site v680'de kaldı; düzelince yeni bir commit yayını yeniden tetikler.
- Kullanıcının sistem/konvansiyon tanımlarıyla karşılaştırıldı; farklı olanlar onun tanımına çekildi (motor + CONVS + CONV_T 9 dil):
  WJS 3-6, SJS 17+, Drury 9-11, Multi 5-10, Inverted Minors baraj 6-9, NMF 10+, SAYC/Acol 2 seviyesi yeni renk 10+.
  Ölçüm (12000 el her biri): SAYC +20, Acol −19, invMin +23, SJS +14, NMF −3, Drury −10, Multi 0, Muiderberg 6-10 −168 → kullanıcı onayıyla 5-10'a geri alındı.
  Claude Sistemi/Kontrası ve Multi'nin "güçlü dengeli" seçeneği kullanıcının metnine göre değiştirilmedi.
- **Forsing 1NT** ayrı konvansiyon (`fnt`, core.js CONVS; 2/1'de açık, SAYC/Acol/diğerlerinde kapalı; eski kayıtlı kartta `fnt` yoksa
  2/1'i izler). bidding.js: `suitResponses` 1NT 6-11 (2/1 ile 6-12), 3'lü 10-11 doğrudan 3M değil önce 1NT; cevapçının ikinci teklifi
  (`tag 'nt1f'` → 3M davet / zayıf uzun renk oynamak için / ikinci renge uyumla pas / 2M tercih / 2NT 10-11); pas geçmiş elin 2 seviyesi
  yeni rengi 9-11 forsingsiz. Test: eski/yeni motor DD karşılaştırması 24000 el, 113 kontrat değişti, +136 IMP; SAYC 0 değişiklik.
- TD BridgeScore: "Başlamaya hazır" ve oynanan turnuva ekranında altta 🗑 (tam yetkili TD) → tek soru, siler ve yeni turnuva kurulumuna geçer (`tdcResetNow`).
- **Hızlı Sosyal Bridge:** kulüp kartında 🤝 Sosyal Bridge (kulüp bilgisi `bm/info/sb:1` açıksa) → `?role=admin&quick=social` →
  `quickSocialPick()` (oyuncu 8–40, board 8–36; varsayılan 12/12) → `quickSocialGo()`; takım maçının bütün altyapısını kullanır (`_quickTeam` bayrağı
  + `_quickKind:'social'`: şifresiz, kodsuz masa, kilit, geri dönüş, bitince `teamArch`). BridgeScore takım maçıyla aynı: atak sorulmaz (`_noLead`).

### 2026-11-24
- TD → Menü → Kayıtlar: "🏆 Takım maçı" listesi, her sonuç 🗑 ile silinir (`tdcDelTeam`, yalnız kulüp yöneticisi; kural bm .write).
  Konvansiyon çalışırken (`pracList()`) açılışta ve hesap değişince de yarım el saklanmaz → hep "Başla".
- **Takım maçı kendiliğinden biter:** son board'u giren masa (`bgQuickFinish`, core.js; table-play allDone) iki masada 16 board
  bitince durumu finished yapar, `teamArch/q<_startedAt>`'a yazar (aynı id → iki telefon bir kez ekler), live'ı siler.
  Hiç board oynanmamış takım maçı arşivlenmez ve sonuçlarda gizlenir (`resArc`). Bitmeyen takım maçı live'da 5 saat sonra görünmez (`t.q`).
- Takım maçı kurulunca sayfa yeniden yüklenmiyor: `quickEntry()` masa listesini aynı sayfada çizer (yeniden yüklemede bazen kod
  kutusu çıkıyordu). Kurulmuş ama başlamamış turnuva (status setup) takım maçını engellemez, yerine geçer. Hızlı takım maçında TD: üye (`qtMember()`, td-console) masaların durumu (masaya basınca o masaya oturma ekranı `tdcSit`; dolu masa 🔒 `tdcTaken`, doğrudan açılışta `bgTableTaken` "Bu masa dolu"; skor düzeltme yok) + Turnuvayı bitir + Çıkış görür (⚙️ ve menü yok; 🔑 Kulüp şifresi → `tdcPwLogin`, şifreyle giren `_tdPw` = tam panel); sahibi tam panel, ikisi de şifresiz; üye `role=admin` → şifresiz (state `_quickTeam` running).
- **Açılışta her zaman güncel sürüm:** app.js `updatefound` (açılıştan sonraki 20 sn içinde ya da sakin ekranda) → tam ekran
  "Güncelleniyor…" (`#updWait`), yeni SW devralınca hemen yeniden yüklenir; 20 sn'de bitmezse eski sürüm sürer, şerit önerir.
  Kulüp programı (kulupler/) zaten network-first.
- **Hız:** telefonda gizli robot masası kartı (#hRobot) için her açılışta inen ~2 MB live-*.json artık yalnız kart görünürse
  (`rtShown`); Google Fonts sayfayı bekletmiyor (media=print onload) ve sw.js'de `fonts-v1` önbelleğinde. Web Push hafif (günde bir abonelik) → kaldı.
- Kulüpte süren takım maçı varken üye kulübe girince masa kodu ekranı yerine masa numaraları (`bgPlayerEntry('00')`).
- Takım maçı Hareket listelerinden kalktı (yalnız 🏆 düğmesiyle). 🏆 düğmesi BridgePlay'de yalnız kulüp yöneticisi açarsa
  görünür: TD → Kulüp bilgisi → "Takım maçı düğmesi" (`bm/info/tm:1` yalnız düğmeyi gösterir; düğmeye basan her üye şifresiz başlatır; masa kodsuz oturma `state._quickTeam`'dan da anlaşılır). Takım maçında telefon kapanınca
  aynı masaya döner — yalnız oturan kişi (`bg_seat` içinde `u`; aynı telefonda başka isim kendi masasını seçer) (koltuk `c:'Q<masa>'`, `?role=table&qt=<masa>`). BridgeScore'da turnuva Sil tek soru (`adminReset(true)`).
  Ana sayfa sistem adları büyük/kalın. Konvansiyon çalışırken masadan kalkınca el saklanmaz → "Başla" (`goHome`, `pracList()`).
- **Üye takım maçı:** BridgePlay'e giriş yapmış her üye (`me()`, `sess/<uid>/k` var) kulüpte başka turnuva yoksa 🏆 Takım maçını
  şifresiz başlatır; Firebase kuralı: bm/{state,movements,pairs,boards,approvals,tableLocks,boardLocks,ready,kicks,tdcalls,logs,hands,dd}
  üyeye yazılabilir yalnız `state.status !== 'running' || state._quickTeam`; `gate/live/<club>` aynı koşulla; `bm/teamArch/<id>` yalnız ekleme.
  Live kaydında `q:1` → oyuncu masa kodu girmeden oturur (`window._quickSeat`). Bitince sonuç `teamArch`'a (archives'a değil);
  sonuçlar sayfası `resArc()` ikisini birleştirir. Kurallar `.github/workflows/fb-rules.yml` (mode deploy) ile yüklendi.
- Ana sayfadan **Online masa aç** ve **Sosyal Bridge** kutuları kaldırıldı (kod duruyor, yalnız kutular yok).
- **Hızlı takım maçı:** kulüp sayfasında 🏆 Takım maçı → `?role=admin&setup=team&quick=team`; kulübün sahibi/süper için şifresiz
  (`_quickTeam`, BridgePlay oturumu yeter) `quickTeamMatch()`: 2 takım × 2 çift, 2 masa, 1 tur, board 1–8, hemen başlar;
  `s._noLead` (atak sorulmaz), `s._quickTeam`. Masalar 1–8 arası istediği board'u seçer; 2. masa 5'ten başlar, aynı maçın açık
  board'u diğer masada 🔒 (`boardLocks` anahtarı `M1_<board>`). Sonuçlarda ayrı **🏆 Takım maçı** sekmesi (`IDXT`, `teamScoreOf`),
  kulüp reytingine takım maçları girmez.
- **Takım maçı** kulüplerde geri açıldı (BridgeScore → Kurulum → Hareket: Takım maçı; takım adları, takım başına 2/4/6… çift).
  `generateTeamMatch` düzeltildi (eskiden aynı çift iki masaya oturuyordu): maç başına 1. masa A(KG)–B(DB), 2. masa B(KG)–A(DB),
  aynı eller; N tur, her A çifti her B çiftiyle bir kez. Skor `calcTeamMatchIMP` (impA/impB brüt), `teamScoreHtml` sonuç sayfası
  ve ekranda. Tek sayıda çift engelli. TD konsolu (`td-console.js` MOVS, "Yeni turnuva") da takım maçını
  içeriyor (takım adları, 2/4/6/8 çift); BridgePlay kulüp sayfasındaki 🏆 Takım maçı → `?role=admin&setup=team` seçili açar.
- Web Push yeni Cloudflare hesabında çalışıyor (abonelik KV, yönetici Firebase oturumuyla). Ayarlar'da durum + 🔔 Deneme.
  Kullanıcının Xiaomi telefonunda FCM 201 dönüyor ama bildirim görünmedi → telefonun pil/otomatik başlatma ayarları (yarım).

### 2026-11-23
- **Yeni sürüm şeridi** (`#updBar`, controllerchange'de sakin an değilse), **Ayarlar'da çevrimdışı hazır** (`offReadyCheck`),
  **smoke test çevrimdışı adım** (sunucu kapanır, uygulama önbellekten açılıp el dağıtmalı), **kulüp listesinde sıradaki turnuva**
  (`clubNext`), **takvime ekle** (Google Takvim linki + .ics, `clubCalGoogle`/`clubIcs`).
- **Web Push** (uygulama kapalıyken bildirim): Worker `/push/key|sub|unsub|send|last`, D1 tablosu `push`, secret `VAPID_JWK`
  (`.github/botchat/vapid.mjs`). Push boş gelir, sw.js `/push/last`'tan türünü alıp telefonun dilinde gösterir.
  Uygulama: `pushSetup` (izin varsa günde bir abone), `pushSend` (supSend→admin 'msg', clubAsk→admin 'club', supReply→oyuncu
  'reply' review key ile; kulupler saSendClubToPlayer→'clubopen'). **Kurulum kullanıcıda**: README'deki 3 komut (D1, secret, deploy).
- Claim savunmada da çalışır: `claimSeat()` (löve senin elinde değilse kendi koltuğun), claim her zaman senin tarafına sayılır;
  online masada misafirin claim'i de kendi koltuğu için (net.js `d.t === "claim"`).
- Kulüp bilgisi: kulüp yöneticisi BridgeScore'da TD → Kulüp ayarları → ℹ️ Kulüp bilgisi (adres, irtibat kişisi, telefon) →
  `gate/clubs/<id>/bm/info {adr,kp,tel,sch:[{d,t:'19:00',k,n}]}` (sch = turnuva günleri, en çok 7;
  d: 0 her gün, 8 hafta içi, 9 hafta sonu, 1–7 Pzt–Paz; k: pairs/teams/indiv/begin/online — okuyanın dilinde; n serbest not, çevrilmez). BridgePlay Kulüpler'de kulübe basınca Sonuçlar'ın altında "ℹ️ Kulüp bilgisi" düğmesi
  (bilgi varsa), basınca tam ekran sayfa (`openOv('clubinfo')`, `.ciPage`, kulübün rengi ve logosu, ‹ Geri kulübe döner; `clubInfoHtml`): adres → Google Maps yol
  tarifi, telefon → `tel:` Ara / `sms:` SMS.
- **Açılış hızı:** sw.js artık FILES listesindeki dosyaları önce önbellekten verir (eskiden her açılışta her dosya internetten
  istenirdi: kötü bağlantıda ~4,7 s → 0,1 s). Güncelleme: yeni VERSION → arka planda iner, bir sonraki açılışta yeni sürüm.
  Bu yüzden VERSION'u artırmayı UNUTMA — artırılmazsa telefonlar eski dosyada kalır.
- **Çevrimdışı hata düzeltildi** (uçakta açılmadı): `js/lang/*.js` sw.js önbellek listesinde yoktu → internetsiz boş sayfa
  ("LANGS is not defined"). Artık 10 dil dosyası önbellekte, önbellek dosya dosya dolar, bir önceki sürüm yedek kalır.
  Test: Playwright ile çevrimiçi aç → `context.setOffline(true)` → yeniden aç → el başlat. Yeni dosya eklenince sw.js FILES'a ekle!
- Ana sayfa: Açık masaların altında "🏛️ Kendi kulübünü kur" kartı; form (ad + federasyon zorunlu, şehir/not isteğe bağlı),
  talep yöneticinin mesajlarına; "Kulübü aç" ile süper yönetici paneli dolu açılır, ID + şifre oyuncuya otomatik gider.
  Bir oyuncu 14 gün içinde cevapsız ikinci talep gönderemez; aynı adda kulüp varsa uyarı. 10 dil.
- Yeni kulüp talebi yöneticiye: ekranda uyarı + arka planda telefon bildirimi (`supCheck`, `SET.klSeen`); ana sayfada
  cevapsız her talep için kart + "Kulübü aç" (`Net.klReq`). Yönetici o oyuncuya herhangi bir mesaj yazınca talep listeden düşer.
- "Kulübü aç" her zaman süper yönetici şifresini sorar (şifresiz geçiş geri alındı). Panelde talep ayrı kutuda; form boş kalır,
  "Bu talepten doldur" ile dolar — ID/şifre oyuncuya yalnızca o zaman gider. Talep 🗑 ile silinir (`Net.clubAskDelete`:
  talep + otomatik teşekkür; başka mesaj yoksa tüm konuşma).

### 2026-11-22
- Deklarasyon pratiği: robotların deklarasyonu sonucun hemen altında, açık (kapalı "details" değil). `tools/build.mjs` eklendi.
- Süper yönetici paneli: her kulüpte ✏️ Name — kulübün adı değişir (4 yerde; ID ve link aynı kalır). TR + 8 dil çeviri.
- Admin → All players: oyuncu bayrağı/ülkesi (son girişin IP'sinden), günlük ülke.
- Robot notları pop-up yerine Admin → What the robots learned listesinde.
- Kulüpler: Kapat düğmesi üstte.
- PC formatı sonrası bu `CLAUDE.md` oluşturuldu (önceki oturum notları kayıptı; özet commit geçmişinden çıkarıldı).

### 2026-11-21
- İsim değişikliği: Bridge Table → **BridgePlay** (tüm diller, rehberler, og görselleri).
- Ana sayfa: sistem düğmeleri (SAYC, 2/1, Acol, SEF, Precision, Polish), PC'de iki sütun.
- Robot deklarasyonu: RKCB sonrası slem (+52 IMP), 8'li fit + ~32 puanla slem arama (+32 IMP),
  minör manş daveti kabulü (+62 IMP).
- Yeni: deklarasyon pratiği, el sonu koçu, Results → My week, öğretmen modu (PBN/LIN turnuva),
  herkese el kaydı yükleme, robotlara karşı undo, gizlilik sayfası + hesap silme talebi,
  cihaz hata raporları, Admin → Usage and limits.
- Robot sohbeti: Gemini Flash Lite, dil algılama, hava durumu (Open-Meteo), lobi robotu.
- Smoke test (pre-push hook + GitHub Actions).
