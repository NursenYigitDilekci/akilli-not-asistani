# Akıllı Not Asistanı

Aklına geleni tek bir kutuya yaz; uygulama düşünceleri ayırır, kategorilere dağıtır, yapılacakları tarihleriyle görev listesine taşır. Yerel öncelikli (local-first) bir React Native / Expo mobil uygulaması.

*[English summary below](#english-summary)* · *[Ekran görüntüleri / Screenshots](#ekran-görüntüleri)*

---

## Ne yapıyor?
- **Tek kutudan yakalama:** «Süt al, Cuma Zehra'ya mail at, yarın faturayı öde» yazıp kaydetmek yeterli. Metin ayrı notlara bölünür, her biri uygun kategoriye gider; uymayanlar **Kategorisiz** bölümüne düşer.
- **Görev ve tarih:** AI bir notun görev olup olmadığını ve tarihini önerir, kullanıcı tek dokunuşla düzeltir. Yapılacaklar sekmesi görevleri **Gecikti / Bugün / Yakında / Tarihsiz** olarak gruplar; bugünküler Yaz sekmesinde de açılır.
- **Hatırlatma:** Tek bir göreve istenen gün ve saatte hatırlatma kurulur; kategorisiz notlar ve günlük görev özeti için gün/saat seçilir. Bildirimler yereldir ve not metni içermez.
- **Kullanıcı kontrolde:** AI kategori oluşturmaz, yalnız önerir. Kullanıcının elle yaptığı değişikliği arka plan işlemi ezmez; silinen kayıt geri gelmez. Not düzenlemeleri kendiliğinden kaydedilir, tamamlanan görev «Geri al» ile geri alınır; silinen not 30 gün çöp kutusunda durur; kaydedilmemiş metin taslak olarak saklanır.
- **Sakin arayüz:** Üç sekme (Yaz / Yapılacaklar / Notlar), ekran başına tek iş, sade satırlar, koyu tema. Dikkat dağınıklığı yaşayan kullanıcılar düşünülerek tasarlandı.
- **İlk kullanım:** Yeni kullanıcıyı kısa bir «Başlarken» kartı ve tek seferlik ipuçları yönlendirir; uzun tanıtım ekranı yoktur.
- **Diğer:** Arama, not öne çıkarma, eski bir notu yeniden gösterme, CSV (Excel) ve JSON dışa aktarma, sesle yazma, `akillinot://yaz` bağlantısı, hızlı eylemler ve Android widget'ı, isteğe bağlı bulut eşitleme.

## Ekran görüntüleri
<table>
  <tr>
    <th>Yaz: tek kutu</th>
    <th>Bugün listesi</th>
    <th>Yapılacaklar</th>
    <th>AI kategori önerisi</th>
  </tr>
  <tr>
    <td><img src="docs/images/yaz.png" alt="Yaz sekmesi: üç düşünce tek kutuya yazılmış" width="200"></td>
    <td><img src="docs/images/bugun-listesi.png" alt="Yaz sekmesi: geciken ve bugünkü görevler yerinde açılmış" width="200"></td>
    <td><img src="docs/images/yapilacaklar.png" alt="Yapılacaklar sekmesi: görevler Gecikti, Bugün ve Yakında olarak gruplu" width="200"></td>
    <td><img src="docs/images/ai-onerisi.png" alt="Kategorisiz notlar: AI yeni kategoriler öneriyor, karar kullanıcıda" width="200"></td>
  </tr>
  <tr>
    <th>Kategoriler</th>
    <th>Son notlar</th>
    <th>Not ekranı</th>
    <th>Görev hatırlatması</th>
  </tr>
  <tr>
    <td><img src="docs/images/kategoriler.png" alt="Notlar sekmesi: kategoriler ve not sayıları" width="200"></td>
    <td><img src="docs/images/son-notlar.png" alt="Notlar sekmesi: son notlar kategoriye göre gruplu" width="200"></td>
    <td><img src="docs/images/not-ekrani.png" alt="Not ekranı: Tür, Tarih, Hatırlatma ve Kategori satırları, açık tema" width="200"></td>
    <td><img src="docs/images/hatirlatma.png" alt="Hatırlatma paneli: hazır saatler ve gün/saat seçimi" width="200"></td>
  </tr>
</table>

*iPhone'da, koyu ve açık temada alındı; notlar örnektir.*

## Mimari özeti
```
Telefon (Expo / React Native)                        Supabase
┌─────────────────────────────────┐         ┌──────────────────────────────┐
│ UI  ─ ekranlar, sekmeler          │  HTTPS  │ Edge Function: process-note   │
│ Domain ─ saf iş kuralları         │ ──────▶ │  • giriş doğrulama, kota      │──▶ Claude API
│ Data ─ SQLite (kalıcı, yerel)     │  (onay  │  • AI yanıtını doğrular       │   (anahtar yalnız
│ Processing ─ kuyruk, tekrar deneme│  sonrası)│ Postgres: sync_records (RLS) │    sunucuda)
│ Sync ─ outbox, LWW, tombstone     │ ◀─────▶ │  ai_quota, delete-account     │
└─────────────────────────────────┘         └──────────────────────────────┘
```
- **Local-first:** Notlar önce cihazdaki SQLite'a yazılır; ağ yokken de uygulama çalışır, işlenemeyen giriş kaybolmaz ve tekrar denenir (mükerrer not oluşmaz).
- **Güvenlik:** AI anahtarı uygulamada yoktur; yalnız sunucu ortamında durur. AI'ya veri gönderimi açık kullanıcı onayı ister. Sunucu, AI çıktısını güvenilmeyen girdi olarak doğrular. Eşitleme tablosunda satır düzeyi güvenlik (RLS) her kullanıcıyı kendi verisiyle sınırlar.
- **Eşitleme:** İsteğe bağlı; son yazan kazanır (LWW), silme kazanır, aynı adlı kategoriler birleşir.
- **Dürüstlük:** Sunucu yapılandırılmamışsa yerel kural tabanlı simülasyon çalışır ve ekranda açıkça «Simülasyon» yazar; gerçek AI gibi sunulmaz.

## Teknolojiler
React Native · Expo SDK 58 · TypeScript · expo-router · expo-sqlite · Supabase (Auth, Edge Functions / Deno, Postgres + RLS) · Anthropic Claude API · Jest + React Native Testing Library · PGlite (sunucu SQL testleri)

## Kalite
- **464 otomatik test** (Jest): domain kuralları, veri katmanı (gerçek SQLite), işleme kuyruğu, eşitleme motoru, kimlik doğrulama, ekran render testleri.
- **Sunucu SQL testleri** (`npm run test:db`): RLS izolasyonu, LWW, silme, kota — bellek içi Postgres'te.
- TypeScript strict, ESLint temiz. Ana akışlar fiziksel iPhone'da ve Android emülatöründe elle doğrulandı.

## Süreç ve dokümanlar
Proje, kod yazılmadan önce ürün ve mimari kararlarıyla başladı; her karar yazılı ve izlenebilir:
- [`docs/PRD.md`](docs/PRD.md) — ürün gereksinimleri, davranış kuralları, kabul kriterleri
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — sistem sınırları, veri akışı, güvenlik
- [`docs/ADR.md`](docs/ADR.md) — 33 mimari karar kaydı (neden, alternatifler, sonuç)
- [`docs/IMPLEMENTATION_PLAN.md`](docs/IMPLEMENTATION_PLAN.md) — iş paketleri ve durumları
- [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) — test senaryoları ve sonuç kaydı
- [`docs/BACKLOG.md`](docs/BACKLOG.md) — ertelenen ve önerilen özellikler
- [`docs/P4_KURULUM.md`](docs/P4_KURULUM.md), [`docs/DAGITIM_VE_HESAPLAR.md`](docs/DAGITIM_VE_HESAPLAR.md) — sunucu kurulumu ve dağıtım

Geliştirme, AI kodlama asistanı (Claude Code) ile birlikte yapıldı: ürün kapsamı, mimari kararlar, öncelikler ve cihaz testleri proje sahibine aittir; commit'lerde AI katkısı açıkça belirtilmiştir.

## Çalıştırma
Gereksinimler: Node.js LTS, npm, telefonda **Expo Go** (SDK 58) ve ücretsiz bir Expo hesabı.
```powershell
npm install
npm start          # Expo Go modu; QR kodu telefonla okutun
npm run start:bos  # aynısı, boş bir test veritabanıyla (ilk kullanımı denemek için)
```
Sunucu olmadan uygulama yerel simülasyonla çalışır. Gerçek AI ve eşitleme için `.env.example` → `.env.local` (Supabase adresi ve anon anahtarı) ve [`docs/P4_KURULUM.md`](docs/P4_KURULUM.md). Ses, widget ve hızlı eylemler geliştirme derlemesi ister (`npm run start:dev`, ayrıntı `docs/DAGITIM_VE_HESAPLAR.md`).

```powershell
npm run typecheck
npm run lint
npm test
npm run test:db
```

## Klasör yapısı
```
src/app/            Rotalar (expo-router): (tabs)/ Yaz · Yapılacaklar · Notlar; not, kategori, arama, ayarlar
src/screens/        Ekranlar
src/components/     Tekrar kullanılan UI parçaları
src/domain/         UI'dan bağımsız iş kuralları (saf fonksiyonlar)
src/data/           SQLite adaptörü, şema/migration, repository'ler
src/processing/     İşlemci sözleşmesi, yerel simülasyon, uzak işlemci, kuyruk
src/auth/           Supabase Auth istemcisi (parola, PKCE, Google, Apple)
src/sync/           Bulut eşitleme motoru
src/voice/, src/shortcuts/, src/widget/, src/notifications/
supabase/functions/ Edge Function'lar (process-note, delete-account) ve ortak sözleşme
supabase/migrations/ Postgres şeması ve RLS; testleri supabase/dbtests/
docs/               Ürün, mimari, karar ve test dokümanları
```

## Bilinen sınırlar
- İşleme ve eşitleme yalnız uygulama açıkken çalışır.
- Android'de hatırlatmanın tam dakikasında gelmesi için telefonun «Alarmlar ve hatırlatıcılar» izni gerekir; izin yoksa bildirim gecikebilir.
- Tekrarlayan görev ve uzak (push) bildirim yok.
- iOS widget'ı yok (iPhone'da Kestirmeler ile `akillinot://yaz` bağlantısı kullanılır).
- Mağaza yayını yapılmadı; yapılandırma hazır, hesaplar proje sahibinde.

