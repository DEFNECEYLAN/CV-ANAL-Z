# İK aşama panosu: aday kartları

21 Aralık 2026 tarihli yerel düzenleme. Yatay sütunlar ve sürükle/bırak yerine, her başvurunun kendi aşama çizgisini gösterdiği kartlar kullanılır. Masaüstünde iki sütun, dar ekranlarda tek sütun vardır. Liste görünümü, filtreler, sıralama, URL'deki `view=board` tercihi ve karşılaştırma seçimi korunur.

Kartın başında adayın adı, pozisyonu ve CV uyumu; ayrı satırda tekrar rozeti ve tarih bulunur. Eski rozetin skor için yazılmış flex stiline takılarak ismi sıkıştırdığı yapı kaldırılmıştır. Aşama çizgisi aday ekranındaki ortak `ApplicationProgress` bileşenidir; İK görünümünde Başvuru, Ön eleme, Sınav, Mülakat ve Teklif etiketlerini kullanır. Elendi ve Geri çekildi kayıtları tamamlanmış bir teklif çizgisi gibi gösterilmez.

Her kartta karşılaştırma seçimi, başvuruyu inceleme bağlantısı ve aşamayı değiştirme düğmesi vardır. Aşama düğmesi bir pencere açar; yeni aşama ve gerekçe seçilip kaydedilmeden işlem yapılmaz. Liste ve ayrıntı ekranlarının mevcut önceden seçilmiş aşama penceresi de korunur. İstek kimliği, çift gönderim kilidi, mevcut aşama kontrolü ve süreç geçmişine kayıt mevcut API üzerinden sürer. Geri çekilmiş başvuruda düğme kapalıdır; gerekçesi ekranda açıklanır. İK tarafından Geri çekildi seçilemez.

## Doğrulama

- Genel tarayıcı çalıştırmasında 95 senaryodan 94'ü geçti. Yeni görünüm testindeki sıralamaya bağlı kontrol, başvuru kimliğine göre kararlı seçicilere geçirildi; ilgili dört test dosyası yeniden çalıştırıldı ve 14/14 kontrol geçti.
- Gerekçeli aşama değiştirme, iptal, tablo/kart görünümü arasında seçimlerin korunması, karşılaştırma sınırlamaları, gerçek test API'sinde süreç geçmişinin kaydı ve geri çekilmiş başvurunun kilidi kontrol edildi.
- 320, 390, 768 ve 1440 pikselde yatay taşma, isim kırılması ve rozet boyutu denetlendi. Aşama filtresi ve mobil pencere incelendi; JavaScript hatası bulunmadı. Fiziksel telefon testi değildir.
- Son kod denetimi ve üretim derlemesi başarılıdır. Backend veya veritabanı şeması değiştirilmemiş, gerçek adayların aşamaları test amacıyla güncellenmemiştir.

Önceki profil bölüm bağlantısı kaldırma değişikliği korunur. Yerel geri dönüş etiketi `before-hr-progress-20261221`, yayımdaki önceki `1911de4` sürümünü gösterir. O sürümden sonraki ayrı profil düzenlemesinin yaması yerel `work/profile-shortcuts-before-hr-progress.patch` dosyasına kaydedilmiştir. Bu belge GitHub'a gönderim veya canlı yayın anlamına gelmez.
