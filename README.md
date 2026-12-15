# CvDoJo (CV-ANAL-Z)

CV analizi, işe hazırlık ve mesleki değerlendirme platformu. Next.js / React arayüzü ve FastAPI / SQLAlchemy API katmanı kullanılır.

Son kullanım düzenlemeleri, doğrulama kapsamı ve dış hizmet gerektiren ayarlar: [Kullanıma hazırlık kontrolü](docs/kullanima-hazirlik.md).

## Yerel kurulum (PowerShell)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Python ortamı yoksa önce Python 3.12 veya üzeriyle `py -m venv .venv` çalıştırın.
Yeni bir terminalde:

```powershell
cd frontend
npm ci
$env:API_INTERNAL_URL = 'http://127.0.0.1:8010'
npm run dev
```

Uygulama: http://localhost:3000. API adresi tarayıcıya açılmaz; `/api` üzerinden aynı kaynaktan yönlendirilir.

Bu bilgisayarda yerel ve canlı site ortak PostgreSQL kullanacak şekilde yapılandırılmıştır. Yerel bağlantı bilgisi Git ve OneDrive dışında `%LOCALAPPDATA%/CvDoJo/database.json` içinde tutulur. Açık `DATABASE_URL` ortam değişkeni bu ayardan önceliklidir; testler kendi veritabanlarını kullanır. Vercel bu yerel dosyayı okumaz. Yerel site üzerinden yapılan gerçek işlemler de canlı kayıtlara işlenir. Bu ayar veya ortam değişkeni bulunmayan yeni kurulumlarda SQLite kullanılır.

## Hesap yönetimi

Adaylar giriş ekranından hesap oluşturabilir. İK hesabı sunucuda, şifreyi ekrana yazdırmadan oluşturulur:

```powershell
cd backend
.\.venv\Scripts\python.exe -m scripts.create_recruiter
```

Önceki SHA-256 parola biçimi kabul edilmez. Eski hesapların şifrelerini yönetici aracılığıyla yenileyin veya yeni kurumsal hesap tanımlayın. Mevcut başvuru ve sınav verileri silinmez. Yeni kurulumda hesap, ilan veya başvuru otomatik oluşturulmaz. İlanlar İK panelinden yayımlanır.

## Aday ve İK iş akışları

- Adayın ana akışı üç aşamadır: pozisyon seçimi, CV seçimi veya yükleme ve özel analiz sonucu. Analiz işlemi başvuru oluşturmaz; aday sonuç ekranındaki **Başvuruyu gönder** işlemiyle ayrıca onay verir. Ana menü Pozisyonlar, Başvurularım ve Profilim olarak düzenlenmiştir; CV kütüphanesi ve hesap ayarları profil altında bulunur.
- İK akışı ilan seçimi, aday inceleme ve karar veya görüşme planlama etrafında düzenlenmiştir. Aday detayında özet, karar ve görüşme, mesajlar ve geçmiş ayrı bölümlerdedir. Analiz dayanakları ve ek değerlendirmeler ihtiyaç olduğunda açılır. Bölüm bağlantıları ve bildirimler ilgili alanı açar; seçilen detay bölümü sayfa yenilendiğinde korunur.
- İK ilanlarında çalışma biçimi, istihdam türü, son başvuru tarihi ve tercih edilen yetkinlikler tanımlanabilir. Süresi dolan ilanlara yeni başvuru alınmaz. Tercih edilen yetkinlikler CV puanına eklenmez.
- Adaylar CV seçimini ve ön yazısını kendi hesaplarında taslak olarak saklayıp daha sonra gönderebilir. Taslak bir başvuru değildir; gönderim sırasında güncel ilan koşulları yeniden kontrol edilir.
- İK değerlendirmelerinde teknik yetkinlik, iletişim ve problem çözme için 1–5 puan ve somut gözlem kaydedilebilir. Bu kayıtlar başvuru aşamasını veya CV puanını kendiliğinden değiştirmez.
- Görüşmeler `.ics` dosyasıyla takvime aktarılır. Tarih değiştiğinde veya görüşme iptal edildiğinde güncel dosya tekrar indirilip takvim uygulamasına aktarılmalıdır; sürekli takvim eşitlemesi yapılmaz.
- İK raporları tarih ve pozisyonla filtrelenebilir; süreç özeti, aşama dağılımı, bekleyen işler ve pozisyon karşılaştırması gösterilir. Rapor bağlantıları seçilen tarih, aşama ve pozisyonu başvuru listesine taşır. Excel uygulamalarında açılabilen CSV çıktısı ve tarayıcının yazdırma penceresinden PDF kaydetmeye uygun görünüm bulunur. Tarihler Türkiye saatine göre başvuru tarihini filtreler. Geçmişte kaydı tutulmamış süreler ölçülmüş gibi gösterilmez; teklif sayısı işe başlayan kişi sayısı değildir.

## E-posta ve hesap ayarları

