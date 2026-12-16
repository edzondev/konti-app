import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { authClient } from "../core/auth-client";
import { paper } from "../ui";
export { ErrorBoundary } from "expo-router";

function Routes({ signedIn }: { signedIn: boolean }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: paper } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="camara" options={{ presentation: "fullScreenModal" }} />
          <Stack.Screen
            name="comprobante/[id]"
            options={{
              presentation: "transparentModal",
              contentStyle: { backgroundColor: "transparent" },
              animation: "none",
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)/sign-in" />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}
export default function RootLayout() {
  const [loaded, error] = useFonts({
    Regular: require("../assets/fonts/Geist-Regular.otf"),
    Medium: require("../assets/fonts/Geist-Medium.otf"),
    Mono: require("../assets/fonts/GeistMono-Regular.otf"),
    MonoMedium: require("../assets/fonts/GeistMono-Medium.otf"),
  });
  const { data, isPending } = authClient.useSession();
  if ((!loaded && !error) || isPending) return <ActivityIndicator />;
  return <Routes key={data?.user.id} signedIn={!!data} />;
}
