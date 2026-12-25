# Architecture Decision Records (ADR)
Tarih: 25.12.2026 | Versiyon: 3.3 | Durum: Onaylı – geliştirme başlangıcı. Yeni kararlar yeni ADR olarak eklenir; eski kayıt silinmez, güncelleme notu düşülür.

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
- Güncelleme (17.12.2026, P4): backend platformu ve AI sağlayıcısı seçildi; bkz. ADR-016.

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
- Güncelleme (17.12.2026, P4): kimlik servisi Supabase Auth (e-posta ile tek kullanımlık kod) olarak seçildi; bkz. ADR-016. Seçim, kullanıcının gece verdiği «kararları sen ver, ücret harcama» yetkisiyle yapıldı; sabah onayına sunulur.
- Güncelleme (21.12.2026): çok kullanıcıya hazırlık ADR-020 ile yapıldı. Varsayılan hâlâ izinli tek hesap (`ACCESS_MODE=allowlist`); kayıt sunucu ayarıyla açılır. Not alma girişsiz çalışmaya devam eder.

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

## ADR-014 — Not işleme sözleşmesi ve deterministik mock (P2)
Durum: Kabul edildi (17.12.2026, P2 başlangıcında kullanıcı onayıyla).
- Bağlam: ADR-005 değiştirilebilir bir işlemci sözleşmesi ister; gerçek AI'dan önce akış, doğrulama ve Gelen Kutusu davranışı mock ile denenecek. Mock gerçek AI olarak sunulmaz.
- Sözleşme (`src/processing/processor.ts`): `process({ inputId, rawText, categories: {id, name}[] }) → Promise<unknown>`. Beklenen yanıt `{ notes: [{ text, categoryId | null }] }`; `null` = belirsiz. Gelen Kutusu işlemciye gönderilmez. Yanıt güvenilmeyen girdidir ve her zaman `validateProcessorOutput`'tan geçer; mock da aynı yoldan geçer.
- Doğrulama: `notes` 1–20 öğeli dizi değilse bozuk. Metni string olmayan/boş öğe atılır; hiç not kalmazsa bozuk. Kategori kimliği null, string değil veya mevcut listede yoksa → Gelen Kutusu (D-03). Fazladan alanlar yok sayılır; yeni kategori oluşmaz.
- Mock kuralları (`src/processing/mockProcessor.ts`): `,` `;` satır sonu ve cümle sonu (`.!?` ardından boşluk/son) ayırıcıdır; «ve»den bölünmez (D-05). Anahtar kelime sözlüğü Market/İş/Ev adlarını önerir, kullanıcının kategorileriyle D-06 kuralına göre eşleşir; tek eşleşme → o kategori, aksi halde Gelen Kutusu. İlk harf büyütülür. Test işaretleri: `#bilinmeyen` → var olmayan kategori kimliği (T05); `#bozuk` → yapısı bozuk yanıt. Yanıt ~2 sn geciktirilir. Bilinen sınır: «Süt, ekmek ve yumurta al» 2 not olur (mock AI değildir).
- Uygulama: sonuç tek transaction'da yazılır; önce giriş `pending → processed` yapılır, değişmediyse (silinmiş/işlenmiş) sonuç atılır; kategori uygulama anında yoksa not Gelen Kutusu'na (ADR-010, D-01, D-08). Aynı girişten çıkan notların sırası milisaniye farklı zaman damgalarıyla korunur.
- Koordinatör: uygulama açıkken bekleyen girişleri kayıt sırasıyla tek tek işler; açılışta, ön plana dönüşte, ana ekran odağında ve kayıttan sonra tetiklenir. Aynı anda tek çalışma; çalışırken gelen tetikleme yeni tur başlatır.
- P2 hata kararı (geçici, P3'te genişler): işlemci hatası veya bozuk yanıtta giriş `pending` kalır ve o oturumda «İşlenemedi, bekliyor» gösterilir; aynı oturumda tekrar denenmez, uygulama tamamen kapatılıp açılınca bir kez daha denenir. Otomatik tekrar deneme, kalıcı «işlenemedi» durumu ve kart P3'te (D-02, D-04).
- Ekranda: ana ekran uyarısı işlemenin «kural tabanlı simülasyon, gerçek yapay zekâ değil» olduğunu söyler; işlenen kartta «İşleniyor (simülasyon)…», son işlem için «Son işlem (simülasyon): N not oluşturuldu» gösterilir.
- Sonuç: P4'te aynı sözleşmeyi uygulayan HTTP adaptörü (`kind: 'remote'`) eklenir; doğrulayıcı ve uygulama değişmez.
- Güncelleme (17.12.2026, P3): «P2 hata kararı» maddesinin yerini aldı: ADR-015 (kalıcı «işlenemedi» durumu, otomatik deneme, zaman aşımı). Mock'a `#hata` ve `#yavas` işaretleri eklendi.
- Güncelleme (17.12.2026, P4): sözleşme tipleri ve doğrulayıcı, backend ile ortak tek dosyaya taşındı (`supabase/functions/_shared/noteContract.ts`); `src/processing/processor.ts` ve `validateOutput.ts` oradan yeniden dışa aktarır. Sözleşmeye `requiresSignIn` eklendi. Bkz. ADR-016.

## ADR-015 — Dayanıklılık: deneme, zaman aşımı, işlenemedi ve temizlik (P3)
Durum: Kabul edildi (17.12.2026, P3; kullanıcının gece verdiği yetkiyle — sabah gözden geçirilecek).
- Bağlam: PRD D-02, D-04, D-07 ve ADR-010 servis hatası, işlenemeyen giriş ve ham metin saklama kurallarını koyar; ADR-014'teki P2 geçici hata kararı yalnız bellekteydi.
- Karar (veri): migration 3 ile `note_inputs` yeniden kuruldu: `status` ∈ {`pending`, `processed`, `failed`}, `attempt_count` (≥ 0), `next_attempt_at`, `last_error` ∈ {`error`, `timeout`, `malformed`} (CHECK'li). `processed` ⇔ `processed_at` dolu; `next_attempt_at` yalnız `pending`'de olabilir.
- Karar (deneme): hata/zaman aşımında `attempt_count` artar; 3 otomatik denemeye kadar artan bekleme (2 sn, 4 sn), sonra `failed`. Yapısı bozuk yanıt tekrar denemeye değmez: doğrudan `failed` (D-03). Bekleme süresi dolmamış giriş atlanır, sıradakiler işlenir; en yakın deneme için zamanlayıcı kurulur.
- Karar (zaman aşımı): işlemci başına `timeoutMs` (mock 8 sn, sunucu 30 sn); süre dolarsa deneme «zaman aşımı» sayılır, geç gelen yanıt yok sayılır (sonuç zaten claim ile korunur).
- Karar (çevrimdışı): internet gerektiren işlemci çevrimdışıyken hiç çağrılmaz; deneme hakkı harcanmaz (D-02). Bağlantı gelince/ön plana dönünce yeniden tetiklenir.
- Karar (işlenemedi kartı, D-04): ana ekranda ve Gelen Kutusu'nda notlardan ayrı «İşlenemedi» kartı: «Tekrar dene» (yalnız `failed` ise `pending`'e, sayaç sıfır), «Not olarak kaydet» (tek transaction'da ham metin Gelen Kutusu'na not, giriş `processed`; yalnız `failed` ise — çift dokunma mükerrer üretmez), «Sil» (onaylı). Bekleyen ve işlenemedi girişler aynı fonksiyonla silinir (`deleteOpenInput`).
- Karar (D-07): açılışta işlenmiş girişlerin ham metni `processed_at` + 30 gün sonra silinir; `pending`/`failed` süreyle silinmez.
- Mock işaretleri: `#hata` → servis hatası, `#yavas` → zaman aşımından geç yanıt (T06).
- Gerekçe: kuralların tamamı veritabanında durum ve CHECK'lerle korunur; uygulama yeniden başlasa da deneme sayısı ve kart kaybolmaz.
- Sonuç: ADR-014'teki «P2 hata kararı» geçersiz (Yerini aldı: ADR-015).

## ADR-016 — Backend, kimlik ve AI sağlayıcısı (P4)
Durum: Kabul edildi (17.12.2026; kullanıcının «AI sağlayıcısı, backend, kimlik servisi kararlarını ver, ücret harcama» yetkisiyle). Sabah onayına sunulur; hesap açma, anahtar ve ödeme kullanıcıdadır.
- Bağlam: ADR-005 (anahtar istemcide olmaz), ADR-009 (tek izinli hesap, kayıt kapalı), PRD D-09 (girişsiz not alma). Kısıt: hiçbir ücretli adım atılmayacak; hesap/kimlik bilgisi kullanılmayacak.
- Backend — karar: Supabase Edge Functions (Deno, TypeScript), tek fonksiyon `process-note`.
  - Alternatifler: Cloudflare Workers + ayrı kimlik servisi; Firebase Cloud Functions (Blaze/ödeme hesabı ister); kendi sunucu (barındırma ve bakım yükü).
  - Gerekçe: ücretsiz planı kart istemez; kimlik servisi aynı projede (iki ayrı sağlayıcıyı bağlamak gerekmez); anahtar «secrets» içinde; TypeScript ile aynı dil; ağ geçidi JWT doğrular.
- Kimlik — karar: Supabase Auth, e-postaya gelen tek kullanımlık kod (OTP).
  - Alternatifler: sihirli bağlantı (Expo Go'da derin bağlantı/yönlendirme karmaşık), parola (saklama ve sıfırlama yükü), Apple/Google ile giriş (geliştirici hesabı ve yapılandırma).
  - Gerekçe: parola yok, derin bağlantı yok, Expo Go'da çalışır. Yeni kayıt sunucuda kapalı (`enable_signup = false`), istemci `create_user: false` ile kod ister; fonksiyon ayrıca e-postayı `ALLOWED_EMAILS` listesiyle karşılaştırır (üç katman).
  - Güncelleme (17.12.2026, P4-A kurulumu; kullanıcı onayıyla): giriş yöntemi **e-posta + parola** oldu (`POST /auth/v1/token?grant_type=password`). Neden: Supabase, e-posta şablonunu (koda `{{ .Token }}` eklemek) artık yalnız özel SMTP kurulunca düzenletiyor; varsayılan e-posta yalnız bağlantı gönderiyor ve uygulamanın kod adımı çalışamıyordu. Alternatif ücretsiz SMTP (Gmail uygulama şifresi/Resend) ek servis ve hesap gerektirdiği için seçilmedi. Sonuç: e-posta gönderilmez (ücretsiz plan e-posta sınırı da sorun olmaz); parola uygulamada saklanmaz, yalnız oturum belirteçleri güvenli depoda durur; hatalı e-posta ve hatalı parola aynı mesajı verir. Kayıt kapalılığı iki katmanda kalır: Supabase ayarı («Allow new users to sign up» kapalı) ve fonksiyondaki `ALLOWED_EMAILS`; uygulamada kayıt çağrısı hiç yoktur. Parola unutulursa kullanıcı panelden silinip aynı e-postayla yeniden oluşturulur. OTP gerekçesindeki «parola yok» maddesi bu nedenle geçersiz.
  - İstemci: `@supabase/supabase-js` yerine Auth REST uçları doğrudan `fetch` ile (bağımlılık azaltma, test edilebilirlik). Oturum `expo-secure-store` ile Keychain/Keystore'da; belirteç süresi dolmadan yenilenir.
- AI sağlayıcısı — karar: Anthropic Claude, Messages API, yapılandırılmış çıktı (JSON şeması API'de zorlanır).
  - Model: `ANTHROPIC_MODEL` ile seçilebilir; varsayılan `claude-opus-5-5`, `effort: low` (kısa sınıflandırma). Daha ucuz seçenek `claude-haiku-5-5`; seçim ve bütçe kullanıcı kararıdır (rapor: maliyet tahmini).
  - Alternatifler: OpenAI/Gemini (yapılandırılmış çıktı var; Gemini'nin ücretsiz katmanı veriyi ürün geliştirmede kullanabilir — gizlilik için uygun değil), yerel model (telefonda kalite/boyut sorunu).
  - Gerekçe: yapılandırılmış çıktı ile şema dışı yanıt olasılığını azaltır; Türkçe kısa metin sınıflandırmada güçlü; reddetme durumunda sunucu tarafı yedek model (`fallbacks: "default"`).
  - Ücret: Anthropic API ön ödemeli kredi ister → bu adım kullanıcıya bırakıldı. O zamana kadar sunucu `AI_ENGINE=mock` ile ücretsiz simülasyon çalıştırır; uygulama bunu «sunucu simülasyonu — gerçek yapay zekâ değil» diye gösterir.
- Akış: uygulama → `POST /functions/v1/process-note` (Bearer oturum belirteci) → yöntem/boyut → kimlik (`/auth/v1/user`) → izinli e-posta → hız sınırı (30/dk, örnek başına) → istek doğrulama (metin ≤ 4000, kategori ≤ 50) → motor → `validateProcessorOutput` → `{ notes, engine }`.
- Hata eşlemesi: 401 (bir kez yenile, sonra «giriş bekleniyor»), 403 («hesap izni yok»), 400/413/422 (bozuk sayılır → işlenemedi), 429/5xx/ağ (artan bekleme ile tekrar). 401/403 deneme hakkı harcamaz; kuyruk girişleri bekletir (D-09).
- Gizlilik: sunucuya yalnız giriş kimliği, ham metin ve kategori kimlik/adları gider; not veritabanı cihazda kalır. Sunucu logları yalnız olay kodu, motor, model, not ve token sayısı içerir — metin ve e-posta loglanmaz (testle doğrulandı). AI çıktısı her iki uçta güvenilmeyen girdi olarak doğrulanır; kullanıcı metni istemde ayrı veri bölümündedir ve içindeki talimatlar uygulanmaz.
- Ortak kod: sözleşme ve doğrulayıcı `supabase/functions/_shared/noteContract.ts` (import'suz; hem Metro/Jest hem Deno). Fonksiyonun çekirdeği (`handler.ts`, `claudeEngine.ts`, `mockEngine.ts`) Jest'te sahte `fetch` ile test edilir; gerçek API çağrısı yapılmaz.
- Uygulama tarafı: `EXPO_PUBLIC_SUPABASE_URL` ve `EXPO_PUBLIC_SUPABASE_ANON_KEY` tanımlıysa uzak işlemci, değilse yerel mock (ADR-014). Bu iki değer herkese açık olacak şekilde tasarlanmıştır; AI anahtarı değildir.
- Yeni bağımlılıklar: `expo-network`, `expo-secure-store` (uygulama); `@anthropic-ai/sdk`, `zod` (yalnız geliştirme/test; Deno tarafında `deno.json` ile aynı sürümler). Kurulumda React DOM eş bağımlılık çakışması `overrides` ile `react-dom` = `react` sürümüne sabitlendi.
- Bilinen sınırlar: hız sınırı bellek içidir (fonksiyon örnekleri kısa ömürlü) — asıl koruma sağlayıcı konsolundaki aylık harcama limiti; gerçek AI doğruluk seti (AC-26 vb.) kredi açılınca ölçülecek; ücretsiz Supabase projesi uzun süre kullanılmazsa duraklatılabilir.

## ADR-017 — ADHD dostu arayüz ilkeleri (P-UI)
Durum: Kabul edildi (20.12.2026, kullanıcı onayıyla).
- Bağlam: PRD §11'de «ekran tasarımı ve erişilebilirlik» açıktı. Ürün hedefi: dikkat dağınıklığı yaşayan kullanıcılar için de kolay (ADHD dostu) bir arayüz. Araştırmada (çoğu satıcı blogu, kontrollü çalışma yok) öne çıkanlar: önce yakala sonra düzenle, saniyeler içinde giriş, öngörülebilir davranış, düşük görsel yük, az ayar.
- Karar:
  - Açılışta giriş alanı odaklı, klavye açık; tek büyük «Kaydet».
  - Ana ekranda yalnız gerekli olan görünür: uzun işleme uyarısı küçük durum rozetine iner (dokununca ayrıntı); «Bekleyen» ve «İşlenemedi» yalnız doluyken; kategoriler yatay renkli çipler; kategori yönetimi ayrı `/categories` ekranında. FR-01 korunur.
  - Kategori rengi kimlikten deterministik üretilir (`src/ui/categoryColor.ts`); şema değişmez; Gelen Kutusu nötr gri. **Yerini aldı: ADR-027** (renk saklanır).
  - Kayıtta sakin geri bildirim: kısa mesaj ve hafif titreşim (`expo-haptics`).
  - Tüm renk, boşluk ve yazı ölçüleri tek dosyada (`src/ui/theme.ts`); UI kütüphanesi veya design system kurulmaz.
- Dürüstlük: simülasyon modunda rozet «Simülasyon» der; mock gerçek AI gibi sunulmaz (ADR-014). Güncelleme (21.12.2026, ADR-026): işleme rozeti ve açıklaması Ayarlar → Hakkında'ya taşındı; ana ekranda yalnız gerçek AI kullanılmıyorsa küçük «Simülasyon · gerçek AI değil» uyarısı kalır.
- Yeni bağımlılık: `expo-haptics` (Expo Go'da hazır, SDK 58 sürümü). Titreşim başarısız olursa sessizce yok sayılır.
- Güncelleme (21.12.2026): Ana ekran düzeni ADR-026 ile alt sekmelere bölündü; kategoriler artık Notlar sekmesinde dikey liste.
- Ertelenenler: widget/kısayol (BL-02), eski notu yeniden gösterme (BL-18), arama (BL-19), koyu tema (BL-20). Güncelleme (20.12.2026): BL-18, BL-19, BL-20 ADR-018 ile uygulandı.

## ADR-018 — Kapsam genişlemesi: görev/tarih, arama, eski not, koyu tema (20.12.2026)
- Güncelleme (23.12.2026): saat düzeyinde hatırlatma ADR-028 ile kapsama alındı.
- Bağlam: Kullanıcı, P5 ölçümleri sürerken Expo Go'da hemen yapılabilecek backlog maddelerinin (BL-03/04/05, BL-16, BL-18, BL-19, BL-20) peş peşe uygulanmasını istedi; kararlar seçenekli soruyla alındı (hepsi önerilen seçenek).
- Karar:
  - **Tür ve tarih (BL-03/04/05):** AI her not için `kind` (`note`/`task`) ve `dueDate` (`YYYY-MM-DD` veya `null`) döndürür; istemci isteğe cihazın yerel `today` tarihini ekler, sunucu talimatta «Bugün: tarih, gün adı» satırıyla göreli ifadeleri çözdürür. Ortak sözleşme (`noteContract.ts`) bilinmeyen türü `note`, geçersiz tarihi `null` yapar; not düşürülmez. Eski sunucu yanıtı (alanlar yok) not/tarihsiz sayılır → uygulama, sunucu dağıtımından önce de çalışır. Mock: emirle biten parça görev, «bugün/yarın» tarihi (gerçek AI değildir).
  - Kullanıcı türü, tarihi ve tamamlanmayı not ekranında değiştirir; tarih seçici kütüphanesi eklenmez (hazır seçenekler + GG.AA.YYYY). Açık görevler ana ekranda «Yapılacaklar»; «Son notlar» açık görevleri tekrar etmez.
  - **Şema — migration 4:** `notes.kind` (varsayılan `note`, CHECK), `notes.due_date` (GLOB biçim CHECK), `notes.completed_at`; `app_settings(key, value)`. Mevcut notlar «not» olur.
  - **Arama (BL-19):** SQLite `LIKE` Türkçe İ/ı'yı doğru karşılaştırmadığı için notlar okunup uygulamada `toTurkishLowerCase` ile eşleştirilir (tek kullanıcı, yerel veri). FTS gerekmedi.
  - **Eski not (BL-18):** gün anahtarından FNV özetiyle deterministik seçim; ayarlar `app_settings`'te (`resurface_enabled`, `resurface_hidden_on`).
  - **Koyu tema (BL-20):** `theme.ts` iki palet + `useColors`/`useThemedStyles`; `app.json` `userInterfaceStyle: automatic`; kategori renklerinin aynı sıradaki koyu karşılıkları. Ayrı tema ayarı yok.
  - **Doğruluk seti (BL-16):** `scripts/aiEval/` — 15 sentetik giriş; betik Edge Function'ı izinli hesapla çağırır (anahtar istemcide yok), `--onayla` olmadan istek atmaz; her çalıştırma ücretlidir.
- Sonuç: Yeni bağımlılık yok. Sunucu fonksiyonu yeniden dağıtılana kadar gerçek AI tür/tarih önermez (her şey not gelir); elle düzeltme çalışır. Proje kurallarındaki «görev/tamamlanma, tarihler kapsam dışı» kuralı kullanıcı isteğiyle güncellendi; bildirim, saat ve tekrarlayan görev hâlâ kapsam dışı.
- Ertelenenler: tarih hatırlatma bildirimi (BL-06 ile birlikte), tarih seçici bileşeni, tema elle seçimi. Güncelleme (21.12.2026): üçü de uygulandı — ADR-020 (tema), ADR-024 (hatırlatma, tarih seçici).

## ADR-019 — AI kategori önerisi, düzeltme örnekleri, Gelen Kutusu hatırlatması, ekran testleri (20.12.2026)
- Bağlam: Kullanıcı backlog'da Expo Go ile hemen yapılabilen maddelerin sırayla yapılmasını istedi (BL-07, BL-08, BL-06, BL-17). Development build, hesap veya ücret gerektirenler (BL-01, 02, 12, 15) ve çok kullanıcı/senkron (BL-09, 10, 11, 13) bekletildi. BL-14 (kalıcı hız sınırı) çok kullanıcıdan önce gereken bir sunucu veritabanı değişikliği olduğu için bu turda yapılmadı.
- Karar:
  - **Kategori önerisi (BL-07):** Sözleşme notu `suggestedCategory` (string | null) taşır; doğrulayıcı yalnız `categoryId` boşsa ve ad 1–40 karakter, tek satırsa tutar. Öneri `notes.suggested_category`'de saklanır; Gelen Kutusu'nda aynı adlı (D-06) öneriler gruplanır. Kabul tek transaction: kategori yoksa oluşturulur, varsa kullanılır; yalnız kullanıcının gördüğü ve hâlâ Gelen Kutusu'ndaki notlar taşınır. ADR-014'teki «AI yeni kategori oluşturmaz» kuralı korunur: oluşturan kullanıcıdır.
  - **Düzeltme örnekleri (BL-08):** `moveNote` ve öneri kabulü `notes.category_corrected_at`'i doldurur. İstek isteğe bağlı `examples` (en fazla 10, metin ≤ 300) taşır; sunucu silinmiş kategoriye ait örneği atlar, bozuk örnekte 400 döner. Claude'a `<duzeltmeler>` veri bölümünde gider (talimat enjeksiyonu kuralı kapsar). Ayrı tablo yok: not silinirse örnek de kalmaz. Mock aynı metni örnekteki kategoriye koyar.
  - **Şema — migration 5:** `notes.suggested_category` (boş olmayan CHECK), `notes.category_corrected_at`, kısmi indeks.
  - **Hatırlatma (BL-06):** `expo-notifications` (SDK 58 uyumlu) ile yalnız yerel bildirim; push yok, sunucu yok. Tek kimlikli takvim (`inbox-reminder`) her senkronda önce silinir, sonra gerekirse kurulur. Uygulama kapalıyken kod çalışmadığından senkron açılışta, arka plana geçişte ve ayar değişince yapılır (Gelen Kutusu yalnız uygulama açıkken değişir). Ayarlar `app_settings`'te. Expo Go Android'de özel kanal oluşturma yerel hata verdiği için (emülatörde görüldü) kanal oluşturulamazsa varsayılan kanal kullanılır.
  - **Ekran testleri (BL-17):** `@testing-library/react-native` 14 ve `test-renderer` (yalnız geliştirme bağımlılığı). Bileşenler gerçek Node SQLite ile test edilir; gezinme ve kimlik üretimi sahtedir. RNTL 14'te `render`/`fireEvent` asenkrondur.
- Sonuç: Sunucu fonksiyonu yeniden dağıtılana kadar AI öneri yapmaz ve örnekleri yok sayar (eski sunucu fazladan alanları atar); uygulama çalışmaya devam eder. Gizlilik: düzeltme örnekleri, zaten aynı servise gönderilmiş not metinleridir; yine de istek başına gönderilen metin artar.
- Ertelenenler: bildirime soğuk açılışta dokunmanın Gelen Kutusu'nu açması (yalnız uygulama çalışırken dinleniyor), öneriyi not ekranında gösterme, BL-14. Güncelleme (21.12.2026): üçü de uygulandı (ADR-020 kota, ADR-024).

## ADR-020 — Hesap yönetimi, çok kullanıcı hazırlığı, veri onayı ve kalıcı kota (21.12.2026)
- Bağlam: Kullanıcı «ücretli adımlar hariç backlog'u bitir; geri dönüşü olmayan kararlar dışında sen karar ver» dedi (BL-09, BL-10'un sunucu kısmı, BL-13, BL-14, BL-15). Benzer uygulamalar (Notion, Todoist, Bear, Google Keep) e-posta + parola, Google ve Apple girişi, hesap silme ve dışa aktarma sunuyor; App Store hesap oluşturan uygulamada uygulama içi hesap silmeyi ve üçüncü taraf girişi varsa Apple ile girişi istiyor.
- Karar:
  - **Kayıt kapalı başlar:** sunucu `ACCESS_MODE=allowlist` (varsayılan) iken yalnız `ALLOWED_EMAILS`; `open` iken her doğrulanmış hesap. Uygulamada kayıt/Google/Apple düğmeleri `EXPO_PUBLIC_AUTH_SIGNUP/GOOGLE/APPLE` bayraklarıyla görünür. Supabase'de `enable_signup` kullanıcı açar (geri alınabilir, dış etkili olduğu için kullanıcıda).
  - **Bağlantılar PKCE ile:** e-posta doğrulama, şifre sıfırlama ve Google girişi `akillinot://auth-callback?flow=…` adresine kodla döner; doğrulayıcı (verifier) SecureStore'da. Kod tek kullanımlıktır; eşzamanlı ikinci değişim aynı isteği bekler. Apple: yerel Apple girişi + nonce (SHA-256 Apple'a, ham değer Supabase'e).
  - **Hesap silme:** `delete-account` Edge Function yalnız belirtecin sahibi kullanıcıyı servis anahtarıyla siler; `ai_quota` ve `sync_records` `ON DELETE CASCADE`. Telefondaki veriyi silmek ayrıca sorulur (`wipeLocalData`, tema ayarı kalır).
  - **Veri gönderim onayı (D-21):** kuyruk, uzak işlemcide `hasConsent` yoksa `blocked: 'consent'` döner; onay sürümlü (`ai_consent_v1`) ve cihazda.
  - **Kalıcı kota:** `public.ai_quota` + `consume_ai_quota(user, dakika, gün)` security definer fonksiyonu; yalnız `service_role` çağırabilir, istemci tabloyu göremez (RLS açık, politika yok). `QUOTA_STORE=db` ile açılır; varsayılan bellek içi kaldı, böylece mevcut dağıtım migration'sız çalışır. Günlük sınır 429 `daily_quota` → uygulamada `blocked: 'quota'`.
  - **Ayarlar ekranı:** hesap, onay, eşitleme, tema (Sistem/Açık/Koyu, `Appearance.setColorScheme`), hatırlatmalar, dışa aktarma, gizlilik politikası tek yerde.
- Gerekçe: varsayılanların hepsi mevcut tek kullanıcı kurulumunu bozmaz; açmak kullanıcının bilinçli adımıdır.
- Yeni bağımlılık: `expo-web-browser`, `expo-apple-authentication` (SDK 58).
- Sonuç / sınırlar: Apple ile giriş ücretli Apple Developer hesabı ve geliştirme derlemesi ister (kullanıcı). Google girişi Google Cloud OAuth istemcisi ve Supabase sağlayıcı ayarı ister (ücretsiz, kullanıcı). SQL kuralları PGlite ile test edildi (`npm run test:db`); gerçek Supabase'de manuel kontrol T47.
- Güncelleme (23.12.2026): Migration'lar canlıya uygulandı, `delete-account` dağıtıldı, `QUOTA_STORE=db` açıldı. Kapalı test için kota kişi başı dakikada 10, günde 50; kod varsayılanı 30 / 200 kaldı. Kayıt kapalı, erişim izin listesiyle sürüyor.

## ADR-021 — Bulut eşitleme: son yazan kazanır, silme kazanır (21.12.2026)
- Bağlam: BL-10/BL-11. Local-first ilke korunmalı; eşitleme olmadan da uygulama tam çalışmalı. Seçenekler: CRDT kütüphanesi (Automerge vb.), hazır eşitleme servisi (PowerSync, ElectricSQL — ek hesap/ücret), Supabase tablosu + kendi basit protokolü.
- Karar: Supabase `public.sync_records` (kullanıcı, tür, kimlik, JSON veri, `modified_at`, `deleted`, `server_seq`) + `sync_push(jsonb)` fonksiyonu; okuma PostgREST + RLS (`user_id = auth.uid()`), doğrudan yazma yetkisi yok.
  - **Yerel değişiklik takibi:** migration 6 — `modified_at` sütunları, `sync_outbox`, `sync_tombstones` ve SQLite tetikleyicileri (uygulama koduna dokunmadan her ekleme/güncelleme/silme yakalanır; uzak kayıt uygulanırken `applying` bayrağı tetikleyicileri susturur). Gelen Kutusu eşitlenmez.
  - **Çakışma:** kayıt düzeyinde son yazan kazanır (`modified_at`, eşitse değişmez); silme her zaman kazanır ve geri alınamaz (sunucuda da). Saat kayması için güncelleme zamanı en az önceki değerin 2 ms ilerisine taşınır.
  - **Kategoriler:** aynı adlı (D-06) iki kategori birleşir: `(created_at, id)` küçük olan kalır, diğeri silinir, notları taşınır, eski kimlik takma ad olarak saklanır. Bilinmeyen kategoriye gelen not Gelen Kutusu'na.
  - **Protokol:** önce çek (imleçten 100 geriye bakarak, sayfa 500), tek transaction'da uygula (her kayıt SAVEPOINT; bozuk kayıt atlanır), sonra giden kutusunu 200'lük gruplarla gönder; gönderilemeyen kalır.
  - **Hesap bağı:** telefon ilk eşitlemede hesaba bağlanır; başka hesap «other_account» döner, kullanıcı onaylarsa yeniden bağlanır (tüm yerel kayıtlar yeni hesaba gönderilir). Hesap silinince bağ çözülür.
  - **Zamanlama:** açılış, giriş, not işlenince, ön plana dönüş, ön planda 2 dakikada bir, elle «Şimdi eşitle». Varsayılan kapalı.
- Gerekçe: tek kişinin birkaç telefonu için LWW yeterli ve anlaşılır; ek servis/ücret yok; tetikleyiciler mevcut repository kodunu değiştirmeden çalışır.
- Sonuç: Bekleyen girişler ve ham metin eşitlenmez (gizlilik, D-07). Aynı notun iki telefonda aynı anda düzenlenmesinde son kaydedilen kazanır (birleştirme yok). Sunucu migration'ı kullanıcı çalıştırır.

## ADR-022 — Sesle yazma (21.12.2026)
- Bağlam: BL-01. Seçenekler: (a) klavyenin dikte düğmesi (kod yok), (b) `expo-speech-recognition` (iOS SFSpeechRecognizer, Android SpeechRecognizer; Expo Go'da yok), (c) ses kaydı + sunucuda Whisper/Claude (ücretli, ses sunucuya gider).
- Karar: (b), metni yazı alanına ekler; kaydetmez. `tr-TR`, ara sonuçlar, `continuous`, noktalama. Cihaz üzerinde tanıma destekleniyor ve Türkçe yüklüyse `requiresOnDeviceRecognition`; değilse bir kez onay alınıp ağ tanıması (`voice_network_ok`). Modül `requireOptionalNativeModule` ile yüklenir; Expo Go'da yoksa klavye dikte ipucu (a).
- Gerekçe: ücretsiz, ses bizim sunucumuza gitmez, kullanıcı metni görüp düzeltir (yanlış tanıma veri kirletmez).
- Sonuç: geliştirme derlemesi gerekir (EAS; iOS'ta ücretli hesap). İzin metinleri `app.json`.

## ADR-023 — Kısayollar, bağlantı ve Android widget (21.12.2026)
- Güncelleme (25.12.2026): expo-router bağlantı parametresini bozuyordu (satır sonu, `+`, `&`, `#`, `%`). `src/app/+native-intent.ts`, `yaz` bağlantısını yol çözülmeden önce yeniden kodlar (`captureRedirect`); `%` ana ekrana kadar özel bir işaretle taşınır (`toCaptureParam`), çünkü parametre birden çok kez çözülür; diğer bağlantılara dokunmaz.
- Bağlam: BL-02. iOS widget WidgetKit + App Group ister (ücretli hesap, `expo-widgets` deneysel); Android widget `react-native-android-widget` ile JS'te yazılır.
- Karar:
  - `akillinot://yaz?metin=…` (`src/app/yaz.tsx`): metni temizler (kontrol karakterleri, 4000 karakter) ve alana **ekler**; otomatik kayıt yok (başka uygulama kullanıcıdan habersiz not oluşturamasın).
  - Hızlı eylemler (`expo-quick-actions`): Yeni not, Ara, Gelen Kutusu.
  - Android widget «QuickNote»: «Not yaz» (`akillinot://yaz`), «Gelen Kutusu»; veritabanına erişmez, not göstermez; açık/koyu. Görev işleyicisi `index.ts`'te yalnız yerel modül varsa kaydedilir (Expo Go'da paket içe aktarılmaz).
  - iOS: widget yok; Kestirmeler uygulamasında «URL'yi Aç» ile aynı bağlantı (TEST_PLAN T53).
- Sonuç: giriş noktası `index.ts` oldu. Widget ve hızlı eylemler geliştirme derlemesinde test edilir.

## ADR-024 — Görev tarihi hatırlatması, takvim seçici, öneri ve dışa aktarma (21.12.2026)
- Güncelleme (23.12.2026): sabit saatler ve «görev başına bildirim yok» sınırı ADR-028, takvimin yeri ADR-029 ile değişti.
- Karar:
  - **Görev hatırlatması:** görev başına bildirim yerine günlük özet (Todoist/TickTick «günlük özet» yaklaşımı; ADHD için bildirim yorgunluğu az). Kimlik `task-reminder-YYYY-MM-DD`, 14 gün; her senkronda bu önekli bildirimler silinip yeniden kurulur. Metin yok, yalnız sayı. Ayar `task_reminder_enabled/hour`.
  - **Bildirime dokunma:** soğuk açılış dahil (`getLastNotificationResponseAsync`); gezinme kök gezgin hazır olunca.
  - **Tarih seçici:** `@react-native-community/datetimepicker` (Expo Go'da var): Android sistem penceresi, iOS satır içi takvim; hazır seçenekler ve GG.AA.YYYY kalır.
  - **Not ekranında öneri:** Gelen Kutusu'ndaki notta «AI önerisi: «X»» kabul / «Gerek yok» (mevcut `acceptCategorySuggestion` tek not için).
  - **Dışa aktarma:** JSON (sürümlü biçim), `expo-file-system` önbellek + `expo-sharing`. İçe aktarma yok (eşitleme taşınmayı karşılıyor).
- Yeni bağımlılık: `@react-native-community/datetimepicker`, `expo-file-system`, `expo-sharing`.

## ADR-025 — Dağıtım yapılandırması (21.12.2026)
- Bağlam: BL-12. Mağaza hesapları ücretli/kimlik doğrulamalı; yayın geri dönüşü zor bir dış işlem → kullanıcıda.
- Karar: `ios.bundleIdentifier` ve `android.package` = `com.akillinot.app` (mağazaya ilk yüklemeden önce değiştirilebilir); `usesAppleSignIn`; `ITSAppUsesNonExemptEncryption: false`; gereksiz depolama izinleri engellendi. `eas.json`: development (dev client, iç dağıtım, Android APK), preview, production (otomatik sürüm). `expo-dev-client`, `expo-system-ui` (Android koyu tema) eklendi; kullanılmayan `expo-document-picker` kaldırıldı. `expo-doctor` 20/20; Android prebuild denemesi başarılı (klasör silindi, CNG). Gizlilik politikası uygulamada ve `docs/GIZLILIK_POLITIKASI.md`; adım adım rehber `docs/DAGITIM_VE_HESAPLAR.md`.
- Sonuç: iOS geliştirme/mağaza derlemesi Apple Developer Program (yıllık ücret) ister; Android iç test APK'sı ücretsiz EAS hesabıyla alınabilir, Play Console tek seferlik ücret ister.
- Güncelleme (23.12.2026): Kullanıcı, mağazaya çıkmadan birkaç kişiyle test istedi → iPhone için TestFlight (`production` profili). `preview` (ad hoc) seçilmedi: her telefonun önceden kaydı ve Geliştirici Modu gerekir. Hesapları proje sahibi elle açar. İlk yükleme (build 3) `NSPhotoLibraryUsageDescription` eksikliğinden geri çevrildi (ITMS-90683); açıklama `app.json`'a eklendi, uygulama fotoğraf izni istemez.

## ADR-026 — Alt sekmeli gezinme: Yaz / Yapılacaklar / Notlar (21.12.2026)
- Bağlam: P8 Bölüm A testinden sonra kullanıcı, ana ekranda yazma alanı + «Yapılacaklar» + «Kategoriler» + «Son notlar» listelerinin alt alta durmasının okumayı ve not seçmeyi zorlaştırdığını bildirdi; karar öncesi araştırma istedi. Bulgular (çoğu blog/satıcı kaynağı, kontrollü çalışma yok): hızlı yakalama uygulamaları yakalamayı düzenlemeden ayırır; Todoist 3–5 sekmeli alt çubuk (Gelen Kutusu/Bugün/Yaklaşan/Göz at) kullanır; NN/g: üst düzey 3–5 hedef için alt sekme, iki ilgili görünüm için segment, akordeon ana içerik için uygun değil; ADHD rehberleri: ekran başına tek iş.
- Karar:
  - Kök yığında `(tabs)` grubu (expo-router `js-tabs`): **Yaz** (`/`, yalnız yakalama: giriş, Kaydet, Bekleyenler/İşlenemedi, «Bugün N görev ›» özeti, eski not kartı), **Yapılacaklar** (`/yapilacaklar`, açık görevler Gecikti/Bugün/Yakında/Tarihsiz; sekmede bugün+geciken rozeti), **Notlar** (`/notlar`, segment: Kategoriler dikey liste | Son notlar, 30 not). Not, kategori, arama, ayarlar yığında sekmenin üstüne açılır; arama ve ayarlar simgeleri her sekmenin başlığında.
  - Güncelleme (21.12.2026, kullanıcı isteği — rötuş): Yaz yer tutucusu «Düşündüğün her şeyi yaz. Düzenlemeyi bana bırak.»; işleme bilgisi (Güvenli sunucu / Claude) Ayarlar → Hakkında'da (`ProcessingInfo`), ana ekranda yalnız simülasyon uyarısı; Expo Go'daki «İpucu: Sesle yazmak için…» metni kaldırıldı (ses düğmesi desteklenmiyorsa hiç görünmez).
  - Güncelleme (21.12.2026, kullanıcı isteği): «Tümünü sil» her kategori ekranında ve Son notlar'da; yalnız onay anında görünen notlar tek transaction'da silinir (`deleteNotesByIds`, `deleteNotesInCategory`), kategoriler ve Yapılacaklar'daki açık görevler kalır. Eşitleme açıksa silme kayıtları diğer cihaza da gider (silme kazanır, ADR-021).
  - Listelerde sade satır (`NoteList compact`): tek zemin, ince ayraç, metin en çok 2 satır.
  - Güncelleme (21.12.2026, kullanıcı isteği): «Son notlar» son 30 notu kategoriye göre gruplu gösterir (Gelen Kutusu üstte, diğerleri ada göre; grup içinde en yeni önce; `src/domain/noteGroups.ts`). Giriş sırası bu görünümde önemli değil.
  - Görev hatırlatmasına dokununca Yapılacaklar açılır. `/` ve `akillinot://yaz` Yaz sekmesine gider (davranış aynı).
  - Gruplama saf fonksiyon (`src/domain/taskGroups.ts`); veri katmanı ve şema değişmedi.
- Yeni bağımlılık: `@expo/vector-icons` (sekme simgeleri) ve onun gerektirdiği `expo-font` (ikisi de Expo Go'da hazır, SDK 58 sürümleri).
- Sonuç: ADR-017'nin «ana ekranda yalnız gerekli olan» ilkesi sekmelerle sürdürüldü; ADR-017'deki «kategoriler ana ekranda yatay çipler» kararının yerini aldı. BL-22 («Bugün» paneli) büyük ölçüde karşılanıyor; kapatma kararı kullanıcıda. Güncelleme (23.12.2026): panel ADR-029 ile yapıldı.

## ADR-027 — Tasarım incelemesi, ilk paket (22.12.2026)
Durum: Kabul edildi (22.12.2026, kullanıcı onayıyla).
- Bağlam: Ekran incelemesinde beş sorun bulundu: not ekranında kaydedilmeden çıkınca metin kayboluyordu; kimlik özetinden üretilen renkler çakışıyordu (5 kategoride olasılık ≈ %79; İş, Ev ve Sağlık aynı renkti); koyu temada iOS «Geri» düğmesi okunmuyordu; tamamlanan görev geri alma şansı olmadan kayboluyordu; bazı yazıların kontrastı düşüktü.
- Karar:
  - **Otomatik kayıt:** `useAutosaveText` 700 ms aradan sonra, alandan çıkınca, arka plana geçince ve ekrandan çıkarken (`usePreventRemove`) kaydeder. Kayıtlar sıraya girer; hata metni silmez.
  - **Saklı kategori rengi:** migration 7 `categories.color_index`; yeni kategori en az kullanılan rengi alır (ilk 8 kategori farklı). Renk **eşitlenmez**: yalnız bu cihazın görünümüdür, iki cihazda farklı olabilir. Sunucu şeması değişmez.
  - **Geri al:** `UndoProvider` kökte tek çubuk gösterir (6 sn). Tamamlama hemen kaydedilir; «Geri al» görevi yeniden açar. Yapılacaklar'da satır solar; hareket olmadığı için «Hareketi Azalt» ayrıca ele alınmaz.
  - **Gezinme teması:** kök düzen `ThemeProvider` ile etkin paleti verir; başlıktaki sistem öğeleri görünümü buradan alır.
  - **Kontrast:** yer tutucu, soluk metin ve pasif düğme yazısı en az 4,5:1; testle korunur. Yeni renk anahtarları: `onAccentDisabled`, `segmentSelected`.
- Sonuç: Yeni bağımlılık yok. Mevcut kategorilerin rengi yükseltmede bir kez değişir. ADR-017'nin renk kararının yerini aldı.
- Güncelleme (22.12.2026, BL-23, kullanıcı onayıyla): basılan her öğe tepki verir; «Tümünü sil» için «⋯» menüsü denendi ve cihaz testinden sonra kullanıcı isteğiyle geri alındı: düğme listenin üstünde görünür kalır, onay sorar. Yaz özeti «N gecikmiş · N bugün». Sonuç mesajından «Son işlem (AI)» kalktı; simülasyon sonucu «Simülasyon:» ile başlamaya devam eder (ADR-014). Emoji yerine Ionicons. Tüm metinler «sen» dilinde.

## ADR-028 — Serbest hatırlatma zamanı ve tek görev hatırlatması (23.12.2026)
Durum: Kabul edildi (23.12.2026, kullanıcı isteği: «kalan paketlerin tamamını bitir»; BL-21).
- Bağlam: Cihaz testinde sabit saatler (09/13/18/21) ve yalnız Pazar yetersiz bulundu; tek bir işi belirli saatte hatırlatma istendi. ADR-018'in «saat düzeyinde görev yok» ve ADR-024'ün «görev başına bildirim yok» sınırları bu yüzden daraltıldı; tekrarlayan görev ve push kapsam dışı kalır.
- Karar:
  - **Genel hatırlatmalar:** saat + dakika ve haftanın günü seçilir (`inbox_reminder_minute`, `inbox_reminder_weekday`, `task_reminder_minute`). Eski ayarlar korunur: dakika yoksa :00, gün yoksa Pazar.
  - **Tek görev:** migration 8 `notes.remind_at`, yerel saatle `YYYY-MM-DDTHH:MM`. Saat dilimi saklanmaz: «09:00» her yerde yerel 09:00'dur. Görev tarihinden bağımsızdır; tarih değişince sessizce kaymaz.
  - **Kurulum:** bildirim kimliği zaman + not kimliğinden oluşur; `syncNoteReminders` kurulu olanla olması gerekeni karşılaştırıp yalnız farkı uygular (açılış, arka plan, veri değişimi). iOS uygulama başına 64 yerel bildirim tutar; en yakın 40 görev kurulur, kalan pay günlük özetlere ve Gelen Kutusu'na.
  - **Gizlilik:** kilit ekranında görünebileceği için bildirimde görev metni yoktur.
  - **Eşitleme:** `remindAt` not kaydıyla gider (JSON; sunucu şeması değişmez). Alanı bilmeyen eski sürümden gelen kayıt yerel hatırlatmayı silmez. İki telefonda da bildirim gelir.
  - **Android tam saat:** izin yoksa sistem bildirimi bir saate kadar geciktirebiliyor (emülatörde `window=+1h` görüldü). `SCHEDULE_EXACT_ALARM` bildirildi; izin otomatik istenmez, Hatırlatma panelinde gecikme yazılır ve «Tam saatinde gelmesine izin ver» telefon ayarını açar.
  - AI saat önermez (sözleşme değişmedi).
- Sonuç: Yeni bağımlılık yok. Emülatörde bildirim izinle tam dakikasında geldi. Bilinen sınır: Android'deki Expo Go 58.0.7, uygulama arka plandayken bildirime dokununca kendi `LauncherActivity` kodunda çöküyor («Cannot access database on the main thread»); bu kod kendi derlememizde yoktur, dokunma Android'de geliştirme derlemesinde denenmelidir.

## ADR-029 — Sade not ekranı ve «Bugün» listesi (23.12.2026)
Durum: Kabul edildi (23.12.2026, aynı istek; BL-22, BL-24).
- Bağlam: Not ekranında tür düğmeleri, tarih düğmeleri, elle tarih alanı ve tüm kategoriler aynı anda görünüyordu. Yaz'daki «Bugün N görev ›» satırı ise bakmak için sekme değiştirmeyi gerektiriyordu.
- Karar:
  - Tür, Tarih, Hatırlatma ve Kategori birer `LinkRow`; seçim ortak `BottomSheet` içinde. React Native `Modal` kullanılır, yeni bağımlılık yok; hareket yalnız solmadır.
  - Elle GG.AA.YYYY girişi ve ayrıştırıcısı kaldırıldı; yerine hazır günler ve sistem takvimi (AC-32 değişti).
  - AI önerisi satırların üstünde görünür kalır; panelin içine gizlenmez.
  - Özet satırı artık gezinmez, listeyi yerinde açar (`TodayPanel`). Varsayılan kapalı, seçim `today_panel_open` ile hatırlanır; böylece Yaz yakalama ekranı olarak kalır (ADR-026).
- Sonuç: ADR-024'ün takvim düğmesi yerleşimi ve ADR-026'nın «Bugün N görev ›» gezinmesi bu kararla değişti.

## ADR-030 — İlk kullanım göstergeleri (23.12.2026)
Durum: Kabul edildi (23.12.2026, kullanıcı onayıyla).
- Bağlam: Uygulama kapalı testte arkadaşlara verilecek. Yeni kullanıcının hiç kategorisi olmadığı için bütün notları Gelen Kutusu'na düşüyor; giriş veya AI onayı eksikse notlar bekliyor ve bu ancak ilk nottan sonra anlaşılıyordu.
- Alternatifler: açılışta kaydırmalı tanıtım (okunmadan geçilir, «aç ve yaz» akışını keser) ve ekranı karartan ok turu (rahatsız edici, ekran değiştikçe bakım ister) reddedildi. Hazır kategorileri kendiliğinden oluşturmak ADR-019'a aykırı olduğu için reddedildi.
- Karar:
  - **Kart:** `GettingStartedCard` Yaz'ın üstünde; adımların durumu veriden türetilir (`onboardingSteps`), yalnız sıradaki veya dokunulan adım açıktır. Bitince `onboarding_done` yazılır; böylece kategori silmek veya çıkış yapmak kartı geri getirmez.
  - **İpuçları:** `Hint`, ipucu başına bir ayar (`hint_seen_*`). En fazla üç ipucu; aynı ekranda birden çok gösterilmez.
  - **Mevcut kullanıcı:** migration 9 veri varsa hepsini «görüldü» yazar; şema değişmez. Yeni kullanıcı ayrımı bir kez, yükseltme anında yapılır.
  - **Odak:** Kart açıkken yazma alanı kendiliğinden odaklanmaz; klavye kartı örterdi. Diğer herkeste açılışta odak sürer.
  - **Anlatım:** `/help`, metni `src/domain/helpGuide.ts`.
- Sonuç: Yeni bağımlılık ve sunucu değişikliği yok. Davranış değişirse ipucu ve anlatım metinleri de güncellenmelidir.
- Güncelleme (23.12.2026, boş test modu; kullanıcı onayıyla): verisi olan telefonda göstergeleri denemek için `npm run start:bos` eklendi (`scripts/startEmpty.mjs`, `src/data/testMode.ts`). Uygulama ayrı bir veritabanı dosyası (`akilli-not-test.db`) açar; komut her çalıştığında boşalır, uygulama kapatılıp açılınca korunur. Yalnız geliştirme paketinde çalışır (`__DEV__`). Bu modda bulut eşitlemesi hiç çalışmaz. Sınırlar: giriş oturumu iki modda ortaktır; gerçek notların yerel hatırlatmaları test sırasında iptal olur, normal açılışta yeniden kurulur; giriş yapılıysa AI isteği gerçek kotadan düşer.

## ADR-031 — Android geri bildirimi düzeltmeleri (25.12.2026)
Durum: Kabul edildi (25.12.2026, kullanıcı onayıyla).
- Bağlam: İlk gerçek Android telefonda (Samsung, üç tuşlu gezinme) test kullanıcısı yazdığı metni kaybetti, uzun metinde anlamsız hata gördü, bekleyen notunu aramada bulamadı ve ekran altının sistem tuşlarının arkasında kaldığını bildirdi.
- Karar:
  - **Taslak:** Android'in arka plandaki uygulamayı kapatması engellenemez; metin `app_settings.capture_draft`'a yazılır (500 ms ara ve arka plana geçiş). Giriş kaydı ve taslağın silinmesi tek transaction'dır. Eşitlenmez, dışa aktarılmaz.
  - **Uzun metin:** Sunucu sınırı (4.000 karakter) değişmedi; aşan metin hiç gönderilmez. Neden veritabanına yazılmaz (`last_error` CHECK'i değişmesin, migration gerekmesin), metnin uzunluğundan türetilir; eski kartlar da doğru nedeni gösterir.
  - **«Geri al»:** Not hemen silinir, içeriği yalnız bellekte tutulur ve yeni kimlikle geri yazılır. Alternatif olan aynı kimlikle geri yazma, eşitlemede «silme kazanır» kuralına (ADR-021) takılırdı; silmeyi geciktirme ise uygulama kapanınca silinmemiş not bırakırdı. Kalıcı çöp kutusu BL-29'da.
  - **Android altı:** Alt boşluk kök yığında tek yerden verilir. `expo-navigation-bar` eklendi (`enforceContrast: false`): sistemin beyaz perdesi yalnız yerel ayarla kalkıyor, tuş rengi de uygulama temasını izlemeli. Yeni derleme gerekir.
  - **Eşitleme:** Girişte kendiliğinden açılmaz, sorulur; notların buluta gitmesi kullanıcının kararıdır.
  - **Ayarlar'da AI adı:** «Yapay zekâ» yazar; Claude ve Anthropic adı onay ekranında ve gizlilik politikasında kalır. Simülasyon etiketi değişmedi (ADR-014).
  - Kullanıcıya görünen metinlerde « » yerine “ ” kullanılır.
- Sonuç: Sunucu ve şema değişmedi. Bilinen sınır: tek girişten en çok 20 not çıkar; daha çok madde içeren kısa listelerde sonuç ölçülmedi.

## ADR-032 — «Gelen Kutusu» yerine «Kategorisiz» (25.12.2026)
Durum: Kabul edildi (25.12.2026, kullanıcı kararı).
- Bağlam: Test kullanıcısı «Gelen Kutusu»nu başkasının paylaştığı notlar sandı.
- Alternatifler: Ayrılmamış (işlenmemiş girişle karışır), Diğer (önemsiz durur), Düzenlenecekler (iş yükler), Notlar (sekmenin adı).
- Karar: Kullanıcıya görünen ad «Kategorisiz». Kimlik (`inbox`), bağlantı ve ayar anahtarları değişmez; kod yorumlarında ve belgelerde iç ad «Gelen Kutusu» kalır. Migration 10 kayıtlı adı günceller; aynı adlı kullanıcı kategorisi «Kategorisiz 2» olur, notları kalır. Eşitlemede eski sürümden bu adla gelen kategori sistem bölümüyle birleştirilmez.
- Sonuç: Sunucu değişmedi. Hızlı eylem ve widget metni yeni derlemeyle görünür.

## ADR-033 — CSV, öne çıkarma ve çöp kutusu (25.12.2026)
Durum: Kabul edildi (25.12.2026, kullanıcı isteğiyle).
- **CSV:** Ayırıcı noktalı virgül ve UTF-8 BOM; Türkçe Excel'de çift tıklayınca doğru açılması için. Formül karakteriyle başlayan hücreye tek tırnak eklenir (formül enjeksiyonu). Yeni bağımlılık yok; JSON yedek olarak kalır.
- **Öne çıkarma:** `notes.pinned_at`. Eşitlemede isteğe bağlı alan (`pinnedAt`); alanı bilmeyen eski sürümün kaydı yereldekini silmez (`remindAt` ile aynı ilke). `updated_at` değişmez.
- **Çöp kutusu:** Silinen not ayrı yerel tabloya (`trashed_notes`) taşınır, 30 gün sonra açılışta temizlenir.
  - Reddedilen: `notes`'a «silindi» işareti koyup eşitlemek. Eski sürüm bu işareti bilmediği için silinen notu yeniden gösterirdi; ayrıca her liste, arama ve hatırlatma sorgusunun süzmesi gerekirdi.
  - Bedeli: not yalnız silindiği telefondan geri getirilebilir. Geri gelen not yeni kimlik alır (ADR-031); «Geri al» da artık çöp kutusundan okur, uygulama kapansa da not kaybolmaz.
- Sonuç: Migration 11. Sunucu değişmedi. Gizlilik metni güncellendi. ADR-031'deki «içeriği yalnız bellekte tutulur» kuralının yerini bu karar aldı.

## Açık kararlar
| Konu | Karar zamanı |
|---|---|
| Domain Model (tablolar/alanlar) | P1 minimal şeması ve P2 migration 2 kabul edildi (ARCHITECTURE §5); P3 alanları ilgili pakette; P4 öncesi gizlilik kontrolü |
| ~~Kimlik servisi seçimi~~ | Kapandı: ADR-016 (sabah onayı bekliyor) |
| ~~Router/uygulama şablonu, minimum UI yapılandırması~~ | Kapandı: ADR-012 |
| Test araçları, veri deposu ve bağımlılıklar | P1: expo-sqlite, expo-crypto, jest-expo kabul edildi (ADR-008); diğerleri ilgili pakette |
| AI çıkış kontratı, doğruluk seti | Kontrat ve sunucu doğrulaması kabul edildi (ADR-014, ADR-016); gerçek AI doğruluk seti kredi açılınca ölçülür (P4 kontrollü test) |
| AI sağlayıcı/model, backend platformu, erişim ve maliyet | Kapandı: ADR-016 (sabah onayı bekliyor). Model ve bütçe kullanıcı kararı: varsayılan Opus 5.5, ucuz seçenek Haiku 5.5 |
| ~~Arka plan yürütme, timeout süreleri, deneme aralıkları~~ | Kapandı: yalnız uygulama açıkken (ADR-014); deneme/timeout ADR-015 |
| ~~Açık kayıt, kullanıcı izolasyonu ve senkronizasyon~~ | Kapandı: ADR-020, ADR-021 (kayıt varsayılan kapalı; açmak kullanıcı kararı) |
| Dağıtım, build ve App Store/Google Play | Yapılandırma kapandı (ADR-025); mağaza hesapları, ücret ve yayın tarihi proje sahibinin kararı |
