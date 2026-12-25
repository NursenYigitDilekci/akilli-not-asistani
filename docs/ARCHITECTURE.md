# System Architecture — Akıllı Not Asistanı
Versiyon: 2.7 | Tarih: 25.12.2026 | Durum: Onaylı – geliştirme başlangıcı (üst seviye). Ayrıntılı Domain Model P1 öncesi eklenecek.

## 1. Mimari hedef
Local-first mobil uygulama: kullanıcı metni önce cihazında kalıcı olarak saklar. Yapay zekânın çalışma süresi ve ağ durumu not alma işlemini engellemez. İlk aşama basit ve kullanılır; ileride güvenli gerçek AI, ses ve çok kullanıcılı kullanım eklenebilir.

## 2. Bileşenler ve teknoloji
| Bileşen | Durum / teknoloji |
|---|---|
| Mobil client | Onaylı: React Native + TypeScript + Expo. İlk fiziksel test iPhone; MVP kabulü iPhone ve Android'de (ADR-011). |
| Yerel kalıcı veri | Onaylı: cihazda saklama. Önerilen aday: Expo SQLite (expo-sqlite). P1 öncesinde SDK uyumunu doğrula ve kısa karar kaydı ekle. |
| Note processing | Asenkron işleme; aynı sözleşmeyi kullanan yerel mock (ADR-014) ve HTTP uzak işlemci (ADR-016). Backend yapılandırılmışsa uzak işlemci kullanılır. |
| Backend | Supabase Edge Function `process-note` (Deno/TypeScript), ADR-016. AI anahtarı yalnız sunucu «secrets»ta. |
| Kimlik (auth) | Supabase Auth, e-posta + parola (ADR-016 güncellemesi); kayıt kapalı + izinli e-posta listesi (ADR-009, ADR-016). Oturum `expo-secure-store`'da. |
| AI sağlayıcısı | Anthropic Claude, yapılandırılmış çıktı (ADR-016). Kredi açılana kadar sunucu ücretsiz simülasyon modunda (`AI_ENGINE=mock`). |
| Hesap ve erişim (2.0) | Kayıt, doğrulama, sıfırlama, şifre değiştirme, Google (PKCE), Apple (id_token + nonce), hesap silme (`delete-account` fonksiyonu). Sunucu erişim modu `allowlist` (varsayılan) / `open` (ADR-020). |
| Kota (2.0) | `public.ai_quota` + `consume_ai_quota` (yalnız servis rolü); `QUOTA_STORE=db` ile kalıcı (ADR-020). |
| Eşitleme (2.0) | Yerelde migration 6 tetikleyicileri → `sync_outbox`/`sync_tombstones`; sunucuda `public.sync_records` (RLS) + `sync_push`. `src/sync/` motor ve `SyncProvider` (ADR-021). |
| Ses, kısayol, widget (2.0) | `expo-speech-recognition` (isteğe bağlı yerel modül), `akillinot://yaz`, `expo-quick-actions`, `react-native-android-widget` (ADR-022, ADR-023). Geliştirme derlemesi gerekir. |
| Bildirimler | Yalnız yerel: Gelen Kutusu (ADR-019) ve görev tarihi özeti (ADR-024). |

## 3. Sistem sınırı

```mermaid
flowchart LR
    U["Kullanıcı"] --> APP["Mobil uygulama (React Native + Expo)"]
    APP <--> LOCAL["Yerel veri deposu"]
    APP --> WORK["Not işleme adaptörü"]
    WORK --> MOCK["Mock işlemci (prototip)"]
    WORK -. "HTTPS + oturum belirteci" .-> BACK["Supabase Edge Function process-note"]
    BACK <--> AI["Anthropic Claude (veya sunucu simülasyonu)"]
    APP -. "E-posta + parola ile giriş" .-> AUTH["Supabase Auth"]
    BACK -. "Belirteç doğrulama + izinli e-posta" .-> AUTH
    BACK <--> QUOTA["Postgres: ai_quota (yalnız servis rolü)"]
    APP -. "İsteğe bağlı eşitleme (RLS)" .-> SYNC["Postgres: sync_records + sync_push"]
    DEL["Edge Function delete-account"] --> AUTH
    APP -. "Hesap silme" .-> DEL
    SHORT["Hızlı eylem / widget / akillinot://yaz"] --> APP
```

