import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "konti-api",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/index.ts",
    domains: ["api.konti.dev"],
    observability: { enabled: true },
    triggers: [
      triggers.queue({
        // Cada foto se lee por separado, hasta 10 a la vez entre todos los usuarios.
        maxBatchSize: 1,
        maxConcurrency: 10,
        maxRetries: 4,
        name: "konti-ocr",
        retryDelay: 30,
      }),
    ],
    env: {
      GOOGLE_WEB_CLIENT_ID: bindings.secret(),
      GOOGLE_CLIENT_SECRET: bindings.secret(),
      // No es confidencial, pero en local .dev.vars solo sustituye a los secretos.
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      MISTRAL_API_KEY: bindings.secret(),
      // Tope de páginas enviadas a Mistral por mes entre todos los usuarios.
      OCR_MONTHLY_LIMIT: bindings.text("1000"),
      DB: bindings.d1({
        id: "f5822460-a9ee-4e2d-a911-58dbc7e418a8",
        name: "konti",
      }),
      FILES: bindings.r2({
        name: "app-konti",
      }),
      OCR: bindings.queue({
        name: "konti-ocr",
      }),
      UPLOADS: bindings.rateLimit({
        namespace: "1001",
        simple: { limit: 30, period: 60 },
      }),
    },
  },
});
