# Aday çalışma alanının sadeleştirilmesi

21 Aralık 2026. Kapsam, aday arayüzünden seçilen özelliklerin kaldırılmasıdır. Profil, CV kütüphanesi, özel CV analizi ve İK işleyişi korunur.

- İki CV karşılaştırma sayfası ve tüm giriş bağlantıları kaldırıldı.
- Kaydedilen ilanlar sayfası, ilan kaydetme/kaydı kaldırma düğmeleri ve arka plan kayıt durumu sorguları kaldırıldı.
- Başvuru taslakları sayfası, kaydetme/devam etme/gönderme seçenekleri ve aday akışındaki taslak sorguları kaldırıldı. Eski `taslak` URL parametresi artık taslak yüklemez.
- Bağımsız aday mülakat sayfası ve değerlendirme listesi kaldırıldı. Pozisyondan bağımsız hazırlık sınavı başlatma seçeneği kaldırıldı.
- İlgili başvuru ayrıntısında görüşme, katılım yanıtı, değişiklik geçmişi ve atanan değerlendirme korunur. Değerlendirme, başvuru içindeki kendi bölümünden açılır; sınavın dönüş bağlantısı aynı başvuruya gider. Eski başvurusuz değerlendirmelerde dönüş başvuru listesine yapılır.
- Özet ekranındaki sıradaki görüşme bağlantısı ilgili başvurunun görüşme bölümüne gider. Ayrı takvim ve değerlendirme araç bağlantıları yoktur.
- Ana akış pozisyon → CV yükleme/seçme → özel analiz sonucu olarak kalır. Sonuçtan sonra açık bir gönderim işlemiyle başvuru yapılır. İsteğe bağlı ön yazı korunur; analiz sırasında başvuru oluşturulmaz.

Kaldırılan aday sayfaları: `/aday/analiz/karsilastir`, `/aday/kaydedilenler`, `/aday/taslaklar`, `/aday/mulakatlar`. Bu adresler artık 404 döner. Aday API istemcisindeki kullanılmayan yöntemler ve yalnız bu sayfalara ait bileşen/tipler temizlenmiştir.

Sunucu tarafındaki geçmiş veri ve uyumluluk uçları korunmuştur; bu çalışma veritabanı tablolarını veya kayıtlarını silmez, bir şema geçişi gerektirmez. İK ilan taslakları ve İK aday karşılaştırması bu kapsamda değildir.

Geri dönüş noktası: yerel `before-candidate-simplification-20261221` etiketi (`108e46c`). Bu belge tek başına GitHub gönderimi veya canlı yayın yapıldığı anlamına gelmez.

## Doğrulama

Yeni tarayıcı senaryoları kaldırılan adresleri, gezinmede ve arka planda kaldırılmış özelliklere istek yapılmadığını, ön yazının doğrudan başvuruya taşındığını ve görüşme/değerlendirmenin başvuru ayrıntısında kaldığını denetler. Mevcut görüşme planlama testi adayın başvuru ayrıntısına göre güncellenmiştir; katılım, başka saat isteği, yeniden planlama, iptal ve başka adaya ait kayda erişimin reddi kapsamda kalır.

Adayın dokuz ekranı 320, 390, 430 ve 768 pikselde incelenmiştir. 36 ekran/genişlik birleşiminde taşma, küçük işlem alanı veya JavaScript hatası bulunmamıştır. Kontrol Chromium benzetimidir; fiziksel telefon/Safari testi değildir.

Kod denetimi ve üretim derlemesi geçti. Genel tarayıcı çalıştırmasında 94 senaryodan 93’ü geçti; kaldırılan taslak girişini bekleyen gezinme testi yeni pozisyon bağlantısına göre güncellenip ayrıca başarıyla çalıştırıldı. Bu kontrol, eski taslak parametresi URL’de olsa da taslak isteği yapılmadığını da doğrular.
