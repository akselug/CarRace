# Apex Rush

**Oynamak için [index.html](index.html) dosyasını tarayıcıda aç.** Kurulum gerekmiyor. İnternet yalnızca arkadaşlarınla oynarken gerekir. WebGL 2 destekli güncel bir tarayıcı kullan.

Dokuz pistte beş bilgisayar rakibine karşı iki tur yarış. Renk seçimi ve her pistteki en iyi süren tarayıcının yerel depolama alanına kaydedilir.

| Pist | Zemin | Özelliği |
| --- | --- | --- |
| Sahil Hattı, Neon Gece, Zirve Yolu | Asfalt | Bariyerli hızlı pistler |
| Güneş Koyu | Kum | Kumsal, palmiyeler, uzun fren mesafesi |
| Porto Sole | Taş döşeme | Titreten sokaklar, dar virajlar |
| Bağ Yolu | Toprak | Tepeler, bağlar, yol kenarında ağaçlar |
| Kar Geçidi | Kar | En kaygan zemin, kar yağışı, çam ormanı |
| Monako Limanı | Asfalt | Liman, yatlar, teraslı apartmanlar, deniz kenarında tünel |
| İstanbul Boğazı | Asfalt | Boğaz köprüsü, Galata, camiler, Kız Kulesi, vapurlar |

Kum, toprak ve kar pistlerinde bariyer yerine geniş bir yol kenarı ve ağaçlar var. Yoldan çıkınca araba yavaşlar ve zor döner.

![Menüde Apex ve Sahil Hattı](preview.jpg)

## Grafik ayarı

Oyun grafik düzeyini cihaza göre seçer, görüntü takılırsa kendiliğinden düşürür. Elle seçmek için oyunu duraklat ve **Grafik** listesinden **Düşük**, **Orta**, **Yüksek** veya **En iyi** seç. Seçimin tarayıcıda saklanır. Oyun uzun süre çok yavaşlarsa elle seçtiğin düzeyi de o oturum için düşürebilir.

Tarayıcı 3B görüntüyü kaybederse tek oyunculu oyun duraklar. Görüntü geri geldiğinde **Devam Et** ile düşük grafik ayarında kaldığın yerden oynayabilirsin. Çevrim içi yarışın süresi işlemeye devam eder.

Gölgeler ve ıslak yoldaki gerçek yansımalar **Orta** düzeyden itibaren açılır. Pil azsa veya telefon ısınıyorsa **Düşük** seç.

## Telefonda oynamak

1. Bilgisayarda `npm run phone` çalıştır. Node.js 22 ve ilk seferde `npm ci` gerekir.
2. Telefonu aynı Wi-Fi ağına bağla.
3. Ekranda yazan `http://192.168…` adresini telefonun tarayıcısında aç.

Bu komut yalnızca oyunun sayfasını paylaşır, klasördeki diğer dosyalar açılmaz. macOS izin sorarsa gelen bağlantılara izin ver. Oyunu GitHub Pages’te yayınlarsan bilgisayara gerek kalmaz.

iPhone’da tam ekran oynamak için GitHub Pages adresini Safari’de aç, **Paylaş → Ana Ekrana Ekle** de ve oyunu ana ekrandaki simgesinden başlat.

Telefonu yatay tutmak daha geniş görüş verir. Darbeden sonra ters dönersen veya takılırsan **Yola Dön** düğmesi çıkar. Android telefonlar çarpışmada titrer, iPhone tarayıcıları titreşimi desteklemez.

## Arkadaşlarla yarış

1. Ana menüde **Arkadaşlarla Oyna** seçeneğine bas, adını yaz ve **Oda Kur** de.
2. Ekrandaki beş haneli kodu arkadaşlarına gönder. Onlar da aynı ekranda kodu yazıp **Katıl** der.
3. Odayı kuran kişi pisti seçer ve yarışı başlatır.