Mock ve uzak işlemci alternatif çalışma yollarıdır; seçim derleme anındaki `EXPO_PUBLIC_SUPABASE_*` değerlerine göre yapılır. Uygulamanın temel verisi cihazda saklanır. Backend'in ilk amacı sağlayıcı çağrısını güvenli gerçekleştirmektir; çok kullanıcılı bulut veritabanı tasarımı bu aşamada yapılmaz.

## 4. İşlem akışı
- Telefon, boş olmayan ham metne benzersiz bir giriş kimliği verir ve yerel kayıt başarısını doğrular.
- Başarılı yerel işlemden sonra giriş alanını temizler; bekleyen işlem görünür. Kullanıcı yeni metin girebilir.
- İşleme katmanı mevcut kategorileri ve gerekli ham metni alır. İnternet yoksa gerçek sağlayıcı çağrısı bekler. Mock çevrimdışı çalışabilir ve ağ/hata senaryoları kontrolle simüle edilebilir.
- İşlemci, bağımsız notları ve uygun mevcut kategori kimliğini (veya belirsiz) döndürür.
- Sonuç doğrulanır; mevcut geçerli kategoriye eşlenebilenler ilgili kategoriye, geçersiz/bilinmeyen kategori kimlikliler ve belirsizler Gelen Kutusu'na kaydedilir. Yapı tamamen bozuksa (ör. geçersiz JSON) giriş «işlenemedi» olur (ADR-010).
- Sonuç uygulanırken kategori silinmişse o not Gelen Kutusu'na yazılır.
- Sonuçların yazımı ve girişin tamamlanmış durumuna alınması atomik işleme tabi olmalı. Çökme veya tekrar deneme aynı girişten birden fazla sonuç kümesi oluşturmamalı.
- Bekleyen giriş düzenlenemez, yalnız silinebilir; silinmiş girişin geç sonucu atılır. Böylece yarış koşulları büyük ölçüde «giriş hâlâ var mı, hâlâ işleniyor mu?» kontrolüne indirgenir. Geç gelen cevaplar kullanıcı kararlarını geçersiz kılamaz.
- Servis hatasında sınırlı otomatik deneme (öneri: 3, artan bekleme); internet yokken deneme hakkı harcanmaz.

### Durumlar (kavramsal)
- Beklemede: yerel kayıt başarılı, işlem henüz başlamamış, bağlantı veya giriş bekleniyor. Kullanıcı yalnız silebilir.
- İşleniyor: sınıflandırma denemesi var, kullanıcı not girmeye devam edebilir. Kullanıcı yalnız silebilir.
- İşlendi: bağımsız notlar kategorilerine veya Gelen Kutusu'na yazıldı; ham metin gizlenir, 30 gün sonra silinir.
- İşlenemedi: otomatik denemeler tükendi; Gelen Kutusu'nda notlardan ayrı bir kart. «Tekrar dene» girişi Beklemede'ye döndürür; «Not olarak kaydet» ham metni tek not olarak Gelen Kutusu'na yazar ve girişi İşlendi yapar.
Bu etiketler veri modeli enum'larının kesinleştiği anlamına gelmez. Prototip için durumların fiziksel temsili P1/P2'de netleştirilir.

## 5. Kavramsal veri gereksinimleri (Domain Model taslağı değil)
- Category: kullanıcının kategorileri; boş veya mükerrer ad yasak (kırpılmış, büyük/küçük harf duyarsız, Türkçe İ/ı doğru karşılaştırma), Gelen Kutusu korumalı sistem alanı.
- Note: kullanıcı tarafından görüntülenebilen, düzenlenebilen ve taşınabilen bağımsız metin.
- NoteInput: ilk ham giriş ve durumu; güvenli tekrar ve sorun ayıklama için. İşlendikten 30 gün sonra silinir; işlenmemiş olanlar süreyle silinmez (ADR-007).
- User: MVP'de yalnız backend erişimi için tek izinli hesap (ADR-009); yerel notlarda sahiplik alanı gerekmez. Çok kullanıcılı mimaride not ve kategori sahipliği.

