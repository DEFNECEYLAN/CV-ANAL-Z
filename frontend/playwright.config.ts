import {defineConfig} from "@playwright/test";
export default defineConfig({
  testDir: "./tests", workers: 1, use: {baseURL: "http://127.0.0.1:3010"},
  webServer: [
    {command: '"..\\backend\\.venv\\Scripts\\python.exe" -m uvicorn app.main:app --app-dir ../backend --host 127.0.0.1 --port 8011', url: "http://127.0.0.1:8011/health", reuseExistingServer: false, env: {DATABASE_URL:"sqlite:///../work/browser-verification.db", ALLOWED_ORIGINS:"http://127.0.0.1:3010", APP_ENV:"development"}},
    {command: "npm run dev -- --port 3010 --hostname 127.0.0.1", url: "http://127.0.0.1:3010", reuseExistingServer: false, env: {API_INTERNAL_URL:"http://127.0.0.1:8011"}},
  ],
});
