import { router } from "expo-router";
import { useIsMutating } from "@tanstack/react-query";
import { monthInLima } from "@repo/receipt";
import { Camera } from "../Camera";
import { useCapture, useMonth } from "../core/documents";
export default function Camara() {
  const capture = useCapture();
  const uploads = useIsMutating({ mutationKey: ["capture"] });
  const { data = [] } = useMonth(monthInLima());
  const pending = data.filter((r) => r.status === "pending").length;
  return (
    <Camera
      close={() => router.dismissTo("/")}
      send={(input) => capture.mutate(input)}
      count={uploads + pending}
    />
  );
}
