# Çalışma alanı sadeleştirmesi ve veri tutarlılığı

19 Aralık 2026 tarihli yerel düzenlemeler. Geri dönüş için önceki sürüm `before-workspace-polish-20261219` etiketiyle korunur; etiket `814be9d` sürümünü gösterir.

## Değişiklikler

- İsimler Türkçe karakterlere uygun baş harf biçimine getirilir. Kayıt, aday hesap bilgileri, başvuru ve taslak kaydı ile elle hazırlanan ORM kayıtları aynı backend yardımcı işlevini kullanır. Formlarda odaktan çıkıldığında biçim düzeltilir. Eski kayıtlar API/arayüzde biçimlenir; toplu veri güncellemesi yapılmaz. İK kısaltması korunur.
- Başvuru listesinde aynı e-posta ve aynı ilan için birden çok kayıt varsa “Tekrarlayan başvuru”; farklı ilanlara ait başvurular varsa “Diğer başvurusu var” gösterilir. Hesaplar ad benzerliğiyle birleştirilmez, gerçek kayıt veya skor silinmez. Otomatik örnek veri üretimi kapalı kalır.
- Tablodaki tekrar eden görünür Aşama etiketi kaldırılır; select erişilebilir adını korur. CV uyumu tek satır rozet içindedir. Aday adındaki kutu ve İncele etiketi kaldırılır. Satırın işlem alanları dışındaki kısmı ayrıntıyı açar; karşılaştırma kutusu ve aşama seçimi kendi işlevlerini korur. Aday bağlantısı klavyeyle kullanılabilir.
- İlan kartları satır içinde eşit yüksekliğe ve alt aksiyon hizasına sahiptir. Açıklama ve başlıklar sınırlı satırda özetlenir; tam metne düzenleme ekranından ulaşılır. Geçmiş açıldığında komşu karta gereksiz yükseklik eklenmez.
- Aday ve İK ilanları aynı Job kaydı ve ortak serileştirme üzerinden sunulur. Çalışma biçimi ayrı alanda belirtilmişse konumdaki eski “/ Hibrit” gibi ekler ayıklanır; şehir ile çalışma biçimi çelişkili gösterilmez. Yeni kayıt/düzenleme girdileri de aynı şekilde normalize edilir. Eski başvuruların tarihsel ilan görüntüsü korunur.
- Bildirim merkezinin ana sayısı gerçekten yüklenmiş listedeki okunmamış kayıtlardır. Hesap genelindeki toplam ve tür filtresindeki toplam ayrıca belirtilir; sayfalama kapsamı gizlenmez. Üst zil hesabın tamamındaki okunmamışları gösterir. Liste yükleme ve okundu yanıtı bu sayacı doğrudan günceller; eski bir paralel sayaç isteği yeni sonucu ezemez. Merkez açıkken bağımsız sayaç sorgusu yapılmaz. Liste ve diğer sayfalardaki zil görünür sekmede 30 saniyede ve pencereye dönüldüğünde yenilenir. Okundu rozeti belirgindir. Mesaj okuma bilgisiyle bildirim okuma bilgisi birbirinden ayrı kalır.
- Aday ve İK ortak kullanıcı menüsü kullanır: profil, hesap ayarları ve oturum kapatma. Adayın profil bağlantısı salt okunur önizlemeye gider; düzenleme üstteki Profilim üzerinden yapılır. İK profil özeti mevcut hesap ayarlarında yer alır; ek rota veya yeni yetki oluşturulmaz. Menü Escape, dışarı tıklama ve sayfa değişiminde kapanır.
- Profil ekranının üstteki ikinci alt menüsü kaldırılır. CV bağlantıları tek yerde, bölüm bağlantıları tek sade içindekiler satırındadır. Masaüstünde başlık ve içindekiler çakışmadan sabitlenir; küçük telefonlarda içindekiler normal akıştadır. Pasif kaydet düğmesinin nedeni açık metinle açıklanır.
- Başvurularım kartlarında mevcut aşamayı gösteren sade çubuk vardır. Olumsuz ve geri çekilen sonuçlar tamamlanmış olumlu aşamalar gibi gösterilmez. Başlıkta tekrar eden ayrıntı bağlantısı kaldırılır; tek belirgin ayrıntı aksiyonu korunur. Mülakat ve taslak bağlantıları tek satırda doğrudan erişilir.
- Giriş ekranındaki alt ayırıcı ve boşluk düzenlenir. Önceki ortak footer ve geliştirici ibaresi tüm kök düzende korunur; ikinci footer eklenmez. Ortak başlık/marka bildirim sayfalarında da aynı yerleşimdedir.

## Kontrol

- Backend: 182 test geçti. Türkçe i/ı ve birleşik Unicode, eski veriyi değiştirmeyen görüntüleme, aday/İK ilan eşitliği ve sayfalı bildirim sayıları kapsanır.
- 18 aday/İK ekranı, 320/390/430/768 pikselde tarandı: 72 birleşimde taşma, küçük işlem alanı veya JavaScript hatası bulunmadı. Fiziksel telefon/Safari testi değildir.
- 93 tarayıcı senaryosunun genel çalıştırmasında kalan KVKK kapanış/kaydırma zamanlaması düzeltildikten sonra gizlilik, menü, tablo ve bildirim kontrolleri üçer kez tekrarlandı: 24/24 başarılı, kararsız test yok. Diğer 92 senaryo genel çalıştırmada başarılıydı.
- Kod denetimi ve son üretim derlemesi başarılı. Yerel `/api/health` ve `/api/jobs` yanıtları 200.
- Masaüstünde kısa/uzun metinli ilan kartlarının yükseklik ve aksiyon koordinatları eşit ölçüldü; geçmiş açıldığında komşu kartın büyümediği doğrulandı.

KVKK penceresi Escape veya düğmeyle kapanınca sayfa kaydırma kilidi aynı işlemde kaldırılır.

Bu çalışma şema geçişi gerektirmez. Gerçek kullanıcılar üzerinde yeni kayıt, silme veya toplu ad güncellemesi yapılmadı. Yayın durumu doğrulama tamamlandığında ayrıca bildirilir.
