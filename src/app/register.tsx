import { useState } from "react";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Linking, Pressable, useColorScheme, View } from "react-native";
import { useTheme } from "@/ui/theme";
import { Button, Card, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { authErrorMessage } from "@/lib/errors";
import { AUTH_CALLBACK_URL, supabase } from "@/lib/supabase";

/** Deve coincidere con la versione della pagina /legal del sito. */
const LEGAL_VERSION = "2026-12";
const LEGAL_URL = "https://pitock-web.vercel.app/legal";

function Consent({
  value, onChange, label,
}: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox" accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}
    >
      <View
        style={{
          width: 18, height: 18, marginTop: 3, borderRadius: 4, borderWidth: 1,
          borderColor: value ? t.brand : t.border, backgroundColor: value ? t.brand : "transparent",
        }}
      />
      <Txt style={{ flex: 1 }}>
        {label}{" "}
        <Txt style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(LEGAL_URL)}>
          Termini e privacy
        </Txt>
      </Txt>
    </Pressable>
  );
}

export default function Register() {
  const router = useRouter();
  const scheme = useColorScheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);

  const submit = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Email non valida.");
    if (password.length < 8) return setError("Usa una password di almeno 8 caratteri.");
    if (password !== repeat) return setError("Le password non coincidono.");
    if (!terms || !health) return setError("Per usare Pitock servono entrambi i consensi.");
    setBusy(true);
    setError("");
    const res = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: AUTH_CALLBACK_URL,
        // Prova del consenso (art. 7 GDPR), come sul web: testo accettato e momento.
        data: { consent_at: new Date().toISOString(), consent_version: LEGAL_VERSION },
      },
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
    <Screen top>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 48, marginBottom: 8 }}>
        <Image
          source={scheme === "dark" ? require("../../assets/logo-light.png") : require("../../assets/logo.png")}
          style={{ width: 40, height: 40 }}
        />
        <Txt bold size={20}>Pitock</Txt>
      </View>
      <Card title="Crea un account" hint="Registrati per iniziare a raccogliere i tuoi scontrini.">
        <Field
          label="Email" value={email} onChangeText={setEmail} keyboardType="email-address"
          autoCapitalize="none" autoCorrect={false} autoComplete="email"
        />
        <Field
          label="Password" value={password} onChangeText={setPassword}
          secureTextEntry autoCapitalize="none" autoComplete="new-password"
        />
        <Field
          label="Conferma password" value={repeat} onChangeText={setRepeat} secureTextEntry
          autoCapitalize="none" autoComplete="new-password"
        />
        <Consent
          value={terms} onChange={setTerms}
          label="Accetto i termini di servizio e ho letto l'informativa privacy."
        />
        <Consent
          value={health} onChange={setHealth}
          label="Acconsento al trattamento dei dati sanitari eventualmente presenti negli scontrini (es. farmacia), letti da un modello di IA."
        />
        <ErrorText error={error} />
        <Button title="Registrati" busy={busy} onPress={() => void submit()} />
        <Txt style={{ textAlign: "center" }}>
          Hai già un account?{" "}
          <Txt style={{ textDecorationLine: "underline" }} onPress={() => router.replace("/login")}>
            Accedi
          </Txt>
        </Txt>
      </Card>
    </Screen>
  );
}