Hesap ayarlarında mevcut şifreyle şifre değiştirilebilir; işlem tüm mevcut oturumları kapatır. E-posta doğrulama ve unutulan şifre bağlantıları için `backend/.env.example` içindeki `PUBLIC_APP_URL` ve `SMTP_*` değişkenlerini sunucu ortamında tanımlayın. Örnek dosya kendiliğinden yüklenmez; gizli değerleri Git'e eklemeyin. SMTP hizmeti henüz yapılandırılmadığında arayüz bunu açıkça belirtir ve e-posta gönderme işlemini açmaz.

SMTP bağlantısı STARTTLS veya SSL kullanır. Kullanıcı adı tanımlanırsa SMTP şifresi de gereklidir. Üretimde `PUBLIC_APP_URL` HTTPS olmalıdır. Bağlantılar süreli ve tek kullanımlıktır; şifre sıfırlama bağlantısının kullanımı mevcut oturumları kapatır. Yapılandırma kontrolü hizmetin erişilebilirliğini garanti etmez; canlıya almadan önce sağlayıcı üzerinden gerçek teslimatı doğrulayın.

## Doğrulama

GitHub Actions, `main` gönderimlerinde ve pull request'lerde backend testlerini, PostgreSQL şema kontrolünü, frontend derlemesini ve tarayıcı testlerini çalıştırır. İki kontrol de başarılıysa yalnızca `main` production'a yayımlanır. Yayın kimliği kısa ömürlü OIDC ile alınır; GitHub'a kalıcı Vercel token'ı veya production veritabanı şifresi eklenmez. Ayrıntılar: [CI/CD rehberi](docs/ci-cd.md).

```powershell
# backend klasöründe
.\.venv\Scripts\python.exe -m pytest tests -q
.\.venv\Scripts\python.exe -m pip_audit
# frontend klasöründe
npm run lint
npm run build
npm audit
npm run test:e2e
```

Tarayıcı testleri ayrı SQLite veritabanı ve 3010/8011 portlarını kullanır; gerçek başvuru kayıtlarına dokunmaz. İlk kez çalıştırmadan önce `npx playwright install chromium` gereklidir.

## Güvenlik ve işletim

- Parolalar Argon2 ile saklanır. Oturum 30 dakika geçerlidir; HttpOnly ve SameSite=Strict çerez kullanılır. Çıkış sunucudaki oturumu da iptal eder. Şifre değişirse mevcut oturumlar geçersiz olur.
- İK işlemleri rol kontrolü gerektirir. Aday yalnızca kendi e-postasıyla işlem yapabilir ve kendi sınavlarına erişebilir.
- Yazma istekleri kaynak ve özel istek başlığı kontrolünden geçer. Tek süreçte istek sınırlaması uygulanır.
- CV yükleme 5 MB, PDF 30 sayfa ve çıkarılan metin 100.000 karakterle sınırlıdır. DOCX açılım boyutu kontrol edilir. Dosyalar rastgele adlarla, herkese açık dizinin dışında saklanır.
- Adayın Python/JavaScript kodu uygulama sunucusunda çalıştırılmaz. Yeni sınavlar bu soruları içermez. Önceden oluşturulmuş kod sorulu sınavlar yalıtılmış değerlendirme servisi kurulana kadar teslim edilemez.
- Otomatik puanlar yetkinlik eşleşmesi ve metin/kavram karşılaştırmasına dayanır. Psikometrik geçerlilik veya kesin işe uygunluk iddiası taşımaz; insan değerlendirmesi gerekir.

Üretimde `backend/.env.example` değişkenlerini ortam veya gizli anahtar yöneticisinden tanımlayın; dosya otomatik yüklenmez. `APP_ENV=production`, en az 48 karakter rastgele `JWT_SECRET` ve gerçek HTTPS kaynak adresleri zorunludur. Vercel dışında `ALLOWED_HOSTS` tanımlayın. Next.js `/api` geçişi `API_INTERNAL_URL` değerini her istekte sunucuda okur; bu adres derlemeye veya tarayıcıya eklenmez. Vercel üzerinde değeri servis binding'i otomatik sağlar; elle tanımlamayın.

Vercel çoklu servis kurulumu, PostgreSQL hazırlığı ve yayın öncesi adımlar için [dağıtım rehberine](docs/vercel-deployment.md) bakın. Yerel SQLite dosyası Vercel'e yüklenmez ve PostgreSQL'e kendiliğinden taşınmaz.

Canlıya çıkmadan önce HTTPS, paylaşımlı hız sınırlaması, disk/backup şifreleme, zararlı belge taraması, kişisel veri saklama-silme politikası, e-posta doğrulama, parola yenileme ve İK için çok faktörlü doğrulama kurulmalıdır. Bunlar bu yerel uygulamada tamamlanmış değildir. SQLite yerel çalışma içindir; PostgreSQL geçişi ve şema yönetimi ayrıca planlanmalıdır. Güvenlik taramalarının temiz olması sızma testi yerine geçmez.


## Açıklanabilir CV analizi

