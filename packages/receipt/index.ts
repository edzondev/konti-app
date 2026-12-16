export const fields = [
  "issuerName",
  "issuerTaxId",
  "documentType",
  "documentNumber",
  "issueDate",
  "clientTaxId",
  "totalAmount",
  "igvAmount",
] as const;
export type Field = (typeof fields)[number];
export type Receipt = Record<Field, string | null>;
export type DocumentRow = Receipt & {
  id: string;
  status: "failed" | "ready" | "pending";
  confirmed: boolean;
  duplicateOfId: string | null;
  mimeType: string;
  extractionSource: string | null;
  createdAt: string;
  currencyCode: string | null;
};

export function ruc(value: string) {
  if (!/^(10|15|16|17|20)\d{9}$/.test(value)) return false;
  const sum = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((n, w, i) => n + w * Number(value[i]), 0);
  return (11 - (sum % 11)) % 10 === Number(value[10]);
}
export function date(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}
export function amount(value: string) {
  return /^\d{1,12}(\.\d{1,2})?$/.test(value);
}
export function invalid(d: Receipt) {
  const valid: Record<Field, boolean> = {
    issuerName: !!d.issuerName?.trim(),
    issuerTaxId: ruc(d.issuerTaxId ?? ""),
    documentType: d.documentType === "boleta" || d.documentType === "factura",
    documentNumber: /^[A-Z0-9]{1,4}-\d{1,8}$/.test(d.documentNumber ?? ""),
    issueDate: date(d.issueDate ?? ""),
    clientTaxId: d.clientTaxId ? ruc(d.clientTaxId) : d.documentType !== "factura",
    totalAmount: amount(d.totalAmount ?? "") && Number(d.totalAmount) > 0,
    igvAmount:
      amount(d.igvAmount ?? "") &&
      (!amount(d.totalAmount ?? "") || Number(d.igvAmount) <= Number(d.totalAmount)),
  };
  return fields.filter((k) => !valid[k]);
}
export function parseQr(raw: string) {
  const [issuerTaxId, code, series, num, igvAmount, totalAmount, issueDate, identity, client] = raw
    .split("|")
    .map((p) => p.trim());
  if (
    !issuerTaxId ||
    !ruc(issuerTaxId) ||
    !issueDate ||
    !date(issueDate) ||
    !["01", "03"].includes(code ?? "") ||
    !series ||
    !num ||
    !amount(totalAmount ?? "") ||
    !amount(igvAmount ?? "")
  )
    return null;
  return {
    issuerTaxId,
    documentType: code === "01" ? "factura" : "boleta",
    documentNumber: series + "-" + num,
    issueDate,
    igvAmount: igvAmount!,
    totalAmount: totalAmount!,
    clientTaxId: identity === "6" ? client || null : null,
    issuerName: null,
  };
}
export function monthInLima(now = new Date()) {
  return new Date(now.getTime() - 5 * 3600000).toISOString().slice(0, 7);
}
