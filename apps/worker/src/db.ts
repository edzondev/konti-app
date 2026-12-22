import { drizzle } from "drizzle-orm/neon-http";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { expo } from "@better-auth/expo";
import type { InferEnv, UnwrapConfig } from "cf/config";
import type config from "../cloudflare.config";
import * as schema from "./schema";
export type Env = InferEnv<UnwrapConfig<typeof config>["worker"]>;
export const connect = (env: Env) => drizzle(env.DATABASE_URL);
export type Db = ReturnType<typeof connect>;
export function auth(env: Env, db: Db) {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    trustedOrigins: ["appkonti://"],
    plugins: [expo()],
    // Evita dos consultas de sesión por petición durante cinco minutos.
    session: { cookieCache: { enabled: true, maxAge: 300 } },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_WEB_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: "select_account",
      },
    },
  });
}
