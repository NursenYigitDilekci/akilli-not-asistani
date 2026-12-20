# Architecture Decision Records (ADR)
Tarih: 20.12.2026 | Versiyon: 1.9 | Durum: Onaylı – geliştirme başlangıcı. Yeni kararlar yeni ADR olarak eklenir; eski kayıt silinmez, güncelleme notu düşülür.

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
- Bağlam: PRD §11'de «ekran tasarımı ve erişilebilirlik» açıktı. Kullanıcı ADHD dostu bir arayüz istedi. Araştırmada (çoğu satıcı blogu, kontrollü çalışma yok) öne çıkanlar: önce yakala sonra düzenle, saniyeler içinde giriş, öngörülebilir davranış, düşük görsel yük, az ayar.
- Karar:
  - Açılışta giriş alanı odaklı, klavye açık; tek büyük «Kaydet».
  - Ana ekranda yalnız gerekli olan görünür: uzun işleme uyarısı küçük durum rozetine iner (dokununca ayrıntı); «Bekleyen» ve «İşlenemedi» yalnız doluyken; kategoriler yatay renkli çipler; kategori yönetimi ayrı `/categories` ekranında. FR-01 korunur.
  - Kategori rengi kimlikten deterministik üretilir (`src/ui/categoryColor.ts`); şema değişmez; Gelen Kutusu nötr gri.
  - Kayıtta sakin geri bildirim: kısa mesaj ve hafif titreşim (`expo-haptics`).
  - Tüm renk, boşluk ve yazı ölçüleri tek dosyada (`src/ui/theme.ts`); UI kütüphanesi veya design system kurulmaz.
