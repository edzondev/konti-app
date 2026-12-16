import { SafeAreaView } from "react-native-safe-area-context";
import { Login } from "../../Profile";
import { styles } from "../../ui";
export default function SignIn() {
  return (
    <SafeAreaView style={styles.page}>
      <Login />
    </SafeAreaView>
  );
}
