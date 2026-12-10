#!/bin/sh
# Copia dal sito i calcoli puri (dashboard, periodi, consumo token), così web e app danno gli stessi numeri.
# La fonte è pitock-web: non modificare src/lib/shared a mano, rilancia questo script.
# Escluso features/dashboard/lib/colors.ts: i colori sono variabili CSS, inutili in React Native.
set -e
WEB="$(cd "$(dirname "$0")/../../pitock-web/src" && pwd)"
OUT="$(cd "$(dirname "$0")/../src/lib/shared" && pwd)"
D=features/dashboard/lib
for f in lib/format.ts lib/period.ts lib/extraction.ts lib/api/enums.ts features/settings/lib/usage-period.ts \
  $D/forecast.ts $D/view.ts $D/insights.ts $D/products.ts $D/product-insights.ts $D/product-text.ts \
  $D/avoidability.ts $D/dashboard-period.ts $D/dataset.ts $D/bank-facts.ts; do
  { echo "// @ts-nocheck"; echo "// COPIA di pitock-web/src/$f — generata da scripts/sync-web-lib.sh, non modificare."
    # I tipi di query-keys (react-query) restano irrisolti: sono import solo di tipo.
    sed 's#"@/lib/period"#"./period"#; s#"@/lib/format"#"./format"#; s#"@/lib/api/enums"#"./enums"#;
      s#"@/lib/api/schema"#"../schema"#; s#^import type { components } from "./schema";#import type { components } from "../schema";#' "$WEB/$f"; } \
    > "$OUT/$(basename "$f")"
done
echo "sincronizzati in $OUT"