---

## English summary
**Akıllı Not Asistanı** ("Smart Note Assistant") is a local-first React Native / Expo app. You type everything on your mind into one box; the app splits it into separate notes, assigns each to your existing categories (unmatched ones stay under *Uncategorized*) and turns to-dos into dated tasks grouped as *Overdue / Today / Upcoming / No date*.

- **Local-first:** notes are stored in on-device SQLite; failed processing is retried without duplicates.
- **Secure AI:** the Claude API key lives only on the server (Supabase Edge Function); sending data to AI requires explicit consent; AI output is validated as untrusted input; AI only *suggests* categories.
- **Reminders:** a local notification for a single task at any day and time, plus configurable uncategorized-note and daily task reminders; notifications never contain note text.
- **Forgiving:** note edits save automatically; unsaved text survives app restarts; completing a task can be undone; deleted notes stay in a trash bin for 30 days.
- **Pin and export:** pin notes to the home screen; export to CSV (Excel) or JSON.
- **Getting started:** a short checklist card and one-time hints guide new users; no intro carousel.
- **Optional cloud sync:** last-write-wins, deletes win, per-user isolation with Postgres row-level security.
- **Quality:** 464 Jest tests (domain, real-SQLite data layer, sync engine, auth, screens) plus Postgres tests via PGlite; strict TypeScript, ESLint.
- **Process:** written PRD, architecture doc and 33 ADRs before and during implementation (Turkish).
- **Stack:** React Native, Expo SDK 58, TypeScript, expo-router, expo-sqlite, Supabase (Auth, Edge Functions, Postgres + RLS), Anthropic Claude.

Built with an AI coding assistant (Claude Code); product scope, architecture decisions and device testing by the project owner.

## Lisans
[MIT](LICENSE)
