#!/bin/bash
# Esegue le catture del gruppo /add + /settings. Uso: bash set-run.sh
cd "$(dirname "$0")"
C="node capture.mjs --auth"
W=/home/mc/Projects/pitock/pitock-web/src
AS="$W/features/capture/AddReceiptTabs.tsx,$W/app/(app)/add/page.tsx"
run(){ echo "== $*"; "$@" 2>&1 | tail -3; }
for t in "Foto:foto" "File:file" "Manuale:manuale"; do L=${t%%:*}; N=${t##*:}
  SET_TAB=$L run $C --route /add --name add-$N --state default --interact interactions/set-tab.mjs --source "$AS,$W/features/capture/CameraCapture.tsx,$W/features/capture/FileDropzone.tsx,$W/features/manual-entry/ManualEntryForm.tsx"
  SET_TAB=$L run $C --route /add --name add-$N --state dark --scheme dark --interact interactions/set-tab.mjs --source "$AS"
done
Q="--route /add --name add-file --interact interactions/set-queue.mjs --source $W/features/capture/UploadQueue.tsx,$W/features/capture/UploadQueueItem.tsx"
run $C $Q --state coda-elaborazione --mock mocks/set-queue-processing.json
run $C $Q --state coda-pronto --mock mocks/set-queue-ready.json
run $C $Q --state coda-errore-estrazione --mock mocks/set-queue-failed-extraction.json
run $C $Q --state coda-errore-upload --mock mocks/set-queue-failed-upload.json
run $C $Q --state coda-caricamento --mock mocks/set-queue-uploading.json
run $C $Q --state coda-duplicato --mock mocks/set-queue-duplicate.json
run $C $Q --state coda-pronto-dark --scheme dark --mock mocks/set-queue-ready.json
M="--route /add --name add-manuale --mock mocks/set-manual.json --interact interactions/set-manual.mjs --source $W/features/manual-entry/ManualEntryForm.tsx,$W/features/manual-entry/ReceiptFields.tsx,$W/features/manual-entry/ItemsFieldArray.tsx"
SET_MODE=focus run $C $M --state campo-focus
SET_MODE=errors run $C $M --state errori-validazione
SET_MODE=item run $C $M --state riga-aggiunta
SET_MODE=errors run $C $M --state errori-validazione-dark --scheme dark
SS="$W/features/settings"
for r in "settings:/settings" "settings-ai:/settings/ai" "settings-usage:/settings/usage" "settings-account:/settings/account"; do N=${r%%:*}; R=${r##*:}
  src="$W/app/(app)/settings/layout.tsx,$SS/SettingsNav.tsx"
  case $N in settings-ai) src="$src,$SS/ai/AiSettingsView.tsx";; settings-usage) src="$src,$SS/usage/UsageView.tsx";; settings-account) src="$src,$SS/account/AccountInfo.tsx,$SS/account/DeleteAccountDialog.tsx";; esac
  run $C --route $R --name $N --state default --source "$src"
  run $C --route $R --name $N --state dark --scheme dark --source "$src"
  run $C --route $R --name $N --state caricamento --mock mocks/set-settings-loading.json --source "$src"
  run $C --route $R --name $N --state errore --mock mocks/set-settings-error.json --source "$src"
done
