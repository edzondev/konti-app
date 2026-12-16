import { router } from "expo-router";
import { ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIncomingShare } from "expo-sharing";
import { useCapture, useMonth, useSelectedMonth, showReceipt } from "../../core/documents";
import { useProfile } from "../../core/use-profile";
import { Month } from "../../Month";
import { Settings } from "../../Profile";
import { Button, T, Sheet, styles } from "../../ui";

function Incoming() {
  const { resolvedSharedPayloads, clearSharedPayloads, error } = useIncomingShare();
  const capture = useCapture();
  const [item] = resolvedSharedPayloads;
  if (!item && !error) return null;
  const uri = item?.contentUri;
  const type = item?.contentMimeType ?? item?.mimeType ?? "";
  return (
    <Sheet title="Importar comprobante" close={clearSharedPayloads}>
      <T>{uri ? (item?.originalName ?? "Archivo compartido") : "Comparte una foto o un PDF."}</T>
      {uri && (
        <Button
          disabled={capture.isPending}
          onPress={() =>
            capture.mutate(
              { uri, type, source: "share" },
              { onSuccess: clearSharedPayloads, onError: clearSharedPayloads },
            )
          }
        >
          Guardar en Konti
        </Button>
      )}
    </Sheet>
  );
}
export default function Comprobantes() {
  const { profile, save } = useProfile();
  const { month, change } = useSelectedMonth();
  const list = useMonth(month);
  if (profile === null) return <Settings save={save} close={() => save({ tax: "", email: "" })} />;
  if (list.isPending) return <ActivityIndicator />;
  if (list.isError) return <Button onPress={() => list.refetch()}>Reintentar carga</Button>;
  return (
    <SafeAreaView edges={["top"]} style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <Month
          month={month}
          rows={list.data}
          change={change}
          scan={() => router.push("/camara")}
          email={profile?.email ?? ""}
          open={(r) => showReceipt(r.id)}
        />
      </ScrollView>
      <Incoming />
    </SafeAreaView>
  );
}
