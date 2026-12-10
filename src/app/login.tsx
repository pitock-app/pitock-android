import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { Button, Card, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { tokens } from "@/ui/tokens";
import { authErrorMessage } from "@/lib/errors";
import { PRIVACY_URL } from "@/lib/legal";
import { supabase } from "@/lib/supabase";

// Messaggi di loginSchema (features/auth/auth.schema.ts della web).
const EMAIL_INVALID = "Inserisci un indirizzo email valido.";
const PASSWORD_REQUIRED = "Inserisci la password.";
const EMAIL_RE = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const validate = (): { email?: string; password?: string } => ({
    email: EMAIL_RE.test(email.trim()) ? undefined : EMAIL_INVALID,
    password: password ? undefined : PASSWORD_REQUIRED,
  });
  const errors = submitted ? validate() : {};

  const submit = async () => {
    setSubmitted(true);
    setError("");
    if (Object.values(validate()).some(Boolean)) return;
    setBusy(true);
    const res = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    // Come la web: dopo il successo resta disabilitato fino al cambio di pagina.
    if (res.error) {
      setError(authErrorMessage(res.error));
      setBusy(false);
    }
  };

  return (
    <Screen top variant="auth">
      <Card
        title="Accedi" titleStyle={{ ...tokens.text.xl, fontWeight: tokens.fontWeight.semibold }}
        description="Entra in Pitock con email e password."
      >
        <View style={{ gap: 16 }}>
          <View style={{ gap: 16 }}>
            <Field
              label="Email" height={40} value={email} onChangeText={setEmail} error={errors.email}
              keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
            />
            <Field
              label="Password" height={40} value={password} onChangeText={setPassword} error={errors.password}
              secureTextEntry autoCapitalize="none" autoComplete="current-password"
              onSubmitEditing={() => void submit()}
            />
            <ErrorText error={error} />
            <Button size="lg" style={{ height: 44 }} disabled={busy} onPress={() => void submit()}>
              {busy ? "Accesso in corso…" : "Accedi"}
            </Button>
            <Txt size="xs" tone="muted">
              Trattiamo email e password solo per farti accedere.{" "}
              <Txt
                size="xs" tone="muted" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
                onPress={() => void Linking.openURL(PRIVACY_URL)}
              >
                Informativa privacy
              </Txt>
            </Txt>
          </View>
          <Txt size="sm" tone="muted" style={{ textAlign: "center" }}>
            Non hai un account?{" "}
            <Txt
              size="sm" weight="medium" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
              onPress={() => router.push("/register")}
            >
              Registrati
            </Txt>
          </Txt>
        </View>
      </Card>
    </Screen>
  );
}
