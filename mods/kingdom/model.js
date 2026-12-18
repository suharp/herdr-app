// Business layer: turns HerdR's live data (or the demo set) into the plain model the
// kingdom draws. Nothing here knows about SVG or GPUI.

import { assignThemes, hash, shade } from "./art.js";

export const STATUS = {
  working: { label: "Working", color: "#2fbf71" },
  idle: { label: "Idle", color: "#8d93a8" },
  waiting: { label: "Waiting", color: "#f5a623" },
  failed: { label: "Failed", color: "#ef5b5b" },
};

// Drops the glyph/spinner agents put before their titles ("✦ Working", "⠋ Thinking").
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();
const kebab = (s) => String(s).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "agent";

// raw HerdR status -> kingdom state. HerdR reports working | blocked | idle | done, and a core
// terminal can carry an error; there is no separate "failed" agent status.
function mapStatus(raw, term) {
  const t = term?.status;
  if (t === "error" || term?.state === "failed" || term?.state === "error") return { state: "failed", done: false };
  if (raw === "working") return { state: "working", done: false };
  if (raw === "blocked") return { state: "waiting", done: false };
  if (raw === "done") return { state: "idle", done: true };
  return { state: "idle", done: false };
}

export function buildModel({ spaces, agents, terminals }) {
  const themes = assignThemes(spaces.map((s) => s.name));
  const termBy = new Map((terminals ?? []).map((t) => [t.address ?? t.terminal ?? t.id, t]));
  const out = spaces.map((s, i) => {
    const theme = themes.get(s.name);
    return {
      id: s.id, index: i, name: s.name, folder: s.folder, machine: s.machine, branch: s.branch,
      tabs: s.tabs?.length ?? 0, theme, seed: hash(s.name), agents: [], counts: { working: 0, waiting: 0, failed: 0, done: 0, idle: 0 },
    };
  });
  const byId = new Map(out.map((s) => [s.id, s]));
  const seen = new Map();
  for (const a of agents) {
    const sp = byId.get(a.space);
    if (!sp) continue;
    const base = kebab(a.pane_name || (a.tab_name && a.tab_name !== String(a.tab_index) ? a.tab_name : a.program?.name || a.app || "agent"));
    const k = `${sp.id}:${base}`;
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    const { state, done } = mapStatus(a.status, termBy.get(a.address));
    const title = clean(a.title);
    const agent = {
      id: a.address, name: n > 1 ? `${base}-${n}` : base, spaceId: sp.id, spaceName: sp.name, state, done,
      task: title && title !== a.address ? title : null, since: a.since, program: a.program?.name ?? a.app ?? "agent", app: a.app,
      tab: a.tab_name, tabIndex: a.tab_index, pinned: a.pinned, focused: a.focused, seed: hash(sp.name + "/" + a.address + base), theme: sp.theme,
    };
    sp.agents.push(agent);
    sp.counts[done ? "done" : state]++;
  }
  // a stable look slot per agent in each space so positions don't jump when agents change state
  for (const sp of out) sp.agents.sort((a, b) => (a.id < b.id ? -1 : 1));
  return out;
}

export function totals(model, disk) {
  const all = model.flatMap((s) => s.agents);
  const working = all.filter((a) => a.state === "working").length;
  const waiting = all.filter((a) => a.state === "waiting").length;
  const failed = all.filter((a) => a.state === "failed").length;
  const usage = all.length ? Math.round((working / all.length) * 100) : 0;
  let health = { label: "Healthy", color: "#1fa463", level: 0 };
  if (!all.length) health = { label: "Quiet", color: "#8d93a8", level: 0 };
  if (waiting) health = { label: `${waiting} need${waiting === 1 ? "s" : ""} you`, color: "#e08a00", level: 1 };
  if (failed) health = { label: "Trouble", color: "#e04848", level: 2 };
  return { agents: all.length, working, waiting, failed, active: working + waiting, usage, health, disk };
}

