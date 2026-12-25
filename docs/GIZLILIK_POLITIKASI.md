# Gizlilik Politikası — Akıllı Not Asistanı
Son güncelleme: 25.12.2026 | Durum: Taslak — mağaza yayınından önce iletişim adresi doldurulmalı ve metin hukuki açıdan gözden geçirilmeli.

Bu metin uygulama içindeki Ayarlar > Gizlilik politikası ekranıyla aynıdır (kaynak: `src/domain/privacyPolicy.ts`). Mağaza başvurusunda herkese açık bir adreste (ör. GitHub Pages, Notion sayfası) yayımlanması gerekir.

## Özet

Notların önce bu telefonda saklanır. Kategorilere ayırma için yalnız yazdığın giriş, kategori adların ve düzelttiğin birkaç örnek, onay verdiğinde güvenli sunucumuz üzerinden yapay zekâ servisine gönderilir. Reklam, izleme veya veri satışı yoktur.

## Cihazda kalanlar

Notlar, kategoriler, bekleyen girişler ve ayarlar telefondaki yerel veritabanında durur. Oturum belirteçlerin telefonun güvenli deposunda (iOS Keychain / Android Keystore) saklanır; parolan saklanmaz.

Sesli not açıksa konuşma telefonun kendi konuşma tanıma servisiyle yazıya çevrilir; ses kaydı uygulama tarafından saklanmaz veya sunucumuza gönderilmez. Cihaz desteklemiyorsa tanıma Apple veya Google tarafından yapılabilir.

## Yapay zekâya gönderilenler

Onay verdiğinde: giriş metni, kategori adların ve kimlikleri, elle taşıdığın son en fazla 10 not ve cihazının bugünkü tarihi. Bu veri Supabase üzerindeki sunucu fonksiyonumuzdan Anthropic’in Claude API’sine iletilir.

Anthropic’in ticari koşullarına göre API ile gönderilen veriler model eğitiminde kullanılmaz. Sunucu kayıtlarımızda not metni ve e-posta tutulmaz; yalnız olay kodu, model adı ve sayılar tutulur.

Onayını Ayarlar > AI’ya veri gönderimi ekranından istediğin an geri alabilirsin; o andan sonra girişlerin cihazda bekler.

## Hesap ve eşitleme

Hesap için e-posta adresin (veya Google/Apple’ın paylaştığı e-posta) Supabase Auth’ta saklanır.

Eşitlemeyi açarsan notların ve kategorilerin hesabına bağlı olarak Supabase veritabanında saklanır. Her kayıt yalnız kendi hesabınla okunabilir (satır düzeyinde güvenlik). Ham girişler ve ayarlar eşitlenmez.

Günlük kullanım sınırı için hesabına bağlı bir sayaç tutulur; içinde not bulunmaz.

## Silme

Sildiğin not bu telefondaki çöp kutusunda 30 gün durur, sonra kalıcı olarak silinir; çöp kutusunu istediğin an boşaltabilirsin. Eşitleme açıksa not buluttan ve diğer cihazlarından hemen silinir. Başarıyla işlenen girişlerin ham metni 30 gün sonra cihazdan otomatik silinir.

Ayarlar > Hesap > Hesabı sil ile hesabın, buluttaki notların ve sayaçların kalıcı olarak silinir; istersen bu telefondaki notlar da silinir.

## Verini alma

Ayarlar > Notları dışa aktar ile tüm notların, kategorilerin ve bekleyen girişlerin tek bir CSV veya JSON dosyası olarak sana verilir; dosyayı nereye göndereceğini sen seçersin.

## Üçüncü taraflar

Supabase (kimlik, sunucu fonksiyonu, eşitleme veritabanı), Anthropic (yapay zekâ). Google veya Apple ile giriş seçersen o sağlayıcı da kimliğini doğrular. Bildirimler yalnız telefonda kurulur; push servisi kullanılmaz.

## İletişim

Sorular ve veri talepleri için: [iletişim e-postası — yayından önce doldurulacak].
