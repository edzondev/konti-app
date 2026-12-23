import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Secure from "expo-secure-store";
import { authClient } from "./auth-client";
export type Profile = { tax: string; email: string };
export const key = (id: string) => "konti.profile." + id;
export function useProfile() {
  const { data } = authClient.useSession();
  const cache = useQueryClient();
  const user = data?.user;
  const queryKey = ["profile", user?.id];
  const profile = useQuery<Profile | null>({
    queryKey,
    enabled: !!user,
    staleTime: Infinity,
    queryFn: () => JSON.parse(Secure.getItem(key(user!.id)) ?? "null"),
  });
  function save(value: Profile) {
    if (!user) return;
    Secure.setItem(key(user.id), JSON.stringify(value));
    cache.setQueryData(queryKey, value);
  }
  return { user, profile: profile.data, save };
}
