# Hesap, footer, KVKK ve rapor kaldırma düzenlemeleri

## Kapsam

- İK menüsündeki Raporlar bağlantısı, `/ik/raporlar` sayfası ve stili, frontend API metodu ve `/recruiter/reports` backend uç noktası kaldırıldı. Eski adresler 404 döner. Mülakat takvimi ayrı `calendar.py` modülüne taşınarak korunur.
- Ortak kök düzende tüm sayfalara “Defne Ceylan tarafından geliştirildi” alt bilgisi eklenir. KVKK bilgilendirmesi footer'dan yeniden açılabilir. Ana sayfadaki mevcut marka satırı görsel olarak korunur; ortak footer tek genel alt bilgi alanıdır.
- İlk ziyarette yerel `dialog` penceresi gösterilir. “Okudum, kabul ediyorum” seçimi `localStorage` içindeki `cvdojo:kvkk-notice:v1` anahtarına `accepted` olarak kaydedilir. Aynı site kaynağında sonraki ziyaretlerde pencere kendiliğinden açılmaz. “Şimdi değil” veya Escape kabul kaydetmez. Tarayıcı depolamayı engellerse site kullanılabilir; sonraki ziyarette pencere tekrar açılabilir.
- Aday hesap ayarlarında ad, soyad, isteğe bağlı doğum tarihi ve telefon formu vardır. Mevcut değerler yüklenir. Eski birleşik adlar ekranda son sözcük soyad kabul edilerek ayrılır; kullanıcı açıkça kaydetmeden mevcut isimler topluca yeniden yazılmaz.
- Yeni şifreler en az 8 karakterdir; şifre alanlarına ait 128 karakter üst sınırı frontend ve backend'den kaldırıldı. Küçük harf, büyük harf, rakam ve özel karakter koşulları korunur. Mevcut giriş şifrelerine geriye dönük yeni koşul uygulanmaz. Şifre değişimi ve sıfırlama mevcut oturumları iptal etmeyi sürdürür. Genel istek boyutu ve kötüye kullanım korumaları kaldırılmaz.

## Hesap verileri ve güvenlik

`GET /account` yalnızca giriş yapanın kendi kaydını döndürür; `PATCH /account` aday rolüne açıktır. Kullanıcı ID'si, rolü veya e-postası bu formdan değiştirilemez. İK rolünün aday bilgisi güncellemesi 403, tanımlanmamış ek alanlar 422 döner. Ad ve soyad değişince `User.name` güncellenir ve aday üst menüsü oturum kapatılmadan yenilenir. Gönderilmiş başvuruların tarihsel aday adı otomatik olarak değiştirilmez.

Ad ve soyad ayrı ayrı en fazla 60, birlikte en fazla 120 karakterdir. Doğum tarihi 1900 yılından önce veya Türkiye'deki bugünün tarihinden sonra olamaz. Telefon alanı isteğe bağlıdır; doluysa 7–15 rakam ve izin verilen biçim işaretleri kontrol edilerek standart rakam/+ biçiminde saklanır. Eksik gönderilen isteğe bağlı alanlar korunur; açıkça boş gönderilen alanlar temizlenebilir. Doğum tarihi ve telefon CV puanlamasına eklenmez, genel oturum yanıtında veya diğer adayların hesaplarında gösterilmez.

`users` tablosuna `first_name`, `last_name`, `birth_date`, `phone` boş bırakılabilir sütunları eklendi. Migration tekrar çalıştırılabilir. Paylaşılan PostgreSQL bağlantısının canlı ilanlarla eşleştiği doğrulanıp şema hazırlandı; gerçek kullanıcıların alanları doldurulmadı, mevcut şifreler değiştirilmedi. Başka bir veritabanına yayın yapılırken önce `.venv/Scripts/python.exe -X utf8 -m scripts.init_database` komutu backend dizininden çalıştırılmalıdır.

## KVKK metninin tamamlanması gereken bilgiler

Bu teknik pencere, bilgilendirmenin okunduğuna dair tarayıcı tercihidir; sunucuda tutulmuş hukuki açık rıza ispatı olarak değerlendirilmez. Aydınlatma ile açık rıza ayrı süreçlerdir. [KVKK Kurumunun ilgili ilke kararı](https://www.kvkk.gov.tr/Icerik/8710/veri-sorumlulari-tarafindan-acik-riza-ve-aydinlatma-metinlerinin-ayri-ayri-duzenlenmesi-gerektigi-hakkinda-kisisel-verileri-koruma-kurulunun-18-02-2026-tarihli-ve-2026-347-sayili-ilke-kararina-iliskin-kamuoyu-duyurusu) bu ayrımı açıklar.

Proje sahibinden gerçek veri sorumlusu adı, başvuru e-postası ve varsa onaylı aydınlatma metni istendi. Bu bilgiler henüz verilmediği için kişi/kurum kimliği uydurulmadı. Kamuya açık metin bilgileri `KVKK_CONTROLLER_NAME` ve `KVKK_CONTACT_EMAIL` frontend sunucu ortam değişkenleriyle gösterilebilir. Gerçek işleme amaçları, hukuki dayanaklar, alıcı grupları ve saklama/başvuru süreçlerini kapsayan resmi metin, yayın öncesinde veri sorumlusunca tamamlanmalıdır. Footer'daki geliştirici adı kendiliğinden veri sorumlusu kimliği anlamına gelmez.

## Doğrulama kaydı

- 173 backend testi geçti; eksik gönderilen isteğe bağlı alanların korunması için hesap testleri ayrıca yeniden geçti.
- Şema geçişinin idempotent olması, eski verilerin korunması, aday/İK yetkisi, gelecekteki doğum tarihinin ve geçersiz telefonun reddi kontrol edildi.
- Minimum sekiz karakterlik ve 128 karakterden uzun şifreler kayıt, giriş, değiştirme ve sıfırlama akışlarında test edildi.
- Paylaşılan PostgreSQL üzerinde geçici hesaplarla ad/soyad/doğum tarihi/telefonun kaydedilip geri okunması ve yeni şifreyle giriş doğrulandı. Testteki iki hesap ve oturumları temizlendi; gerçek hesaplar değiştirilmedi.
- 88 tarayıcı testi, kod denetimi ve üretim derlemesi geçti. KVKK ilk ziyaret/kabul/yeniden açma, depolama kısıtı, footer ve hesap formu için yeni tarayıcı senaryoları vardır.
- 320 piksel genişlikte KVKK onay düğmesinin görünür kaldığı ve ortak footer’ın tek alt bilgi alanı olduğu son üç gizlilik testiyle ayrıca doğrulandı.
- Logo tıklamasıyla özetin yenilenmesi ve başka sayfadan özete dönüş, hızlı gezinme sorunu giderildikten sonra beş kez art arda başarıyla sınandı.

Bu belge yerel çalışma kopyasının doğrulamasını kaydeder; GitHub'a gönderim ve canlı frontend/backend yayını anlamına gelmez. Daha önce tamamlanan mobil düzenlemeler korunur.
