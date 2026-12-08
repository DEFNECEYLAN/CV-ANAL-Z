# Vercel çoklu servis dağıtımı

Bu yapılandırma tek Vercel projesinde iki servis tanımlar. Proje kökü depo kökü olmalıdır; Vercel proje kökünü `frontend` olarak seçmeyin. Servis adları ve erişim düzeni yayın öncesinde proje sahibi tarafından onaylanmalıdır.

## İstek akışı

- `frontend`: `frontend/`, Next.js. Tek genel servis; `/(.*)` bu servise gider.
- `backend`: `backend/`, FastAPI, `app.main:app`. Genel rewrite olmadığı için internete doğrudan açılmaz.
- `frontend` çağıran servistir; `backend` hedefine URL biçiminde binding tanımlar. Vercel `API_INTERNAL_URL` değerini frontend fonksiyonuna çalışma anında verir. Bu değişkeni Vercel ayarlarına elle eklemeyin ve `NEXT_PUBLIC_` değişkenine çevirmeyin.
- Tarayıcı aynı alan adındaki `/api/*` adresini çağırır. Node.js Route Handler `/api` önekini kaldırıp kalan yolu ve sorguyu binding URL'sine ekler. Örnek: `/api/auth/me` → özel backend `/auth/me`. Backend'in mevcut yolları değiştirilmez.
- Binding derlemede veya middleware'de kullanılmaz. Oturum çerezleri, Origin ve CSRF işareti aktarılır; kullanıcıdan gelen Host ve proxy başlıkları aktarılmaz. Yanıtlar önbelleğe alınmaz. Backend rol/oturum ve Origin kontrollerini sürdürür. Binding tek başına uygulama yetkilendirmesi sağlamaz.
- Backend fonksiyonu ve frontend API geçişi Frankfurt (`fra1`) bölgesinde çalışacak şekilde ayarlanmıştır. PostgreSQL de aynı bölgede seçilmiştir.
- Vercel'de alan adı denetimi platform girişinde yapılır; özel backend'in atanmış iç hostname'i nedeniyle uygulama TrustedHost denetimi sadece Vercel dışında çalışır. Backend'i doğrudan genel rewrite ile açmak bu tasarımın parçası değildir.

## Kalıcı PostgreSQL gerekli

Vercel dosya sistemi kalıcı veritabanı olarak kullanılmaz. Preview ve production ortamlarında `DATABASE_URL` yoksa veya SQLite seçilmişse uygulama başlamayı reddeder. Yerelde mevcut SQLite kullanılmaya devam eder.

