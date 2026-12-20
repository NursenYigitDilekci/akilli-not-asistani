# PRD — Akıllı Not Asistanı
Versiyon: 1.4 | Tarih: 20.12.2026 | Durum: Onaylı – geliştirme başlangıcı. 1.4: Kullanıcı isteğiyle (20.12.2026, ADR-019) AI kategori önerisi (onayla oluşturma), düzeltmelerden öğrenme ve Gelen Kutusu hatırlatması kapsama alındı (FR-15–FR-17, D-17–D-19, AC-36–AC-39). 1.3: Kullanıcı isteğiyle kapsam genişledi (20.12.2026, ADR-018): not/görev, tamamlanma, tarih, arama, eski notu yeniden gösterme, koyu tema (FR-11–FR-14, D-13–D-16, AC-30–AC-35). 1.2: Ekran tasarımı kararı kapandı – ADHD dostu arayüz (ADR-017); davranış ve kabul kriterleri değişmedi. 1.1: Gelen Kutusu «Tümünü sil» eklendi (kullanıcı isteği, 20.12.2026; FR-05, AC-29). Geliştirme öncesi röportaj kararları 4.1'de.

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

### Kapsam dışında
- Sesli giriş/speech-to-text, işletim sistemi kısayolları.
- Saat, tekrarlayan görevler ve tarih/görev hatırlatmaları (1.3'te tür, tamamlanma ve gün düzeyinde tarih kapsama alındı).
- Uzak (push) bildirimler; Gelen Kutusu dışındaki hatırlatmalar (1.4'te yalnız Gelen Kutusu yerel hatırlatması kapsama alındı).
- AI'ın kendiliğinden (onaysız) kategori oluşturması; model eğitimi (1.4'te onaylı öneri ve düzeltme örnekleri kapsama alındı).
- Açık kullanıcı kaydı, çok kullanıcı, bulut eşitleme veya herkese açık yayın.
- Ücretli abonelikler, paylaşım ve belirlenmemiş ek özellikler.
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
| D-09 | Giriş (login) | Yalnız gerçek AI işlemesi için gerekir. Giriş yapılmamışsa not almaya devam edilir, girişler beklemede kalır. Notlar cihazda kalır; bulut senkronu yok. |
| D-10 | Platform | MVP kabul testleri hem iPhone hem Android cihaz/emülatörde geçmeli. |
| D-11 | Ana ekran | Son 10 not gösterilir; bekleyen ve işlenemedi girişleri ana ekranda görünür. |
| D-12 | Veri gönderim onayı | Veri sahibi proje sahibi olduğu için MVP'de ayrı onay ekranı yok; çok kullanıcılı sürümde gerekir. |
| D-13 | Not türü ve tarih (1.3) | AI her not için «not» veya «görev» ve yalnız açık bir gün söylenmişse tarih (YYYY-MM-DD, cihazın bugünkü tarihine göre) önerir; emin değilse not ve tarihsiz. Geçersiz tür/tarih notu düşürmez, yalnız o alan boş kalır. Tarih ifadesi metinde kalır. Kullanıcının elle yaptığı tür/tarih/tamamlanma değişikliği kalıcıdır. Saat ve bildirim yok. |
| D-14 | Görev listesi (1.3) | Açık görevler ana ekranda «Yapılacaklar»da: tarihi olanlar en yakın önce, tarihsizler sonda. Açık görev «Son notlar»da tekrar edilmez; tamamlanınca orada ve kategorisinde üstü çizili görünür. Tamamlanmamış görevin geçmiş tarihi «Gecikti» diye kırmızı gösterilir. |
| D-15 | Arama (1.3) | Tüm notların metninde, Türkçe büyük/küçük harf kuralıyla (İ/ı) ve tüm kelimeleri içeren eşleşme; en yeni önce, en fazla 50 sonuç. |
| D-16 | Eski notu yeniden gösterme (1.3) | Günde bir, en az 7 gün önce oluşturulmuş, tamamlanmamış not; gün içinde aynı not. «Bugün gizle» ertesi güne kadar saklar; Hesap ekranındaki anahtar tamamen kapatır. |
| D-17 | Kategori önerisi (1.4) | AI yalnız Gelen Kutusu'na giden not için kısa bir kategori adı önerebilir (en fazla 40 karakter, tek satır). Aynı adlı öneriler (D-06) Gelen Kutusu'nda tek kartta toplanır: «Oluştur ve taşı» kategoriyi oluşturur (bu adda kategori varsa onu kullanır, «Taşı» der) ve kartı gören kullanıcının gördüğü notları taşır; «Yoksay» öneriyi siler. Gelen Kutusu adı önerilemez. AI hiçbir zaman kendiliğinden kategori oluşturmaz. |
| D-18 | Düzeltmelerden öğrenme (1.4) | Kullanıcının elle başka kategoriye taşıdığı son 10 not (en fazla 300 karakter, Gelen Kutusu'na taşımalar hariç) sonraki işlemlerde AI'ya «örnek» olarak metin + kategori kimliği ile gönderilir. Silinen not örnek olmaz. Model eğitilmez; örnekler kural 3'ü (yalnız mevcut kategoriler) değiştirmez. |
| D-19 | Gelen Kutusu hatırlatması (1.4) | Hesap ekranında Kapalı / Her gün / Pazar ve 09:00, 13:00, 18:00, 21:00. Varsayılan kapalı; açarken bildirim izni istenir. Bildirim yereldir, not metni içermez. Gelen Kutusu boşsa bildirim kurulmaz; takvim açılışta, uygulama arka plana geçerken ve ayar değişince yeniden hesaplanır. Bildirime dokununca Gelen Kutusu açılır. |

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
| FR-01 | Açılışta not girişine doğrudan erişim; mevcut kategoriler ve son notlar erişilebilir. |
| FR-02 | Tek/çoklu metin girişi ve yerel kalıcı kayıt. |
| FR-03 | AI ile bağımsız notlara ayrıştırma ve mevcut kategori eşlemesi. |
| FR-04 | Belirsiz kategori ve servis hatası için Gelen Kutusu; bekleyen işlem ayrı durum. |
| FR-05 | Notları görüntüleme, düzenleme, silme, manuel kategori değiştirme; Gelen Kutusu'ndaki notları onayla topluca silme. |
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

## 7. Kabul kriterleri (Given–When–Then)
| ID | Given — başlangıç | When — eylem | Then — beklenen |
|---|---|---|---|
| AC-01 | Uygulama hazır | Açılır | Not girişi doğrudan erişilebilir; kategoriler ve son notlar erişilebilir. |
| AC-02 | Market kategorisi var | «Süt al» kaydedilir | Bir not oluşur ve Market'te görünür; manuel kategori seçimi gerekmez. |
| AC-03 | Market, İş, Ev var | Örnek üç düşünce tek metinde kaydedilir | Üç bağımsız not doğru kategoriye yerleşir. |
| AC-04 | Çoklu girdide en az bir belirsiz not var | Kategorilendirme tamamlanır | Bilinenler kendi kategorilerine, belirsiz olan Gelen Kutusu'na gider. |
| AC-05 | Girdi mevcut | AI işler | Yalnız tanımlı kategoriler kullanılır; AI yeni kategori, söylenmemiş not veya bilgi üretmez; anlam korunur. |
| AC-06 | AI hizmeti hata verir veya süresi dolar | Otomatik denemeler tükenir | Girdi kaybolmaz; Gelen Kutusu'nda «İşlenemedi» kartı olarak bulunur; hata bildirilir. |
| AC-07 | Not var | İçerik düzenlenip kaydedilir | Yeni içerik görünür ve yeniden açılışta korunur. |
| AC-08 | Not var | Silinir | Listelerden kalkar; yeniden açılış ve işlem tekrarında geri gelmez. |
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
| AC-29 | Gelen Kutusu'nda not var | «Tümünü sil» seçilip onaylanır | Onayda not sayısı gösterilir; yalnız o an görünen Gelen Kutusu notları kalıcı silinir, diğer kategoriler ve «İşlenemedi» kartları kalır; onay sırasında yeni gelen not silinmez. Vazgeçte değişiklik olmaz. Silinenler yeniden açılışta geri gelmez. |

| AC-30 | Market ve İş var; cihaz tarihi biliniyor | «Süt al, cuma müşteriye sunum gönder» kaydedilir (gerçek AI) | İki not; ikisi görev, sunum notunda tarih gelecek cuma; ikisi de «Yapılacaklar»da. |
| AC-31 | Açık görev var | Onay kutusuna dokunulur; sonra tekrar dokunulur | Görev «Yapılacaklar»dan çıkar, «Son notlar»da ve kategorisinde üstü çizili görünür; ikinci dokunuşta yeniden açılır. Yeniden açılışta korunur. |
| AC-32 | Not var | Not ekranında Görev seçilir, tarih «Yarın» veya GG.AA.YYYY ile verilir; geçersiz tarih yazılır | Tür ve tarih kaydedilir; geçersiz tarih reddedilir, mevcut tarih değişmez. Göreve çevrilen not tekrar Not yapılınca tamamlanma bilgisi silinir. |
| AC-33 | Farklı kategorilerde notlar var | «Ara» ekranında «İSTANBUL» veya «istanbul» yazılır | «İstanbul» geçen notlar kategori etiketiyle listelenir; eşleşme yoksa «Eşleşen not yok.» |
| AC-34 | En az 7 günlük not var | Ana ekran açılır; «Bugün gizle»ye dokunulur | «Hatırlıyor musun?» kartı görünür, dokununca not açılır; gizleyince ertesi güne kadar görünmez; Hesap'tan kapatılınca hiç görünmez. |
| AC-35 | Telefon koyu görünümde | Uygulama açılır, tüm ekranlar gezilir | Zemin koyu, yazılar okunur, kategori renkleri ayırt edilir; açık görünüme dönünce eski renkler. |
| AC-36 | Market ve İş var; Spor yok | «Yarın koşuya çık» kaydedilir (gerçek AI) | Not Gelen Kutusu'na gider, «Öneri: Spor» etiketi ve Gelen Kutusu'nda öneri kartı görünür; «Oluştur ve taşı» ile Spor kategorisi oluşur ve not taşınır. Onaysız kategori oluşmaz. |
| AC-37 | Öneri kartı var | «Yoksay» seçilir | Not Gelen Kutusu'nda kalır, kart ve etiket kaybolur, kapat/aç sonrası geri gelmez. |
| AC-38 | Kullanıcı «Vitamin al» notunu elle Ev'e taşıdı | Yeni bir «Vitamin al» veya benzeri giriş kaydedilir | AI isteğinde örnek gönderilir; benzer not Ev'e gitme eğilimindedir (AI kararıdır, garanti değildir). |
| AC-39 | Gelen Kutusu'nda not var | Hesap'ta «Her gün» ve bir saat seçilir; izin verilir | Seçilen saatte not metni içermeyen bildirim gelir; dokununca Gelen Kutusu açılır. Kapalı seçilince veya kutu boşalınca bildirim gelmez. İzin verilmezse ayar kapalı kalır. |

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
| Gizlilik | Sağlayıcı veri saklama/işleme şartlarını değerlendirme; asgari gönderim, anahtar backend'de. Açık onay ekranı çok kullanıcılı sürümde (D-12). |
| Mobil işletim sistemi kısıtları | Fiziksel telefon testi; arka plan ve kısayollar için ayrı fizibilite. |
| Proje kapsamının büyümesi | İş paketleri küçük, yeni fikirler backlog'da. |

## 11. Açık ürün kararları
- AI başarısı için ölçülebilir doğruluk/süre hedefleri ve referans test seti.
- Yedekleme politikası (ham metin saklama D-07 ile karara bağlandı).
- ~~Ekran tasarımı~~ kapandı: ADHD dostu arayüz ilkeleri (ADR-017, 20.12.2026). Ürün adı ve erişilebilirlik ayrıntıları (ekran okuyucu, yazı boyutu) açık.
- Kimlik servisi seçimi (P4 öncesi).
