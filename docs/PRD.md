# PRD — Akıllı Not Asistanı
Versiyon: 2.11 | Tarih: 25.12.2026 | Durum: Onaylı – geliştirme başlangıcı. 2.11: Kullanıcı isteğiyle (25.12.2026, ADR-033) Excel için CSV dışa aktarma, not öne çıkarma ve 30 günlük çöp kutusu (FR-33, D-35, AC-63–AC-66; AC-08, AC-29, AC-50 güncellendi). 2.10: «Gelen Kutusu» uygulamada «Kategorisiz» adıyla görünür (25.12.2026, kullanıcı kararı, ADR-032); davranış değişmedi, bu belgede «Gelen Kutusu» aynı bölümün iç adıdır. 2.9: Android test kullanıcısının geri bildirimiyle (25.12.2026, ADR-031) saklanan taslak, uzun metin uyarısı, bekleyenlerde arama, silmede «Geri al», girişten sonra ana ekran ve eşitleme sorusu (FR-32, D-34, AC-57–AC-62; AC-08, AC-29, D-15, D-23 güncellendi). 2.8: Kullanıcı isteğiyle (23.12.2026, ADR-030) ilk kullanım göstergeleri: «Başlarken» kartı, tek seferlik ipuçları, «Nasıl kullanılır?» sayfası (FR-31, D-33, AC-54–AC-56). 2.7: Markete çıkmadan TestFlight ile kapalı test ve test kotası (23.12.2026; D-22, D-28). 2.6: Kullanıcı isteğiyle (23.12.2026, «kalan paketlerin tamamını bitir»; ADR-028, ADR-029) hatırlatmalarda serbest gün ve saat, tek göreve hatırlatma, Yaz'da açılır «Bugün» listesi ve sade not ekranı kapsama alındı (FR-28–FR-30, D-30–D-32, AC-51–AC-53; AC-32, D-13, D-19, D-26, D-27 güncellendi). 2.4: Küçük arayüz rötuşları (22.12.2026, BL-23): Yaz özeti gecikeni ayırır, mesajlar sade ve «sen» dilinde. 2.3: Tasarım incelemesinin ilk paketi (22.12.2026, ADR-027): not metni kendiliğinden kaydedilir (AC-07, D-29), tamamlama geri alınabilir (AC-31), kategori renkleri çakışmaz. 2.2: Kullanıcı isteğiyle (21.12.2026) onaylı «Tümünü sil» her kategoriye ve Notlar → Son notlar'a genişletildi (FR-05, AC-29). 2.1: Kullanıcı isteğiyle (21.12.2026, ADR-026) ana ekran alt sekmelere bölündü: Yaz / Yapılacaklar / Notlar; davranış ve kabul kriterleri değişmedi, FR-01 metni güncellendi. 2.0: Kullanıcı isteğiyle (21.12.2026, «ücretli adımlar hariç tüm backlog'u tamamla»; ADR-020–ADR-025) hesap yönetimi ve açık kayıt altyapısı, veri gönderim onayı, kalıcı kota, Google/Apple girişi, bulut eşitleme, sesle yazma, kısayollar/widget, görev tarihi hatırlatması, takvimden tarih seçme, dışa aktarma, elle tema seçimi ve dağıtım yapılandırması kapsama alındı (FR-18–FR-27, D-20–D-28, AC-40–AC-50). Ücretli/hesap gerektiren adımlar (Apple Developer, mağaza, kayıt açma) proje sahibinde. 1.4: Kullanıcı isteğiyle (20.12.2026, ADR-019) AI kategori önerisi (onayla oluşturma), düzeltmelerden öğrenme ve Gelen Kutusu hatırlatması kapsama alındı (FR-15–FR-17, D-17–D-19, AC-36–AC-39). 1.3: Kullanıcı isteğiyle kapsam genişledi (20.12.2026, ADR-018): not/görev, tamamlanma, tarih, arama, eski notu yeniden gösterme, koyu tema (FR-11–FR-14, D-13–D-16, AC-30–AC-35). 1.2: Ekran tasarımı kararı kapandı – ADHD dostu arayüz (ADR-017); davranış ve kabul kriterleri değişmedi. 1.1: Gelen Kutusu «Tümünü sil» eklendi (kullanıcı isteği, 20.12.2026; FR-05, AC-29). Geliştirme öncesi röportaj kararları 4.1'de.

## 1. Ürün vizyonu
Kullanıcı gün içinde aklına gelen düşünceleri organize etmek zorunda kalmadan hızlıca kaydeder; organizasyon sorumluluğunu yapay zekâya devreder. Nihai ürün sesli ve yazılı girişe sahip, çok kullanıcılı bir mobil uygulamadır.

## 2. Problem ve değer önerisi
Farklı konularda akla gelen düşünceleri tek tek not almak ve elle doğru kategoriye taşımak zaman ve zihinsel efor gerektirir, düşünce akışını keser. Kullanıcı, tek bir girişle farklı düşünceleri kaydedebilmeli; uygulama bunları anlamlarını değiştirmeden ayrıştırmalı ve uygun kategoriye yerleştirmelidir.

## 3. Hedef kullanıcı
- İlk MVP: proje sahibinin kendi kullanımında, tek kullanıcı.
- Nihai ürün: kendi kategorileri ve notları olan bağımsız kullanıcılar. Her kullanıcının verisi diğerlerinden izole olmalıdır.
- İlk kullanımın temel senaryosu: bir anda farklı konularda akla gelenleri hızlıca kaydetme ve daha sonra erişme.

## 4. MVP kapsamı
İlk MVP metin tabanlı, local-first, tek kullanıcı için iPhone ve Android mobil uygulamasıdır. Buradaki MVP gerçek AI dahil nihai ilk sürüm hedefidir; mock ile elde edilen çalışan geliştirme prototipi bir ara teslimdir.

### Kapsam dahilinde
- Açılışta doğrudan yazılı not giriş alanı; kategoriler ve son notlar aynı ana ekranda erişilebilir.
- Bir kerede tek veya birden fazla düşünce yazıp kaydetme.
- Ham girdiyi cihazda beklemeden kalıcı saklama.
- AI ile anlamlı bağımsız notlara bölme ve mevcut kategorilere eşleme; belirsiz notları Gelen Kutusu'na alma.
- İşlem beklemesi, kategorisizlik ve başarı durumunu kullanıcıya anlaşılır biçimde gösterme.
- Kullanıcının kendi kategorilerini manuel oluşturması, yeniden adlandırması, silmesi.
- Notları kategori altında ve Gelen Kutusu'nda görüntüleme; düzenleme, silme, başka kategoriye taşıma. Gelen Kutusu'ndaki notları onayla topluca silme («Tümünü sil»).
- Çevrimdışı not alma; bağlantı döndüğünde uygulama çalıştırabildiğinde bekleyen girdileri kategorilendirme.
- Gerçek AI aşamasında anahtarı koruyan backend; servise erişim hatasında girdiyi kaybetmeme.
- Backend erişimi için basit giriş: hazır kimlik servisi, yalnız izin verilen tek hesap (proje sahibi), yeni kayıt kapalı.
- Kalıcı yerel veri ve veri bütünlüğü doğrulamaları.
- (1.3) Not/görev ayrımı: AI her not için tür ve varsa tarih önerir; kullanıcı not ekranında düzeltir. Görevler onay kutusuyla tamamlanır; açık görevler ana ekranda «Yapılacaklar»da.
- (1.3) Tüm notlarda metin araması.
- (1.3) Ana ekranda günde bir eski notu yeniden gösterme; bugün gizlenebilir, ayarlardan kapatılabilir.
- (1.3) Telefonun görünüm ayarını izleyen koyu tema.
- (1.4) AI, Gelen Kutusu'na giden notlar için yeni kategori adı önerebilir; kategori yalnız kullanıcı onaylarsa oluşur.
- (1.4) Kullanıcının elle taşıdığı son notlar sonraki sınıflandırmalarda AI'ya örnek olarak gider.
- (1.4) Gelen Kutusu hatırlatması: seçilen sıklık ve saatte yerel bildirim; kutu boşsa bildirim yok.

Örnek kategoriler: Market, İş, Ev, Defne, Okul. Bunlar örnektir, kullanıcıya zorunlu olarak dayatılmayacaktır.

- (2.0) Hesap: e-posta + parola ile kayıt, e-posta doğrulama, şifre sıfırlama/değiştirme, hesap silme; Google ve Apple ile giriş. Herkese açık kayıt sunucu ayarıyla açılır (varsayılan kapalı, D-20).
- (2.0) Gerçek AI'ya veri gönderimi için açık onay ekranı (D-21); kullanıcı başına kalıcı hız sınırı ve günlük kota (D-22).
- (2.0) İsteğe bağlı bulut eşitleme ve yedek: aynı hesapla telefonlar arası, kullanıcılar arası tam izolasyon (D-23).
- (2.0) Sesle yazma (D-24); bağlantı/kısayol ile hızlı not, ana ekran hızlı eylemleri, Android ana ekran widget'ı (D-25).
- (2.0) Görev tarihi hatırlatması (D-26); takvimden tarih seçme; not ekranında AI önerisi; JSON dışa aktarma; elle tema seçimi (D-27).
- (2.0) Mağaza dağıtımına hazır yapılandırma (uygulama kimlikleri, derleme profilleri, gizlilik politikası). Mağaza başvurusu ve ücretli hesaplar proje sahibinde (D-28).
- (2.6) Hatırlatmalarda istenen gün ve saat; tek bir görev için belirli gün ve saatte hatırlatma (D-30). Yaz sekmesinde açılıp kapanan «Bugün» listesi (D-31). Not ekranında Tür, Tarih, Hatırlatma ve Kategori birer satır (D-32).

### Kapsam dışında
- Tekrarlayan görevler ve tekrarlayan görev hatırlatması; AI'ın saat önermesi; uzak (push) bildirimler.
- AI'ın kendiliğinden (onaysız) kategori oluşturması; model eğitimi.
- iOS ana ekran widget'ı (ücretli geliştirici hesabı ve App Group gerektirir; iOS'ta Kestirmeler + bağlantı kullanılır).
- Ücretli abonelikler, notları başka kişilerle paylaşma, web sürümü.
- (1.0–1.4'te kapsam dışı olan ses, kısayol, açık kayıt, çok kullanıcı, eşitleme ve dağıtım 2.0'da kapsama alındı.)
Ayrıntı: BACKLOG.md.

