import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { DocumentRow } from "@repo/receipt";
import { useProfile } from "../../core/use-profile";
import { useSelectedMonth } from "../../core/documents";
import { api } from "../../api";
import { Review } from "../../Review";
import { Sheet, T, Button } from "../../ui";
export default function Comprobante() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useProfile();
  const { change } = useSelectedMonth();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ["document", id],
    queryFn: () => api<DocumentRow>("/documents/" + id),
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 2000 : false),
    gcTime: 0,
  });
  const close = () => router.dismissTo("/");
  function done(row?: DocumentRow) {
    if (row?.issueDate) change(row.issueDate.slice(0, 7));
    cache.invalidateQueries({ queryKey: ["documents"] });
    close();
  }
  if (!query.data || query.data.status === "pending")
    return (
      <Sheet title="Comprobante" close={close}>
        {query.isError ? (
          <Button onPress={() => query.refetch()}>Reintentar</Button>
        ) : (
          <T>Leyendo… puedes seguir capturando.</T>
        )}
      </Sheet>
    );
  return (
    <Review
      row={query.data}
      ruc={profile?.tax ?? ""}
      close={close}
      done={done}
      again={() => router.replace("/camara")}
    />
  );
}
