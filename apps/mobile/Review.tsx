import { useState } from "react";
import { Alert, View, TextInput, Image, Pressable } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { fields, invalid, type Field, type DocumentRow } from "@repo/receipt";
import { api, Duplicate, headers, imageUrl, share } from "./api";
import { T, Button, Sheet, styles, amber, green, ink, muted, report, money } from "./ui";
const labels: Record<Field, string> = {
  issuerName: "Comercio",
  issuerTaxId: "RUC emisor",
  documentType: "Tipo",
  documentNumber: "Serie-número",
  issueDate: "Fecha",
  currencyCode: "Moneda",
  totalAmount: "Total",
  igvAmount: "IGV",
  clientTaxId: "RUC cliente",
};
const options: Partial<Record<Field, string[]>> = {
  documentType: ["boleta", "factura"],
  currencyCode: ["PEN", "USD"],
};
function clean(k: Field, value: string) {
  if (k === "issueDate")
    return value
      .replace(/\D/g, "")
      .slice(0, 8)
      .replace(/^(\d{4})(\d)/, "$1-$2")
      .replace(/^(\d{4}-\d\d)(\d)/, "$1-$2");
  if (k.endsWith("TaxId")) return value.replace(/\D/g, "").slice(0, 11);
  if (k.endsWith("Amount")) return value.replace(",", ".");
  return k === "documentNumber" ? value.toUpperCase() : value;
}
function ReceiptField({
  field: k,
  draft,
  editing,
  edit,
  change,
  ruc,
  mismatch,
  errors,
}: {
  field: Field;
  draft: DocumentRow;
  editing?: Field;
  edit: (field?: Field) => void;
  change: (field: Field, value: string) => void;
  ruc: string;
  mismatch: boolean;
  errors: Field[];
}) {
  const bad = errors.includes(k) || (k === "clientTaxId" && mismatch);
  const numeric = k !== "issuerName" && k !== "documentNumber";
  if (k === "clientTaxId" && draft.documentType === "boleta" && !draft.clientTaxId) return null;
  return (
    <View style={styles.line}>
      <Pressable
        accessibilityRole="button"
        onPress={() => edit(editing === k ? undefined : k)}
        style={[styles.row, { minHeight: 44 }]}
      >
        <T color={bad ? amber : muted}>{labels[k]}</T>
        <T
          style={{ flex: 1, textAlign: "right" }}
          mono={numeric || k === "documentNumber"}
          color={bad ? amber : ink}
        >
          {draft[k] === "unknown" || !draft[k] ? "Falta revisar" : draft[k]}
        </T>
      </Pressable>
      {editing === k && (
        <View style={{ gap: 8 }}>
          {options[k] ? (
            options[k].map((option) => (
              <Button
                key={option}
                tone="light"
                onPress={() => {
                  change(k, option);
                  edit(undefined);
                }}
              >
                {option}
              </Button>
            ))
          ) : (
            <TextInput
              autoFocus
              accessibilityLabel={labels[k]}
              style={styles.input}
              keyboardType={
                k.endsWith("Amount") ? "decimal-pad" : numeric ? "number-pad" : "default"
              }
              placeholder={k === "issueDate" ? "AAAA-MM-DD" : labels[k]}
              value={draft[k] ?? ""}
              onChangeText={(v) => change(k, v)}
            />
          )}
          {k === "clientTaxId" && mismatch && <T color={amber}>No coincide con tu RUC · {ruc}</T>}
          <Button tone="plain" onPress={() => edit(undefined)}>
            Listo
          </Button>
        </View>
      )}
    </View>
  );
}
export function Review({
  row,
  ruc,
  close,
  done,
  again,
}: {
  row: DocumentRow;
  ruc: string;
  close: () => void;
  done: (r?: DocumentRow) => void;
  again: () => void;
}) {
  const [draft, set] = useState(row);
  const [editing, edit] = useState<Field>();
  const [zoom, resize] = useState(false);
  const [busy, lock] = useState(false);
  const [duplicate, warn] = useState(!!row.duplicateOfId && !row.confirmed);
  const original = useQuery({ queryKey: ["headers", row.id], queryFn: headers, gcTime: 0 });
  const errors = invalid(draft);
  const mismatch = !!ruc && draft.documentType === "factura" && draft.clientTaxId !== ruc;
  const path = "/documents/" + row.id;
  function change(k: Field, value: string) {
    set({ ...draft, [k]: clean(k, value) });
  }
  async function save(confirmed: boolean, allowDuplicate = false) {
    lock(true);
    try {
      done(await api<DocumentRow>(path, "PATCH", { ...draft, confirmed, allowDuplicate }));
    } catch (e) {
      if (e instanceof Duplicate) warn(true);
      else report(e);
    } finally {
      lock(false);
    }
  }
  async function retry() {
    lock(true);
    try {
      await api(path + "/retry", "POST");
      done();
    } finally {
      lock(false);
    }
  }
  function confirm() {
    if (errors[0]) return edit(errors[0]);
    if (!mismatch) return save(true, duplicate);
    Alert.alert("El RUC no coincide con tu perfil", "¿Confirmas el RUC impreso?", [
      { text: "Volver" },
      { text: "Confirmar", onPress: () => save(true, duplicate) },
    ]);
  }
  function remove() {
    Alert.alert("¿Eliminar comprobante?", "También se eliminará el archivo.", [
      { text: "Cancelar" },
      {
        text: "Eliminar",
        onPress: () =>
          api(path, "DELETE")
            .then(() => done())
            .catch(report),
      },
    ]);
  }
  const pdf = row.mimeType === "application/pdf";
  return (
    <Sheet title={row.confirmed ? "Detalle" : "Verifica tu comprobante"} close={close}>
      {duplicate && (
        <View style={{ gap: 8 }}>
          <T strong color={amber} size={19}>
            Ya lo tenías registrado
          </T>
          <T>
            Coinciden el RUC y la serie-número. Comprueba el original antes de guardar dos veces.
          </T>
          <Button tone="warn" onPress={remove}>
            Eliminar esta copia
          </Button>
        </View>
      )}
      {row.status === "failed" && (
        <>
          <T color={amber}>
            No pudimos leerlo. Reintenta la lectura o ingresa los datos tocando cada fila.
          </T>
          <Button disabled={busy} onPress={() => retry().catch(report)}>
            Reintentar lectura
          </Button>
          <Button tone="light" onPress={again}>
            Tomar otra foto
          </Button>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver original"
        onPress={() =>
          pdf ? share(path + "/image", row.id + ".pdf", row.mimeType).catch(report) : resize(!zoom)
        }
        style={styles.row}
      >
        <View style={{ flex: 1 }}>
          <T size={19} strong>
            {draft.issuerName || "Comprobante"}
          </T>
          <T mono size={26}>
            {money(Number(draft.totalAmount) || 0, draft.currencyCode)}
          </T>
          <T color={muted}>
            {row.extractionSource === "qr" ? "Leído por QR" : "Revisa el original"}
          </T>
        </View>
        {pdf ? (
          <T color={green}>Ver PDF</T>
        ) : (
          original.data && (
            <Image
              source={{ uri: imageUrl(row.id), headers: original.data }}
              style={{ width: 68, height: 84, borderRadius: 8 }}
            />
          )
        )}
      </Pressable>
      {zoom && (
        <Image
          resizeMode="contain"
          source={{ uri: imageUrl(row.id), headers: original.data }}
          style={{ height: 420 }}
        />
      )}
      <View>
        {fields.map((field) => (
          <ReceiptField
            key={field}
            field={field}
            draft={draft}
            editing={editing}
            edit={edit}
            change={change}
            ruc={ruc}
            mismatch={mismatch}
            errors={errors}
          />
        ))}
      </View>
      <Button disabled={busy} onPress={confirm}>
        {errors.length
          ? "Revisar " + labels[errors[0]!]
          : duplicate
            ? "Guardar de todas formas"
            : "Correcto"}
      </Button>
      <Button tone="plain" disabled={busy} onPress={() => save(false)}>
        Dejar pendiente
      </Button>
      <Button tone="warn" onPress={remove}>
        Eliminar comprobante
      </Button>
    </Sheet>
  );
}
