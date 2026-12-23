# CV kullanım kanıtı ve sınav metinleri

## Düzeltilen davranışlar

- Kullanım kanıtı yalnızca servis/proje/test gibi yazılım nesneleriyle sınırlı değildir. Kampanya, içerik, reklam, müşteri talebi, fatura, stok, sevkiyat, aday ve tasarım işleri de somut bir eylemle birlikte değerlendirilir. Yönetme, raporlama, yürütme ve planlama gibi olumlu iş anlatımları kapsanır.
- Başlık veya beceri listesi tek başına tam kullanım kanıtı sayılmaz. Aynı sözcüğün hem eylem hem iş nesnesi sayılması engellenir; olumsuz eylem, öğrenme niyeti ve “kampanya hazırlama/kullanımı” gibi isim ifadeleri için kontroller bulunur.
- Puanın %70 yetkinlik ve %30 metin benzerliği ağırlığı ile yalnızca beceri beyanının yarım katkısı korunur. Beceri bulundu diye toplam puan otomatik olarak 100 yapılmaz.
- Açık uçlu sınav sorusu ancak gerçekten kanıt bulunamayan bir gereksinim için bu durumu belirtir. Eşleşmiş beceriye ilişkin soru tarafsız bir iş örneği ister; beceri düzeyi hakkında varsayım yapmaz.
- Takım çalışması senaryosu tüm roller için kod incelemesi varsaymaz; ortak bir işte geri bildirim verme bağlamını kullanır. Puanlar ve değerlendirme anahtarları değiştirilmez.
- Çoktan seçmeli sınav sonucunda saklanan seçenek indeksi yerine seçeneğin metni görüntülenir. Gönderilen cevap biçimi ve puanlama korunur; geçersiz/eski bir seçenek kaydı için açıklama gösterilir.

## Aynı örneklerle doğrulama

Canlı incelemede kullanılan pazarlama CV'sinin aynısı `backend/tests/fixtures/cv_marketing_audit.json` içinde sabitlenmiştir. Önceki puan 49, yetkinlik puanı 60 idi. Düzeltme sonrası yerel sonuç toplam 77, yetkinlik 100'dür; metin benzerliği 23 olarak kalır. Beş gereksinimin tamamında kullanım anlatımı bulunur.

Önceki sekiz sabit CV profilinin yerel puanları korunmuştur: güçlü 84, ilgili teknoloji 63, kısmi 26, ilgisiz 2, Türkçe olumsuzluk 25, yalnızca beceri listesi 43, öğrenme niyeti 0, İngilizce olumsuzluk 2. Bu örnekler tüm doğal dil ifadeleri için kusursuz yorumlama garantisi değildir.

213 backend testi, üç yeni sınav sonuç arayüzü testi, frontend lint ve üretim derlemesi başarılıdır. Dağıtım öncesinde GitHub Actions genel tarayıcı ve PostgreSQL kontrollerini ayrıca çalıştırır. Canlı tekrar ölçümünde aynı dosyaların SHA-256 değerleri önceki örneklerle karşılaştırılır; puanı yükseltmek için CV metni değiştirilmez.

## Kapsam ve sınırlar

Mevcut kullanıcıların kayıtlı CV puanları ve geçmiş sınav soruları yeniden yazılmaz. Yeni analizler güncel kullanım kanıtı kurallarını; yeni sınavlar düzeltilen soru metinlerini kullanır. Seçenek metninin gösterimi eski sınav sonuçlarında da geçerlidir.

Bu çalışma SMTP, mobil hesap menüsü veya mevcut ilanların çalışma biçimi verisini değiştirmez. Motor açıklanabilir kurallarla metinsel kanıt arar; gerçek yetkinliği doğrulayan bir değerlendirme değildir.