// ---------- layout ----------
export const NAV_W = 112;
export function layoutWorld(model, viewW, viewH) {
  const n = Math.max(1, model.length);
  const availW = Math.max(360, viewW - NAV_W - 28);
  const cols = Math.max(1, Math.min(n, Math.floor(availW / 330)));
  const s = Math.max(0.72, Math.min(1.12, availW / (cols * 340)));
  const plotW = 340 * s, bldW = 300 * s, bldH = (330 / 320) * bldW;
  const slotW = 112 * s, slotH = 158 * s;
  const perRow = Math.max(2, Math.floor(plotW / slotW));
  const gridW = Math.min(availW, Math.max(plotW * cols, 0));
  const left0 = (availW + 28 - plotW * cols) / 2;
  const rows = Math.ceil(n / cols);
  const topPad = 118;
  const rowsInfo = [];
  let y = topPad;
  for (let r = 0; r < rows; r++) {
    const slice = model.slice(r * cols, r * cols + cols);
    const maxAgents = Math.max(0, ...slice.map((sp) => sp.agents.length));
    const agentRows = Math.max(1, Math.ceil(maxAgents / perRow));
    const h = bldH + 26 * s + agentRows * slotH + 50 * s;
    rowsInfo.push({ y, h, agentRows });
    y += h;
  }
  const footerH = 330;
  const worldH = Math.max(viewH, y + footerH);
  const backdropH = Math.min(400, topPad + bldH * 0.65);
  const plots = model.map((sp, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const ri = rowsInfo[row];
    const slice = model.slice(row * cols, row * cols + cols);
    // center a short last row
    const shift = row === rows - 1 ? ((cols - slice.length) * plotW) / 2 : 0;
    return { sp, x: left0 + col * plotW + shift, y: ri.y, w: plotW, bldW, bldH, row };
  });
  return { s, cols, rows, plotW, bldW, bldH, slotW, slotH, perRow, worldW: availW + 28, worldH, backdropH, plots, rowsInfo, footerY: y, footerH, gridW };
}

// where agent `i` of a plot stands (top-left of its slot), staggered so neighbours never overlap
export function slotPos(plot, i, L) {
  const row = Math.floor(i / L.perRow), col = i % L.perRow;
  const inRow = Math.min(L.perRow, plot.sp.agents.length - row * L.perRow);
  const pad = (plot.w - inRow * L.slotW) / 2;
  return { x: plot.x + pad + col * L.slotW, y: plot.y + L.bldH + 6 * L.s + row * L.slotH + (col % 2 ? 12 * L.s : 0) };
}

export function ago(ms) {
  if (!ms) return "—";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}
export function dur(ms) {
  if (!ms) return "—";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}
export function bytes(kb) {
  if (kb == null) return "—";
  const b = kb * 1024;
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0, v = b;
  while (v >= 1000 && i < u.length - 1) { v /= 1000; i++; }
  return `${v >= 100 || i < 2 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

// ---------- activity log ----------
const WORDS = {
  working: "Started working",
  waiting: "Needs your input",
  failed: "Hit an error",
  done: "Finished a task",
  idle: "Went idle",
  join: "Joined the kingdom",
  leave: "Left the kingdom",
};
export function diffEvents(prev, model, now = Date.now()) {
  const events = [];
  const cur = new Map();
  for (const sp of model) for (const a of sp.agents) cur.set(a.id, { a, key: a.done ? "done" : a.state });
  for (const [id, { a, key }] of cur) {
    const p = prev.get(id);
    if (!p) events.push(ev(a, "join", now));
    else if (p !== key) events.push(ev(a, key, now));
  }
  return { events, next: new Map([...cur].map(([id, v]) => [id, v.key])) };
}
function ev(a, key, t) {
  return { t, id: a.id, name: a.name, space: a.spaceName, color: a.theme.roof, state: key, text: WORDS[key] };
}
export const eventState = (e) => (e.state === "done" ? "idle" : e.state === "join" ? "idle" : e.state);
