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

- Backend: 96 otomatik test. Yetki, kayıt sahipliği, CV, sınav, görüşme, mesaj, rapor, geri çekme ve sorgu sayısı kontrollerini kapsar.
- Frontend: 46 senaryo. Oturum hatası, başarısız çıkış, filtreli dönüş, tarih yorumlama, ana sayfa, tekrar eden istekler ve gezinme kontrollerini kapsar.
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

## Sayfa geçişi performansı

- Ayrı SQLite ölçümünde 200 başvurunun İK liste verisini hazırlayan sorgu sayısı 201'den 2'ye düştü. Oturum denetimi bu ölçümün dışında tutuldu; dönen veri aynı kaldı.
- İlan başvuru sayıları tek toplu sorguyla alınır. İstatistikler tüm CV metinlerini uygulamaya taşımadan veritabanında toplanır.
- Aday çalışma alanının doğrulanmış oturum bilgisi alt ekranlarla paylaşılır; kimlik bilgisi için ikinci bir bekleme zinciri kurulmaz. Her korumalı API isteği sunucuda yetki ve oturum denetiminden geçmeye devam eder.
- Tarayıcıda yalnızca halen devam eden aynı GET isteği birleştirilir. Tamamlanan cevaplar saklanmaz; yazma işlemleri ve hesap değişimleri bekleyen istek eşlemesini temizler. Sunucu tarafında kullanıcılar arasında istek birleştirilmez.
- Analiz, PDF ve Word kütüphaneleri yalnızca ilgili işlemler sırasında yüklenir. Basit sunucu açılışında yüklenmedikleri test edilir; analiz algoritması değişmez.
- Aday ve İK gezinmesine yükleme sınırları eklendi; yeni sayfa hazırlanırken menü etkileşimli kalır. Bu görünüm, gerçek veri beklemesinin yerine geçmez.
- Canlıda yapılan bir HTTP ölçümünde ilk sağlık isteği yaklaşık 1,9 saniye, takip eden istekler yaklaşık 0,45–0,62 saniye sürdü. Ağ/TLS, servis ve veritabanı süreleri birlikte ölçüldü. Geliştirme sunucusundaki ilk sayfa derlemesi ayrıca gecikme yaratabilir.
- Yerelde, veri yanıtları kontrol edilen bir tarayıcı ölçümünde ilk pozisyon ekranı 5,2 saniyede, sonraki başvuru/profil geçişleri 0,19–0,38 saniyede açıldı. Bu ölçüm canlı veritabanı süresini kapsamaz; ilk derleme ve arayüz açılışını ayırmak için kullanıldı. Gezinme boyunca tek kimlik isteği yapıldı.

## Giriş ve kayıt incelemesi

- Mevcut masaüstü tasarımı korunur; mobilde tanıtım metni yerine marka ve ana sayfaya dönüş görünür. Form, sayfanın başında açılır.
- Giriş ekranı aday ve İK hesapları için ortaktır. Yeni kayıt yalnızca aday hesabı oluşturur; İK hesabının kurum yöneticisi tarafından tanımlandığı açıklanır.
- Şifre varsayılan olarak gizlidir; göster/gizle kontrolü ve şifre yöneticisi için otomatik doldurma bilgileri bulunur. Kayıt şifresi en az 8 karakterdir.
- Eksik veya geçersiz alanların yanında Türkçe açıklama gösterilir; odak ilk hatalı alana geçer. Sunucu hatasında bilgiler korunur ve tekrar denenebilir.
- İstek sırasında alanlar ve kayıt/giriş geçişi kilitlenir; yinelenen gönderim engellenir. Sayfadan ayrıldıktan sonra gelen cevap yönlendirme başlatmaz. Başarılı işlemde aday veya İK çalışma alanına geçilir.
- Ad ve e-posta alanlarının kenar boşlukları temizlenir; şifre aynen gönderilir. Sunucudaki kimlik doğrulama ve oturum güvenliği kuralları korunur.
- E-posta ile şifre sıfırlamanın gerçek gönderimi için yukarıdaki SMTP yapılandırması halen gereklidir.
- Doğrulama: 4 yeni giriş/kayıt kullanılabilirlik senaryosu dahil 50 tarayıcı testi geçti. 320, 390, 768 ve 1440 pikselde taşma kontrol edildi. Kod denetimi ve üretim derlemesi geçti; testler ayrı SQLite veritabanında çalıştırıldı.

