import { useRouter } from "expo-router";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Linking, Pressable, TextInput, View } from "react-native";
import { Button, Card, Checkbox, ErrorText, Field, Screen, Txt } from "@/ui/components";
import { useTheme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";
import { authErrorMessage } from "@/lib/errors";
import { consentMetadata, PRIVACY_URL, TERMS_URL } from "@/lib/legal";
import { AUTH_CALLBACK_URL, supabase } from "@/lib/supabase";

// Messaggi di registerSchema (features/auth/auth.schema.ts della web).
const EMAIL_INVALID = "Inserisci un indirizzo email valido.";
const PASSWORD_SHORT = "La password deve avere almeno 8 caratteri.";
const PASSWORD_MISMATCH = "Le password non coincidono.";
const CONSENT_REQUIRED = "Necessario per usare Pitock.";
const EMAIL_RE = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;

type Errors = Partial<Record<"email" | "password" | "repeat" | "terms" | "health", string>>;

/** `<label class="flex gap-2">` con checkbox nativa (mt-1) e messaggio sotto (gap 4). */
function Consent({
  value, onChange, error, children,
}: { value: boolean; onChange: (value: boolean) => void; error?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox" accessibilityState={{ checked: value }}
        onPress={() => onChange(!value)} style={{ flexDirection: "row", gap: 8 }}
      >
        <View style={{ marginTop: 4, justifyContent: "center" }}>
          <Checkbox checked={value} />
        </View>
        <Txt size="sm" style={{ flex: 1 }}>{children}</Txt>
      </Pressable>
      {error ? <Txt size="sm" tone="danger">{error}</Txt> : null}
    </View>
  );
}

const Link = ({ url, children }: { url: string; children: string }) => (
  <Txt size="sm" accessibilityRole="link" style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(url)}>
    {children}
  </Txt>
);

export default function Register() {
  const router = useRouter();
  const t = useTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [terms, setTerms] = useState(false);
  const [health, setHealth] = useState(false);
  const refs = {
    email: useRef<ComponentRef<typeof TextInput>>(null),
    password: useRef<ComponentRef<typeof TextInput>>(null),
    repeat: useRef<ComponentRef<typeof TextInput>>(null),
  };

  const validate = (): Errors => ({
    email: EMAIL_RE.test(email.trim()) ? undefined : EMAIL_INVALID,
    password: password.length >= 8 ? undefined : PASSWORD_SHORT,
    repeat: password === repeat ? undefined : PASSWORD_MISMATCH,
    terms: terms ? undefined : CONSENT_REQUIRED,
    health: health ? undefined : CONSENT_REQUIRED,
  });
  const errors = submitted ? validate() : {};

  const submit = async () => {
    setSubmitted(true);
    setError("");
    const invalid = validate();
    // Come react-hook-form: focus sul primo campo con errore; un consenso (checkbox) chiude solo la tastiera.
    const first = (["email", "password", "repeat", "terms", "health"] as const).find((k) => invalid[k]);
    if (first) return first === "terms" || first === "health" ? Keyboard.dismiss() : refs[first].current?.focus();
    setBusy(true);
    const res = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: AUTH_CALLBACK_URL, data: consentMetadata() },
    });
    if (res.error) {
      setError(authErrorMessage(res.error));
      setBusy(false);
    } else if (!res.data.session) {
      setSent(true);
      setBusy(false);
    } // con sessione resta disabilitato fino al cambio di pagina, come la web
  };

  return (
    <Screen top variant="auth">
      <Card
        title="Crea un account" titleStyle={{ ...tokens.text.xl, fontWeight: tokens.fontWeight.semibold }}
        description="Registrati per iniziare a raccogliere i tuoi scontrini."
      >
        <View style={{ gap: 16 }}>
          {sent ? (
            <View
              accessibilityLiveRegion="polite"
              style={{
                borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.md,
                paddingHorizontal: 12, paddingVertical: 8,
              }}
            >
              <Txt size="sm">Ti abbiamo inviato un'email: conferma l'indirizzo e poi accedi.</Txt>
            </View>
          ) : (
            <View style={{ gap: 16 }}>
              <Field
                ref={refs.email} label="Email" height={40} value={email} onChangeText={setEmail} error={errors.email}
                keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"
              />
              <Field
                ref={refs.password} label="Password" height={40} value={password} onChangeText={setPassword} error={errors.password}
                secureTextEntry autoCapitalize="none" autoComplete="new-password"
              />
              <Field
                ref={refs.repeat} label="Conferma password" height={40} value={repeat} onChangeText={setRepeat} error={errors.repeat}
                secureTextEntry autoCapitalize="none" autoComplete="new-password"
              />
              <Consent value={terms} onChange={setTerms} error={errors.terms}>
                Accetto i <Link url={TERMS_URL}>termini di servizio</Link> e dichiaro di avere almeno 18 anni.
              </Consent>
              <Consent value={health} onChange={setHealth} error={errors.health}>
                Acconsento al trattamento dei dati sanitari eventualmente presenti negli scontrini (es. farmacia), letti da
                un modello di IA. <Link url={PRIVACY_URL}>Maggiori informazioni</Link>
              </Consent>
              <ErrorText error={error} />
              <Button size="lg" style={{ height: 44 }} disabled={busy} onPress={() => void submit()}>
                {busy ? "Registrazione in corso…" : "Registrati"}
              </Button>
              <Txt size="xs" tone="muted">
                Titolare: Michele Cocca. Usiamo email e password per creare il tuo account e fornirti il servizio. I dati
                sono conservati su Supabase (UE); scontrini, estratti e chat sono letti da provider di IA, anche fuori
                dall'UE con garanzie adeguate. Li conserviamo fino alla cancellazione dell'account. Puoi chiedere accesso,
                correzione e cancellazione quando vuoi.{" "}
                <Txt
                  size="xs" tone="muted" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
                  onPress={() => void Linking.openURL(PRIVACY_URL)}
                >
                  Informativa privacy completa
                </Txt>
              </Txt>
            </View>
          )}
          <Txt size="sm" tone="muted" style={{ textAlign: "center" }}>
            Hai già un account?{" "}
            <Txt
              size="sm" weight="medium" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
              onPress={() => router.push("/login")}
            >
              Accedi
            </Txt>
          </Txt>
        </View>
      </Card>
    </Screen>
  );
}