Önceki görüşmede dört kavram ve ham metnin tutulması kabul edildi; tablolar, alanlar, anahtarlar, ilişkiler, kimlik ve indeks tasarımı final değildir. P1 öncesinde minimal ihtiyaç için şema öner ve PRD'ye karşı kontrol et.

### P1 minimal şeması (kabul edildi, 16.12.2026)
expo-sqlite (ADR-008). Kimlikler cihazda üretilen UUID metinleridir. Zamanlar ISO-8601 metindir.

| Tablo | Alanlar | Kurallar |
|---|---|---|
| `categories` | `id`, `name`, `name_key`, `is_inbox`, `created_at` | `name_key` = kırpılmış ad, Türkçe kurallı küçük harf (D-06); UNIQUE. Gelen Kutusu sabit kimlikle ilk açılışta oluşturulur; yeniden adlandırılamaz/silinemez (AC-13). |
| `notes` | `id`, `text`, `category_id`, `created_at`, `updated_at` | `category_id` her zaman geçerli bir kategori (FK). Kategori silinince notlar aynı transaction'da Gelen Kutusu'na taşınır (AC-11). Son 10 not `updated_at`'e göre. |
| `note_inputs` | `id`, `raw_text`, `status`, `created_at` | Kaydet ile oluşan bekleyen giriş (FR-04). P1'de yalnız `pending`; yalnız silinebilir (D-01). P2/P3 durumları ve alanları migration ile eklenir. |

Kapsam dışı bırakılanlar: işlem zamanı, deneme sayacı, hata bilgisi, 30 günlük temizlik (D-07), notun hangi girişten geldiği. Bunlar P2/P3'te eklenir.

### P2 değişikliği — migration 2 (kabul edildi, 17.12.2026)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `note_inputs` | `status` yalnız `pending` / `processed` (CHECK); yeni `processed_at` | `pending` ⇔ `processed_at IS NULL` (CHECK). SQLite mevcut sütuna CHECK ekleyemediği için tablo yeniden kurulup veriler kopyalanır. İşlenmiş girişin ham metni saklanır ama gösterilmez (D-07); 30 günlük temizlik P3'te `processed_at` ile. |

Eklenmeyenler: notun hangi girişten geldiği (mükerrer önleme durum kontrolüyle sağlanıyor, ADR-014), deneme sayacı, hata bilgisi, «işlenemedi» durumu (P3).

### P3 değişikliği — migration 3 (17.12.2026, ADR-015)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `note_inputs` | `status` ∈ {`pending`, `processed`, `failed`}; yeni `attempt_count`, `next_attempt_at`, `last_error` | `processed` ⇔ `processed_at` dolu; `next_attempt_at` yalnız `pending`'de; `last_error` ∈ {`error`, `timeout`, `malformed`} veya NULL; `attempt_count ≥ 0`. Tablo yeniden kurulup v2 verisi kopyalanır. İşlenmiş girişin ham metni 30 gün sonra açılışta silinir (D-07). |

P4'te yerel şema değişmedi; sunucu tarafında veritabanı tablosu yoktur (notlar cihazda kalır).

### Genişleme — migration 4 (20.12.2026, ADR-018)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `notes` | yeni `kind`, `due_date`, `completed_at`; indeks `(kind, completed_at, due_date)` | `kind` ∈ {`note`, `task`}, varsayılan `note`; `due_date` `YYYY-MM-DD` (yerel gün) veya NULL; `completed_at` yalnız görevde dolu (uygulama kuralı; nota çevrilince silinir). |
| `app_settings` | yeni: `key` (PK), `value` | Küçük cihaz ayarları (`resurface_enabled`, `resurface_hidden_on`). `capture_draft` dışında kullanıcı metni içermez: o, Yaz alanının kaydedilmemiş taslağıdır; eşitlenmez ve dışa aktarılmaz (ADR-031). |

