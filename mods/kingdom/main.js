// HerdR Kingdom: spaces are buildings, agents are characters. Data in model.js, drawing in art.js.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import * as fs from "fs/promises";
import { readFile } from "fs/promises";
import { nextCommand, openOverlay, knownAgents, pickFolder, spaces, agents, terminals, run, exec, home, appHome, checking, shared, setShared, window as appWindow } from "herdr";
import {
  INK, hash, rng, buildingSVG, buildingEmblem, emblemSVG, characterSVG, treeSVG, bushSVG, lampSVG, cratesSVG,
  signpostSVG, flowersSVG, fountainSVG, mascotSVG, backdropSVG, groundSVG, footerSVG, carriageSVG,
} from "./art.js";
import { ICONS } from "./icons.js";
import { STATUS, NAV_W, buildModel, totals, layoutWorld, slotPos, ago, dur, bytes, diffEvents, eventState } from "./model.js";
import { demoRaw } from "./demo.js";
import { envTheme, phaseAt, weatherClass } from "./env.js";

const V = "v2";
const UI = { ink: INK, muted: "#8a7a92", paper: "#fff8ef", card: "#fffdf8", line: "#eadcf0", grass: "#9be07a" };
const SECTIONS = [
  { id: "kingdom", label: "Kingdom", icon: "castle" },
  { id: "spaces", label: "Spaces", icon: "spaces" },
  { id: "agents", label: "Agents", icon: "agents" },
  { id: "activity", label: "Activity", icon: "activity" },
  { id: "settings", label: "Settings", icon: "settings" },
];

// ---- generated image files (SVG text written once under mods/kingdom/.gen, then shown with image()) ----
class Assets {
  constructor() { this.ready = new Set(); this.queue = new Map(); this.dir = `${appHome()}/kingdom-cache`; }
  async prime() {
    try { for (const f of await fs.readdir(this.dir)) if (f.startsWith(V + "-") && f.endsWith(".svg")) this.ready.add(f.slice(V.length + 1, -4)); } catch (_) {}
  }
  get(key, make) {
    if (this.ready.has(key)) return `kingdom-cache/${V}-${key}.svg`;
    if (!this.queue.has(key)) this.queue.set(key, make);
    return null;
  }
  async flush() {
    if (!this.queue.size) return false;
    await fs.mkdir(this.dir, { recursive: true });
    for (const [k, make] of [...this.queue]) {
      this.queue.delete(k);
      try { await fs.writeFile(`${this.dir}/${V}-${k}.svg`, make()); this.ready.add(k); } catch (e) { console.log("kingdom asset", k, String(e)); }
    }
    return true;
  }
}

const pos = (el, x, y, w, h) => el.absolute().left(x).top(y).w(w).h(h);
const untilReset = (iso) => {
  const m = Math.floor((Date.parse(iso) - Date.now()) / 60000);
  if (!(m > 0)) return "now";
  if (m < 60) return `in ${m}m`;
  const h = Math.floor(m / 60);
  return h < 48 ? `in ${h}h ${m % 60}m` : `in ${Math.floor(h / 24)}d ${h % 24}h`;
};
// carriage trip timeline (ms): drive in, wait at the agent, drive off
const CAR = { start: 150, inMs: 2400, swap: 2700, out: 3100, outMs: 2400, total: 5700 };
const q = (n, step) => Math.max(step, Math.ceil(n / step) * step);

