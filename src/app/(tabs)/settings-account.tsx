import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Card, ErrorText, Field } from "@/ui/components";
import { SettingsShell } from "@/ui/settings-shell";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { supabase } from "@/lib/supabase";

export default function Account() {
  const [confirm, setConfirm] = useState("");
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/account", { body: { confirm: "ELIMINA" } })),
    onSuccess: () => supabase.auth.signOut({ scope: "local" }),
  });
  return (
    <SettingsShell active="account">
      <Card
        title="Elimina l'account"
        hint="Cancella per sempre account, scontrini, file, statistiche e chiavi salvate. Non si può annullare."
      >
        <Field
          label="Per confermare scrivi ELIMINA" value={confirm} onChangeText={setConfirm}
          autoCapitalize="characters" autoCorrect={false}
        />
        <ErrorText error={remove.error} />
        <Button
          kind="danger" title="Elimina per sempre" busy={remove.isPending}
          disabled={confirm !== "ELIMINA"} onPress={() => remove.mutate()}
        />
      </Card>
    </SettingsShell>
  );
}