İşleme sözleşmesi: istek `today` (isteğe bağlı) taşır; yanıt notu `kind` ve `dueDate` taşır. Eksik/geçersiz alanlar not/tarihsiz sayılır (geriye uyumlu).

### Genişleme — migration 5 (20.12.2026, ADR-019)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `notes` | yeni `suggested_category`, `category_corrected_at`; kısmi indeks | `suggested_category` yalnız Gelen Kutusu notunda anlamlı, taşınınca silinir; `category_corrected_at` elle taşımada dolar (düzeltme örneği, BL-08). |

İşleme sözleşmesi: istek `examples` (isteğe bağlı, ≤ 10) taşır; yanıt notu `suggestedCategory` taşır. Gelen Kutusu hatırlatması yalnız cihazda (yerel bildirim); sunucuya veri gitmez.

### Genişleme — migration 6 (21.12.2026, ADR-021)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `categories`, `notes` | yeni `modified_at` (mevcut kayıtlar `created_at`/`updated_at` ile dolduruldu) | Her değişiklikte tetikleyici günceller (en az önceki değerin 2 ms ilerisi); eşitlemede «son yazan kazanır» ölçütü. |
| `sync_state` | anahtar/değer | `enabled`, `bound_user`, `cursor`, `last_sync_at`, `last_error`, `applying` (uzak kayıt uygulanırken tetikleyicileri susturur). |
| `sync_outbox` | (tür, kimlik) birincil anahtar, `seq` | Gönderilecek kayıtlar; gönderim sırasında yeniden değişen kayıt `seq` uyuşmadığı için silinmez. |
| `sync_tombstones` | (tür, kimlik), `deleted_at` | Silinen kayıt bir daha uygulanmaz (silme kazanır). |
| Tetikleyiciler | `trg_notes_sync_*`, `trg_categories_sync_*` | Ekleme/güncelleme/silme giden kutusuna yazılır; Gelen Kutusu takip edilmez. |

### Genişleme — migration 7 (22.12.2026, ADR-027)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `categories` | yeni `color_index` (0 ve üzeri; mevcut kategorilere oluşturulma sırasıyla) | Paletteki renk sırası; yeni kategori en az kullanılanı alır. Eşitlenmez; migration sırasında tetikleyiciler susturulur. |

### Genişleme — migration 8 (23.12.2026, ADR-028)
| Tablo | Değişiklik | Kurallar |
|---|---|---|
| `notes` | yeni `remind_at` | Yerel saatle `YYYY-MM-DDTHH:MM` (CHECK) veya NULL; yalnız görevde dolu, nota çevrilince silinir. Eşitlemede `remindAt`; alan yoksa yerel değer korunur. |

Yeni ayar anahtarları: `inbox_reminder_minute`, `inbox_reminder_weekday`, `task_reminder_minute`, `today_panel_open`.

### Genişleme — migration 9 (23.12.2026, ADR-030)
Şema değişmez. Not, giriş veya kullanıcı kategorisi varsa `app_settings`'e `onboarding_done`, `hint_seen_sorted`, `hint_seen_inbox`, `hint_seen_task` yazılır; yeni kurulumda kayıt oluşmaz ve göstergeler görünür.

Sunucu (Postgres): `ai_quota(user_id, bucket, window_start, used)`, `sync_records(user_id, entity, id, data jsonb, modified_at, deleted, server_seq)`; ikisi de `auth.users` silinince cascade.

### Genişleme — migration 10 (25.12.2026, ADR-032)
Şema değişmez. Sistem kategorisinin (`inbox`) adı «Kategorisiz» olur; aynı adlı kullanıcı kategorisi numaralı bir ada geçer.

### Genişleme — migration 11 (25.12.2026, ADR-033)
`notes.pinned_at` (boş veya öne çıkarma zamanı; eşitlenir). Yeni tablo `trashed_notes`: silinen notun alanları ve `trashed_at`; yalnız bu cihazda, eşitlenmez ve dışa aktarılmaz.

