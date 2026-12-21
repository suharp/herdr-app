#!/usr/bin/env python3
"""Sums Claude Code token usage from its local session logs (~/.claude/projects). Prints one JSON line."""
import glob, json, os, sys, time, datetime
now = time.time(); root = os.path.expanduser("~/.claude/projects")
week = now - 7 * 86400
d = datetime.datetime.now(); today0 = d.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
seen = set(); ev = []
for f in glob.glob(root + "/**/*.jsonl", recursive=True):
    try:
        if os.path.getmtime(f) < week: continue
        for line in open(f, errors="ignore"):
            if '"usage"' not in line: continue
            try: o = json.loads(line)
            except Exception: continue
            m = o.get("message") or {}; u = m.get("usage")
            if not u or m.get("role") != "assistant": continue
            k = (m.get("id"), o.get("requestId"))
            if k in seen and k[0]: continue
            seen.add(k)
            try: t = datetime.datetime.fromisoformat(o["timestamp"].replace("Z", "+00:00")).timestamp()
            except Exception: continue
            if t < week: continue
            ev.append((t, u.get("input_tokens", 0), u.get("output_tokens", 0), u.get("cache_creation_input_tokens", 0), u.get("cache_read_input_tokens", 0), m.get("model", ""), o.get("cwd") or "", o.get("sessionId") or os.path.basename(f)))
    except Exception: pass
def agg(since):
    r = dict(msgs=0, input=0, output=0, cache_write=0, cache_read=0)
    for t, i, o, cw, cr, *_ in ev:
        if t >= since: r["msgs"] += 1; r["input"] += i; r["output"] += o; r["cache_write"] += cw; r["cache_read"] += cr
    return r
ev.sort()
# Claude Code's limit window: 5 hours from the first message after a gap of 5h+
start = None
for t, *_ in ev:
    if start is None or t - start >= 5 * 3600: start = t
win = agg(start) if start and now - start < 5 * 3600 else dict(msgs=0, input=0, output=0, cache_write=0, cache_read=0)
days = []
for n in range(6, -1, -1):
    a = today0 - n * 86400; b = a + 86400
    days.append(sum(i + o + cw for t, i, o, cw, cr, *_ in ev if a <= t < b))
sess = {}; models = {}
for t, i, o, cw, cr, mod, cwd, sid in ev:
    x = sess.setdefault(sid, dict(id=sid, cwd=cwd, first=t, last=t, tokens=0, output=0, msgs=0, today=0, model=mod))
    x["first"] = min(x["first"], t); x["last"] = max(x["last"], t); x["msgs"] += 1
    x["tokens"] += i + o + cw; x["output"] += o
    if t >= today0: x["today"] += i + o + cw
    if cwd and not x["cwd"]: x["cwd"] = cwd
    if mod: x["model"] = mod
    mm = models.setdefault(mod or "unknown", dict(model=mod or "unknown", tokens=0, output=0, msgs=0)); mm["tokens"] += i + o + cw; mm["output"] += o; mm["msgs"] += 1
print(json.dumps(dict(sessions=sorted(sess.values(), key=lambda x: -x["last"]), models=sorted(models.values(), key=lambda x: -x["tokens"]), window=win, window_reset=(start + 5 * 3600) if start and now - start < 5 * 3600 else None, today=agg(today0), week=agg(week), days=days, at=now)))
