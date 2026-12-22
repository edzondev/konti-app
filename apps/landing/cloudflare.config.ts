import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "konti-landing",
    compatibilityDate: "2026-09-01",
    domains: ["konti.dev", "www.konti.dev"],
    assets: { htmlHandling: "force-trailing-slash", notFoundHandling: "404-page" },
  },
});