1. Bir PostgreSQL sağlayıcısında veritabanı oluşturun. Production ve preview için ayrı veritabanları ve ayrı gizli değerler kullanın. Sağlayıcının TLS ve mümkünse pooled bağlantı URL'sini alın; şifreyi sohbete veya Git'e koymayın.
2. Vercel proje ortam değişkenlerinde ilgili ortama `DATABASE_URL`, rastgele en az 48 karakterlik `JWT_SECRET`, `APP_ENV=production`, `PUBLIC_APP_URL=https://gercek-alan-adiniz` ve aynı kaynak için `ALLOWED_ORIGINS` tanımlayın. Örnek dosyalar otomatik yüklenmez. `VERCEL_URL` sağlandığında o dağıtımın HTTPS kaynağı ayrıca kabul edilir. Sabit preview alan adı kullanılıyorsa onu da açıkça izin verilen kaynaklara ekleyin.
3. Şemayı yayından önce, seçilen veritabanı bağlantısını güvenli biçimde yerel terminal ortamına yükleyerek hazırlayın. Komut boş veritabanında tablo oluşturur ve mevcut desteklenen şema alanlarını ekler; örnek kullanıcı/ilan oluşturmaz:

   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   # DATABASE_URL ve diğer gizli değerleri güvenli ortamınızdan yükleyin.
   .\.venv\Scripts\python.exe -m scripts.init_database
   .\.venv\Scripts\python.exe -m scripts.create_recruiter
   ```

   Şema işlemi PostgreSQL advisory lock ile sıralanır; her serverless başlangıcında tablo değiştirilmez. Yayındaki uygulama şemanın hazır olduğunu denetler. Değişiklikten önce sağlayıcı yedeği alın. Şema komutu sürümlü ve geri alınabilir bir veri taşıma aracı değildir.
4. Yerel SQLite kullanıcıları, parola hash'leri, başvurular ve eski disk arşivleri otomatik taşınmaz. Mevcut veriler gerekiyorsa ayrı yedekli taşıma ve kayıt sayısı/ilişki doğrulaması yapılmalıdır. Yeni oluşturulan PostgreSQL başlangıçta boştur.

CV kütüphanesinin dosyaları ve yeni başvuruların özgün CV içeriği veritabanında saklanır. Vercel geçici diski kalıcı dosya arşivi değildir. Önceden yalnızca yerel diskte saklanmış başvuru dosyaları bu değişiklikle geriye dönük veritabanına aktarılmaz.

## Dosya boyutu ve e-posta

Vercel fonksiyon istek sınırına multipart payı bırakmak için yeni CV yüklemeleri Vercel'de 4 MiB, yerelde 5 MiB ile sınırlıdır. Arayüz sınırı API'den alır. Büyük form gövdeleri ayrıca reddedilir; indirilen CV yanıtları akış olarak iletilir. Daha büyük dosyalar için ayrı bir doğrudan nesne depolama yükleme akışı gerekir.

SMTP henüz hazır değilse `SMTP_*` değerlerini boş bırakın. Site giriş, başvuru ve uygulama içi bildirimleri çalıştırabilir; e-posta doğrulama ve şifre sıfırlama gönderimi kullanıma açılmaz. SMTP hazır olduğunda TLS ayarları ve gerçek teslimat ayrıca doğrulanmalıdır.

## CLI, yerel deneme ve yayın

Vercel CLI çalışma kopyasında Git'e eklenmeyen `work/vercel-tools` altına kuruldu. Depo kökünden:

```powershell
node work/vercel-tools/node_modules/vercel/dist/vc.js login
node work/vercel-tools/node_modules/vercel/dist/vc.js link
node work/vercel-tools/node_modules/vercel/dist/vc.js dev
```

`vercel dev` iki servisi birlikte çalıştırıp binding'i enjekte eder. Proje hesabına giriş ve bağlantı gerekir. Yerel testte `APP_ENV=development` kullanın; production çerezleri HTTP yerel adreste gönderilmez. Gerçek preview ortamındaki giriş/çıkış, CV yükleme/indirme, aday başvurusu, İK yetkileri ve e-posta bağlantıları yayından önce ayrıca sınanmalıdır.

Windows üzerinde CLI builder paketlerini kurarken `EPERM ... symlink` hatası alınabilir. Bu çalışma kopyasındaki denemede bu işletim sistemi izni nedeniyle `vercel dev` tamamlanamadı; yerel Next.js/FastAPI testleri ve gerçek bulut derlemesi ayrı doğrulandı. Mevcut siteyi çalıştırmak için ana rehberdeki yerel komutlar kullanılabilir.

`vercel.json` ve uygulama kontrollerinin yerelde geçmesi bulut dağıtımının tamamlandığı anlamına gelmez. Servis topolojisi onayı, Vercel hesap bağlantısı ve PostgreSQL hazırlığı tamamlanmadan production yayını yapılmamalıdır. `.vercelignore` yerel verileri, gizli ortam dosyalarını, örnek dosyaları ve geliştirme araçlarını dağıtım paketinden çıkarır.

Resmî kaynaklar: [Services](https://vercel.com/docs/services), [bindings](https://vercel.com/docs/services/bindings), [Python backend ve Next.js](https://vercel.com/kb/guide/python-backend-on-vercel).
