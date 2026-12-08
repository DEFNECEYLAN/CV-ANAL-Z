# GitHub Actions ile CI/CD

Akış: [ci-cd.yml](../.github/workflows/ci-cd.yml). GitHub'da [Actions](https://github.com/DEFNECEYLAN/CV-ANAL-Z/actions/workflows/ci-cd.yml) bölümünden izlenir.

`main` dalına push ve bu dala açılan pull request'ler testleri başlatır. Actions ekranından elle de çalıştırılabilir. İki kontrol işi başarılı olmadan production yayını başlamaz:

1. Backend: Python 3.12 ile tüm pytest testleri; ayrı PostgreSQL 16 servisinde şemanın iki kez hazırlanması ve tekrar çalıştırılabilirliğinin kontrolü.
2. Frontend: Node.js 24 ile kilit dosyasından kurulum, ESLint, üretim derlemesi ve Chromium tarayıcı testleri. Tarayıcı testleri geçici SQLite veritabanı kullanır. Python yolları Windows ve Linux üzerinde aynı yardımcıdan seçilir.
3. Yalnızca bu deponun `main` dalında iki iş de geçerse Vercel iki servisi birlikte derleyip production'a yayımlar. Son adım ana sayfa, giriş sayfası, API sağlık kontrolü, ilan listesi ve oturumsuz erişim kontrolünü gerçek HTTPS adresinde doğrular.

PR işleri ve fork'lar production'a yayın yapamaz. Aynı dalın yayınları sıralanır; PR'daki yeni gönderim eski test çalışmasını iptal eder. Hatalı tarayıcı testlerinin sonuç dosyaları yedi gün saklanır. Production işi en fazla 15 dakika çalışır.

## Yayın kimliği

Uzun ömürlü `VERCEL_TOKEN` GitHub secret'ına ihtiyaç yoktur. Vercel'in OIDC politikası yalnızca şu kimliğe kısa ömürlü yayın erişimi verir:

- Issuer: `https://token.actions.githubusercontent.com`
- Repository: `DEFNECEYLAN/CV-ANAL-Z`
- Ref: `refs/heads/main`
- Workflow: `DEFNECEYLAN/CV-ANAL-Z/.github/workflows/ci-cd.yml@refs/heads/main`; yalnızca kimlik kontrolü yapan `oidc-check.yml` de aynı dal ve ortam kısıtlarıyla izinlidir.
- GitHub environment: `production`; bu ortam yalnızca `main` dalına açıktır.
- Vercel projesi: `cv-anal-z`; izin verilen komut `deploy`.

`VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` ve `VERCEL_OIDC_POLICY_ID` GitHub repository variables olarak ayarlanmıştır. Bunlar gizli değer değildir. Veritabanı bağlantısı ve JWT anahtarı Vercel'de kalır; test işlerine verilmez. Üçüncü taraf Actions sürümleri commit SHA ile sabitlenmiştir.

GitHub'ın bu depoya verdiği OIDC subject, adlarla birlikte sabit kimlik numaralarını içerir: `repo:DEFNECEYLAN@152885063/CV-ANAL-Z@1450101938:environment:production`. Güven kuralı bu tam değerle eşleşir. Kimlik bağlantısı sorunu yaşanırsa Actions ekranındaki **Check Deployment Identity** elle çalıştırılabilir; bu iş siteyi yayımlamaz. Hata çıktısında yalnızca açık iş yükü kimlikleri gösterilir, token'lar maskelenir.

Otomatik yayın GitHub Actions tarafından yönetilir. Testlerden bağımsız ikinci bir Vercel Git otomatik yayınını etkinleştirmeyin; bu, test kapısını atlayabilir. Vercel projesinin Git bölümünde doğrudan bağlantı bulunmaması bu düzenin çalışmasını engellemez.

## Veritabanı ve işletim

Production şema değişiklikleri otomatik uygulanmaz. Şema değişikliği içeren bir sürümde yedek, uyumluluk ve [veritabanı hazırlama adımı](vercel-deployment.md) yayın öncesinde değerlendirilmelidir. CI yalnızca kendisine ait PostgreSQL veritabanını değiştirir. Yerel SQLite verileri production'a taşınmaz. Preview yayını bu akışta oluşturulmaz.

Testler başarısızsa yayın işi atlanır. Vercel derlemesi veya yayın sonrası sağlık kontrolü başarısızsa iş kırmızı olur. Sağlık kontrolünün başarısız olması kendiliğinden önceki sürüme dönüş yapmaz; önceki çalışan dağıtım Vercel üzerinden geri alınabilir.

Resmî kaynak: [Vercel CLI için OIDC](https://vercel.com/docs/cli/oidc).