Adayın başvuru sonucunda ve İK aday detayında “Puanın arkasında ne var?” bölümü bulunur. Gereksinimler doğrudan metinsel kanıt, ilişkili teknolojiden çıkarım ve CV’de kanıt bulunamaması olarak ayrılır. Her eşleşmede gerçek CV alıntısı, vurgulanan ifade ve çıkarılan metindeki satır numarası gösterilir. Satır numaraları PDF sayfa koordinatı değildir.

Mevcut puanlama korunur: %70 eşleşen gereksinim oranı ve %30 kelime/kelime grubu kosinüs benzerliği. İlişkili teknolojilerden yapılan çıkarımlar ayrıca belirtilir; bu bir beceri seviyesi doğrulaması değildir. Metinde geçmeyen beceri adayda yok sayılmaz. Olumsuz veya öğrenme hedefi içeren ifadeler için insan incelemesi gerekir.

Eski puanlar değiştirilmez. CV ve değerlendirmeye esas ilan koşullarıyla hesaplanan sonuç kayıtlı puanla uyuşmazsa arayüz iki sonucu açıkça ayırır. Açıklamalar yalnızca başvuru sonucunda ve yetkili İK detayında döner; toplu başvuru listesinde hesaplanmaz.

## İK aday karşılaştırması

Aday panosunda pozisyon filtresiyle aynı ilana başvuran adayları bulun. Kartların Karşılaştır kutularını kullanarak 2 veya 3 başvuru seçin ve Seçilenleri karşılaştır bağlantısını açın. Seçim sırası sütun sırasını belirler; sayfa yenilendiğinde seçim URL üzerinden korunur.

Karşılaştırma kayıtlı CV uyumu, yetkinlik ve metin puanlarını; sınav durumunu; birleşik puanı; başvuruya esas ilan koşullarına ait CV alıntılarını ve görüşmede doğrulanabilecek soruları yan yana gösterir. Atanmamış veya tamamlanmamış sınavlar sıfır puandan ayrılır. Adaylar otomatik sıralanmaz. Sınav kapsamı farklı olabileceği için puanlar tek başına eşdeğer ölçüm kabul edilmemelidir.

POST /applications/compare yalnızca İK rolüne açıktır. Sunucu 2–3 farklı adaya ait benzersiz başvuru, geçerli kimlikler ve aynı pozisyon koşullarını doğrular. Yanıtta tam CV metni ve iletişim bilgileri taşınmaz; yalnızca gerekli karşılaştırma alanları ve kanıt alıntıları döner. Bu işlem mevcut başvuruları, puanları veya aşamaları değiştirmez.

## İK görüşme notları ve karar gerekçeleri

Aday detayındaki Görüşme notları ve karar gerekçeleri bölümünden görüşme notu, güçlü yönler, doğrulanacak konular, değerlendirme kararı ve gerekçe eklenebilir. İlerletme önerisi, ek değerlendirme veya olumsuz değerlendirme seçildiğinde en az 10 karakterlik karar gerekçesi zorunludur. Başvuru aşaması ayrı yönetilir; görüşme kaydı aşamayı veya puanları otomatik değiştirmez.

Kayıtlar yalnızca İK rolüne açıktır. Yazar kimliği oturumdan, yazar adı ve oluşturulma zamanı sunucudan alınır. Arayüzde tarihler Europe/Bucharest saat diliminde gösterilir; veritabanı zamanı UTC'dir. Önceki değerlendirmeler korunur; güncelleme yeni bir kayıtla yapılır. Düzenleme ve silme uç noktaları sunulmaz. Bu, veritabanı yöneticisine karşı değiştirilemezlik garantisi değildir.

GET /applications/{id}/reviews en yeni kayıtları önce döndürür; varsayılan sayfa boyutu 20, üst sınırı 50'dir ve before_id ile eski kayıtlara geçilir. POST /applications/{id}/reviews form uzunluklarını ve karar gerekçesini doğrular. İstemcinin gönderdiği yazar veya tarih alanları reddedilir. Aynı request_id ile aynı kullanıcı, başvuru ve içerik tekrar gönderildiğinde mevcut kayıt döner; böylece ağ hatası sonrası tekrar deneme mükerrer kayıt üretmez.

Görüşme kayıtları aday sonuçlarına ve toplu aday listesine eklenmez. İK kullanıcıları mevcut uygulamanın rol kapsamı içinde diğer İK kullanıcılarının kayıtlarını okuyabilir. Form taslağı tarayıcı depolamasına yazılmaz; kaydedilmemiş metin sayfadan ayrılınca korunmaz. Yeni recruiter_reviews tablosu başlangıçta eklenir; mevcut başvuru verileri değiştirilmez.

## Başvuru süreç geçmişi

Aday detayındaki zaman çizelgesi, başvurunun sistemde oluşturulma tarihini, kaydedilen aşama değişikliklerini ve mevcut görüşme değerlendirmelerini en yeni işlem üstte olacak biçimde birlikte gösterir. Geçmişi bulunmayan eski aşamalar için geriye dönük kayıt veya gerekçe üretilmez.

