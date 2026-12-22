import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { queue } from "./read";
import { documents } from "./schema";
import { addDocument, db, env, files, reset } from "./testing";

vi.mock("./db", async () => {
  const testing = await import("./testing");
  return { connect: () => testing.db };
});
const mistral = vi.fn();
const QR = "20100070970|03|B003|32|0.00|42.00|2026-05-07|1|12345678";
const unread = {
  status: "pending",
  issuerName: null,
  issuerTaxId: null,
  documentNumber: null,
  documentType: "unknown",
  totalAmount: null,
} as const;
const annotation = (data: object | null) =>
  Response.json({ document_annotation: data && JSON.stringify(data) });

async function process(id: string, attempts = 1) {
  const message = { body: id, attempts, ack: vi.fn(), retry: vi.fn() };
  await queue({ messages: [message] } as unknown as MessageBatch<string>, env);
  const [row] = await db.select().from(documents).where(eq(documents.id, id));
  return { message, row };
}
beforeEach(async () => {
  await reset();
  vi.stubGlobal("fetch", mistral);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

it("usa el QR sin enviar la foto a Mistral", async () => {
  const { id } = await addDocument({ ...unread, qr: QR });
  const { message, row } = await process(id);
  expect(row).toMatchObject({
    status: "ready",
    extractionSource: "qr",
    documentNumber: "B003-32",
    totalAmount: "42.00",
  });
  expect(mistral).not.toHaveBeenCalled();
  expect(message.ack).toHaveBeenCalled();
});
it("completa el comercio del QR con uno anterior del mismo RUC y usuario", async () => {
  await addDocument({ userId: "beto", issuerName: "Ajeno" });
  const first = await addDocument({ ...unread, qr: QR });
  expect((await process(first.id)).row).toMatchObject({ issuerName: null });
  await addDocument({ issuerName: "Bodega Lima" });
  const second = await addDocument({ ...unread, qr: QR.replace("|32|", "|33|") });
  expect((await process(second.id)).row).toMatchObject({ issuerName: "Bodega Lima" });
});
it("guarda la lectura de Mistral aunque copie títulos y separadores de miles", async () => {
  mistral.mockResolvedValue(
    annotation({
      issuerName: "Café",
      documentType: "FACTURA ELECTRÓNICA",
      currencyCode: "US$",
      totalAmount: "1,234.50",
    }),
  );
  const { id } = await addDocument(unread);
  expect((await process(id)).row).toMatchObject({
    extractionSource: "ocr",
    issuerName: "Café",
    documentType: "factura",
    currencyCode: "USD",
    totalAmount: "1234.50",
  });
});
it("pasa a revisión si Mistral no reconoce ningún dato", async () => {
  mistral.mockResolvedValue(annotation(null));
  const { id } = await addDocument(unread);
  expect((await process(id)).row).toMatchObject({ status: "ready", totalAmount: null });
});
it("enlaza la copia con el comprobante anterior", async () => {
  const original = await addDocument({ documentNumber: "B003-00032" });
  const copy = await addDocument({ ...unread, qr: QR });
  expect((await process(copy.id)).row).toMatchObject({ duplicateOfId: original.id });
});
it("aplaza el mensaje ante un 429", async () => {
  mistral.mockResolvedValue(new Response(null, { status: 429 }));
  const { id } = await addDocument(unread);
  const { message, row } = await process(id, 2);
  expect(message.retry).toHaveBeenCalledWith({ delaySeconds: 60 });
  expect(message.ack).not.toHaveBeenCalled();
  expect(row).toMatchObject({ status: "pending" });
});
it("permite la revisión manual cuando se agotan los reintentos", async () => {
  const { id, objectKey } = await addDocument(unread);
  files.delete(objectKey);
  const { message, row } = await process(id, 5);
  expect(row).toMatchObject({ status: "failed" });
  expect(message.ack).toHaveBeenCalled();
});
it("deja de llamar a Mistral al superar el tope mensual", async () => {
  mistral.mockImplementation(async () => annotation({ totalAmount: "5.00" }));
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    const { id } = await addDocument(unread);
    statuses.push((await process(id)).row?.status);
  }
  expect(statuses).toEqual(["ready", "ready", "failed"]);
  expect(mistral).toHaveBeenCalledTimes(2);
});
it("no pisa una corrección hecha antes de terminar la lectura", async () => {
  const { id } = await addDocument({ issuerName: "Corregido", qr: QR });
  const { message, row } = await process(id);
  expect(row).toMatchObject({ issuerName: "Corregido" });
  expect(message.ack).toHaveBeenCalled();
});
