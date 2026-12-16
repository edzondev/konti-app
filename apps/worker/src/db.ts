import { drizzle } from "drizzle-orm/neon-http";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { expo } from "@better-auth/expo";
import * as schema from "./schema";
export type Env = {
  DATABASE_URL: string;
  BETTER_AUTH_URL: string;
  BETTER_AUTH_SECRET: string;
  GOOGLE_WEB_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  MISTRAL_API_KEY: string;
  FILES: R2Bucket;
  OCR: Queue<string>;
};
export const connect = (env: Env) => drizzle(env.DATABASE_URL);
export type Db = ReturnType<typeof connect>;
export function auth(env: Env, db: Db) {
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    trustedOrigins: ["appkonti://"],
    plugins: [expo()],
    socialProviders: {
      google: { clientId: env.GOOGLE_WEB_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET },
    },
  });
}