Kart sürükleme ve aşama açılır listeleri gerekçe penceresini açar. Değişiklik ancak en az 10 karakterlik gerekçe kaydedildiğinde uygulanır. Kaydı yapan kullanıcı ve saat sunucudan belirlenir. Aşama güncellemesi ve stage_transitions kaydı aynı işlemde saklanır; kayıt başarısızsa aşama değişikliği de kalıcı olmaz. Ekrandaki expected_stage artık güncel değilse işlem 409 ile reddedilir. Aynı request_id ile başarılı işlemi tekrar göndermek ikinci geçmiş kaydı oluşturmaz veya aşamayı geriye almaz.

Başvuruya sınav atandığında yapılan Sınav aşamasına geçiş de işlemi yapan İK kullanıcısı ve otomatik açıklamasıyla kaydedilir. Yeni bir geçiş oluşturmayan tekrar işlemler geçmişi çoğaltmaz. Değerlendirme ekranı veya karşılaştırma puanları değiştirilmez.

GET /applications/{id}/timeline yalnızca İK rolüne açıktır; varsayılan 20 ve en fazla 50 kayıt döner. Cursor başvuruya bağlıdır; aynı zaman damgasına sahip kayıtlar için de tutarlı sıralama uygulanır. Güncellenen PATCH /applications/{id}/stage gövdesi stage, expected_stage, reason ve request_id alanlarını gerektirir. Doğrudan SQL ile yapılan bakım işlemleri uygulama geçmişini otomatik oluşturmaz.

Normal API istekleri, geçerli imzalı oturum kimliğine göre kullanıcı bazında sınırlandırılır; geçersiz veya eksik çerezlerde IP tabanlı sınır uygulanır. Giriş ve kayıt denemeleri kullanıcı çerezinden bağımsız olarak IP bazında sınırlandırılmaya devam eder. Çağıranın proxy başlıkları kimlik kaynağı kabul edilmez. Üretimde paylaşımlı ve çok süreçli hız sınırlaması ayrıca kurulmalıdır.


## İlan yaşam döngüsü ve başvuru koşullarının korunması

İK > İlanlar ekranında yeni kayıtlar taslak olarak açılır. Taslak, açıklama ve yetkinlikler tamamlanmadan kaydedilebilir. Yayına almak için en az 20 karakter açıklama ve en az bir yetkinlik gerekir. İzin verilen akış: Taslak → Yayında → Kapalı; kapalı ilan yeniden yayımlanabilir. Yayınlanmış ilan taslağa geri alınmaz. İlan silinmez; mevcut adaylar korunur.

İlan düzenleme ve durum değişiklikleri en az 10 karakter gerekçe, expected_version ve request_id ile gönderilir. Yetkili İK kullanıcısı, tarih, önceki/sonraki alanlar ve sürüm job_revisions geçmişine kaydedilir. Eski ekranla güncel ilanın üzerine yazma reddedilir. POST /jobs taslak oluşturur; PATCH /jobs/{id} tam form alanlarıyla düzenler. GET /recruiter/jobs tüm durumları yalnızca İK için listeler. GET /jobs yalnızca yayındaki ilanları döndürür. GET /jobs/{id}/history yalnızca İK içindir ve sayfalıdır.

Yeni CV başvurusu job_version alanını gerektirir. İlan kapalıysa veya adayın gördüğü sürüm değişmişse başvuru reddedilir. Dosya işlendikten sonra ilan durumu ve sürümü tekrar denetlenerek kabul işlemi, kapatma/düzenleme işlemleriyle aynı veritabanı kilidi üzerinden sıralanır. Kapalı ilan için yeni kişisel sınav da oluşturulmaz; mevcut başvurulara bağlı değerlendirmeler korunur.

Her yeni başvuruda ilanın başlığı, açıklaması, seviyesi, yetkinlikleri ve sürümü job_snapshot_json alanına alınır. CV açıklamaları, yetkinlik açığı ve başvuru sınavı bu koşulları kullanır. Sonradan yapılan ilan değişiklikleri eski puanı veya kanıt raporunu değiştirmez. Aday karşılaştırmasında farklı sürümlerin gereksinimleri birlikte gösterilir; bir başvurunun koşullarında bulunmayan gereksinim eksiklik sayılmaz.

Geçişte mevcut ilanların önceki görünürlüğü korunarak Yayında durumu atanır. Eski başvuruların özgün ilan koşulları geriye dönük bilinemez; o anki ilan bilgileri legacy etiketiyle korunur ve arayüzde bunun başvuru anı doğrulaması olmadığı belirtilir. Eski puanlar yeniden yazılmaz. Geçiş tekrarlanabilir; ilan/snapshot sütunlarını ekler ve bilinmeyen geçmiş için yalnızca Sistem geçişi başlangıç kaydı oluşturur. SQLite şema değişiklikleri açık bir işlem içinde yapılır.

## Aday başvuru takibi

