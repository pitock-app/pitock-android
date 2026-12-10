import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  Badge, Button, Checkbox, ErrorState, Field, Input, Label, Progress, Radio, Section, Select, Skeleton, Txt,
} from "@/ui/components";
import { Dialog, DialogActions } from "@/ui/dialog";
import { Icon, type IconName } from "@/ui/icons";
import { SettingsShell } from "@/ui/settings-shell";
import { toast } from "@/ui/toast";
import { useTheme } from "@/ui/theme";
import { alpha, tokens } from "@/ui/tokens";
import { PROVIDER_LABEL } from "@/ui/labels";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { ApiError, errorMessage } from "@/lib/errors";
import { PROVIDERS } from "@/lib/format";
import { formatDate } from "@/lib/shared/format";

type Provider = Schemas["Provider"];
type AiSettings = Schemas["AiSettings"];
type ModelInfo = Schemas["ModelInfo"];
type Draft = { mode: Schemas["AiMode"]; provider: Provider; model: string; fallbackToPlatform: boolean };

const MONO = { fontFamily: "monospace" } as const;
const TABULAR = { fontVariant: ["tabular-nums"] } as const;
const MODEL_ID = /^[\w.:/@+-]{1,200}$/;
const CUSTOM_MODEL = "__custom__";
const apiMessage = (err: unknown) => (err instanceof ApiError ? err.message : errorMessage("UNKNOWN"));

const toDraft = (s: AiSettings): Draft => ({
  mode: s.mode, provider: s.provider ?? s.keys[0]?.provider ?? "anthropic", model: s.model ?? "",
  fallbackToPlatform: s.fallbackToPlatform,
});
const isDirty = (d: Draft, s: AiSettings) =>
  d.mode !== s.mode ||
  (d.mode === "byok" && (d.provider !== s.provider || d.model !== (s.model ?? "") || d.fallbackToPlatform !== s.fallbackToPlatform));

/** text-emerald-700 dark:text-emerald-400 / 800 / 300 della web. */
function useEmerald(strong = false) {
  const t = useTheme();
  const p = tokens.palette;
  return t.scheme === "dark" ? (strong ? p.emerald300 : p.emerald400) : strong ? p.emerald800 : p.emerald700;
}

// ---------------------------------------------------------------- modalità

const MODES: { value: Schemas["AiMode"]; icon: IconName; title: string; text: string }[] = [
  { value: "platform", icon: "bot", title: "Pitock AI", text: "Pitock legge gli scontrini con il suo modello, fino al limite mensile." },
  { value: "byok", icon: "key-round", title: "La mia chiave", text: "Usi la tua chiave API e il modello che preferisci; paghi direttamente il provider." },
];

