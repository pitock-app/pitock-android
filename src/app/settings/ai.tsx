import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert } from "react-native";
import {
  Button, Card, Choice, ErrorCard, ErrorText, Field, Line, Loading, Screen, Txt,
} from "@/ui/components";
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

  return (
    <>
      <Card title="Modalità">
        <Choice
          label="Chi paga l'AI" options={["platform", "byok"]} value={mode}
          labels={{ platform: "Quota inclusa", byok: "La mia chiave" }}
          onChange={(next) => {
            if (next) setMode(next);
            reset();
          }}
        />
        <Txt tone="muted">
          Quota inclusa usata: {settings.platformQuota.used} di {settings.platformQuota.limit}
        </Txt>
      </Card>
      {mode === "byok" ? (
        <>
          <Card title="Provider e chiave">
            <Choice
              label="Provider" options={PROVIDERS} value={provider} labels={PROVIDER_LABEL}
              onChange={(next) => {
                if (!next || next === provider) return;
                setProvider(next);
                setModel(next === settings.provider ? (settings.model ?? "") : "");
                setApiKey("");
                setSearch("");
                reset();
              }}
            />
            {saved ? (
              <Txt>
                Chiave salvata: ••••{saved.last4}
                {saved.verifiedAt ? ` · verificata il ${formatDate(saved.verifiedAt)}` : ""}
              </Txt>
            ) : (
              <Txt tone="muted">Nessuna chiave salvata per questo provider.</Txt>
            )}
            <Field
              label={saved ? "Sostituisci la chiave API" : "Chiave API"} value={apiKey}
              onChangeText={setApiKey} secureTextEntry autoCapitalize="none" autoCorrect={false}
              autoComplete="off" importantForAutofill="no" maxLength={512}
            />
            <ErrorText error={saveKey.error ?? removeKey.error} />
            <Button
              title="Verifica e salva la chiave" busy={saveKey.isPending} disabled={!apiKey.trim()}
              onPress={() => saveKey.mutate(apiKey.trim())}
            />
            {saved ? (
              <Button
                kind="danger" title="Elimina la chiave" busy={removeKey.isPending}
                onPress={() =>
                  Alert.alert(
                    "Eliminare la chiave?",
                    "Se è in uso, Pitock torna alla quota inclusa.",
                    [
                      { text: "Annulla", style: "cancel" },
                      { text: "Elimina", style: "destructive", onPress: () => removeKey.mutate() },
                    ],
                  )
                }
              />
            ) : null}
          </Card>
          <Card title="Modello" hint="Per leggere gli scontrini serve un modello che accetti immagini.">
            <Field
              label="ID del modello" value={model} onChangeText={setModel} maxLength={200}
              autoCapitalize="none" autoCorrect={false}
            />
            <Field
              label="Cerca tra i modelli" value={search} onChangeText={setSearch}
              autoCapitalize="none" autoCorrect={false}
            />
            {models.isLoading ? <Loading /> : null}
            {models.isError ? <ErrorCard error={models.error} retry={models.refetch} /> : null}
            {found.slice(0, 8).map((m) => (
              <Line
                key={m.id}
                title={m.label}
                detail={[
                  m.id,
                  m.supportsImages === false && "senza immagini",
                  m.supportsPdf === false && "senza PDF",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                value={m.id === model ? "✓" : undefined}
                onPress={() => setModel(m.id)}
              />
            ))}
            {found.length > 8 ? (
              <Txt size={13} tone="muted">
                Altri {found.length - 8} modelli: usa la ricerca per trovarli.
              </Txt>
            ) : null}
            <Choice
              label="Se la tua chiave non funziona" options={["no", "yes"]}
              value={fallback ? "yes" : "no"}
              labels={{ no: "Fermati", yes: "Usa la quota inclusa" }}
              onChange={(next) => setFallback(next === "yes")}
            />
            <Button
              kind="secondary" title="Prova chiave e modello" busy={test.isPending}
              disabled={!saved || !model.trim()} onPress={() => test.mutate()}
            />
            <ErrorText error={test.error ?? test.data?.error?.message} />
            {test.data?.ok ? <Txt tone="good">Chiave e modello funzionano.</Txt> : null}
          </Card>
        </>
      ) : null}
      <ErrorText error={save.error} />
      {save.isSuccess ? <Txt tone="good">Impostazioni salvate.</Txt> : null}
      {mode === "byok" && (!saved || !model.trim()) ? (
        <Txt tone="muted">Per usare la tua chiave, salvala e scegli un modello.</Txt>
      ) : null}
      <Button
        title="Salva le impostazioni" busy={save.isPending}
        disabled={mode === "byok" && (!saved || !model.trim())} onPress={() => save.mutate()}
      />
    </>
  );
}

export default function AiSettings() {
  const settings = useQuery({
    queryKey: ["ai-settings"],
    queryFn: () => unwrap(api.GET("/v1/settings/ai")),
  });
  return (
    <Screen>
      {settings.data ? (
        <AiForm settings={settings.data} />
      ) : settings.isError ? (
        <ErrorCard error={settings.error} retry={settings.refetch} />
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
