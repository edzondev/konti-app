import { Tabs, router, usePathname } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { View } from "react-native";
import { Camera, ReceiptText, UserRound } from "lucide-react-native";
import { Button, T, styles, green, muted } from "../../ui";
function Bar() {
  const profile = usePathname() === "/perfil";
  const receiptsColor = profile ? muted : green;
  const profileColor = profile ? green : muted;
  return (
    <SafeAreaView edges={["bottom"]} style={{ backgroundColor: "white" }}>
      <View style={[styles.row, { padding: 8 }]}>
        <Button
          tone="plain"
          style={{ flexDirection: "column", flex: 1 }}
          onPress={() => router.navigate("/")}
        >
          <ReceiptText color={receiptsColor} />
          <T size={13} color={receiptsColor}>
            Comprobantes
          </T>
        </Button>
        <Button
          label="Cámara"
          style={{ borderRadius: 30, width: 60, height: 60 }}
          onPress={() => router.push("/camara")}
        >
          <Camera color="white" size={27} />
        </Button>
        <Button
          tone="plain"
          style={{ flexDirection: "column", flex: 1 }}
          onPress={() => router.navigate("/perfil")}
        >
          <UserRound color={profileColor} />
          <T size={13} color={profileColor}>
            Perfil
          </T>
        </Button>
      </View>
    </SafeAreaView>
  );
}
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <Bar />}>
      <Tabs.Screen name="index" options={{ title: "Comprobantes" }} />
      <Tabs.Screen name="perfil" options={{ title: "Perfil" }} />
    </Tabs>
  );
}