function ModeSwitch({ value, onChange }: { value: Schemas["AiMode"]; onChange: (m: Schemas["AiMode"]) => void }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      <Label style={{ marginBottom: 8 }}>Modalità</Label>
      <View style={{ gap: 12 }}>
        {MODES.map((m) => {
          const on = value === m.value;
          return (
            <Pressable
              key={m.value} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(m.value)}
              style={{
                flexDirection: "row", gap: 12, padding: 16, borderRadius: tokens.radius.xl, borderWidth: on ? 2 : 1,
                borderColor: on ? t.brand : t.border, backgroundColor: on ? alpha(t.brand, 0.1) : "transparent",
              }}
            >
              <View style={{ marginTop: 4 }}><Radio checked={on} brand /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Icon name={m.icon} size={16} color={t.foreground} />
                  <Txt weight="medium">{m.title}</Txt>
                </View>
                <Txt size="sm" tone="muted">{m.text}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function QuotaBar({ quota }: { quota: Schemas["PlatformQuota"] }) {
  const percent = quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 100;
  const exhausted = quota.used >= quota.limit;
  const label = "Scontrini con Pitock AI questo mese";
  return (
    <Section plain gap={6}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 12 }}>
        <Txt size="sm" weight="medium">{label}</Txt>
        <Txt size="sm" tone="muted" style={TABULAR}>{`${quota.used} / ${quota.limit} scontrini questo mese`}</Txt>
      </View>
      <Progress value={percent} quota={exhausted ? "exhausted" : "ok"} accessibilityLabel={label} />
      {exhausted ? (
        <Txt size="sm" tone="danger">Hai esaurito gli scontrini di questo mese: inserisci una tua chiave per continuare.</Txt>
      ) : null}
    </Section>
  );
}

// ---------------------------------------------------------------- chiave API

function validateApiKey(value: string): string | undefined {
  if (!value) return "Incolla la chiave API.";
  if (/\s/.test(value)) return "La chiave non può contenere spazi.";
  if (value.length < 16) return "La chiave è troppo corta.";
  if (value.length > 512) return "La chiave è troppo lunga.";
  return undefined;
}

function DeleteKey({ provider, onDone }: { provider: Provider; onDone: () => Promise<unknown> }) {
  const client = useQueryClient();
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/settings/ai/keys/{provider}", { params: { path: { provider } } })),
    onSuccess: () => client.removeQueries({ queryKey: ["models", provider] }),
  });
  const confirm = async () => {
    setError(null);
    try {
      await remove.mutateAsync();
      await onDone();
      setOpen(false);
      toast.success("Chiave eliminata.");
    } catch (err) {
      setError(apiMessage(err));
    }
  };
  return (
    <>
      <Button variant="outline" style={{ height: 44 }} onPress={() => { setError(null); setOpen(true); }}>
        <Icon name="trash" size={16} color={t.destructive} />
        <Txt size="sm" weight="medium" style={{ color: t.destructive }}>Elimina</Txt>
      </Button>
      <Dialog
        open={open} onClose={() => setOpen(false)} title="Eliminare la chiave?"
        description="La chiave viene cancellata dal server. Se era quella in uso, Pitock torna a usare Pitock AI."
      >
        {error ? <Txt size="sm" tone="danger" accessibilityRole="alert">{error}</Txt> : null}
        <DialogActions
          confirm={remove.isPending ? "Eliminazione…" : "Elimina chiave"} kind="danger" disabled={remove.isPending}
          onCancel={() => setOpen(false)} onConfirm={() => void confirm()}
        />
      </Dialog>
    </>
  );
}

