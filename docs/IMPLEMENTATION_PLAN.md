# Implementation Plan — Akıllı Not Asistanı
Versiyon: 1.43 | Tarih: 25.12.2026
Durum: Onaylı – P0–P3 tamamlandı (iPhone); P4 iPhone'da doğrulandı (P4-A sunucu simülasyonu, P4-B gerçek AI: Claude Haiku 5.5); P-UI (ADHD dostu arayüz) iPhone'da doğrulandı; P5: Android kabul listesi emülatörde geçti; kullanım metriği bekliyor. P6 (kapsam genişlemesi, ADR-018) ve P7 (backlog: öneri, düzeltme, hatırlatma, ekran testleri; ADR-019): kod tamam, cihaz testi bekliyor. P8 (backlog'un tamamı, ADR-020–025): kod tamam (353 test + 8 SQL testi), cihaz Bölüm A iPhone'da geçti; sunucu migration'ları ve Bölüm B–C kullanıcıda. P13 (ilk kullanım göstergeleri, ADR-030): kod tamam (434 test), iPhone'da geçti (23.12.2026, boş test modu). P12 (BL-21, BL-22, BL-24; ADR-028–029): kod tamam (419 test), iPhone'da geçti (23.12.2026); Android'de bildirime dokunma geliştirme derlemesini bekliyor.

## Amaç
Hızla gerçek telefonda görülebilen bir ürün oluşturmak; her adımda bir teknik kavram öğrenmek ve kalıcı, test edilmiş bir çıktı elde etmek. Aşağıdaki iş paketleri PRD kapsamının geliştirme sırasıdır; yeni özellik eklemez. Her paketin içinde gerekirse 15–30 dakikalık küçük alt görevler çıkar. Süre tahmini veya teslim garantisi değildir.

| Paket | Çıktı | Durum |
|---|---|---|
| P0 | Çalışan Expo başlangıç projesi ve ana ekran | Tamamlandı – iPhone'da doğrulandı (T01 PASS) |
| P1 | Kalıcı yerel not/kategori yönetimi | Tamamlandı – iPhone'da doğrulandı; not ekranının cihaz testi P2'de |
| P2 | Mock ile ayrıştırma, kategori ve Gelen Kutusu | Tamamlandı – iPhone'da doğrulandı (17.12.2026); Android P5'te |
| P3 | Kesinti, offline, hata ve veri bütünlüğü | Tamamlandı – iPhone'da doğrulandı (17.12.2026); uçak modu P4-A'da, Android P5'te |
| P4 | Gerçek AI için güvenli backend ve tek hesapla giriş | Tamamlandı – iPhone'da doğrulandı: P4-A (17.12.2026, sunucu simülasyonu), P4-B (20.12.2026, gerçek AI, `claude-haiku-5-5`). Doğruluk metriği sayısı ve gerçek maliyet ölçümü kayda geçmedi |
| P-UI | ADHD dostu arayüz (ADR-017) | Tamamlandı – iPhone'da doğrulandı (20.12.2026, T33); Android P5'te |
| P5 | İlk MVP iPhone + Android doğrulaması | Devam ediyor – Android kabul listesi emülatörde geçti (20.12.2026, T31); kullanım metriği (T24), doğruluk/maliyet ve son rapor bekliyor |
| P6 | Kapsam genişlemesi: görev/tarih, arama, eski not, koyu tema, AI doğruluk seti (ADR-018) | Kod tamamlandı (20.12.2026, 239 test); sunucu dağıtıldı (kullanıcı, 20.12.2026); iPhone + Android birleşik listesi (T34–T39) bekliyor |
| P7 | Backlog: AI kategori önerisi, düzeltmelerden öğrenme, Gelen Kutusu hatırlatması, ekran testleri (ADR-019) | Kod tamamlandı (20.12.2026, 276 test); emülatörde hatırlatma doğrulandı; sunucu yeniden dağıtımı ve cihaz listesi (T40–T43) bekliyor |
| P8 | Backlog'un tamamı: hesap/kayıt, onay, kota, Google/Apple, eşitleme, ses, kısayol/widget, görev hatırlatması, dışa aktarma, dağıtım yapılandırması (ADR-020–025) | Kod tamamlandı (21.12.2026, 353 test + 8 PGlite SQL testi; typecheck, lint, expo-doctor temiz). Bölüm A iPhone'da geçti. Sunucu migration, fonksiyonlar ve kota canlıda (23.12.2026). TestFlight 1.0.0 (5) iç testte, ilk test kullanıcısı sorunsuz kullanıyor (23.12.2026). Sıradaki: geri bildirimler; kalan cihaz testleri bekliyor |
| P9-UI | Alt sekmeli gezinme: Yaz / Yapılacaklar / Notlar, sade liste satırları (ADR-026) | Tamamlandı (21.12.2026, 360 test; T57 iPhone'da geçti) |
| P10-UI | Tasarım incelemesi, ilk paket: otomatik kayıt, saklı kategori rengi, «Geri al», koyu tema başlığı, kontrast (ADR-027) | Tamamlandı (22.12.2026, 394 test; T58 iPhone'da geçti) |
| P11-UI | Küçük arayüz rötuşları (BL-23) | Tamamlandı (22.12.2026, 396 test; T59 iPhone'da geçti). «⋯» menüsü kullanıcı isteğiyle geri alındı |
| P12 | Serbest hatırlatma zamanı ve tek görev hatırlatması, «Bugün» listesi, sade not ekranı (BL-21, BL-22, BL-24; ADR-028, ADR-029) | Kod tamamlandı (23.12.2026, 419 test); Android emülatöründe denendi, iPhone'da geçti (T60–T62); Android'de bildirime dokunma (C10) bekliyor |
| P13 | İlk kullanım göstergeleri: «Başlarken» kartı, ipuçları, «Nasıl kullanılır?» (BL-25; ADR-030) | Kod tamamlandı (23.12.2026, 434 test); iPhone'da geçti (T63, boş test modu); TestFlight'ta ilk test kullanıcısı sorunsuz kullanıyor, ilk kurulumun ayrıntısı geri bildirimle gelecek |
| P14 | Fotoğraftan not (BL-26) | Taslak plan (24.12.2026); proje sahibinin onayını bekliyor, kod yok |

## P0 — Çalışan iskelet
- Mevcut proje klasörü ve kurulu araçları kontrol et. Windows/Node.js LTS/Expo/Git uyumu doğrula.
- Uygun Expo TypeScript şablonunu seç; dokümanları koru. Proje kökü boş değilse geçici yeni klasörde scaffold et ve güvenle birleştir veya mevcut projeyi kullan.
- Not giriş alanı, kaydet düğmesi ve kategori/son not alanlarının sade başlangıcı. Bu aşamada kalıcı davranış yoksa açıkça belirt; gösterim verisini gerçek kayıt gibi sunma.
- Çalıştırma komutları ve geliştirici önizlemesi için kısa README oluştur. Başlangıç için Expo Go değerlendirilir; gerçek cihaz testinin koşulları açıklanır.
- DoD: uygulama başlatılabilir; lint/typecheck varsa çalışır; ana ekran açılır. Fiziksel iPhone testi kullanıcı tarafından yapılmadıysa «cihaz testi bekliyor» olarak işaretlenir.
- Öğrenme: proje, bağımlılık, Expo geliştirme sunucusu, TypeScript.
- Sonuç (16.12.2026): Expo SDK 58 `blank-typescript` şablonu, router yok (ADR-012). Ek bağımlılık: `react-native-safe-area-context`, ESLint (`eslint-config-expo`). Ana ekran: giriş alanı, Kaydet (kalıcı değil; bilgi gösterir, metni silmez), boş «Kategoriler»/«Son notlar». Doğrulama: `npm run typecheck` ve `npm run lint` hatasız, `expo-doctor` 20/20, iOS ve Android bundle derlendi, geliştirme sunucusu açıldı. Fiziksel iPhone'da Expo Go ile T01 kontrol listesi geçti (Expo CLI ve Expo Go'da aynı Expo hesabıyla giriş gerekti). Android P0'da denenmedi. Test framework'ü P1'e bırakıldı.

## P1 — Yerel not ve kategori yönetimi
Önce sadece minimal Domain Model önerisini ve saklama seçimini açıklayıp kesinleştir (ADR-008). Kullanıcının isteğiyle ayrıntılı model daha önce hazırlanmamıştır.
- Yerel veri depo adaptörü, şema/migrasyon başlangıcı, güvenilir kayıt.
- Kullanıcı metin girer, cihazda kaydeder; bu aşamada AI yok. Girişler Gelen Kutusu'ndan ayrı bir «bekleyen» listesinde görünür (FR-04); yalnız silinebilir (PRD D-01).
- Not listele/düzenle/sil/taşı; kategori oluştur/yeniden adlandır/sil, sistem Gelen Kutusu koruması. Kategori adı kuralı PRD D-06.
- Ana ekran: giriş alanı, kategoriler, son 10 not, bekleyen girişler (D-11).
- Geçersiz giriş ve kullanıcı bildirimleri.
- DoD: sentetik notlar ve kategoriler tekrar açılışta kalır; CRUD, boş/mükerrer ad (büyük/küçük harf, Türkçe İ/ı dahil), kategori silme ve taşıma testleri geçer. UI yerel kayıt olmadan başarılı gibi davranmaz.
- Öğrenme: Domain Model, CRUD, yerel veri tabanı, veri kalıcılığı.
- Kararlar (16.12.2026): expo-sqlite ve minimal şema (ADR-008, ARCHITECTURE §5), expo-router (ADR-013). P1'de not oluşturan kullanıcı akışı yoktur (Kaydet bekleyen giriş üretir, D-01); not düzenle/sil/taşı P1'de **yalnız otomatik testlerle** doğrulanır, cihazda P2'de notlar oluştuğunda denenir.
- Sonuç (17.12.2026): DoD karşılandı — kategori ve bekleyen girişler yeniden açılışta kalıyor; CRUD, boş/mükerrer ad (Türkçe İ/ı dahil), kategori silme ve not taşıma testleri geçti (51 otomatik test); UI yerel kayıt olmadan başarılı davranmıyor. Açık kalanlar: not ekranı ve notlu kategori detayı cihazda P2'de denenecek (T07, T09 cihaz); kayıt hatası yolu (T16 hata) cihazda oluşturulamadı; Android denenmedi (P5).
- Alt adımlar:

| Alt adım | Çıktı | Durum |
|---|---|---|
| P1a | Veritabanı arayüzü, şema/migration, Gelen Kutusu tohumu, kategori adı kuralı, Jest altyapısı | Tamamlandı (otomatik testler + iPhone'da açılış) |
| P1b | Kaydet → bekleyen giriş; bekleyen listesi ve silme | Tamamlandı (otomatik testler + iPhone) |
| P1c | Kategori oluştur/yeniden adlandır/sil, Gelen Kutusu koruması | Tamamlandı (otomatik testler + iPhone) |
| P1d | expo-router; son 10 not, kategori detayı, not düzenle/sil/taşı | Tamamlandı (otomatik testler + iPhone; not ekranı cihazda P2'de) |
| P1e | Doküman ve cihaz testi | Tamamlandı (17.12.2026) |

## P2 — Mock note processing
- Basit tipli sözleşmeyi oluştur: ham metin + kategori listesi → not metni ve geçerli kategori kimliği veya belirsiz. Bölme kuralı PRD D-05.
- Deterministik mock örnekleri kullan: Market/İş/Ev, çoklu not, belirsiz not, «Süt ve ekmek al» (tek not), bilinmeyen kategori kimliği. Mock kuralları AI yeteneği olarak sunulmaz; gerçek sağlayıcı sözleşmesi için test sağlar.
- Girdiyi önce kalıcı kaydet, işleme durumunu ayrı göster. Kullanıcı yeni nota geçebilsin.
- Sonuçları doğrula; Bölme, kategorilendirme, Gelen Kutusu akışını tamamla.
- DoD: PRD'deki örnekleri mock ile uçtan uca çalıştır, sonuçların simülasyon olduğunu göster. Bilinmeyen kategori kimlikli not Gelen Kutusu'na gider; yeni kategori oluşmaz (D-03). Bu aşamada gerçek AI veya API anahtarı yoktur.
- Öğrenme: interface, adapter, mock, async çalışma, validation.
- Kararlar (17.12.2026): sözleşme, doğrulama, mock kuralları ve P2 hata davranışı ADR-014'te; şema migration 2 ARCHITECTURE §5'te. Kullanıcı onayıyla: hata/bozuk yanıtta giriş bekler (otomatik deneme P3), `#bilinmeyen` test işareti, ~2 sn mock gecikmesi. Gece çalışmasında ajan kararıyla eklenenler (geri alınabilir): `#bozuk` test işareti, ön plana dönüşte işleme tetiklemesi.
- Sonuç (17.12.2026, cihaz testi öncesi): 110 otomatik test, typecheck, lint ve iOS/Android bundle başarılı. PRD örnekleri (T02, T03, T04, T05, T27) ve yarış senaryoları (T17, silinen giriş, silinen kategori, tekrar uygulama) otomatik testlerde geçti. Ek bağımlılık yok, ücretli servis yok. Cihaz testi bekliyor (kontrol listesi TEST_PLAN «P2 cihaz kontrol listesi»). Android denenmedi (P5).
- Alt adımlar:

| Alt adım | Çıktı | Durum |
|---|---|---|
| P2a | Sözleşme tipleri, yanıt doğrulayıcı, deterministik mock | Tamamlandı (otomatik testler) |
| P2b | Migration 2, sonucu tek transaction'da uygulama | Tamamlandı (otomatik testler) |
| P2c | İşleme kuyruğu, ana ekranda «işleniyor/simülasyon» durumu | Kod tamamlandı (otomatik testler + bundle); iPhone testi bekliyor |
| P2d | Dokümanlar (ADR-014, ARCHITECTURE, TEST_PLAN, README) | Tamamlandı; cihaz sonucu sonra işlenecek |

## P3 — Dayanıklılık ve veri güvenilirliği
- Bekleme/çevrimdışı davranışı, bağlantı döndüğünde uygulama işlemi sürdürebildiğinde tekrar başlatma.
- Hata/timeout ve bozuk yanıt simülasyonu; otomatik deneme (öneri: 3), ardından «İşlenemedi» kartı, «Tekrar dene» ve «Not olarak kaydet» (D-02, D-04).
- Mükerrer önleme, atomik sonuç kaydı, yeniden başlatma; bekleyen girişin silinmesi ve işlem sırasında kategori silinmesi (D-01, D-08).
- İşlenmiş ham metinlerin 30 gün sonra temizlenmesi (D-07).
- DoD: TEST_PLAN.md'deki ilgili senaryoları otomatik ve manuel çalıştır. Gerçek ağ/AI testleri P4'e kalır.
- Öğrenme: transaction, hata yönetimi, idempotency, app lifecycle.
- Kararlar (17.12.2026, gece; kullanıcının verdiği yetkiyle): ADR-015 — migration 3, 3 otomatik deneme (2 sn, 4 sn), bozuk yanıt doğrudan «işlenemedi», mock zaman aşımı 8 sn, çevrimdışıda deneme harcanmaz, açılışta 30 günlük temizlik, `#hata` / `#yavas` test işaretleri.
- Alt adımlar:

| Alt adım | Çıktı | Durum |
|---|---|---|
| P3a | Migration 3, «işlenemedi» durumu, Tekrar dene / Not olarak kaydet, 30 günlük temizlik | Tamamlandı (otomatik testler), commit 60fd835 |
| P3b | Otomatik deneme, artan bekleme, zaman aşımı, çevrimdışı bekleme | Tamamlandı (otomatik testler) |
| P3c | «İşlenemedi» kartları (ana ekran + Gelen Kutusu), durum metinleri | Tamamlandı – iPhone'da doğrulandı, commit c67c5a1 |
| P3d | Dokümanlar (ADR-015, ARCHITECTURE, TEST_PLAN, rapor) | Tamamlandı |

- Sonuç (17.12.2026, cihaz testi öncesi): 132 otomatik test, typecheck, lint, iOS/Android bundle başarılı. T06, T19, T25, T26, T28, T30 ve çevrimdışı davranış (T18'in kuyruk kısmı) otomatik testlerde geçti. Ek bağımlılık yok. Cihaz testi sonrası geçti (TEST_PLAN «Sonuç kaydı»).

## P4 — Gerçek AI ve backend
Bu pakete gelmeden önce kullanıcı onayı: AI sağlayıcısı, model, backend/hosting, kimlik servisi, ücret/rate limit, erişim güvenliği ve gizlilik koşulları.
- Tek hesapla giriş (ADR-009): hazır kimlik servisi, yeni kayıt kapalı, backend yalnız izinli hesabı kabul eder. Girişsiz uygulamada not alma çalışır, girişler bekler.
- Güvenli backend endpoint tasarımı; API anahtarı yalnız sunucuda.
- Sadece gerekli ham metin ve kategori bilgisi gönder. Yapılandırılmış çıktıyı sunucu ve mobilde doğrula; belirsizlik/servis hatası fallback.
- Mock yerine HTTP adaptörü; kontrollü testte erişim güvenliği, timeout, istek limitleri ve maliyet ölçümü.
- DoD: gerçek AI entegrasyonu kontrollü ortamda PRD senaryolarını karşılar; anahtar istemcide bulunmaz; girişsiz ve izinsiz hesap istekleri engellenir; yeni kayıt yapılamaz. Üretime açık veya anonim backend yayını yok.
- Öğrenme: HTTP API, backend, secrets, doğrulama, authentication/authorization sınırları.
- Kararlar (17.12.2026, gece; kullanıcının «AI sağlayıcısı, backend, kimlik servisi kararlarını ver, ücret harcama» yetkisiyle): ADR-016 — Supabase Edge Function + Supabase Auth (e-posta kodu, kayıt kapalı, izinli e-posta listesi) + Anthropic Claude (yapılandırılmış çıktı). Kredi açılana kadar sunucu ücretsiz simülasyon modunda (`AI_ENGINE=mock`) çalışır ve ekranda öyle gösterilir. Sabah onayına sunulur.
- Alt adımlar:

| Alt adım | Çıktı | Durum |
|---|---|---|
| P4a | Ortak sözleşme, Edge Function (kimlik, izin, limit, doğrulama), Claude ve sunucu simülasyonu motorları, uygulamada giriş ekranı, uzak işlemci, girişsizken bekleme | Tamamlandı (otomatik testler + bundle), commit 60d4e71 |
| P4b | Dokümanlar (ADR-016, kurulum rehberi, test listeleri, rapor) | Tamamlandı |
| P4c | Supabase projesi, izinli hesap, fonksiyon dağıtımı, `.env.local` (kullanıcı; ücretsiz) | Tamamlandı (17.12.2026). Kurulumda giriş e-posta + parolaya çevrildi (ADR-016 güncellemesi); P4-A cihaz listesi 1–10 iPhone'da geçti, sunucu güvenlik kontrolleri geçti |
| P4d | Anthropic hesabı, harcama limiti, kredi, `AI_ENGINE=claude` (kullanıcı; **ücretli**) | Tamamlandı (20.12.2026). Kullanıcı kararıyla mevcut Console bakiyesi kullanıldı; model `claude-haiku-5-5` (`ANTHROPIC_MODEL`); anahtar süreli (≈90 gün). Max planı API kredisi 7 gün kuralı nedeniyle henüz bağlanmadı |
| P4e | Kontrollü gerçek AI testi: PRD örnekleri, güvenlik (T22, T23, T29), maliyet ölçümü | PRD örnekleri ve güvenlik geçti (iPhone, kullanıcı bildirimi). Doğruluk sayısı ve Console maliyet rakamı not edilmedi |

- Sonuç (17.12.2026, kurulum öncesi): 186 otomatik test, typecheck, lint, iOS/Android bundle. Sunucu: kimliksiz/geçersiz belirteç 401, izinsiz hesap 403, boş izin listesi kimseyi kabul etmez, geçersiz istek 400, büyük gövde 413, hız sınırı 429, sağlayıcı hatası 502, reddetme/bozuk çıktı 422, loglarda metin ve e-posta yok. Claude isteği sahte `fetch` ile doğrulandı (model, şema, effort, reddetme yedeği); gerçek API çağrısı yapılmadı. Uygulama: girişsizken/izinsizken giriş bekler ve deneme harcanmaz; 401'de bir kez yenileme. Sunucu adresiyle derlenen bundle'da AI anahtarı/izi yok (T22'nin otomatik kısmı).

## P-UI — ADHD dostu arayüz
Kullanıcı isteği (20.12.2026): Android testi yapılamadığı için P5'ten önce. Davranış ve veri değişmez; yalnız sunum (ADR-017).

| Alt adım | Çıktı | Durum |
|---|---|---|
| UI-a | `src/ui/theme.ts`, `src/ui/categoryColor.ts` (+ test), ADR-017, PRD 1.2, BACKLOG BL-18–20 | Tamamlandı (otomatik testler) |
| UI-b | Ana ekran: autofocus, durum rozeti, koşullu bölümler, kategori çipleri, `/categories` ekranı, `expo-haptics` geri bildirimi | Tamamlandı – iPhone'da doğrulandı (T33) |
| UI-c | Kategori, not, hesap ekranları ve bileşenler temaya geçer; TEST_PLAN iPhone listesi | Tamamlandı – iPhone'da doğrulandı (T33) |

- DoD: test, lint, typecheck, bundle geçer; iPhone UI kontrol listesi kullanıcıda geçer; eski cihaz testleri bozulmaz.

## P5 — MVP Doğrulama
- Gerçek iPhone'da ve Android cihaz/emülatörde kabul testleri (ikisi de zorunlu, ADR-011).
- Ağ kesintisi, lifecycle, çoklu giriş, manuel düzeltme, veri kalıcılığı ve performans ölçümü.
- İlk kullanıcı değerlendirmesi: günde en az 5 sorunsuz kullanım hedefi, kategori doğruluğu.
- Açık kusurları ve doğrulanmamış maddeleri raporla.
- DoD: PRD kabul kriterleri doğrulanır veya açık sapmalar listelenir; kullanıcının onayı alınır. Gerçek AI olmayan mock yapı bu kriteri karşılamış sayılmaz.
- Öğrenme: test planı, release gate, gözlemlenebilir sonuç.
- Hazırlık (17.12.2026): iPhone + Android kabul listesi hazırlandı (AC-01…AC-28 eşlemesi). Testleri kullanıcı yürütür; gerçek AI kriterleri (AC-02…AC-05, AC-26) Anthropic kredisi açılmadan karşılanmış sayılmaz.
- Alt adımlar:

| Alt adım | Çıktı | Durum |
|---|---|---|
| P5a | Android ortamı: çalışan emülatör, Expo Go, uygulama açılışı | Tamamlandı (20.12.2026). Kök neden: Windows kullanıcı adındaki «ı» emülatör disk yolunu bozuyordu (`Failed to mount /system`). Çözüm: ASCII yollar `C:\AndroidSdk` (bağlantı) ve `C:\AndroidAvd\Pixel_7_A36` (Android 36); açma komutu TEST_PLAN «P5 Android kontrol listesi»nde. Kod değişmedi |
| P5b | Android kabul listesi 1–17 (T31, AC-28) | Tamamlandı – emülatörde geçti (20.12.2026, kullanıcı bildirimi). AC-06, 19, 21, 24, 25 Android'de elle denenmedi; otomatik test + iPhone sonucu kullanıcı kararıyla yeterli sayıldı (20.12.2026) |
| P5c | 1 günlük kullanım metriği (T24), doğruluk sayısı ve maliyet; açık sapmalar raporu | Bekliyor. Not: ölçüm P6 ile genişlemiş uygulamada yapılır; raporda belirtilir. Doğruluk sayısı için `npm run eval:ai` (P6e) kullanılabilir |

## P6 — Kapsam genişlemesi (ADR-018)
Kullanıcı isteği (20.12.2026): Expo Go'da hemen yapılabilecek backlog maddeleri peş peşe; test tek seferde. Kararlar seçenekli soruyla alındı (PRD 1.3, D-13–D-16).

| Alt adım | Çıktı | Durum |
|---|---|---|
| P6a | BL-20 koyu tema: iki palet, `useColors`/`useThemedStyles`, koyu kategori renkleri | Kod tamam; emülatörde ana ekran ve arama koyu temada görüldü |
| P6b | BL-19 arama: `/search`, Türkçe harf kuralı, en fazla 50 sonuç | Kod tamam; emülatörde «kitab» → «Kitabı geri ver» görüldü |
| P6c | BL-18 eski not: migration 4 `app_settings`, günlük kart, «Bugün gizle», Hesap anahtarı | Kod tamam; 7 günlük not olmadığı için emülatörde görülmedi |
| P6d | BL-03/04/05 tür, tamamlanma, tarih: migration 4 sütunları, sözleşme `kind`/`dueDate`/`today`, Claude talimatı, mock, not ekranı kontrolleri, «Yapılacaklar» | Kod tamam; emülatörde elle Görev/Tamamlandı ve «Yapılacaklar» görüldü. Gerçek AI tür/tarihi için sunucu fonksiyonunun yeniden dağıtılması gerekir (kullanıcı çalıştırır) |
| P6e | BL-16 doğruluk seti: `scripts/aiEval/`, `npm run eval:ai` | Kod tamam; ücretli olduğu için çalıştırılmadı (`--onayla` ile kullanıcı onayıyla) |
| P6f | Birleşik iPhone + Android cihaz listesi (TEST_PLAN T34–T39) | Bekliyor. Sunucu fonksiyonu kullanıcı tarafından dağıtıldı (20.12.2026) |

- DoD: typecheck, lint, tüm testler geçer; sunucu dağıtılır; birleşik liste iPhone ve Android'de geçer.
- Öğrenme: SQLite migration ile sütun ekleme, tema kancaları, sözleşmede geriye uyumluluk, ücretli ölçümü kontrollü çalıştırma.

## P7 — Backlog: öneri, düzeltme, hatırlatma, ekran testleri (ADR-019)
Kullanıcı isteği (20.12.2026): backlog'da hemen yapılabilen maddeler sırayla. Development build/hesap/ücret gerektirenler ve çok kullanıcı/senkron bekletildi (kullanıcı kararı).

| Alt adım | Çıktı | Durum |
|---|---|---|
| P7a | BL-07 AI kategori önerisi: sözleşme `suggestedCategory`, migration 5, Gelen Kutusu öneri kartı («Oluştur ve taşı» / «Taşı» / «Yoksay»), not kartında «Öneri:» | Kod tamam; render testleri geçti. Gerçek AI önerisi için sunucunun yeniden dağıtılması gerekir |
| P7b | BL-08 düzeltmelerden öğrenme: `category_corrected_at`, istekte `examples`, Claude `<duzeltmeler>` bölümü, mock eşleşmesi | Kod tamam; sunucu yeniden dağıtımı gerekir |
| P7c | BL-06 Gelen Kutusu hatırlatması: `expo-notifications`, Hesap ekranı ayarı, açılış/arka plan senkronu | Kod tamam; emülatörde izin penceresi, alarmın kurulması (ertesi gün 18:00) ve «Kapalı»da silinmesi doğrulandı. Emülatörde bulunan kanal hatası düzeltildi. Bildirimin gelmesi cihazda bekliyor |
| P7d | BL-17 ekran render testleri (React Native Testing Library) | Tamamlandı – 10 test (NoteList, SuggestionList, ResurfaceCard, TaskControls) |
| P7e | Cihaz listesi T40–T43 (iPhone + Android) | Bekliyor |

- DoD: typecheck, lint, testler geçer; sunucu yeniden dağıtılır; T40–T43 iki platformda geçer.
- Öğrenme: transaction ile «oluştur ya da kullan», AI'ya örnek verme (few-shot) ve gizlilik dengesi, yerel bildirim ve izinler, bileşen testi.

## P8 — Backlog'un tamamı (ADR-020–ADR-025)
Kullanıcı isteği (21.12.2026): «Ücret gerektiren maddeler hariç kalan tüm maddeleri tamamla; backlog'da madde kalmasın; test dokümanı ve sabah raporu hazırla; geri dönüşü olmayan kararlar dışında kararları sen al.» Kararlar benzer uygulamalar ve resmî dokümanlarla alındı; dış etkili hiçbir işlem (dağıtım, push, Supabase değişikliği, ücretli hesap) yapılmadı.

| Alt adım | Çıktı | Durum |
|---|---|---|
| P8a | BL-13 veri gönderim onayı, Ayarlar ekranı, elle tema | Kod tamam (commit `ccf2138`) |
| P8b | BL-09/14/15 kayıt, doğrulama, sıfırlama, şifre değiştirme, hesap silme, Google/Apple, kalıcı kota, erişim modu | Kod tamam (`a5ebd7f`); sunucu migration + `delete-account` canlıda (23.12.2026); cihaz testi bekliyor |
| P8c | BL-10/11 eşitleme: migration 6, `src/sync/`, `sync_records` + RLS, PGlite SQL testleri | Kod tamam (`e4fe77c`); migration kullanıcıda |
| P8d | BL-01 sesle yazma | Kod tamam (`44da920`); TestFlight'ta iPhone'da çalıştı (23.12.2026, C1–C2); C3 bekliyor |
| P8e | BL-02 bağlantı, hızlı eylemler, Android widget | Kod tamam (`0801339`); iPhone'da «Yeni not» eylemi çalıştı (TestFlight, 23.12.2026); diğer eylemler, bağlantı ve Android widget bekliyor |
| P8f | Ertelenenler: görev hatırlatması, soğuk açılışta bildirim, takvim seçici, not ekranında öneri, dışa aktarma | Kod tamam (`a830cc3`); Expo Go'da test edilebilir |
| P8g | BL-12 dağıtım yapılandırması, rehberler | Kod tamam (`e0a142b`); hesaplar/derleme/başvuru kullanıcıda |
| P8h | Cihaz listesi T44–T56 | Bölüm A iPhone'da geçti (21.12.2026; `process-note` yeniden dağıtıldı). Bölüm B'nin sunucu kurulumu yapıldı (23.12.2026), cihaz testi bekliyor; TestFlight derlemesi hazır (1.0.0 (5)), C testleri bekliyor |

- DoD: typecheck, lint, tüm testler ve `npm run test:db` geçer; dokümanlar güncel; cihaz listesi iki platformda geçer.
- Öğrenme: PKCE ve OAuth, RLS ve security definer, local-first eşitleme (LWW, tombstone, outbox), isteğe bağlı yerel modüller, CNG/EAS.

## P9-UI — Alt sekmeli gezinme (ADR-026)
Kullanıcı isteği (21.12.2026): ana ekranda listeler alt alta, okumak ve seçmek zor; araştırarak iyileştir.

| Alt adım | Çıktı | Durum |
|---|---|---|
| P9a | `(tabs)` düzeni, Yaz / Yapılacaklar / Notlar ekranları, sade satır, rozet, bildirim yönü | Kod tamam; 360 test, typecheck, lint, expo-doctor temiz |
| P9b | Cihaz kontrolü T57 | iPhone'da geçti (21.12.2026, kullanıcı) |

## P10-UI — Tasarım incelemesi, ilk paket (ADR-027)
| Alt adım | Çıktı | Durum |
|---|---|---|
| P10a | Otomatik kayıt, migration 7 renkleri, «Geri al», gezinme teması, kontrast | Kod tamam; 391 test, typecheck, lint, iOS bundle temiz |
| P10b | Cihaz kontrolü T58 | iPhone'da geçti (22.12.2026, kullanıcı) |

## P12 — Kalan backlog maddeleri (ADR-028, ADR-029)
Kullanıcı isteği (23.12.2026): «Kalan paketlerin tamamını bitir, hepsini birlikte test edeceğim.»

| Alt adım | Çıktı | Durum |
|---|---|---|
| P12a | BL-21: serbest gün/saat, migration 8, tek görev hatırlatması, Android tam saat izni | Kod tamam |
| P12b | BL-22: Yaz'da açılır «Bugün» listesi | Kod tamam |
| P12c | BL-24: not ekranında satırlar ve alttan panel | Kod tamam |
| P12d | Cihaz kontrolü T60–T62 | iPhone'da geçti (23.12.2026, kullanıcı); emülatörde denendi, bildirime dokunma geliştirme derlemesinde (C10) bekliyor |

- Öğrenme: yerel bildirim planlama ve sistem sınırları, geriye uyumlu migration ve eşitleme alanı, modal panel.

## P13 — İlk kullanım göstergeleri (ADR-030)
Kullanıcı isteği (23.12.2026): uygulama arkadaşlara gönderilmeden önce neyin nasıl yapılacağını gösteren kısa göstergeler.

| Alt adım | Çıktı | Durum |
|---|---|---|
| P13a | Kart, ipuçları, yardım sayfası, migration 9 | Kod tamam |
| P13b | Boş test modu (`npm run start:bos`; ADR-030 güncellemesi) | Kod tamam |
| P13c | Cihaz kontrolü T63 | iPhone'da geçti (Expo Go, boş test modu); TestFlight'ta ilk test kullanıcısı sorunsuz kullanıyor, ilk kurulumun ayrıntısı bekleniyor |

- Öğrenme: durumu saklamak yerine veriden türetmek, veri taşıyan migration, yerinde yönlendirme.

## P14 — Fotoğraftan not (BL-26) — TASLAK, ONAY BEKLİYOR
Amaç: defter/kâğıt fotoğrafındaki yazı Yaz alanına düşsün; kullanıcı düzeltip kaydetsin. Kod yazılmadı; PRD maddesi ve ADR, onaydan sonra P14a sonucuna göre yazılır.

Önerilen davranış:
- Yaz'da «Sesle yaz»ın yanında «Fotoğraf» düğmesi → «Fotoğraf çek» / «Galeriden seç». Tek seferde bir fotoğraf.
- Okunan metin alandaki metnin sonuna eklenir, **kaydedilmez** (D-24 ile aynı kural). Okunamayan yer uydurulmaz, «[okunamadı]» yazılır.
- Fotoğraf ne telefonda uygulama verisi olarak ne sunucuda saklanır; Anthropic'e iletilir. İlk kullanımda ayrı onay (D-21 onayı yalnız metni kapsar).
- Giriş, izin listesi ve internet gerekir. Hata veya bağlantı yoksa mesaj çıkar, alandaki metin korunur; fotoğraf kuyruğa alınmaz.
- Ayrı günlük sınır: kişi başı 10 fotoğraf (öneri).

| Alt adım | Çıktı | Durum |
|---|---|---|
| P14a | Okuma denemesi: 6–8 sentetik Türkçe el yazısı sayfasıyla `claude-haiku-5-5` ve `claude-sonnet-5-6` karşılaştırması (betik, yerel; küçük ücret). Sonuç kötüyse paket durur | Onay bekliyor |
| P14b | Sunucu: ayrı `read-photo` fonksiyonu (kimlik, izin listesi, boyut ve biçim kontrolü, sahte motor), fotoğraf kotası için migration, testler | Onay bekliyor |
| P14c | Uygulama: düğme, kamera/galeri, küçültme, onay ekranı, gizlilik ve yardım metinleri, testler | Onay bekliyor |
| P14d | Dağıtım (ayrı onay), iPhone Expo Go testi, sonra yeni TestFlight + APK; Android klavye/«Kaydet» düzeltmesi aynı sürümde | Onay bekliyor |

Teknik notlar (24.12.2026, resmî belgeler):
- `expo-image-picker` (~58.0.10) ve `expo-image-manipulator` (~58.0.16) Expo Go'da var; geliştirme ve ilk test yeni derleme istemez.
- `expo-image-picker` eklentisinde `microphonePermission: false` **kullanılmaz**: Android'de `RECORD_AUDIO`'yu engeller, sesle yazmayı bozar. iOS kamera ve fotoğraf açıklamaları Türkçe yazılır; `NSPhotoLibraryUsageDescription` metni («fotoğraflarına erişmez») değişmek zorunda.
- `process-note` en çok 32 KB kabul eder; bu sınır büyütülmez, fotoğraf ayrı fonksiyona gider. Fotoğraf telefonda uzun kenar ~1600 px JPEG'e küçültülür. HEIC ve konum bilgisinin (EXIF) temizlenmesi cihazda doğrulanır.
- Android, kamera açıkken uygulamayı kapatabilir: `getPendingResultAsync` ile fotoğraf, ayrıca alandaki taslak metin korunmalı.
- Fotoğraftaki yazı güvenilmeyen girdidir; içindeki talimatlar uygulanmaz, metin loglanmaz.
- Maliyet tahmini (ölçülmedi): fotoğraf en çok ~4.800 görsel token; Haiku 5.5 ile ($0,10 / $0,50 MTok) fotoğraf başına ~0,001 $, Sonnet 5.6 ile ($2 / $10) ~0,02 $.
- Bitiş kriteri: iPhone ve Android'de kendi yazdığın bir sayfa okunur, düzeltilir, kaydedilince notlara ayrılır; onaysız fotoğraf gönderilmez; sınır dolunca anlaşılır mesaj çıkar.

## P15 — Android geri bildirimi düzeltmeleri (ADR-031)
Kullanıcı isteği (25.12.2026): test kullanıcısının bildirdiği 5 hata ve küçük iyileştirmeler tek pakette; yeni fikirler backlog'a.

| Alt adım | Çıktı | Durum |
|---|---|---|
| P15a | Saklanan taslak, uzun metin uyarısı, kalan hata mesajı, bekleyenlerde arama, Android alt boşluğu ve çubuğu | Kod tamam |
| P15b | Girişten sonra ana ekran ve eşitleme sorusu, «Az önce eklenenler», silmede «Geri al», metinler | Kod tamam |
| P15c | Yeni Android derlemesi alındı (25.12.2026); cihaz kontrolü T64 | Emülatörde geçti (kısmi); gerçek telefon ve hesapla giriş bekliyor |
| P15d | «Gelen Kutusu» adı «Kategorisiz» oldu (ADR-032, migration 10) | Kod tamam |

- Öğrenme: Android süreç ömrü ve taslak saklama, edge-to-edge ekran, eşitlemede silmeyi geri alma.

## P16 — CSV, öne çıkarma ve çöp kutusu (ADR-033)
Kullanıcı isteği (25.12.2026): BL-27, BL-28 ve BL-29.

| Alt adım | Çıktı | Durum |
|---|---|---|
| P16a | Excel için CSV dışa aktarma | Kod tamam |
| P16b | «Öne çıkar» anahtarı ve Yaz'da «Öne çıkanlar» | Kod tamam |
| P16c | 30 günlük çöp kutusu, migration 11 | Kod tamam |
| P16d | Cihaz kontrolü T65; Android APK ve iOS 1.0.0 (6) derlendi (25.12.2026) | Emülatörde geçti; gerçek telefon bekliyor |

- Öğrenme: yerel ve eşitlenen verinin ayrılması, geriye uyumlu alan ekleme.

## Sonraki ürün iterasyonları
Backlog'da açık maddeler: BL-26 (P14 taslağı onay bekliyor), BL-30–BL-35 (öneri). Sıradaki iş: toplu cihaz testi ve kurulum adımları, ardından yayın kararı.

## Her paket için ortak Definition of Done
- PRD'ye uyum, ilgili testler gerçek çıktı ile raporlanmış, TypeScript ve lint kontrolleri mevcutsa başarılı.
- Çalışır başlangıç ve nasıl doğrulanacağı belgeli; başarısız/bekleyen kontroller açıkça belirtilmiş.
- Gereksiz bağımlılık/scope artışı yok; gizli bilgi veya gerçek kişisel not loglanmamış.
- Değişiklik özeti, öğrenilen kavram ve sıradaki tek adım paylaşılmış.
