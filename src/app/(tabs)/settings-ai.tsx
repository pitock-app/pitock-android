import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { ErrorCard, ErrorText, Loading, Txt } from "@/ui/components";
import { SelectField } from "@/ui/dash";
import { Icon, type IconName } from "@/ui/icons";
import { SettingsShell } from "@/ui/settings-shell";
import { RADIUS, useTheme } from "@/ui/theme";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { formatDate, PROVIDERS } from "@/lib/format";

const PROVIDER_LABEL = { anthropic: "Anthropic", openai: "OpenAI", openrouter: "OpenRouter" };

function AiForm({ settings }: { settings: Schemas["AiSettings"] }) {
  const client = useQueryClient();
  const [mode, setMode] = useState(settings.mode);
  const [provider, setProvider] = useState<Schemas["Provider"]>(settings.provider ?? "anthropic");
  const [model, setModel] = useState(settings.model ?? "");
  const [fallback, setFallback] = useState(settings.fallbackToPlatform);
  const [apiKey, setApiKey] = useState("");
  const [search, setSearch] = useState("");
  const saved = settings.keys.find((k) => k.provider === provider);
  const refresh = () => client.invalidateQueries();

  const models = useQuery({
    queryKey: ["models", provider],
    queryFn: () => unwrap(api.GET("/v1/settings/ai/models", { params: { query: { provider } } })),
    enabled: mode === "byok",
    staleTime: 10 * 60_000,
  });
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/v1/settings/ai", {
          body:
            mode === "byok"
              ? { mode, provider, model: model.trim(), fallbackToPlatform: fallback }
              : { mode },
        }),
      ),
    onSuccess: refresh,
  });
  const saveKey = useMutation({
    mutationFn: (key: string) =>
      unwrap(
        api.PUT("/v1/settings/ai/keys/{provider}", {
          params: { path: { provider } },
          body: { apiKey: key },
        }),
      ),
    onSuccess: () => {
      setApiKey("");
      return refresh();
    },
    gcTime: 0, // la chiave non resta nella cache delle mutazioni
  });
  const removeKey = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/v1/settings/ai/keys/{provider}", { params: { path: { provider } } }),
      ),
    onSuccess: refresh,
  });
  const test = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/v1/settings/ai/test", { body: { provider, model: model.trim() } })),
  });

  const found = (models.data?.models ?? []).filter((m) =>
    `${m.label} ${m.id}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const reset = () => {
    save.reset();
    test.reset();
    saveKey.reset();
    removeKey.reset();
  };

  const t = useTheme();
  const [replacing, setReplacing] = useState(false);
  const modelOptions = (models.data?.models ?? []).map((m) => ({ value: m.id, label: `${m.label} (${m.id})` }));
  const byokReady = Boolean(saved && model.trim());
  const Btn = ({
    icon, label, onPress, danger, busy, disabled,
  }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; busy?: boolean; disabled?: boolean }) => (
    <Pressable
      accessibilityRole="button" disabled={busy || disabled} onPress={onPress}
      style={{
        minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
        flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 14, opacity: busy || disabled ? 0.5 : 1,
      }}
    >
      <Icon name={icon} size={16} color={danger ? t.danger : t.text} />
      <Txt size={15} tone={danger ? "danger" : "text"}>{label}</Txt>
    </Pressable>
  );
  const Radio = ({ value, icon, title, text }: { value: typeof mode; icon: IconName; title: string; text: string }) => {
    const on = mode === value;
    return (
      <Pressable
        accessibilityRole="radio" accessibilityState={{ checked: on }}
        onPress={() => { setMode(value); reset(); }}
        style={{
          borderRadius: 14, padding: 16, gap: 6, borderWidth: on ? 2 : 1,
          borderColor: on ? t.brand : t.border, backgroundColor: on ? t.brandSoft : t.card,
        }}
      >
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View
            style={{
              width: 20, height: 20, borderRadius: 10, borderWidth: on ? 6 : 1.5,
              borderColor: on ? t.brand : t.muted,
            }}
          />
          <Icon name={icon} size={18} color={t.text} />
          <Txt size={17}>{title}</Txt>
        </View>
        <Txt tone="muted" style={{ paddingLeft: 30 }}>{text}</Txt>
      </Pressable>
    );
  };
  return (
    <>
      <Txt size={22} bold accessibilityRole="header" style={{ marginTop: 8 }}>Provider AI</Txt>
      <Txt>Modalità</Txt>
      <Radio value="platform" icon="bot" title="Pitock AI" text="Pitock legge gli scontrini con il suo modello, fino al limite mensile." />
      <Radio value="byok" icon="key" title="La mia chiave" text="Usa la tua chiave API e il modello che preferisci; paghi direttamente il provider." />
      {mode === "byok" ? (
        <View
          style={{
            borderRadius: RADIUS.card, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
            padding: 16, gap: 16,
          }}
        >
          <SelectField
            label="Provider" allLabel="" noAll value={provider}
            options={PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }))}
            onChange={(next) => {
              if (!next || next === provider) return;
              setProvider(next as Schemas["Provider"]);
              setModel(next === settings.provider ? (settings.model ?? "") : "");
              setApiKey("");
              setSearch("");
              setReplacing(false);
              reset();
            }}
          />
          <View style={{ gap: 6 }}>
            <Txt size={14} bold>Chiave API</Txt>
            <View style={{ borderRadius: 12, borderWidth: 1, borderColor: t.border, padding: 12, gap: 10 }}>
              {saved ? (
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <Icon name="check" size={18} color={t.good} />
                  <Txt>•••• {saved.last4}</Txt>
                  {saved.verifiedAt ? <Txt size={14} tone="muted">· verificata il {formatDate(saved.verifiedAt)}</Txt> : null}
                </View>
              ) : (
                <Txt tone="muted">Nessuna chiave salvata per questo provider.</Txt>
              )}
              {!saved || replacing ? (
                <>
                  <TextInput
                    value={apiKey} onChangeText={setApiKey} secureTextEntry autoCapitalize="none"
                    autoCorrect={false} autoComplete="off" importantForAutofill="no" maxLength={512}
                    accessibilityLabel={saved ? "Sostituisci la chiave API" : "Chiave API"}
                    style={{
                      minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: t.input, color: t.text,
                      paddingHorizontal: 14, fontSize: 16, backgroundColor: t.card,
                    }}
                  />
                  <Btn icon="check" label="Verifica e salva la chiave" busy={saveKey.isPending} disabled={!apiKey.trim()} onPress={() => saveKey.mutate(apiKey.trim())} />
                </>
              ) : null}
              {saved ? (
                <View style={{ flexDirection: "row", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <Btn icon="key" label="Sostituisci" onPress={() => setReplacing(!replacing)} />
                  <Btn
                    icon="trash" label="Elimina" danger busy={removeKey.isPending}
                    onPress={() =>
                      Alert.alert("Eliminare la chiave?", "Se è in uso, Pitock torna alla quota inclusa.", [
                        { text: "Annulla", style: "cancel" },
                        { text: "Elimina", style: "destructive", onPress: () => removeKey.mutate() },
                      ])
                    }
                  />
                </View>
              ) : null}
            </View>
            <ErrorText error={saveKey.error ?? removeKey.error} />
          </View>
          <View style={{ gap: 6 }}>
            {models.isLoading ? <Loading /> : null}
            {models.isError ? <ErrorCard error={models.error} retry={models.refetch} /> : null}
            {modelOptions.length ? (
              <SelectField
                label="Modello preferito" allLabel="Scegli un modello" noAll value={model || null}
                options={modelOptions} onChange={(next) => next && setModel(next)}
              />
            ) : (
              <>
                <Txt size={14} bold>Modello preferito</Txt>
                <TextInput
                  value={model} onChangeText={setModel} maxLength={200} autoCapitalize="none" autoCorrect={false}
                  accessibilityLabel="ID del modello"
                  style={{
                    minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: t.input, color: t.text,
                    paddingHorizontal: 14, fontSize: 16, backgroundColor: t.card,
                  }}
                />
              </>
            )}
            <Txt size={13} tone="muted">
              I modelli vengono caricati dal provider con la tua chiave.
              {modelOptions.length ? ` ${modelOptions.length} modelli.` : ""}
            </Txt>
          </View>
          <Pressable
            accessibilityRole="checkbox" accessibilityState={{ checked: fallback }}
            onPress={() => setFallback(!fallback)} style={{ flexDirection: "row", gap: 12 }}
          >
            <View
              style={{
                width: 24, height: 24, borderRadius: 6, alignItems: "center", justifyContent: "center",
                backgroundColor: fallback ? t.brand : t.card, borderWidth: 1, borderColor: fallback ? t.brand : t.input,
              }}
            >
              {fallback ? <Icon name="check" size={16} color={t.onBrand} /> : null}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt>Se la mia chiave fallisce, usa Pitock AI</Txt>
              <Txt size={13} tone="muted">
                Se la chiave viene rifiutata o finisce il credito, lo scontrino viene letto con Pitock AI (entro il limite mensile).
              </Txt>
            </View>
          </Pressable>
          <View style={{ alignSelf: "flex-start" }}>
            <Btn icon="flask" label="Prova configurazione" busy={test.isPending} disabled={!byokReady} onPress={() => test.mutate()} />
          </View>
          <ErrorText error={test.error ?? test.data?.error?.message} />
          {test.data?.ok ? <Txt tone="good">Chiave e modello funzionano.</Txt> : null}
        </View>
      ) : null}
      <View style={{ height: 1, backgroundColor: t.border }} />
      <ErrorText error={save.error} />
      {save.isSuccess ? <Txt tone="good">Impostazioni salvate.</Txt> : null}
      {mode === "byok" && !byokReady ? (
        <Txt tone="muted">Per usare la tua chiave, salvala e scegli un modello.</Txt>
      ) : null}
      <Pressable
        accessibilityRole="button" disabled={save.isPending || (mode === "byok" && !byokReady)}
        onPress={() => save.mutate()}
        style={{
          alignSelf: "flex-start", minHeight: 44, borderRadius: 10, backgroundColor: t.brand,
          paddingHorizontal: 16, justifyContent: "center", opacity: mode === "byok" && !byokReady ? 0.5 : 1,
        }}
      >
        <Txt style={{ color: t.onBrand, fontWeight: "500" }}>{save.isPending ? "Salvataggio…" : "Salva impostazioni"}</Txt>
      </Pressable>
    </>
  );
}

export default function AiSettings() {
  const settings = useQuery({
    queryKey: ["ai-settings"],
    queryFn: () => unwrap(api.GET("/v1/settings/ai")),
  });
  return (
    <SettingsShell active="ai">
      {settings.data ? (
        <AiForm settings={settings.data} />
      ) : settings.isError ? (
        <ErrorCard error={settings.error} retry={settings.refetch} />
      ) : (
        <Loading />
      )}
    </SettingsShell>
  );
}
