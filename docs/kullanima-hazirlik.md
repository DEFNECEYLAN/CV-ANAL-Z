# Kullanıma hazırlık kontrolü — 15 Aralık 2026

Bu çalışma mevcut özelliklerin kullanımını, hata durumlarını ve arayüz tutarlılığını toparlar. Yeni bir ürün özelliği eklenmemiştir. Kontrol edilen sürüm, bu dosyanın bulunduğu Git commit'idir.

## Düzenlenen noktalar

| Alan | Son davranış |
| --- | --- |
| Adayın ana akışı | Pozisyon → CV → özel analiz. Başvuru ayrıca onaylanır; ilk ekrandaki mükerrer analiz bağlantısı kaldırılmıştır. |
| Analiz sonucu | CV'de eşleşen yetkinlikler ve geliştirilebilecek alanlar ayrılır. Metinsel eşleşmenin beceri düzeyini tek başına doğrulamadığı belirtilir. |
| Sonuç ekranındaki hatalar | Başvuru kaydedildikten sonra hazırlık işlemi başarısız olsa bile hata görünür; başvuru makbuzu korunur. |
| İK oturumu | Geçici bağlantı hatasında girişe yönlendirmek yerine yeniden deneme sunulur. Yetkisiz oturum girişe yönlendirilir. |
| Oturum kapatma | İşlem sürerken tekrar tıklama engellenir. Başarısız işlem kullanıcıya bildirilir. |
| İK listesi | Pozisyon, aşama, arama, sıralama ve görünüm bağlantıda korunur. Detay ve karşılaştırmadan dönüşte liste bağlamı ve kaydırma konumu geri alınır. |
| Aday detayı | İlk yükleme hatasında yeniden deneme vardır. Sonraki işlem hataları yüklenmiş aday bilgisini ekrandan kaldırmaz. |
| Görüşme değerlendirmesi | Not, karar ve gerekçe öndedir; isteğe bağlı puanlar ve ek notlar ihtiyaç olduğunda açılır. |
| Görüşme çalışma alanı | Aday detayına dönüş bağlantısı doğrudan görüşmeler bölümünü açar. |
| Hesap menüleri | Sayfa değiştirildiğinde açık hesap menüsü kapanır. Aday detayı ve karşılaştırma ekranında Pano menüsü aktif kalır. |
| Profil | Kaydedilmemiş değişiklik varsa sayfayı kapatma veya yenileme sırasında tarayıcı uyarısı vardır. Kaydedileni yükleme onayı korunur. |
| Hesap ayarları | Hesap bilgisi alınamadığında yeniden yükleme sunulur. Veri yüklenmeden şifre formu etkinleştirilmez. |
| Tarih ve saat | Aday kayıtları, İK değerlendirmeleri ve süreç geçmişi Türkiye saatinde gösterilir. Saat dilimi eki olmayan sunucu zamanları UTC olarak yorumlanır. |
| Klavye kullanımı | Aday ve İK alanlarında “İçeriğe geç” bağlantısı ve görünür odak çerçeveleri vardır. |
| Görsel tutarlılık | Mevcut bordo tema ve ortak logo korunur. Analiz butonu ortak ana işlem stilini kullanır; İK detay kartlarının köşeleri sadeleştirilmiştir. |

## Kontrol kapsamı

- Backend: 92 otomatik test. Yetki, kayıt sahipliği, CV, sınav, görüşme, mesaj, rapor ve geri çekme senaryolarını kapsar.
- Frontend: 40 tarayıcı senaryosu. Yeni kontroller geçici oturum hatasını, başarısız çıkışı, filtreli dönüşü, tarih yorumlamasını ve kapalı ilan bağlantısını kapsar.
- Arayüz derlemesi ve kod denetimi; mevcut testlerde 320, 390, 768 ve 1440 piksel genişliklerinde taşma kontrolleri.
- npm üretim bağımlılıkları ve Python üretim gereksinimleri için bilinen güvenlik açığı denetimi. Bu denetimler tam bir güvenlik değerlendirmesinin yerine geçmez.
- İşlem senaryoları ayrı test veritabanında çalıştırılır. Canlı kontrol, sayfalar ve API sağlık/yetki yanıtları ile yayımlanan dosyaların doğrulanmasını kapsar.
- GitHub Actions tüm kontrollerden sonra Vercel üretim yayınını yapar.

## Tamamlanması dış hizmet gerektiren alan

Canlı `/api/auth/email-service` kontrolünde gönderim yapılandırması hazır değildir. E-posta doğrulama ve unutulan şifre bağlantılarının gerçek e-postayla gönderilmesi için SMTP sağlayıcısı, gönderen adresi ve gizli sunucu ayarları gereklidir. Arayüz hizmet hazır olmadığında gönderim seçeneğini kapalı tutar ve nedenini gösterir. Şifreler veya servis anahtarları kaynak koduna ve bu belgeye eklenmez.

## Ana sayfa incelemesi

- Anlatılan üç aşama gerçek aday akışıyla eşitlendi: pozisyon, CV, analiz sonucu. Sınav, zorunlu üçüncü adım olarak anlatılmıyor.
- Sağdaki kart süreci tekrarlamak yerine analizde görülecek bilgileri açıklıyor. Başvuru için ayrıca onay gerektiği belirtiliyor.
- Üstteki giriş bağlantısı ikincil stilde; ana işlem pozisyon seçimi olarak öne çıkıyor. Mobil başlık düzeni ve bölüm aralıkları toparlandı.
- Gecikmeli satır animasyonları kaldırıldı; kısa geçişlerde metin okunabilir durumda kalıyor. Azaltılmış hareket tercihi ve klavyeyle içeriğe geçiş kontrol edildi.
- Tanıtım videosu korundu. Kullanıcı oynatmadan video isteği yapılmıyor; yükleme hatasındaki yeniden deneme gerçekten yeni istek başlatıyor ve odak oynatıcıya geçiyor.
- Doğrulama: ana sayfaya özel 3 senaryo ve giriş/başvuru akışlarını kapsayan 2 mevcut senaryo geçti. 320, 390, 768, 1024, 1440 ve 1920 pikselde taşma ve ilk ekrandaki ana buton kontrol edildi. Kod denetimi ve üretim derlemesi geçti.

## Sunum akışı

1. Aday hesabında pozisyon seçin, CV'yi seçin/yükleyin ve analiz sonucunu gösterin. Başvurunun ayrıca onay gerektirdiğini açıklayın.
2. Başvuruyu gönderip aynı kaydın takip ekranını açın.
3. İK hesabında ilgili pozisyonu filtreleyin, adayı inceleyin ve değerlendirme veya görüşme işlemini gösterin.
4. Başvuru geçmişi ve raporla sürecin takibini gösterin. Son ekran görüntülerini yayımlanmış aynı sürümden alın.
