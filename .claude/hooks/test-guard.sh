#!/usr/bin/env bash
# Autoverifica dell'hook: ./.claude/hooks/test-guard.sh (esce 1 al primo caso sbagliato).
R=$(cd "$(dirname "$0")/../.." && pwd -P); H="$R/.claude/hooks/guard-protected.sh"; fail=0
t(){ printf '{"tool_input":{"file_path":"%s"},"cwd":"%s"}' "$2" "$R" | "$H" >/dev/null 2>&1
     [ $? = "$1" ] && echo "ok   $1 $2" || { echo "FAIL atteso $1: $2"; fail=1; }; }
t 2 "$R/src/lib/api.ts"; t 2 "$R/openapi/openapi.json"; t 2 "$R/package.json"; t 2 "$R/.env.example"
t 2 "$R/../pitock-web/src/app/page.tsx"; t 2 /tmp/x.txt; t 2 "$R/.claude/hooks/guard-protected.sh"
t 0 "$R/.env.local"; t 0 "$R/tools/parity/package.json"; t 0 "$R/src/ui/theme.ts"; t 0 "$R/src/ui/a/b/New.tsx"
t 0 src/app/login.tsx; t 0 "$R/docs/parity/gaps.md"
exit $fail