## 6. Uygulama içi ayrım (öneri)
- UI: giriş, liste/kategori ekranları, durum ve hata bildirimleri.
- Application/business logic: kaydetme, kategori kuralları, işleme koordinasyonu.
- Data access: yerel kalıcı depo ve şema sürümü; API/DB işlemi UI içine dağılmamalı.
- Processor: `process(input, categories)` benzeri tipli bir sözleşme. Mock ve HTTP implementasyonları aynı sözleşmeyi paylaşır.

Bu fiziksel klasör yapısının bire bir dayatılması değildir. Küçük proje için mevcut Expo şablonuna uygun minimal modüler yapı yeterli.

Mevcut yapı (P0, ADR-012): `App.tsx` kök bileşen; `src/screens/` ekranlar, `src/components/` UI parçaları, `src/domain/` UI'dan bağımsız kurallar. P1 sonunda: `src/app/` yalnız rota dosyaları (expo-router, ADR-013), `src/screens/` ekranlar (Ana, Kategori, Not), `src/components/` UI parçaları, `src/hooks/useLocalQuery` (ekran odaklandığında yerel veriyi yeniden okur), `src/domain/` UI'dan bağımsız kurallar ve tipler, `src/data/` veritabanı arayüzü, expo-sqlite adaptörü, şema/migration ve repository'ler (`noteInput`, `category`, `note`). P2: `src/processing/` — sözleşme (`processor.ts`), yanıt doğrulayıcı (`validateOutput.ts`), mock (`mockProcessor.ts`), koordinatör (`processingQueue.ts`), React bağlamı (`ProcessingProvider.tsx`, kök düzende `DatabaseProvider` içinde) ve ekran mesajı (`outcomeMessage.ts`). Sonucu yazan transaction `src/data/processingRepository.ts`'te (ADR-014). P3: `FailedInputList` bileşeni, deneme/temizlik fonksiyonları `noteInputRepository.ts`'te (ADR-015). P4: `src/auth/` (yapılandırma, Supabase Auth REST istemcisi, güvenli oturum deposu, `AuthProvider`), `src/processing/remoteProcessor.ts`, `src/screens/AccountScreen.tsx` (`/account` rotası). Backend `supabase/functions/`: ortak sözleşme `_shared/noteContract.ts` (uygulama da buradan içe aktarır), `process-note/handler.ts` (platformdan bağımsız çekirdek), `claudeEngine.ts`, `mockEngine.ts`, `index.ts` (Deno giriş noktası, uygulama typecheck'inden hariç), `deno.json` (npm sürümleri). P-UI (ADR-017): `src/ui/theme.ts` (tüm renk, boşluk ve yazı ölçüleri), `src/ui/categoryColor.ts` (kategori kimliğinden sabit renk), `src/components/CategoryChip.tsx`, kategori yönetimi `src/screens/CategoriesScreen.tsx` (`/categories` rotası). Genişleme (ADR-018): tema kancaları `useColors`/`useThemedStyles` (her dosyada `makeStyles(colors)`), `src/screens/SearchScreen.tsx` (`/search`), `src/components/ResurfaceCard.tsx`, `ResurfaceSetting.tsx`, `TaskControls.tsx`; `src/domain/` `search.ts`, `resurface.ts`, `localDate.ts`, `dueDate.ts`; `src/data/settingsRepository.ts`; doğruluk seti `scripts/aiEval/` (`score.ts`, `cases.ts`, `run.mts`; `npm run eval:ai`). ADR-019: `src/data/suggestionRepository.ts`, `src/components/SuggestionList.tsx` (Gelen Kutusu), `src/components/InboxReminderSetting.tsx` (Hesap), `src/domain/inboxReminder.ts`, `src/notifications/` (`inboxReminderSync.ts` saf senkron, `expoReminderApi.ts` expo-notifications adaptörü, `ReminderKeeper.tsx` kök düzende senkron ve dokunma dinleyicisi); render testleri `src/components/__tests__/`. ADR-026: `src/app/(tabs)/` alt sekmeler (`_layout.tsx` rozetli sekme çubuğu, `index.tsx` Yaz → `HomeScreen`, `yapilacaklar.tsx` → `TasksScreen`, `notlar.tsx` → `NotesScreen`); kök yığında `(tabs)` + not/kategori/arama/ayarlar; `src/components/TabHeader.tsx`; `src/domain/taskGroups.ts`; ekran testleri `src/screens/__tests__/`. ADR-028: `src/domain/noteReminder.ts` ve `clockTime.ts`, `src/notifications/noteReminderSync.ts` (yalnız farkı uygular), `src/components/TimeField.tsx`. ADR-029: `src/components/BottomSheet.tsx`, `TodayPanel.tsx`.