Aday hesabıyla giriş yapan kullanıcı üst menüde Başvurularım alanına erişir. Başvurular en yeni kayıt üstte olacak şekilde, güncel aşama filtresi ve sayfalama ile listelenir. Aday kendi başvuru tarihini, CV uyumunu, ilan kapalı olsa da başvuru kaydını ve atanan sınava geçiş bağlantısını görür. Detayda kaydedilen CV analizi ile başvuruya esas ilan metni yeniden açılır. Süreç durumu salt okunurdur; güncellemeler Durumları yenile düğmesiyle yüklenir.

GET /candidate/applications ve GET /candidate/applications/{id} yalnızca aday rolüne açıktır. Sahiplik oturumdaki kullanıcı kimliğinden kontrol edilir; istekle gönderilen e-posta veya başvuru numarası yetki vermez. Diğer adayın kaydı ve bulunmayan kayıt aynı 404 yanıtını döndürür. Aday yanıtı açık alan listesiyle oluşturulur; İK notları, karar/aşama gerekçeleri, İK kullanıcı adları, birleşik işe alım puanı ve tam CV metni bu yanıta eklenmez.

Yeni başvurular candidate_user_id alanıyla doğrudan oturum hesabına bağlanır. Geçiş bir defa çalışır: o sırada mevcut olan hesaplarla e-posta eşleşmesi bulunan eski başvurular ilişkilendirilir. Eşleşmeyen içe aktarılmış kayıtlar otomatik sahiplenilmez; daha sonra aynı e-postayla hesap açılması bu kayıtları görünür yapmaz. Bu kayıtlar için yetkili incelemesi gerekir. Başvuruya bağlı sınav erişimi de kullanıcı kimliğini kontrol eder; kişisel değerlendirmeler mevcut hesap e-postası kapsamında kalır.

Geçiş yeni sahiplik sütunu ve indeksini ekler; mevcut CV, puan veya İK süreç verilerini değiştirmez. Testlerde başlangıç veritabanı conftest.py üzerinden herhangi bir uygulama importundan önce izole edilir. Tarayıcı testleri ayrı doğrulama veritabanını kullanır.

## CV kütüphanesi ve başvurmadan analiz

Aday alanındaki CV Kütüphanem bölümünde birden fazla CV eklenir, adlandırılır, çıkarılan metin önizlenir, orijinal dosya indirilir ve belge silinebilir. Belgeler kullanıcı kimliğine bağlı candidate_cvs tablosunda, orijinal içerikleriyle saklanır; herkese açık dosya adresi oluşturulmaz. Dosya içeriği değiştirilemez; güncel içerik yeni bir belge olarak yüklenir. Aynı dosyanın aynı hesaba yeniden yüklenmesi ikinci kopya oluşturmaz. Başka hesaptaki kopya hakkında bilgi verilmez.

Belge başına 5 MB; hesap başına 20 belge ve toplam 50 MB sınırı uygulanır. PDF, DOCX ve TXT desteklenir; mevcut imza, sayfa, açılım ve metin boyutu kontrolleri kullanılır. Gelen HTTP gövdesi Content-Length bulunmasa da 6 MB ile sınırlıdır. Kotanın eşzamanlı yüklemelerle aşılmasını önlemek için hesap satırı üzerinden işlem sıralaması yapılır. İndirmeler attachment, no-store ve nosniff başlıklarıyla sunulur; önizleme HTML çalıştırmadan düz metin gösterir. Üretim için mevcut zararlı dosya taraması, erişim, şifreleme ve saklama/silme politikası gereksinimleri devam eder.

CV Analizi bölümünde aday kendi belgesini ve yayındaki bir ilanı seçer. POST /candidate/cvs/{id}/analyze eşleşme, CV kanıtları ve analiz anındaki ilan koşullarını döndürür. Bu işlem Application kaydı, aday aşaması veya İK değerlendirmesi oluşturmaz. Sonuç yalnızca çalışma ekranında gösterilir; ayrı kalıcı analiz geçmişi oluşturulmaz. Tekrar analiz için aynı belge ve ilan yeniden seçilebilir.

Aday sonuçtan sonra ayrıca Bu CV ile başvur düğmesini kullanabilir. Normal başvuru ekranı da kütüphaneden belge seçmeyi destekler. POST /applications için tam olarak bir cv dosyası veya cv_id gerekir; belge sahipliği, kullanıcı, ilan durumu ve sürümü tekrar kontrol edilir. Başvuru kendi belge kopyasını ve metin/analiz koşullarını korur; kütüphaneden silmek gönderilmiş başvuruları silmez.

/candidate/cvs listeleme, yükleme, önizleme, indirme, adlandırma, silme ve analiz yolları yalnızca aday rolüne ve belge sahibine açıktır. İK hesabı kütüphaneyi okuyamaz. Yeni tablo eklenir; eski CV başvuruları otomatik kütüphane belgelerine dönüştürülmez.

### Adayın kendi CV’lerini karşılaştırması

