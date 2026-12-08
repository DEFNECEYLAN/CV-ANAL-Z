# CvDoJo arayüzü

Next.js App Router ve React arayüzü. Yerel kurulum için [ana rehbere](../README.md), tek Vercel projesinde frontend ve özel FastAPI servisi için [dağıtım rehberine](../docs/vercel-deployment.md) bakın.

```powershell
npm ci
npm run dev
npm run lint
npm run build
npm run test:e2e
```

Tarayıcı API çağrıları aynı alan adında `/api/*` kullanır. Node.js Route Handler `API_INTERNAL_URL` adresini her istekte okur. Yerelde varsayılan `http://127.0.0.1:8010`, Vercel üzerinde otomatik servis binding'i kullanılır. Değişkeni `NEXT_PUBLIC_` ile dışarı açmayın. Vercel proje kökü bu klasör yerine depo kökü olmalıdır.

Testler ayrı veritabanı ve 3010/8011 portlarını kullanır. Geliştirme sunucusuyla aynı anda test başlatmayın; Next.js geliştirme kilidi paylaşılır.