function ApiKeyForm({ provider, onCancel, onSaved }: { provider: Provider; onCancel?: () => void; onSaved: () => Promise<unknown> }) {
  const client = useQueryClient();
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [pending, setPending] = useState(false);
  // Niente useMutation: la cache delle mutation conserverebbe la chiave in chiaro.
  const submit = async () => {
    const apiKey = value.trim();
    const invalid = validateApiKey(apiKey);
    if (invalid) return setError(invalid);
    setError(undefined);
    setPending(true);
    try {
      await unwrap(api.PUT("/v1/settings/ai/keys/{provider}", { params: { path: { provider } }, body: { apiKey } }));
      setValue("");
      setVisible(false);
      void client.invalidateQueries({ queryKey: ["models", provider] });
      toast.success("Chiave verificata e salvata.");
      await onSaved();
    } catch (err) {
      setError(apiMessage(err));
    } finally {
      setPending(false);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <Field
        label="Chiave API" error={error}
        hint="La chiave viene verificata e salvata cifrata sul server. Non viene più mostrata: vedrai solo le ultime 4 cifre."
      >
        {(control) => (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Input
              {...control} height={44} style={{ flex: 1 }} inputStyle={MONO} value={value} onChangeText={setValue}
              secureTextEntry={!visible} placeholder="Incolla qui la chiave" autoComplete="off" autoCorrect={false}
              autoCapitalize="none" spellCheck={false} importantForAutofill="no" returnKeyType="done"
              onSubmitEditing={() => !pending && void submit()}
            />
            <Button
              variant="outline" size="icon" icon={visible ? "eye-off" : "eye"} style={{ width: 44, height: 44 }}
              accessibilityLabel={visible ? "Nascondi la chiave" : "Mostra la chiave"} onPress={() => setVisible(!visible)}
            />
          </View>
        )}
      </Field>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button style={{ height: 44 }} disabled={pending} onPress={() => void submit()}>
          {pending ? "Verifica in corso…" : "Verifica e salva"}
        </Button>
        {onCancel ? <Button variant="outline" style={{ height: 44 }} onPress={onCancel}>Annulla</Button> : null}
      </View>
    </View>
  );
}

function ApiKeyField({ provider, info, refresh }: { provider: Provider; info?: Schemas["ApiKeyInfo"]; refresh: () => Promise<unknown> }) {
  const t = useTheme();
  const ok = useEmerald();
  const [replacing, setReplacing] = useState(false);
  if (!info || replacing) {
    return (
      <ApiKeyForm
        provider={provider} onCancel={info ? () => setReplacing(false) : undefined}
        onSaved={async () => { await refresh(); setReplacing(false); }}
      />
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Label>Chiave API</Label>
      <View
        accessibilityLabel={`Chiave ${PROVIDER_LABEL[provider]} salvata`}
        style={{
          flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 12, rowGap: 12, borderWidth: 1,
          borderColor: t.border, borderRadius: tokens.radius.lg, paddingHorizontal: 12, paddingVertical: 8,
        }}
      >
        <Icon name="circle-check" size={16} color={ok} />
        <Txt size="sm" style={MONO}>{`•••• ${info.last4}`}</Txt>
        <Txt size="sm" tone="muted">{`· ${info.verifiedAt ? `verificata il ${formatDate(info.verifiedAt)}` : "non verificata"}`}</Txt>
        <View style={{ marginLeft: "auto", flexDirection: "row", gap: 8 }}>
          <Button variant="outline" icon="key-round" style={{ height: 44 }} onPress={() => setReplacing(true)}>Sostituisci</Button>
          <DeleteKey provider={provider} onDone={refresh} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- modello

function ModelCombobox({
  models, selected, error, onSelect,
}: { models: ModelInfo[]; selected?: ModelInfo; error?: string; onSelect: (id: string) => void }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const options = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = needle ? models.filter((m) => m.id.toLowerCase().includes(needle) || m.label.toLowerCase().includes(needle)) : models;
    return [...found.map((m) => ({ id: m.id, model: m as ModelInfo | undefined })), { id: CUSTOM_MODEL, model: undefined }];
  }, [models, query]);
  const selectedText = selected ? `${selected.label} (${selected.id})` : "";
  const close = () => { setOpen(false); setQuery(""); };
  return (
    <Field
      label="Modello preferito" error={error}
      hint={`I modelli vengono caricati dal provider con la tua chiave. ${models.length === 1 ? "1 modello" : `${models.length} modelli`}.`}
      style={{ zIndex: 20 }}
    >
      {(control) => (
        <View>
          <Input
            {...control} height={44} value={open ? query : selectedText} inputStyle={{ paddingRight: 40 }}
            placeholder={open && selectedText ? selectedText : "Cerca un modello"} autoComplete="off" autoCorrect={false} spellCheck={false}
            onFocus={() => { setOpen(true); setQuery(""); setActive(Math.max(0, models.findIndex((m) => m.id === selected?.id))); }} onBlur={close}
            onChangeText={(v) => { setQuery(v); setActive(0); setOpen(true); }}
          />
          <View pointerEvents="none" style={{ position: "absolute", right: 12, top: 14 }}>
            <Icon name="chevrons-up-down" size={16} color={t.mutedForeground} />
          </View>
          {open ? (
            <View
              style={{
                position: "absolute", top: 48, left: 0, right: 0, maxHeight: 288, backgroundColor: t.popover, borderWidth: 1,
                borderColor: t.border, borderRadius: tokens.radius.lg, padding: 4, boxShadow: tokens.shadow.lg,
              }}
            >
              <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" overScrollMode="never">
                {options.length === 1 ? <Txt size="sm" tone="muted" style={{ paddingHorizontal: 12, paddingVertical: 8 }}>Nessun modello trovato.</Txt> : null}
                {options.map((o, index) => {
                  const on = o.model !== undefined && o.id === selected?.id;
                  return (
                    <Pressable
                      key={o.id} accessibilityRole="menuitem" accessibilityState={{ selected: on }}
                      onPress={() => { onSelect(o.id); close(); }}
                      style={({ pressed }) => [
                        {
                          minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8,
                          borderRadius: tokens.radius.md, backgroundColor: pressed || index === active ? t.accent : "transparent",
                        },
                        o.model ? null : { borderTopWidth: 1, borderTopColor: t.border },
                      ]}
                    >
                      <View style={{ opacity: on ? 1 : 0 }}><Icon name="check" size={16} color={t.popoverForeground} /></View>
                      {o.model ? (
                        <>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Txt size="sm" numberOfLines={1}>{o.model.label}</Txt>
                            <Txt size="xs" tone="muted" numberOfLines={1} style={MONO}>{o.model.id}</Txt>
                          </View>
                          <View style={{ flexDirection: "row", gap: 4 }}>
                            {o.model.supportsImages ? <Badge variant="secondary" label="immagini" /> : null}
                            {o.model.supportsPdf ? <Badge variant="secondary" label="PDF" /> : null}
                          </View>
                        </>
                      ) : (
                        <Txt size="sm" weight="medium">ID personalizzato…</Txt>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </View>
      )}
    </Field>
  );
}

function CustomModelInput({ value, onChange, error }: { value: string; onChange: (m: string) => void; error?: string }) {
  const invalid = value !== "" && !MODEL_ID.test(value) ? "Usa solo lettere, numeri e . : / @ + - _ (massimo 200 caratteri)." : undefined;
  return (
    <Field label="ID del modello" hint="L'ID esatto del modello sul provider, es. gpt-5-mini." error={invalid ?? error}>
      {(control) => (
        <Input
          {...control} height={44} value={value} onChangeText={(v) => onChange(v.trim())} autoComplete="off"
          autoCorrect={false} autoCapitalize="none" spellCheck={false} inputStyle={MONO}
        />
      )}
    </Field>
  );
}

function ModelPicker({
  provider, value, onChange, hasKey, error,
}: { provider: Provider; value: string; onChange: (m: string) => void; hasKey: boolean; error?: string }) {
  const t = useTheme();
  const enabled = hasKey || provider === "openrouter";
  const models = useQuery({
    queryKey: ["models", provider], enabled, staleTime: 5 * 60_000,
    queryFn: ({ signal }) => unwrap(api.GET("/v1/settings/ai/models", { params: { query: { provider } }, signal })),
  });
  const [custom, setCustom] = useState(false);
  const list = models.data?.models;
  const selected = list?.find((m) => m.id === value);
  const isCustom = custom || (value !== "" && list !== undefined && !selected);
  if (!enabled) {
    return (
      <View style={{ gap: 6 }}>
        <Label>Modello preferito</Label>
        <Txt size="sm" tone="muted" style={{ borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: tokens.radius.lg, paddingHorizontal: 12, paddingVertical: 8 }}>
          Salva la chiave per vedere i modelli disponibili.
        </Txt>
      </View>
    );
  }
  if (models.isPending) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel="Caricamento dei modelli…" style={{ gap: 6 }}>
        <Label>Modello preferito</Label>
        <Skeleton height={44} />
      </View>
    );
  }
  if (models.isError) {
    const message = models.error instanceof ApiError && models.error.code !== "UNKNOWN"
      ? `Non è stato possibile caricare i modelli. ${models.error.message}` : "Non è stato possibile caricare i modelli.";
    return (
      <View style={{ gap: 8 }}>
        <CustomModelInput value={value} onChange={onChange} error={error} />
        <View accessibilityRole="alert" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Txt size="sm" tone="danger">{message}</Txt>
          <Button variant="outline" icon="rotate-cw" style={{ height: 44 }} onPress={() => void models.refetch()}>Riprova</Button>
        </View>
      </View>
    );
  }
  const warnings = [
    selected?.supportsImages === false && "Questo modello non legge le immagini: le foto degli scontrini non potranno essere elaborate.",
    selected?.supportsPdf === false && "Questo modello non legge i PDF: gli scontrini in PDF non potranno essere elaborati.",
  ].filter((w): w is string => Boolean(w));
  const amber = t.scheme === "dark" ? tokens.palette.amber400 : tokens.palette.amber700;
  return (
    <View style={{ gap: 8, zIndex: 20 }}>
      {isCustom ? (
        <>
          <CustomModelInput value={value} onChange={onChange} error={error} />
          <Pressable
            accessibilityRole="button" style={{ height: 44, justifyContent: "center", alignSelf: "flex-start" }}
            onPress={() => { setCustom(false); onChange(""); }}
          >
            <Txt size="sm" weight="medium" tone="primary">Scegli dall&apos;elenco</Txt>
          </Pressable>
        </>
      ) : (
        <ModelCombobox
          models={models.data.models} selected={selected} error={error}
          onSelect={(id) => {
            if (id === CUSTOM_MODEL) { setCustom(true); onChange(""); } else onChange(id);
          }}
        />
      )}
      {warnings.length ? (
        <View style={{ gap: 4 }}>
          {warnings.map((w) => (
            <View
              key={w}
              style={{
                flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1, borderColor: alpha(tokens.palette.amber600, 0.4),
                backgroundColor: alpha(tokens.palette.amber500, 0.1), borderRadius: tokens.radius.lg, paddingHorizontal: 12, paddingVertical: 8,
              }}
            >
              <View style={{ marginTop: 2 }}><Icon name="triangle-alert" size={16} color={amber} /></View>
              <Txt size="sm" style={{ flex: 1 }}>{w}</Txt>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- prova

const TEST_ERRORS: Record<string, string> = {
  USER_KEY_INVALID: "La chiave API è stata rifiutata dal provider.",
  USER_KEY_QUOTA: "La chiave API ha esaurito il credito o la quota.",
  LLM_UNAVAILABLE: "Il modello non risponde con questa chiave: controlla l'ID del modello.",
};

function TestConfig({ provider, model }: { provider: Provider; model: string | null }) {
  const t = useTheme();
  const ok = useEmerald(true);
  const client = useQueryClient();
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);
  const test = useMutation({
    mutationFn: (m: string) => unwrap(api.POST("/v1/settings/ai/test", { body: { provider, model: m } })),
    onSettled: () => client.invalidateQueries({ queryKey: ["usage"] }),
  });
  const ready = model !== null;
  const run = async () => {
    if (!model) return;
    setOutcome(null);
    try {
      const r = await test.mutateAsync(model);
      setOutcome(r.ok
        ? { ok: true, text: `Funziona: ${PROVIDER_LABEL[provider]} · ${model} ha risposto.` }
        : { ok: false, text: r.error ? (TEST_ERRORS[r.error.code] ?? errorMessage("UNKNOWN")) : errorMessage("UNKNOWN") });
    } catch (err) {
      setOutcome({ ok: false, text: apiMessage(err) });
    }
  };
  const color = outcome?.ok ? ok : t.destructive;
  return (
    <View style={{ gap: 8 }}>
      <Button variant="outline" icon="flask-conical" disabled={!ready || test.isPending} style={{ height: 44, alignSelf: "flex-start" }} onPress={() => void run()}>
        {test.isPending ? "Prova in corso…" : "Prova configurazione"}
      </Button>
      {!ready ? <Txt size="xs" tone="muted">Salva una chiave e scegli un modello per provare la configurazione.</Txt> : null}
      <View accessibilityLiveRegion="polite">
        {outcome ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <View style={{ marginTop: 2 }}><Icon name={outcome.ok ? "circle-check" : "circle-x"} size={16} color={color} /></View>
            <Txt size="sm" style={{ flex: 1, color }}>{outcome.text}</Txt>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- pagina

function AiSettingsForm({ settings }: { settings: AiSettings }) {
  const t = useTheme();
  const client = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => toDraft(settings));
  const [errors, setErrors] = useState<{ model?: string; form?: string }>({});
  const keyInfo = settings.keys.find((k) => k.provider === draft.provider);
  const providerName = PROVIDER_LABEL[draft.provider];
  const dirty = isDirty(draft, settings);
  const refresh = () => Promise.all([client.invalidateQueries({ queryKey: ["ai-settings"] }), client.invalidateQueries({ queryKey: ["me"] })]);
  const update = useMutation({
    mutationFn: (body: Schemas["AiSettingsInput"]) => unwrap(api.PUT("/v1/settings/ai", { body })),
    onSuccess: (saved) => {
      client.setQueryData(["ai-settings"], saved);
      return client.invalidateQueries({ queryKey: ["me"] });
    },
  });
  const change = (patch: Partial<Draft>) => { setErrors({}); setDraft((d) => ({ ...d, ...patch })); };

  const submit = async () => {
    let body: Schemas["AiSettingsInput"];
    if (draft.mode === "platform") body = { mode: "platform" };
    else {
      if (!keyInfo) return setErrors({ form: `Salva prima una chiave API per ${providerName}.` });
      if (!draft.model || !MODEL_ID.test(draft.model)) return setErrors({ model: "Scegli un modello." });
      body = { mode: "byok", provider: draft.provider, model: draft.model, fallbackToPlatform: draft.fallbackToPlatform };
    }
    try {
      const saved = await update.mutateAsync(body);
      setDraft(toDraft(saved));
      toast.success("Impostazioni salvate.");
    } catch (err) {
      setErrors({ form: apiMessage(err) });
    }
  };

  return (
    <View style={{ gap: 24 }}>
      <View style={{ gap: 24, zIndex: 20 }}>
        <ModeSwitch value={draft.mode} onChange={(mode) => change({ mode })} />
        {draft.mode === "platform" ? (
          <QuotaBar quota={settings.platformQuota} />
        ) : (
          <Section plain gap={20}>
            <Field label="Provider">
              {(control) => (
                <Select
                  {...control} value={draft.provider} options={PROVIDERS.map((p) => ({ value: p, label: PROVIDER_LABEL[p] }))}
                  onChange={(provider) => change({ provider, model: provider === settings.provider ? (settings.model ?? "") : "" })}
                />
              )}
            </Field>
            <ApiKeyField key={`key-${draft.provider}`} provider={draft.provider} info={keyInfo} refresh={refresh} />
            <ModelPicker
              key={`model-${draft.provider}`} provider={draft.provider} value={draft.model}
              onChange={(model) => change({ model })} hasKey={keyInfo !== undefined} error={errors.model}
            />
            <Pressable
              accessibilityRole="switch" accessibilityState={{ checked: draft.fallbackToPlatform }}
              onPress={() => change({ fallbackToPlatform: !draft.fallbackToPlatform })}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "flex-start", gap: 12 }}
            >
              <View style={{ marginTop: 2 }}><Checkbox checked={draft.fallbackToPlatform} size={20} brand /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <Txt size="sm" weight="medium">Se la mia chiave fallisce, usa Pitock AI</Txt>
                <Txt size="xs" tone="muted">
                  Se la chiave viene rifiutata o finisce il credito, lo scontrino viene letto con Pitock AI (entro il limite mensile).
                </Txt>
              </View>
            </Pressable>
            <TestConfig provider={draft.provider} model={keyInfo && draft.model && MODEL_ID.test(draft.model) ? draft.model : null} />
          </Section>
        )}
      </View>
      <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 16 }}>
        {errors.form ? <Txt size="sm" tone="danger" accessibilityRole="alert">{errors.form}</Txt> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <Button brand style={{ height: 44 }} disabled={update.isPending} onPress={() => void submit()}>
            {update.isPending ? "Salvataggio…" : "Salva impostazioni"}
          </Button>
          {dirty ? <Txt size="sm" tone="muted">Ci sono modifiche non salvate.</Txt> : null}
        </View>
      </View>
    </View>
  );
}

export default function AiSettings() {
  const settings = useQuery({
    queryKey: ["ai-settings"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/settings/ai", { signal })),
  });
  return (
    <SettingsShell active="ai" onRefresh={() => settings.refetch()}>
      {settings.isPending ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Caricamento delle impostazioni…" style={{ gap: 16 }}>
          <View style={{ gap: 12 }}>
            <Skeleton height={96} radius={tokens.radius.xl} />
            <Skeleton height={96} radius={tokens.radius.xl} />
          </View>
          <Skeleton height={44} />
          <Skeleton height={44} />
        </View>
      ) : settings.isError ? (
        <ErrorState
          description={settings.error instanceof ApiError ? settings.error.message : "Non è stato possibile caricare le impostazioni."}
          onRetry={() => void settings.refetch()}
        />
      ) : (
        <AiSettingsForm settings={settings.data} />
      )}
    </SettingsShell>
  );
}
