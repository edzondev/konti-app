import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { ReactNode } from "react";
import { X } from "lucide-react-native";
export const ink = "#14201C",
  muted = "#55605B",
  green = "#1F6B4F",
  amber = "#8A5A00",
  paper = "#F4F6F5";
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  body: { padding: 20, gap: 18, flexGrow: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  line: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#C6D1CB",
    minHeight: 56,
    paddingVertical: 10,
  },
  input: {
    backgroundColor: "#fff",
    borderColor: "#81928B",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontFamily: "Mono",
    color: ink,
    fontSize: 18,
    minHeight: 52,
  },
  hero: { backgroundColor: "#123D30", borderRadius: 22, padding: 20, gap: 14 },
  title: { fontSize: 28, fontFamily: "Medium", letterSpacing: -1 },
});
export function T({
  mono = false,
  strong = false,
  color = ink,
  size = 15,
  style,
  ...props
}: TextProps & { mono?: boolean; strong?: boolean; color?: string; size?: number }) {
  return (
    <Text
      {...props}
      style={[
        {
          fontFamily: mono ? (strong ? "MonoMedium" : "Mono") : strong ? "Medium" : "Regular",
          fontSize: size,
          color,
          fontVariant: mono ? ["tabular-nums"] : [],
        },
        style,
      ]}
    />
  );
}
export function Button({
  children,
  onPress,
  tone = "main",
  disabled,
  style,
  label,
}: {
  children: ReactNode;
  onPress: () => void;
  tone?: "main" | "plain" | "warn" | "light";
  disabled?: boolean;
  style?: ViewStyle;
  label?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          justifyContent: "center",
          minHeight: 48,
          minWidth: 44,
          borderRadius: 14,
          paddingHorizontal: 10,
          backgroundColor:
            tone === "main"
              ? green
              : tone === "light"
                ? "white"
                : tone === "warn"
                  ? "#FFF1D6"
                  : "transparent",
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      {typeof children === "string" ? (
        <T strong color={tone === "main" ? "white" : tone === "warn" ? amber : green}>
          {children}
        </T>
      ) : (
        children
      )}
    </Pressable>
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#071F1980" }}
      >
        <SafeAreaView
          edges={["bottom"]}
          style={{
            maxHeight: "92%",
            backgroundColor: paper,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
          }}
        >
          <View style={[styles.row, { paddingHorizontal: 20, paddingTop: 12 }]}>
            <T strong size={19} style={{ flex: 1 }}>
              {title}
            </T>
            <Button label="Cerrar" tone="plain" onPress={close}>
              <X color={ink} />
            </Button>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export const money = (n: number, currency: string | null = "PEN") =>
  (currency === "USD" ? "US$ " : "S/ ") +
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function report(error: unknown) {
  alert(error instanceof Error ? error.message : "Intenta nuevamente");
}
