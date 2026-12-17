# Akıllı Not Asistanı

Local-first, metin tabanlı not uygulaması (React Native + TypeScript + Expo). Ürün ve teknik kararlar `docs/` altındadır; güncel iş paketi için `docs/IMPLEMENTATION_PLAN.md`'ye bakın.

**Durum:** P0 ve P1 tamamlandı (iPhone'da doğrulandı); P2, P3 ve P4 kodu tamamlandı, cihaz testleri bekliyor (`docs/SABAH_RAPORU.md`). Kaydet girişi cihazda «bekleyen giriş» olarak saklar; uygulama açıkken giriş bağımsız notlara ayrılır ve mevcut kategorilere (yoksa Gelen Kutusu'na) yazılır. Hata/zaman aşımında 3 kez otomatik denenir, sonra «İşlenemedi» kartı (Tekrar dene / Not olarak kaydet / Sil). İşleme iki yoldan biriyle yapılır: sunucu yapılandırılmamışsa **yerel kural tabanlı simülasyon (gerçek AI değil)**; yapılandırılmışsa e-posta ve parolayla giriş yapılan **güvenli sunucu** (Supabase Edge Function → Claude, ya da kredi açılana kadar sunucu simülasyonu). Notlar cihazda kalır; AI anahtarı uygulamada yoktur.

## Gereksinimler
- Node.js LTS (geliştirmede 24.13 ile doğrulandı), npm
- Telefonda **Expo Go** uygulaması (App Store / Google Play). Proje Expo SDK 58 kullanır; Expo Go'nun SDK 58'i desteklediğinden emin olun.
- Ücretsiz bir **Expo hesabı**. Expo Go projeyi ancak bilgisayardaki Expo CLI ve telefondaki Expo Go aynı hesapla giriş yapmışsa açar. Bu yalnız geliştirme aracı içindir; uygulamanın kendi girişiyle ilgisi yoktur.

## Kurulum ve çalıştırma
```powershell
npm install
npm start
```
`npm start` Expo geliştirme sunucusunu açar ve terminalde bir QR kodu gösterir. Bağımlılık veya giriş noktası değiştiyse (ör. expo-router geçişi) önbelleği temizleyerek başlatın: `npx expo start --clear`.

### iPhone'da önizleme (Expo Go)
1. Bilgisayarda bir kez `npx expo login` ile giriş yapın (`npx expo whoami` ile kontrol edin). iPhone'da Expo Go → profil simgesi → **aynı hesapla** giriş yapın. Aksi halde «You need to be signed in to Expo Go and Expo CLI» hatası alınır.
2. iPhone ile bilgisayar **aynı Wi-Fi ağında** olmalı.
3. iPhone Kamera uygulamasıyla terminaldeki QR kodu okutun; Expo Go'da açılır.
4. Bağlanamıyorsa: Windows Güvenlik Duvarı'nda Node.js'e özel ağ izni verin veya `npx expo start --tunnel` deneyin (tünel ek paket kurmak isteyebilir).

### Android
Expo Go ile aynı QR kodu okutun veya emülatör açıkken terminalde `a` tuşuna basın.

### Sunucu ve gerçek AI (isteğe bağlı)
`.env.example` → `.env.local` kopyalayıp Supabase adresini ve anon anahtarını girin; ayrıntılı adımlar `docs/P4_KURULUM.md`. Değerler boşsa uygulama yerel simülasyonla çalışır.

## Kontroller
```powershell
npm run typecheck   # TypeScript (tsc --noEmit)
npm run lint        # ESLint (eslint-config-expo)
npm test            # Jest (jest-expo)
npx expo-doctor     # bağımlılık/SDK uyumu
```
Veri katmanı testleri, cihazdaki expo-sqlite yerine Node'un yerleşik `node:sqlite` modülüyle aynı SQL'i çalıştırır (`src/data/testing/`). Testlerdeki «ExperimentalWarning: SQLite» uyarısı Node'dan gelir ve beklenen bir durumdur.

## Klasör yapısı
```
src/app/                Rota dosyaları (expo-router): _layout, index, category/[id], note/[id], account
src/screens/            Ekranlar (Home, Category, Note, Account)
src/components/         Küçük, tekrar kullanılan UI parçaları
src/domain/             UI'dan bağımsız iş kuralları
src/data/               Veritabanı arayüzü, expo-sqlite adaptörü, şema/migration, repository'ler
src/hooks/              Ekranların veri okuma hook'u (useLocalQuery)
src/processing/         İşlemci sözleşmesi, mock ve uzak işlemci, işleme kuyruğu (ADR-014/015/016)
src/auth/               Supabase Auth (e-posta + parola) istemcisi, güvenli oturum deposu, AuthProvider
supabase/functions/     Edge Function process-note (Deno) ve ortak sözleşme _shared/noteContract.ts
docs/                   PRD, mimari, ADR, plan, test planı, backlog
```

## Bilinen sınırlar
- Yerel simülasyon gerçek AI değildir: virgül/noktalı virgül/satır sonu/cümle sonundan böler, küçük bir sözlükle Market/İş/Ev kategorilerini bulur (ADR-014). Test işaretleri: `#bilinmeyen`, `#bozuk`, `#hata`, `#yavas`.
- Sunucu simülasyonu (`AI_ENGINE=mock`) da gerçek AI değildir; ekranda «sunucu simülasyonu» yazar.
- Gerçek AI için Anthropic kredisi gerekir (ücretli; kullanıcı kararı). Gerçek Supabase/Claude ile henüz uçtan uca denenmedi.
- İşleme yalnız uygulama açıkken yapılır.
- Android'de henüz denenmedi.
- Web hedefi kurulu değil (gerekli paketler eklenmedi).
