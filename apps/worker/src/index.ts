import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { and, eq, isNull, desc, sql } from "drizzle-orm";
import { invalid, parseQr } from "@repo/receipt";
import { auth, connect, type Db, type Env } from "./db";
import { documents as d, user } from "./schema";
import { duplicate, mapReceipt, queue, startReading, type Row } from "./read";
import { archive, csv } from "./export";
type App = { Bindings: Env; Variables: { db: Db; uid: string } };
const app = new Hono<App>();
const alive = (uid: string) => and(eq(d.userId, uid), isNull(d.deletedAt));
const owned = (uid: string, id: string) => and(alive(uid), eq(d.id, id));
// Los reintentos de la cola duran unos nueve minutos. Pasado este plazo ya nadie leerá el archivo.
const STUCK_MS = 15 * 60_000;
function view(r: Row) {
  const { id, confirmed, mimeType, duplicateOfId, createdAt, extractionSource } = r;
  const stuck = r.status === "pending" && Date.now() - r.updatedAt.getTime() > STUCK_MS;
  return {
    id,
    status: stuck ? "failed" : r.status,
    confirmed,
    mimeType,
    duplicateOfId,
    createdAt,
    extractionSource,
    ...mapReceipt(r),
  };
}
app.on(["GET", "POST"], "/api/auth/*", (c) => auth(c.env, connect(c.env)).handler(c.req.raw));
app.use("*", async (c, next) => {
  const db = connect(c.env);
  const session = await auth(c.env, db).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Vuelve a ingresar" }, 401);
  c.set("db", db);
  c.set("uid", session.user.id);
  await next();
});
/** Comprobantes del mes: por emisión o, si falta la fecha, por captura en Lima. */
async function monthRows(c: Context<App>, month: string) {
  return c.var.db
    .select()
    .from(d)
    .where(
      and(
        alive(c.var.uid),
        sql`to_char(coalesce(${d.issueDate},(${d.createdAt} at time zone 'America/Lima')::date),'YYYY-MM')=${month}`,
      ),
    )
    .orderBy(desc(d.issueDate), desc(d.createdAt));
}
const validMonth: MiddlewareHandler<App> = async (c, next) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.req.query("month") ?? ""))
    return c.json({ error: "Mes inválido" }, 400);
  await next();
};
app.get("/documents", validMonth, async (c) =>
  c.json((await monthRows(c, c.req.query("month")!)).map(view)),
);
app.get("/exports", validMonth, async (c) => {
  const month = c.req.query("month")!;
  const ready = (await monthRows(c, month)).filter((r) => r.confirmed);
  if (!ready.length) return c.json({ error: "No hay comprobantes confirmados" }, 409);
  if (c.req.query("format") === "csv")
    return new Response(csv(ready), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" },
    });
  return archive(c.env.FILES, ready, month);
});

