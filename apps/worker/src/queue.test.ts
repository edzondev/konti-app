import { afterEach, it, expect, vi } from "vitest";
import { queue } from "./read";
import type { Env } from "./db";

const { save, load } = vi.hoisted(() => ({ save: vi.fn(), load: vi.fn() }));
vi.mock("./db", () => ({
  connect: () => ({
    select: () => ({ from: () => ({ where: load }) }),
    update: () => ({ set: (changes: unknown) => ({ where: () => save(changes) }) }),
  }),
}));
const get = vi.fn();
const env = { FILES: { get } } as unknown as Env;
const remote = vi.fn();
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function processMessage(attempts = 1, qr = "") {
  const message = { body: "doc", attempts, ack: vi.fn(), retry: vi.fn() };
  vi.stubGlobal("fetch", remote);
  load
    .mockReturnValueOnce([{ userId: "owner", mimeType: "image/jpeg", objectKey: "receipt.jpg" }])
    .mockReturnValue({ limit: () => [] });
  get.mockResolvedValue(Object.assign(new Response("photo"), { customMetadata: { qr } }));
  await queue({ messages: [message] } as unknown as MessageBatch<string>, env);
  return message;
}

it("usa el QR guardado con el original sin enviar la foto a Mistral", async () => {
  const message = await processMessage(
    1,
    "20100070970|03|B003|32|0.00|42.00|2026-05-07|1|12345678",
  );
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      extractionSource: "qr",
      documentNumber: "B003-32",
      totalAmount: "42.00",
    }),
  );
  expect(remote).not.toHaveBeenCalled();
  expect(message.ack).toHaveBeenCalled();
});
it("guarda la lectura de Mistral cuando no hay QR", async () => {
  remote.mockResolvedValue(
    Response.json({
      document_annotation: JSON.stringify({ issuerName: "Café", totalAmount: "25,90" }),
    }),
  );
  await processMessage();
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({ extractionSource: "ocr", issuerName: "Café", totalAmount: "25.90" }),
  );
});
it("aplaza el mensaje ante un 429 sin marcarlo como procesado", async () => {
  remote.mockResolvedValue(new Response(null, { status: 429 }));
  const message = await processMessage(2);
  expect(message.retry).toHaveBeenCalled();
  expect(message.ack).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});
it("permite la revisión manual cuando se agotan los reintentos", async () => {
  remote.mockResolvedValue(new Response(null, { status: 503 }));
  const message = await processMessage(5);
  expect(save).toHaveBeenCalledWith({ status: "failed" });
  expect(message.ack).toHaveBeenCalled();
});
it("ignora mensajes para comprobantes que ya no están pendientes", async () => {
  load.mockReturnValueOnce([]);
  const message = await processMessage();
  expect(get).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(message.ack).toHaveBeenCalled();
});