export default class Kingdom extends View {
  init(_props, cx) {
    this.assets = new Assets();
    this.size = { width: 1280, height: 820 };
    this.section = "kingdom";
    this.sel = null; // { kind: "space" | "agent", id }
    this.hover = null;
    this.ctxMenu = null;
    this.seen = null; // agent ids at the last render, to spot newcomers and leavers
    this.lastPos = new Map(); // where each agent stands, so a leaver can be shown while the carriage arrives
    this.anims = []; // carriage trips: { id, kind: "arrive" | "leave", t0, ghost? }
    this.hidden = new Set(shared("kingdom.hidden") ?? []);
    this.modal = null; // { kind: "agent", spaceId } | { kind: "space" }
    this.agentChoices = null;
    this.pending = null; // a terminal we are waiting for, to open it once it exists
    this.du = {}; // folder -> kB | null
    this.disk = null;
    this.prev = new Map(Object.entries(shared("kingdom.prev") ?? {}));
    this.primed = this.prev.size > 0;
    this.demo = shared("kingdom.demo") === true;
    this.last = { spaces: [], agents: [], terminals: [] };
    if (checking()) return;
    cx.spawn(async (cx) => { await this.assets.prime(); cx.notify(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "demo") { this.demo = !this.demo; setShared("kingdom.demo", this.demo); this.sel = null; }
        else if (c.startsWith("section:")) { this.section = c.slice(8); this.sel = null; }
        else if (c.startsWith("agent:")) { const a = this.demoAgent(c.slice(6)); if (a) this.sel = { kind: "agent", id: a }; }
        else if (c === "space") { const sp = buildModel(this.raw())[0]; if (sp) this.sel = { kind: "space", id: sp.id }; }
        else if (c === "close") { this.sel = null; this.modal = null; }
        else if (c === "carin" || c === "carout") { const m = buildModel(this.raw()); const a = m.flatMap((x) => x.agents)[0]; if (a) { const g = this.lastPos.get(a.id); this.anims.push({ id: a.id, kind: c === "carin" ? "arrive" : "leave", t0: Date.now(), ghost: g }); } }
        else if (c === "term") { const a = buildModel(this.raw()).flatMap((x) => x.agents)[0]; if (a) this.openTerminal(a.id, a.name); }
        else if (c === "picker") { const sp = buildModel(this.raw())[0]; if (sp) this.chooseAgent(sp.id, cx); }
        cx.notify();
      }
    });
    cx.timer.every(250, (cx) => { if (this.assets.queue.size) cx.spawn(async (cx) => { if (await this.assets.flush()) cx.notify(); }); });
    cx.timer.every(2500, (cx) => this.tick(cx));
    cx.timer.every(400, () => { this.checkPending(); });
    cx.timer.every(20000, (cx) => cx.notify()); // keeps "2m ago" honest
    cx.timer.every(250, (cx) => { if (this.anims.some((a) => Date.now() - a.t0 < CAR.total)) cx.notify(); });
    cx.spawn(async (cx) => { await this.measure(); cx.notify(); });
    cx.spawn(async (cx) => { await this.fetchUsage(); cx.notify(); });
    cx.timer.every(15000, (cx) => cx.spawn(async (cx) => { await this.fetchUsage(); cx.notify(); }));
    cx.timer.every(300000, (cx) => cx.spawn(async (cx) => { await this.measure(); cx.notify(); }));
    // time of day + weather
    this.weather = { code: null, sun: null, at: 0 };
    this.env = { phase: phaseAt(Date.now()), wx: "clear" };
    cx.spawn(async (cx) => { await this.updateEnv(true); cx.notify(); });
    cx.timer.every(20000, (cx) => cx.spawn(async (cx) => { if (await this.updateEnv(false)) cx.notify(); }));
  }

  // ----- time of day + weather -----
  // Phase comes from the clock (sunrise/sunset once the weather is known). Weather comes from Open-Meteo
  // (no key) every 20 min. Location: kingdom-cache/location.json {"lat":..,"lon":..}; if missing it is looked
  // up once from the IP address and saved there, so you can edit it. For testing, kingdom-cache/env-override.json
  // can hold {"phase":"night","wx":"rain"} (phase: dawn|day|dusk|night, wx: clear|cloudy|fog|rain|storm|snow).
  async location() {
    const f = `${appHome()}/kingdom-cache/location.json`;
    try { const j = JSON.parse(await readFile(f, "utf8")); if (typeof j.lat === "number" && typeof j.lon === "number") return j; } catch (_) {}
    let loc = { lat: -6.2, lon: 106.8 }; // Jakarta when nothing else works
    try {
      const r = await exec("curl", ["-s", "-m", "8", "https://ipwho.is/"], { timeout: 12000 });
      const j = JSON.parse(r.stdout);
      if (j.success !== false && typeof j.latitude === "number") loc = { lat: j.latitude, lon: j.longitude, city: j.city };
    } catch (_) {}
    try { await fs.mkdir(`${appHome()}/kingdom-cache`, { recursive: true }); await fs.writeFile(f, JSON.stringify(loc, null, 2)); } catch (_) {}
    return loc;
  }
  async fetchWeather() {
    try {
      const { lat, lon } = await this.location();
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code&daily=sunrise,sunset&timezone=auto&forecast_days=1`;
      const r = await exec("curl", ["-s", "-m", "10", url], { timeout: 14000 });
      const j = JSON.parse(r.stdout);
      const rise = Date.parse(j.daily?.sunrise?.[0]), set = Date.parse(j.daily?.sunset?.[0]);
      this.weather = { code: j.current?.weather_code ?? null, sun: rise && set ? { rise, set } : null, at: Date.now() };
    } catch (e) { console.log("kingdom weather", String(e)); this.weather.at = Date.now() - 1000 * 60 * 15; } // retry in ~5 min
  }
  async updateEnv(first) {
    if (first || Date.now() - this.weather.at > 20 * 60000) await this.fetchWeather();
    let ov = {};
    try { ov = JSON.parse(await readFile(`${appHome()}/kingdom-cache/env-override.json`, "utf8")); } catch (_) {}
    const sun = this.weather.sun && Math.abs(this.weather.sun.rise - Date.now()) < 36 * 3600e3 ? this.weather.sun : null;
    const next = { phase: ov.phase || phaseAt(Date.now(), sun), wx: ov.wx || weatherClass(this.weather.code) };
    const changed = next.phase !== this.env.phase || next.wx !== this.env.wx;
    this.env = next;
    return changed;
  }
  // falling rain / snow over the whole window (not the scrolling world)
  weatherLayer(T) {
    const n = T.rain || T.snow;
    if (!n) return null;
    const { width: W, height: H } = this.size;
    const layer = div().absolute().left(NAV_W).top(0).right(0).bottom(0).overflow_hidden();
    const w = Math.max(200, W - NAV_W);
    for (let i = 0; i < n; i++) {
      const x = Math.round(((i * 7919) % 1000) / 1000 * w);
      if (T.rain) {
        const period = 520 + ((i * 53) % 380);
        layer.child(div().absolute().left(x).top(-20).w(2).h(14 + (i % 3) * 4).rounded_full().bg(T.phase === "night" ? "#a8c4ffb0" : "#8fb4e8c0").loop("top", { from: -24, to: H, period }));
      } else {
        const period = 5000 + ((i * 331) % 4000), d = 3 + (i % 3);
        layer.child(div().absolute().left(x).top(-10).w(d).h(d).rounded_full().bg("#ffffffe0").loop("top", { from: -10, to: H, period }));
      }
    }
    return layer;
  }

  // ----- data -----
  raw() {
    if (this.demo) return demoRaw(8);
    return { spaces: spaces(), agents: agents(), terminals: terminals() };
  }
  tick(cx) {
    if (this.demo) return;
    const model = buildModel(this.raw());
    this.hiddenNames = new Set(model.filter((x) => this.hidden.has(x.id)).map((x) => x.name));
    const { events, next } = diffEvents(this.prev, model);
    const seed = !this.primed;
    this.primed = true;
    if (seed) {
      // first run: show what's already happening, from HerdR's own `since`
      const now = Date.now();
      const raw = this.raw();
      const sinceBy = new Map(raw.agents.map((a) => [a.address, a.since]));
      const first = [];
      for (const sp of model) for (const a of sp.agents) first.push({ t: sinceBy.get(a.id) ?? now, id: a.id, name: a.name, space: a.spaceName, color: a.theme.roof, state: a.done ? "done" : a.state, text: a.done ? "Finished a task" : a.state === "working" ? "Started working" : a.state === "waiting" ? "Needs your input" : a.state === "failed" ? "Hit an error" : "Idle" });
      this.prev = next;
      setShared("kingdom.prev", Object.fromEntries(next));
      setShared("kingdom.log", [...first].sort((a, b) => b.t - a.t).slice(0, 80));
      return;
    }
    if (!events.length && next.size === this.prev.size) return;
    this.prev = next;
    setShared("kingdom.prev", Object.fromEntries(next));
    if (events.length) setShared("kingdom.log", [...events.reverse(), ...(shared("kingdom.log") ?? [])].slice(0, 80));
  }
  // Claude subscription limits (session = 5h window, weekly = 7d). Claude Code hands them to its status
  // line; a small wrapper (kingdom-cache/statusline-tee.sh) saves them to kingdom-cache/usage.json.
  // No token, no network: this only reads that file.
  async fetchUsage() {
    try {
      const j = JSON.parse(await readFile(`${appHome()}/kingdom-cache/usage.json`, "utf8"));
      const conv = (w) => {
        if (!w || typeof w.used_percentage !== "number") return null;
        const ms = typeof w.resets_at === "number" ? (w.resets_at < 1e12 ? w.resets_at * 1000 : w.resets_at) : Date.parse(w.resets_at);
        const over = ms && ms < Date.now(); // the window already reset since this was saved
        return { utilization: over ? 0 : w.used_percentage, resets_at: over || !ms ? null : new Date(ms).toISOString() };
      };
      const session = conv(j.rate_limits?.five_hour), weekly = conv(j.rate_limits?.seven_day);
      this.usage = session || weekly ? { session, weekly, at: (j.at ?? 0) * 1000 } : { error: "no limits reported yet" };
    } catch (_) {
      this.usage = { error: "open a Claude Code session to fill this" };
    }
  }
  async measure() {
    try {
      let r = await exec("df", ["-k", "/System/Volumes/Data"], { timeout: 8000 }).catch(() => exec("df", ["-k", "/"], { timeout: 8000 }));
      const f = r.stdout.trim().split("\n")[1]?.trim().split(/\s+/);
      if (f) { const used = +f[2], avail = +f[3]; this.disk = { used, total: used + avail }; }
    } catch (_) {}
    const h = home();
    for (const sp of spaces()) {
      if (!sp.folder || sp.machine || sp.folder === h || sp.folder in this.du) continue;
      try { const r = await exec("du", ["-sk", "-x", sp.folder], { timeout: 25000 }); this.du[sp.folder] = parseInt(r.stdout, 10) || 0; } catch (_) { this.du[sp.folder] = null; }
    }
  }
  demoAgent(i) { return buildModel(this.raw()).flatMap((s) => s.agents)[+i]?.id; }
  log() {
    if (!this.demo) return shared("kingdom.log") ?? [];
    const now = Date.now();
    return buildModel(this.raw()).flatMap((sp) => sp.agents.map((a, i) => ({ t: a.since ?? now - i * 60000, id: a.id, name: a.name, space: sp.name, color: a.theme.roof, state: a.done ? "done" : a.state, text: a.done ? "Finished a task" : a.task ?? STATUS[a.state].label }))).sort((a, b) => b.t - a.t).slice(0, 60);
  }

  // ----- carriage trips -----
  trackAgents(model) {
    const cur = new Set(model.flatMap((sp) => sp.agents.map((a) => a.id)));
    const key = this.demo ? "demo" : "real";
    if (this.seen && this.seenKey === key) {
      const now = Date.now();
      for (const id of cur) if (!this.seen.has(id)) this.anims.push({ id, kind: "arrive", t0: now });
      for (const id of this.seen) if (!cur.has(id) && this.lastPos.has(id)) this.anims.push({ id, kind: "leave", t0: now, ghost: this.lastPos.get(id) });
    }
    this.seen = cur;
    this.seenKey = key;
    this.anims = this.anims.filter((a) => Date.now() - a.t0 < CAR.total);
  }
  carriage(an, x, y, theme, L) {
    const e = Date.now() - an.t0, s = L.s;
    const w = 250 * s, h = (152 / 372) * w;
    const from = -w - 40, stop = x + L.slotW / 2 - w * 0.3, away = L.worldW + 60;
    const top = y + 34 + 136 * s - h + 6;
    const left = e < CAR.start ? from : e < CAR.out ? stop : away;
    const dur = e < CAR.out ? CAR.inMs : CAR.outMs;
    return this.img(`car-${theme.roof.slice(1)}`, () => carriageSVG(theme.roof, theme.flag), w, h).id(`carr-${an.kind}-${an.id}-${an.t0}`).absolute().left(left).top(top)
      .transition("left", { duration: dur, easing: e < CAR.out ? "ease-out" : "ease-in" })
      .loop("top", { from: top, to: top - 3 * s, period: 280 });
  }

  // ----- doing things from the kingdom -----
  isHid(spaceId) { return this.hidden.has(spaceId); }
  mask(text) { return "•".repeat(Math.max(4, Math.min(8, text.length))); }
  toggleHide(spaceId, cx) {
    if (this.hidden.has(spaceId)) this.hidden.delete(spaceId); else this.hidden.add(spaceId);
    setShared("kingdom.hidden", [...this.hidden]);
    cx.notify();
  }
  askDelete(spaceId, cx) { this.modal = { kind: "delete", spaceId }; cx.notify(); }
  deleteSpace(spaceId) { if (!this.demo) run("space.close", { id: spaceId, confirmed: true }); this.sel = null; }
  addrOf(t) { return t.address ?? t.terminal ?? t.id; }
  openTerminal(addr, title) {
    if (this.demo || !addr) return;
    openOverlay({
      kind: "window", key: `kingdom-${addr}`, width: 980, height: 620,
      layout: { type: "column", children: [
        { type: "block", size: { px: 32 }, content: { mod: "kingdom-titlebar", props: { title: title ?? addr } } },
        { type: "block", content: { terminal: addr } },
      ] },
    });
  }
  // start a terminal in a space (a named agent, or a plain shell) and open its window once it exists
  spawnIn(spaceId, argv, title) {
    if (this.demo) return;
    this.pending = { before: new Set(terminals().map((t) => this.addrOf(t))), until: Date.now() + 12000, title };
    const args = { space: spaceId, focus: false, name: title };
    if (argv) args.argv = argv;
    run("tab.new", args);
  }
  checkPending() {
    const p = this.pending;
    if (!p) return;
    if (Date.now() > p.until) { this.pending = null; return; }
    for (const t of terminals()) {
      const a = this.addrOf(t);
      if (a && !p.before.has(a)) { this.pending = null; this.openTerminal(a, p.title); return; }
    }
  }
  chooseAgent(spaceId, cx) {
    this.modal = { kind: "agent", spaceId };
    if (!this.agentChoices) cx.spawn(async (cx) => {
      try { this.agentChoices = (await knownAgents()).filter((a) => a.installed); } catch (_) { this.agentChoices = []; }
      cx.notify();
    });
    cx.notify();
  }
  newSpace(cx) {
    if (this.demo) return;
    cx.spawn(async (cx) => {
      const folder = await pickFolder({ prompt: "Build a space here" });
      if (folder) run("space.new", { folder, focus: false });
      cx.notify();
    });
  }

  // ----- small UI parts -----
  img(key, make, w, h) {
    const p = this.assets.get(key, make);
    return p ? image(p).w(w).h(h).flex_none() : div().w(w).h(h).flex_none();
  }
  icon(kind, color, size = 20) { return this.img(`i-${kind}-${color.slice(1)}`, () => ICONS[kind](color), size, size); }
  chip(text, bg, fg = "#fff") {
    return div().px(8).py(1).rounded_full().bg(bg).text_color(fg).text_size(11).font_semibold().whitespace_nowrap().child(text);
  }
  bar(pct, w, color, track = "#e9e2f1", h = 9) {
    return div().w(w).h(h).rounded_full().bg(track).overflow_hidden().child(div().h(h).rounded_full().bg(color).w(Math.max(h, (w * Math.max(0, Math.min(100, pct))) / 100)).transition("width", { duration: 600, easing: "ease-out" }));
  }
  card() { return v_flex().rounded(16).bg(UI.card).border(2).border_color(UI.line); }
  open(kind, id, cx) { this.sel = { kind, id }; cx.notify(); }

  // ----- the world -----
  worldItems(model, L) {
    const items = [];
    const s = L.s;
    const bldFile = (sp) => `b-${sp.theme.key}-${sp.theme.round}-${sp.seed}`;
    for (const plot of L.plots) {
      const sp = plot.sp, r = rng(sp.seed);
      const baseY = plot.y;
      // trees, bushes, lamps, crates: positions and kinds come from the space's seed
      const put = (key, make, w, h, x, y, base = y + h) => items.push({ y: base, el: this.img(key, make, w, h).absolute().left(x).top(y) });
      const tk = Math.floor(r() * 3), tint = ["#5ec45a", "#6fcf62", "#52b85a", "#7ad06a"][Math.floor(r() * 4)];
      const tw = 100 * s, th = (160 / 120) * tw;
      put(`t-${tk}-${tint.slice(1)}`, () => treeSVG(tk, tint), tw, th, plot.x - 16 * s, baseY + L.bldH * 0.36 - 10, baseY + L.bldH * 0.36 - 10 + th - 30);
      const tk2 = (tk + 1 + Math.floor(r() * 2)) % 3;
      put(`t-${tk2}-${tint.slice(1)}`, () => treeSVG(tk2, tint), tw * 0.92, th * 0.92, plot.x + plot.w - tw + 10 * s, baseY + L.bldH * 0.4, baseY + L.bldH * 0.4 + th * 0.92 - 30);
      const lw = 40 * s, lh = 100 * s;
      for (const side of [-1, 1]) put("lamp", lampSVG, lw, lh, plot.x + plot.w / 2 + side * 112 * s - lw / 2, baseY + L.bldH - lh + 18 * s, baseY + L.bldH + 18 * s);
      if (r() > 0.35) put("crates", cratesSVG, 70 * s, 42 * s, plot.x + 6 * s, baseY + L.bldH - 34 * s);
      put("bush", () => bushSVG("#6fcf62"), 74 * s, 44 * s, plot.x + plot.w - 82 * s, baseY + L.bldH - 30 * s);
      // the building itself
      items.push({ y: baseY + L.bldH, el: this.building(plot, bldFile(sp), L) });
      sp.agents.forEach((a, i) => {
        const p = slotPos(plot, i, L);
        this.lastPos.set(a.id, { a, x: p.x, y: p.y });
        const arriving = this.anims.find((n) => n.kind === "arrive" && n.id === a.id);
        if (arriving && Date.now() - arriving.t0 < CAR.swap) return; // still on its way
        items.push({ y: p.y + L.slotH, el: this.character(a, p.x, p.y, L) });
      });
    }
    // agents that were removed: they wait for the carriage, climb in, and are driven away
    for (const an of this.anims) {
      const g = an.ghost ?? this.lastPos.get(an.id);
      if (!g) continue;
      if (an.kind === "leave" && Date.now() - an.t0 < CAR.swap) items.push({ y: g.y + L.slotH, el: this.character({ ...g.a, state: "idle", done: false }, g.x, g.y, L) });
      items.push({ y: g.y + L.slotH + 60, el: this.carriage(an, g.x, g.y, g.a.theme, L) });
    }
    // plaza at the end of the kingdom
    const cx = L.worldW / 2;
    items.push({ y: L.footerY + 100, el: this.img("fountain", fountainSVG, 300, 190).absolute().left(cx - 150).top(L.footerY - 70) });
    items.push({ y: L.footerY + 120, el: this.img("sign", signpostSVG, 100, 118).absolute().left(cx - 330).top(L.footerY - 30) });
    for (const [dx, k] of [[-470, 0], [400, 2], [-250, 1], [250, 0]]) items.push({ y: L.footerY + 150, el: this.img(`t-${k}-5ec45a`, () => treeSVG(k, "#5ec45a"), 110, 147).absolute().left(cx + dx).top(L.footerY - 40) });
    return items.sort((a, b) => a.y - b.y).map((i) => i.el);
  }

  building(plot, file, L) {
    const sp = plot.sp, t = sp.theme;
    const hov = this.hover === `s:${sp.id}`;
    const w = plot.bldW, h = plot.bldH, s = L.s;
    const x = plot.x + (plot.w - w) / 2;
    const wrap = div().id(`bld-${sp.id}`).absolute().left(x).top(plot.y + (hov ? -6 : 0)).w(w).h(h).cursor_pointer()
      .transition("top", { duration: 160, easing: "ease-out" })
      .on_hover((over, cx) => { this.hover = over ? `s:${sp.id}` : null; cx.notify(); })
      .on_mouse_down("left", (e, cx) => { if (this.ctxMenu || this.modal) return; const lp = e.local_position ?? { x: w / 2, y: h / 2 }; this.ctxMenu = { kind: "space", id: sp.id, name: sp.name, x: NAV_W + x + lp.x, y: plot.y + lp.y }; cx.notify(); })
      .on_mouse_down("right", (e, cx) => { if (this.ctxMenu || this.modal) return; const lp = e.local_position ?? { x: w / 2, y: h / 2 }; this.ctxMenu = { kind: "space", id: sp.id, name: sp.name, x: NAV_W + x + lp.x, y: plot.y + lp.y }; cx.notify(); });
    const hid = this.isHid(sp.id);
    wrap.child(this.img(file, () => buildingSVG(t, sp.seed), w, h).absolute().left(0).top(0).opacity(hov ? 1 : 0.98));
    // name tag on the roof
    const em = buildingEmblem(sp.seed);
    const tagW = Math.min(w * 0.82, 40 + sp.name.length * 11 * s + 30);
    wrap.child(h_flex().absolute().left((w - tagW) / 2).top(h * 0.265).w(tagW).h(34 * s).items_center().justify_center().gap(6).rounded(12).bg(t.roofD).border(2.5).border_color(INK)
      .child(this.img(`e-${em}-fff`, () => emblemSVG(em, "#ffffff"), 20 * s, 20 * s))
      .child(div().text_size(Math.max(13, 17 * s)).font_bold().text_color(hid ? "#ffffffcc" : "#fff").truncate().child(hid ? this.mask(sp.name) : sp.name)));
    // info plate: busy share, storage, agents
    const n = sp.agents.length, busy = sp.counts.working;
    const pct = n ? Math.round((busy / n) * 100) : 0;
    const size = sp.folder in this.du ? bytes(this.du[sp.folder]) : sp.folder === home() ? "home folder" : this.demo ? bytes(180000 + sp.seed % 900000) : "…";
    const hot = sp.counts.failed ? STATUS.failed.color : sp.counts.waiting ? STATUS.waiting.color : STATUS.working.color;
    const pw = 150 * s;
    wrap.child(v_flex().absolute().left((w - pw) / 2).top(h * 0.4).w(pw).p(8).gap(3).rounded(12).bg("#fffdf8f0").border(2).border_color(t.wallD)
      .child(h_flex().items_center().gap(6).child(div().w(10).h(10).rounded_full().bg(hot)).child(div().text_size(13).font_bold().text_color(UI.ink).child(`${pct}% busy`)).child(div().flex_1()).child(this.icon("chevron", t.roofD, 14)))
      .child(h_flex().items_center().gap(6).child(this.icon("db", t.roof, 14)).child(div().text_size(11).text_color(UI.muted).truncate().child(size)))
      .child(h_flex().items_center().gap(6).child(this.icon("agents", t.roof, 14)).child(div().text_size(11).text_color(UI.muted).child(`${n} agent${n === 1 ? "" : "s"}`))));
    return wrap;
  }

  // what a character says, by state; changes slowly so it feels alive without flickering
  say(a, hide = false) {
    const pick = (list) => list[(a.seed + Math.floor(Date.now() / 12000)) % list.length];
    const cut = (t) => (t.length > 17 ? t.slice(0, 16) + "…" : t);
    if (a.state === "failed") return pick(["Oops, an error!", "Something broke…", "Help me!"]);
    if (a.state === "waiting") return pick(["Need your input!", "Waiting for you…", "Hello? Over here!"]);
    if (a.state === "working") {
      const phrases = ["Hard at work!", "Almost there…", "Typing away…"];
      return !hide && a.task && (a.seed + Math.floor(Date.now() / 12000)) % 2 === 0 ? cut(a.task) : pick(phrases);
    }
    if (a.done) return pick(["All done!", "Finished!", "Task complete"]);
    return pick(["Zzz…", "Nothing to do", "Taking a break", "Ready when you are"]);
  }

  character(a, x, y, L) {
    const s = L.s;
    const LBL = 34; // room above the name tag for the speech bubble
    const cw = 88 * s, ch = (150 / 120) * cw;
    const st = STATUS[a.state];
    const look = { seed: a.seed, primary: a.theme.roof, secondary: a.theme.flag, status: a.state, headwear: a.seed % 8, prop: (a.seed >> 3) % 4 };
    const key = `c-${look.primary.slice(1)}-${look.secondary.slice(1)}-${a.seed}-${a.state}`;
    const hov = this.hover === `a:${a.id}`;
    const wrap = div().id(`ag-${a.id}`).absolute().left(x).top(y).w(L.slotW).h(L.slotH).cursor_pointer()
      .on_hover((over, cx) => { this.hover = over ? `a:${a.id}` : null; cx.notify(); })
      .on_click((_e, cx) => { if (!this.ctxMenu && !this.modal) this.openTerminal(a.id, a.name); })
      .on_mouse_down("right", (e, cx) => { if (this.ctxMenu || this.modal) return; const lp = e.local_position ?? { x: L.slotW / 2, y: 60 }; this.ctxMenu = { kind: "agent", id: a.id, name: a.name, x: NAV_W + x + lp.x, y: y + lp.y }; cx.notify(); });
    const baseTop = LBL + 26 * s - (hov ? 5 : 0);
    const cx0 = (L.slotW - cw) / 2;
    const pic = this.img(key, () => characterSVG(look), cw, ch).absolute().left(cx0).top(baseTop);
    // motion by state: working walks back and forth, idle stands still, waiting jumps, failed trembles
    if (a.state === "working") wrap.loop("left", { from: x - 5 * s, to: x + 5 * s, period: 2600 + (a.seed % 1400) });
    if (a.state === "working") pic.loop("top", { from: baseTop, to: baseTop - 3, period: 420 });
    else if (a.state === "waiting") pic.loop("top", { from: baseTop, to: baseTop - 18 * s, period: 560, easing: "ease-out" });
    else if (a.state === "failed") pic.loop("left", { from: cx0 - 3, to: cx0 + 3, period: 120, easing: "linear" });
    wrap.child(pic);
    // name tag
    const hidA = this.isHid(a.spaceId);
    const label = hidA ? this.mask(a.name) : a.name.length > 15 ? a.name.slice(0, 14) + "…" : a.name;
    const bw = Math.min(L.slotW - 2, 26 + label.length * 6.4);
    wrap.child(h_flex().absolute().left((L.slotW - bw) / 2).top(LBL).w(bw).h(22).items_center().justify_center().gap(5).rounded(11).bg(hov ? "#ffffff" : "#fffdf8ee").border(1.5).border_color(hov ? st.color : "#e4d6ea")
      .child(div().w(8).h(8).rounded_full().bg(st.color))
      .child(div().text_size(11).font_semibold().text_color(UI.ink).whitespace_nowrap().child(label)));
    // speech bubble
    const text = this.say(a, hidA);
    const sw = Math.min(L.slotW - 6, 22 + text.length * 6.2);
    wrap.child(h_flex().absolute().left((L.slotW - sw) / 2).top(0).w(sw).h(26).px(8).items_center().justify_center().rounded(13).bg("#ffffff").border(2).border_color(st.color).text_size(11).font_semibold().text_color(UI.ink).whitespace_nowrap().child(text));
    wrap.child(div().absolute().left(L.slotW / 2 - 5).top(23).text_size(10).text_color(st.color).child("▼"));
    // state badge near the head
    const bx = (L.slotW + cw) / 2 - 18, by = LBL + 18 * s + 16;
    if (a.state === "waiting") wrap.child(h_flex().absolute().left(bx).top(by).w(26).h(20).rounded(10).bg("#fff3d6").border(2).border_color(st.color).items_center().justify_center().text_size(13).font_bold().text_color("#c77800").loop("opacity", { from: 0.35, to: 1, period: 1100 }).child("···"));
    else if (a.state === "failed") wrap.child(h_flex().absolute().left(bx).top(by).w(22).h(22).rounded_full().bg(st.color).border(2).border_color("#fff").items_center().justify_center().text_size(14).font_bold().text_color("#fff").loop("opacity", { from: 0.55, to: 1, period: 800 }).child("!"));
    else if (a.done) wrap.child(h_flex().absolute().left(bx).top(by).w(22).h(22).rounded_full().bg("#2fbf71").border(2).border_color("#fff").items_center().justify_center().text_size(13).font_bold().text_color("#fff").child("✓"));
    return wrap;
  }

  world(model, L) {
    const w = L.worldW, W = q(w, 40);
    const bands = L.rowsInfo.map((r) => ({ y: Math.round(r.y + L.bldH + 2 * L.s), h: Math.round(r.agentRows * L.slotH + 44 * L.s) }));
    const gKey = `gr-${W}-${Math.round(L.worldH)}-${bands.map((b) => b.y + "x" + b.h).join("_")}`;
    const T = envTheme(this.env);
    const root = div().relative().w(w).h(L.worldH).bg(T.grass);
    root.child(this.img(`bd-${W}-${q(L.backdropH, 10)}-${T.key}`, () => backdropSVG(W, q(L.backdropH, 10), this.env), w, L.backdropH).absolute().left(0).top(0));
    root.child(this.img(gKey, () => groundSVG(W, Math.round(L.worldH), bands), w, L.worldH).absolute().left(0).top(0));
    root.child(this.img(`ft-${W}-${L.footerH}-${T.river[0].slice(1)}`, () => footerSVG(W, L.footerH, this.env), w, L.footerH).absolute().left(0).top(L.footerY));
    for (const el of this.worldItems(model, L)) root.child(el);
    if (T.tint[1] > 0.005) root.child(div().absolute().left(0).top(0).w(w).h(L.worldH).bg(T.tint[0] + Math.round(T.tint[1] * 255).toString(16).padStart(2, "0")));
    return root;
  }

  // ----- floating chrome -----
  metrics(model, T) {
    const seg = (icon, title, value, sub, body) =>
      h_flex().items_center().gap(10).px(16).child(this.icon(icon, "#ffb347", 34)).child(v_flex().gap(1).child(div().text_size(12).text_color(UI.muted).child(title)).child(h_flex().items_baseline().gap(5).child(div().text_size(20).font_bold().text_color(UI.ink).child(value)).child(sub ? div().text_size(12).text_color(UI.muted).child(sub) : div())).when(body, (e) => e.child(body)));
    const u = this.demo ? { session: { utilization: 34, resets_at: new Date(Date.now() + 3.2 * 3600e3).toISOString() }, weekly: { utilization: 71, resets_at: new Date(Date.now() + 2.4 * 86400e3).toISOString() } } : this.usage;
    const lim = (label, d) => {
      const pct = d ? Math.round(d.utilization ?? 0) : null;
      const col = pct == null ? "#c9b9d6" : pct >= 90 ? "#ef5b5b" : pct >= 70 ? "#f5a623" : "#2fbf71";
      return h_flex().items_center().gap(7)
        .child(div().w(46).text_size(11).text_color(UI.muted).child(label))
        .child(this.bar(pct ?? 0, 96, col, "#e9e2f1", 8))
        .child(div().w(34).text_size(12).font_bold().text_color(col === "#c9b9d6" ? UI.muted : col).child(pct == null ? "—" : `${pct}%`))
        .child(div().text_size(10).text_color("#a898b0").whitespace_nowrap().child(d?.resets_at ? `resets ${untilReset(d.resets_at)}` : ""));
    };
    const usageSeg = h_flex().items_center().gap(10).px(16).child(this.icon("bars", "#ffb347", 34))
      .child(v_flex().gap(3).child(div().text_size(12).text_color(UI.muted).child(u?.error ? `Claude usage · ${u.error}` : u?.at && Date.now() - u.at > 600000 ? `Claude usage · ${ago(u.at)}` : "Claude usage"))
        .child(lim("Session", u?.session)).child(lim("Weekly", u?.weekly)));
    const disk = T.disk;
    const diskPct = disk ? Math.round((disk.used / disk.total) * 100) : 0;
    const divider = () => div().w(2).h(52).rounded_full().bg(UI.line);
    return h_flex().absolute().top(14).left(NAV_W + 30).right(84).h(86).items_center().justify_center().rounded(20).bg("#fffaf2f2").border(3).border_color("#f0dfc8")
      .child(usageSeg)
      .child(divider())
      .child(seg("db", "Space", disk ? bytes(disk.used) : "…", disk ? `/ ${bytes(disk.total)}` : "", this.bar(diskPct, 150, "#3b9cf0")))
      .child(divider())
      .child(seg("agents", "Agents", `${T.active}`, `Active · ${T.agents} total`, null))
      .child(divider())
      .child(h_flex().items_center().gap(10).px(16).child(this.icon("heart", "#ff5c7a", 34)).child(v_flex().child(div().text_size(12).text_color(UI.muted).child("System Health")).child(div().text_size(20).font_bold().text_color(T.health.color).whitespace_nowrap().child(T.health.label))));
  }
  nav() {
    const col = v_flex().absolute().left(0).top(0).bottom(0).w(NAV_W).items_center().gap(6).pt(14).bg("#fff8efee").border_r(3).border_color("#f0dfc8");
    col.child(v_flex().items_center().mb(12).child(this.icon("crown", "#a468e8", 40)).child(div().text_size(16).font_bold().text_color("#5a3d9c").child("HerdR")));
    for (const sct of SECTIONS) {
      const on = this.section === sct.id;
      col.child(h_flex().id(`nav-${sct.id}`).w(NAV_W - 14).h(40).px(10).gap(8).items_center().rounded(14).cursor_pointer().bg(on ? "#ece0ff" : "#00000000").hover((e) => e.bg(on ? "#ece0ff" : "#f6ecff"))
        .on_click((_e, cx) => { this.section = sct.id; this.sel = null; cx.notify(); })
        .child(this.icon(sct.icon, on ? "#a468e8" : "#c9b2f0", 20))
        .child(div().text_size(13).font_semibold().text_color(on ? "#6a3fc0" : UI.ink).child(sct.label)));
    }
    return col;
  }
  // the bell jumps straight to the next agent that needs you (waiting or failed)
  ringBell(model, cx) {
    const need = model.flatMap((sp) => sp.agents).filter((a) => a.state === "waiting" || a.state === "failed");
    if (!need.length) { this.section = "activity"; this.sel = null; cx.notify(); return; }
    this.bellIdx = ((this.bellIdx ?? -1) + 1) % need.length;
    const a = need[this.bellIdx];
    this.openTerminal(a.id, a.name);
    cx.notify();
  }
  bell(T, model) {
    return h_flex().id("bell").cursor_pointer().on_click((_e, cx) => this.ringBell(model, cx)).absolute().top(30).right(24).w(44).h(44).items_center().justify_center().rounded_full().bg("#fffaf2f2").border(2).border_color("#f0dfc8")
      .child(this.icon("bell", "#ffb347", 26))
      .when(T.waiting + T.failed > 0, (e) => e.child(h_flex().absolute().top(-3).right(-3).min_w(18).h(18).px(4).rounded_full().bg("#ef5b5b").text_color("#fff").text_size(11).font_bold().items_center().justify_center().child(String(T.waiting + T.failed))));
  }
  mascot(T) {
    const msg = T.health.level === 0 ? "Your Agent Kingdom is healthy!" : T.health.level === 1 ? "Someone needs your help!" : "Something went wrong…";
    return div().absolute().left(NAV_W + 6).bottom(6).w(280).h(190)
      .child(this.img("mascot", mascotSVG, 110, 138).absolute().left(0).bottom(0).loop("top", { from: 0, to: 0, period: 1000 }))
      .child(h_flex().absolute().left(96).bottom(10).px(14).py(8).gap(8).items_center().rounded(16).bg("#fffdf8").border(2).border_color("#e4d6ea").child(div().text_size(13).font_semibold().text_color(UI.ink).w(130).child(msg)).child(this.icon("heart", T.health.level ? "#f5a623" : "#2fbf71", 22)));
  }
  activityPanel() {
    const log = this.log().slice(0, 4);
    const p = this.card().absolute().right(16).bottom(16).w(310).p(14).gap(8).bg("#fffdf8f5");
    p.child(h_flex().items_center().child(this.icon("activity", "#a468e8", 22)).child(div().ml(8).text_size(15).font_bold().text_color(UI.ink).flex_1().child("Recent Activity"))
      .child(div().id("va").cursor_pointer().text_size(12).font_semibold().text_color("#6a3fc0").child("View all →").on_click((_e, cx) => { this.section = "activity"; cx.notify(); })));
    if (!log.length) p.child(div().text_size(12).text_color(UI.muted).child("Nothing yet — agents will show up here as they work."));
    for (const e of log) p.child(this.eventRow(e, true));
    return p;
  }
  eventRow(e, compact = false) {
    return h_flex().id(`ev-${e.id}-${e.t}`).items_center().gap(8).cursor_pointer().rounded(8).hover((x) => x.bg("#f6ecff"))
      .on_click((_e, cx) => { this.openTerminal(e.id, e.name); cx.notify(); })
      .child(div().w(10).h(10).rounded_full().bg(e.color))
      .child(div().text_size(12).font_semibold().text_color(UI.ink).w(compact ? 96 : 150).truncate().child(this.hiddenNames?.has(e.space) ? this.mask(e.name) : e.name))
      .child(div().text_size(12).text_color(UI.muted).flex_1().truncate().child(e.text))
      .child(div().text_size(11).text_color("#a898b0").whitespace_nowrap().child(ago(e.t)));
  }

  // ----- detail side panel -----
  panel(model, T) {
    const sel = this.sel;
    if (!sel) return null;
    const box = v_flex().id("panel").absolute().left(Math.max(NAV_W, this.size.width - 372)).top(0).w(372).h(this.size.height).bg("#fff8ef").border_l(3).border_color("#f0dfc8").p(18).gap(12).overflow_hidden();
    const close = h_flex().id("pclose").absolute().top(12).right(12).w(30).h(30).items_center().justify_center().rounded_full().bg("#f3e8fb").cursor_pointer().hover((e) => e.bg("#e6d4f8")).child(this.icon("close", "#8a5cc8", 14)).on_click((_e, cx) => { this.sel = null; cx.notify(); });
    if (sel.kind === "space") {
      const sp = model.find((s) => s.id === sel.id);
      if (!sp) { this.sel = null; return null; }
      return box.child(close).child(this.scroller(this.spacePanel(sp)));
    }
    const sp = model.find((s) => s.agents.some((a) => a.id === sel.id));
    const a = sp?.agents.find((x) => x.id === sel.id);
    if (!a) { this.sel = null; return null; }
    return box.child(close).child(this.scroller(this.agentPanel(a, sp)));
  }
  scroller(content) {
    return v_flex().id("pscroll").w(330).h(Math.max(200, this.size.height - 40)).overflow_y_scrollbar().child(content);
  }
  kv(k, v, color) {
    return h_flex().gap(10).items_start().child(div().w(96).text_size(12).text_color(UI.muted).child(k)).child(div().flex_1().text_size(12).font_semibold().text_color(color ?? UI.ink).child(v));
  }
  group(title, ...kids) {
    const s = v_flex().gap(7).p(12).rounded(14).bg("#ffffffcc").border(1.5).border_color(UI.line).child(div().text_size(12).font_bold().text_color("#8a5cc8").child(title.toUpperCase()));
    for (const k of kids) s.child(k);
    return s;
  }
  spacePanel(sp) {
    const t = sp.theme, n = sp.agents.length, pct = n ? Math.round((sp.counts.working / n) * 100) : 0;
    const size = sp.folder in this.du ? bytes(this.du[sp.folder]) : sp.folder === home() ? "home folder (not measured)" : this.demo ? "demo" : "measuring…";
    const col = v_flex().gap(12).w_full();
    col.child(h_flex().gap(12).items_center().pr(34)
      .child(this.img(`b-${t.key}-${t.round}-${sp.seed}`, () => buildingSVG(t, sp.seed), 104, 107))
      .child(v_flex().gap(4).flex_1().child(div().text_size(22).font_bold().text_color(UI.ink).truncate().child(sp.name)).child(h_flex().gap(6).child(this.chip(t.name, t.roof)).child(this.chip(`${n} agent${n === 1 ? "" : "s"}`, "#a89bb8")))));
    col.child(this.group("Usage", h_flex().items_center().gap(10).child(div().text_size(24).font_bold().text_color(UI.ink).child(`${pct}%`)).child(div().text_size(12).text_color(UI.muted).child("of this space's agents are working")), this.bar(pct, 290, t.roof),
      this.kv("Storage", size), this.kv("Tabs", String(sp.tabs))));
    const rows = sp.agents.map((a) => h_flex().id(`pa-${a.id}`).gap(8).items_center().p(4).rounded(10).cursor_pointer().hover((e) => e.bg("#f6ecff"))
      .on_click((_e, cx) => this.openTerminal(a.id, a.name))
      .child(this.img(`c-${a.theme.roof.slice(1)}-${a.theme.flag.slice(1)}-${a.seed}-${a.state}`, () => characterSVG({ seed: a.seed, primary: a.theme.roof, secondary: a.theme.flag, status: a.state, headwear: a.seed % 8, prop: (a.seed >> 3) % 4 }), 32, 40))
      .child(div().text_size(12).font_semibold().text_color(UI.ink).flex_1().truncate().child(a.name))
      .child(this.chip(a.done ? "Done" : STATUS[a.state].label, a.done ? "#2fbf71" : STATUS[a.state].color)));
    col.child(this.group("Assigned agents", ...(rows.length ? rows : [div().text_size(12).text_color(UI.muted).child("No agents in this space yet.")])));
    const ev = this.log().filter((e) => e.space === sp.name).slice(0, 5);
    col.child(this.group("Recent activity", ...(ev.length ? ev.map((e) => this.eventRow(e, true)) : [div().text_size(12).text_color(UI.muted).child("No activity seen yet.")])));
    col.child(this.group("Configuration", this.kv("Folder", sp.folder || "—"), this.kv("Machine", sp.machine ?? "this computer"), this.kv("Branch", sp.branch ?? "—"), this.kv("Color theme", `${t.name}${t.round ? ` · variant ${t.round + 1}` : ""}`),
      h_flex().gap(8).mt(4)
        .child(this.button("+ Add agent", t.roofD, (cx) => this.chooseAgent(sp.id, cx)))
        .child(this.button("Open terminal", "#8a7a92", () => this.spawnIn(sp.id, null, `${sp.name} terminal`)))));
    return col;
  }
  agentPanel(a, sp) {
    const st = STATUS[a.state];
    const col = v_flex().gap(12).w_full();
    col.child(h_flex().gap(12).items_center().pr(34)
      .child(this.img(`c-${a.theme.roof.slice(1)}-${a.theme.flag.slice(1)}-${a.seed}-${a.state}`, () => characterSVG({ seed: a.seed, primary: a.theme.roof, secondary: a.theme.flag, status: a.state, headwear: a.seed % 8, prop: (a.seed >> 3) % 4 }), 96, 120))
      .child(v_flex().gap(5).flex_1().child(div().text_size(20).font_bold().text_color(UI.ink).truncate().child(a.name))
        .child(h_flex().gap(6).child(this.chip(a.done ? "Done" : st.label, a.done ? "#2fbf71" : st.color)))
        .child(div().id("tospace").cursor_pointer().text_size(12).font_semibold().text_color(sp.theme.roofD).child(`in ${sp.name} →`).on_click((_e, cx) => this.open("space", sp.id, cx)))));
    col.child(this.group("Current task", div().text_size(13).text_color(UI.ink).child(a.task ?? (a.state === "working" ? "Working…" : "Nothing in progress")), this.kv("In this state", dur(a.since)), this.kv("Since", a.since ? ago(a.since) : "—")));
    col.child(this.group("Resource consumption", this.kv("Program", a.program), this.kv("Tab", `${a.tabIndex}${a.tab && a.tab !== String(a.tabIndex) ? " · " + a.tab : ""}`), this.kv("Tokens", "not reported by HerdR", UI.muted)));
    const ev = this.log().filter((e) => e.id === a.id).slice(0, 8);
    col.child(this.group("Execution history", ...(ev.length ? ev.map((e) => h_flex().items_center().gap(8).child(div().w(9).h(9).rounded_full().bg(STATUS[eventState(e)]?.color ?? UI.muted)).child(div().text_size(12).text_color(UI.ink).flex_1().child(e.text)).child(div().text_size(11).text_color("#a898b0").child(ago(e.t)))) : [div().text_size(12).text_color(UI.muted).child("HerdR doesn't keep history; this fills in while the kingdom is open.")])));
    col.child(this.button("Open terminal", sp.theme.roofD, () => this.openTerminal(a.id, a.name)));
    return col;
  }
  button(label, color, fn) {
    return div().id(`btn-${label}`).px(14).py(7).rounded(12).bg(color).text_color("#fff").text_size(12).font_bold().cursor_pointer().hover((e) => e.opacity(0.88)).child(label).on_click((_e, cx) => fn(cx));
  }

  ctxMenuView() {
    const m = this.ctxMenu;
    const item = (key, label, fn) => h_flex().id(key).px(14).py(8).rounded(10).cursor_pointer().text_size(13).font_semibold().text_color(UI.ink)
      .hover((e) => e.bg("#f3e8fb")).child(label).on_click((_e, cx) => { this.ctxMenu = null; fn(cx); cx.notify(); });
    const menu = v_flex().absolute().left(m.x).top(m.y).w(170).p(6).gap(2).rounded(14).bg("#fff8ef").border(2).border_color("#f0dfc8").on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_mouse_down("right", (_e, cx) => cx.stop_propagation())
      .child(div().px(14).py(4).text_size(11).text_color(UI.muted).truncate().child(m.name))
      .when(m.kind === "agent", (e) => e.child(item("cm-profile", "Profile", (cx) => this.open("agent", m.id, cx))).child(item("cm-term", "Open terminal", () => this.openTerminal(m.id, m.name))))
      .when(m.kind === "space", (e) => e.child(item("cm-details", "Details", (cx) => this.open("space", m.id, cx)))
        .child(item("cm-hide", this.isHid(m.id) ? "Show names" : "Hide names", (cx) => this.toggleHide(m.id, cx)))
        .child(item("cm-del", "Delete space…", (cx) => this.askDelete(m.id, cx))));
    return div().id("ctxmenu").absolute().left(0).top(0).right(0).bottom(0)
      .on_click((_e, cx) => { this.ctxMenu = null; cx.notify(); })
      .on_mouse_down("right", (_e, cx) => { this.ctxMenu = null; cx.notify(); })
      .child(menu);
  }
  modalView(model) {
    const close = (cx) => { this.modal = null; cx.notify(); };
    const card = v_flex().w(420).p(18).gap(10).rounded(20).bg("#fff8ef").border(3).border_color("#f0dfc8")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation());
    const m = this.modal;
    const sp = model.find((x) => x.id === m.spaceId);
    if (m.kind === "delete") {
      const n = sp?.agents.length ?? 0;
      return h_flex().id("modal").absolute().left(0).top(0).right(0).bottom(0).bg("#3a2a4a88").items_center().justify_center().on_click((_e, cx) => close(cx)).child(
        v_flex().w(400).p(18).gap(10).rounded(20).bg("#fff8ef").border(3).border_color("#f0dfc8").on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(div().text_size(18).font_bold().text_color(UI.ink).child(`Delete ${sp ? sp.name : "this space"}?`))
          .child(div().text_size(12).text_color(UI.muted).child(`This closes the space in HerdR${n ? ` and its ${n} running agent${n === 1 ? "" : "s"}` : ""}. Your files stay on disk.`))
          .child(h_flex().justify_end().gap(8).child(this.button("Cancel", "#8a7a92", (cx) => close(cx))).child(this.button("Delete", "#ef5b5b", () => { this.modal = null; this.deleteSpace(m.spaceId); }))));
    }
    card.child(div().text_size(18).font_bold().text_color(UI.ink).child(sp ? `Add an agent to ${sp.name}` : "Add an agent"));
    card.child(div().text_size(12).text_color(UI.muted).child("It moves in next to the building and its terminal opens in a window."));
    const row = (key, label, sub, icon, fn) => h_flex().id(key).gap(10).p(8).items_center().rounded(12).bg("#ffffffcc").border(1.5).border_color(UI.line).cursor_pointer()
      .hover((e) => e.bg("#f6ecff")).on_click((_e, cx) => { this.modal = null; fn(); cx.notify(); })
      .child(icon ?? div().w(26).h(26)).child(v_flex().flex_1().child(div().text_size(13).font_semibold().text_color(UI.ink).child(label)).child(div().text_size(11).text_color(UI.muted).child(sub)));
    const list = this.agentChoices;
    if (!list) card.child(div().text_size(12).text_color(UI.muted).child("Looking for installed agents…"));
    else for (const a of list) {
      const icon = a.icon ? (a.tint ? svg(a.icon).w(24).h(24).flex_none() : image(a.icon).w(24).h(24).flex_none()) : null;
      card.child(row(`pick-${a.key}`, a.name, a.run.join(" "), icon, () => this.spawnIn(m.spaceId, a.run, a.name)));
    }
    card.child(row("pick-shell", "Plain terminal", "A shell in this space", null, () => this.spawnIn(m.spaceId, null, sp ? `${sp.name} terminal` : "terminal")));
    card.child(h_flex().justify_end().child(this.button("Cancel", "#8a7a92", (cx) => close(cx))));
    return h_flex().id("modal").absolute().left(0).top(0).right(0).bottom(0).bg("#3a2a4a88").items_center().justify_center().on_click((_e, cx) => close(cx)).child(card);
  }

  // ----- other sections -----
  page(title, sub, ...kids) {
    const pg = v_flex().id("page-" + title).absolute().left(NAV_W).top(0).right(0).bottom(0).pt(112).px(30).pb(24).gap(14).bg("#fff4e0").overflow_y_scrollbar();
    pg.child(v_flex().child(div().text_size(26).font_bold().text_color(UI.ink).child(title)).child(div().text_size(13).text_color(UI.muted).child(sub)));
    for (const k of kids) pg.child(k);
    return pg;
  }
  spacesPage(model) {
    const grid = h_flex().flex_wrap().gap(16);
    for (const sp of model) {
      const t = sp.theme, n = sp.agents.length;
      grid.child(this.card().id(`sc-${sp.id}`).w(250).p(12).gap(6).items_center().cursor_pointer().hover((e) => e.bg("#ffffff")).on_click((_e, cx) => this.open("space", sp.id, cx))
        .child(this.img(`b-${t.key}-${t.round}-${sp.seed}`, () => buildingSVG(t, sp.seed), 160, 165))
        .child(div().text_size(16).font_bold().text_color(UI.ink).child(sp.name))
        .child(h_flex().gap(6).child(this.chip(`${n} agents`, t.roof)).child(this.chip(`${sp.counts.working} working`, STATUS.working.color)).when(sp.counts.waiting > 0, (e) => e.child(this.chip(`${sp.counts.waiting} waiting`, STATUS.waiting.color)))));
    }
    return grid;
  }
  agentsPage(model) {
    const grid = h_flex().flex_wrap().gap(14);
    for (const sp of model) for (const a of sp.agents) {
      grid.child(this.card().id(`ac-${a.id}`).w(190).p(10).gap(4).items_center().cursor_pointer().hover((e) => e.bg("#ffffff")).on_click((_e, cx) => this.openTerminal(a.id, a.name))
        .child(this.img(`c-${a.theme.roof.slice(1)}-${a.theme.flag.slice(1)}-${a.seed}-${a.state}`, () => characterSVG({ seed: a.seed, primary: a.theme.roof, secondary: a.theme.flag, status: a.state, headwear: a.seed % 8, prop: (a.seed >> 3) % 4 }), 80, 100))
        .child(div().text_size(13).font_bold().text_color(UI.ink).truncate().w(168).text_center().child(a.name))
        .child(div().text_size(11).text_color(UI.muted).child(sp.name))
        .child(this.chip(a.done ? "Done" : STATUS[a.state].label, a.done ? "#2fbf71" : STATUS[a.state].color)));
    }
    if (!model.some((s) => s.agents.length)) grid.child(div().text_size(13).text_color(UI.muted).child("No agents are running. Start one in any space and it will move in."));
    return grid;
  }
  activityPage() {
    const log = this.log();
    const c = this.card().p(16).gap(10);
    if (!log.length) c.child(div().text_size(13).text_color(UI.muted).child("Nothing yet."));
    for (const e of log) c.child(h_flex().items_center().gap(10).child(div().w(11).h(11).rounded_full().bg(e.color)).child(div().text_size(13).font_semibold().text_color(UI.ink).w(180).truncate().child(e.name)).child(div().text_size(13).text_color(UI.ink).flex_1().truncate().child(e.text)).child(div().text_size(12).text_color(UI.muted).w(120).child(e.space)).child(div().text_size(12).text_color("#a898b0").w(80).child(ago(e.t))));
    return c;
  }
  toggle(id, on, label, hint, fn) {
    return h_flex().id(id).gap(12).items_center().cursor_pointer().on_click((_e, cx) => { fn(); cx.notify(); })
      .child(div().w(46).h(26).rounded_full().bg(on ? "#a468e8" : "#d8cde4").p(3).child(div().w(20).h(20).rounded_full().bg("#fff").ml(on ? 20 : 0).transition("left", 150)))
      .child(v_flex().child(div().text_size(14).font_semibold().text_color(UI.ink).child(label)).child(div().text_size(12).text_color(UI.muted).child(hint)));
  }
  settingsPage(model) {
    const legend = h_flex().gap(10).flex_wrap();
    for (const k of ["working", "idle", "waiting", "failed"]) legend.child(h_flex().gap(6).items_center().child(div().w(11).h(11).rounded_full().bg(STATUS[k].color)).child(div().text_size(12).text_color(UI.ink).child(STATUS[k].label)));
    const pal = h_flex().gap(8).flex_wrap();
    for (const sp of model) pal.child(h_flex().gap(6).items_center().px(10).py(4).rounded_full().bg(sp.theme.roof).child(div().text_size(12).font_semibold().text_color("#fff").child(`${sp.name} · ${sp.theme.name}`)));
    return v_flex().gap(14).max_w(720)
      .child(this.card().p(16).gap(14).child(this.toggle("t-demo", this.demo, "Demo kingdom", "Preview 8 made-up spaces and ~28 agents. Your real HerdR data is untouched.", () => { this.demo = !this.demo; setShared("kingdom.demo", this.demo); this.sel = null; })))
      .child(this.card().p(16).gap(8).child(div().text_size(14).font_bold().text_color(UI.ink).child("How HerdR's data becomes the kingdom"))
        .child(div().text_size(12).text_color(UI.muted).child("Space → a building. Its color comes from its name, so it never changes. Agent → a character living by its space."))
        .child(div().text_size(12).text_color(UI.muted).child("Working = working · Waiting = blocked on you · Idle = idle or done (✓). Failed shows when a terminal reports an error."))
        .child(div().text_size(12).text_color(UI.muted).child("Usage = share of agents working. Space = this Mac's disk; per-space size is the folder's size on disk. HerdR doesn't report tokens, so none are shown."))
        .child(legend))
      .child(this.card().p(16).gap(8).child(div().text_size(14).font_bold().text_color(UI.ink).child("Color themes in use")).child(pal))
      .child(this.card().p(16).gap(8).child(div().text_size(14).font_bold().text_color(UI.ink).child("Classic HerdR"))
        .child(div().text_size(12).text_color(UI.muted).child("Go back to the regular layout with the sidebar and tabs. Ctrl+Shift+L also cycles layouts."))
        .child(h_flex().child(this.button("Switch to classic layout", "#8a7a92", () => run("layout.switch", { name: "main" })))));
  }

  // ----- render -----
  render(cx) {
    const raw = this.raw();
    this.last = raw;
    const model = buildModel(raw);
    this.trackAgents(model);
    const T = totals(model, this.disk);
    const L = layoutWorld(model, this.size.width, this.size.height);
    const root = div().id("kingdom-root").relative().size_full().overflow_hidden().bg(envTheme(this.env).grass).on_size_change((size, cx) => { this.size = size; cx.notify(); });
    if (this.section === "kingdom") {
      root.child(div().id("world").absolute().left(NAV_W).top(0).right(0).bottom(0).overflow_y_scrollbar().child(this.world(model, L)));
      if (!model.length) root.child(div().absolute().left(NAV_W + 40).top(220).p(20).rounded(16).bg("#fffdf8").text_size(14).text_color(UI.ink).child("The kingdom is empty. Create a space in HerdR and a building will appear."));
      const wl = this.weatherLayer(envTheme(this.env));
      if (wl) root.child(wl);
      root.child(this.mascot(T)).child(this.activityPanel());
    } else if (this.section === "spaces") root.child(this.page("Spaces", "Every space in HerdR is a building.", this.spacesPage(model)));
    else if (this.section === "agents") root.child(this.page("Agents", "Everyone who lives in the kingdom.", this.agentsPage(model)));
    else if (this.section === "activity") root.child(this.page("Activity", "State changes HerdR has seen, newest first.", this.activityPage()));
    else root.child(this.page("Settings", "Make the kingdom yours.", this.settingsPage(model)));
    root.child(this.metrics(model, T)).child(this.nav()).child(this.bell(T, model));
    root.child(h_flex().id("new-space").absolute().top(112).right(this.sel ? 388 : 16).h(34).px(14).gap(6).items_center().rounded_full().bg("#a468e8").border(2).border_color("#fff").cursor_pointer()
      .hover((e) => e.bg("#8f4fd8")).text_size(13).font_bold().text_color("#fff").child("+ New space").on_click((_e, cx) => this.newSpace(cx)));
    const panel = this.panel(model, T);
    if (panel) root.child(panel);
    if (this.ctxMenu) root.child(this.ctxMenuView());
    if (this.modal) root.child(this.modalView(model));
    return root;
  }
}
