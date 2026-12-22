import { useState } from "react";
import { View, Pressable, FlatList } from "react-native";
import { Check, ChevronLeft, ChevronRight, Camera } from "lucide-react-native";
import type { DocumentRow } from "@repo/receipt";
import { share } from "./api";
import { T, styles, Button, Sheet, green, amber, muted, money, report } from "./ui";

export function Month({
  month,
  change,
  rows,
  open,
  scan,
  email,
}: {
  month: string;
  change: (m: string) => void;
  rows: DocumentRow[];
  open: (row: DocumentRow) => void;
  scan: () => void;
  email: string;
}) {
  const [show, preview] = useState(false);
  const [busy, lock] = useState(false);
  const ready = rows.filter((r) => r.confirmed);
  const pending = rows.length - ready.length;
  const dollars = ready.some((r) => r.currencyCode === "USD");
  const total = (key: "totalAmount" | "igvAmount", currency = "PEN") =>
    money(
      ready
        .filter((r) => r.currencyCode === currency)
        .reduce((sum, r) => sum + Math.round(Number(r[key]) * 100), 0) / 100,
      currency,
    );
  const start = new Date(month + "-01T12:00:00Z");
  const label = start.toLocaleDateString("es-PE", { month: "long", year: "numeric" });
  function move(step: number) {
    start.setUTCMonth(start.getUTCMonth() + step);
    change(start.toISOString().slice(0, 7));
  }
  async function send() {
    lock(true);
    try {
      await share("/exports?month=" + month, "Konti-" + month + ".zip", "application/zip");
    } finally {
      lock(false);
    }
  }
  const first = rows.find((r) => !r.confirmed && r.status !== "pending");
  const hero = (
    <View style={styles.hero}>
      <T size={14} color="#CEE6DC">
        Paquete de {label}
      </T>
      <T color="white" mono strong size={29} adjustsFontSizeToFit numberOfLines={1}>
        {total("totalAmount")}
      </T>
      <T mono color="#CEE6DC">
        IGV {total("igvAmount")}
      </T>
      {dollars && (
        <T mono color="#CEE6DC">
          {total("totalAmount", "USD")} · IGV {total("igvAmount", "USD")}
        </T>
      )}
      <T color="white">
        ✓ {ready.length} listos · {pending} pendientes
      </T>
      {!show && rows.length > 0 && (
        <Button tone="light" onPress={() => preview(true)}>
          Enviar al contador
        </Button>
      )}
    </View>
  );
  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.body}
        ListHeaderComponent={
          <View style={{ gap: 16 }}>
            <View style={[styles.row, { justifyContent: "space-between" }]}>
              <Button label="Mes anterior" tone="plain" onPress={() => move(-1)}>
                <ChevronLeft color={green} />
              </Button>
              <T strong size={20}>
                {label}
              </T>
              <Button label="Mes siguiente" tone="plain" onPress={() => move(1)}>
                <ChevronRight color={green} />
              </Button>
            </View>
            {hero}
          </View>
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 14, paddingVertical: 40 }}>
            <Camera color={green} size={40} />
            <T strong size={22}>
              Tu mes empieza aquí
            </T>
            <T color={muted}>Guarda una boleta o factura para comenzar.</T>
            <Button onPress={scan}>Tomar una foto</Button>
          </View>
        }
        renderItem={({ item }) => <LedgerRow row={item} open={open} />}
      />
      {show && (
        <Sheet title="Enviar al contador" close={() => preview(false)}>
          {hero}
          {!!pending && (
            <>
              <T color={amber}>Quedan {pending} pendientes. Solo se enviarán los confirmados.</T>
              {first && (
                <Button
                  tone="warn"
                  onPress={() => {
                    preview(false);
                    open(first);
                  }}
                >
                  Revisar ahora
                </Button>
              )}
            </>
          )}
          <T strong>Contenido del ZIP</T>
          <T mono>{month}.csv</T>
          <T>{ready.length} archivos originales · fotos y PDF</T>
          {email && <T>Selecciona a {email} al compartir.</T>}
          <Button disabled={busy || !ready.length} onPress={() => send().catch(report)}>
            {busy ? "Preparando…" : "Compartir paquete"}
          </Button>
        </Sheet>
      )}
    </>
  );
}

function LedgerRow({ row: r, open }: { row: DocumentRow; open: (row: DocumentRow) => void }) {
  return (
    <Pressable
      accessibilityRole="button"

      onPress={() => open(r)}
      style={[styles.row, styles.line]}
    >
      <View style={{ flex: 1, gap: 5 }}>
        <T strong numberOfLines={1}>
          {r.issuerName || r.documentNumber || "Comprobante"}
        </T>
        <T mono color={muted} size={13}>
          {r.issueDate || "Sin fecha"} · {r.documentType === "unknown" ? "—" : r.documentType}
        </T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 5 }}>
        <T mono strong>
          {r.totalAmount ? money(Number(r.totalAmount), r.currencyCode) : "—"}
        </T>
        <View style={styles.row}>
          {r.confirmed && <Check color={green} size={15} />}
          <T size={13} color={r.confirmed ? green : r.status === "pending" ? muted : amber}>
            {r.confirmed ? "Listo" : r.status === "pending" ? "Leyendo…" : "Falta revisar"}
          </T>
        </View>
      </View>
    </Pressable>
  );
}
