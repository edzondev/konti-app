import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";
import { authClient } from "./core/auth-client";
import type { DocumentRow } from "@repo/receipt";
const base = process.env.EXPO_PUBLIC_API_URL;
export async function headers() {
  return { Cookie: await authClient.getCookie() };
}
export class Duplicate extends Error {
  constructor(public existing?: DocumentRow) {
    super("Ya lo tenías registrado");
  }
}
export async function api<T>(path: string, method = "GET", body?: FormData | object): Promise<T> {
  const form = body instanceof FormData;
  const res = await fetch(base + path, {
    method,
    credentials: "omit",
    headers: {
      ...(await headers()),
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const result = await res.json().catch(() => null);
  if (res.status === 409) throw new Duplicate(result?.existing);
  if (!res.ok || !result) throw Error(result?.error ?? "No se pudo completar la operación");
  return result;
}
export type Capture = {
  uri: string;
  type: string;
  source: "camera" | "gallery" | "share";
  qr?: string;
};
export function upload(input: Capture) {
  const data = new FormData();
  // El fetch de Expo no acepta { uri }: lee el archivo con bytes().
  data.append("file", {
    name: "comprobante." + input.type.split("/")[1],
    type: input.type,
    bytes: () => new File(input.uri).bytes(),
  } as unknown as Blob);
  data.append("source", input.source);
  if (input.qr) data.append("qr", input.qr);
  return api<DocumentRow>("/documents", "POST", data);
}
export async function share(path: string, name: string, mimeType: string) {
  const target = new File(Paths.cache, name);
  try {
    await File.downloadFileAsync(base + path, target, {
      headers: await headers(),
      idempotent: true,
    });
    await shareAsync(target.uri, { mimeType });
  } finally {
    if (target.exists) target.delete();
  }
}
export const imageUrl = (id: string) => base + "/documents/" + id + "/image";