Aday, **CV Kütüphanem → İki CV’yi karşılaştır** bağlantısıyla kendisine ait iki farklı belgeyi aynı yayımlanmış ilan ve sürüm üzerinden değerlendirir. Tablo toplam puanları, yetkinlik ve metin benzerliği katkılarındaki farkları, yeni/kaldırılan eşleşmeleri ve doğrudan/dolaylı kaynak cümlelerini gösterir. Farklar ikinci belgeden birinci belgenin değeri çıkarılarak hesaplanır. Sonuçlar geçicidir; analiz geçmişi veya başvuru oluşturulmaz. Başka adayların belgeleri erişilemez; kapalı veya sürümü değişmiş ilanla karşılaştırma reddedilir. Metin eşleşmesi doğrulanmış yetkinlik anlamına gelmez; dolaylı ve doğrudan eşleşmeler aynı yetkinlik puanını alır.

### Mülakat takvimi

İK, başvuru ayrıntısındaki **Mülakat takvimi** bölümünden 15–240 dakikalık çevrim içi, yüz yüze veya telefon görüşmesi oluşturur. Tarih, katılım bilgisi ve hazırlık notları adayla paylaşılır. Aday, **Mülakatlarım** sayfasında yaklaşan, geçmiş ve iptal edilen görüşmelerini; başvuru ayrıntısında ise o başvurunun görüşmelerini görür. Tarihler UTC olarak saklanır, arayüzde Türkiye saatiyle (UTC+3) gösterilir. Çevrim içi görüşmeler yalnızca kimlik bilgisi içermeyen HTTPS bağlantıları kabul eder; uygulama dış servislere davet/e-posta göndermez.

Görüşmeyi düzenleyen İK kullanıcısı ve aday için başvurular arasında saat çakışması kontrol edilir; uç uca oturumlar kabul edilir. Kullanıcı satır kilitleri eşzamanlı rezervasyonları sıralar. Güncelleme ve iptalde sürüm kontrolü, yeniden denemelerde işlem anahtarı kullanılır. Değişiklik gerekçesi ve önceki/sonraki bilgiler `interview_revisions` tablosunda değişmez geçmiş olarak korunur. Gerekçeler adaya görünür; kurum içi değerlendirme notları ayrı kalır. Sona eren/iptal edilmiş görüşmeler değiştirilemez; görüşme planlamak başvurunun aşamasını kendiliğinden değiştirmez. Yeni görüşmeler `interviews` tablosunda saklanır; tablolar uygulama açılışında mevcut veriler korunarak oluşturulur.

### Başvuruya özel mesajlaşma

Aday ve İK, başvuru ayrıntısındaki **Başvuruya özel iletişim** alanından yazışır. Konuşma yalnızca ilgili aday hesabına ve kurumun İK hesaplarına açıktır; aynı adayın diğer başvurularındaki mesajlar ayrı tutulur. Gönderen kimliği ve rolü sunucudaki oturumdan alınır. Mesajlar düz metin olarak gösterilir, 1–4000 karakterle sınırlıdır; gönderim sonrası düzenleme veya silme uç noktası bulunmaz. Dosya eki, e-posta veya uygulama dışına mesaj gönderimi yoktur. Aday hesabına bağlanmamış eski başvurularda gönderim kapalıdır.

Görünür sekmede konuşma 15 saniyede bir kontrol edilir; elle yenileme ve eski/yeni mesaj sayfalaması da desteklenir. Okunma bilgisi yalnızca ekranda görünen karşı taraf mesajları için açık bir istekle kaydedilir. Geçmişi getirmek tek başına okundu işareti oluşturmaz. Aday mesajlarında İK ekibinden birinin, İK mesajlarında ilgili adayın okuması karşı tarafa “Okundu” olarak yansır. Okuma kayıtları mesaj ve kullanıcı bazında tekilleştirilir; görünmeyen eski mesajlara toplu okunma damgası vurulmaz. Mesajlar `application_messages`, okunma kayıtları `message_reads` tablolarında tutulur. Gönderim anahtarları yinelenen istekleri tekilleştirir; kullanıcı başına dakikada 20 yeni mesaj sınırı veritabanı kilidiyle eşzamanlı isteklere karşı da uygulanır. Başvuru aşaması ve kurum içi değerlendirme notları mesajlaşmadan bağımsızdır.

### Aday profili ve proje vitrini

Aday, **Profilim** sayfasından mesleki başlığını, konumunu, özetini, GitHub/portföy bağlantılarını; en fazla 10 proje ve 10 sertifikayı yönetir. Projelerde adayın katkısı, rolü, en fazla 12 teknoloji ve isteğe bağlı kaynak kod/proje bağlantıları yer alır. Sertifikalarda veren kurum, isteğe bağlı veriliş tarihi ve belge bağlantısı bulunur. Gelecek tarihli sertifikalar kabul edilmez. Bağlantılar kimlik bilgisi içermeyen HTTPS adresleri olmalı; GitHub alanı yalnızca github.com/www.github.com bağlantılarını kabul eder. Uygulama bu adresleri sunucuda ziyaret etmez ve dosya yüklemez.

