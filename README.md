# CvDoJo (CV-ANAL-Z)

CV analizi, işe hazırlık ve mesleki değerlendirme platformu. Next.js / React arayüzü ve FastAPI / SQLAlchemy API katmanı kullanılır.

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

## Hesap yönetimi

Adaylar giriş ekranından hesap oluşturabilir. İK hesabı sunucuda, şifreyi ekrana yazdırmadan oluşturulur:

```powershell
cd backend
.\.venv\Scripts\python.exe -m scripts.create_recruiter
```

Önceki SHA-256 parola biçimi kabul edilmez. Eski hesapların şifrelerini yönetici aracılığıyla yenileyin veya yeni kurumsal hesap tanımlayın. Mevcut başvuru ve sınav verileri silinmez. Yeni kurulumda hesap, ilan veya başvuru otomatik oluşturulmaz. İlanlar İK panelinden yayımlanır.

## Doğrulama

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

Üretimde `backend/.env.example` değişkenlerini ortam veya gizli anahtar yöneticisinden tanımlayın; dosya otomatik yüklenmez. `APP_ENV=production`, en az 48 karakter rastgele `JWT_SECRET`, gerçek `ALLOWED_ORIGINS` ve `ALLOWED_HOSTS` zorunludur. Next.js `API_INTERNAL_URL` değerini derlemeden önce ayarlayın.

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
