# Dağıtım ve hesaplar — senin yapacağın adımlar (P8)
Tarih: 23.12.2026 | Versiyon: 1.2 | Durum: Kod hazır. Yapılan: Bölüm 5.1 (EAS projesi) ve 5.2 (iki Supabase ayarı). Apple üyeliği satın alındı, Apple onayı bekleniyor. Diğer adımlar yapılmadı.

Her bölüm bağımsızdır; sırayla gitmen önerilir. **Ücretsiz** ve **ücretli** adımlar işaretli. Komutlar proje klasöründe PowerShell'de çalışır. `PROJE_REF` Supabase proje kimliğindir (Project Settings → General).

---

## 1. Supabase: yeni tablolar ve fonksiyonlar (ücretsiz) — önce bu
Eşitleme, kalıcı kota ve hesap silme bunlar olmadan çalışmaz. Uygulama yine de açılır; eşitlemeyi açarsan «tamamlanamadı» der.

1. Giriş ve bağlantı (bir kez yaptıysan atla):
   ```powershell
   npx supabase@latest login
   ```
   ```powershell
   npx supabase@latest link --project-ref PROJE_REF
   ```
2. Migration'ları uygula (iki dosya: `ai_quota`, `sync_records`). Komut önce ne yapacağını listeler, onay ister:
   ```powershell
   npx supabase@latest db push
   ```
   Alternatif (CLI sorun çıkarırsa): Supabase panel → SQL Editor → `supabase/migrations/20261221000001_ai_quota.sql` ve `…000002_sync.sql` içeriğini sırayla yapıştır → Run.
3. Fonksiyonları dağıt:
   ```powershell
   npx supabase@latest functions deploy process-note --use-api
   ```
   ```powershell
   npx supabase@latest functions deploy delete-account --use-api
   ```
4. Kalıcı kotayı aç (isteğe bağlı ama önerilir):
   ```powershell
   npx supabase@latest secrets set QUOTA_STORE=db AI_MINUTE_LIMIT=30 AI_DAILY_LIMIT=200
   ```
   `SUPABASE_SERVICE_ROLE_KEY` Supabase tarafından fonksiyonlara otomatik verilir; elle girme.
5. Kontrol: uygulamada Ayarlar → Bulut eşitlemesi → Aç → «Son eşitleme: …» görünmeli. Panel → Table Editor → `sync_records`'ta kayıtlar görünür (veri JSON).

## 2. Kayıt ve e-posta bağlantıları (ücretsiz) — herkese açmak istersen
Şu an yalnız `ALLOWED_EMAILS` içindeki hesap AI kullanabilir. Kayıt açmak **geri alınabilir** ama başkalarının senin Claude kredini kullanabileceği anlamına gelir; günlük kota bunun için var.

1. Panel → Authentication → URL Configuration → **Redirect URLs**'e ekle:
   - `akillinot://auth-callback**` (kurulu uygulama)
   - `exp://**` (yalnız Expo Go ile denerken; yayından önce kaldır)
2. Panel → Authentication → Sign In / Providers → Email: **Allow new users to sign up** aç; «Confirm email» açık kalsın.
3. Sunucuda herkese izin:
   ```powershell
   npx supabase@latest secrets set ACCESS_MODE=open
   ```
   Geri almak: `ACCESS_MODE=allowlist`.
4. Uygulamada düğmeleri göster: `.env.local`'a `EXPO_PUBLIC_AUTH_SIGNUP=1`, sonra `npx expo start --clear`.
5. Not: Supabase'in ücretsiz e-posta gönderimi saatte birkaç e-postayla sınırlı. Çok kullanıcı için özel SMTP (ör. Resend, ücretsiz katman) gerekir: Authentication → Emails → SMTP Settings.

## 3. Google ile giriş (ücretsiz)
1. https://console.cloud.google.com → yeni proje → «OAuth consent screen» (External, uygulama adı, destek e-postası).
2. Credentials → Create credentials → OAuth client ID → **Web application**. «Authorized redirect URIs»: `https://PROJE_REF.supabase.co/auth/v1/callback`.
3. Supabase panel → Authentication → Providers → Google: Client ID ve Client Secret'ı yapıştır, Enable.
4. Bölüm 2.1'deki Redirect URL'ler ekli olmalı.
5. `.env.local`: `EXPO_PUBLIC_AUTH_GOOGLE=1` → `npx expo start --clear`. Expo Go'da da çalışır (tarayıcı açılır, uygulamaya döner).