## Adayın pozisyon, CV ve analiz akışı incelemesi

- Üç aşama korunur. İlan seçiminden sonra CV alanı ve analiz butonu önceliklidir; ön yazı, taslak ve hazırlık seçenekleri ana işlemin altında açılır. Taslak/kayıtlı ilan kısayolları ilk aşamada görünür.
- Aşama değişince odak ve görünüm yeni aşamanın başlığına alınır. Mobilde ilan listesinin ardından aynı yönergeleri tekrarlayan büyük yardımcı kart gizlenir.
- Seçilen dosyanın adı ve boyutu gösterilir. Desteklenmeyen uzantı, boş dosya ve boyut sınırı hataları sunucuya yüklemeden açıklanır. Sunucudaki dosya içerik denetimleri korunur.
- Kayıtlı CV alanının yükleme, boş liste ve hata durumları ayrıdır. Liste yüklenemediğinde sayfadan ayrılmadan yeniden denenebilir; yeni dosya yükleme seçeneği kullanılabilir.
- İşlem sürerken form alanları kilitlenir. Analiz, taslak ve başvuru gönderimlerinde eşzamanlı tekrar gönderim engellenir. Analiz isteği başarısız olursa yüklenen CV korunarak yeniden denenebilir.
- Sonuçta puanın 100 üzerinden metinsel eşleşmeyi gösterdiği açıklanır. Eşleşmeyen yetkinlikler adayın sahip olmadığı beceriler olarak sunulmaz; CV’de kanıt bulunamadığı belirtilir. CV’yi geliştirmek ve tekrar analiz etmek için kısa yönlendirme bulunur.
- Analiz sırasında başvuru gönderilmez. Sonuç ekranındaki ayrı gönderim işlemi ve başvuru sonrası takip bağlantısı korunur.
- Doğrulama: pozisyon akışına ait 7 senaryo dahil 53 tarayıcı testi geçti. 320, 390, 768 ve 1440 pikselde analiz sonucu taşma kontrolü yapıldı; mobil CV seçimi görsel olarak incelendi. Kod denetimi ve üretim derlemesi geçti.

## Başvurularım incelemesi

- Liste kartlarında başvurunun güncel aşaması ve o aşamada izlenebilecek adım öne çıkar. Kaydedilen CV puanı ikincil bilgi olarak, metinsel eşleşme açıklamasıyla gösterilir.
- Başvuru bulunmaması ve seçilen filtrede sonuç bulunmaması ayrı açıklanır. Boş filtre tek işlemle kaldırılabilir; gösterilen kayıt sayısı toplam başvuru sayısı olarak sunulmaz.
- Yenileme hatası mevcut listeyi silmez; güncel olmayabileceği belirtilir. Yeniden deneme ilk sayfayı yükler. Önceki başvuruları yüklemenin hatası ayrı tutulur; filtre değiştirilince eski isteğin hatası yeni listeye taşınmaz.
- Detay ekranında durum, mesajlar, görüşmeler ve CV analizi için bölüm bağlantıları bulunur. Geri çekme bölümü, mevcut durum ve değerlendirmelerin ardından gösterilir; onay ve gerekçe süreci korunur.
- İptal edilen değerlendirmenin gerekçesi, başvuru gerçekten geri çekilmediyse geri çekmeye bağlanmaz.
- Kod denetimi ve üretim derlemesi geçti. Genel tarayıcı çalıştırmasında 54 senaryo geçti; yeni testlerdeki iki alan seçicisi düzeltilerek Başvurularım için 3 senaryo ayrıca tekrar çalıştırıldı. 320, 390, 768 ve 1440 pikselde liste taşması kontrol edilir.

## Kalan dört arayüz alanının incelemesi

