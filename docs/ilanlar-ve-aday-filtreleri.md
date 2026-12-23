# İlan kataloğu ve aday filtreleri

## Yayınlanan ilanlar

Mevcut üç ilan korunarak ortak PostgreSQL veritabanına mevcut ilan oluşturma/yayınlama akışıyla yedi ilan eklendi. Kayıtlar sürüm ve işlem geçmişi içerir; test verisi olarak otomatik eklenmez.

| ID | Pozisyon | Departman | Konum | Çalışma modeli |
| --- | --- | --- | --- | --- |
| 9 | Dijital Pazarlama Uzmanı | Pazarlama | İstanbul | Hibrit |
| 10 | Satış Operasyon Uzmanı | Satış | Ankara | İş yerinde |
| 11 | Finans ve Muhasebe Uzmanı | Finans | İstanbul | İş yerinde |
| 12 | İnsan Kaynakları Asistanı | İnsan Kaynakları | İstanbul | Hibrit |
| 13 | Grafik Tasarım Uzmanı | Tasarım | İzmir | Hibrit |
| 14 | Müşteri Deneyimi Temsilcisi | Müşteri Deneyimi | Türkiye | Uzaktan |
| 15 | Lojistik Operasyon Sorumlusu | Operasyon | Kocaeli | İş yerinde |

Yayın sonrasında ortak katalogda 10 açık ilan ve 9 departman bulunur. Her yeni ilanda görevler, aranan nitelikler, beş zorunlu ve iki tercih edilen yetkinlik tanımlıdır. Mevcut kullanıcılar ve başvurular değiştirilmedi.

## Filtre davranışı

- Başlık, departman, şehir, deneyim seviyesi, çalışma modeli ve yetkinliklerde arama yapılır.
- Türkçe ve ASCII yazımları eşleşir; örneğin `müşteri` / `musteri`, `İstanbul` / `ISTANBUL`.
- Arama kelimelerinin tamamı eşleşmelidir; kelime sırası önemli değildir.
- Departman ve seviye seçenekleri gerçek katalogdan üretilir; yazım/boşluk farkıyla tekrarlayan seçenekler birleştirilir.
- Seçenek sayıları diğer etkin filtrelere göre hesaplanır. Sıfır sonuç veren seçenekler görünür kalır; filtreler tek işlemle temizlenebilir.
- Seviyelerin görünen adları açıklayıcıdır; veritabanındaki Junior/Mid/Senior değerleri korunur.

## Doğrulama ve dağıtım

Frontend lint ve üretim derlemesi başarılıdır. 98 Playwright testi geçti; 320, 390, 768 ve 1440 piksel genişliklerinde taşma kontrolü yapıldı. Yeni ilanlar ortak veritabanında yayınlanmıştır. Arayüz kodunun canlıya geçmesi ayrıca GitHub/dağıtım işlemi gerektirir.
