import { beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { queue } from "./read";
import { documents, ocrUsage } from "./schema";
import { addDocument, db, env, files, reset, run, toMarkdown } from "./testing";

vi.mock("./db", async () => {
  const testing = await import("./testing");
  return { connect: () => testing.db };
});
const unread = {
  status: "pending",
  issuerName: null,
  issuerTaxId: null,
  documentNumber: null,
  documentType: "unknown",
  totalAmount: null,
} as const;
const answer = (data: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });

async function process(id: string, attempts = 1) {
  const message = { body: id, attempts, ack: vi.fn(), retry: vi.fn() };
  await queue({ messages: [message] } as unknown as MessageBatch<string>, env);
  const [row] = await db.select().from(documents).where(eq(documents.id, id));
  return { message, row };
}
beforeEach(async () => {
  await reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

it("guarda la lectura aunque copie títulos y separadores de miles", async () => {
  run.mockResolvedValue(
    answer({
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
it("pasa a revisión si la IA no reconoce ningún dato", async () => {
  run.mockResolvedValue(answer({}));
  const { id } = await addDocument(unread);
  expect((await process(id)).row).toMatchObject({ status: "ready", totalAmount: null });
});
it("enlaza la copia con el comprobante anterior", async () => {
  const original = await addDocument({ documentNumber: "B003-00032" });
  const copy = await addDocument(unread);
  run.mockResolvedValue(
    answer({ issuerTaxId: "20100070970", documentNumber: "B003-32", totalAmount: "42.00" }),
  );
  expect((await process(copy.id)).row).toMatchObject({ duplicateOfId: original.id });
});
it("deja en blanco un total que en realidad es el subtotal", async () => {
  run.mockResolvedValueOnce(answer({ totalAmount: "93,98", igvAmount: "16,92" }));
  const wrong = await addDocument(unread);
  expect((await process(wrong.id)).row).toMatchObject({ totalAmount: null, igvAmount: "16.92" });
  run.mockResolvedValueOnce(answer({ totalAmount: "110.90", igvAmount: "16.92" }));
  const right = await addDocument(unread);
  expect((await process(right.id)).row).toMatchObject({ totalAmount: "110.90" });
});
it("lee el texto de los PDF", async () => {
  toMarkdown.mockResolvedValue({ format: "markdown", data: "BOLETA B001-7" });
  run.mockResolvedValue(answer({ documentNumber: "B001-7" }));
  const { id } = await addDocument({ ...unread, mimeType: "application/pdf" });
  expect((await process(id)).row).toMatchObject({ documentNumber: "B001-7" });
  const [part] = run.mock.calls[0]![1].messages[0].content;
  expect(part).toEqual({ type: "text", text: "BOLETA B001-7" });
});
it("no reintenta un rechazo permanente ni gasta el tope mensual", async () => {
  run.mockResolvedValue(new Response("Invalid data for image", { status: 400 }));
  const image = await process((await addDocument(unread)).id);
  toMarkdown.mockResolvedValue({ format: "error", error: "Invalid PDF" });
  const pdf = await process((await addDocument({ ...unread, mimeType: "application/pdf" })).id);
  for (const { message, row } of [image, pdf]) {
    expect(row).toMatchObject({ status: "failed" });
    expect(message.ack).toHaveBeenCalled();
    expect(message.retry).not.toHaveBeenCalled();
  }
  expect(console.error).toHaveBeenCalledWith(
    "Lectura fallida",
    expect.objectContaining({ error: "Error: IA 400: Invalid data for image" }),
  );
  expect(await db.select().from(ocrUsage)).toEqual([]);
});
it("reintenta una respuesta a medias", async () => {
  run.mockResolvedValue(Response.json({ choices: [{ message: { content: '{"totalAmount": ' } }] }));
  const { message } = await process((await addDocument(unread)).id);
  expect(message.retry).toHaveBeenCalledWith({ delaySeconds: 30 });
});
it("aplaza el mensaje ante un 429", async () => {
  run.mockResolvedValue(new Response(null, { status: 429 }));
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
it("deja de llamar a la IA al superar el tope mensual", async () => {
  run.mockImplementation(async () => answer({ totalAmount: "5.00" }));
  const statuses = [];
  for (let i = 0; i < 3; i++) {
    const { id } = await addDocument(unread);
    statuses.push((await process(id)).row?.status);
  }
  expect(statuses).toEqual(["ready", "ready", "failed"]);
  expect(run).toHaveBeenCalledTimes(2);
});
it("no pisa una corrección hecha antes de terminar la lectura", async () => {
  const { id } = await addDocument({ issuerName: "Corregido" });
  const { message, row } = await process(id);
  expect(row).toMatchObject({ issuerName: "Corregido" });
  expect(run).not.toHaveBeenCalled();
  expect(message.ack).toHaveBeenCalled();
});
