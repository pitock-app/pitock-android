#!/usr/bin/env bash
# PreToolUse: blocca Edit/Write sui percorsi del livello dati elencati in docs/parity/protected-paths.txt
# e su qualunque percorso fuori da questo repo e dai suoi worktree.
set -u
input=$(cat)
file=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty' <<<"$input")
[ -z "$file" ] && exit 0
block() { echo "BLOCCATO: $file è livello dati/backend. Chiedi all'orchestratore." >&2; exit 2; }

main_root=$(cd "$(dirname "$0")/../.." && pwd -P)
cwd=$(jq -r '.cwd // empty' <<<"$input")
case "$file" in /*) abs=$file ;; *) abs="${cwd:-$PWD}/$file" ;; esac
abs=$(realpath -m "$abs")  # -m: il file (e le cartelle) possono non esistere ancora

dir=$(dirname "$abs"); while [ ! -d "$dir" ]; do dir=$(dirname "$dir"); done
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || block
common=$(realpath -m "$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir)")
[ "$common" = "$(realpath "$main_root/.git")" ] || block   # solo questo repo o un suo worktree
rel=${abs#"$(realpath "$root")"/}
[ "$rel" = "$abs" ] && block

protected=0
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%%#*}; line=${line//[[:space:]]/}
  [ -z "$line" ] && continue
  # In [[ == ]] "*" attraversa anche "/": dir/** copre tutto il sottoalbero.
  if [ "${line:0:1}" = "!" ]; then [[ $rel == ${line:1} ]] && protected=0
  else [[ $rel == $line ]] && protected=1; fi
done < "$main_root/docs/parity/protected-paths.txt"
[ "$protected" = 1 ] && block
exit 0