- İK panosunda seçili ilana göre sıradaki işlem açıklanır. Karşılaştırma seçimi korunur; boş seçim alanı daha az yer kaplar. İlan kartları taslak/yayında/kapalı durumuna göre sonraki adımı açıklar ve ilgili başvurulara doğrudan bağlantı verir. Boş filtre için tüm ilanları gösterme işlemi bulunur.
- Profilin üstünden mevcut form kaydedilebilir; mesleki özet, projeler, sertifikalar, diller ve paylaşım bölümüne klavyeyle kullanılabilen bağlantılar vardır. Sunucu hatasında odak hata mesajına geçer. Kaydedilen profili önizleme ve kaydedilmemiş değişiklikleri bırakma kuralları korunur.
- CV kütüphanesinde yükleme, hata ve hazır durumları ayrıdır. Dosya biçimi, boş dosya ve boyut sınırı yüklemeden kontrol edilir. Yükleme/adlandırma/silme sunucuda tamamlanıp listeyi yenileme başarısız olursa işlem başarılı olarak belirtilir; listeden bilinen sonuç gösterilir ve yalnızca liste yeniden yüklenir.
- Bildirimlerde eski kayıtları yükleme hatası ana liste hatasından ayrıdır; yeniden deneme doğru sayfayı yükler. Boş filtre temizlenebilir, liste güncellenirken durum açıklanır. Okunma kayıtları ile mesaj okundu bilgisi ayrı kalır.
- Mülakat listesinde yenileme, yükleme ve eski kayıtları yeniden yükleme seçenekleri bulunur. Boş görünüm açıklaması yaklaşan/geçmiş/iptal edilmiş seçimine göre değişir. Mevcut katılım yanıtı ve takvim işlemleri korunur.
- Rapor filtreleri düzenlenip uygulanmadığında eski raporun CSV/PDF olarak indirilmesi engellenir ve gösterilen raporun önceki seçime ait olduğu açıklanır. Geçersiz tarih aralığı mevcut raporu silmez; hata alanına odaklanılır.
- Ortak arayüzde dar ekranlarda yazı boyutu, işlem hedefleri, uzun metinlerin satır kırılması ve azaltılmış hareket tercihi düzenlendi. İK aşama penceresinin klavyeyle kapatılması ve kayıt yapmadan iptali kontrol edilir. Hiçbir yeni iş modülü veya veritabanı değişikliği eklenmedi.
- Doğrulama: 64 tarayıcı senaryosu geçti. Son buton stili düzenlemesinden sonra ilgili 8 senaryo yeniden geçti. Kod denetimi ve üretim derlemesi başarılı. Sekiz aday/İK sayfası 320, 390, 768 ve 1440 pikselde taşma açısından kontrol edildi; mobil ekran görüntüleri incelendi. İşlem testleri ayrı test veritabanında çalıştırıldı.

## Onaylanan aday gezintisi ve tasarım notları

- Aday giriş/kayıt sonrası `/aday/ozet` ekranına gider. Karşılama adı doğrulanmış oturumdan alınır; profil kaynağı yüklenirken de adayın adı görünür. Pozisyon listesine açıkça “Pozisyonlar” üzerinden geçilir.
- Aday alanındaki CvDoJo amblemi özete gider. Zaten özet açıkken amblem bu ekranın verilerini yeniden yükler; oturum kapanmaz ve tanıtım sayfasına gidilmez. İK amblemi İK panosuna döner. Kamuya açık sayfalardaki marka bağlantısı ana sayfaya gitmeye devam eder.
- Adayın adına tıklandığında `/aday/profil/onizleme` açılır. Bu ekran yalnızca oturum sahibinin kaydedilmiş profilini gösterir; düzenleme alanı yoktur. Düzenleme “Profilim” bölümündedir. Paylaşım kapalı olduğunda da aday kendi profilini görebilir.
- Mülakatlar ve başvuru taslaklarında başvuru listesine dönüş bağlantısı her zaman üstte görünür; boş listeye bağlı değildir.
- Yeni şifreler en az 8 karakter (alan üst sınırı olmadan), küçük harf, büyük harf, rakam ve özel karakter koşullarını karşılar. Kayıt, değiştirme ve sıfırlamada canlı koşul listesi ve sunucu doğrulaması aynıdır; Türkçe harfler desteklenir. Mevcut giriş şifreleri değiştirilmez ve girişe yeni karmaşıklık zorunluluğu uygulanmaz. Şifre alanlarına ait doğrulama cevaplarında ham girdi geri döndürülmez.
- İK ilan kartlarında özet metinler sınırlı satırda ve ilk dört yetkinlikle gösterilir; diğer yetkinliklerin sayısı belirtilir. Kartların ilk görünümde genişliği ve yüksekliği eşittir. Tam ilan düzenleme ve geçmiş ekranlarında erişilebilir; geçmiş açıldığında ayrıntı için alan genişleyebilir.
- Bildirim merkezi sade filtre paneli, tür simgesi, belirgin okunmamış göstergesi, tarih ve ilgili kayda gitme işlemiyle düzenlendi. Okundu ve toplu okundu işlemlerinin kapsamı korunur; bildirim sayısı ile hesap genelindeki okunmamış sayısı ayrı açıklanır.
- Tarayıcı testleri için eski kayıtları içeren yalnızca `work/browser-verification.db` arşivlendi ve boş test veritabanıyla yeniden başlandı. Gerçek veritabanı ve hesap şifreleri değiştirilmedi.
- Doğrulama: 70 tarayıcı senaryosu geçti. Mevcut 96 sunucu testi ve yeni 12 şifre politikası testi başarılı; eski şifrelerle giriş ayrıca doğrulandı. Kod denetimi ve üretim derlemesi geçti. Kart ölçüleri farklı metin uzunluklarıyla 1440, 768 ve 390 pikselde; bildirim ve dört bağlantılı aday başlığı 320, 390, 768 ve 1440 pikselde kontrol edildi.

