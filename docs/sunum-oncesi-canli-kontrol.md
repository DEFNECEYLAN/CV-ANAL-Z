# Sunum öncesi canlı kontrol

Kontrol edilen sürüm: `d2f7891` — https://cv-anal-z.vercel.app

Bu belge inceleme anındaki bulguları korur. İzleyen CV ve sınav düzenlemeleri [CV ve sınav düzeltmeleri](cv-ve-sinav-duzeltmeleri.md) belgesinde açıklanır.

## Sonuç

Adayın pozisyon → CV → analiz → açık onayla başvuru akışı ve İK'nın başvuru inceleme → aşama/görüşme kaydı akışı canlıda çalıştı. Buna rağmen aşağıdaki içerik, puanlama kapsamı ve arayüz sorunları giderilmeden uygulama için tamamen hazır/hatasız değerlendirmesi yapılmamalıdır. Yeni özellik eklemek gerekmiyor.

## Düzeltilecek bulgular

| Öncelik | Alan | Gözlenen durum | Beklenen düzenleme |
| --- | --- | --- | --- |
| Sunum öncesi | Mühendislik dışı CV kullanım kanıtı | Pazarlama CV'sindeki SEO, Google Analytics, Google Ads, İçerik Pazarlaması ve Excel bulundu. Açık kampanya yönetimi/raporlama anlatımlarının dördü yalnızca beceri beyanı sayıldı; yetkinlik puanı 60, toplam 49 oldu. | Kampanya, içerik ve raporlama gibi alanlara ait iş nesneleri ve eylemler, olumsuzluk ve yalnızca beceri listesi kontrolleri korunarak tanınmalı. Beklenen toplam puan keyfi olarak yükseltilmemeli; kanıt sınıflandırması düzeltilmeli. |
| Sunum öncesi | Sınav soru bağlamı | Canlı sınav, SQL CV'de eşleşmişken “SQL eksik görünüyor” sorusunu üretti. Ayrıca mevcut saf soru üreticisi pazarlama rolünde de kod incelemesi senaryosu oluşturuyor; bu ikinci durum kaynak kodu çağrısıyla doğrulandı. | Eksik beceri yoksa eksiklik varsaymayan bir soru kullanılmalı. Senaryo metni rolün alanıyla uyumlu veya alan bağımsız olmalı. |
| Sunum öncesi | Sınav sonucu | Doğru çoktan seçmeli yanıtın karşılığında `len(kayitlar)` yerine saklanan seçenek indeksi `0` görünüyor. Puanın kaydı çalıştı. | Sonuçta seçilen seçeneğin metni gösterilmeli. Saklanan cevap biçimi değiştirilmeyebilir. |
| Sunum öncesi | İlan verisi | Mevcut Frontend Geliştirici ilanında konum “Uzaktan”, yapılandırılmış çalışma biçimi “Hibrit”. | İlanın gerçek çalışma düzenine göre iki alan tutarlı hale getirilmeli. Kontrol sırasında mevcut ilan değiştirilmedi. |
| Arayüz son rötuşu | Mobil hesap başlığı | 390 piksel görünümde kısa aday adı bile birkaç karaktere kadar kısalıyor; zil ve kullanıcı menüsüne ayrılan alan dengeli değil. Ana sayfalarda yatay taşma görülmedi. | Hesap menüsünün genişliği ve hizası düzeltilmeli; isim okunabilir kalmalı. |
| Gerçek kullanımdan önce | SMTP | Canlı `/api/auth/email-service` yanıtı `available: false`. Hesap ayarları gönderimi kapatıp gerekçesini gösteriyor. | SMTP sağlayıcısı, gönderen ve gizli bağlantı ayarları tamamlanmalı; gerçek alıcıyla doğrulama ve unutulan şifre teslimi ayrıca denenmeli. Bu kontrolde e-posta gönderilmedi. |

KVKK bildirimi açılıyor ve tarayıcı tercihi korunuyor. İncelenen genel bildirimde veri sorumlusu kurum ve iletişim bilgisi görünmedi; gerçek kullanıma geçerken bu metin yetkili kişi tarafından tamamlanmalı. Bu kontrol hukuki uygunluk değerlendirmesi değildir.