Profil varsayılan olarak İK ile paylaşılmaz. Aday paylaşımı açıp kaydettiğinde İK, ilgili başvurunun ayrıntısında güncel profili görebilir; herkese açık profil veya adaylar arası profil sorgulama bulunmaz. Paylaşım kapatıldığında sonraki sorgularda profil içeriği döndürülmez. İK görünümü güncel profildir; başvuru anındaki CV değerlendirmesi, puanlar ve aşama değiştirilmez. Proje ve sertifikalar aday beyanı olarak gösterilir, doğrulanmış kayıt olarak sunulmaz. Kaydedilen profili önizleme ve kaydedilmemiş değişiklikleri açıkça bırakarak yeniden yükleme desteklenir.

Profil tek belge olarak sürüm kontrolü ve işlem anahtarıyla kaydedilir; eski sekmelerin değişiklikleri sessizce üzerine yazılmaz. Eşzamanlı ilk kayıtlar aday satır kilidi ve benzersizlik kısıtıyla korunur. Profil verileri `candidate_profiles`, kayıt işlem anahtarları ve değişiklik içerikleri `profile_revisions` tablolarında tutulur. Alan kaldırma güncel profilden kaldırır; kayıt geçmişi ayrı korunur. Yeni tablolar uygulama açılışında mevcut veriler korunarak oluşturulur.

### Kaydedilen ilanlar ve takip listesi

Aday, **Pozisyonlar → İlanı kaydet** düğmesiyle ilanı takip listesine ekler; **Kaydettiğim ilanlar** bağlantısından listeye ulaşır. Her adaya en fazla 100 kayıt ayrılır. Tümü, henüz başvurulmayanlar, başvurulanlar ve yayından kalkanlar filtreleri ile sayfalama desteklenir. Başvuru bilgisi e-posta yerine oturumdaki kullanıcı kimliğine göre, aynı ilana ait en son başvuru üzerinden gösterilir. Kaydetme başvuru veya sınav oluşturmaz; kaydı kaldırmak daha önceki başvuruları etkilemez.

Yeni kayıt yalnızca yayımlanmış ilanlar için kabul edilir. Kayıt anındaki yayımlanmış ilan metni `saved_jobs.snapshot_json` içinde korunur. İlan hâlâ yayımdaysa güncel koşullar ve sürüm değişikliği bilgisi gösterilir. İlan kapatılır, yayından kalkar veya erişilemez olursa adayın önceden kaydettiği bilgiler gösterilir; sonraki kurum içi taslak düzenlemeler açığa çıkarılmaz. Bu ilanlarda analiz ve yeni başvuru bağlantıları gösterilmez. CV analizine geçiş güncel ilanı seçer; başvuru ve analiz sunucuda güncel durum/sürüm kontrollerine tabidir.

PUT/DELETE işlemleri aday ve ilan çiftine bağlı, yinelenebilir işlemlerdir. Aday satır kilidi kota ve eşzamanlı kayıtları korur; benzersizlik kısıtı aynı adaya aynı ilanın ikinci kopyasını engeller. Liste ve silme işlemleri yalnızca oturumdaki adayın kayıtları üzerinde çalışır. Yeni tablo uygulama açılışında mevcut kayıtlar korunarak oluşturulur.

### Başvuruyu gerekçesiyle geri çekme

Aday, kendi başvuru ayrıntısından **Başvuruyu geri çek** işlemini açar; İK ile paylaşılacak 10–2000 karakterlik gerekçesini yazar ve sonlandırmayı onaylar. İşlem başvuru, ön eleme, sınav, mülakat ve teklif aşamalarında kullanılabilir. Olumsuz sonuçlanmış veya zaten geri çekilmiş başvurularda yeni bir geri çekme işlemi yapılamaz. `geri_cekildi` sonlandırıcı bir aşamadır; İK bu aşamayı elle atayamaz veya kaydı yeniden aktif bir aşamaya taşıyamaz. Yeni bir başvuru, ayrı bir kayıt olarak mevcut başvuru kurallarına tabidir.

Geri çekme kaydı `application_withdrawals` tablosunda korunur; gerekçe, önceki aşama, zaman ve iptal sayıları hem adaya hem İK ekibine görünür. Aynı işlem anahtarıyla yeniden deneme ikinci kayıt veya ikinci geçmiş olayı oluşturmaz. Aşama beklenenden farklıysa kayıt reddedilir; aday güncel durumu inceleyerek yeniden onaylamalıdır. Genel süreç geçmişinde işlemi yapan aday ve gerekçe yer alır; diğer adayların kayıtları erişilemez.