/** Cada lectura puede costar una página de OCR. */
const limitReads: MiddlewareHandler<App> = async (c, next) => {
  const { success } = await c.env.UPLOADS.limit({ key: c.var.uid });
  if (!success) return c.json({ error: "Espera un minuto antes de guardar más" }, 429);
  await next();
};
const formats: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
app.post("/documents", limitReads, bodyLimit({ maxSize: 11 * 1024 * 1024 }), async (c) => {
  const { db, uid: userId } = c.var;
  const { file, qr, source } = await c.req.parseBody();
  if (
    !(file instanceof File) ||
    !Object.hasOwn(formats, file.type) ||
    !file.size ||
    file.size > 10 * 1024 * 1024
  )
    return c.json({ error: "Usa JPG, PNG, WebP o PDF de hasta 10 MB" }, 400);
  const bytes = await file.arrayBuffer();
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const objectKey =
    "users/" + userId + "/documents/" + crypto.randomUUID() + "." + formats[file.type];
  const metadata: Record<string, string> = {};
  if (typeof qr === "string" && qr.length < 500 && parseQr(qr)) metadata.qr = qr;
  await c.env.FILES.put(objectKey, bytes, {
    httpMetadata: { contentType: file.type },
    customMetadata: metadata,
  });
  let row: Row | undefined;
  try {
    [row] = await db
      .insert(d)
      .values({
        userId,
        sha256,
        objectKey,
        mimeType: file.type,
        sizeBytes: file.size,
        source: source === "camera" || source === "share" ? source : "gallery",
      })
      .onConflictDoNothing()
      .returning();
  } finally {
    if (!row) await c.env.FILES.delete(objectKey);
  }
  if (!row) {
    const [existing] = await db
      .select()
      .from(d)
      .where(and(alive(userId), eq(d.sha256, sha256)));
    return c.json({ error: "Ya lo tenías registrado", existing: existing && view(existing) }, 409);
  }
  return c.json(view(await startReading(db, c.env, row, metadata.qr)), 201);
});
app.use("/documents/:id/*", async (c, next) => {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(c.req.param("id") ?? ""))
    return c.notFound();
  await next();
});
async function findOwned(c: Context<App>, id: string) {
  const [row] = await c.var.db.select().from(d).where(owned(c.var.uid, id));
  return row;
}
app.get("/documents/:id", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  return row ? c.json(view(row)) : c.notFound();
});
app.get("/documents/:id/image", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  const file = row && (await c.env.FILES.get(row.objectKey));
  if (!file) return c.notFound();
  return new Response(file.body, {
    headers: {
      "Content-Type": row.mimeType,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
app.post("/documents/:id/retry", limitReads, async (c) => {
  const { db, uid } = c.var;
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.notFound();
  if (view(row).status !== "failed") return c.json(view(row));
  const [reset] = await db
    .update(d)
    .set({ status: "pending", updatedAt: new Date() })
    .where(owned(uid, row.id))
    .returning();
  if (!reset) return c.notFound();
  const file = await c.env.FILES.head(row.objectKey);
  return c.json(view(await startReading(db, c.env, reset, file?.customMetadata?.qr)));
});
app.patch("/documents/:id", async (c) => {
  const { db, uid } = c.var;
  const id = c.req.param("id");
  const row = await findOwned(c, id);
  if (!row) return c.notFound();
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body))
    return c.json({ error: "Datos inválidos" }, 400);
  const data = mapReceipt({ ...row, ...body });
  const errors = invalid(data);
  if (body.confirmed === true && errors.length)
    return c.json({ error: "Revisa los campos marcados", fields: errors }, 422);
  const duplicateOfId = await duplicate(db, row, data);
  if (duplicateOfId && body.confirmed === true && body.allowDuplicate !== true)
    return c.json({ error: "Ya lo tenías registrado", duplicateOfId }, 409);
  const [saved] = await db
    .update(d)
    .set({
      ...data,
      duplicateOfId,
      confirmed: body.confirmed === true,
      status: "ready",
      extractionSource: row.extractionSource ?? "manual",
      wasUserCorrected: true,
      updatedAt: new Date(),
    })
    .where(owned(uid, id))
    .returning();
  return saved ? c.json(view(saved)) : c.notFound();
});
app.delete("/documents/:id", async (c) => {
  const row = await findOwned(c, c.req.param("id"));
  if (!row) return c.notFound();
  await c.env.FILES.delete(row.objectKey);
  await c.var.db.delete(d).where(eq(d.id, row.id));
  return c.body(null, 204);
});
app.delete("/me", async (c) => {
  const { db, uid } = c.var;
  const rows = await db.select({ key: d.objectKey }).from(d).where(eq(d.userId, uid));
  for (let i = 0; i < rows.length; i += 1000)
    await c.env.FILES.delete(rows.slice(i, i + 1000).map((r) => r.key));
  await db.delete(user).where(eq(user.id, uid));
  return c.body(null, 204);
});
export default { fetch: app.fetch, queue };
