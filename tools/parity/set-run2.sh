#!/bin/bash
cd "$(dirname "$0")"
C="node capture.mjs --auth"
run(){ echo "== $*"; "$@" 2>&1 | tail -3; }
L="/home/mc/Projects/pitock/pitock-web/src/app/(app)/settings/layout.tsx,/home/mc/Projects/pitock/pitock-web/src/features/settings/SettingsNav.tsx"
for r in "settings-ai:/settings/ai:ai/AiSettingsView.tsx" "settings-usage:/settings/usage:usage/UsageView.tsx"; do IFS=: read N R S <<<"$r"
  run $C --route $R --name $N --state errore --mock mocks/set-settings-error.json --interact interactions/set-wait.mjs --source "$L,/home/mc/Projects/pitock/pitock-web/src/features/settings/$S"
done
run $C --route /settings/account --name settings-account --state dialogo-elimina --interact interactions/set-dialog.mjs --source "/home/mc/Projects/pitock/pitock-web/src/features/settings/account/DeleteAccountDialog.tsx,/home/mc/Projects/pitock/pitock-web/src/components/ui/alert-dialog.tsx"
run $C --route /settings/account --name settings-account --state dialogo-elimina-dark --scheme dark --interact interactions/set-dialog.mjs --source "/home/mc/Projects/pitock/pitock-web/src/features/settings/account/DeleteAccountDialog.tsx"
run $C --route /settings/ai --name settings-ai --state campo-focus --interact interactions/set-focus.mjs --source "/home/mc/Projects/pitock/pitock-web/src/features/settings/ai/ApiKeyField.tsx"
# video
SET_TABS=File,Manuale,Foto run $C --route /add --name add --state video-tab --video add__cambio-tab --interact interactions/set-tab.mjs
SET_MODE=video run $C --route /add --name add-manuale --state video-righe --video add-manuale__righe --mock mocks/set-manual.json --interact interactions/set-manual.mjs
SET_NAVS="Consumo token,Account,Provider AI" run $C --route /settings/ai --name settings --state video-tab --video settings__cambio-tab --interact interactions/set-nav.mjs
SET_CLOSE=1 run $C --route /settings/account --name settings-account --state video-dialog --video settings-account__dialogo --interact interactions/set-dialog.mjs
SET_WAIT=3000 run $C --route /add --name add-file --state video-ingresso --video add__ingresso --interact interactions/set-wait.mjs
