#!/usr/bin/env bash
set -euo pipefail

retention="${HORIZON_BACKUP_RETENTION_COUNT:-10}"
if ! [[ "$retention" =~ ^[1-9][0-9]*$ ]]; then
  echo "HORIZON_BACKUP_RETENTION_COUNT must be a positive integer." >&2
  exit 1
fi

out_dir="${BACKUP_DIR:-backups}"
test -d "$out_dir" || exit 0
protected="${HORIZON_PROTECTED_BACKUP:-}"
kept=0
if [ -n "$protected" ] && [ -f "$protected" ]; then
  kept=1
fi

# Newest first by the timestamp after the prefix. Backups taken before the
# rename to Horizon are named kosh-*.dump; they rotate out with the new ones.
mapfile -t backups < <(
  find "$out_dir" -maxdepth 1 -type f \( -name 'horizon-*.dump' -o -name 'kosh-*.dump' \) -print |
    awk '{ name = $0; sub(/.*\//, "", name); sub(/^(horizon|kosh)-/, "", name); print name "\t" $0 }' |
    sort -r | cut -f2-
)
for file in "${backups[@]}"; do
  [ "$file" = "$protected" ] && continue
  if [ "$kept" -lt "$retention" ]; then
    kept=$((kept + 1))
  else
    rm -- "$file"
  fi
done
