# Architecture Decision Records (ADR)
Tarih: 16.12.2026 | Versiyon: 1.3 | Durum: Onaylı – geliştirme başlangıcı. Yeni kararlar yeni ADR olarak eklenir; eski kayıt silinmez, güncelleme notu düşülür.

Kayıtlar önceki konuşmada yapılan seçimleri ve bu belge hazırlanırken önerilen ancak onaylanmamış detayları birbirinden ayırır.

## ADR-001 — Cross-platform mobil uygulama
Durum: Kabul edildi.
- Bağlam: hızlı telefondan erişim, offline not alma, ileride ses/kısayol ve portföy.
- Alternatifler: web, PWA, native ayrı iOS/Android, cross-platform.
- Karar: cross-platform mobil.
- Sonuç: tek kod tabanıyla iOS/Android hedefi; fiziksel cihaz testi ve dağıtım süreçleri ayrıca yönetilecek.

## ADR-002 — React Native + TypeScript + Expo
Durum: Kabul edildi.
- Alternatif: Flutter + Dart.
- Karar: React Native temel mobil framework, TypeScript dil, Expo geliştirme ve dağıtım ekosistemi.
- Gerekçe: TypeScript bilgisinin web/backend'e aktarılabilirliği, kaynak/ekosistem, mobil özellikler, mevcut Windows + iPhone ile Expo'nun pratikliği. Flutter da güçlü bir alternatif; seçim proje ve öğrenme hedeflerine özel.
- Sonuç: Expo SDK uyumluluğu izlenecek, özel native özelliklerde development build gerekebilir; iOS kısayolları ayrı fizibilite.

## ADR-003 — Local-first saklama
Durum: Kabul edildi.
- Alternatifler: önce buluta kayıt, önce yerel kayıt.
- Karar: not metni ve kategoriler önce cihazda kalıcı tutulur.
- Gerekçe: internet olmadan hızlı not alma, ilk tek kullanıcılı geliştirme.
- Sonuç: offline durum, veri kalıcılığı, yeniden deneme ve sonraki senkronizasyon gereksinimleri planlanmalı.

## ADR-004 — Asenkron AI kategorilendirme
Durum: Kabul edildi.
- Alternatifler: kaydet butonunu AI cevabı gelene dek bekletme veya önce yerel kaydetme.
- Karar: yerel başarıdan sonra AI işleme arka planda (işletim sisteminin izin verdiği uygulama yürütme sürecinde).
- Gerekçe: düşünce akışını kesmemek. Bekleyen ile kategorisi belirsiz kayıt ayrı.
- Sonuç: tekrar deneme, yarış koşulları ve gecikmiş yanıt yönetimi.

## ADR-005 — Prototipte mock, ardından güvenli backend
Durum: Kabul edildi.
- Alternatifler: doğrudan mobil AI API çağrısı, baştan kapsamlı backend, önce mock.
- Karar: önce yerel telefon uygulaması, sonra mock; gerçek AI'dan önce backend.
- Gerekçe: başlangıç karmaşıklığını azaltmak ve sağlayıcı API key'ini client'tan uzak tutmak.
- Sonuç: değiştirilebilir processor sözleşmesi, gerçek servis öncesi erişim ve gizlilik kontrolü. Backend platformu henüz yok; serverless bir adaydır.

## ADR-006 — Tek kullanıcıyla başlayıp çok kullanıcıya hazırlanma
Durum: Kabul edildi.
- Karar: ilk yerel sürüm tek kullanıcı; nihai vizyon çok kullanıcılı.
- Gerekçe: authentication, veri izolasyonu ve bulut altyapısı ilk geliştirme işini gereksiz büyütmesin.
- Sonuç: ileride sahiplik ilişkisi ve veri izolasyonu eklenecek. Açık kayıt, çok kullanıcı ve genel yayın MVP'ye dahil değil.
- Güncelleme (v0.2): backend erişimi için yalnız proje sahibinin hesabıyla basit giriş MVP'ye alındı; bkz. ADR-009.

