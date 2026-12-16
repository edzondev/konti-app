import { it, expect, vi, beforeEach } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import worker from "./index";
import type { Env } from "./db";
const { session, select, insert } = vi.hoisted(() => ({
  session: vi.fn(),
  select: vi.fn(),
  insert: vi.fn(),
}));
vi.mock("./db", () => ({
  auth: () => ({ api: { getSession: session } }),
  connect: () => ({ select, insert }),
}));
const files = { get: vi.fn(), put: vi.fn(), delete: vi.fn() };
const send = vi.fn();
const env = { FILES: files, OCR: { send } } as unknown as Env;
const row = {
  id: "12345678-1234-1234-1234-123456789abc",
  confirmed: true,
  objectKey: "test.pdf",
  issueDate: "2026-01-01",
  issuerTaxId: "20100070970",
  documentType: "boleta",
  issuerName: "Comercio",
  documentNumber: "B001-1",
  totalAmount: "45.00",
  igvAmount: "0.00",
};
function request(path: string, method = "GET", body?: BodyInit) {
  return worker.fetch(new Request("https://konti.test" + path, { method, body }), env);
}
function month(rows: unknown[]) {
  select.mockReturnValue({ from: () => ({ where: () => ({ orderBy: () => rows }) }) });
}
function upload(added: boolean) {
  insert.mockReturnValue({
    values: () => ({ onConflictDoNothing: () => ({ returning: () => (added ? [row] : []) }) }),
  });
  const form = new FormData();
  form.append("file", new File(["%PDF-1.4"], "test.pdf", { type: "application/pdf" }));
  return request("/documents", "POST", form);
}
beforeEach(() => {
  vi.resetAllMocks();
  session.mockResolvedValue({ user: { id: "u" } });
});
it("rechaza el acceso anónimo antes de consultar comprobantes", async () => {
  session.mockResolvedValue(null);
  expect((await request("/documents")).status).toBe(401);
  expect(select).not.toHaveBeenCalled();
});
it("rechaza meses imposibles", async () => {
  expect((await request("/exports?month=2026-13")).status).toBe(400);
  expect(select).not.toHaveBeenCalled();
});
it("no revela rutas de almacenamiento al listar el mes", async () => {
  month([row]);
  const res = await request("/documents?month=2026-01");
  expect(res.status).toBe(200);
  expect(await res.text()).not.toContain("test.pdf");
});
it("no lee R2 para un documento ajeno o inexistente", async () => {
  select.mockReturnValue({ from: () => ({ where: () => [] }) });
  expect((await request("/documents/" + row.id + "/image")).status).toBe(404);
  expect(files.get).not.toHaveBeenCalled();
});
it("solo encola el identificador del documento nuevo", async () => {
  expect((await upload(true)).status).toBe(201);
  expect(send).toHaveBeenCalledWith(row.id);
});
it("descarta la copia binaria si ya había el mismo hash", async () => {
  select.mockReturnValue({ from: () => ({ where: () => [row] }) });
  const res = await upload(false);
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ existing: { id: row.id } });
  expect(send).not.toHaveBeenCalled();
  expect(files.delete).toHaveBeenCalledWith(files.put.mock.calls[0]?.[0]);
});
it("advierte si ya existía la serie del emisor antes de confirmar", async () => {
  select
    .mockReturnValueOnce({ from: () => ({ where: () => [row] }) })
    .mockReturnValueOnce({ from: () => ({ where: () => ({ limit: () => [{ id: "otro" }] }) }) });
  const res = await request("/documents/" + row.id, "PATCH", JSON.stringify({ confirmed: true }));
  expect(res.status).toBe(409);
  expect(await res.json()).toMatchObject({ duplicateOfId: "otro" });
});
it("evita generar un paquete vacío", async () => {
  month([{ ...row, confirmed: false }]);
  expect((await request("/exports?month=2026-01")).status).toBe(409);
});
it("un lector ZIP recupera el CSV y los dos originales confirmados", async () => {
  month([
    row,
    { ...row, id: "dos", objectKey: "foto.jpg", documentNumber: "B001-2" },
    { ...row, confirmed: false, issuerName: "Ignorar" },
  ]);
  files.get.mockImplementation((key: string) => new Response("contenido " + key));
  const res = await request("/exports?month=2026-01");
  expect(res.headers.get("Content-Type")).toBe("application/zip");
  const zip = unzipSync(new Uint8Array(await res.arrayBuffer()));
  expect(Object.keys(zip)).toHaveLength(3);
  expect(strFromU8(zip["2026-01.csv"]!)).not.toContain("Ignorar");
  expect(strFromU8(zip["2026-01-01_20100070970_B001-1_" + row.id + ".pdf"]!)).toBe(
    "contenido test.pdf",
  );
  expect(strFromU8(zip["2026-01-01_20100070970_B001-2_dos.jpg"]!)).toBe("contenido foto.jpg");
});
