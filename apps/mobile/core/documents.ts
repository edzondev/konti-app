import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { Alert } from "react-native";
import { router } from "expo-router";
import { monthInLima, type DocumentRow } from "@repo/receipt";
import { api, upload, Duplicate, type Capture } from "../api";
import { scanFromURLAsync } from "expo-camera";
import { parseQr } from "@repo/receipt";
export function showReceipt(id: string) {
  router.push({ pathname: "/comprobante/[id]", params: { id } });
}
export function useMonth(month: string) {
  return useQuery({
    queryKey: ["documents", month],
    queryFn: () => api<DocumentRow[]>("/documents?month=" + month),
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === "pending") ? 2500 : false),
  });
}
async function detect(uri: string) {
  const codes = await scanFromURLAsync(uri, ["qr"]).catch(() => []);
  return codes.find((x) => parseQr(x.data))?.data;
}
async function capture(input: Capture) {
  const qr = input.qr ?? (input.type.startsWith("image/") ? await detect(input.uri) : undefined);
  return upload({ ...input, qr });
}
export function useCapture() {
  const cache = useQueryClient();
  const mutation: UseMutationResult<DocumentRow, Error, Capture> = useMutation({
    mutationKey: ["capture"],
    mutationFn: capture,
    onError(error, input) {
      if (!(error instanceof Duplicate) || !error.existing)
        return Alert.alert("No se guardó el comprobante", error.message, [
          { text: "Descartar", style: "destructive" },
          { text: "Reintentar", onPress: () => mutation.mutate(input) },
        ]);
      const previous = error.existing;
      Alert.alert(error.message, previous.documentNumber ?? "El archivo ya existe", [
        { text: "Cerrar" },
        { text: "Ver original", onPress: () => showReceipt(previous.id) },
      ]);
    },
    async onSuccess(row) {
      await cache.invalidateQueries({ queryKey: ["documents"] });
      cache.setQueryData(["month"], monthInLima(new Date(row.createdAt)));
    },
  });
  return mutation;
}
export function useSelectedMonth() {
  const cache = useQueryClient();
  const { data: month } = useQuery({
    queryKey: ["month"],
    queryFn: () => monthInLima(),
    initialData: () => monthInLima(),
    staleTime: Infinity,
  });
  return { month, change: (value: string) => cache.setQueryData(["month"], value) };
}
