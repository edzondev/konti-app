import {
  type AnySQLiteColumn,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema.js";
import { instant, now } from "./columns.js";

/** Un comprobante capturado por el usuario: pending → ready | failed. El original vive en R2. */
export const documents = sqliteTable(
  "documents",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").$type<"pending" | "ready" | "failed">().default("pending").notNull(),

    // Archivo en R2
    objectKey: text("object_key").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    source: text("source").$type<"camera" | "gallery" | "share">().notNull(),

    // Datos leídos o corregidos por el usuario
    documentType: text("document_type")
      .$type<"boleta" | "factura" | "unknown">()
      .default("unknown")
      .notNull(),
    documentNumber: text("document_number"),
    issuerName: text("issuer_name"),
    issuerTaxId: text("issuer_tax_id"),
    clientTaxId: text("client_tax_id"),
    issueDate: text("issue_date"), // AAAA-MM-DD
    currencyCode: text("currency_code"),
    // SQLite no tiene decimales exactos: los montos se guardan como texto, "1234.50".
    totalAmount: text("total_amount"),
    igvAmount: text("igv_amount"),

    extractionSource: text("extraction_source").$type<"qr" | "ocr" | "manual">(),
    wasUserCorrected: integer("was_user_corrected", { mode: "boolean" }).default(false).notNull(),
    confirmed: integer("confirmed", { mode: "boolean" }).default(false).notNull(),
    duplicateOfId: text("duplicate_of_id").references((): AnySQLiteColumn => documents.id, {
      onDelete: "set null",
    }),

    createdAt: instant("created_at").$defaultFn(now).notNull(),
    updatedAt: instant("updated_at").$defaultFn(now).notNull(),
  },
  (table) => [
    index("documents_user_date_idx").on(table.userId, table.issueDate),
    uniqueIndex("documents_user_sha256_uidx").on(table.userId, table.sha256),
    // Evita recorrer la tabla entera al borrar un comprobante que tiene copias.
    index("documents_duplicate_of_idx").on(table.duplicateOfId),
  ],
);

/** Páginas enviadas a Mistral por mes (America/Lima), para respetar OCR_MONTHLY_LIMIT. */
export const ocrUsage = sqliteTable("ocr_usage", {
  month: text("month").primaryKey(),
  pages: integer("pages").notNull(),
});
