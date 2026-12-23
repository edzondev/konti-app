import { useState } from "react";
import { Alert, Linking, View, TextInput } from "react-native";
import * as Secure from "expo-secure-store";
import { ruc } from "@repo/receipt";
import { authClient } from "./core/auth-client";
import { api } from "./api";
import { Button, T, Sheet, green, muted, report, styles } from "./ui";
import { key, type Profile } from "./core/use-profile";
function Legal() {
  return (
    <View style={[styles.row, { justifyContent: "center" }]}>
      {["privacidad", "terminos"].map((k) => (
        <Button
          key={k}
          tone="plain"
          onPress={() => Linking.openURL("https://konti.dev/" + k + "/")}
        >
          {k === "terminos" ? "Términos" : "Privacidad"}
        </Button>
      ))}
    </View>
  );
}
export function Login() {
  const [ok, accept] = useState(false);
  const [busy, lock] = useState(false);
  async function login() {
    lock(true);
    try {
      const result = await authClient.signIn.social({ provider: "google", callbackURL: "/" });
      if (result.error) throw Error(result.error.message);
    } finally {
      lock(false);
    }
  }
  return (
    <View style={[styles.body, { padding: 28 }]}>
      <T color={green} strong>
        PERÚ
      </T>
      <View style={{ flex: 1, justifyContent: "center", gap: 18 }}>
        <T color={green} strong size={48}>
          konti
        </T>
        <T style={styles.title}>Tu minicontador personal.</T>
        <T size={17} color={muted}>
          Toma una foto de tu boleta y Konti la ordena para tu contador.
        </T>
      </View>
      <Button disabled={!ok || busy} onPress={() => login().catch(report)}>
        Continuar con Google
      </Button>
      <Button tone="plain" onPress={() => accept(!ok)}>
        {(ok ? "☑" : "☐") + " Acepto los términos y la privacidad"}
      </Button>
      <Legal />
    </View>
  );
}
export function Settings({
  profile,
  save,
  close,
}: {
  profile?: Profile;
  save: (p: Profile) => void;
  close: () => void;
}) {
  const [tax, setTax] = useState(profile?.tax ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  return (
    <Sheet title={profile ? "Editar perfil" : "Tu RUC de cliente"} close={close}>
      <T color={muted}>Con él validamos tus facturas al instante.</T>
      <T>RUC · {tax.length}/11</T>
      <TextInput
        style={styles.input}
        accessibilityLabel="RUC"
        value={tax}
        keyboardType="number-pad"
        onChangeText={(v) => setTax(v.replace(/\D/g, "").slice(0, 11))}
      />
      {ruc(tax) && <T color={green}>✓ RUC válido</T>}
      <T>Correo de tu contador · opcional</T>
      <TextInput
        style={styles.input}
        accessibilityLabel="Correo"
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={(v) => setEmail(v.trim())}
      />
      <Button
        disabled={(!!tax && !ruc(tax)) || (!!email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))}
        onPress={() => save({ tax, email })}
      >
        {profile ? "Guardar" : "Empezar"}
      </Button>
      {!profile && (
        <Button tone="plain" onPress={close}>
          Configurar después
        </Button>
      )}
    </Sheet>
  );
}
export function Account({
  profile,
  id,
  email,
  edit,
}: {
  profile: Profile;
  id: string;
  email: string;
  edit: () => void;
}) {
  async function remove() {
    await api("/me", "DELETE");
    await Secure.deleteItemAsync(key(id));
    await authClient.signOut();
  }
  return (
    <>
      <T style={styles.title}>Perfil</T>
      <View style={styles.line}>
        <T color={muted}>Tu RUC de cliente</T>
        <T mono size={19}>
          {profile.tax || "Sin configurar"}
        </T>
      </View>
      <View style={styles.line}>
        <T color={muted}>Contador</T>
        <T size={17}>{profile.email || "Sin configurar"}</T>
      </View>
      <Button tone="light" onPress={edit}>
        Editar datos
      </Button>
      <T strong>Cuenta y privacidad</T>
      <T>{email}</T>
      <Button onPress={() => authClient.signOut().catch(report)}>Cerrar sesión</Button>
      <Legal />
      <T style={{ textAlign: "center" }} color={muted}>
        Konti 2.0
      </T>
      <Button
        tone="warn"
        onPress={() =>
          Alert.alert(
            "¿Eliminar cuenta?",
            "Perderás todos tus comprobantes y archivos de forma permanente.",
            [
              { text: "Cancelar" },
              { text: "Eliminar todo", onPress: () => remove().catch(report) },
            ],
          )
        }
      >
        Eliminar cuenta
      </Button>
    </>
  );
}
