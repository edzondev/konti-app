import { beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { strFromU8, unzipSync } from "fflate";
import worker from "./index";
import { documents, user } from "./schema";
import { addDocument, db, env, files, limit, reset, send } from "./testing";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("./db", async () => {
  const testing = await import("./testing");
  return { connect: () => testing.db, auth: () => ({ api: { getSession: session } }) };
});
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
const as = (id: string) => session.mockResolvedValue({ user: { id } });
const request = async (path: string, method = "GET", body?: BodyInit) =>
  worker.fetch(new Request("https://konti.test" + path, { method, body }), env);
const patch = (id: string, body: object) =>
  request("/documents/" + id, "PATCH", JSON.stringify(body));
const find = async (id: string) =>
  (await db.select().from(documents).where(eq(documents.id, id)))[0];
const QR = "20100070970|03|B003|32|0.00|42.00|2026-05-07|1|12345678";
function upload(content: string, type = "application/pdf", qr?: string) {
  const form = new FormData();
  if (qr) form.append("qr", qr);
  form.append("file", new File([content], "test", { type }));
  return request("/documents", "POST", form);
}
beforeEach(async () => {
  await reset();
  as("ana");
});

it("rechaza el acceso anónimo", async () => {
  session.mockResolvedValue(null);
  expect((await request("/documents?month=2026-01")).status).toBe(401);
});
it.each(["", "?month=2026-13", "?month=enero"])("rechaza el mes %s", async (query) => {
  expect((await request("/documents" + query)).status).toBe(400);
  expect((await request("/exports" + query)).status).toBe(400);
});
it("agrupa por emisión y, si falta la fecha, por el día de captura en Lima", async () => {
  const issued = await addDocument();
  const captured = await addDocument({
    issueDate: null,
    createdAt: new Date("2026-02-01T04:59:00Z"),
  });
  await addDocument({ issueDate: null, createdAt: new Date("2026-02-01T05:01:00Z") });
  await addDocument({ userId: "beto" });
  const res = await request("/documents?month=2026-01");
  const rows = (await res.json()) as { id: string }[];
  expect(rows.map((r) => r.id).sort()).toEqual([issued.id, captured.id].sort());
  expect(JSON.stringify(rows)).not.toContain(issued.objectKey);
});
it("muestra primero los que no tienen fecha y luego los más recientes", async () => {
  const at = { createdAt: new Date("2026-01-10T12:00:00Z") };
  const first = await addDocument({ ...at, issueDate: "2026-01-02" });
  const undated = await addDocument({ ...at, issueDate: null });
  const last = await addDocument({ ...at, issueDate: "2026-01-09" });
  const res = await request("/documents?month=2026-01");
  const rows = (await res.json()) as { id: string }[];
  expect(rows.map((r) => r.id)).toEqual([undated.id, last.id, first.id]);
});
it("al borrar el original, la copia queda sin aviso de duplicado", async () => {
  const original = await addDocument();
  const copy = await addDocument({ duplicateOfId: original.id });
  expect((await request("/documents/" + original.id, "DELETE")).status).toBe(204);
  expect(await find(copy.id)).toMatchObject({ duplicateOfId: null });
});
it("oculta los comprobantes de otra persona", async () => {
  const { id } = await addDocument({ status: "failed" });
  as("beto");
  const statuses = await Promise.all([
    request("/documents/" + id),
    request(`/documents/${id}/image`),
    request(`/documents/${id}/retry`, "POST"),
    patch(id, { issuerName: "Robo" }),
    request("/documents/" + id, "DELETE"),
  ]);
  expect(statuses.map((r) => r.status)).toEqual([404, 404, 404, 404, 404]);
  expect(await find(id)).toMatchObject({ issuerName: "Comercio" });
});
it("responde 404 a un identificador mal formado", async () => {
  expect((await request("/documents/foo")).status).toBe(404);
  expect((await patch("foo", {})).status).toBe(404);
});

it("guarda el archivo y encola solo el identificador", async () => {
  const res = await upload("uno");
  const { id } = (await res.json()) as { id: string };
  expect(res.status).toBe(201);
  expect(send).toHaveBeenCalledWith(id);
  expect(files.size).toBe(1);
});
it("con QR devuelve el comprobante leído sin pasar por la cola", async () => {
  await addDocument({ userId: "beto", issuerName: "Ajeno" });
  const first = await upload("a", "image/jpeg", QR);
  expect(first.status).toBe(201);
  expect(await first.json()).toMatchObject({
    status: "ready",
    extractionSource: "qr",
    documentNumber: "B003-32",
    totalAmount: "42.00",
    issuerName: null,
  });
  await addDocument({ issuerName: "Bodega Lima" });
  const second = await upload("b", "image/jpeg", QR.replace("|32|", "|33|"));
  expect(await second.json()).toMatchObject({ issuerName: "Bodega Lima" });
  expect(send).not.toHaveBeenCalled();
});
it("al reintentar un comprobante con QR tampoco usa la cola", async () => {
  const { id } = await addDocument({ status: "failed", documentNumber: null, qr: QR });
  const res = await request(`/documents/${id}/retry`, "POST");
  expect(await res.json()).toMatchObject({ status: "ready", documentNumber: "B003-32" });
  expect(send).not.toHaveBeenCalled();
});
it("descarta la copia si ya existe el mismo archivo", async () => {
  const { id } = (await (await upload("uno")).json()) as { id: string };
  const res = await upload("uno");
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ existing: { id } });
  expect(files.size).toBe(1);
  expect(send).toHaveBeenCalledTimes(1);
});
it("rechaza formatos no admitidos y subidas por encima del límite", async () => {
  expect((await upload("<html>", "text/html")).status).toBe(400);
  limit.mockResolvedValue({ success: false });
  expect((await upload("dos")).status).toBe(429);
  expect(files.size).toBe(0);
});
it("deja el comprobante listo para reintentar si la cola no responde", async () => {
  send.mockRejectedValueOnce(Error("cola caída"));
  const { id, status } = (await (await upload("tres")).json()) as { id: string; status: string };
  expect(status).toBe("failed");
  const res = await request(`/documents/${id}/retry`, "POST");
  expect(await res.json()).toMatchObject({ id, status: "pending" });
  expect(send).toHaveBeenLastCalledWith(id);
});
it("da por fallida una lectura abandonada y permite reintentarla", async () => {
  const stuck = await addDocument({ status: "pending", updatedAt: minutesAgo(16) });
  const fresh = await addDocument({ status: "pending", updatedAt: minutesAgo(5) });
  expect(await (await request("/documents/" + stuck.id)).json()).toMatchObject({
    status: "failed",
  });
  expect(await (await request("/documents/" + fresh.id)).json()).toMatchObject({
    status: "pending",
  });
  expect((await request(`/documents/${stuck.id}/retry`, "POST")).status).toBe(200);
  expect(send).toHaveBeenCalledTimes(1);
  await request(`/documents/${fresh.id}/retry`, "POST");
  expect(send).toHaveBeenCalledTimes(1);
});

