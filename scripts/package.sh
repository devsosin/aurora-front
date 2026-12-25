#!/usr/bin/env bash
# Packs dist/ for a release: aurora-front-<sha>.tar.gz and its .sha256, in the current folder.
# Usage: scripts/package.sh <commit SHA>    after `pnpm build`
set -euo pipefail

sha=${1:-}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { sed -n '3s/^# //p' "$0" >&2; exit 2; }
root=$(cd "$(dirname "$0")/.." && pwd)
[ -f "$root/dist/index.html" ] || { echo 'dist/index.html is missing: run pnpm build' >&2; exit 1; }

name=aurora-front-$sha
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp -r "$root/dist" "$stage/$name"
echo "$sha" > "$stage/$name/release.txt" # Tells which release a server shows.
chmod -R u=rwX,go=rX "$stage/$name"      # nginx reads the files as another user.

tar --sort=name --owner=0 --group=0 --numeric-owner -C "$stage" -czf "$name.tar.gz" "$name"
sha256sum "$name.tar.gz" | tee "$name.tar.gz.sha256"
