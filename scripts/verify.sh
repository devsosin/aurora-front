#!/usr/bin/env bash
# Local checks. They do not depend on each other, so they run at the same time.
# Usage: scripts/verify.sh            format, lint, types, all tests, build
#        scripts/verify.sh --quick    format, lint, types, the tests touched since origin/main (VERIFY_BASE overrides)
set -euo pipefail

cd "$(dirname "$0")/.."
export PATH="$PWD/node_modules/.bin:$PATH"

quick=''
case "${1:-}" in
    '') ;;
    --quick) quick=1 ;;
    *) sed -n '3,4s/^# //p' "$0" >&2; exit 2 ;;
esac

# On a shared machine all checks together take one turn in the queue.
if [ -z "${AGENT_HUB_HEAVY_HELD:-}" ] && command -v heavy > /dev/null; then
    exec heavy "$0" "$@"
fi

logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
names=() pids=()

start() { # start <name> <command...>
    names+=("$1")
    "${@:2}" > "$logs/$1" 2>&1 &
    pids+=($!)
}

start format prettier --check .
start lint eslint .
start types tsc --noEmit
base=${VERIFY_BASE:-origin/main}
if [ -n "$quick" ] && git rev-parse -q --verify "$base" > /dev/null; then
    start test vitest run --changed "$base"
else
    start test vitest run
fi
[ -n "$quick" ] || start build vite build

failed=0
for i in "${!names[@]}"; do
    if wait "${pids[$i]}"; then
        printf '%-7s ok\n' "${names[$i]}"
    else
        failed=1
        printf '%-7s FAILED\n' "${names[$i]}"
        cat "$logs/${names[$i]}"
    fi
done
[ ! -f "$logs/test" ] || grep -E '^ *(Test Files|Tests|No test)' "$logs/test" || true
exit "$failed"
