# Aday ve İK panelleri mobil kontrolü

Not: Bu taramadan sonra İK Raporlar alanı kaldırıldı. Ortak footer, KVKK penceresi ve yeni hesap bilgileri formunun güncel doğrulaması [hesap ve gizlilik düzenlemelerinde](hesap-ve-gizlilik-guncellemeleri.md) kaydedildi.

18 Aralık 2026 tarihinde yerel çalışma kopyasındaki mobil düzenlemeler doğrulandı. Kontrol, Chromium tarayıcısında mobil görünüm ve dokunma benzetimiyle yapıldı; fiziksel telefon, gerçek mobil klavye ve Safari denemesi değildir. Gerçek aday verileri yerine uzun isim, ilan başlığı, dosya adı, e-posta ve dolu kartlar içeren kurgusal API yanıtları kullanıldı.

## Kapsam

- Aday: özet, pozisyonlar, başvurular, başvuru detayı, profil düzenleme, salt okunur profil önizleme, CV kütüphanesi, mülakatlar, bildirimler ve hesap ayarları.
- İK: pano, ilan listesi, yeni ilan, ilan düzenleme, raporlar, aday detayı, bildirimler ve aday karşılaştırma.
- Bu 18 ekran 320, 390, 430 ve 768 piksel genişliklerinde ölçüldü: toplam 72 ekran/genişlik birleşimi.
- Ayrıca 320 pikselde aday hesap menüsü, profil işlemleri menüsü, CV adlandırma, analiz sonucu, İK hesap menüsü, karşılaştırma seçimi, aşama panosu, mülakat formu ve mesaj alanı incelendi.

## Bulgular ve düzenlemeler

İlk taramada sayfa düzeyinde yatay taşma veya çalışma hatası görülmedi. Bazı işlemlerin yüksekliği 17–39 piksel aralığındaydı. Profil öğelerini kaldırma, rapor kısayolları, ilan formunun geri/vazgeç işlemleri, özet yenileme ve dosya alanı dokunmatik kullanım için büyütüldü.

900 piksel ve altındaki ekranlarda ana çalışma alanı düğmeleri en az 44 × 44 piksel, metin/dosya alanları ve seçim kutuları en az 44 piksel yüksekliğinde olur. Form yazıları 16 pikseldir. Checkbox/radio görseli 20 pikseldir; doğrudan ilişkili etiketin tamamı en az 44 piksel yüksekliğinde dokunulabilir alan sağlar. Açılabilir bölümlerin başlıkları da büyütülür. Renk paleti, masaüstü düzeni ve üç aşamalı akış korunur.

## Doğrulama

- Son 72 ölçümde sayfa taşması, izin verilen kaydırma/kırpma alanlarının dışına çıkan görünür öğe, taranan küçük işlem hedefi veya JavaScript çalışma hatası bulunmadı. Etiketle büyütülen checkbox hedefleri de kontrol edildi.
- Dokuz ek etkileşim durumunda sayfa genişliği 320 pikseli aşmadı. Aşama panosunun kendi içindeki açıklamalı yatay kaydırma davranışı korunur.
- Toplam 88 tarayıcı testi geçti; başarısız veya kararsız test yok. Yeni 12 senaryo 320/390/768 pikselde dokunma alanını ve merkezinin başka öğeyle kapatılmadığını kontrol eder; profil öğesi kaldırma, karşılaştırmaya seçim, özet yenileme, ilanlara dönüş ve rapor tarihlerini uygulama işlemlerini doğrular.
- Kod denetimi ve üretim derlemesi başarılıdır. Backend veya veritabanı şeması değiştirilmedi.

Bu sonuçlar kontrol edilen görünüm, veriler ve tarayıcı için geçerlidir. Fiziksel Android/iPhone üzerinde gerçek dosya seçici, ekran klavyesi, Safari/Chrome ve cihazın yazı boyutu ayarlarıyla kısa bir son prova ayrıca yapılmalıdır.

Değişiklik öncesi kaynak kodu yerel `before-mobile-polish-20261217` etiketiyle saklandı. Bu belge yerel doğrulamayı kaydeder; kendi başına canlı yayının tamamlandığı anlamına gelmez.
