import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useState } from "react";
import { useColorScheme, View } from "react-native";
import { Button, Card, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { authErrorMessage } from "@/lib/errors";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const router = useRouter();
  const scheme = useColorScheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setError("Scrivi email e password.");
    setBusy(true);
    setError("");
    const res = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (res.error) setError(authErrorMessage(res.error));
  };

  return (
    <Screen top>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 48, marginBottom: 8 }}>
        <Image
          source={scheme === "dark" ? require("../../assets/logo-light.png") : require("../../assets/logo.png")}
          style={{ width: 40, height: 40 }}
        />
        <Txt bold size={20}>Pitock</Txt>
      </View>
      <Card title="Accedi" hint="Entra in Pitock con email e password.">
        <Field
          label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} autoComplete="email"
        />
        <Field
          label="Password" value={password} onChangeText={setPassword} secureTextEntry
          autoCapitalize="none" autoComplete="current-password"
          onSubmitEditing={() => void submit()}
        />
        <ErrorText error={error} />
        <Button title="Accedi" busy={busy} onPress={() => void submit()} />
        <Txt style={{ textAlign: "center" }}>
          Non hai un account?{" "}
          <Txt
            accessibilityRole="link" style={{ textDecorationLine: "underline" }}
            onPress={() => router.push("/register")}
          >
            Registrati
          </Txt>
        </Txt>
      </Card>
    </Screen>
  );
}
