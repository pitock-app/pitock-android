#!/bin/sh
# Copia dal sito i calcoli puri della dashboard, così web e app danno gli stessi numeri.
# La fonte è pitock-web: non modificare src/lib/shared a mano, rilancia questo script.
set -e
WEB="$(cd "$(dirname "$0")/../../pitock-web/src" && pwd)"
OUT="$(cd "$(dirname "$0")/../src/lib/shared" && pwd)"
for f in lib/format.ts lib/period.ts features/dashboard/lib/forecast.ts; do
  { echo "// @ts-nocheck"; echo "// COPIA di pitock-web/src/$f — generata da scripts/sync-web-lib.sh, non modificare."
    sed 's#"@/lib/period"#"./period"#; s#"@/lib/format"#"./format"#' "$WEB/$f"; } > "$OUT/$(basename "$f")"
done
echo "sincronizzati: format period forecast"