Bir odaya en fazla 6 kişi girer. İstersen boş yerlere bilgisayar rakipleri gelir. Araban parçalanırsa kısa bir beklemeden sonra yarı sağlam bir arabayla devam edersin. Yarış bitince odayı kuran kişi herkesi odaya döndürüp yeni pist seçebilir. Odayı kuran kişi oyunu kapatırsa oda da kapanır.

Odalar şimdilik yalnızca pist yarışlarında var. **Polisten Kaç** tek kişiliktir.

Oyunu GitHub Pages’te yayınlarsan **Bağlantıyı Kopyala** düğmesi odaya doğrudan götüren bir adres verir. Yayınlamak için depoda **Settings → Pages → Deploy from a branch** yolunu izle, ana dalı ve `/ (root)` klasörünü seç. Ayrı bir oyun sunucusu gerekmez.

Tarayıcılar birbirine doğrudan bağlanır (WebRTC). Bu yüzden aynı odadaki oyuncuların cihazları birbirinin IP adresini görebilir. Kodunu yalnızca tanıdıklarınla paylaş. Oda kodunu eşleştirmek için PeerJS’in ücretsiz sunucusu kullanılır. Bazı okul ve iş ağları bu bağlantıyı engeller.

## Açık dünya

Ana menüden **Polisten Kaç** seçeneğine bas. Şehirdeki 81 kavşaktan istediğin yöne dönebilirsin. Merkez, Kuleler, Sanayi, Liman ve Marina bölgelerinin her birinde altın bir paket var.

![Kavşakta yolu kesen polis aracı](chase.jpg)

Takip tek yıldızla başlar. Polis seni gördükçe aranma seviyen yükselir. Her paket 550 puan ve bir iğne verir, nitroyu doldurur, arabayı 200 puan onarır ve aranma seviyeni bir yıldız artırır. Beş yıldızda dokuz polis aracına kadar çıkabilen bir takipten kaçman gerekir. Ekipler arkanda sıraya girmez. Yanından geçip önüne kırar, yan sokaklardan çıkar ve ikinci yıldızdan itibaren ikili barikat kurabilir. Barikattaki araçlar geçmeye çalıştığın tarafa doğru ileri geri oynar.

Polisler arabadan ateş eder. Mermiler arabayı yıpratır, bazıları camdan girip canını azaltır. Hızla yön değiştirince ve drift yaparken vurulman zorlaşır. Bir polis aracını parçalarsan 250 puan alırsın ama aranma seviyen de yükselir.

Polis görüşünü binaların arkasında kes. Bir yıldızda yaklaşık 7, beş yıldızda 13 saniye boyunca görünmezsen kurtulursun. Tekrar görülürsen sayaç sıfırlanır. Polis yakınındayken çok yavaşlar veya durursan kırmızı yakalanma çubuğu dolar. Çubuk dolmadan hızlanıp uzaklaş. Kaçışın sonunda yıldız başına 700 bonus puan kazanırsın.

Ana caddelerde sivil araçlar dolaşır. Hem sen hem de polisler trafiğe takılabilirsiniz. Kavşağa çok hızlı girersen dönüş yarıçapın büyür. Dönmeden önce frenle, çıkışta gaz ver. Duvara dik çarptığında geri vitese takıp yönünü düzelt.

Şehri polissiz gezmek için duraklatma veya sonuç ekranında **Serbest Sür** seçeneğini kullan. **Yeni Takip** ile başlangıç konumundan tekrar kaçabilirsin.

## Araba çalma ve arabadan ateş

Şehirde gördüğün her arabaya binebilirsin, polis araçları dahil. Yavaşlamış veya duran bir arabaya yürüyerek yaklaş ve **E**’ye bas.

- İçeride biri varsa onu dışarı çekersin, o da direnir ve kaçmaya çalışır. **E**’ye art arda basarsan daha hızlı indirirsin. Yaklaşık beş saniyede indiremezsen kurtulur. Geri yürüyerek vazgeçebilirsin.
- İndirdiğin kişi ayağa kalkıp sana vurur. Polis ise ateş eder. Sen arabaya bindikten 5 saniye sonra kaybolur.
- Yeni arabaya geçince eskisi haritadan silinir.

