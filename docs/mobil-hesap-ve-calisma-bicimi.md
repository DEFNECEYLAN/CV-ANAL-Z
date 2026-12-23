# Mobil hesap menüsü ve çalışma biçimi tutarlılığı

## Mobil kullanıcı adı

Aday başlığında eski üç sütunlu hesap satırı iki mevcut bileşenle (bildirim zili ve kullanıcı menüsü) kullanılıyordu. 320 piksel görünümde “Defne Ceylan” için 77 piksel gerekirken yalnızca yaklaşık 12 piksel ayrılabildiği regresyon testiyle doğrulandı.

- Hesap satırı iki öğe için flex düzenine geçirildi; zil kendi dokunma alanını korur, kullanıcı menüsü kalan alanı kullanır.
- Telefon görünümünde olağan isimler tam gösterilir. Uzun isimler en fazla iki satıra yayılır; kalan çok uzun metin için tam ad erişilebilir etiket ve başlık bilgisinde korunur.
- Ortak kullanıcı menüsü nedeniyle İK başlığında da aynı okunabilirlik kuralı uygulanır. Masaüstünün mevcut görünümü korunur.
- Kontroller aday/İK, kısa/orta/uzun isimler, 0 ve 105 bildirim, 320/390/600/650/768/1440 piksel genişliklerinde menü, zil, taşma ve klavyeyle kapatma davranışını kapsar.

## Frontend Geliştirici ilanı

Mevcut “Uzaktan” konum bilgisi esas alındı. Canlı kayıtta yalnızca yapılandırılmış `work_mode` değeri `hybrid` → `remote` olarak, normal ilan güncelleme/sürüm akışıyla düzeltildi. İlan 2'nin sürümü 2 → 3 oldu; gerekçe ve yetkili İK kaydı değişiklik geçmişine yazıldı. Bu bir otomatik seed veya her dağıtımda tekrarlanan veri güncellemesi değildir.

Diğer ilanlar ile bu ilana ait yedi başvurunun puanları, aşamaları ve mevcut ilan koşulu snapshot'ları değişmeden korundu. İK ve aday ekranları aynı ilan kaynağından beslenir.

Yeni kayıt ve güncellemelerde, konum yalnızca “Uzaktan/Remote” veya “Hibrit/Hybrid” etiketi içeriyorsa farklı bir açık çalışma biçimiyle kaydedilemez. Gerçek şehir adları, yapılandırılmamış eski kayıtlar ve şehir/çalışma modeli son eklerini temizleyen mevcut normalizasyon korunur.

İlgili testler: `frontend/tests/mobile-account-name.spec.ts`, `frontend/tests/workspace-polish.spec.ts`, `backend/tests/test_work_mode_consistency.py`.
