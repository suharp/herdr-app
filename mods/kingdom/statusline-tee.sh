#!/bin/sh
# Kingdom: remember Claude's rate limits (session / weekly), then run the status line that was here before.
dir="$HOME/.config/herdr-app/kingdom-cache"
tmp=$(mktemp "${TMPDIR:-/tmp}/kingdom-sl.XXXXXX") || exit 0
cat > "$tmp"
/usr/bin/python3 - "$tmp" "$dir/usage.json" <<'PY' 2>/dev/null
import json, sys, os, time
try:
    d = json.load(open(sys.argv[1]))
    r = d.get("rate_limits")
    if r:
        out = {"at": int(time.time()), "rate_limits": {k: r.get(k) for k in ("five_hour", "seven_day")}}
        t = sys.argv[2] + ".tmp"
        open(t, "w").write(json.dumps(out))
        os.replace(t, sys.argv[2])
except Exception:
    pass
PY
/bin/sh -c "$(cat "$dir/statusline-orig-cmd.txt")" < "$tmp"
rc=$?
rm -f "$tmp"
exit $rc
