# P4 — Kurulum rehberi (senin yapacağın adımlar)
Tarih: 20.12.2026 | Versiyon: 1.3 | Durum: A (17.12.2026) ve B (20.12.2026, Haiku 5.5) tamamlandı ve doğrulandı

Bu adımlar hesap açma, giriş yapma ve ödeme içerdiği için senin tarafından yapılmalı (CLAUDE.md: dış etkili işlemler açık onay ister). Kod, testler ve kararlar hazır (ADR-016).

İki aşama var:
- **A (ücretsiz):** Supabase + giriş + sunucu simülasyonu. Bununla tüm zinciri deneyebilirsin: giriş, izinli hesap, ağ, sunucu doğrulaması. Gerçek AI yoktur; ekranda «sunucu şu an simülasyon modunda» yazar.
- **B (ücretli, senin kararın):** Anthropic kredisi ve anahtarı. Sunucu gerçek Claude'a geçer.

Ekran ve menü adları sağlayıcılar arayüzü değiştirdikçe farklılaşabilir. Bulamazsan adımın amacını ara (ör. «sign up kapat»).

## A. Supabase (ücretsiz plan)

### A1. Proje
1. https://supabase.com adresinde hesap aç ve **New project** de. Plan **Free** olsun; kart istemez.
2. Proje adı serbest. Bölge olarak sana yakın bir AB bölgesi seç (ör. Frankfurt).
3. Veritabanı parolasını bir yere kaydet. Uygulama bunu kullanmaz.

### A2. Kayıt kapalı, tek hesap
1. **Authentication → Sign In / Providers** ekranında **Allow new users to sign up** seçeneğini **kapat**. Email sağlayıcısı açık kalsın.
2. **Authentication → Users → Add user → Create new user** ile kendi e-postanı ekle ve **Auto Confirm** seç.
3. **Güçlü bir parola** ver (ör. parola yöneticisinin ürettiği 16+ karakter) ve parola yöneticine kaydet. Uygulamaya bu parolayla girersin. Parolayı sohbete, koda veya dosyaya yazma.
4. Parolayı unutursan: kullanıcıyı **Users** ekranından sil ve aynı e-postayla yeniden oluştur. Notların telefonda olduğu için kaybolmaz.

### A3. (Kaldırıldı)
Eski sürümde e-posta şablonuna kod ekleniyordu. Supabase artık şablonu yalnız özel SMTP ile düzenletiyor; bu yüzden giriş e-posta + parolaya çevrildi (ADR-016 güncellemesi). Bu adımı atla.

### A4. Fonksiyonu dağıt
Proje klasöründe PowerShell'de çalıştır. Supabase CLI kurulum gerektirmez, `npx` ile çalışır.

```powershell
npx supabase@latest login
```
Tarayıcıda onay verirsin.

```powershell
npx supabase@latest link --project-ref PROJE_REF
```
`PROJE_REF`, proje adresindeki `https://PROJE_REF.supabase.co` kısmıdır.

```powershell
npx supabase@latest secrets set ALLOWED_EMAILS=senin@epostan.com AI_ENGINE=mock
```

```powershell
npx supabase@latest functions deploy process-note
```

Sorun çıkarsa:
- **Docker hatası alırsan:** dağıtımı Docker'sız yapan seçenekle dene: `npx supabase@latest functions deploy process-note --use-api`.
- **Geçerli girişte 401 alırsan:** Bunun nedeni yeni JWT imzalama anahtarlarının ağ geçidinin doğrulamasıyla uyuşmaması olabilir. Bu durumda `--no-verify-jwt` ile yeniden dağıt. Fonksiyon belirteci zaten kendisi doğrular (`/auth/v1/user`) ve izinli listeye bakar, bu yüzden güvenlik zayıflamaz.
- **`SUPABASE_ANON_KEY` eksik hatası alırsan:** anon/publishable anahtarı da secret olarak ekle.

`supabase/config.toml` içindeki `enable_signup = false` yalnız yerel CLI ortamı içindir. Uzak projede kaydı A2'deki ayar kapatır.

### A5. Uygulamayı sunucuya bağla
1. **Project Settings → API** (veya **API Keys**) ekranından **Project URL** ve **anon / publishable** anahtarını al.
2. Proje kökünde `.env.example` dosyasını `.env.local` adıyla kopyala ve iki değeri doldur. `.env.local` git'e girmez.
3. Uygulamayı önbelleği temizleyerek başlat: `npx expo start --clear`.

Bu iki değer istemcide bulunmak üzere tasarlanmıştır. AI anahtarı değildir ve tek başına veri veya AI erişimi vermez.

### A6. Telefonda dene (ücretsiz)
`docs/SABAH_RAPORU.md` §4'teki P4-A listesini izle.