## Canlıda doğrulanan işlemler

- Mobil giriş/kayıt görünümü, canlı şifre koşulları ve aday/İK oturumu açma-kapatma.
- İK taslağını yayımlama, sürüm kaydı, kaydedilen ilan önizlemesi, filtreli liste ve mobil aşama kartı.
- Aday özet ekranı, pozisyon seçimi, TXT yükleme, özel analiz, ayrıca onaylanan başvuru ve başvuru makbuzu.
- Aday ve İK detaylarında aynı kayıtlı CV puanı: 75. Dayanakta %70 yetkinlik + %30 metin katkıları açıklanıyor.
- Profil, proje, sertifika, dil ve paylaşım tercihinin kaydı; kullanıcı menüsünden salt okunur önizleme.
- Ad, soyad, doğum tarihi ve telefon güncellemesi; güncel adın hesap başlığına ve profile yansıması. Başvuru anındaki ad ayrı korunuyor.
- CV metnini önizleme, belge adını değiştirme ve orijinal dosyayı indirme.
- İK aşama değişikliğinde gerekçe, değerlendirme notu, süreç geçmişi, mülakat planı, İK'ya özel görüşme notu ve başvuru mesajı.
- Bildirim sayacının listeyle eşitliği, tek/toplu okundu işlemi ve hesap genelinde 0 okunmamış sonucu.
- Mülakat bildiriminin `#mulakatlar` bölümünü yaklaşık 24 piksel üst boşlukla açması; katılım onayı ve ICS indirmesi.
- Başvuruya sınav atama, adayın sınava başlama/teslim etmesi, 79,3 sonucunun kaydı ve başvuruya dönüş.
- Aynı kurgusal içerik TXT, DOCX ve PDF'de aynı puanı verdi: üçünde de 71 ve aynı Python/SQL eşleşmeleri. Bu, tüm belge türleri/düzenleri için kusursuz okuma garantisi değildir; taranmış görüntü CV'leri bu denemeye dahil edilmedi.
- İK'nın aynı ilana ait iki farklı adayı karşılaştırması, salt okunur API çağrısıyla kontrol edildi.

## Yetki ve veri kontrolleri

- Oturumsuz aday verisi isteği: 401.
- Adayın İK başvuru listesini veya özel görüşme notlarını istemesi: 403.
- Adayın başka adaya ait başvuruyu istemesi: 404.
- İK'nın aday profil düzenleme alanını istemesi: 403.
- Eski ilan sürümüyle güncelleme: 409; yeni kayıt üzerine yazılmadı.
- 20 API doğrulamasının 19'u geçti; kalan kontrol, zaten raporlanan SMTP yapılandırmasının bulunmamasıydı. Bunlar tam güvenlik denetimi veya tüm olası uç durumların testi değildir.
- Son sağlık kontrollerinde ana sayfa/giriş/API sağlık/ilan listesi 200, oturumsuz kimlik isteği 401 döndü.

## Test verilerinin temizlenmesi ve sınırlar

Geçici iki hesap, bir ilan, bir başvuru, beş CV, profil, görüşme/sınav kayıtları ve bu olayların ürettiği bildirimler sahiplik kontrolleriyle temizlendi. Orijinal 10 ilanın kimliği, başlığı ve sürümü kontrol öncesiyle aynı kaldı. Gerçek başvuruların aşamaları, gerçek kullanıcı şifreleri ve profil bilgileri değiştirilmedi.

Mobil kontrol tarayıcı görünümünde yapıldı; fiziksel iPhone/Safari veya Android/Chrome testi yerine geçmez. E-posta teslimi ve şifre sıfırlama bağlantısının gerçek posta kutusundan tamamlanması doğrulanamadı. Görüşme bağlantısı için kurgusal bir HTTPS adresi kullanıldı; harici video toplantısı yapılmadı. Canlı test kullanıcı kaydı, taranmış CV/OCR ve parola değiştirme işlemi ayrıca çalıştırılmadı.

Bu çalışma rapor ve doğrulamadır; uygulama kodu değiştirilmedi, yeni dağıtım yapılmadı.