## 7. Güvenlik ve gizlilik sınırları
- Mobil client güvenilmeyen ortamdır. Sağlayıcının API anahtarı backend dışında saklanmaz. (P4: bundle taramasında Anthropic anahtarı/izi yok; istemcide yalnız herkese açık Supabase URL ve anon anahtarı.)
- P4 uygulanan kontroller: HTTPS zorunlu (yapılandırma `https://` değilse mock), Bearer belirteç doğrulama, kayıt kapalı + izinli e-posta, gövde ≤ 32 KB, metin ≤ 4000 karakter, kategori ≤ 50, örnek başına 30 istek/dk, sağlayıcı zaman aşımı 25 sn, loglarda metin/e-posta yok, AI çıktısı sunucu ve mobilde doğrulanır. CORS başlığı verilmez (tarayıcıdan kullanım hedeflenmez).
- Gerçek AI bağlantısından önce: HTTPS, istek boyutu/sıklık sınırları, kimlik/erişim kontrolü (hazır kimlik servisi, yeni kayıt kapalı, yalnız izinli hesap; oturum bilgisi cihazda güvenli depoda), yapılandırılmış yanıt doğrulama, timeout, maliyet limiti ve hassas log redaksiyonu planlanır. Genel erişime açık anonim proxy kurulmaz.
- AI yanıtları komut olarak işletilmez. Sadece izinli kategori kimlikleri ve metin alanlarından oluşan doğrulanmış veri olarak ele alınır. Uydurma veya kaynakla ilgisiz çıktıda ham metin korunur.
- Kullanıcıya ait notların üçüncü taraf veri işleme/saklama koşulları gerçek servis seçilmeden önce açıklanır.
- Yerel saklama tek başına şifreleme/üretim gizliliği garantisi değildir; cihaz güvenliği, yedekler, kaldırma, silme politikaları ayrıca değerlendirilir. P1'de doğrulanana kadar sentetik notlarla test.
- Çok kullanıcıya geçişten önce backend kimlik doğrulaması, yetkilendirme, ownership kontrolleri ve izolasyon testleri zorunludur. (2.0) Uygulandı: hız sınırı ve kota kullanıcı kimliğiyle; `sync_records` RLS ile yalnız sahibine açık, istemcinin doğrudan yazma yetkisi yok, yazma `sync_push` (security definer, `auth.uid()` zorunlu) üzerinden; `ai_quota` istemciye kapalı; hesap silinince kayıtlar cascade ile silinir. PGlite testleri: `npm run test:db`.
- (2.0) Veri gönderim onayı olmadan uzak işleme başlamaz (D-21). Sesle yazma mümkünse cihaz üzerinde; değilse kullanıcı onayıyla platform servisi (D-24). Bağlantıyla gelen metin kaydedilmez, yalnız alana eklenir (D-25). Widget ve bildirimler not metni göstermez.
- (2.0) E-posta ve OAuth dönüşleri PKCE ile; doğrulayıcı SecureStore'da. Apple girişinde nonce.

## 8. Teknolojik açık kararlar
(2.0) Yedekleme (eşitleme + dışa aktarma) ve dağıtım yapılandırması kapandı (ADR-021, ADR-024, ADR-025). Kalan: gerçek AI doğruluk seti ve model/bütçe onayı. (AI sağlayıcısı, backend ve kimlik servisi ADR-016 ile seçildi; deneme/zaman aşımı ADR-015.) Bunlar görev sırası geldiğinde değerlendirilir; erken aşamada gereksiz bağımlılık ve ücretli altyapı oluşturulmaz.