## B. Anthropic (ücretli — karar senin)
1. https://platform.claude.com adresinde Console hesabı aç.
2. **Billing** bölümünden kredi yükle. Önce **Limits** bölümünden düşük bir **aylık harcama limiti** koy (ör. 5 USD). Asıl maliyet koruması budur.
3. **API Keys** bölümünden bu iş için ayrı bir anahtar oluştur (ör. adı `akilli-not-supabase`).
4. Anahtarı **Supabase Dashboard → Edge Functions → Secrets** ekranına `ANTHROPIC_API_KEY` adıyla gir. Aynı ekranda `AI_ENGINE` değerini `claude` yap.
   - Anahtarı terminale, `.env.local` dosyasına veya sohbete yazma.
   - Ekrana girmek, anahtarın kabuk geçmişine düşmesini de engeller.
5. İsteğe bağlı: `ANTHROPIC_MODEL` ile model seç. Varsayılan `claude-opus-5-5`. Daha ucuz seçenek `claude-haiku-5-5`.
6. Değişiklik ilk istekte görünmezse fonksiyonu yeniden dağıt (A4'teki deploy komutu).

Notlar (20.12.2026 kurulumundan):
- **Max/Ultra/Team planı:** Plan her ay API kredisi içerir (Max: 100 USD; kart gerekmez, kredi bitince istekler durur, plana ücret yansımaz). claude.ai → **Settings → Billing → API credits** ile Console organizasyonuna bağlanır; yeni abonelikte 7 gün sonra açılır. Önce bu kredi, sonra satın alınmış bakiye harcanır. Plan tek organizasyona bağlanır ve sonradan kullanıcı tarafından değiştirilemez.
- **Auto-reload** kapalı kalsın; böylece harcama en fazla mevcut bakiye kadar olur.
- **Anahtar oluştururken** «Claude API'ye bağlan» ekranında **Başka bir yerde** seçilir. Son kullanma tarihi verilmesi önerilir (ör. 90 gün).
- **Anahtarın süresi dolunca:** uygulama bozulmaz; yeni girişler 3 denemeden sonra «İşlenemedi» kartına düşer (ham metin korunur). Console'da yeni anahtar oluşturup Secrets'ta `ANTHROPIC_API_KEY` değerini güncelle, sonra kartlarda «Tekrar dene» de.
- Secrets ekranında aynı adla girilen değer eskisinin yerine geçer («Add or replace secrets» → **Bulk save**).

### Yaklaşık maliyet (tahmin, garanti değil)
Bir girişte yaklaşık 600 giriş token'ı gider: yönerge, kategoriler ve metin. Çıktı genelde 100–600 token arasıdır; düşük effort'taki düşünme de buna dahildir.

| Model | Fiyat (1M token, giriş / çıkış) | Giriş başına | Günde 10 girişle ay |
|---|---|---|---|
| `claude-opus-5-5` (varsayılan) | 4 USD / 20 USD | ≈ 0,005–0,015 USD | ≈ 1,5–4,5 USD |
| `claude-haiku-5-5` | 0,10 USD / 0,50 USD | ≈ 0,0001–0,0004 USD | ≈ 0,1 USD altı |

Fiyatlar 17.12.2026 tarihli bilgiye dayanır; güncel fiyatı Console'da kontrol et.

Gerçek tüketimi görmenin iki yolu var:
- Supabase'de fonksiyon logları: her işlem için yalnız `inputTokens` ve `outputTokens` yazılır, metin yazılmaz.
- Anthropic Console'daki kullanım ekranı.

### Gizlilik notu
Sunucuya yalnız girişin metni ile kategori kimlik ve adları gider. Notların cihazda kalır. Anthropic'in API verisini saklama ve kullanma koşullarını hesap açarken güncel haliyle oku (PRD «Gizlilik»).

## Güvenlik kontrolleri (T22, T23, T29)
PowerShell'de `curl.exe` kullan; `curl` takma adı farklı çalışır.

| Kontrol | Komut / adım | Beklenen |
|---|---|---|
| Girişsiz istek | `curl.exe -i -X POST https://PROJE_REF.supabase.co/functions/v1/process-note` | 401 |
| Sahte belirteç | Aynı komuta `-H "Authorization: Bearer sahte"` ekle | 401 |
| Bilinmeyen hesap | Uygulamada var olmayan bir e-postayla giriş dene | «E-posta veya parola hatalı.»; Supabase'de kullanıcı oluşmaz |
| Yeni kayıt | Kayıt ucuna doğrudan istek: `POST https://PROJE_REF.supabase.co/auth/v1/signup` (`apikey` başlığıyla, sentetik e-posta/parola) | 422 «Signups not allowed»; Supabase'de kullanıcı oluşmaz |
| İzinsiz hesap | Supabase'e ikinci bir kullanıcı ekle ama `ALLOWED_EMAILS` listesine ekleme. Onunla giriş yap ve not kaydet. | Ana ekranda «Bu hesabın sunucuyu kullanma izni yok»; giriş bekler, deneme harcanmaz |
| Anahtar taraması | Proje klasöründe `git grep -n "sk-ant" -- ":!docs"` | Sonuç yok (docs hariç; bu rehber örnek komutu içerir) |
| Log taraması | Supabase → Edge Functions → process-note → Logs | Not metni ve e-posta yok; yalnız olay kodları ve token sayıları |