## 4. Apple ile giriş ve iOS derlemesi (ücretli: Apple Developer Program, yıllık)
App Store kuralı: Google ile giriş sunan uygulama Apple ile girişi de sunmalı. Mağazaya çıkmayacaksan Google'ı yalnız Android'de açmak da bir seçenek.
1. https://developer.apple.com/programs → kayıt (ücretli, kimlik doğrulama birkaç gün sürebilir).
2. Bundle ID: `com.akillinot.app` (`app.json`). Başkası almışsa mağazaya ilk yüklemeden önce `app.json`'da `ios.bundleIdentifier` ve `android.package`'ı değiştir (ör. `com.SOYADIN.akillinot`).
3. Supabase → Authentication → Providers → Apple: Enable; «Client IDs» alanına `com.akillinot.app` yaz (yerel Apple girişi için yeterli; Services ID ve anahtar yalnız web akışı için gerekir).
4. `.env.local`: `EXPO_PUBLIC_AUTH_APPLE=1`.
5. Geliştirme derlemesi (Bölüm 5).

## 5. Geliştirme derlemesi — ses, widget, hızlı eylemler (EAS; Android ücretsiz)
Expo Go bu yerel modülleri içermez. EAS bulutta derler; ücretsiz planda aylık sınırlı derleme hakkı var.
1. **Yapıldı (22.12.2026).** Expo hesabın zaten var. Projeyi EAS'a bağla (bir kez; `app.json`'a proje kimliği ekler — bu değişikliği commit'le):
   ```powershell
   npx eas-cli@latest init
   ```
2. **Supabase için yapıldı (22.12.2026).** Ortam değişkenleri: `.env.local` derlemeye girmez. EAS'a ekle (Project → Environment variables, «development» ve «preview» ortamları): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` ve istediğin `EXPO_PUBLIC_AUTH_*`. Bunlar herkese açık değerlerdir; **Anthropic anahtarını buraya koyma**.
3. Android (ücretsiz):
   ```powershell
   npx eas-cli@latest build --profile development --platform android
   ```
   Bitince bağlantıdan APK'yı telefona/emülatöre kur. Sonra `npm run start:dev` ile geliştirme sunucusunu aç; kurulu uygulama sunucuya bağlanır. (`npm start` Expo Go içindir: `expo-dev-client` kurulu olduğu için `--go` ile başlatılır.)
4. iOS (ücretli hesap): `npx eas-cli@latest device:create` ile iPhone'u kaydet, sonra `--platform ios`.
5. Test: TEST_PLAN T52–T54 (sesle yazma, kısayollar, widget).

## 6. Mağaza (ücretli: Apple yıllık, Google Play tek seferlik)
Yayın geri alınması zor bir adımdır; önce iç test önerilir (TestFlight / Play iç test kanalı).
1. Gizlilik politikasını herkese açık bir adrese koy (`docs/GIZLILIK_POLITIKASI.md`; iletişim e-postasını doldur — `src/domain/privacyPolicy.ts`'te de).
2. Üretim derlemesi: `npx eas-cli@latest build --profile production --platform all`, gönderim: `npx eas-cli@latest submit --platform ios` / `android`.
3. App Store Connect «App Privacy»: Toplanan veri — E-posta (hesap), Kullanıcı içeriği (notlar; eşitleme ve AI işleme için, izleme yok). Google Play «Data safety» aynı içerik; şifreli aktarım evet; silme talebi uygulama içinden.
4. Demo hesap: mağaza incelemesi için bir test hesabı ver (izin listesindeyse `ALLOWED_EMAILS`'e ekle).
5. Mağaza metinleri (taslak, değiştirebilirsin):
   - **Ad:** Akıllı Not Asistanı
   - **Alt başlık (30):** Yaz, gerisini o ayırsın
   - **Kısa açıklama (80):** Aklındakileri tek seferde yaz; notlar kendiliğinden doğru kategoriye yerleşsin.
   - **Açıklama:** Aklına gelen her şeyi tek bir alana yaz: «Süt al, Zehra'ya mail at, çamaşırları kurut». Akıllı Not Asistanı yazdıklarını ayrı notlara böler ve senin oluşturduğun kategorilere yerleştirir; emin olmadıklarını Gelen Kutusu'nda bekletir. İnternet yokken de not alırsın. Görevleri işaretle, tarih ver, istediğin saatte hatırlatma al. Sesle yaz, ana ekrandan tek dokunuşla not ekle, notlarını telefonların arasında eşitle. Notların önce telefonunda kalır; yapay zekâya ancak onay verdiğinde gönderilir. Reklam ve izleme yok.
   - **Anahtar kelimeler:** not, yapılacaklar, görev, kategori, yapay zeka, hızlı not, gelen kutusu, adhd, sesli not
   - **Ekran görüntüleri:** ana ekran (yazı alanı + Yapılacaklar), Gelen Kutusu öneri kartı, kategori ekranı, Ayarlar, koyu tema.

## 7. Güvenlik kontrolü (yayından önce)
- `git grep -n "sk-ant"` boş olmalı; Anthropic anahtarı yalnız Supabase secrets'ta.
- İki farklı hesapla eşitleme aç; panelde SQL Editor'da `select user_id, count(*) from sync_records group by 1;` iki satır; uygulamada birinin notu diğerinde görünmemeli (T47).
- Kayıt açıksa `AI_DAILY_LIMIT` ve Anthropic konsolunda aylık harcama limiti ayarlı olmalı.