- Dürüstlük: simülasyon modunda rozet «Simülasyon» der; mock gerçek AI gibi sunulmaz (ADR-014).
- Yeni bağımlılık: `expo-haptics` (Expo Go'da hazır, SDK 58 sürümü). Titreşim başarısız olursa sessizce yok sayılır.
- Ertelenenler: widget/kısayol (BL-02), eski notu yeniden gösterme (BL-18), arama (BL-19), koyu tema (BL-20). Güncelleme (20.12.2026): BL-18, BL-19, BL-20 ADR-018 ile uygulandı.

## ADR-018 — Kapsam genişlemesi: görev/tarih, arama, eski not, koyu tema (20.12.2026)
- Bağlam: Kullanıcı, P5 ölçümleri sürerken Expo Go'da hemen yapılabilecek backlog maddelerinin (BL-03/04/05, BL-16, BL-18, BL-19, BL-20) peş peşe uygulanmasını istedi; kararlar seçenekli soruyla alındı (hepsi önerilen seçenek).
- Karar:
  - **Tür ve tarih (BL-03/04/05):** AI her not için `kind` (`note`/`task`) ve `dueDate` (`YYYY-MM-DD` veya `null`) döndürür; istemci isteğe cihazın yerel `today` tarihini ekler, sunucu talimatta «Bugün: tarih, gün adı» satırıyla göreli ifadeleri çözdürür. Ortak sözleşme (`noteContract.ts`) bilinmeyen türü `note`, geçersiz tarihi `null` yapar; not düşürülmez. Eski sunucu yanıtı (alanlar yok) not/tarihsiz sayılır → uygulama, sunucu dağıtımından önce de çalışır. Mock: emirle biten parça görev, «bugün/yarın» tarihi (gerçek AI değildir).
  - Kullanıcı türü, tarihi ve tamamlanmayı not ekranında değiştirir; tarih seçici kütüphanesi eklenmez (hazır seçenekler + GG.AA.YYYY). Açık görevler ana ekranda «Yapılacaklar»; «Son notlar» açık görevleri tekrar etmez.
  - **Şema — migration 4:** `notes.kind` (varsayılan `note`, CHECK), `notes.due_date` (GLOB biçim CHECK), `notes.completed_at`; `app_settings(key, value)`. Mevcut notlar «not» olur.
  - **Arama (BL-19):** SQLite `LIKE` Türkçe İ/ı'yı doğru karşılaştırmadığı için notlar okunup uygulamada `toTurkishLowerCase` ile eşleştirilir (tek kullanıcı, yerel veri). FTS gerekmedi.
  - **Eski not (BL-18):** gün anahtarından FNV özetiyle deterministik seçim; ayarlar `app_settings`'te (`resurface_enabled`, `resurface_hidden_on`).
  - **Koyu tema (BL-20):** `theme.ts` iki palet + `useColors`/`useThemedStyles`; `app.json` `userInterfaceStyle: automatic`; kategori renklerinin aynı sıradaki koyu karşılıkları. Ayrı tema ayarı yok.
  - **Doğruluk seti (BL-16):** `scripts/aiEval/` — 15 sentetik giriş; betik Edge Function'ı izinli hesapla çağırır (anahtar istemcide yok), `--onayla` olmadan istek atmaz; her çalıştırma ücretlidir.
- Sonuç: Yeni bağımlılık yok. Sunucu fonksiyonu yeniden dağıtılana kadar gerçek AI tür/tarih önermez (her şey not gelir); elle düzeltme çalışır. CLAUDE.md'deki «görev/tamamlanma, tarihler kapsam dışı» kuralı kullanıcı isteğiyle güncellendi; bildirim, saat ve tekrarlayan görev hâlâ kapsam dışı.
- Ertelenenler: tarih hatırlatma bildirimi (BL-06 ile birlikte), tarih seçici bileşeni, tema elle seçimi.

## ADR-019 — AI kategori önerisi, düzeltme örnekleri, Gelen Kutusu hatırlatması, ekran testleri (20.12.2026)
- Bağlam: Kullanıcı backlog'da Expo Go ile hemen yapılabilen maddelerin sırayla yapılmasını istedi (BL-07, BL-08, BL-06, BL-17). Development build, hesap veya ücret gerektirenler (BL-01, 02, 12, 15) ve çok kullanıcı/senkron (BL-09, 10, 11, 13) bekletildi. BL-14 (kalıcı hız sınırı) çok kullanıcıdan önce gereken bir sunucu veritabanı değişikliği olduğu için bu turda yapılmadı.
- Karar:
  - **Kategori önerisi (BL-07):** Sözleşme notu `suggestedCategory` (string | null) taşır; doğrulayıcı yalnız `categoryId` boşsa ve ad 1–40 karakter, tek satırsa tutar. Öneri `notes.suggested_category`'de saklanır; Gelen Kutusu'nda aynı adlı (D-06) öneriler gruplanır. Kabul tek transaction: kategori yoksa oluşturulur, varsa kullanılır; yalnız kullanıcının gördüğü ve hâlâ Gelen Kutusu'ndaki notlar taşınır. ADR-014'teki «AI yeni kategori oluşturmaz» kuralı korunur: oluşturan kullanıcıdır.
  - **Düzeltme örnekleri (BL-08):** `moveNote` ve öneri kabulü `notes.category_corrected_at`'i doldurur. İstek isteğe bağlı `examples` (en fazla 10, metin ≤ 300) taşır; sunucu silinmiş kategoriye ait örneği atlar, bozuk örnekte 400 döner. Claude'a `<duzeltmeler>` veri bölümünde gider (talimat enjeksiyonu kuralı kapsar). Ayrı tablo yok: not silinirse örnek de kalmaz. Mock aynı metni örnekteki kategoriye koyar.
  - **Şema — migration 5:** `notes.suggested_category` (boş olmayan CHECK), `notes.category_corrected_at`, kısmi indeks.
  - **Hatırlatma (BL-06):** `expo-notifications` (SDK 58 uyumlu) ile yalnız yerel bildirim; push yok, sunucu yok. Tek kimlikli takvim (`inbox-reminder`) her senkronda önce silinir, sonra gerekirse kurulur. Uygulama kapalıyken kod çalışmadığından senkron açılışta, arka plana geçişte ve ayar değişince yapılır (Gelen Kutusu yalnız uygulama açıkken değişir). Ayarlar `app_settings`'te. Expo Go Android'de özel kanal oluşturma yerel hata verdiği için (emülatörde görüldü) kanal oluşturulamazsa varsayılan kanal kullanılır.
  - **Ekran testleri (BL-17):** `@testing-library/react-native` 14 ve `test-renderer` (yalnız geliştirme bağımlılığı). Bileşenler gerçek Node SQLite ile test edilir; gezinme ve kimlik üretimi sahtedir. RNTL 14'te `render`/`fireEvent` asenkrondur.
- Sonuç: Sunucu fonksiyonu yeniden dağıtılana kadar AI öneri yapmaz ve örnekleri yok sayar (eski sunucu fazladan alanları atar); uygulama çalışmaya devam eder. Gizlilik: düzeltme örnekleri, zaten aynı servise gönderilmiş not metinleridir; yine de istek başına gönderilen metin artar.
- Ertelenenler: bildirime soğuk açılışta dokunmanın Gelen Kutusu'nu açması (yalnız uygulama çalışırken dinleniyor), öneriyi not ekranında gösterme, BL-14.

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
| Açık kayıt, kullanıcı izolasyonu ve senkronizasyon | Sonraki faz, genel erişim öncesi |
| Dağıtım, build ve App Store/Google Play | Sonraki faz |
