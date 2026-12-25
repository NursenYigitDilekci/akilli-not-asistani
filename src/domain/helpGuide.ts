/** «Nasıl kullanılır?» sayfasının metni (ADR-030). Davranış değişirse burası da güncellenir. */
export type HelpSection = { title: string; paragraphs: readonly string[] };

export const HELP_GUIDE: readonly HelpSection[] = [
  {
    title: 'Aklına geleni yaz',
    paragraphs: [
      'Yaz sekmesine aklındakileri tek seferde yaz ve Kaydet’e dokun. Ayırmana gerek yok: “Süt al, yarın faturayı öde” iki ayrı kayıt olur.',
      '“Sesle yaz” düğmesi görünüyorsa konuşabilirsin. Metin alana eklenir; Kaydet’e yine sen dokunursun.',
      'Kaydetmeden çıkarsan yazdığın kaybolmaz; döndüğünde alanda durur.',
    ],
  },
  {
    title: 'Kategoriler',
    paragraphs: [
      'Notların, senin oluşturduğun kategorilere ayrılır. Kategorileri Notlar sekmesinden ekleyip düzenleyebilirsin.',
      'Uygun kategori yoksa not Kategorisiz bölümüne gider. Orada yeni bir kategori önerilebilir; sen onaylamadan oluşturulmaz.',
      'Yanlış yere giden notu aç ve “Kategori” satırından değiştir.',
      'Hep gözünün önünde kalsın istediğin notu aç ve “Öne çıkar”ı aç; Yaz ekranında görünür.',
      'Sildiğin not 30 gün çöp kutusunda durur. Notlar sekmesinden veya Ayarlar’dan açıp geri getirebilirsin.',
    ],
  },
  {
    title: 'Yapılacaklar',
    paragraphs: [
      'Yapman gereken işler Yapılacaklar sekmesinde toplanır. “Yarın” veya “cuma” gibi bir gün yazarsan tarih önerilir.',
      'Bir işi belirli saatte hatırlamak için görevi aç ve “Hatırlatma” satırına dokun. Günlük hatırlatmalar Ayarlar’dadır.',
    ],
  },
  {
    title: 'Notlarım bekliyorsa',
    paragraphs: [
      'Notların hemen telefonuna kaydedilir. Ayrılmaları için internet, giriş ve veri gönderimi onayı gerekir; eksik olan tamamlanınca kendiliğinden ayrılır.',
      '“İşlenemedi” yazan bir giriş kaybolmaz: tekrar deneyebilir veya olduğu gibi not olarak kaydedebilirsin.',
    ],
  },
];
