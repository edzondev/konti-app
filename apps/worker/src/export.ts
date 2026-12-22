import { makeZip } from "client-zip";
import type { Receipt } from "@repo/receipt";
import type { documents } from "./schema";
function cell(text: string | null) {
  const clean = (text ?? "")
    .replace(/[\r\n\t]/g, " ")
    .trim()
    .replaceAll('"', '""');
  return '"' + (/^[=+@-]/.test(clean) ? "'" : "") + clean + '"';
}
export function csv(rows: Receipt[]) {
  return (
    "\uFEFFFecha,Tipo,Serie-correlativo,RUC emisor,Emisor,RUC cliente,Moneda,Total,IGV\r\n" +
    rows
      .map(
        (r) =>
          [
            r.issueDate,
            r.documentType,
            r.documentNumber,
            r.issuerTaxId,
            r.issuerName,
            r.clientTaxId,
            r.currencyCode,
            r.totalAmount,
            r.igvAmount,
          ]
            .map(cell)
            .join(",") + "\r\n",
      )
      .join("")
  );
}
export function archive(files: R2Bucket, rows: (typeof documents.$inferSelect)[], month: string) {
  async function* entries() {
    yield { name: month + ".csv", input: csv(rows) };
    const missing: string[] = [];
    for (const r of rows) {
      const name = `${r.issueDate}_${r.issuerTaxId}_${r.documentNumber}_${r.id}.${r.objectKey.split(".").pop()}`;
      const file = await files.get(r.objectKey);
      if (file) yield { name, input: file.body };
      else missing.push(name);
    }
    // La respuesta ya empezó: lanzar un error aquí entregaría un ZIP corrupto con estado 200.
    if (missing.length) {
      console.error("Originales ausentes", { missing });
      yield { name: "ORIGINALES-AUSENTES.txt", input: missing.join("\r\n") };
    }
  }
  return new Response(makeZip(entries()), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="Konti-' + month + '.zip"',
      "Cache-Control": "private, no-store",
    },
  });
}
