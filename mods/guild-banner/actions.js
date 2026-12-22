import { run, openOverlay } from "herdr";

// Jump to the terminal an agent runs in: its workspace, its tab, then the pane itself.
export function goTo(a) {
  run("space.select", { id: a.space });
  run("tab.select", { id: a.tab });
  run("pane.focus", { pane: a.pane });
}
export function openProfile(a) {
  openOverlay({ mod: "guild-profile", kind: "dialog", width: 540, height: 520, props: { address: a.address } });
}
// mode: "new" | "detail" | "rename" | "delete"
export function openSpace(mode, space) {
  openOverlay({ mod: "guild-space", kind: "dialog", width: 520, height: mode === "new" ? 330 : 620, props: { mode, space: space?.id ?? null } });
}
// One click goes to the terminal, a second click within 450ms opens the profile.
// The timing is done here instead of trusting click_count, which stops counting when the view re-renders on the first click.
const last = {};
export function dbl(key) { const now = Date.now(), hit = now - (last[key] ?? 0) < 450; last[key] = hit ? 0 : now; return hit; }
export function clickAgent(a, e) {
  if (dbl(a.address) || (e?.click_count ?? 1) >= 2) return openProfile(a);
  goTo(a);
}

export function openUsage() {
  openOverlay({ mod: "guild-usage", kind: "dialog", width: 560, height: 660 });
}

export function openParty() {
  openOverlay({ mod: "guild-party", kind: "dialog", width: 540, height: 600 });
}
