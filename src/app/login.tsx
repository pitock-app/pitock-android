import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { authErrorMessage } from "@/lib/errors";
import { supabase } from "@/lib/supabase";

export default function Login() {
  const router = useRouter();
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
      <Txt bold size={34} tone="primary">Pitock</Txt>
      <Txt tone="muted">Fotografa gli scontrini e scopri dove vanno i tuoi soldi.</Txt>
      <Card title="Accedi">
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
      </Card>
      <Button kind="secondary" title="Crea un account" onPress={() => router.push("/register")} />
    </Screen>
  );
}
