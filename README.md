# Akıllı Not Asistanı

Local-first, metin tabanlı not uygulaması (React Native + TypeScript + Expo). Ürün ve teknik kararlar `docs/` altındadır; güncel iş paketi için `docs/IMPLEMENTATION_PLAN.md`'ye bakın.

**Durum (21.12.2026):** MVP (P0–P5) iPhone ve Android'de doğrulandı; P6–P8 ile backlog'un tamamı kodlandı (hesap/kayıt, AI veri onayı, kalıcı kota, Google/Apple girişi, isteğe bağlı bulut eşitleme, sesle yazma, kısayollar ve Android widget, görev hatırlatması, dışa aktarma, dağıtım yapılandırması). Yeni özelliklerin cihaz testi ve sunucu/hesap kurulumları bekliyor: `docs/SABAH_RAPORU_21-12.md` ve `docs/CIHAZ_TEST_REHBERI.md`. İşleme: sunucu yapılandırılmamışsa **yerel kural tabanlı simülasyon (gerçek AI değil)**; yapılandırılmışsa giriş + onayla **güvenli sunucu** (Supabase Edge Function → Claude). AI anahtarı uygulamada yoktur.

## Gereksinimler
- Node.js LTS (geliştirmede 24.13 ile doğrulandı), npm
- Telefonda **Expo Go** uygulaması (App Store / Google Play). Proje Expo SDK 58 kullanır; Expo Go'nun SDK 58'i desteklediğinden emin olun.
- Ücretsiz bir **Expo hesabı**. Expo Go projeyi ancak bilgisayardaki Expo CLI ve telefondaki Expo Go aynı hesapla giriş yapmışsa açar. Bu yalnız geliştirme aracı içindir; uygulamanın kendi girişiyle ilgisi yoktur.

## Kurulum ve çalıştırma
```powershell
npm install
npm start
```
`npm start` Expo geliştirme sunucusunu **Expo Go modunda** açar (`expo start --go`; `expo-dev-client` kurulu olduğu için gerekli) ve terminalde bir QR kodu gösterir. Geliştirme derlemesi için `npm run start:dev`. Bağımlılık veya giriş noktası değiştiyse (ör. expo-router geçişi) önbelleği temizleyerek başlatın: `npx expo start --clear`.

### iPhone'da önizleme (Expo Go)
1. Bilgisayarda bir kez `npx expo login` ile giriş yapın (`npx expo whoami` ile kontrol edin). iPhone'da Expo Go → profil simgesi → **aynı hesapla** giriş yapın. Aksi halde «You need to be signed in to Expo Go and Expo CLI» hatası alınır.
2. iPhone ile bilgisayar **aynı Wi-Fi ağında** olmalı.
3. iPhone Kamera uygulamasıyla terminaldeki QR kodu okutun; Expo Go'da açılır.
4. Bağlanamıyorsa: Windows Güvenlik Duvarı'nda Node.js'e özel ağ izni verin veya `npx expo start --tunnel` deneyin (tünel ek paket kurmak isteyebilir).

### Android
Expo Go ile aynı QR kodu okutun veya emülatör açıkken terminalde `a` tuşuna basın.

### Geliştirme derlemesi (ses, widget, hızlı eylemler, Apple girişi)
Bu özellikler Expo Go'da yoktur (uygulama çökmez; ilgili düğme gizlenir veya ipucu gösterilir). Derleme için EAS: `npx eas-cli build --profile development --platform android` (ücretsiz Expo hesabı) — iOS için ücretli Apple Developer hesabı gerekir. Ayrıntı: `docs/DAGITIM_VE_HESAPLAR.md`.

### Sunucu ve gerçek AI (isteğe bağlı)
`.env.example` → `.env.local` kopyalayıp Supabase adresini ve anon anahtarını girin; ayrıntılı adımlar `docs/P4_KURULUM.md`. Değerler boşsa uygulama yerel simülasyonla çalışır.

## Kontroller
```powershell
npm run typecheck   # TypeScript (tsc --noEmit)
npm run lint        # ESLint (eslint-config-expo)
npm test            # Jest (jest-expo)
npm run test:db     # Sunucu SQL'i (RLS, eşitleme, kota) bellek içi Postgres'te (PGlite)
npx expo-doctor     # bağımlılık/SDK uyumu
```
Veri katmanı testleri, cihazdaki expo-sqlite yerine Node'un yerleşik `node:sqlite` modülüyle aynı SQL'i çalıştırır (`src/data/testing/`). Testlerdeki «ExperimentalWarning: SQLite» uyarısı Node'dan gelir ve beklenen bir durumdur.

## Klasör yapısı
```
index.ts                Giriş: expo-router + (yalnız Android derlemesinde) widget işleyicisi
src/app/                Rota dosyaları (expo-router): index, category/[id], note/[id], account, settings, consent, privacy, search, auth-callback, yaz
src/screens/            Ekranlar
src/components/         Küçük, tekrar kullanılan UI parçaları
src/domain/             UI'dan bağımsız iş kuralları
src/data/               Veritabanı arayüzü, expo-sqlite adaptörü, şema/migration, repository'ler
src/hooks/              Ekranların veri okuma hook'u (useLocalQuery)
src/processing/         İşlemci sözleşmesi, mock ve uzak işlemci, işleme kuyruğu (ADR-014/015/016)
src/auth/               Supabase Auth istemcisi (parola, kayıt, PKCE, Google, Apple), güvenli oturum deposu
src/sync/               Bulut eşitleme motoru, uzak istemci, SyncProvider (ADR-021)
src/voice/              Sesle yazma (ADR-022)
src/shortcuts/, src/widget/  Bağlantı, hızlı eylemler, Android widget (ADR-023)
src/notifications/      Yerel hatırlatmalar (Gelen Kutusu, görev tarihi)
supabase/functions/     Edge Function'lar: process-note, delete-account; ortak kod _shared/
supabase/migrations/    Postgres: ai_quota, sync_records (RLS); testleri supabase/dbtests/
docs/                   PRD, mimari, ADR, plan, test planı, backlog
```

## Bilinen sınırlar
- Yerel simülasyon gerçek AI değildir: virgül/noktalı virgül/satır sonu/cümle sonundan böler, küçük bir sözlükle Market/İş/Ev kategorilerini bulur (ADR-014). Test işaretleri: `#bilinmeyen`, `#bozuk`, `#hata`, `#yavas`.
- Sunucu simülasyonu (`AI_ENGINE=mock`) da gerçek AI değildir; ekranda «sunucu simülasyonu» yazar.
- Gerçek AI için Anthropic kredisi gerekir (ücretli; kullanıcı kararı).
- İşleme ve eşitleme yalnız uygulama açıkken yapılır.
- Ses, widget, hızlı eylemler ve Apple girişi yalnız geliştirme/mağaza derlemesinde; iOS widget'ı yok.
- Web hedefi kurulu değil (gerekli paketler eklenmedi).