## ADR-007 — Ham girdiyi saklama
Durum: Kabul edildi (v0.2'de saklama süresi netleşti).
- Karar: tek metinden ayrıştırılan notlardan önce orijinal girdi kalıcı tutulur. Başarıyla işlendikten sonra kullanıcıya gösterilmez, 30 gün sonra otomatik silinir. İşlenmemiş/işlenemedi girişleri süreyle silinmez. Silinen not ham metinden yeniden üretilmez.
- Gerekçe: veri kaybını engellemek, hata durumunda yeniden deneme ve sorun ayıklama; süresiz saklamayı önlemek.
- Sonuç: tablo/alan tasarımı P1 öncesi minimal Domain Model'de yapılır.

## ADR-008 — Yerel veritabanı adayı
Durum: Kabul edildi (16.12.2026, P1 başlangıcı). Önceki durum: öneri.
- Önerilen: expo-sqlite; ilişkili kategori/not bilgisi, kalıcılık, transaction, basit yerel sorgular.
- Alternatif aday: basit key-value saklama (çok basit yapı için); daha büyük ilişkisel gereksinimlerde sınırlı olabilir.
- Gerekçe: ayrı backend gerektirmez; notlar ve kategoriler için yapısal yerel veri sağlar.
- P1 öncesinde Expo sürümü ve fiziksel cihaz uyumu doğrulanarak karar kesinleştirilir. Resmî kaynak: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Güncelleme (16.12.2026): expo-sqlite `~58.0.19` (SDK 58, Expo Go'da hazır) kesinleşti. Şema sürümü `PRAGMA user_version` ve sıralı migration listesiyle yönetilir. Kimlikler cihazda `expo-crypto` `randomUUID()` ile üretilir. Minimal şema ARCHITECTURE §5'te.
- Test: `jest-expo`. Veri katmanı küçük bir veritabanı arayüzünün arkasındadır; testlerde aynı SQL Node'un yerleşik `node:sqlite` modülüyle çalıştırılır (ek bağımlılık yok). Cihazdaki davranış ayrıca manuel test edilir.

## ADR-009 — Backend erişimi: tek izinli hesapla giriş
Durum: Kabul edildi (v0.2).
- Bağlam: giriş olmadan backend'i yalnız sahibine açmanın güvenli yolu yok.
- Alternatifler: telefonda saklanan gizli erişim anahtarı; hazır kimlik servisiyle basit giriş.
- Karar: hazır bir kimlik servisiyle giriş; yeni kayıt kapalı, yalnız izinli tek hesap backend'i kullanabilir. Giriş yalnız gerçek AI işlemesi için gerekir; not alma girişsiz çalışır. Notlar cihazda kalır, bulut senkronu yok.
- Gerekçe: erişim kontrolü ve ileride çok kullanıcıya geçiş için temel.
- Sonuç: kimlik servisi seçimi P4 öncesi onaylanır; backend her istekte kimliği ve izinli hesabı doğrular. Oturum bilgisi cihazda güvenli depoda tutulur.

## ADR-010 — İşleme, tekrar deneme ve sonuç uygulama kuralları
Durum: Kabul edildi (v0.2).
- Bekleyen giriş yalnız silinebilir, düzenlenemez; silinen girişin geç sonucu atılır.
- Servis hatasında sınırlı otomatik deneme (öneri: 3, artan bekleme); sonra «işlenemedi». Kullanıcı elle tekrar deneyebilir veya ham metni tek not olarak kaydedebilir. İnternet yokken deneme hakkı harcanmaz.
- Kısmi geçersiz cevapta geçerli notlar uygulanır, geçersiz kategorili not Gelen Kutusu'na gider; yapı tamamen bozuksa giriş «işlenemedi» olur.
- İşlem sırasında silinen kategoriye ait sonuç Gelen Kutusu'na yazılır.
- Bölme: yalnız farklı düşünceler ayrılır («Süt ve ekmek al» → 1 not).
- Sonuç yazımı ve giriş durumunun güncellenmesi tek transaction'dır; aynı girişten ikinci sonuç kümesi yazılamaz.

## ADR-011 — Android MVP kabul koşulu
Durum: Kabul edildi (v0.2).
- Karar: MVP kabul testleri hem iPhone hem Android cihaz/emülatörde geçmeli.
- Sonuç: P5'te Android doğrulaması zorunlu; platforma özgü bağımlılıklar iki platformda da denenir.

## ADR-012 — Proje şablonu ve navigasyon (P0)
Durum: Kabul edildi (16.12.2026, P0 onayıyla).
- Bağlam: P0 tek ana ekran; PRD tüm temel öğeleri (giriş, kategoriler, son notlar) aynı ekranda ister.
- Alternatifler: expo-router'lı şablon (dosya tabanlı yönlendirme, daha fazla dosya/bağımlılık); router'sız `blank-typescript`.
- Karar: Expo SDK 58 `blank-typescript`, router yok. Lint için `eslint-config-expo`, tip kontrolü `tsc --noEmit`. Güvenli alan için `react-native-safe-area-context`.
- Gerekçe: en az bağımlılık; tek ekran için yönlendirme gereksiz. Şablonla gelen `AGENTS.md` (Expo Router zorunlu kılıyor) ve Claude eklenti ayarı projeye alınmadı.
- Sonuç: ikinci ekran (ör. kategori detayı) gerektiğinde router ihtiyacı yeniden değerlendirilir ve bu kayda güncelleme notu düşülür.
- Güncelleme (16.12.2026): navigasyon kısmının yerini aldı: ADR-013. Şablon ve lint/typecheck kararları geçerli.

## ADR-013 — Navigasyon: expo-router
Durum: Kabul edildi (16.12.2026, P1 başlangıcı).
- Bağlam: PRD notların kategori altında görüntülenmesini ister; kategori detayı ikinci bir ekran gerektirir.
- Alternatifler: router'sız state ile ekran değiştirme (bağımlılık yok, geri hareketleri elle yazılır); expo-router.
- Karar: expo-router (SDK 58 uyumlu sürüm `npx expo install` ile). Ekranlar `src/app/` altına taşınır; ekran dışı kod (`components`, `domain`, `data`) `src/app/` dışında kalır.
- Gerekçe: Expo'nun resmî yönlendirmesi; iOS geri kaydırma ve Android geri tuşu platforma uygun çalışır.
- Sonuç: geçiş, kategori detayının eklendiği P1 alt adımında yapılır.
- Güncelleme (16.12.2026, P1d): uygulandı. `expo-router ~58.1.1` ve eşleri (`react-native-screens`, `expo-linking`, `expo-constants`) `npx expo install` ile kuruldu; `main` = `expo-router/entry`, `scheme` = `akillinot`. `App.tsx`/`index.ts` kaldırıldı. Rotalar: `src/app/_layout.tsx`, `index.tsx`, `category/[id].tsx`, `note/[id].tsx`; rota dosyaları ince, ekranlar `src/screens/`'te. Deneysel `typedRoutes` ve `@/` yol takma adı açılmadı (gerekmedi).

## Açık kararlar
| Konu | Karar zamanı |
|---|---|
| Domain Model (tablolar/alanlar) | P1 minimal şeması kabul edildi (ARCHITECTURE §5); P2/P3 alanları ilgili pakette; P4 öncesi gizlilik kontrolü |
| Kimlik servisi seçimi | P4 öncesi |
| ~~Router/uygulama şablonu, minimum UI yapılandırması~~ | Kapandı: ADR-012 |
| Test araçları, veri deposu ve bağımlılıklar | P1: expo-sqlite, expo-crypto, jest-expo kabul edildi (ADR-008); diğerleri ilgili pakette |
| AI çıkış kontratı, doğruluk seti | P2'de mock kontratı; P4'te gerçek sağlayıcı doğrulaması |
| AI sağlayıcı/model, backend platformu, erişim ve maliyet | P4 öncesi |
| Arka plan yürütme, timeout süreleri, deneme aralıkları (kurallar ADR-010'da) | P2/P3 |
| Açık kayıt, kullanıcı izolasyonu ve senkronizasyon | Sonraki faz, genel erişim öncesi |
| Dağıtım, build ve App Store/Google Play | Sonraki faz |
