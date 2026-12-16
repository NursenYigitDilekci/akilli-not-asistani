# Akıllı Not Asistanı

Local-first, metin tabanlı not uygulaması (React Native + TypeScript + Expo). Ürün ve teknik kararlar `docs/` altındadır; güncel iş paketi için `docs/IMPLEMENTATION_PLAN.md`'ye bakın.

**Durum:** P0 tamamlandı (iPhone'da doğrulandı); P1 devam ediyor — Kaydet girişi cihazda «bekleyen giriş» olarak saklar; bekleyen girişler listelenir ve silinebilir. Kategoriler oluşturulur, yeniden adlandırılır, silinir (notlar Gelen Kutusu'na taşınır); kategori adına dokununca notları açılır. Not ekranında düzenleme, taşıma ve silme var. Kategorilere ayırma henüz yok (P2); bu yüzden P1'de telefonda not oluşmaz. Ana ekranda not giriş alanı, Kaydet düğmesi ve boş «Kategoriler» / «Son notlar» alanları var. **Notlar henüz kaydedilmiyor** (kalıcı kayıt P1'de). Backend, AI, giriş ve ses yok.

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
src/app/                Rota dosyaları (expo-router): _layout, index, category/[id], note/[id]
src/screens/            Ekranlar (Home, Category, Note)
src/components/         Küçük, tekrar kullanılan UI parçaları
src/domain/             UI'dan bağımsız iş kuralları
src/data/               Veritabanı arayüzü, expo-sqlite adaptörü, şema/migration, repository'ler
src/hooks/              Ekranların veri okuma hook'u (useLocalQuery)
docs/                   PRD, mimari, ADR, plan, test planı, backlog
```

## Bilinen sınırlar
- Girişler işlenmez; «bekliyor» olarak kalır (işleme P2'de). Not ekranı telefonda P2'de notlar oluşunca denenebilir; P1'de otomatik testlerle doğrulandı.
- Android'de henüz denenmedi (iPhone testi geçti, bkz. `docs/TEST_PLAN.md` T01).
- Web hedefi kurulu değil (gerekli paketler eklenmedi).
