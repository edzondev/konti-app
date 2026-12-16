import { useState } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Account, Settings } from "../../Profile";
import { useProfile } from "../../core/use-profile";
import { styles } from "../../ui";
export default function Perfil() {
  const [editing, setEditing] = useState(false);
  const { user, profile, save } = useProfile();
  if (!user) return null;
  return (
    <SafeAreaView edges={["top"]} style={styles.page}>
      <ScrollView contentContainerStyle={styles.body}>
        <Account
          id={user.id}
          email={user.email}
          profile={profile ?? { tax: "", email: "" }}
          edit={() => setEditing(true)}
        />
      </ScrollView>
      {editing && (
        <Settings
          profile={profile ?? undefined}
          close={() => setEditing(false)}
          save={(value) => {
            save(value);
            setEditing(false);
          }}
        />
      )}
    </SafeAreaView>
  );
}
