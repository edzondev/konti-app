import { describe, it, expect } from "vitest";
import { amount, date, invalid, monthInLima, parseQr, ruc, type Receipt } from "@repo/receipt";
import { mapReceipt } from "./read";
import { csv } from "./export";

const invoice: Receipt = {
  issuerName: 'Café "Lima", SAC',
  issuerTaxId: "20100070970",
  documentType: "factura",
  documentNumber: "F001-000017",
  issueDate: "2024-02-29",
  clientTaxId: "10412345679",
  totalAmount: "118.00",
  igvAmount: "18.00",
};

describe("QR de comprobantes", () => {
  it("respeta posiciones, ceros y RUC del adquirente", () => {
    expect(
      parseQr("20100070970|01|F001|000017|18.00|118.00|2024-02-29|6|10412345679|hash|"),
    ).toEqual({ ...invoice, issuerName: null });
  });
  it("distingue DNI de RUC en una boleta sin IGV", () => {
    expect(parseQr("20100070970|03|B012|25|0.00|12.00|2026-12-02|1|12345678")).toMatchObject({
      documentType: "boleta",
      clientTaxId: null,
      igvAmount: "0.00",
    });
  });
  it.each([
    "https://example.org",
    "20100070970|01|F001|1||50.00|2026-01-01",
    "20100070970|07|F001|1|9|50|2026-01-01",
  ])("deriva a OCR si no puede interpretar %s", (raw) => expect(parseQr(raw)).toBeNull());
});
it("normaliza montos del OCR sin convertir faltantes en cero", () => {
  expect(
    mapReceipt({
      ...invoice,
      totalAmount: "118,00",
      igvAmount: 0,
      documentNumber: " f001 - 12 ",
      issueDate: "2026-02-29",
    }),
  ).toEqual({ ...invoice, igvAmount: "0.00", documentNumber: "F001-12", issueDate: null });
  expect(mapReceipt({ totalAmount: "??" })).toMatchObject({
    totalAmount: null,
    documentType: "unknown",
    igvAmount: null,
  });
});
it("solo exige RUC del cliente en la factura", () => {
  expect(invalid(invoice)).toEqual([]);
  expect(invalid({ ...invoice, clientTaxId: null })).toEqual(["clientTaxId"]);
  expect(invalid({ ...invoice, clientTaxId: null, documentType: "boleta" })).toEqual([]);
});
it("rechaza un dígito verificador incorrecto o longitud inválida", () => {
  expect(ruc("20100070971")).toBe(false);
  expect(ruc("2010007097")).toBe(false);
});
it.each(["2026-02-29", "2025-13-01", "2026-04-31", "01-01-2026"])("rechaza %s", (value) =>
  expect(date(value)).toBe(false),
);
it.each(["-0.01", "1e4", "23.234", "", "1234567890123.00"])("rechaza monto %s", (value) =>
  expect(amount(value)).toBe(false),
);
it("marca solo el IGV si supera el total", () =>
  expect(invalid({ ...invoice, igvAmount: "118.01" })).toEqual(["igvAmount"]));
it("usa el último día de Lima aunque haya cambiado el año UTC", () =>
  expect(monthInLima(new Date("2026-01-01T04:59:59Z"))).toBe("2025-12"));
it("exporta ocho columnas en orden, preservando acentos y comillas", () => {
  expect(csv([invoice])).toBe(
    '\uFEFFFecha,Tipo,Serie-correlativo,RUC emisor,Emisor,RUC cliente,Total,IGV\r\n"2024-02-29","factura","F001-000017","20100070970","Café ""Lima"", SAC","10412345679","118.00","18.00"\r\n',
  );
});
it("neutraliza fórmulas y saltos de línea en nombres", () =>
  expect(csv([{ ...invoice, issuerName: " =CMD\nA" }])).toContain('"\'=CMD A"'));
