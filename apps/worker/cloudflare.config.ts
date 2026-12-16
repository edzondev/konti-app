import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "konti-api",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    triggers: [
      triggers.queue({
        maxBatchSize: 2,
        maxBatchTimeout: 1,
        maxConcurrency: 2,
        maxRetries: 4,
        name: "konti-ocr",
        retryDelay: 30,
      }),
    ],
    env: {
      DATABASE_URL: bindings.secret(),
      GOOGLE_WEB_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      MISTRAL_API_KEY: bindings.secret(),
      FILES: bindings.r2({
        name: "app-konti",
      }),
      OCR: bindings.queue({
        name: "konti-ocr",
      }),
    },
  },
});