| Araç | Dayanıklılık | Özelliği |
| --- | --- | --- |
| Apex | 500 | En hızlısı |
| Polis aracı | 420 | En ağırı, çarpışmada daha az savrulur |
| Sivil araç | 300 | Daha yavaş |

Çaldığın arabanın önceki yıpranması da sana geçer.

Direksiyondayken fareyle nişan alıp sol tıkla ateş edebilirsin. Yalnızca klavye kullanıyorsan **X**’e, telefonda **Ateş** düğmesine bas. Bu ikisinde silah yakındaki polise kendiliğinden döner.

**Araban biterse** iki şey olabilir. Sağlam bir araba tek darbede sıfırlanırsa sen de ölürsün. Araba zaten yarıdan fazla yıpranmışsa yalnızca o ölür. **E** ile in ve yeni bir araba bul. Ölü araba sen indikten yaklaşık iki saniye sonra patlayıp kaybolur.

## Yaya takip ve çatışma

**Polisten Kaç** modunda **E** ile araçtan in. Hızlı gidiyorsan araç önce fren yapar. Tekrar E ile durmayı iptal edebilirsin. Park ettiğin araç radarda turkuaz görünür. Yanına dönüp E ile tekrar binebilirsin.

![Omuz kamerası ile yaya takip](street.jpg)

- WASD ile yürü, Shift ile koş. Fareyle bak. Mermi her zaman ekranın ortasındaki nişangahın gösterdiği yere gider. Fare hassasiyetini duraklatma ekranından ayarla.
- Sol tık veya Boşluk ile ateş et. Sağ tık yakınlaştırır. Şarjörde 12 mermi var. R ile veya boşalınca 1,5 saniyede değişir.
- C ile eğil. Karakter yakındaki arabanın en çok koruma sağlayan tarafına geçer. Yeşil **SİPERDESİN** yazısı kaybolursa polis yandan ateş edebilir. Hareket ederek yerini değiştirebilirsin.
- Nişan alırken ve Q ile hedefe kilitlenirken eğik kalırsın. Ateş ettiğinde kısa süre doğrulup otomatik olarak tekrar eğilirsin. Ateşi basılı tutarsan atışların arasında da eğilirsin. Ayağa kalkmak için tekrar C’ye bas veya koş.
- H ile kendine iğne yap. Üç saniye sürer ve canını tamamen doldurur. Bu sırada ateş edemezsin. Üç iğneyle başlarsın.
- Vurduğun polis yere düşer ve iki saniye sonra kaybolur.
- Q’yu basılı tutunca bakışın görüşündeki polise doğru yumuşakça döner.
- Beş saniye boyunca hasar almazsan canın kendiliğinden yavaşça dolar. Canın biterse vurulursun.
- Serbest sürüşte de arabadan inebilirsin. Ateş etmek yeni bir takip başlatır ve çatışma uzadıkça yıldızlar artar.
- Telefonda **Araçtan İn** düğmesine dokun. Sol çemberle yürü veya koş. Ekranı sürükleyerek dön. **Siper**, **İğne**, **Hedef** ve **Ateş** düğmeleri sağdadır. Dokunmatikte ateş ederken nişan yardımı vardır.
- Xbox düzeninde Y ile in veya bin, sol çubukla yürü, sağ çubukla dön. Sol tetikle hedef seç, sağ tetikle ateş et. X şarjör değiştirir, A koşturur.

## Sürüş kontrolleri

| Tuş | İşlev |
| --- | --- |
| W / ↑ | Gaz |
| S / ↓ | Fren, durunca basılı tutarak geri vites |
| Tab | Şehir haritasını aç veya kapat |
| R | Yarışta piste dön, şehirde basılı tutarak arkaya bak, yayayken şarjör |
| H | Şehirde iğne yap |
| E | Şehirde arabadan in, arabaya bin veya sürücüyü çek |
| Sol tık / X | Şehirde arabadan ateş et |
| A, D / ←, → | Direksiyon |
| Boşluk + yön | Drift |
| Shift | Nitro |
| C | Kamera değiştir, yayayken siper al |
| Esc / P | Duraklat veya devam et |
| F / M | Tam ekran veya ses ayarı |
| Menüde ←, → ve Enter | Pist seç ve yarışa başla |

