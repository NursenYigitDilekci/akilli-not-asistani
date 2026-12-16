# Product Backlog — Kapsam dışı / gelecek iterasyonlar
Tarih: 17.12.2026 | Versiyon: 1.1 | Durum: Onaylı – geliştirme başlangıcı; maddeler MVP kapsamına dahil değil

Bu liste yalnızca konuşmada gündeme gelen veya mevcut mimarinin ileri aşamasında gerekli olacak konuları saklar. Öncelik sırası ve sürüm ataması kesin değildir. Backlog maddesi geliştirilecek diye otomatik olarak onaylanmış sayılmaz.

| ID | Özellik | İhtiyaç ve sınır |
|---|---|---|
| BL-01 | Sesli not alma | Mikrofon ve speech-to-text; ses de yazılı girişle aynı ayrıştırma akışını beslemeli. Sonraki iterasyon. |
| BL-02 | Hızlı telefon kısayolu | Uygulama açmadan/az adımla erişim; iOS ve Android fizibilitesi gerekli. |
| BL-03 | Not–görev ayrımı | Bilgi ve yapılacak işin ayrı türleri; ilk MVP'de bütün kayıtlar not. |
| BL-04 | Görev tamamlandı durumu | Yalnız görevler tamamlanabilir, tür yanlışsa manuel düzeltilebilir. |
| BL-05 | Tarih algılama | «Cuma günü mail at» gibi ifadeden yapılandırılmış tarih; ilk MVP'de tarih ifadesi metinde korunur. |
| BL-06 | Gelen Kutusu hatırlatmaları | Kullanıcı arayüzden günlük/haftalık sıklık ve saat belirler; kutu boşsa bildirim yok. |
| BL-07 | AI ile yeni kategori oluşturma | Kullanıcı ihtiyacına göre AI yeni kategori önerebilir/oluşturabilir; izin ve onay davranışı daha sonra belirlenir. İlk MVP yalnız manuel kategori. |
| BL-08 | Düzeltmelerden yararlanma | Kullanıcının manuel düzeltmeleri gelecekteki sınıflandırmaya referans olabilir; model yeniden eğitimi zorunlu değil. |
| BL-09 | Açık kullanıcı kaydı ve hesap yönetimi | MVP'de yalnız izinli tek hesapla giriş var (ADR-009); herkese açık kayıt, şifre sıfırlama, hesap silme vb. sonraki faz. |
| BL-13 | Veri gönderim onay ekranı | Çok kullanıcılı sürümde AI'ya veri gönderimi için açık onay (PRD D-12). |
| BL-10 | Çok kullanıcı / veri izolasyonu | Kullanıcı sahipliği, server-side authorization ve izolasyon testleri; herkes yalnız kendi verisine erişir. |
| BL-11 | Bulut senkronizasyonu | İhtiyaca göre cihazlar arası veri, conflict resolution ve güvenlik. Teknik tasarım yapılmadı. |
| BL-12 | Ürün dağıtımı | Güvenli production ortamı, platform build, dağıtım ve mağaza süreçleri; ön koşul güvenlik ve test onayı. |
| BL-14 | Kalıcı hız sınırı ve kota | P4'teki hız sınırı bellek içi (fonksiyon örneği başına). Kalıcı sayaç (ör. Supabase tablosu) ve günlük kota; çok kullanıcıdan önce gerekli. (17.12.2026, P4) |
| BL-15 | Apple / Google ile giriş | E-posta kodu yerine platform girişi; geliştirici hesabı ve yapılandırma gerektirir. (17.12.2026, P4) |
| BL-16 | Otomatik AI doğruluk seti | Sentetik örneklerle gerçek modeli düzenli ölçen betik (TEST_PLAN «AI eval»); her çalıştırma ücretlidir, onayla çalıştırılır. (17.12.2026, P4) |
| BL-17 | Ekran bileşeni testleri | React Native Testing Library ile render testleri; şu an UI cihazda elle doğrulanıyor (ek bağımlılık eklenmedi). (17.12.2026, P2–P4) |

Yeni özellikler bu listeye alınır. İlk MVP bitmeden kapsam değişikliği gerekiyorsa PRD ve ADR'de etkisi belirtilip proje sahibi onayı alınır.