Aşama değişikliği, geri çekme kaydı, gelecekteki/devam eden görüşmelerin iptali ve tamamlanmamış başvuru değerlendirmelerinin iptali tek işlemde kaydedilir. Görüşme iptalleri kendi değişiklik geçmişlerine de işlenir. Geçmiş görüşmeler, teslim edilmiş değerlendirmeler, CV dosyası ve puanları korunur; bağımsız hazırlık sınavları etkilenmez. Aday/İK mesajlaşması ve mevcut kayıtları inceleme devam eder. Başvuruya yeni görüşme veya sınav atanması ve sınav başlatma/sekme kaydı/teslim işlemleri sunucuda geri çekmeyle sıralanır; geri çekilmiş kayıt üzerinde yeniden başlatılamaz. Eşzamanlı aşama değişiklikleri eski ekranın üzerine yazmasını engelleyen koşullu güncellemelerle korunur.

### Uygulama içi bildirim merkezi

Aday ve İK panellerinde **Bildirimler** bağlantısı ile kişiye özel bir merkez bulunur. Aday, İK’dan gelen yeni mesajları, başvuru aşaması değişikliklerini ve mülakat güncellemelerini görür. İK kullanıcılarına aday mesajları, geri çekilen başvurular ve tamamlanan başvuru değerlendirmeleri bildirilir; başka bir İK kullanıcısının düzenlediği görüşme değişiklikleri ayrıca görüşmenin düzenleyicisine iletilir. Kullanıcının kendi yaptığı işlem için kendisine bildirim oluşturulmaz. Geri çekmenin otomatik görüşme iptalleri ayrı bildirimlerle tekrarlanmaz. Bağımsız hazırlık sınavları İK bildirimi üretmez.

Bildirimler `notifications` tablosunda, kaynak işlemle aynı veritabanı işlemi içinde kaydedilir. Alıcı/olay anahtarı benzersizliği ve kaynak işlem anahtarları yeniden denemelerin ikinci bildirim oluşturmasını engeller. Bu özellik devreye girdikten sonraki yeni işlemler bildirilir; geçmiş kayıtlara toplu bildirim üretilmez. Gönderimler uygulama içindedir; e-posta veya dış servise bildirim gönderimi yoktur. İK’nın iç aşama gerekçeleri, mesaj metinleri, puanlar ve katılım bağlantıları bildirim özetine kopyalanmaz.

Liste okunma durumu ve türüne göre filtrelenebilir; imleçle sayfalanır ve ilgili başvuru bölümüne bağlantı verir. Okunmamış sayacı görünür sekmede 30 saniyede bir ve pencere odağına dönüldüğünde kontrol edilir. Liste elle yenilenebilir. Tekli/toplu okundu işaretleme, konuşmanın mesaj okunma kayıtlarından bağımsızdır. Toplu işlem, son liste görüntüsünün üst kimliğini kullanır; sonradan gelen bildirimleri okundu saymaz. Bildirim alıcısı, güncel hesap rolü ve başvuru erişimi her sorguda denetlenir; başka kullanıcının bildirimi okunamaz veya değiştirilemez. Yeni tablo açılışta mevcut kayıtlar korunarak oluşturulur.


### Mülakat hazırlığı, katılım yanıtı ve İK çalışma alanı

Görüşme içeriği teknik görüşme, insan kaynakları görüşmesi veya proje sunumu olarak seçilebilir. Bu alan, çevrim içi/yüz yüze/telefon katılım biçiminden ayrıdır. Aday, başlamamış görüşmede katılımını onaylayabilir veya açıklaması ve isteğe bağlı uygunluk bilgisiyle başka saat talep edebilir. Talep tarihi kendiliğinden değiştirmez; İK yeniden planlamalıdır. Katılım yanıtı görüşme sürümüne bağlıdır ve plan güncellendiğinde yeniden yanıt gerekir. Aday yanıtları uygulama içi İK bildirimi oluşturur; SMTP gönderimi yapılmaz.

İK aday detayındaki görüşme kartından **Görüşme çalışma alanı** açılır. Kaydedilen CV özeti, ilan gereksinimleri, adayın katılım yanıtı ve paylaşılan hazırlık notları burada bulunur. CV eşleşmelerinden kurallarla hazırlanan soru taslakları seçilip düzenlenebilir; en fazla 20 soru, her soruya özel gözlem ve genel not kaydedilebilir. Sorular ile gözlemler yalnızca İK rolüne açıktır; adaya açık görüşme verilerine veya bildirim özetlerine eklenmez. Bu alan mevcut kurum kapsamındaki İK ekibi tarafından paylaşılır; kişisel, tek bir görüşmeciye ait gizli defter değildir.

İK notları `interview_worksheet_revisions`, aday yanıtları `interview_replies` tablolarında saklanır. Notlar sürümlenir; önceki kayıtlar İK tarafından incelenebilir. İşlem anahtarları ağ hatası sonrası aynı gönderimin çoğalmasını önler, sürüm denetimi eski sekmelerin yeni kaydın üzerine yazmasını reddeder. Kaydetme başvuru aşamasını, puanları veya görüşme planını değiştirmez. İptal veya geri çekme önceki özel notları silmez. Form otomatik kaydetmez; kullanıcı açıkça kaydetmelidir. Görüşme bağlantısı dış toplantı hizmetini açar; uygulama içinde görüntülü görüşme kaydı yapılmaz.