Telefonda gaz otomatik. Soldaki oklarla yön ver ya da telefonu direksiyon gibi çevir. Bunu ana menüdeki direksiyon simgesinden veya duraklatınca çıkan **Kontrolleri Ayarla** düğmesinden seçersin. Aynı ekranda sürüş ve yaya düğmelerini sürükleyip yerleştirebilir, boyutlarını ve yön hassasiyetini değiştirebilir, gazı kendi düğmesine alabilirsin. Telefonla yön verirken ekran dönmez. En akıcısı telefonun döndürme kilidini açık tutmaktır, oyun telefonu yatay tuttuğunu kendisi anlar. Tarayıcı hareket sensörü için izin sorarsa onayla. Bu özellik yalnızca https adresinde çalışır, `npm run phone` adresinde çalışmayabilir. Sağdaki düğmelerle fren, drift ve nitroyu kontrol et. Şehir haritası için radara dokun. Arkaya bakmak için ayna simgesini basılı tut.

Standart oyun kumandasında sol çubukla yön ver, sağ tetikle hızlan, sol tetikle fren yap. Xbox düzeninde X drift, A nitro tuşudur. Menüler için fareyi veya klavyeyi kullan.

## Çarpışma ve hasar

Araba yolu kendiliğinden takip etmez. Direksiyonu bırakırsan burnunun gösterdiği yöne düz gider. İstersen yolda geri de dönebilirsin.

- Duvara, ağaca veya direğe burundan girersen araba durur. Araban 500 puan dayanır ve hasar çarpma hızıyla hızla artar. Dümdüz 100 km/sa ile çarpmak yaklaşık 17, 200 km/sa ile çarpmak 85 puan götürür. Yaklaşık 300 km/sa üstünde sapasağlam araba bile patlar ve yarış biter.
- Bariyere sürtünmek yalnızca biraz hız kaybettirir.
- Başka bir arabaya vurmak puan götürmez, çekişmekten korkma. Araban yine de göçer ve hız kaybeder. Hız iki araç arasında ağırlıklarına göre paylaşılır. Polis aracı seninkinden ağırdır. Sert vurduğun sivil araç savrulur ve yolda kalır.
- Darbenin yeri önemlidir. Tampona tam ortadan vurursan araç düz itilir. Köşeden vurursan ikiniz de dönersiniz. Arka tekerleğin hizasına dokunmak kuyruğunu kaydırır ve aracı kendi etrafında çevirir. Polis aynısını sana yapar.
- Yan yana sürtünmek kıvılcım çıkarır ve hızlı olanı yavaşlatır.
- Lastikler koptuğunda araba kayar. Dönüşün tersine direksiyon kırarsan daha çabuk toparlanırsın. Yarışta rakipler de çizgisinden çıkar, savrulur ve sonra yarışa döner.

**ARAÇ** çubuğu arabanın, **CAN** çubuğu senin durumunu gösterir. Kaybettiğin puan çubuğun yanında belirir. Yıpranan araba yavaşlar. Darbenin geldiği yer göçer, kaporta çizilip islenir, sonunda duman çıkar. Aynı izler rakiplerde, polislerde ve sivil araçlarda da görülür. Yarışta turkuaz şimşekler arabayı 40 puan onarır.

Sert darbelerde motor gücü kademeli geri gelir ve nitro yaklaşık 0,8–2,5 saniye devre dışı kalır. Hız göstergesinin üstünde kalan süreyi görebilirsin. Bu sırada fren ve direksiyon çalışır.

## Daha hızlı tur atmak için

Sahil Hattı’nın orta bölümünde art arda sola ve sağa döneceksin. Yeni rotanın süreleri ayrı kaydedilir. Keskin virajlara yaklaşırken beyaz 100 ve sarı 50 tabelaları virajın en keskin noktasına kalan metreyi gösterir.

