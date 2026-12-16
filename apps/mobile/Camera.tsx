import { CameraView, useCameraPermissions, scanFromURLAsync } from "expo-camera";
import * as Gallery from "expo-image-picker";
import * as Picker from "expo-document-picker";
import { useRef, useState } from "react";
import { View, Pressable } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Flashlight, X, Images, FileText } from "lucide-react-native";
import { parseQr } from "@repo/receipt";
import { Button, T, report, styles, green } from "./ui";
import type { Capture } from "./api";

export async function detect(uri: string) {
  const codes = await scanFromURLAsync(uri, ["qr"]).catch(() => []);
  return codes.find((x) => parseQr(x.data))?.data;
}
export function Camera({
  close,
  send,
  count,
}: {
  close: () => void;
  send: (c: Capture) => void;
  count: number;
}) {
  const camera = useRef<CameraView>(null);
  const [permission, request] = useCameraPermissions();
  const [light, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<{ value: string; time: number }>();
  async function shoot() {
    if (busy) return;
    setBusy(true);
    try {
      const code = qr && Date.now() - qr.time < 1800 ? qr.value : undefined;
      const result = await camera.current?.takePictureAsync({ quality: 0.72 });
      if (result) send({ uri: result.uri, type: "image/jpeg", source: "camera", qr: code });
      setQr(undefined);
    } finally {
      setBusy(false);
    }
  }
  async function choose(pdf: boolean) {
    if (pdf) {
      const result = await Picker.getDocumentAsync({ type: "application/pdf" });
      if (!result.canceled)
        send({ uri: result.assets[0]!.uri, type: "application/pdf", source: "gallery" });
    } else {
      const result = await Gallery.launchImageLibraryAsync({
        quality: 0.8,
        mediaTypes: ["images"],
      });
      if (!result.canceled) {
        const image = result.assets[0]!;
        send({ uri: image.uri, type: image.mimeType ?? "image/jpeg", source: "gallery" });
      }
    }
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#10251D", padding: 18, gap: 16 }}>
      <View style={[styles.row, { justifyContent: "space-between" }]}>
        <Button tone="plain" label="Cerrar cámara" onPress={close}>
          <X color="white" />
        </Button>
        <T color="white">{count ? count + " en lectura" : "Nuevo comprobante"}</T>
        <Button tone="plain" label="Linterna" onPress={() => toggle(!light)}>
          <Flashlight color="white" />
        </Button>
      </View>
      {permission?.granted ? (
        <View style={{ flex: 1, borderRadius: 24, overflow: "hidden" }}>
          <CameraView
            style={{ flex: 1 }}
            ref={camera}
            enableTorch={light}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => {
              if (parseQr(data)) setQr({ value: data, time: Date.now() });
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              inset: 26,
              borderRadius: 16,
              borderWidth: 2,
              borderColor: qr ? "#A4F3CD" : "#ffffff99",
            }}
          />
        </View>
      ) : (
        <View style={{ flex: 1, justifyContent: "center" }}>
          <Button onPress={() => request()}>Permitir cámara</Button>
        </View>
      )}
      <T style={{ textAlign: "center" }} color="white">
        {qr ? "QR detectado · toma la foto completa" : "Encuadra el comprobante completo"}
      </T>
      <View style={[styles.row, { justifyContent: "space-around" }]}>
        <Button label="Galería" tone="plain" onPress={() => choose(false).catch(report)}>
          <Images color="white" />
          <T color="white">Galería</T>
        </Button>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tomar foto"
          disabled={busy || !permission?.granted}
          onPress={() => shoot().catch(report)}
          style={{
            width: 76,
            height: 76,
            borderRadius: 38,
            borderColor: "white",
            borderWidth: 4,
            padding: 5,
          }}
        >
          <View style={{ flex: 1, borderRadius: 40, backgroundColor: busy ? green : "white" }} />
        </Pressable>
        <Button label="PDF" tone="plain" onPress={() => choose(true).catch(report)}>
          <FileText color="white" />
          <T color="white">PDF</T>
        </Button>
      </View>
      <Button tone="light" onPress={close}>
        Ver comprobantes
      </Button>
    </SafeAreaView>
  );
}
