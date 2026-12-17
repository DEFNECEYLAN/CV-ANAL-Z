# CV analiz motoru incelemesi

## Doğrulanan hatalar ve düzeltmeler

| Durum | Önceki davranış | Düzeltilen davranış |
| --- | --- | --- |
| Word tablosuna yazılmış deneyim ve beceriler | Yalnızca belge paragrafları okunuyor, tablolar atlanıyordu. | İç içe tablolar, birleşmiş hücreler, üst ve alt bilgiler okunur; gövde sırası korunur. |
| “Python ile proje geliştirdim” gibi kısa cümleler | İçerdiği “proje” kelimesi nedeniyle başlık sanılıp silinebiliyordu. | Sadece tanımlı tam başlıklar bölüm değiştirir. |
| `NotNode.jsExtra`, `Node.jsx` | `Node.js` kabul edilebiliyordu. | Noktalı teknolojiler ve çok kelimeli gereksinimler için de sözcük sınırı aranır. |
| “Docker bilmiyorum” veya “Docker öğrenmek istiyorum” | Olumlu beceri kanıtı sayılıyordu. | Tanınan açık olumsuz ifadeler ve öğrenme hedefleri olumlu kanıt sayılmaz; alıntı olumlu bir ifadeden seçilir. |
| Next.js veya NestJS | TypeScript otomatik karşılanıyordu. | İsteğe bağlı dil çıkarımı kaldırıldı. FastAPI tek başına REST, .NET tek başına C# kanıtı sayılmaz. |
| Yetkinlik listesi boş ilan | Aynı CV/ilan metni en fazla 30 puan alabiliyordu. | Yalnızca metin benzerliği hesaplanır; bu puanın yetkinlik yeterliliği olmadığı açıklanır. |
| Türkçe büyük/küçük harf ve tekrarlanan kelimeler | Metin karşılaştırması Türkçe harflerden etkileniyor, tekrar sıklığı vektörleri değiştiriyordu. | Türkçe karakter normalizasyonu ve ikili terim varlığı kullanılır. Tekrarlamanın etkisi azaltılır; tamamen önlendiği iddia edilmez. |
| Önceden yüklenen Word CV | Eski eksik çıkarılmış metin yeni analizde de kullanılabiliyordu. | Kütüphane önizlemesi, özel analiz, karşılaştırma ve yeni başvuru özgün dosyayı güncel okuyucuyla okur. |

## Yöntem

Motor bir üretken dil modeli çağırmaz. Kanonik beceriler, açık teknoloji ilişkileri ve kelime/iki kelimelik grup kosinüs benzerliği kullanır. `semantic_score` mevcut API alan adı olarak korunur; bu değer gerçek anlamsal anlama olarak sunulmamalıdır.

İlanda açık gereksinimler varsa bağlama göre hesaplanan yetkinlik puanı %70, metin benzerliği %30 ağırlığındadır. Her gereksinimin azami ağırlığı eşittir. Kullanım anlatımı (eylem ve ilgili iş/nesne) bulunan eşleşme 1, yalnızca beceri beyanı bulunan eşleşme 0,5, eşleşmeyen gereksinim 0 katkı verir. Bu katkıların gereksinim sayısına bölümü yetkinlik puanını oluşturur. Bu ağırlıkların insan değerlendirmesiyle istatistiksel olarak kalibre edildiği iddia edilmez. Liste yoksa yetkinlik katkısı sıfır, metin katkısı %100 olur; sonuç açıklaması bunu belirtir. Yöntem açıklaması `cv-text-match-v3` olarak işaretlenir. Olumsuz ve öğrenme hedefi olarak tanınan aranan beceri ifadeleri metin benzerliği katkısından da çıkarılır.

Puan ve alıntı aynı eşleştirme kurallarına dayanır. Açıkça olumsuz belirtilmiş bir hedef beceri, ilişkili başka teknoloji üzerinden otomatik karşılanmaz. Gerekli olmayan beceriler puana eklenmez. Tercih edilen beceriler için bu değişiklikte yeni ağırlık sistemi eklenmemiştir.

Kayıtlı başvuruların puanları, metinleri ve ilan anlık görüntüleri topluca yeniden yazılmaz. Güncel açıklamanın hesapladığı sonuç kayıtlı puandan farklıysa mevcut arayüz her iki değeri ayırır. Yeni analizler ve başvurular yeni kuralları kullanır. Veritabanı şeması değişmemiştir.

## Sınırlar ve doğrulama

