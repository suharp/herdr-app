// Helpers over the numbers usage.py produces (Claude Code session logs, matched to Herdr by working folder).
export const tok = (n) => (n >= 1e9 ? (n / 1e9).toFixed(2) + "B" : n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e3 ? (n / 1e3).toFixed(1) + "K" : String(n));
export const total = (u) => u.input + u.output + u.cache_write;
const norm = (p) => (p || "").replace(/\/+$/, "");
export function agentUsage(usage, a, pane) {
  if (!usage) return null;
  if (a.program?.key !== "claude") return { none: "Only Claude Code sessions are tracked." };
  const cwd = norm(pane?.cwd);
  const s = (usage.sessions ?? []).filter((x) => norm(x.cwd) === cwd).sort((x, y) => y.last - x.last)[0];
  return s ? { session: s } : { none: "No Claude Code log found for this folder yet." };
}
export function spaceUsage(usage, sp, cwds) {
  if (!usage) return null;
  const set = new Set([sp.folder, ...cwds].filter(Boolean).map(norm));
  const ss = (usage.sessions ?? []).filter((x) => set.has(norm(x.cwd)));
  return { sessions: ss.length, today: ss.reduce((n, x) => n + x.today, 0), week: ss.reduce((n, x) => n + x.tokens, 0), msgs: ss.reduce((n, x) => n + x.msgs, 0), folders: [...set] };
}
export const span = (a, b) => { const m = Math.max(1, Math.round((b - a) / 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