- Virajdan önce düz yolda frenle, sonra iç çizgiye dön. Hız iki katına çıkınca dönüş yarıçapı yaklaşık dört katına çıkar. Kum ve karda daha da erken frenle.
- Drift için yön verirken Boşluk tuşuna bas. Boşluğu basılı tutarken direksiyonu düzeltip kaymayı sürdürebilir, ters yöne dokunarak açıyı azaltabilirsin. Uzun ve hızlı bir driftten sonra Boşluğu bıraksan da araba hemen toparlanmaz, bir süre daha kayar. Ters yöne kırarak kaymayı kısalt.
- **Kusursuz nitro** için en az 32 metre çarpmadan drift yap. Boşluğu bırakıp 1,1 saniye içinde Shift’e bas. İlk 1,24 saniye boyunca nitro iki kat verimli çalışır ve hız sınırı 389 km/sa seviyesine çıkar.
- Drift, rampa atlayışları ve rakibin hemen arkasında kalmak nitro kazandırır. Yakın mesafeden temas etmeden sollamak 16, turkuaz şimşekler 32 puan verir.
- İlk turu tamamladıktan sonra sol üstte en iyi turuna göre zaman farkını görebilirsin. Yeşil önde, kırmızı geride olduğunu gösterir. Tur süreleri çizgiden çizgiye ölçülür. Yarış süresine başlangıç sırasından çizgiye kadar geçen süre de dahildir.

![Neon Gece pistinde drift](race.jpg)

## Geliştirme

Three.js sahneyi çizer. Araç geometrisi, pistler, kaplamalar ve sesler kodla oluşturulur.

| Dosya | Görevi |
| --- | --- |
| `src/handling.js` | Direksiyon, vites, lastik tutuşu, arabanın yıpranması |
| `src/contact.js`, `src/recoil.js` | Çarpışmada momentum, dönme, sürtünme, duvar ve ağaç teması, hasar hesabı, kameranın savrulması |
| `src/race.js`, `src/laps.js` | Yarış kuralları, rakipler, tur süreleri |
| `src/course.js`, `src/road.js` | Pistlerin rotası, zeminleri, rampaları ve yol yüzeyi |
| `src/scenery.js`, `src/places.js` | Çevre. Monako ve İstanbul `places.js` içindedir |
| `src/chase.js`, `src/police.js`, `src/traffic.js` | Takip kuralları, polis davranışı, sivil trafik |
| `src/steal.js` | Araba çalma, sürücüyle çekişme, araç türleri |
| `src/street.js`, `src/people.js` | Yaya hareketi, nişan, siper, iğne ve karakter animasyonu |
| `src/room.js`, `src/lobby.js`, `src/online.js`, `src/clock.js` | Odalar, oda ekranı, konumların paylaşılması, ortak zaman |
| `src/tilt.js`, `src/pad.js` | Telefonu çevirerek yön verme, dokunmatik düğmelerin yerleşimi |
| `src/layout.js`, `src/city.js`, `src/radar.js` | Şehir planı, üç boyutlu şehir, harita |

Node.js 22 ile `npm ci` çalıştır. `npm run build` tüm JavaScript, CSS, yazı tipleri ve üçüncü taraf lisanslarını tek bir `index.html` dosyasında birleştirir. İstersen `npm start` ile Python 3 üzerinden yerel bir sunucu başlatabilirsin.

Testler yüklü Google Chrome’u Playwright ile çalıştırır. `npm test` hepsini çalıştırır. Dokuz pistte tam yarış, çarpışma fiziği, polis, yaya çatışma, araba çalma, üç tarayıcıyla oda, masaüstü ve dokunmatik arayüz sınanır. Tek bir bölüm için `node tests/run.mjs chase` gibi dosya adı ver.

`npm run test:finish` tarayıcıda klavyeyle tam yarışı, sonuç ekranını ve rekor kaydını, `npm run test:chase` polis takibini, `npm run test:street` yaya bölümünü kontrol eder.
