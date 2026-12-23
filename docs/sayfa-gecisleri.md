# Sayfa geçişleri ve kaydırma

- Ortak kök layout içindeki `NavigationScroll`, farklı bir sayfa rotasına geçildiğinde ekranı üstten başlatır. Önceki ekranın kaydırma konumu yeni ekrana taşınmaz.
- Yalnızca arama/filtre parametreleri değiştiğinde sayfa zorla yukarı alınmaz.
- Adayın aynı sayfadaki pozisyon seçimi, CV seçimi ve analiz sonucu adımları da üstten açılır. Başlık klavye odağı alır; doğrulama hatalarında mevcut hata odağı korunur.
- İK detayından “Panele dön” işlemi, mevcut liste filtresini ve kaydırma konumunu korur.
- `#mesajlar`, `#mulakatlar` ve benzeri açık bölüm bağlantıları ilgili bölüme gider. Mesaj/görüşme verileri sonradan yüklenirken bölümün konumu kısa süre izlenir. Kullanıcı kaydırmaya, dokunmaya veya klavyeyle işlem yapmaya başladığında otomatik hizalama durur; gözlem en fazla beş saniye sürer ve sayfadan ayrılınca temizlenir.

Kaydırma kontrolleri `frontend/tests/navigation-scroll.spec.ts` içinde aday, İK, mobil/masaüstü, gecikmeli veri yüklemesi, bölüm bağlantıları ve kullanıcı kaydırmasına müdahale edilmemesi için doğrulanır.