it("no confirma datos incompletos", async () => {
  const { id } = await addDocument({ issuerName: null });
  const res = await patch(id, { confirmed: true });
  expect(res.status).toBe(422);
  expect(await res.json()).toMatchObject({ fields: ["issuerName"] });
});
it("conserva la moneda al confirmar", async () => {
  const { id } = await addDocument({ currencyCode: "USD" });
  expect((await patch(id, { confirmed: true })).status).toBe(200);
  expect(await find(id)).toMatchObject({ currencyCode: "USD", confirmed: true });
});
it("advierte del duplicado en la copia, no en el original", async () => {
  const original = await addDocument({ documentNumber: "B001-7", createdAt: minutesAgo(10) });
  const copy = await addDocument({ documentNumber: "b001-0007" });
  expect((await patch(original.id, { confirmed: true })).status).toBe(200);
  const res = await patch(copy.id, { confirmed: true });
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ duplicateOfId: original.id });
  expect((await patch(copy.id, { confirmed: true, allowDuplicate: true })).status).toBe(200);
});
it("advierte si se corrige el número y coincide con uno ya confirmado", async () => {
  const older = await addDocument({ createdAt: minutesAgo(10) });
  await addDocument({ documentNumber: "B001-900", confirmed: true });
  expect((await patch(older.id, { documentNumber: "B001-900", confirmed: true })).status).toBe(409);
});

it("evita generar un paquete vacío", async () => {
  await addDocument();
  expect((await request("/exports?month=2026-01")).status).toBe(409);
});
it("entrega un ZIP legible con el CSV y los originales confirmados", async () => {
  const row = await addDocument({ confirmed: true });
  await addDocument({ issuerName: "Ignorar" });
  const res = await request("/exports?month=2026-01");
  const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
  expect(Object.keys(zip)).toHaveLength(2);
  expect(strFromU8(zip["2026-01.csv"]!)).not.toContain("Ignorar");
  const name = `2026-01-01_20100070970_${row.documentNumber}_${row.id}.jpg`;
  expect(strFromU8(zip[name]!)).toBe(row.objectKey);
});
it("si falta un original, el ZIP sigue siendo legible y lo indica", async () => {
  const lost = await addDocument({ confirmed: true });
  await addDocument({ confirmed: true });
  files.delete(lost.objectKey);
  const res = await request("/exports?month=2026-01");
  const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
  expect(Object.keys(zip)).toHaveLength(3);
  expect(strFromU8(zip["ORIGINALES-AUSENTES.txt"]!)).toContain(lost.id);
});
it("elimina la cuenta con sus archivos sin tocar los de otros", async () => {
  await addDocument();
  const other = await addDocument({ userId: "beto" });
  expect((await request("/me", "DELETE")).status).toBe(204);
  expect([...files.keys()]).toEqual([other.objectKey]);
  expect((await db.select().from(user)).map((u) => u.id)).toEqual(["beto"]);
  expect(await db.select().from(documents)).toHaveLength(1);
});
