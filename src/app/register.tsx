import { useState } from "react";
import { Button, Card, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { authErrorMessage } from "@/lib/errors";
import { AUTH_CALLBACK_URL, supabase } from "@/lib/supabase";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Email non valida.");
    if (password.length < 8) return setError("Usa una password di almeno 8 caratteri.");
    if (password !== repeat) return setError("Le password non coincidono.");
    setBusy(true);
    setError("");
    const res = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: AUTH_CALLBACK_URL },
    });
    setBusy(false);
    if (res.error) setError(authErrorMessage(res.error));
    else if (!res.data.session) setSent(true);
  };

  if (sent) {
    return (
      <Screen>
        <Card title="Controlla la posta">
          <Txt>Apri il link di conferma su questo telefono: torni direttamente in Pitock.</Txt>
        </Card>
      </Screen>
    );
  }
  return (
    <Screen>
      <Card title="Crea un account">
        <Field
          label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} autoComplete="email"
        />
        <Field
          label="Password (almeno 8 caratteri)" value={password} onChangeText={setPassword}
          secureTextEntry autoCapitalize="none" autoComplete="new-password"
        />
        <Field
          label="Ripeti la password" value={repeat} onChangeText={setRepeat} secureTextEntry
          autoCapitalize="none" autoComplete="new-password"
        />
        <ErrorText error={error} />
        <Button title="Registrati" busy={busy} onPress={() => void submit()} />
      </Card>
    </Screen>
  );
}