### 4.1 Netleşen davranış kuralları
| ID | Konu | Karar |
|---|---|---|
| D-01 | Bekleyen giriş | İşlenmemiş giriş yalnız silinebilir, düzenlenemez. Silinirse sonradan gelen işlem sonucu atılır. |
| D-02 | Servis hatası | Sınırlı sayıda otomatik deneme (öneri: 3, artan bekleme ile). Sonra giriş «işlenemedi» olur; kullanıcı elle «Tekrar dene» diyebilir. İnternet yokken deneme hakkı harcanmaz. |
| D-03 | Kısmen geçersiz AI cevabı | Geçerli notlar kategorisine; geçersiz/bilinmeyen kategori kimlikli not Gelen Kutusu'na. Cevabın yapısı tamamen bozuksa giriş «işlenemedi» sayılır. |
| D-04 | İşlenemeyen giriş | Gelen Kutusu'nda notlardan ayrı, «İşlenemedi» etiketli kart: «Tekrar dene», «Not olarak kaydet» ve sil seçenekleri. Kart not değildir; tekrar deneme mükerrer not üretmez. |
| D-05 | Bölme kuralı | Yalnız farklı düşünceler ayrılır. Aynı cümledeki tek eylem/konu bölünmez: «Süt ve ekmek al» → 1 not. |
| D-06 | Kategori adı | Baş/son boşluklar kırpılır; büyük/küçük harf fark etmez («Market» = «market»); Türkçe İ/ı/I/i doğru karşılaştırılır. |
| D-07 | Ham metin saklama | Başarıyla işlenen ham metin kullanıcıya gösterilmez; sorun ayıklama için 30 gün tutulup otomatik silinir. Silinen not ham metinden asla yeniden üretilmez. İşlenmemiş/işlenemedi girişleri süreyle silinmez. |
| D-08 | İşlem sırasında kategori silinirse | O kategoriye gidecek not Gelen Kutusu'na yazılır. |
| D-09 | Giriş (login) | Yalnız gerçek AI işlemesi için gerekir. Giriş yapılmamışsa not almaya devam edilir, girişler beklemede kalır. Notlar cihazda kalır; bulut senkronu yok. 2.0: eşitleme de giriş ister; eşitleme kapalıyken notlar yalnız cihazda kalır (D-23). |
| D-10 | Platform | MVP kabul testleri hem iPhone hem Android cihaz/emülatörde geçmeli. |
| D-11 | Ana ekran | Son 10 not gösterilir; bekleyen ve işlenemedi girişleri ana ekranda görünür. |
| D-12 | Veri gönderim onayı | Veri sahibi proje sahibi olduğu için MVP'de ayrı onay ekranı yok; çok kullanıcılı sürümde gerekir. **2.0: yerini D-21 aldı.** |
| D-13 | Not türü ve tarih (1.3) | AI her not için «not» veya «görev» ve yalnız açık bir gün söylenmişse tarih (YYYY-MM-DD, cihazın bugünkü tarihine göre) önerir; emin değilse not ve tarihsiz. Geçersiz tür/tarih notu düşürmez, yalnız o alan boş kalır. Tarih ifadesi metinde kalır. Kullanıcının elle yaptığı tür/tarih/tamamlanma değişikliği kalıcıdır. AI saat veya hatırlatma önermez; saatli hatırlatmayı kullanıcı kurar (2.6, D-30). |
| D-14 | Görev listesi (1.3) | Açık görevler ana ekranda «Yapılacaklar»da: tarihi olanlar en yakın önce, tarihsizler sonda. Açık görev «Son notlar»da tekrar edilmez; tamamlanınca orada ve kategorisinde üstü çizili görünür. Tamamlanmamış görevin geçmiş tarihi «Gecikti» diye kırmızı gösterilir («Gecikti» grubunun içinde sözcük yinelenmez). İşleme bitince açık olan listeler kendiliğinden yenilenir; yalnız açık görev varsa «Son notlar» bunu açıkça söyler (2.3). |
| D-15 | Arama (1.3) | Tüm notların metninde ve (2.9) henüz ayrılmamış girişlerde, Türkçe büyük/küçük harf kuralıyla (İ/ı) ve tüm kelimeleri içeren eşleşme; en yeni önce, en fazla 50 sonuç. |
| D-16 | Eski notu yeniden gösterme (1.3) | Günde bir, en az 7 gün önce oluşturulmuş, tamamlanmamış not; gün içinde aynı not. «Bugün gizle» ertesi güne kadar saklar; Ayarlar ekranındaki (2.0) anahtar tamamen kapatır. |
| D-17 | Kategori önerisi (1.4) | AI yalnız Gelen Kutusu'na giden not için kısa bir kategori adı önerebilir (en fazla 40 karakter, tek satır). Aynı adlı öneriler (D-06) Gelen Kutusu'nda tek kartta toplanır: «Oluştur ve taşı» kategoriyi oluşturur (bu adda kategori varsa onu kullanır, «Taşı» der) ve kartı gören kullanıcının gördüğü notları taşır; «Yoksay» öneriyi siler. Gelen Kutusu adı önerilemez. AI hiçbir zaman kendiliğinden kategori oluşturmaz. |
| D-18 | Düzeltmelerden öğrenme (1.4) | Kullanıcının elle başka kategoriye taşıdığı son 10 not (en fazla 300 karakter, Gelen Kutusu'na taşımalar hariç) sonraki işlemlerde AI'ya «örnek» olarak metin + kategori kimliği ile gönderilir. Silinen not örnek olmaz. Model eğitilmez; örnekler kural 3'ü (yalnız mevcut kategoriler) değiştirmez. |
| D-19 | Gelen Kutusu hatırlatması (1.4) | Ayarlar ekranında (2.0; önce Hesap) Kapalı / Her gün / Haftada bir; haftalıkta istenen gün, ikisinde de istenen saat ve dakika (2.6; önce Pazar ve 09/13/18/21). Varsayılan kapalı; açarken bildirim izni istenir. Bildirim yereldir, not metni içermez. Gelen Kutusu boşsa bildirim kurulmaz; takvim açılışta, uygulama arka plana geçerken ve ayar değişince yeniden hesaplanır. Bildirime dokununca Gelen Kutusu açılır. |
| D-20 | Hesap ve kayıt (2.0) | Sunucuda kayıt varsayılan kapalıdır (izin listesi modu); uygulama «Hesap oluştur», Google ve Apple düğmelerini yalnız yapılandırma bayrakları açıkken gösterir. Parola en az 8 karakter. Doğrulama ve sıfırlama bağlantıları uygulamaya güvenli kodla (PKCE) döner. Hesap silme: sunucudaki hesap, eşitlenmiş kayıtlar ve sayaçlar silinir; telefondaki notları silmek ayrıca sorulur. Bilinmeyen e-posta ile hatalı parola aynı mesajı verir. |
| D-21 | Veri gönderim onayı (2.0, D-12'nin yerine) | Gerçek AI işlemesi, kullanıcı onay ekranında neyin nereye gittiğini görüp onaylamadan başlamaz. Onay yokken girişler «Onay bekleniyor» olarak bekler, deneme harcanmaz. Onay Ayarlar'dan geri alınabilir. Simülasyonda (veri cihazdan çıkmaz) onay sorulmaz. |
| D-22 | Kota (2.0) | Kullanıcı başına sunucuda kalıcı sayaç: dakikada 30, günde 200 AI isteği (sunucu ayarı; kapalı testte 10 / 50). Günlük sınır dolunca girişler «Günlük sınır doldu» ile bekler, sonra kendiliğinden işlenir; deneme hakkı harcanmaz. |
| D-23 | Bulut eşitleme (2.0) | Varsayılan kapalı; Ayarlar'dan veya (2.9) girişten sonraki soruyla, yalnız kullanıcı onayıyla açılır. Notlar ve kategoriler eşitlenir; bekleyen girişler, ham metin ve ayarlar eşitlenmez. Çakışmada son değişiklik kazanır; silme her zaman kazanır, silinen kayıt geri gelmez. Aynı adlı kategoriler birleşir (önce oluşturulan kalır, notlar taşınır). Telefon tek hesaba bağlanır; başka hesapla eşitlemek açık onay ister. Her kullanıcı yalnız kendi kayıtlarını görür. |
| D-24 | Sesle yazma (2.0) | «Sesle yaz» söyleneni yazı alanına ekler; kaydetmek kullanıcının elindedir. Türkçe; mümkünse cihaz üzerinde. Cihazda yapılamıyorsa bir kez onay alınıp Apple/Google tanıma servisi kullanılır. Ses saklanmaz. Expo Go'da yoktur; klavye dikte ipucu gösterilir. |
| D-25 | Kısayollar (2.0) | `akillinot://yaz?metin=…` uygulamayı açar ve metni alana ekler, **kaydetmez**. Hızlı eylemler: Yeni not, Ara, Gelen Kutusu. Android widget: «Not yaz» ve «Gelen Kutusu»; not içeriği göstermez. iOS'ta widget yok; Kestirmeler uygulamasıyla aynı bağlantı kullanılır. |
| D-26 | Görev tarihi hatırlatması (2.0) | Varsayılan kapalı; Ayarlar'da açılır; istenen saat ve dakika seçilir (2.6; önce 09/13/18/21). Tarihi olan açık görevlerin günlerinde tek özet bildirim (sayı; görev metni yok); ilk bildirim gecikmiş görevleri de sayar. 14 gün ileriye kurulur, uygulama açıldıkça yenilenir. |
| D-27 | Küçük eklemeler (2.0) | Not ekranında takvimden tarih (sistem tarih seçicisi; 2.6'dan beri Tarih panelinde, D-32); Gelen Kutusu'ndaki notta AI önerisi kabul/«Gerek yok»; Ayarlar'da tema Sistem/Açık/Koyu; JSON dışa aktarma (notlar, kategoriler, bekleyen girişler) sistem paylaşımıyla. |
| D-28 | Dağıtım (2.0) | Uygulama kimliği `com.akillinot.app` (mağaza kaydından önce değiştirilebilir). Derlemeler EAS ile; mağaza hesapları, ücretler ve başvuru proje sahibinde. Mağazadan önce birkaç kişilik kapalı test TestFlight ile yapılır; hesapları proje sahibi açar. Gizlilik politikası uygulama içinde ve `docs/GIZLILIK_POLITIKASI.md`. |
| D-29 | Not metnini otomatik kaydetme (2.3) | Not ekranında «Kaydet» yoktur: yazmaya ara verince, alandan çıkınca, ekrandan çıkarken ve uygulama arka plana geçince kaydedilir. Kaydedilemezse metin ekranda kalır, «Tekrar dene» görünür ve çıkarken sorulur. Boş metin kaydedilmez, önceki metin korunur. Yaz sekmesindeki «Kaydet» değişmedi. |
| D-30 | Tek görev hatırlatması (2.6) | Yalnız görevde, kullanıcı kurar: hazır seçenekler (1 saat sonra, Bugün 18:00, Yarın 09:00, Görev günü 09:00) veya gün ve saat seçimi. Geçmiş zaman kabul edilmez. Görev tarihinden bağımsızdır: tarih değişince hatırlatma değişmez. Bildirim yereldir ve görev metnini içermez; dokununca not açılır. Görev tamamlanınca bildirim gelmez, yeniden açılırsa ve zamanı geçmediyse yine gelir; görev nota çevrilince veya silinince kalkar. En yakın 40 hatırlatma telefona kurulur, kalanlar uygulama kullanıldıkça. Eşitleme açıksa hatırlatma da eşitlenir. Android'de tam saat için telefon izni gerekir; yoksa ekranda gecikebileceği yazar. |
| D-31 | «Bugün» listesi (2.6) | Yaz sekmesindeki özet satırı geciken ve bugünkü açık görevleri yerinde açar/kapar. Varsayılan kapalıdır, seçim hatırlanır. Böyle görev yoksa satır görünmez. «Tüm yapılacaklar» sekmeye götürür. |
| D-32 | Sade not ekranı (2.6) | Tür, Tarih, Hatırlatma (görevde) ve Kategori birer satırdır; dokununca alttan panel açılır ve seçim hemen kaydedilir. Elle GG.AA.YYYY yazma kalktı. AI önerisi panele girmeden görünür kalır. |
| D-33 | İlk kullanım göstergeleri (2.8) | Yeni kullanıcıda Yaz'ın üstünde «Başlarken» kartı: giriş ve AI onayı (yalnız sunucu yapılandırılmışsa), kategori seçme, ilk not. Hazır kategori adları (Market, İş, Ev, Sağlık, Fikirler) yalnız kullanıcı seçip eklerse oluşur. «Örneği dene» metni alana ekler, **kaydetmez**. Sıra zorunlu değildir; adımlar bitince veya «Gizle» ile kart kalıcı kapanır. Üç ipucu (ilk ayrılan not, Gelen Kutusu, görev hatırlatması) «Anladım» denene kadar görünür. Verisi olan mevcut kullanıcıya hiçbiri gösterilmez; cihazdaki veriler silinirse yeniden başlar. Kart varken klavye kendiliğinden açılmaz. |
| D-34 | Kapalı test düzeltmeleri (2.9) | Yaz alanındaki kaydedilmemiş metin cihazda taslak olarak saklanır; kendiliğinden not olmaz. 4.000 karakteri aşan metin AI'ya gönderilmez: yazarken uyarı çıkar, kaydedilirse «İşlenemedi» kartında nedeni yazar ve yalnız «Not olarak kaydet» / «Sil» sunulur. Sonuç mesajı yalnız anlattığı giriş o durumdayken görünür. İşlenen girişin notları Yaz'da «Az önce eklenenler»de görünür. Not silme (tekil ve toplu) onaydan sonra 6 saniye geri alınabilir. Girişten sonra Yaz ekranına dönülür ve eşitleme kapalıysa açılsın mı diye sorulur. |
| D-35 | CSV, öne çıkarma, çöp kutusu (2.11) | **CSV:** her not bir satır; ayrılmamış girişler sonda. **Öne çıkar:** not ekranındaki anahtar; not Yaz'da «Öne çıkanlar»da kalır (ilk üçü, «Tümü» ile hepsi). Sayı sınırı yoktur, tamamlanan görev gizlenir, eşitlenir. **Çöp kutusu:** silinen not yalnız silindiği telefonda 30 gün durur; geri getirilir, kalıcı silinir veya süre dolunca silinir. Buluttan ve diğer cihazlardan hemen silinir. Bekleyen giriş silmek çöp kutusuna gitmez. |

## 5. Kullanıcı akışları
### Ana akış
1. Kullanıcı uygulamayı açar ve doğrudan not metnini girer.
2. Kaydet ile giriş önce cihazda kalıcılaşır.
3. Başarılı yerel kayıt sonrası giriş alanı temizlenir; kullanıcı yeni not girebilir. İşlenecek kayıt beklemede olarak görünür.
4. Bağlantı ve işlemci müsaitse arka planda işleme yapılır.
5. Örnek: «Süt al, Zehra'ya mail at, çamaşırları kurut» → «Süt al» (Market), «Zehra'ya mail at» (İş), «Çamaşırları kurut» (Ev).
6. Kategorisi bulunamayan bağımsız not Gelen Kutusu'na gider. Kullanıcı sonra düzenleyebilir, silebilir veya taşıyabilir.

### İstisnalar
- Boş giriş: kaydetme yapılmaz.
- Yerel kayıt hatası: metin giriş alanında kalır; hata ve yeniden deneme imkânı gösterilir.
- İnternet yok: giriş kalıcı olarak bekler; uygulama açıkken/yeniden çalıştığında bağlantı gelince işlenir. Uygulama tamamen kapalıyken anında arka plan garantisi yok.
- AI servis hatası/timeout/bozuk yanıt: otomatik denemelerden sonra ham giriş kaybolmaz; Gelen Kutusu'nda «İşlenemedi» kartı olarak durur (D-02, D-04). Kullanıcının manuel düzenleme/silme kararları korunur.
- Giriş yapılmamış (gerçek AI aşaması): not alınır, girişler beklemede kalır (D-09).
- Kategoriyi silme: onay sorulur; kategori içindeki notlar kaybolmadan Gelen Kutusu'na taşınır.

## 6. Fonksiyonel gereksinimler
| ID | Gereksinim |
|---|---|
| FR-01 | Açılışta not girişine doğrudan erişim (Yaz sekmesi); mevcut kategoriler ve son notlar bir dokunuşla erişilebilir (Notlar sekmesi), açık görevler Yapılacaklar sekmesinde (ADR-026). |
| FR-02 | Tek/çoklu metin girişi ve yerel kalıcı kayıt. |
| FR-03 | AI ile bağımsız notlara ayrıştırma ve mevcut kategori eşlemesi. |
| FR-04 | Belirsiz kategori ve servis hatası için Gelen Kutusu; bekleyen işlem ayrı durum. |
| FR-05 | Notları görüntüleme, düzenleme, silme, manuel kategori değiştirme; herhangi bir kategorideki ve Son notlar'daki görünen notları onayla topluca silme (kategori silinmez). |
| FR-06 | Kategori oluşturma, yeniden adlandırma, silme (kullanıcı tarafından); Gelen Kutusu korunur. |
| FR-07 | Çevrimdışı kayıt ve bağlantı geri geldiğinde güvenli, mükerrersiz işleme. |
| FR-08 | Kullanıcıya kayıt/işlem başarısı ve hata durumlarının gösterilmesi. |
| FR-09 | İşlenemeyen girişi elle tekrar deneme veya olduğu gibi not olarak kaydetme (D-04). |
| FR-10 | Gerçek AI aşamasında yalnız izinli tek hesapla giriş; yeni kayıt kapalı (D-09). |
| FR-11 | Not/görev türü, görev tamamlama ve gün düzeyinde tarih; AI önerir, kullanıcı düzeltir (D-13, D-14). |
| FR-12 | Tüm notlarda arama (D-15). |
| FR-13 | Eski notu yeniden gösterme (D-16). |
| FR-14 | Koyu tema: telefonun görünüm ayarı izlenir. |
| FR-15 | AI kategori önerisi ve kullanıcı onayıyla oluşturma (D-17). |
| FR-16 | Elle düzeltmelerin sonraki sınıflandırmaya örnek olması (D-18). |
| FR-17 | Gelen Kutusu yerel hatırlatması (D-19). |
| FR-18 | Hesap oluşturma, e-posta doğrulama, şifre sıfırlama/değiştirme, hesap silme (D-20). |
| FR-19 | Google ve Apple ile giriş (D-20). |
| FR-20 | Gerçek AI için veri gönderim onayı (D-21). |
| FR-21 | Kullanıcı başına kalıcı hız sınırı ve günlük kota (D-22). |
| FR-22 | Bulut eşitleme ve kullanıcı izolasyonu (D-23). |
| FR-23 | Sesle yazma (D-24). |
| FR-24 | Bağlantıyla hızlı not, hızlı eylemler, Android widget (D-25). |
| FR-25 | Görev tarihi hatırlatması (D-26). |
| FR-26 | Takvimden tarih, not ekranında öneri, dışa aktarma, tema seçimi (D-27). |
| FR-27 | Mağaza dağıtımına hazır yapılandırma (D-28). |
| FR-28 | Hatırlatmalarda serbest gün ve saat; tek görev için hatırlatma (D-19, D-26, D-30). |
| FR-29 | Yaz sekmesinde açılıp kapanan «Bugün» listesi (D-31). |
| FR-30 | Not ekranında tür, tarih, hatırlatma ve kategori için satır ve alttan panel (D-32). |
| FR-31 | İlk kullanım göstergeleri: «Başlarken» kartı, tek seferlik ipuçları, Ayarlar'da «Nasıl kullanılır?» (D-33). |
| FR-32 | Saklanan taslak, uzun metin uyarısı, bekleyenlerde arama, silmede «Geri al», yeni eklenen notlara Yaz'dan erişim (D-34). |
| FR-33 | Excel için CSV dışa aktarma, not öne çıkarma, 30 günlük çöp kutusu (D-35). |

## 7. Kabul kriterleri (Given–When–Then)
| ID | Given — başlangıç | When — eylem | Then — beklenen |
|---|---|---|---|
| AC-01 | Uygulama hazır | Açılır | Not girişi doğrudan erişilebilir; kategoriler ve son notlar erişilebilir. |
| AC-02 | Market kategorisi var | «Süt al» kaydedilir | Bir not oluşur ve Market'te görünür; manuel kategori seçimi gerekmez. |
| AC-03 | Market, İş, Ev var | Örnek üç düşünce tek metinde kaydedilir | Üç bağımsız not doğru kategoriye yerleşir. |
| AC-04 | Çoklu girdide en az bir belirsiz not var | Kategorilendirme tamamlanır | Bilinenler kendi kategorilerine, belirsiz olan Gelen Kutusu'na gider. |
| AC-05 | Girdi mevcut | AI işler | Yalnız tanımlı kategoriler kullanılır; AI yeni kategori, söylenmemiş not veya bilgi üretmez; anlam korunur. |
| AC-06 | AI hizmeti hata verir veya süresi dolar | Otomatik denemeler tükenir | Girdi kaybolmaz; Gelen Kutusu'nda «İşlenemedi» kartı olarak bulunur; hata bildirilir. |
| AC-07 | Not var | İçerik düzenlenir; hemen geri dönülür | Kaydet'e basmadan (D-29) yeni içerik görünür ve yeniden açılışta korunur. |
| AC-08 | Not var | Silinir | Listelerden kalkar; yeniden açılış ve işlem tekrarında geri gelmez. 30 gün çöp kutusunda durur; yalnız kullanıcı «Geri al» veya «Geri getir» derse döner (AC-60, AC-65). |
| AC-09 | Not Market'te | Ev'e taşınır | Sadece Ev'de görünür; değişiklik kalıcıdır. |
| AC-10 | Geçerli, benzersiz kategori adı | Kullanıcı oluşturur veya yeniden adlandırır | Yeni/adı güncel kategori listelenir; yeniden adlandırma bağlı notları kaybettirmez. |
| AC-11 | Kategori not içerir | Kullanıcı silmeye başlayıp onay verir | Onay gösterilir; notlar Gelen Kutusu'na taşınır; kategori silinir. İptalde hiçbir değişiklik olmaz. |
| AC-12 | Boş/yalnız boşluk veya kullanılmış kategori adı (büyük/küçük harf ve baş/son boşluk farkı dahil, D-06) | Kategori kaydedilmeye çalışılır | Kayıt engellenir; anlaşılır hata gösterilir. |
| AC-13 | Gelen Kutusu var | Yeniden adlandırma/silme denenir | İzin verilmez. |
| AC-14 | Boş/yalnız boşluk metin | Kaydet denenir | Not oluşturulmaz. |
| AC-15 | Geçerli giriş, kayıt işlemi sürüyor | Tekrar kaydete basılır | Paralel yerel kaydetme tetiklenmez; aynı işlem mükerrer kayıt üretmez. |
| AC-16 | Giriş yazılmış | Yerel kayıt başarıyla tamamlanır | Başarı gösterilir, alan temizlenir, yeni nota geçilebilir. Başarısızsa metin alanında korunur. |
| AC-17 | AI işlemi gecikiyor | Kullanıcı yerel kaydı tamamlar | Bekleyen kayıt görünür; kullanıcı hemen başka not yazabilir. |
| AC-18 | İnternet yok | Not kaydedilir, uygulama yeniden açılır | Girdi kalıcı olarak bekler; bağlantı dönüp uygulama işlemi yürütebildiğinde işlenir. |
| AC-19 | İşleme kesintiye uğramış | Güvenli yeniden deneme yapılır | Orijinal girdi kaybolmaz; aynı işlemin ürettiği notlar çoğalmaz. |
| AC-20 | Notlar, kategoriler veya bekleyen işlemler var | Uygulama kapatılır/açılır | Veriler ve değişiklikler korunur; boşsa anlamlı boş durum gösterilir. |
| AC-21 | Bir kayıt kullanıcı tarafından değiştirilmiş/silinmiş | Gecikmiş işlem sonucu ulaşır | Kullanıcının son kararı ezilmez ve silinen kayıt yeniden oluşturulmaz. |
| AC-22 | Gerçek AI entegrasyonu var | Mobil paketi/config/loglar incelenir | Sağlayıcının gizli API key'i bulunmaz; API çağrısı yalnız güvenli backend üzerinden yapılır. |
| AC-23 | Bekleyen giriş var | Kullanıcı düzenlemeye/silmeye çalışır | Düzenleme sunulmaz; silme mümkündür ve sonradan gelen işlem sonucu not oluşturmaz. |
| AC-24 | AI cevabında bir not bilinmeyen kategori kimliği taşıyor | Sonuç uygulanır | Geçerli notlar kategorisine, o not Gelen Kutusu'na gider; uydurma kategori oluşmaz. |
| AC-25 | «İşlenemedi» kartı var | «Tekrar dene» veya «Not olarak kaydet» seçilir | Tekrar denemede tek sonuç kümesi oluşur; not olarak kaydetmede ham metin tek not olarak Gelen Kutusu'na girer ve kart kalkar. |
| AC-26 | «Süt ve ekmek al» girilir | AI işler | Tek not oluşur (D-05). |
| AC-27 | Gerçek AI aşaması | İzinsiz hesap veya girişsiz istek backend'e gelir | İstek reddedilir; yeni hesap kaydı yapılamaz. Girişsiz uygulamada not alma çalışır, girişler bekler. |
| AC-28 | Notlar ve kategoriler var | Uygulama iPhone ve Android'de açılıp kabul testleri çalıştırılır | Her iki platformda kabul kriterleri karşılanır. |
| AC-29 | Bir kategoride (Gelen Kutusu dahil) veya Son notlar'da not var | «Tümünü sil» seçilip onaylanır | Onayda not sayısı gösterilir; yalnız o an o listede görünen notlar çöp kutusuna taşınır (AC-60, AC-65); kategorinin kendisi, diğer listeler ve «İşlenemedi» kartları kalır; onay sırasında yeni gelen not silinmez. Vazgeçte değişiklik olmaz. Silinenler yeniden açılışta geri gelmez. |

| AC-30 | Market ve İş var; cihaz tarihi biliniyor | «Süt al, cuma müşteriye sunum gönder» kaydedilir (gerçek AI) | İki not; ikisi görev, sunum notunda tarih gelecek cuma; ikisi de «Yapılacaklar»da. |
| AC-31 | Açık görev var | Onay kutusuna dokunulur; sonra tekrar dokunulur | Görev «Yapılacaklar»dan çıkar, «Son notlar»da ve kategorisinde üstü çizili görünür; ikinci dokunuşta yeniden açılır. Tamamlayınca birkaç saniye «Geri al» görünür ve görevi geri getirir. Yeniden açılışta korunur. |
| AC-32 | Not var | Not ekranında Tür → Görev, Tarih → «Yarın» veya takvimden bir gün seçilir; panel seçim yapmadan kapatılır | Tür ve tarih hemen kaydedilir; seçim yapılmazsa hiçbir şey değişmez. Göreve çevrilen not tekrar Not yapılınca tamamlanma bilgisi silinir. |
| AC-33 | Farklı kategorilerde notlar var | «Ara» ekranında «İSTANBUL» veya «istanbul» yazılır | «İstanbul» geçen notlar kategori etiketiyle listelenir; eşleşme yoksa «Eşleşen not yok.» |
| AC-34 | En az 7 günlük not var | Ana ekran açılır; «Bugün gizle»ye dokunulur | «Hatırlıyor musun?» kartı görünür, dokununca not açılır; gizleyince ertesi güne kadar görünmez; Hesap'tan kapatılınca hiç görünmez. |
| AC-35 | Telefon koyu görünümde | Uygulama açılır, tüm ekranlar gezilir | Zemin koyu, yazılar okunur, kategori renkleri ayırt edilir; açık görünüme dönünce eski renkler. |
| AC-36 | Market ve İş var; Spor yok | «Yarın koşuya çık» kaydedilir (gerçek AI) | Not Gelen Kutusu'na gider, «Öneri: Spor» etiketi ve Gelen Kutusu'nda öneri kartı görünür; «Oluştur ve taşı» ile Spor kategorisi oluşur ve not taşınır. Onaysız kategori oluşmaz. |
| AC-37 | Öneri kartı var | «Yoksay» seçilir | Not Gelen Kutusu'nda kalır, kart ve etiket kaybolur, kapat/aç sonrası geri gelmez. |
| AC-38 | Kullanıcı «Vitamin al» notunu elle Ev'e taşıdı | Yeni bir «Vitamin al» veya benzeri giriş kaydedilir | AI isteğinde örnek gönderilir; benzer not Ev'e gitme eğilimindedir (AI kararıdır, garanti değildir). |
| AC-39 | Gelen Kutusu'nda not var | Ayarlar'da «Her gün» veya «Haftada bir» + gün ve istenen saat (ör. 08:35) seçilir; izin verilir | Seçilen saatte not metni içermeyen bildirim gelir; dokununca Gelen Kutusu açılır. Kapalı seçilince veya kutu boşalınca bildirim gelmez. İzin verilmezse ayar kapalı kalır. |
| AC-40 | Kayıt açık, oturum yok | Yeni e-posta ve 8+ karakter parola ile «Hesap oluştur»; e-postadaki bağlantı açılır | Hesap doğrulanır, uygulamada oturum açılır; zayıf parola ve mevcut e-posta anlaşılır hata verir. |
| AC-41 | Oturum var | «Hesabı sil» iki kez onaylanır, «Notlar telefonda kalsın» seçilir | Sunucuda hesap ve eşitlenmiş kayıtlar silinir; oturum kapanır; notlar telefonda kalır, eşitleme kapanır. |
| AC-42 | Gerçek AI yapılandırılmış, onay yok | Not kaydedilir | Giriş «Onay bekleniyor»; onay ekranında onaylayınca işlenir; onay geri alınınca yeni girişler yine bekler. |
| AC-43 | Günlük kota dolmuş | Not kaydedilir | Giriş «Günlük sınır doldu» ile bekler, deneme harcanmaz; ertesi gün işlenir. |
| AC-44 | İki telefon aynı hesapla, eşitleme açık | A'da not eklenir, düzenlenir, silinir | B'de eklenir, düzenlenir, silinir; silinen geri gelmez; aynı adlı kategoriler birleşir. |
| AC-45 | İki farklı hesap | Her biri eşitler | Hiçbiri diğerinin kaydını göremez (sunucu RLS testi ve cihaz). |
| AC-46 | Geliştirme derlemesi, mikrofon izni | «Sesle yaz», «Süt al ve ekmek al» söylenir, «Bitir» | Metin alana eklenir, otomatik kaydedilmez; Kaydet sonrası normal akış. |
| AC-47 | Uygulama kapalı | `akillinot://yaz?metin=Süt al` açılır | Uygulama açılır, «Süt al» alanda, kaydedilmemiş. Hızlı eylem «Ara» arama ekranını açar. |
| AC-48 | Android geliştirme derlemesi | Widget ana ekrana eklenir, «Not yaz» ve «Gelen Kutusu»na dokunulur | Uygulama ilgili ekranda açılır; widget not içeriği göstermez. |
| AC-49 | Görev hatırlatması açık, yarın tarihli görev | İstenen saat seçilir (ör. 09:20) | Yarın o saatte «Bugün 1 görevin var.» bildirimi; dokununca Yapılacaklar. Görev tamamlanınca bildirim kaldırılır. |
| AC-50 | Notlar var | Ayarlar → Dışa aktar | Seçilen biçimde (Excel için CSV veya JSON yedek) dosya paylaşım penceresinde açılır; içinde notlar ve kategoriler vardır, çöp kutusu yoktur. |
| AC-51 | Açık görev var | Hatırlatma → «Gün ve saat seç» ile birkaç dakika sonrası kurulur; sonra geçmiş bir saat denenir | Seçilen saatte görev metni içermeyen bildirim gelir, dokununca o not açılır. Geçmiş saat reddedilir. Tamamlanan, silinen veya nota çevrilen görevin bildirimi gelmez. |
| AC-52 | Geciken ve bugünkü görevler var | Yaz'daki özet satırına dokunulur; uygulama kapatılıp açılır | Liste yerinde açılır, görev oradan tamamlanabilir; açık/kapalı seçimi korunur. |
| AC-53 | Not açık | Tür, Tarih, Hatırlatma ve Kategori satırlarına dokunulur | Her biri alttan panel açar; seçim kaydedilir ve satırda görünür; panelin dışına dokununca değişiklik olmadan kapanır. |
| AC-54 | Yeni kurulum, veri yok | Uygulama açılır | «Başlarken» kartı görünür; tamamlanan adım işaretlenir, hepsi bitince veya «Gizle» ile kart kapanır ve geri gelmez. |
| AC-55 | Kart açık | Hazır kategoriler seçilip eklenir / «Örneği dene»ye dokunulur | Yalnız seçilenler oluşur / örnek metin alana gelir, kullanıcı Kaydet'e dokunmadan kaydedilmez. |
| AC-56 | Notu veya kategorisi olan mevcut kullanıcı | Yeni sürüm açılır | Kart ve ipuçları görünmez; «Nasıl kullanılır?» Ayarlar'dadır. |
| AC-57 | Yaz alanında kaydedilmemiş metin var | Uygulama kapatılıp (veya sistemce kapatılıp) açılır | Metin alanda durur; not veya bekleyen giriş oluşmamıştır. |
| AC-58 | 4.000 karakterden uzun metin | Yazılır ve kaydedilir | Uyarı görünür; metin sunucuya gönderilmez, kartta neden yazar, «Tekrar dene» yoktur, «Not olarak kaydet» çalışır. |
| AC-59 | Bekleyen veya işlenemeyen giriş var | İçindeki kelime aranır | Giriş «Henüz notlara ayrılmadı» altında görünür. |
| AC-60 | Not veya notlar silindi | «Geri al»a dokunulur | Notlar tür, tarih ve kategorisiyle geri gelir; eşitleme açıkken diğer cihazda da durur. |
| AC-61 | Giriş yapılmamış | Giriş yapılır | Yaz ekranı açılır; eşitleme kapalıysa bir kez sorulur, onaysız açılmaz. |
| AC-62 | Android, üç tuşlu gezinme | Ayarlar ve not ekranı sona kaydırılır | Son öğe sistem tuşlarının üstünde tam görünür; tuşların arkası uygulama rengindedir. |
| AC-63 | Türkçe harfli ve çok satırlı notlar var | «Excel için CSV» ile aktarılıp Excel'de açılır | Sütunlar ayrı, harfler doğru, her not tek satır; «=» ile başlayan metin formül olarak çalışmaz. |
| AC-64 | Not açık | «Öne çıkar» açılır | Not Yaz'da «Öne çıkanlar»da görünür, uygulama kapanınca da kalır; kapatılınca kalkar. |
| AC-65 | Not silindi, «Geri al» süresi geçti | Çöp kutusunda «Geri getir»e dokunulur | Not kategorisine döner (kategori silinmişse Gelen Kutusu'na); çöp kutusundan çıkar. |
| AC-66 | Çöp kutusunda not var | Kalıcı silinir, kutu boşaltılır veya 30 gün geçer | Not geri getirilemez; ilk ikisinde önce onay sorulur. |

AC-19 ve AC-21, önceki veri kaybı/mükerrerlik risklerinin teknik olarak test edilebilir hale getirilmesidir; ayrıntılı mekanizma P1/P3'te seçilir. D-01 (bekleyen giriş düzenlenemez) AC-21'in kapsamını küçültür.

## 8. Fonksiyonel olmayan gereksinimler
- Hız: hızlı açılış, en az adımla not alma; yerel kayıt AI bekleme süresinden bağımsız. Kesin saniye hedefleri henüz kararlaştırılmadı.
- Güvenilirlik: kalıcı veri, kesintiler sonrası tutarlılık, güvenli tekrar deneme, sınırlı işlem bekleme süresi.
- Offline: metin kaydı için internet şart değildir; bulut AI sınıflandırması bağlantı gerektirir.
- Güvenlik/gizlilik: notlar yetkisiz erişime açılmamalı; minimum veri gönderimi, sırların korunması, gerçek notların loglanmaması. Çok kullanıcılı sürümde sunucu tarafı kimlik ve veri izolasyonu zorunlu.
- Kullanılabilirlik: anlaşılır durumlar/boş ekran; yazma akışını bölen gereksiz sorular yok.

## 9. Başarı metrikleri
| Metrik | Hedef/durum |
|---|---|
| Günlük sorunsuz kullanım | İlk kullanıcının günde en az 5 kez sorunsuz not kaydetmesi. |
| Kategorilendirme doğruluğu | Örnek not setinde doğru kategori oranı takip edilecek; sayısal eşik henüz belirlenmedi. |
| Veri kaybı / mükerrer kayıt | Kabul testlerinde gözlenen veri kaybı veya aynı işlemden mükerrer oluşum olmamalı. |
| Hız | Açılış, yerel kayıt ve sınıflandırma süreleri ayrı ölçülmeli; hedefler gerçek cihaz testinden sonra belirlenecek. |

## 10. Varsayımlar, kısıtlar, riskler
| Risk / kısıt | Yönetim yaklaşımı |
|---|---|
| İnternetsizken bulut AI yok | Önce yerel kayıt; daha sonra işleme. |
| Yanlış sınıflandırma veya uydurma | Tanımlı kategorilerle sınırlı, doğrulanabilir çıktı; manuel düzeltme. |
| Harici AI maliyeti | Sağlayıcı, token boyutu, kullanım limiti ve maliyet ölçümü gerçek AI aşamasında. |
| Gizlilik | Sağlayıcı şartları; asgari gönderim; anahtar yalnız sunucuda; AI için açık onay (D-21); eşitleme isteğe bağlı ve RLS ile izole (D-23); gizlilik politikası (D-28). |
| Mobil işletim sistemi kısıtları | Ses, widget ve hızlı eylemler Expo Go'da çalışmaz; geliştirme derlemesi (EAS) gerekir. iOS widget ücretli hesap ister (kapsam dışı). |
| Proje kapsamının büyümesi | İş paketleri küçük, yeni fikirler backlog'da. |

## 11. Açık ürün kararları
- AI başarısı için ölçülebilir doğruluk/süre hedefleri ve referans test seti.
- Yedekleme politikası (ham metin saklama D-07 ile karara bağlandı).
- ~~Ekran tasarımı~~ kapandı: ADHD dostu arayüz ilkeleri (ADR-017, 20.12.2026). Ürün adı ve erişilebilirlik ayrıntıları (ekran okuyucu, yazı boyutu) açık.
- ~~Kimlik servisi seçimi~~ kapandı: Supabase Auth (ADR-016, ADR-020).
- Kayıt herkese ne zaman açılacak ve mağaza yayını: proje sahibinin kararı (ücretli hesaplar, D-28).