- Taranmış, metinsiz PDF için OCR eklenmedi. Şifreli PDF reddedilir. Karmaşık çok sütunlu PDF'lerin okuma sırası her şablonda garanti edilmez.
- Türkçe ve İngilizce olumsuzluk kuralları sınırlıdır; her cümle yapısını anlayamaz. Açık beceri ifadesi de kişinin gerçek yeterliliğinin doğrulanması değildir.
- Deneyim yılı, eğitim denkliği, proje başarısı ve beceri düzeyi otomatik olarak ölçülmez. Beceri beyanı ile kullanım anlatımı arasında sınırlı kurallarla ayrım yapılır. Bu ayrım deneyimin gerçekliğini, kalitesini veya süresini doğrulamaz; yalın veya tanınmayan kullanım cümleleri düşük katkı alabilir.
- Sonucun işe alım başarısını veya adayın uygunluğunu nesnel olarak ölçtüğü iddia edilmemelidir. İnsan incelemesi gereklidir.
- Sentetik belgelerle Word tabloları/üst bilgiler, PDF metni/şifreleme, UTF-8/UTF-16/Windows Türkçe TXT, sözcük sınırları, olumsuzluklar, alıntılar, teknoloji çıkarımları, gereksinimsiz ilan ve tekrar etkisi için regresyon testleri eklendi.
- 134 testlik genel backend çalıştırması geçti. Ardından eklenen bir entegrasyon testi de geçti: eski Word çıkarımı bulunan kütüphane belgesinin önizlemesi, özel analizi ve açık başvuru gönderimi aynı özgün tablo metnine dayanır; başka aday bu belgeye erişemez.
- Frontend kod denetimi ve üretim derlemesi geçti. Pozisyon, analiz ve karşılaştırma akışlarındaki 9 tarayıcı testi geçti. Canlıya yayın ve gerçek aday verileriyle insan değerlendirmesine karşı kalibrasyon bu yerel incelemenin parçası değildir.

Bir sonraki kalite değerlendirmesi için anonimleştirilmiş, izinli CV–ilan çiftleri üzerinde insanın beklediği eşleşmeler önceden yazılmalı; motorun yanlış olumlu/yanlış olumsuz sonuçları bu beklentilerle karşılaştırılmalıdır. Bu dosyadaki sentetik regresyon testleri böyle bir gerçek veri değerlendirmesinin yerine geçmez.

## Sunumda puanlamanın açıklanması

“Sistem CV'nin metnini çıkarır ve ilanda tanımlanan gereksinimlerle karşılaştırır. Gereksinimleri doğrudan veya açıkça belirtilen teknoloji ilişkileri üzerinden eşleştirir. Kullanım anlatımı bulunan her eşleşme 1, yalnızca beceri beyanı 0,5 katkı verir; bu katkıların gereksinim sayısına oranını hesaplar. Bu kapsamın katkısı %70'tir. İlan ile CV'nin ortak kelime ve iki kelimelik gruplarından hesaplanan kosinüs benzerliğinin katkısı %30'dur. Toplam en yakın tam sayıya yuvarlanır. Sonuç, kişinin işe uygun olma olasılığı veya mesleki yeterlilik ölçümü değil, bu yönteme göre belge–ilan eşleşme göstergesidir. Alıntılar ve dolaylı çıkarımlar kullanıcıya açıklanır; nihai değerlendirme insana aittir.”

Örnek: İlanda 5 gereksinimden 4'ü kullanım anlatımıyla destekleniyor ve biri eşleşmiyorsa kapsam `4 / 5 × 100 = 80` olur. Metin benzerliği örneğin 40 ise toplam `80 × 0,70 + 40 × 0,30 = 68 / 100` olur. Bu örnek hesaplamadır; başarı doğruluğu ölçümü değildir. İlanda gereksinim listesi yoksa bu formül yerine yalnızca metin benzerliği kullanılır ve sınırı ekranda belirtilir.

%70/%30 seçimi, açık ilan gereksinimlerini ortak kelimelerden daha etkili tutmak için belirlenen tasarım tercihidir. Gerçek CV'ler üzerinde uzman etiketleriyle doğrulanmış optimum ağırlık olarak savunulmamalıdır. Testlerin geçmesi de analiz doğruluğunun %100 olduğu anlamına gelmez.


## v3: toplu olumsuzluk ve beyan katkısı düzeltmesi

- İngilizce `no experience with`, `without experience in`, `do not know/use`, `have not used`, `never used` ve `plan/want to learn` ifadeleri virgül, `and`, `or`, `nor` ile devam eden beceri listesine uygulanır. Cümle sonu, noktalı virgül veya `but/however` gibi yeni cümlecik sınırlarında kapsam durur. Her dil yapısının anlaşıldığı iddia edilmez.
- Sadece bir bölüm başlığı veya tekrarlanan beceri adları tam katkı sağlamaz. Bir beceri listesini izleyen bağımsız proje cümlesi, önceki listedeki becerilere kullanım katkısı kazandırmaz. Bağlayıcıyla bölünmüş bazı satırlar desteklenir; karmaşık düzenler yine incelenmelidir.
- Alıntı ve puan aynı destek kaydını kullanır. Birden fazla destek varsa en güçlü olan seçilir; zayıf bir doğrudan beyan eklemek daha önceki güçlü teknoloji ilişkisi katkısını azaltmaz.
- Gerekçe ekranında kullanım anlatımı ve yalnızca beceri beyanı ayrımı, tam/yarım katkı olarak gösterilir. İlişkili teknoloji en güçlü dayanak olarak seçildiğinde bu durum ayrıca açıklanır.
- Önceki 8 kurgusal profil ve 10 dosya değiştirilmeden tekrar kullanılır. Bu küçük regresyon kümesi bir bağımsız doğruluk değerlendirmesi değildir. 0,5 beyan katsayısı da uzman verisiyle optimize edilmiş bir parametre olarak sunulmamalıdır.
- Yerel karşılaştırmada güçlü örnek 84'te kalırken beceri listesi 78'den 43'e, İngilizce toplu olumsuzluk örneği 66'dan 2'ye geriledi. Canlı tekrarın sonuçları ayrı karşılaştırma raporunda tutulur.
