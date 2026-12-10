import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useRef, useState, type ComponentRef } from "react";
import { Linking, Pressable, TextInput, View } from "react-native";
import { Button, Field, Section, Skeleton, Txt } from "@/ui/components";
import { Dialog, DialogActions } from "@/ui/dialog";
import { toast } from "@/ui/toast";
import { SettingsShell } from "@/ui/settings-shell";
import { useTheme } from "@/ui/theme";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { errorMessage } from "@/lib/errors";
import { LEGAL_URL } from "@/lib/legal";
import { useMe } from "@/lib/me";
import { supabase } from "@/lib/supabase";

/** Portabilità (art. 20 GDPR): come la web, scontrini e righe in JSON (`GET /v1/stats/dataset`), qui condivisi come file. */
async function exportData() {
  const data = await unwrap(api.GET("/v1/stats/dataset", {}));
  const file = new File(Paths.cache, "pitock-export.json");
  file.create({ overwrite: true });
  file.write(JSON.stringify(data, null, 2));
  await Sharing.shareAsync(file.uri, { mimeType: "application/json", dialogTitle: "pitock-export.json" });
}

function DeleteAccount() {
  const t = useTheme();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [error, setError] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/account", { body: { confirm: "ELIMINA" } })),
  });
  const submit = async () => {
    if (confirm.trim() !== "ELIMINA") {
      setMismatch(true);
      return confirmRef.current?.focus();
    }
    setError(null);
    try {
      await remove.mutateAsync();
      toast.success("Account eliminato.");
      // L'utente non esiste più: il logout può fallire lato server, la sessione locale va chiusa comunque.
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      client.clear();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <>
      <Button
        variant="destructive" icon="trash" style={{ height: 44, alignSelf: "flex-start" }}
        onPress={() => { setConfirm(""); setError(null); setMismatch(false); setOpen(true); }}
      >
        Elimina account
      </Button>
      <Dialog
        open={open} onClose={() => !remove.isPending && setOpen(false)} title="Eliminare l'account?"
        description="Tutti i tuoi dati vengono cancellati e non si possono recuperare. Per confermare scrivi ELIMINA."
      >
        <Field
          ref={confirmRef} label="Scrivi ELIMINA per confermare" autoFocus value={confirm} autoComplete="off" autoCapitalize="characters"
          spellCheck={false} autoCorrect={false} error={mismatch ? "Scrivi ELIMINA in maiuscolo per confermare." : undefined}
          onChangeText={(v) => { setConfirm(v); setMismatch(false); }} onSubmitEditing={() => void submit()}
        />
        {error ? <Txt size="sm" style={{ color: t.destructive }} accessibilityRole="alert">{error}</Txt> : null}
        <DialogActions
          cancel="Annulla" confirm={remove.isPending ? "Eliminazione…" : "Elimina definitivamente"} kind="danger"
          disabled={remove.isPending} cancelDisabled={remove.isPending} onCancel={() => setOpen(false)} onConfirm={() => void submit()}
        />
      </Dialog>
    </>
  );
}

export default function Account() {
  const t = useTheme();
  const me = useMe();
  // Se /v1/me fallisce o non ha l'email, si usa quella della sessione.
  const session = useQuery({
    queryKey: ["session-email"], enabled: me.isError,
    queryFn: async () => (await supabase.auth.getSession()).data.session?.user.email ?? null,
  });
  const [loggingOut, setLoggingOut] = useState(false);
  const [exporting, setExporting] = useState(false);
  const email = me.data?.email ?? (me.isPending ? undefined : session.data ?? undefined);
  return (
    <SettingsShell active="account" onRefresh={() => me.refetch()}>
      <View style={{ gap: 24 }}>
        <Section gap={16}>
          <Txt weight="semibold" accessibilityRole="header">Il tuo account</Txt>
          <View style={{ gap: 4 }}>
            <Txt size="sm" tone="muted">Email</Txt>
            {email ? (
              <Txt>{email}</Txt>
            ) : me.isError && !session.isPending ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <Txt size="sm" tone="danger">Non è stato possibile caricare l&apos;email.</Txt>
                <Button variant="outline" icon="rotate-cw" style={{ height: 44 }} onPress={() => void me.refetch()}>Riprova</Button>
              </View>
            ) : (
              <Skeleton width={192} height={20} />
            )}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 16 }}>
            <Button
              variant="outline" icon="download" style={{ height: 44 }}
              onPress={() => {
                if (exporting) return;
                setExporting(true);
                exportData().catch((e) => toast.error(errorMessage(e))).finally(() => setExporting(false));
              }}
            >
              Scarica i miei dati (JSON)
            </Button>
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(LEGAL_URL)} style={{ minHeight: 44, justifyContent: "center" }}>
              <Txt size="sm" style={{ textDecorationLine: "underline" }}>Termini e privacy</Txt>
            </Pressable>
          </View>
          <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 16 }}>
            <Txt size="sm" tone="muted">Esci da Pitock su questo dispositivo.</Txt>
            <Button
              variant="outline" icon="log-out" disabled={loggingOut} style={{ height: 44, alignSelf: "flex-start" }}
              onPress={() => { setLoggingOut(true); void supabase.auth.signOut({ scope: "local" }); }}
            >
              {loggingOut ? "Uscita in corso…" : "Esci"}
            </Button>
          </View>
        </Section>
        <Section danger gap={12}>
          <Txt weight="semibold" accessibilityRole="header" style={{ color: t.destructive }}>Elimina account</Txt>
          <Txt size="sm" tone="muted">
            Cancella definitivamente l&apos;account, tutti gli scontrini, i file, le chiavi API e lo storico dei consumi.
          </Txt>
          <DeleteAccount />
        </Section>
      </View>
    </SettingsShell>
  );
}