## Sunum akışı

1. Aday hesabında pozisyon seçin, CV'yi seçin/yükleyin ve analiz sonucunu gösterin. Başvurunun ayrıca onay gerektirdiğini açıklayın.
2. Başvuruyu gönderip aynı kaydın takip ekranını açın.
3. İK hesabında ilgili pozisyonu filtreleyin, adayı inceleyin ve değerlendirme veya görüşme işlemini gösterin.
4. Başvuru geçmişi ve raporla sürecin takibini gösterin. Son ekran görüntülerini yayımlanmış aynı sürümden alın.

## Son sadeleştirme ve geri dönüş noktası

- Aday özetinde tek başlangıç işlemi ve üç ana aşama bulunur. Bekleyen görevler varsa öne çıkar; bildirim ve hazırlık ayrıntıları açılabilir bölümde kalır. Veri hataları boş durum olarak gizlenmez.
- Pozisyon, CV ve özel analiz akışında her aşamada bir ana işlem öne çıkar. Analiz açıklamaları açılabilir; başvuru ayrıca açıkça gönderilir.
- Başvuru listesi aşamayı ve sonraki adımı gösterir; puan ve kanıtlar detay ekranında bulunur. Profilin ikincil işlemleri açılabilir bölümde toplanır.
- İK panosunda ilk filtre ilandır. Karşılaştırma araçları ilk aday seçilince açılır. Karar ekranında yinelenen ana işlem kaldırılmıştır.
- Özet açılışı, logoyla özete dönüş, salt okunur isim önizlemesi, mülakat geri bağlantıları, şifre kuralları, eşit ilan kartları ve bildirim düzeni korunur. Yeni iş modülü veya şema değişikliği eklenmemiştir.
- Doğrulama: 74 tarayıcı testi, kod denetimi ve üretim derlemesi geçti. Canlı kontrol geçici, yalnızca doğrulamaya ait hesaplarla yapılır; mevcut kullanıcı kayıtları değiştirilmez. Temizleme koruması ilgisiz kullanıcı kaydını koruyan ayrı bir bellek içi veritabanı testiyle doğrulandı.
- Değişiklik öncesi sürüm: `before-final-simplification-20261216` etiketi ve `backup/before-final-simplification-20261216` dalı, `1a43cec0230c57b8c5ce6a9d9f572516a43552c7` commitine işaret eder. Yayın sonrası geri dönüş, sadeleştirme commitini `git revert` ile geri alıp normal CI/CD üzerinden yayımlayarak yapılmalıdır; force push gerekmez.
- SMTP hizmeti henüz sağlanmadığından gerçek e-posta teslimi bu doğrulama kapsamına dahil değildir.
